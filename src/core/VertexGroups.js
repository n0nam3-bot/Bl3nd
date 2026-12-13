import { normalizeInverseBindMatrix } from './Skinning.js';

/**
 * Bounded vertex-group and skin-weight records.
 *
 * Weight records are authoring data shared by the CPU skinning stage. They are
 * detached and topology-aware so snapshots, undo, duplication and face splits
 * do not silently redirect weights to unrelated vertices. Native skin export
 * and GPU deformation remain separate future stages.
 */
export const VERTEX_GROUP_LIMITS = Object.freeze({
  groupsPerMesh: 64,
  influencesPerVertex: 4,
  verticesPerMesh: 250000,
  weightsPerMesh: 1000000,
  idLength: 48,
  nameLength: 64
});

const validId = value => /^[a-zA-Z0-9_-]{1,48}$/.test(String(value || ''));
const clamp = (value, min, max, fallback = min) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};
const cleanText = (value, fallback = 'Vertex Group') =>
  String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, VERTEX_GROUP_LIMITS.nameLength) || fallback;

function hashPart(hash, value) {
  const text = String(value);
  for (let index = 0; index < text.length; index++) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

/**
 * Signature describes vertex-index connectivity, not vertex positions. Moving
 * a vertex therefore preserves weights; adding/removing/reordering topology
 * invalidates them rather than silently assigning a weight to another vertex.
 */
export function getVertexGroupTopologySignature(hem) {
  const positions = Array.isArray(hem?.positions) ? hem.positions : [];
  const faces = Array.isArray(hem?.faces) ? hem.faces : [];
  let hash = 2166136261;
  hash = hashPart(hash, positions.length);
  hash = hashPart(hash, faces.length);
  for (const face of faces) {
    if (!Array.isArray(face)) {
      hash = hashPart(hash, 'invalid-face');
      continue;
    }
    hash = hashPart(hash, face.length);
    for (const vertexId of face) hash = hashPart(hash, Number.isInteger(vertexId) ? vertexId : 'invalid-index');
  }
  return `vg1:${positions.length}:${faces.length}:${hash.toString(16)}`;
}

function normalizeWeights(input, vertexCount) {
  if (!Array.isArray(input)) return [];
  const weights = new Map();
  let visited = 0;
  for (const entry of input) {
    if (++visited > VERTEX_GROUP_LIMITS.weightsPerMesh) break;
    const vertex = Array.isArray(entry) ? Number(entry[0]) : Number(entry?.vertex);
    const rawWeight = Array.isArray(entry) ? Number(entry[1]) : Number(entry?.weight);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount || !Number.isFinite(rawWeight)) continue;
    const weight = clamp(rawWeight, 0, 1);
    if (weight > 0) weights.set(vertex, Math.max(weights.get(vertex) || 0, weight));
  }
  return [...weights.entries()].sort((a, b) => a[0] - b[0]);
}

function enforceInfluenceLimit(groups) {
  const byVertex = new Map();
  for (const group of groups) {
    for (const [vertex, weight] of group.weights) {
      if (!byVertex.has(vertex)) byVertex.set(vertex, []);
      byVertex.get(vertex).push({ groupId: group.id, weight });
    }
  }
  const allowed = new Set();
  for (const [vertex, influences] of byVertex) {
    influences.sort((a, b) => b.weight - a.weight || a.groupId.localeCompare(b.groupId));
    for (const influence of influences.slice(0, VERTEX_GROUP_LIMITS.influencesPerVertex)) {
      allowed.add(`${influence.groupId}\u0000${vertex}`);
    }
  }
  for (const group of groups) {
    group.weights = group.weights.filter(([vertex]) => allowed.has(`${group.id}\u0000${vertex}`));
  }
}

