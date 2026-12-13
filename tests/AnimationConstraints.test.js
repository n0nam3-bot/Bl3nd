import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OBJECT_CONSTRAINT_LIMITS,
  OBJECT_CONSTRAINT_TYPES,
  applyObjectCopyConstraint,
  buildObjectConstraintEvaluationOrder,
  createObjectConstraintRecord,
  normalizeObjectConstraint,
  normalizeObjectConstraints,
  moveObjectConstraintRecord,
  removeObjectConstraintRecord,
  updateObjectConstraintRecord
} from '../src/core/AnimationConstraints.js';

const pose = (position = [0, 0, 0], quaternion = [0, 0, 0, 1], scale = [1, 1, 1]) => ({ position, quaternion, scale });
const constraint = (id, targetObjectId, extra = {}) => ({
  id, name: id, type: OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS, targetObjectId,
  enabled: true, influence: 1, space: 'local', axes: { x: true, y: true, z: true }, ...extra
});

test('constraint normalization bounds IDs, influence, space, axes and the per-object stack', () => {
  const normalized = normalizeObjectConstraint({
    id: 'copy-a', type: 'COPY_LOCATION', targetObjectId: 'object-2', influence: 1.7,
    space: 'invalid', axes: { x: false, y: true }
  });
  assert.equal(normalized.type, OBJECT_CONSTRAINT_TYPES.COPY_LOCATION);
  assert.equal(normalized.influence, 1);
  assert.equal(normalized.space, 'world');
  assert.deepEqual(normalized.axes, { x: false, y: true, z: true });
  assert.equal(normalizeObjectConstraint({ ...normalized, targetObjectId: 'not-an-object' }), null);
  assert.equal(normalizeObjectConstraint({ ...normalized, type: 'track_to' }), null);
  assert.equal(normalizeObjectConstraints(Array.from({ length: 12 }, (_, index) => constraint(`c${index}`, 'object-2'))).length, OBJECT_CONSTRAINT_LIMITS.perObject);
});

test('constraint creation enforces a unique readable name and valid positive influence', () => {
  const first = createObjectConstraintRecord({ id: 'constraint-a', name: 'Follow', type: 'copy_location', targetObjectId: 'object-2' });
  assert.equal(first.ok, true);
  const second = createObjectConstraintRecord({ id: 'constraint-b', name: 'Follow', type: 'copy_rotation', targetObjectId: 'object-3' }, first.constraints);
  assert.equal(second.ok, true);
  assert.equal(second.constraint.name, 'Follow 2');
  const zero = createObjectConstraintRecord({ type: 'copy_scale', targetObjectId: 'object-2', influence: 0 });
  assert.equal(zero.ok, false);
  const updated = updateObjectConstraintRecord(second.constraints, second.constraint.id, { enabled: false, axes: { x: true, y: false, z: true } });
  assert.equal(updated.changed, true);
  assert.equal(updated.constraint.enabled, false);
  assert.equal(updated.constraint.axes.y, false);
  const removed = removeObjectConstraintRecord(updated.constraints, first.constraint.id);
  assert.equal(removed.changed, true);
  assert.equal(removed.constraints.length, 1);
});

test('constraint stack ordering moves one record at a time and rejects boundary moves', () => {
  const source = [
    constraint('first', 'object-2', { name: 'First' }),
    constraint('second', 'object-3', { name: 'Second' }),
    constraint('third', 'object-4', { name: 'Third' })
  ];
  const movedUp = moveObjectConstraintRecord(source, 'third', 'up');
  assert.equal(movedUp.changed, true);
  assert.deepEqual(movedUp.constraints.map(item => item.id), ['first', 'third', 'second']);
  assert.deepEqual(source.map(item => item.id), ['first', 'second', 'third']);
  const movedDown = moveObjectConstraintRecord(movedUp.constraints, 'third', 'down');
  assert.deepEqual(movedDown.constraints.map(item => item.id), ['first', 'second', 'third']);
  assert.equal(moveObjectConstraintRecord(source, 'first', 'up').changed, false);
  assert.equal(moveObjectConstraintRecord(source, 'third', 'down').changed, false);
});

test('Copy Location, Scale and Transforms honor axis masks and influence', () => {
  const current = pose([1, 2, 3], [0, 0, 0, 1], [1, 2, 3]);
  const target = pose([5, 6, 7], [0, 0, 0, 1], [3, 4, 5]);
  const location = applyObjectCopyConstraint(current, target, constraint('loc', 'object-2', {
    type: 'copy_location', influence: 0.5, axes: { x: true, y: false, z: true }
  }));
  assert.deepEqual(location.position, [3, 2, 5]);
  assert.deepEqual(location.scale, current.scale);
  const scale = applyObjectCopyConstraint(current, target, constraint('scale', 'object-2', {
    type: 'copy_scale', influence: 0.5, axes: { x: false, y: true, z: true }
  }));
  assert.deepEqual(scale.scale, [1, 3, 4]);
  const transforms = applyObjectCopyConstraint(current, target, constraint('all', 'object-2', { influence: 0.25 }));
  assert.deepEqual(transforms.position, [2, 3, 4]);
  assert.deepEqual(transforms.scale, [1.5, 2.5, 3.5]);
});

test('Copy Rotation blends quaternions and supports per-axis Euler masks', () => {
  const quarterTurn = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  const half = applyObjectCopyConstraint(pose(), pose([0, 0, 0], quarterTurn), constraint('rot', 'object-2', {
    type: 'copy_rotation', influence: 0.5
  }));
  assert.ok(Math.abs(half.quaternion[2] - Math.sin(Math.PI / 8)) < 1e-6);
  assert.ok(Math.abs(half.quaternion[3] - Math.cos(Math.PI / 8)) < 1e-6);
  const noZ = applyObjectCopyConstraint(pose(), pose([0, 0, 0], quarterTurn), constraint('rot-x', 'object-2', {
    type: 'copy_rotation', axes: { x: false, y: false, z: true }
  }));
  assert.ok(Math.abs(noZ.quaternion[2] - quarterTurn[2]) < 1e-6);
});

test('disabled or zero-influence constraints leave their input pose untouched', () => {
  const current = pose([2, 3, 4]);
  const target = pose([20, 30, 40]);
  assert.deepEqual(applyObjectCopyConstraint(current, target, constraint('off', 'object-2', { enabled: false })), current);
  assert.deepEqual(applyObjectCopyConstraint(current, target, constraint('zero', 'object-2', { influence: 0 })), current);
});

test('constraint evaluation orders targets and parent dependencies before owners', () => {
  const a = { id: 'object-1' }, b = { id: 'object-2' }, c = { id: 'object-3', parent: a };
  const records = new Map([[a, []], [b, []], [c, [constraint('copy', 'object-2')]]]);
  const order = buildObjectConstraintEvaluationOrder([a, c, b], object => object.id, object => records.get(object));
  assert.equal(order.ok, true);
  assert.ok(order.order.indexOf(a) < order.order.indexOf(c));
  assert.ok(order.order.indexOf(b) < order.order.indexOf(c));
});

test('constraint dependency cycles are rejected without a partial evaluation order', () => {
  const a = { id: 'object-1' }, b = { id: 'object-2' };
  const records = new Map([
    [a, [constraint('to-b', 'object-2')]],
    [b, [constraint('to-a', 'object-1')]]
  ]);
  const result = buildObjectConstraintEvaluationOrder([a, b], object => object.id, object => records.get(object));
  assert.equal(result.ok, false);
  assert.match(result.reason, /cycle/i);
  assert.equal(result.order, undefined);
});
