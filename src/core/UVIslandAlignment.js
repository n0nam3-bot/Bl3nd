const finite = value => Number.isFinite(Number(value));
const quantize = value => Math.round(Number(value) * 1e6);

function endpointKey(position, uv) {
  if (!position || !uv || !position.every(finite) || !uv.every(finite)) return null;
  return `${position.map(quantize).join(',')}|${uv.map(quantize).join(',')}`;
}

function edgeKey(first, second) {
  return first < second ? `${first}~${second}` : `${second}~${first}`;
}

/**
 * Rotate one UV chart so its longest actual boundary edge is horizontal.
 * Internal triangulation edges are excluded by counting chart edge incidence.
 * The input is never mutated; translation, scale and topology are unchanged.
 */
export function alignUVIslandToLongestBoundary(cornerUVs, geometry, island, { maxTriangles = 25000 } = {}) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array;
  const indices = index?.array || index;
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 2 !== 0 || !positions || position.itemSize !== 3
    || !indices || indices.length % 3 !== 0 || cornerUVs.length !== indices.length * 2
    || !Array.isArray(island?.triangleIndices) || !island.triangleIndices.length
    || island.triangleIndices.length > maxTriangles || !Array.isArray(island?.cornerIndices)
    || !island.cornerIndices.length) return null;

  const cornerCount = indices.length;
  const triangleSet = new Set(island.triangleIndices);
  if (triangleSet.size !== island.triangleIndices.length
    || island.triangleIndices.some(triangle => !Number.isInteger(triangle) || triangle < 0 || triangle >= cornerCount / 3)) return null;
  const expectedCorners = new Set(island.triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]));
  const suppliedCorners = new Set(island.cornerIndices);
  if (suppliedCorners.size !== island.cornerIndices.length || suppliedCorners.size !== expectedCorners.size
    || [...expectedCorners].some(corner => !suppliedCorners.has(corner))) return null;
  const bounds = [island.minU, island.maxU, island.minV, island.maxV].map(Number);
  if (bounds.some(value => !Number.isFinite(value)) || bounds[1] < bounds[0] || bounds[3] < bounds[2]) return null;

  const edges = new Map();
  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const vertices = [0, 1, 2].map(offset => Number(indices[base + offset]));
    if (vertices.some(vertex => !Number.isInteger(vertex) || vertex < 0 || vertex * 3 + 2 >= positions.length / 1.0)) return null;
    const keys = vertices.map((vertex, corner) => {
      const p = [positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]];
      const uv = [Number(cornerUVs[(base + corner) * 2]), Number(cornerUVs[(base + corner) * 2 + 1])];
      if (uv.some(value => !Number.isFinite(value) || Math.abs(value) > 16)) return null;
      return endpointKey(p, uv);
    });
    if (keys.some(key => key === null)) return null;
    for (let edge = 0; edge < 3; edge++) {
      const next = (edge + 1) % 3;
      const key = edgeKey(keys[edge], keys[next]);
      const record = edges.get(key);
      if (record) record.count++;
      else {
        const firstCorner = base + edge, secondCorner = base + next;
        edges.set(key, {
          count: 1,
          firstCorner,
          secondCorner,
          firstU: Number(cornerUVs[firstCorner * 2]),
          firstV: Number(cornerUVs[firstCorner * 2 + 1]),
          secondU: Number(cornerUVs[secondCorner * 2]),
          secondV: Number(cornerUVs[secondCorner * 2 + 1])
        });
      }
    }
  }

  let longest = null;
  for (const edge of edges.values()) {
    if (edge.count > 2) return null;
    if (edge.count !== 1) continue;
    const du = edge.secondU - edge.firstU;
    const dv = edge.secondV - edge.firstV;
    const lengthSquared = du * du + dv * dv;
    if (!Number.isFinite(lengthSquared) || lengthSquared <= 1e-14) continue;
    if (!longest || lengthSquared > longest.lengthSquared + 1e-12) {
      longest = { ...edge, du, dv, lengthSquared };
    }
  }
  if (!longest) return null;

  const centerU = (Number(island.minU) + Number(island.maxU)) * 0.5;
  const centerV = (Number(island.minV) + Number(island.maxV)) * 0.5;
  if (!Number.isFinite(centerU) || !Number.isFinite(centerV)) return null;
  const angle = -Math.atan2(longest.dv, longest.du);
  if (!Number.isFinite(angle)) return null;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const output = new Float32Array(cornerUVs);
  for (const corner of island.cornerIndices) {
    const u = Number(cornerUVs[corner * 2]) - centerU;
    const v = Number(cornerUVs[corner * 2 + 1]) - centerV;
    const nextU = centerU + cosine * u - sine * v;
    const nextV = centerV + sine * u + cosine * v;
    if (!Number.isFinite(nextU) || !Number.isFinite(nextV) || Math.abs(nextU) > 16 || Math.abs(nextV) > 16) return null;
    output[corner * 2] = nextU;
    output[corner * 2 + 1] = nextV;
  }
  return {
    cornerUVs: output,
    rotationDegrees: angle * 180 / Math.PI,
    edgeLength: Math.sqrt(longest.lengthSquared),
    boundaryEdgeCorners: [longest.firstCorner, longest.secondCorner]
  };
}
