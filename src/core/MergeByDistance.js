import { HalfEdgeMesh } from './HalfEdgeMesh.js';

export const DEFAULT_MERGE_DISTANCE = 0.001;
export const MAX_MERGE_DISTANCE = 1000;
export const MAX_MERGE_SELECTION = 250000;

export function clampMergeDistance(value) {
  if (value === null || value === undefined || value === '') return DEFAULT_MERGE_DISTANCE;
  let number;
  try { number = Number(value); } catch { return DEFAULT_MERGE_DISTANCE; }
  if (!Number.isFinite(number)) return DEFAULT_MERGE_DISTANCE;
  return Math.max(0, Math.min(MAX_MERGE_DISTANCE, number));
}

function selectedVertexIds(hem) {
  const mode = hem?.selectionMode;
  if (!['vertex', 'edge', 'face'].includes(mode)) return { reason: 'Choose Vertex, Edge or Face Select first.' };
  const selected = mode === 'vertex' ? hem.vertexSelection
    : mode === 'edge' ? hem.edgeSelection : hem.faceSelection;
  if (!(selected instanceof Set) || selected.size === 0) return { reason: `Select ${mode} geometry before merging by distance.` };

  const sourceIds = [...selected];
  const limit = mode === 'vertex' ? hem.positions.length : mode === 'edge' ? hem.edges.length : hem.faces.length;
  if (sourceIds.some(id => !Number.isInteger(id) || id < 0 || id >= limit)) {
    return { reason: `The selected ${mode} IDs are invalid. Nothing was changed.` };
  }

  if (mode === 'vertex') return { ids: [...new Set(sourceIds)].sort((a, b) => a - b) };
  const ids = new Set();
  if (mode === 'edge') {
    for (const id of sourceIds) {
      const edge = hem.edges[id];
      if (!Array.isArray(edge?.vertices) || edge.vertices.length !== 2 || edge.vertices.some(vertexId => !Number.isInteger(vertexId) || vertexId < 0 || vertexId >= hem.positions.length)) {
        return { reason: 'The source mesh contains a malformed selected edge. Nothing was changed.' };
      }
      for (const vertexId of edge.vertices) ids.add(vertexId);
    }
  } else {
    for (const id of sourceIds) {
      const face = hem.faces[id];
      if (!Array.isArray(face) || face.length < 3 || face.some(vertexId => !Number.isInteger(vertexId) || vertexId < 0 || vertexId >= hem.positions.length)) {
        return { reason: 'The source mesh contains a malformed selected face. Nothing was changed.' };
      }
      for (const vertexId of face) ids.add(vertexId);
    }
  }
  return { ids: [...ids].sort((a, b) => a - b) };
}

function cellKey(x, y, z) { return `${x},${y},${z}`; }
function faceKey(face) {
  const variants = [];
  for (const source of [face, [...face].reverse()]) {
    let best = null;
    for (let offset = 0; offset < source.length; offset++) {
      const cycle = source.slice(offset).concat(source.slice(0, offset));
      const key = cycle.join(':');
      if (best === null || key < best) best = key;
    }
    variants.push(best);
  }
  return variants.sort()[0];
}

function buildClusters(positions, selectedIds, distance) {
  const size = Math.max(distance, 1e-9);
  const distanceSquared = distance * distance;
  const buckets = new Map();
  const clusters = [];
  const byVertex = new Map();
  for (const vertexId of selectedIds) {
    const point = positions[vertexId];
    const cell = point.slice(0, 3).map(value => Math.floor(value / size));
    let best = null, bestDistance = Infinity;
    for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
      const bucket = buckets.get(cellKey(cell[0] + x, cell[1] + y, cell[2] + z));
      if (!bucket) continue;
      for (const cluster of bucket) {
        const anchor = positions[cluster.representative];
        const dx = point[0] - anchor[0], dy = point[1] - anchor[1], dz = point[2] - anchor[2];
        const squared = dx * dx + dy * dy + dz * dz;
        if (squared > distanceSquared) continue;
        if (squared < bestDistance || (squared === bestDistance && cluster.representative < best?.representative)) {
          best = cluster;
          bestDistance = squared;
        }
      }
    }
    if (best) {
      best.members.push(vertexId);
      byVertex.set(vertexId, best.representative);
    } else {
      const cluster = { representative: vertexId, members: [vertexId], cell };
      clusters.push(cluster);
      const key = cellKey(...cell);
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(cluster);
      byVertex.set(vertexId, vertexId);
    }
  }
  return { clusters, byVertex };
}

