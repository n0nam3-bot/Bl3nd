import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OBJECT_CONSTRAINT_LIMITS,
  OBJECT_CONSTRAINT_TYPES,
  applyObjectCopyConstraint,
  applyObjectLimitConstraint,
  applyObjectChildOfConstraint,
  applyObjectTrackToConstraint,
  deriveObjectCopyConstraintOffset,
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
  const track = normalizeObjectConstraint({ ...normalized, type: 'track_to', space: 'local', trackAxis: '-z', upAxis: 'z' });
  assert.equal(track.space, 'world');
  assert.equal(track.trackAxis, '-z');
  assert.notEqual(track.trackAxis.replace('-', ''), track.upAxis);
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


test('Copy constraints preserve the original relative pose when Maintain Offset is enabled', () => {
  const owner = pose([8, 4, 2], [0, 0, Math.SQRT1_2, Math.SQRT1_2], [2, 3, 4]);
  const target = pose([3, 1, -2], [0, 0, 0, 1], [1, 1, 1]);
  const offset = deriveObjectCopyConstraintOffset(owner, target);
  assert.deepEqual(offset.position, [5, 3, 4]);
  assert.deepEqual(offset.scale, [1, 2, 3]);
  const record = {
    ...constraint('offset', 'object-2', { maintainOffset: true, offset, type: 'copy_transforms' })
  };
  const initial = applyObjectCopyConstraint(owner, target, record);
  assert.ok(initial.position.every((value, index) => Math.abs(value - owner.position[index]) < 1e-7));
  assert.ok(initial.scale.every((value, index) => Math.abs(value - owner.scale[index]) < 1e-7));
  assert.ok(Math.abs(Math.abs(initial.quaternion[2]) - Math.abs(owner.quaternion[2])) < 1e-7);
  const movedTarget = pose([13, 6, 0], [0, 0, Math.SQRT1_2, Math.SQRT1_2], [2, 2, 2]);
  const moved = applyObjectCopyConstraint(owner, movedTarget, record);
  assert.deepEqual(moved.position, [18, 9, 4]);
  assert.deepEqual(moved.scale, [3, 4, 5]);
});

test('Maintain Offset can be disabled without mutating its original source record', () => {
  const offset = deriveObjectCopyConstraintOffset(pose([5, 0, 0]), pose([2, 0, 0]));
  const original = constraint('offset', 'object-2', { maintainOffset: true, offset });
  const updated = updateObjectConstraintRecord([original], 'offset', { maintainOffset: false, offset: null });
  assert.equal(updated.changed, true);
  assert.equal(updated.constraint.maintainOffset, false);
  assert.equal(updated.constraint.offset, null);
  assert.equal(original.maintainOffset, true);
  assert.deepEqual(original.offset.position, [3, 0, 0]);
});

function rotateVectorByQuaternion(vector, quaternion) {
  const [x, y, z, w] = quaternion;
  const u = [x, y, z];
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const uv = cross(u, vector), uuv = cross(u, uv);
  return vector.map((value, index) => value + 2 * (w * uv[index] + uuv[index]));
}

test('Track To aims each selected local track axis at the target with a deterministic up basis', () => {
  const current = pose([0, 0, 0]);
  const target = pose([10, 0, 0]);
  const result = applyObjectTrackToConstraint(current, target, constraint('track', 'object-2', {
    type: 'track_to', space: 'world', trackAxis: '-z', upAxis: 'y'
  }));
  const aimed = rotateVectorByQuaternion([0, 0, -1], result.quaternion);
  assert.ok(Math.abs(aimed[0] - 1) < 1e-6);
  assert.ok(Math.abs(aimed[1]) < 1e-6);
  assert.ok(Math.abs(aimed[2]) < 1e-6);
  const up = rotateVectorByQuaternion([0, 1, 0], result.quaternion);
  assert.ok(up[2] > 0.999);
  assert.deepEqual(result.position, current.position);
  assert.deepEqual(result.scale, current.scale);
});

test('Track To respects Influence, axis choices and degenerate target direction', () => {
  const current = pose();
  const target = pose([0, 5, 0]);
  const full = applyObjectTrackToConstraint(current, target, constraint('track-full', 'object-2', {
    type: 'track_to', trackAxis: 'x', upAxis: 'z'
  }));
  const half = applyObjectTrackToConstraint(current, target, constraint('track-half', 'object-2', {
    type: 'track_to', trackAxis: 'x', upAxis: 'z', influence: 0.5
  }));
  assert.ok(Math.abs(rotateVectorByQuaternion([1, 0, 0], full.quaternion)[1] - 1) < 1e-6);
  assert.notDeepEqual(half.quaternion, full.quaternion);
  assert.deepEqual(applyObjectTrackToConstraint(current, current, constraint('track-zero', 'object-2', { type: 'track_to' })), current);
  assert.deepEqual(applyObjectTrackToConstraint(current, target, constraint('track-off', 'object-2', { type: 'track_to', enabled: false })), current);
});

