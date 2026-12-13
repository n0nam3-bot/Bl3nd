import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SKINNING_LIMITS,
  deformVertexPositionsCPU,
  getSkinningBindingKey,
  normalizeInverseBindMatrix
} from '../src/core/Skinning.js';

const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
const translate = (x, y, z) => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1];
const group = (id, weights, inverseBindMatrix = identity, armatureId = 'rig', boneId = 'bone') => ({ id, weights, inverseBindMatrix, armatureId, boneId });

test('normalizes only finite bounded 4x4 inverse-bind matrices', () => {
  assert.deepEqual(normalizeInverseBindMatrix(identity), identity);
  assert.equal(normalizeInverseBindMatrix(identity.slice(1)), null);
  assert.equal(normalizeInverseBindMatrix(identity.map((value, index) => index === 4 ? NaN : value)), null);
  assert.equal(normalizeInverseBindMatrix(identity.map((value, index) => index === 0 ? 0 : value)), null);
  assert.equal(normalizeInverseBindMatrix(identity.map(value => value * 1e13)), null);
});

test('binding keys require both armature and bone identifiers', () => {
  assert.equal(getSkinningBindingKey('rig-a', 'bone-a'), 'rig-a\u0000bone-a');
  assert.equal(getSkinningBindingKey('rig-a', ''), '');
  assert.equal(getSkinningBindingKey(null, 'bone-a'), '');
});

test('identity pose and identity inverse bind preserve every source coordinate', () => {
  const source = [0, 0, 0, 1, 2, 3, -2, 4, 1];
  const result = deformVertexPositionsCPU(source, [group('root', [[0, 1], [1, 0.75]])], new Map([[getSkinningBindingKey('rig', 'bone'), identity]]));
  assert.equal(result.ok, true);
  assert.deepEqual([...result.positions], source);
  assert.equal(result.influencedVertices, 2);
});

test('single full-weight bone translates a vertex in mesh local space', () => {
  const result = deformVertexPositionsCPU([1, 2, 3], [group('root', [[0, 1]])], new Map([[getSkinningBindingKey('rig', 'bone'), translate(4, -2, 1)]]));
  assert.equal(result.ok, true);
  assert.deepEqual([...result.positions], [5, 0, 4]);
});

test('inverse bind is applied after the current pose matrix', () => {
  const inverseBind = translate(-2, 0, 0);
  const pose = translate(6, 0, 0);
  const result = deformVertexPositionsCPU([2, 0, 0], [group('root', [[0, 1]], inverseBind)], new Map([[getSkinningBindingKey('rig', 'bone'), pose]]));
  assert.equal(result.ok, true);
  assert.deepEqual([...result.positions], [6, 0, 0]);
});

test('partial weights blend with the unchanged source position', () => {
  const result = deformVertexPositionsCPU([0, 0, 0], [group('root', [[0, 0.25]])], new Map([[getSkinningBindingKey('rig', 'bone'), translate(8, 0, 0)]]));
  assert.deepEqual([...result.positions], [2, 0, 0]);
});

test('independent bone influences blend deterministically', () => {
  const other = getSkinningBindingKey('rig', 'other');
  const result = deformVertexPositionsCPU([0, 0, 0], [
    group('b', [[0, 0.25]], identity, 'rig', 'bone'),
    group('a', [[0, 0.75]], identity, 'rig', 'other')
  ], new Map([
    [getSkinningBindingKey('rig', 'bone'), translate(4, 0, 0)],
    [other, translate(0, 8, 0)]
  ]));
  assert.deepEqual([...result.positions], [1, 6, 0]);
});

test('influence totals above one are normalized and fifth influences are ignored deterministically', () => {
  const groups = [
    group('a', [[0, 0.5]], identity, 'r', 'a'),
    group('b', [[0, 0.5]], identity, 'r', 'b'),
    group('c', [[0, 0.5]], identity, 'r', 'c'),
    group('d', [[0, 0.5]], identity, 'r', 'd'),
    group('e', [[0, 0.1]], identity, 'r', 'e')
  ];
  const poses = new Map([
    [getSkinningBindingKey('r', 'a'), translate(2, 0, 0)],
    [getSkinningBindingKey('r', 'b'), translate(4, 0, 0)],
    [getSkinningBindingKey('r', 'c'), translate(6, 0, 0)],
    [getSkinningBindingKey('r', 'd'), translate(8, 0, 0)],
    [getSkinningBindingKey('r', 'e'), translate(100, 0, 0)]
  ]);
  const result = deformVertexPositionsCPU([0, 0, 0], groups, poses);
  assert.equal(result.ok, true);
  assert.deepEqual([...result.positions], [5, 0, 0]);
});

test('vertices without valid bound groups remain unchanged', () => {
  const result = deformVertexPositionsCPU([1, 2, 3, 4, 5, 6], [
    group('unbound', [[0, 1]], identity, null, null),
    group('missing', [[1, 1]], identity, 'rig', 'missing')
  ], new Map());
  assert.equal(result.ok, true);
  assert.deepEqual([...result.positions], [1, 2, 3, 4, 5, 6]);
  assert.equal(result.influencedVertices, 0);
});

test('malformed source positions and excessive mesh sizes are rejected safely', () => {
  assert.equal(deformVertexPositionsCPU([0, NaN, 0], [], new Map()).ok, false);
  assert.equal(deformVertexPositionsCPU([0, 0], [], new Map()).ok, false);
  const huge = new Float32Array((SKINNING_LIMITS.verticesPerMesh + 1) * 3);
  const result = deformVertexPositionsCPU(huge, [], new Map());
  assert.equal(result.ok, false);
  assert.match(result.reason, /250000 vertices/);
});