/** Return detached, bounded records. A stale topology clears only the weights. */
export function normalizeVertexGroupState(input, vertexCount, topologySignature) {
  const count = Math.max(0, Math.min(
    VERTEX_GROUP_LIMITS.verticesPerMesh,
    Math.trunc(Number(vertexCount) || 0)
  ));
  const signature = typeof topologySignature === 'string' ? topologySignature.slice(0, 96) : '';
  const source = input && typeof input === 'object' ? input : {};
  const sourceGroups = Array.isArray(source.groups) ? source.groups : [];
  const mismatch = sourceGroups.length > 0 && Boolean(source.topologySignature) && source.topologySignature !== signature;
  const missingSignature = sourceGroups.some(group => Array.isArray(group?.weights) && group.weights.length > 0) && !source.topologySignature;
  const invalidated = source.invalidated === true || mismatch || missingSignature;
  const groups = [];
  const ids = new Set();
  const names = new Set();
  let totalWeights = 0;

  for (let index = 0; index < sourceGroups.length && groups.length < VERTEX_GROUP_LIMITS.groupsPerMesh; index++) {
    const item = sourceGroups[index];
    if (!item || typeof item !== 'object') continue;
    const id = String(item.id || `group-${index + 1}`).trim();
    if (!validId(id) || ids.has(id)) continue;
    const baseName = cleanText(item.name, `Group ${groups.length + 1}`);
    let name = baseName;
    for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) {
      name = `${baseName.slice(0, 58)}.${String(suffix).padStart(3, '0')}`;
    }
    const armatureId = validId(item.armatureId) ? String(item.armatureId) : null;
    const boneId = armatureId && validId(item.boneId) ? String(item.boneId) : null;
    const weights = invalidated ? [] : normalizeWeights(item.weights, count);
    totalWeights += weights.length;
    ids.add(id);
    names.add(name.toLowerCase());
    groups.push({ id, name, armatureId: boneId ? armatureId : null, boneId, inverseBindMatrix: boneId ? normalizeInverseBindMatrix(item.inverseBindMatrix) : null, weights });
  }

  if (totalWeights > VERTEX_GROUP_LIMITS.weightsPerMesh) {
    let remaining = VERTEX_GROUP_LIMITS.weightsPerMesh;
    for (const group of groups) {
      group.weights = group.weights.slice(0, remaining);
      remaining -= group.weights.length;
    }
  }
  enforceInfluenceLimit(groups);
  return { topologySignature: signature, groups, invalidated };
}

export function createVertexGroupRecord(input, vertexCount, topologySignature, requestedName = 'Vertex Group') {
  const state = normalizeVertexGroupState(input, vertexCount, topologySignature);
  if (state.groups.length >= VERTEX_GROUP_LIMITS.groupsPerMesh) {
    return { changed: false, reason: `A mesh can contain at most ${VERTEX_GROUP_LIMITS.groupsPerMesh} vertex groups.` };
  }
  const usedIds = new Set(state.groups.map(group => group.id));
  let counter = 1;
  let id = `group-${counter}`;
  while (usedIds.has(id) && counter < 100000) id = `group-${++counter}`;
  const baseName = cleanText(requestedName, `Group ${state.groups.length + 1}`);
  const usedNames = new Set(state.groups.map(group => group.name.toLowerCase()));
  let name = baseName;
  for (let suffix = 2; usedNames.has(name.toLowerCase()) && suffix < 1000; suffix++) {
    name = `${baseName.slice(0, 58)}.${String(suffix).padStart(3, '0')}`;
  }
  const group = { id, name, armatureId: null, boneId: null, inverseBindMatrix: null, weights: [] };
  return { changed: true, state: { ...state, groups: [...state.groups, group] }, group };
}

export function updateVertexGroupRecord(input, groupId, settings = {}, vertexCount, topologySignature) {
  const state = normalizeVertexGroupState(input, vertexCount, topologySignature);
  const current = state.groups.find(group => group.id === String(groupId || ''));
  if (!current) return { changed: false, reason: 'Choose an existing vertex group first.' };
  const armatureId = settings.armatureId === undefined
    ? current.armatureId
    : (validId(settings.armatureId) ? String(settings.armatureId) : null);
  const boneId = settings.boneId === undefined
    ? current.boneId
    : (validId(settings.boneId) ? String(settings.boneId) : null);
  const next = {
    ...current,
    name: settings.name == null ? current.name : cleanText(settings.name, current.name),
    armatureId: armatureId && boneId ? armatureId : null,
    boneId: armatureId && boneId ? boneId : null,
    inverseBindMatrix: armatureId && boneId && armatureId === current.armatureId && boneId === current.boneId
      ? normalizeInverseBindMatrix(current.inverseBindMatrix) : null
  };
  if (state.groups.some(group => group.id !== current.id && group.name.toLowerCase() === next.name.toLowerCase())) {
    return { changed: false, reason: 'Vertex group names must be unique on a mesh.' };
  }
  if (JSON.stringify(next) === JSON.stringify(current)) return { changed: false, reason: 'The vertex group already has those settings.' };
  const groups = state.groups.map(group => group.id === current.id ? next : group);
  return { changed: true, state: { ...state, groups }, group: next };
}

export function removeVertexGroupRecord(input, groupId, vertexCount, topologySignature) {
  const state = normalizeVertexGroupState(input, vertexCount, topologySignature);
  const group = state.groups.find(item => item.id === String(groupId || ''));
  if (!group) return { changed: false, reason: 'Choose an existing vertex group first.' };
  return {
    changed: true,
    state: { ...state, groups: state.groups.filter(item => item.id !== group.id) },
    removedGroupId: group.id
  };
}