test('Maintain Offset composes target rotation with the captured relative quaternion', () => {
  const quarter = [0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)];
  const eighth = [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)];
  const owner = pose([4, 2, 0], quarter, [1, 1, 1]);
  const target = pose([1, 1, 0], eighth, [1, 1, 1]);
  const offset = deriveObjectCopyConstraintOffset(owner, target);
  const result = applyObjectCopyConstraint(owner, pose([5, 2, 0], quarter, [1, 1, 1]), constraint('relative-rotation', 'object-2', {
    type: 'copy_rotation', maintainOffset: true, offset
  }));
  const expectedAngle = Math.PI * 3 / 4;
  assert.ok(Math.abs(result.quaternion[2] - Math.sin(expectedAngle / 2)) < 1e-6);
  assert.ok(Math.abs(result.quaternion[3] - Math.cos(expectedAngle / 2)) < 1e-6);
});

test('Track To supports every signed local axis and all independent Up Axis choices', () => {
  const current = pose();
  const targetPosition = [1, 2, 3];
  const directionLength = Math.hypot(...targetPosition);
  const direction = targetPosition.map(value => value / directionLength);
  const signedAxes = ['-x', 'x', '-y', 'y', '-z', 'z'];
  const vectorFor = axis => {
    const sign = axis.startsWith('-') ? -1 : 1;
    const vector = [0, 0, 0]; vector[['x', 'y', 'z'].indexOf(axis.replace('-', ''))] = sign; return vector;
  };
  for (const trackAxis of signedAxes) {
    const trackName = trackAxis.replace('-', '');
    const upAxis = trackName === 'x' ? 'z' : trackName === 'y' ? 'x' : 'y';
    const output = applyObjectTrackToConstraint(current, pose(targetPosition), constraint(`track-${trackAxis}`, 'object-2', {
      type: 'track_to', trackAxis, upAxis
    }));
    const aimed = rotateVectorByQuaternion(vectorFor(trackAxis), output.quaternion);
    const alignment = aimed.reduce((sum, value, index) => sum + value * direction[index], 0);
    assert.ok(alignment > 0.999999, `${trackAxis} should point at the target`);
    const referenceUp = [0, 0, 1];
    const projection = referenceUp.map((value, index) => value - direction[index] * direction[2]);
    const projectionLength = Math.hypot(...projection);
    const expectedUp = projection.map(value => value / projectionLength);
    const actualUp = rotateVectorByQuaternion(vectorFor(upAxis), output.quaternion);
    const upAlignment = actualUp.reduce((sum, value, index) => sum + value * expectedUp[index], 0);
    assert.ok(upAlignment > 0.999, `${trackAxis} should preserve the selected up basis`);
  }
  const vertical = applyObjectTrackToConstraint(current, pose([0, 0, 10]), constraint('track-vertical', 'object-2', {
    type: 'track_to', trackAxis: '-z', upAxis: 'y'
  }));
  const verticalUp = rotateVectorByQuaternion([0, 1, 0], vertical.quaternion);
  assert.ok(verticalUp[1] > 0.999, 'vertical singularity uses deterministic +Y world up');
});


test('Limit Location and Limit Scale support targetless per-axis minimum and maximum bounds', () => {
  const sanitizedLimit = normalizeObjectConstraint({ type: 'limit_location', targetObjectId: 'object-9' });
  assert.equal(sanitizedLimit.targetObjectId, '');
  const location = createObjectConstraintRecord({ type: 'limit_location', influence: 1 });
  assert.equal(location.ok, true);
  assert.equal(location.constraint.targetObjectId, '');
  const limitedLocation = applyObjectLimitConstraint(pose([5, -4, 2]), {
    ...location.constraint,
    limits: { min: [0, 0, 0], max: [3, 0, 0], useMin: { x: true, y: false, z: false }, useMax: { x: true, y: false, z: false } }
  });
  assert.deepEqual(limitedLocation.position, [3, -4, 2]);
  const scale = normalizeObjectConstraint({
    id: 'limit-scale', type: 'limit_scale', targetObjectId: '', influence: 1,
    limits: { min: [0.5, 0, 0], max: [2, 0, 0], useMin: { x: true }, useMax: { x: true } }
  });
  assert.ok(scale);
  assert.deepEqual(applyObjectLimitConstraint(pose([0, 0, 0], [0, 0, 0, 1], [0.1, 4, 3]), scale).scale, [0.5, 4, 3]);
});