function averagePosition(positions, ids) {
  // Avoid spreading an arbitrarily large cluster into Math.max(...values): a
  // valid selection can contain hundreds of thousands of coincident points.
  let dimensions = 3;
  for (const id of ids) dimensions = Math.max(dimensions, positions[id].length);
  const output = Array(dimensions).fill(0);
  let count = 0;
  for (const id of ids) {
    const point = positions[id];
    count++;
    for (let axis = 0; axis < dimensions; axis++) {
      // Incremental means stay finite for large world coordinates and large
      // clusters where a simple coordinate sum could overflow.
      const value = Number(point[axis]) || 0;
      output[axis] += (value - output[axis]) / count;
    }
  }
  return output;
}

/**
 * Build a private, deterministic Merge-by-Distance candidate from the active
 * component selection. Only vertices belonging to selected vertices/edges/
 * faces can merge. Cluster membership is anchored to its lowest source ID, so
 * a chain of near points cannot bridge an arbitrarily large gap.
 */
export function mergeSelectedVerticesByDistance(hem, rawDistance = DEFAULT_MERGE_DISTANCE) {
  const fail = reason => ({ changed: false, reason });
  if (!hem || !Array.isArray(hem.positions) || !Array.isArray(hem.faces) || !Array.isArray(hem.edges)) {
    return fail('Select an editable mesh before merging by distance.');
  }
  const distance = clampMergeDistance(rawDistance);
  const resolved = selectedVertexIds(hem);
  if (!resolved.ids?.length) return fail(resolved.reason || 'Select vertices to merge.');
  if (resolved.ids.length > MAX_MERGE_SELECTION) return fail(`Select no more than ${MAX_MERGE_SELECTION.toLocaleString()} vertices for one Merge by Distance operation.`);
  if (hem.positions.some(point => !Array.isArray(point) || point.length < 3 || !point.slice(0, 3).every(Number.isFinite))) {
    return fail('The source mesh contains invalid vertex positions. Validate the mesh before merging.');
  }
  const before = hem.validateTopology({ allowSafeWarpedQuads: true });
  if (!before?.valid) return fail('The source mesh has invalid topology. Validate and repair safe issues before merging.');

  const { clusters, byVertex } = buildClusters(hem.positions, resolved.ids, distance);
  const mergedGroups = clusters.filter(cluster => cluster.members.length > 1);
  const mergedVertexCount = mergedGroups.reduce((sum, cluster) => sum + cluster.members.length - 1, 0);
  if (!mergedVertexCount) return fail(`No selected vertices are within ${distance.toFixed(6)} units of one another.`);

  const representativeForVertex = hem.positions.map((_, id) => byVertex.get(id) ?? id);
  const groupsByRepresentative = new Map();
  for (let id = 0; id < representativeForVertex.length; id++) {
    const representative = representativeForVertex[id];
    if (!groupsByRepresentative.has(representative)) groupsByRepresentative.set(representative, []);
    groupsByRepresentative.get(representative).push(id);
  }
  const representatives = [...groupsByRepresentative.keys()].sort((a, b) => a - b);
  const newIdByRepresentative = new Map(representatives.map((id, index) => [id, index]));
  const vertexMap = representativeForVertex.map(id => newIdByRepresentative.get(id));
  const positions = representatives.map(id => averagePosition(hem.positions, groupsByRepresentative.get(id)));

  const faces = [];
  const faceMap = new Map();
  const seenFaces = new Map();
  let removedDegenerateFaces = 0;
  let removedDuplicateFaces = 0;
  for (let sourceFaceId = 0; sourceFaceId < hem.faces.length; sourceFaceId++) {
    const sourceFace = hem.faces[sourceFaceId];
    if (!Array.isArray(sourceFace) || sourceFace.length < 3 || sourceFace.some(id => !Number.isInteger(id) || id < 0 || id >= vertexMap.length)) {
      return fail('The source mesh contains a malformed face. Nothing was changed.');
    }
    const mapped = [];
    for (const id of sourceFace) {
      const mappedId = vertexMap[id];
      if (mapped.at(-1) !== mappedId) mapped.push(mappedId);
    }
    if (mapped.length > 1 && mapped[0] === mapped.at(-1)) mapped.pop();
    const unique = new Set(mapped);
    if (unique.size < 3) {
      removedDegenerateFaces++;
      continue;
    }
    if (unique.size !== mapped.length) return fail('Merging would create a self-touching face boundary. Reduce the distance or change the selection.');
    const key = faceKey(mapped);
    if (seenFaces.has(key)) {
      faceMap.set(sourceFaceId, seenFaces.get(key));
      removedDuplicateFaces++;
      continue;
    }
    const targetId = faces.length;
    seenFaces.set(key, targetId);
    faceMap.set(sourceFaceId, targetId);
    faces.push(mapped);
  }
  if (hem.faces.length && !faces.length) return fail('The merge would remove every face from the mesh. Reduce the distance or change the selection.');
  if (!faces.length) return fail('Merge by Distance requires at least one surviving face.');

  // A collapsed/duplicate face can leave source vertices unused. Compact them
  // before HEM validation while keeping an explicit source-to-result map for
  // every surviving component selection.
  const usedVertices = new Set(faces.flat());
  const compactMap = new Map();
  const compactPositions = [];
  for (let id = 0; id < positions.length; id++) {
    if (!usedVertices.has(id)) continue;
    compactMap.set(id, compactPositions.length);
    compactPositions.push(positions[id]);
  }
  const compactFaces = faces.map(face => face.map(id => compactMap.get(id)));
  const sourceVertexMap = vertexMap.map(id => compactMap.get(id));

  const candidate = new HalfEdgeMesh(compactPositions, compactFaces);
  candidate.selectionMode = hem.selectionMode;
  candidate.vertexSelection = new Set([...hem.vertexSelection].map(id => sourceVertexMap[id]).filter(Number.isInteger));
  const edgeMap = new Map(candidate.edges.map(edge => {
    const [a, b] = edge.vertices;
    return [a < b ? `${a}:${b}` : `${b}:${a}`, edge.id];
  }));
  const selectedEdgeIds = new Set();
  for (const sourceEdgeId of hem.edgeSelection) {
    const edge = hem.edges[sourceEdgeId];
    if (!edge) continue;
    const a = sourceVertexMap[edge.vertices[0]], b = sourceVertexMap[edge.vertices[1]];
    if (a === b) continue;
    const key = a < b ? `${a}:${b}` : `${b}:${a}`;
    const target = edgeMap.get(key);
    if (Number.isInteger(target)) selectedEdgeIds.add(target);
  }
  candidate.edgeSelection = selectedEdgeIds;
  candidate.faceSelection = new Set([...hem.faceSelection].map(id => faceMap.get(id)).filter(Number.isInteger));

  const after = candidate.validateTopology({ allowSafeWarpedQuads: true });
  if (!after?.valid || candidate.faces.some((_, faceId) => candidate.triangulateFace(faceId).length === 0)) {
    return fail('The merged candidate did not pass topology and face-triangulation checks. The source mesh was left unchanged.');
  }
  return {
    changed: true,
    candidate,
    distance,
    selectedVertexCount: resolved.ids.length,
    mergedVertexCount,
    mergedGroupCount: mergedGroups.length,
    removedDegenerateFaces,
    removedDuplicateFaces,
    beforeVertexCount: hem.positions.length,
    afterVertexCount: candidate.positions.length,
    beforeFaceCount: hem.faces.length,
    afterFaceCount: candidate.faces.length
  };
}
