/**
 * Deterministic, bounded CPU linear-blend skinning for Bl3nd's first rig stage.
 * Matrices are column-major 4x4 transforms in Three.js layout. Each pose matrix
 * maps armature bone space into the mesh's current local space; inverse-bind
 * matrices map the mesh's bind-pose local space into bone space.
 */
export const SKINNING_LIMITS = Object.freeze({
  verticesPerMesh: 250000,
  influencesPerVertex: 4,
  weightsPerMesh: 1000000,
  matrixValues: 16,
  matrixMagnitude: 1e12
});

export function normalizeInverseBindMatrix(value) {
  if ((!Array.isArray(value) && !ArrayBuffer.isView(value)) || value.length !== SKINNING_LIMITS.matrixValues) return null;
  const matrix = Array.from(value, Number);
  if (matrix.some(number => !Number.isFinite(number) || Math.abs(number) > SKINNING_LIMITS.matrixMagnitude)) return null;
  if (Math.abs(matrix[3]) > 1e-6 || Math.abs(matrix[7]) > 1e-6 || Math.abs(matrix[11]) > 1e-6 || Math.abs(matrix[15] - 1) > 1e-6) return null;
  const determinant = matrix[0] * (matrix[5] * matrix[10] - matrix[9] * matrix[6]) -
    matrix[4] * (matrix[1] * matrix[10] - matrix[9] * matrix[2]) +
    matrix[8] * (matrix[1] * matrix[6] - matrix[5] * matrix[2]);
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return null;
  return matrix;
}

export function getSkinningBindingKey(armatureId, boneId) {
  const armature = String(armatureId || '').trim();
  const bone = String(boneId || '').trim();
  return armature && bone ? `${armature}\u0000${bone}` : '';
}

function multiplyMatrices(a, b) {
  const output = new Array(16).fill(0);
  for (let column = 0; column < 4; column++) {
    const offset = column * 4;
    for (let row = 0; row < 4; row++) {
      output[offset + row] =
        a[row] * b[offset] +
        a[4 + row] * b[offset + 1] +
        a[8 + row] * b[offset + 2] +
        a[12 + row] * b[offset + 3];
    }
  }
  return output;
}

function transformPoint(matrix, x, y, z) {
  const tx = matrix[0] * x + matrix[4] * y + matrix[8] * z + matrix[12];
  const ty = matrix[1] * x + matrix[5] * y + matrix[9] * z + matrix[13];
  const tz = matrix[2] * x + matrix[6] * y + matrix[10] * z + matrix[14];
  const tw = matrix[3] * x + matrix[7] * y + matrix[11] * z + matrix[15];
  if (!Number.isFinite(tw) || Math.abs(tw) < 1e-12) return null;
  const inverseW = Math.abs(tw - 1) < 1e-12 ? 1 : 1 / tw;
  const result = [tx * inverseW, ty * inverseW, tz * inverseW];
  return result.every(Number.isFinite) ? result : null;
}

/**
 * Skin a flat xyz position array without mutating it. Per-vertex influences are
 * sorted by weight then stable group ID; at most four are blended. A total
 * influence below one leaves the unweighted remainder at the source position,
 * while totals above one are normalized before blending.
 */
export function deformVertexPositionsCPU(positions, groups, poseMatricesByBinding) {
  const fail = reason => ({ ok: false, reason, positions: null, influencedVertices: 0, activeGroups: 0 });
  if ((!Array.isArray(positions) && !ArrayBuffer.isView(positions)) || positions.length % 3 !== 0) {
    return fail('Skinning positions must be a flat xyz array.');
  }
  const vertexCount = positions.length / 3;
  if (vertexCount > SKINNING_LIMITS.verticesPerMesh) return fail(`CPU skinning is limited to ${SKINNING_LIMITS.verticesPerMesh} vertices per mesh.`);
  if (!Array.isArray(groups) || !(poseMatricesByBinding instanceof Map)) return fail('Skinning requires vertex groups and a bone-pose matrix map.');
  for (let index = 0; index < positions.length; index++) {
    if (!Number.isFinite(Number(positions[index]))) return fail('Skinning source positions contain a non-finite coordinate.');
  }

  const influences = new Map();
  const activeGroupIds = new Set();
  let visitedWeights = 0;
  for (const group of groups) {
    const bindingKey = getSkinningBindingKey(group?.armatureId, group?.boneId);
    const inverseBind = normalizeInverseBindMatrix(group?.inverseBindMatrix);
    const pose = normalizeInverseBindMatrix(poseMatricesByBinding.get(bindingKey));
    if (!bindingKey || !inverseBind || !pose || !Array.isArray(group?.weights)) continue;
    const matrix = multiplyMatrices(pose, inverseBind);
    if (matrix.some(value => !Number.isFinite(value) || Math.abs(value) > SKINNING_LIMITS.matrixMagnitude)) continue;
    const id = String(group.id || '');
    for (const entry of group.weights) {
      if (++visitedWeights > SKINNING_LIMITS.weightsPerMesh) return fail(`CPU skinning is limited to ${SKINNING_LIMITS.weightsPerMesh} stored weights per mesh.`);
      const vertex = Array.isArray(entry) ? Number(entry[0]) : Number(entry?.vertex);
      const weight = Array.isArray(entry) ? Number(entry[1]) : Number(entry?.weight);
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount || !Number.isFinite(weight) || weight <= 0) continue;
      const influence = { weight: Math.min(1, weight), id, matrix };
      if (!influences.has(vertex)) influences.set(vertex, []);
      const entries = influences.get(vertex);
      entries.push(influence);
      entries.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
      if (entries.length > SKINNING_LIMITS.influencesPerVertex) entries.pop();
      if (entries.includes(influence)) activeGroupIds.add(id);
    }
  }
  const output = Float32Array.from(positions, Number);
  let influencedVertices = 0;
  for (const [vertex, entries] of influences) {
    entries.sort((a, b) => b.weight - a.weight || a.id.localeCompare(b.id));
    const active = entries.slice(0, SKINNING_LIMITS.influencesPerVertex);
    const rawTotal = active.reduce((sum, item) => sum + item.weight, 0);
    if (!(rawTotal > 0) || !Number.isFinite(rawTotal)) continue;
    const normalize = rawTotal > 1 ? 1 / rawTotal : 1;
    const residual = Math.max(0, 1 - rawTotal);
    const offset = vertex * 3;
    const source = [Number(positions[offset]), Number(positions[offset + 1]), Number(positions[offset + 2])];
    const blended = source.map(value => value * residual);
    let validWeight = residual;
    for (const item of active) {
      const weight = item.weight * normalize;
      const point = transformPoint(item.matrix, ...source);
      if (!point) continue;
      blended[0] += point[0] * weight;
      blended[1] += point[1] * weight;
      blended[2] += point[2] * weight;
      validWeight += weight;
    }
    if (validWeight > 0 && Number.isFinite(validWeight)) {
      const inverseTotal = 1 / validWeight;
      output[offset] = blended[0] * inverseTotal;
      output[offset + 1] = blended[1] * inverseTotal;
      output[offset + 2] = blended[2] * inverseTotal;
      influencedVertices++;
    }
  }
  return {
    ok: true,
    positions: output,
    influencedVertices,
    activeGroups: activeGroupIds.size
  };
}