/** Assign a uniform weight to selected vertices. Weight zero removes membership. */
export function assignVertexGroupWeights(input, groupId, vertexIds, weight, vertexCount, topologySignature) {
  const state = normalizeVertexGroupState(input, vertexCount, topologySignature);
  const group = state.groups.find(item => item.id === String(groupId || ''));
  if (!group) return { changed: false, reason: 'Choose an existing vertex group first.' };
  if (!Array.isArray(vertexIds) || vertexIds.length === 0) {
    return { changed: false, reason: 'Select mesh vertices, edges or faces in Edit Mode first.' };
  }
  const selected = [...new Set(vertexIds)];
  if (selected.some(id => !Number.isInteger(id) || id < 0 || id >= vertexCount)) {
    return { changed: false, reason: 'The current component selection contains invalid vertex IDs. No weights were changed.' };
  }
  if (!Number.isFinite(Number(weight))) return { changed: false, reason: 'Enter a finite weight between 0 and 1.' };
  const nextWeight = clamp(weight, 0, 1);
  const existing = new Map(group.weights);
  const otherInfluenceCount = new Map();
  for (const other of state.groups) {
    if (other.id === group.id) continue;
    for (const [vertex, value] of other.weights) {
      if (value > 0) otherInfluenceCount.set(vertex, (otherInfluenceCount.get(vertex) || 0) + 1);
    }
  }
  if (nextWeight > 0) {
    const blocked = selected.find(vertex => !existing.has(vertex) &&
      (otherInfluenceCount.get(vertex) || 0) >= VERTEX_GROUP_LIMITS.influencesPerVertex);
    if (blocked !== undefined) return {
      changed: false,
      reason: `Vertex ${blocked} already has ${VERTEX_GROUP_LIMITS.influencesPerVertex} group influences. Remove one before assigning another.`
    };
  }
  for (const vertex of selected) {
    if (nextWeight <= 0) existing.delete(vertex);
    else existing.set(vertex, nextWeight);
  }
  const weights = [...existing.entries()].sort((a, b) => a[0] - b[0]);
  if (JSON.stringify(weights) === JSON.stringify(group.weights)) {
    return { changed: false, reason: 'The selected vertices already have those weights.' };
  }
  const groups = state.groups.map(item => item.id === group.id ? { ...item, weights } : item);
  return {
    changed: true,
    state: { ...state, groups, invalidated: false },
    group: groups.find(item => item.id === group.id),
    assignedCount: selected.length,
    weight: nextWeight
  };
}

export function getVertexGroupWeightedVertices(input, groupId, vertexCount, topologySignature, minimumWeight = 0.001) {
  const state = normalizeVertexGroupState(input, vertexCount, topologySignature);
  const group = state.groups.find(item => item.id === String(groupId || ''));
  if (!group) return [];
  const threshold = clamp(minimumWeight, 0, 1, 0.001);
  return group.weights.filter(([, weight]) => weight >= threshold).map(([vertex]) => vertex);
}

/**
 * Remap group weights using the exact compacting order of MeshSeparation's
 * face-subset builder. The caller supplies the source HalfEdgeMesh and the
 * candidate HalfEdgeMesh produced by that same separation operation.
 */
export function remapVertexGroupStateForFaces(input, sourceHem, faceIds, targetHem) {
  const sourceSignature = getVertexGroupTopologySignature(sourceHem);
  const sourceState = normalizeVertexGroupState(input, sourceHem?.positions?.length || 0, sourceSignature);
  const vertexMap = new Map();
  let nextVertex = 0;
  for (const faceId of Array.isArray(faceIds) ? faceIds : []) {
    const face = sourceHem?.faces?.[faceId];
    if (!Array.isArray(face)) continue;
    for (const sourceVertex of face) {
      if (!vertexMap.has(sourceVertex)) vertexMap.set(sourceVertex, nextVertex++);
    }
  }
  const groups = sourceState.groups.map(group => ({
    ...group,
    weights: group.weights
      .filter(([vertex]) => vertexMap.has(vertex))
      .map(([vertex, weight]) => [vertexMap.get(vertex), weight])
      .sort((a, b) => a[0] - b[0])
  }));
  const targetSignature = getVertexGroupTopologySignature(targetHem);
  return normalizeVertexGroupState({
    topologySignature: targetSignature,
    groups,
    invalidated: sourceState.invalidated
  }, targetHem?.positions?.length || 0, targetSignature);
}
