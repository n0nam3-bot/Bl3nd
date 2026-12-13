import test from 'node:test';
import assert from 'node:assert/strict';
import {
  VERTEX_GROUP_LIMITS,
  assignVertexGroupWeights,
  createVertexGroupRecord,
  getVertexGroupTopologySignature,
  getVertexGroupWeightedVertices,
  normalizeVertexGroupState,
  remapVertexGroupStateForFaces,
  removeVertexGroupRecord,
  updateVertexGroupRecord
} from '../src/core/VertexGroups.js';

function mesh() {
  return {
    positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [2, 1, 0]],
    faces: [[0, 1, 2], [2, 3, 4]]
  };
}

function addGroup(state, hem, name) {
  const result = createVertexGroupRecord(state, hem.positions.length, getVertexGroupTopologySignature(hem), name);
  assert.equal(result.changed, true);
  return result;
}

test('topology signature ignores position edits but detects vertex and face connectivity changes', () => {
  const source = mesh();
  const signature = getVertexGroupTopologySignature(source);
  const moved = { ...source, positions: source.positions.map((point, index) => index === 1 ? [4, 5, 6] : point) };
  assert.equal(getVertexGroupTopologySignature(moved), signature);
  assert.notEqual(getVertexGroupTopologySignature({ ...source, faces: [[0, 1, 3], [2, 3, 4]] }), signature);
  assert.notEqual(getVertexGroupTopologySignature({ ...source, positions: source.positions.slice(0, 4) }), signature);
});

test('group creation uses bounded unique IDs and case-insensitive names', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const first = addGroup({ groups: [] }, hem, 'Arm');
  const second = addGroup(first.state, hem, 'arm');
  assert.equal(first.group.id, 'group-1');
  assert.equal(second.group.id, 'group-2');
  assert.equal(second.group.name, 'arm.002');
  assert.equal(second.state.groups.length, 2);
  assert.equal(VERTEX_GROUP_LIMITS.groupsPerMesh, 64);
  let state = second.state;
  for (let index = 2; index < VERTEX_GROUP_LIMITS.groupsPerMesh; index++) state = addGroup(state, hem, `Group ${index + 1}`).state;
  const blocked = createVertexGroupRecord(state, hem.positions.length, signature, 'Over Limit');
  assert.equal(blocked.changed, false);
  assert.match(blocked.reason, /64 vertex groups/);
});

test('weights assign, clamp, replace and remove without mutating the input snapshot', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const created = addGroup({ groups: [] }, hem, 'Root');
  const assigned = assignVertexGroupWeights(created.state, created.group.id, [0, 2, 2], 1.6, hem.positions.length, signature);
  assert.equal(assigned.changed, true);
  assert.deepEqual(assigned.group.weights, [[0, 1], [2, 1]]);
  assert.deepEqual(created.state.groups[0].weights, []);
  assert.deepEqual(getVertexGroupWeightedVertices(assigned.state, created.group.id, hem.positions.length, signature), [0, 2]);
  const changed = assignVertexGroupWeights(assigned.state, created.group.id, [2], 0.25, hem.positions.length, signature);
  assert.deepEqual(changed.group.weights, [[0, 1], [2, 0.25]]);
  const removed = assignVertexGroupWeights(changed.state, created.group.id, [0], 0, hem.positions.length, signature);
  assert.deepEqual(removed.group.weights, [[2, 0.25]]);
});

test('one vertex accepts at most four group influences and rejects a fifth assignment', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  let state = normalizeVertexGroupState(null, hem.positions.length, signature);
  for (let index = 0; index < VERTEX_GROUP_LIMITS.influencesPerVertex; index++) {
    const created = addGroup(state, hem, `Influence ${index + 1}`);
    const assigned = assignVertexGroupWeights(created.state, created.group.id, [3], 0.2 + index * 0.1, hem.positions.length, signature);
    assert.equal(assigned.changed, true);
    state = assigned.state;
  }
  const fifth = addGroup(state, hem, 'Fifth');
  const blocked = assignVertexGroupWeights(fifth.state, fifth.group.id, [3], 0.5, hem.positions.length, signature);
  assert.equal(blocked.changed, false);
  assert.match(blocked.reason, /4 group influences/);
  assert.equal(fifth.state.groups[4].weights.length, 0);
});

