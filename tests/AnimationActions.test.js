import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_ACTION_LIMITS,
  createAnimationActionRecord,
  deleteAnimationActionRecord,
  duplicateAnimationActionRecord,
  normalizeAnimationActions,
  renameAnimationActionRecord
} from '../src/core/AnimationActions.js';

const transformKeys = () => [
  { frame: 2, position: [1, 2, 3], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'BEZIER', curveHandles: { 'location.x': { out: { time: 0.2, value: 4 } } }, handleModes: { 'location.x': { out: 'FREE' } } },
  { frame: 18, position: [8, 9, 10], quaternion: [0, 0.7071068, 0, 0.7071068], scale: [2, 2, 2], interpolation: 'CONSTANT' }
];
const materialKeys = () => [
  { frame: 1, color: 0x123456, roughness: 0.25, metalness: 0.4, detailStrength: 1.3, interpolation: 'LINEAR' },
  { frame: 9, color: 0xfedcba, roughness: 0.8, metalness: 0.2, detailStrength: 1.8, interpolation: 'BEZIER', curveHandles: { roughness: { in: { time: 0.3, value: 0.5 } } } }
];

const action = (id, name = 'Walk', kind = 'transform', keyframes = transformKeys()) => ({ id, name, kind, sourceLabel: 'Cube Transform', keyframes });

test('named Actions normalize complete Transform records and retain quaternion, interpolation and handle metadata', () => {
  const source = action('action-1');
  const result = createAnimationActionRecord([], source);
  assert.equal(result.ok, true);
  assert.equal(result.action.name, 'Walk');
  const expected = transformKeys();
  assert.deepEqual(result.action.keyframes[0], expected[0]);
  assert.deepEqual(result.action.keyframes[1].position, expected[1].position);
  assert.deepEqual(result.action.keyframes[1].scale, expected[1].scale);
  assert.equal(result.action.keyframes[1].interpolation, expected[1].interpolation);
  assert.ok(Math.abs(result.action.keyframes[1].quaternion[1] - 0.7071068) < 1e-7);
  assert.ok(Math.abs(result.action.keyframes[1].quaternion[3] - 0.7071068) < 1e-7);
  assert.notEqual(result.action.keyframes, source.keyframes);
  assert.notEqual(result.action.keyframes[0].curveHandles, source.keyframes[0].curveHandles);
  result.action.keyframes[0].curveHandles['location.x'].out.value = 999;
  assert.equal(source.keyframes[0].curveHandles['location.x'].out.value, 4);
});

test('named Material Actions retain PBR values, packed color and Bezier records', () => {
  const result = createAnimationActionRecord([], action('action-2', 'Surface', 'material', materialKeys()));
  assert.equal(result.ok, true);
  assert.deepEqual(result.action.keyframes, materialKeys());
  assert.equal(result.action.keyframes[1].color, 0xfedcba);
  assert.equal(result.action.keyframes[1].curveHandles.roughness.in.value, 0.5);
});

test('Action normalization rejects invalid IDs and empty or invalid tracks, and bounds library size', () => {
  const source = [
    action('bad id'), action('action-empty', 'Empty', 'transform', []),
    ...Array.from({ length: 70 }, (_, index) => action(`action-${index + 1}`, `Action ${index + 1}`))
  ];
  const normalized = normalizeAnimationActions(source);
  assert.equal(normalized.length, ANIMATION_ACTION_LIMITS.actions);
  assert.ok(normalized.every(item => item.keyframes.length > 0));
});

test('duplicate Actions receive a unique name and detached full keyframe records', () => {
  const created = createAnimationActionRecord([], action('action-1'));
  const duplicate = duplicateAnimationActionRecord(created.actions, 'action-1', 'action-2');
  assert.equal(duplicate.changed, true);
  assert.equal(duplicate.action.name, 'Walk Copy');
  duplicate.action.keyframes[0].position[0] = 500;
  assert.equal(created.actions[0].keyframes[0].position[0], 1);
  const duplicateAgain = duplicateAnimationActionRecord(duplicate.actions, 'action-1', 'action-3');
  assert.equal(duplicateAgain.action.name, 'Walk Copy 2');
});

test('rename sanitizes names and prevents case-insensitive duplicates', () => {
  const created = createAnimationActionRecord([], action('action-1'));
  const second = createAnimationActionRecord(created.actions, action('action-2', 'Idle'));
  const renamed = renameAnimationActionRecord(second.actions, 'action-2', '  walk\u0000  ');
  assert.equal(renamed.changed, true);
  assert.equal(renamed.action.name, 'walk 2');
  const noChange = renameAnimationActionRecord(renamed.actions, 'action-2', 'walk 2');
  assert.equal(noChange.changed, false);
});

test('delete removes only the chosen Action and rejects a stale ID', () => {
  const first = createAnimationActionRecord([], action('action-1'));
  const second = createAnimationActionRecord(first.actions, action('action-2', 'Idle'));
  const removed = deleteAnimationActionRecord(second.actions, 'action-1');
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.actions.map(item => item.id), ['action-2']);
  assert.equal(deleteAnimationActionRecord(removed.actions, 'missing').changed, false);
});

test('named Actions enforce the 64-item cap on creation and duplication', () => {
  const actions = Array.from({ length: ANIMATION_ACTION_LIMITS.actions }, (_, index) => action(`action-${index + 1}`, `A${index + 1}`));
  assert.equal(createAnimationActionRecord(actions, action('action-65')).ok, false);
  assert.equal(duplicateAnimationActionRecord(actions, 'action-1', 'action-66').changed, false);
});