test('Limit constraints blend by Influence and leave unenabled axes and disabled records unchanged', () => {
  const current = pose([8, -8, 3]);
  const record = normalizeObjectConstraint({
    id: 'limit-half', type: 'limit_location', targetObjectId: '', influence: 0.5,
    limits: { min: [-2, 0, 0], max: [2, 0, 0], useMin: { x: true }, useMax: { x: true } }
  });
  assert.deepEqual(applyObjectLimitConstraint(current, record).position, [5, -8, 3]);
  assert.deepEqual(applyObjectLimitConstraint(current, { ...record, enabled: false }), current);
  assert.deepEqual(applyObjectLimitConstraint(current, normalizeObjectConstraint({ ...record, limits: { ...record.limits, useMin: {}, useMax: {} } })).position, current.position);
});

test('Limit Rotation clamps XYZ Euler degree-derived bounds through normalized quaternions', () => {
  const current = pose([0, 0, 0], [0, 0, Math.sin(Math.PI / 3), Math.cos(Math.PI / 3)]);
  const record = normalizeObjectConstraint({
    id: 'limit-rotation', type: 'limit_rotation', targetObjectId: '', influence: 1,
    limits: { min: [-Math.PI, -Math.PI, -Math.PI], max: [Math.PI, Math.PI, Math.PI / 4], useMin: {}, useMax: { z: true } }
  });
  const limited = applyObjectLimitConstraint(current, record);
  const expected = [0, 0, Math.sin(Math.PI / 8), Math.cos(Math.PI / 8)];
  assert.ok(limited.quaternion.every((value, index) => Math.abs(value - expected[index]) < 1e-6));
});

test('Child Of requires a valid inverse, stays in World Space and blends the captured relation', () => {
  const matrixIdentity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
  assert.equal(normalizeObjectConstraint({ id: 'bad-child', type: 'child_of', targetObjectId: 'object-2' }), null);
  const record = normalizeObjectConstraint({
    id: 'child', type: 'child_of', targetObjectId: 'object-2', space: 'local', influence: 0.5,
    childOfInverseMatrix: matrixIdentity
  });
  assert.equal(record.space, 'world');
  const result = applyObjectChildOfConstraint(pose([0, 0, 0]), pose([10, 4, 2], [0, 0, Math.SQRT1_2, Math.SQRT1_2], [3, 3, 3]), record);
  assert.deepEqual(result.position, [5, 2, 1]);
  assert.deepEqual(result.scale, [2, 2, 2]);
  assert.ok(Math.abs(result.quaternion[2] - Math.sin(Math.PI / 8)) < 1e-6);
  assert.ok(Math.abs(result.quaternion[3] - Math.cos(Math.PI / 8)) < 1e-6);
});

test('targetless Limit constraints do not create dependency edges or block unrelated target ordering', () => {
  const owner = { id: 'object-1' }, target = { id: 'object-2' };
  const limit = normalizeObjectConstraint({ id: 'limit', type: 'limit_location', targetObjectId: '' });
  const result = buildObjectConstraintEvaluationOrder([owner, target], object => object.id, object => object === owner ? [limit] : []);
  assert.equal(result.ok, true);
  assert.equal(result.order.length, 2);
});


test('Limit bounds normalize inverted ranges and clamp rotation limits to the Euler domain', () => {
  const clamped = normalizeObjectConstraint({
    id: 'limit-clamped', type: 'limit_rotation', targetObjectId: '',
    limits: { min: [0, -9, -1], max: [1, 9, 4], useMin: {}, useMax: {} }
  });
  assert.deepEqual(clamped.limits.min, [-Math.PI, -Math.PI, -Math.PI]);
  assert.deepEqual(clamped.limits.max, [Math.PI, Math.PI, Math.PI]);
  const inverted = normalizeObjectConstraint({
    id: 'limit-inverted', type: 'limit_rotation', targetObjectId: '',
    limits: { min: [1.5, -1, -1], max: [1, 1, 1], useMin: {}, useMax: {} }
  });
  assert.equal(inverted.limits.min[0], 1);
  assert.equal(inverted.limits.max[0], 1.5);
});