test('bone binding is paired, rename is unique, and removal clears all group data', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const first = addGroup({ groups: [] }, hem, 'Pelvis');
  const bound = updateVertexGroupRecord(first.state, first.group.id, { armatureId: 'armature-a', boneId: 'pelvis' }, hem.positions.length, signature);
  assert.equal(bound.changed, true);
  assert.deepEqual([bound.group.armatureId, bound.group.boneId], ['armature-a', 'pelvis']);
  const halfBinding = updateVertexGroupRecord(bound.state, first.group.id, { boneId: null }, hem.positions.length, signature);
  assert.equal(halfBinding.changed, true);
  assert.deepEqual([halfBinding.group.armatureId, halfBinding.group.boneId], [null, null]);
  const inverseBindMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 2, 3, 4, 1];
  const boundWithMatrix = { ...bound.state, groups: bound.state.groups.map(group => ({ ...group, inverseBindMatrix })) };
  const renamed = updateVertexGroupRecord(boundWithMatrix, first.group.id, { name: 'Hips' }, hem.positions.length, signature);
  assert.equal(renamed.group.name, 'Hips');
  assert.deepEqual(renamed.group.inverseBindMatrix, inverseBindMatrix);
  const rebound = updateVertexGroupRecord(renamed.state, first.group.id, { armatureId: 'armature-b', boneId: 'spine' }, hem.positions.length, signature);
  assert.equal(rebound.changed, true);
  assert.equal(rebound.group.inverseBindMatrix, null);
  const duplicate = addGroup(renamed.state, hem, 'Spine');
  const invalidRename = updateVertexGroupRecord(duplicate.state, duplicate.group.id, { name: 'hips' }, hem.positions.length, signature);
  assert.equal(invalidRename.changed, false);
  const removed = removeVertexGroupRecord(bound.state, first.group.id, hem.positions.length, signature);
  assert.equal(removed.changed, true);
  assert.equal(removed.state.groups.length, 0);
});

test('topology changes clear stale weights but retain group identity and bone binding', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const created = addGroup({ groups: [] }, hem, 'UpperArm');
  const bound = updateVertexGroupRecord(created.state, created.group.id, { armatureId: 'rig-1', boneId: 'arm' }, hem.positions.length, signature);
  const weighted = assignVertexGroupWeights(bound.state, created.group.id, [1, 2], 0.8, hem.positions.length, signature);
  const changedHem = { ...hem, faces: [[0, 1, 3], [2, 3, 4]] };
  const invalidated = normalizeVertexGroupState(weighted.state, changedHem.positions.length, getVertexGroupTopologySignature(changedHem));
  assert.equal(invalidated.invalidated, true);
  assert.equal(invalidated.groups.length, 1);
  assert.equal(invalidated.groups[0].weights.length, 0);
  assert.deepEqual([invalidated.groups[0].armatureId, invalidated.groups[0].boneId], ['rig-1', 'arm']);
  const reassigned = assignVertexGroupWeights(invalidated, created.group.id, [3], 0.5, changedHem.positions.length, getVertexGroupTopologySignature(changedHem));
  assert.equal(reassigned.changed, true);
  assert.equal(reassigned.state.invalidated, false);
  assert.deepEqual(reassigned.group.weights, [[3, 0.5]]);
});

test('Separate Selection remaps weights to both compacted vertex-index spaces', () => {
  const source = mesh();
  const signature = getVertexGroupTopologySignature(source);
  const created = addGroup({ groups: [] }, source, 'Body');
  const weighted = assignVertexGroupWeights(created.state, created.group.id, [0, 2, 4], 0.75, source.positions.length, signature);
  const selected = { positions: [source.positions[0], source.positions[1], source.positions[2]], faces: [[0, 1, 2]] };
  const remaining = { positions: [source.positions[2], source.positions[3], source.positions[4]], faces: [[0, 1, 2]] };
  const selectedState = remapVertexGroupStateForFaces(weighted.state, source, [0], selected);
  const remainingState = remapVertexGroupStateForFaces(weighted.state, source, [1], remaining);
  assert.deepEqual(selectedState.groups[0].weights, [[0, 0.75], [2, 0.75]]);
  assert.deepEqual(remainingState.groups[0].weights, [[0, 0.75], [2, 0.75]]);
  assert.equal(selectedState.topologySignature, getVertexGroupTopologySignature(selected));
  assert.equal(remainingState.topologySignature, getVertexGroupTopologySignature(remaining));
});

test('malformed records and weights are bounded, deduplicated and normalized safely', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const normalized = normalizeVertexGroupState({
    topologySignature: signature,
    groups: [
      { id: 'safe', name: ' Safe ', weights: [[0, 0.5], [0, 0.8], [99, 1], [-1, 1], [1, NaN]] },
      { id: 'safe', name: 'Duplicate', weights: [[1, 1]] },
      { id: 'bad id', name: 'Bad Id', weights: [[1, 1]] }
    ]
  }, hem.positions.length, signature);
  assert.equal(normalized.groups.length, 1);
  assert.equal(normalized.groups[0].name, 'Safe');
  assert.deepEqual(normalized.groups[0].weights, [[0, 0.8]]);
});


test('inverse-bind matrices are retained only for valid bone bindings and finite 4x4 data', () => {
  const hem = mesh();
  const signature = getVertexGroupTopologySignature(hem);
  const matrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 1, 2, 3, 1];
  const normalized = normalizeVertexGroupState({
    topologySignature: signature,
    groups: [
      { id: 'bound', name: 'Bound', armatureId: 'rig', boneId: 'bone', inverseBindMatrix: matrix },
      { id: 'bad-matrix', name: 'Bad Matrix', armatureId: 'rig', boneId: 'bone', inverseBindMatrix: [...matrix.slice(0, 15), NaN] },
      { id: 'unbound', name: 'Unbound', inverseBindMatrix: matrix }
    ]
  }, hem.positions.length, signature);
  assert.deepEqual(normalized.groups[0].inverseBindMatrix, matrix);
  assert.equal(normalized.groups[1].inverseBindMatrix, null);
  assert.equal(normalized.groups[2].inverseBindMatrix, null);
});
