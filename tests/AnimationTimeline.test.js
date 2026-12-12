import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_MAX_KEYFRAMES_PER_OBJECT,
  ANIMATION_MAX_TRACKS,
  DEFAULT_ANIMATION_SETTINGS,
  evaluateTransformKeyframes,
  getTransformKeyframeAt,
  hasTransformKeyframe,
  insertTransformKeyframe,
  moveTransformKeyframe,
  normalizeAnimationSettings,
  normalizeTransformKeyframes,
  removeTransformKeyframe,
  setTransformKeyframeInterpolation
} from '../src/core/AnimationTimeline.js';

const pose = (frame, position, quaternion = [0, 0, 0, 1], scale = [1, 1, 1]) => ({ frame, position, quaternion, scale });

test('timeline settings are bounded and older scenes receive compatible defaults', () => {
  assert.deepEqual(normalizeAnimationSettings(), { ...DEFAULT_ANIMATION_SETTINGS, autoKey: false });
  assert.deepEqual(normalizeAnimationSettings({ startFrame: -50, endFrame: 5000, fps: 999 }), { startFrame: 1, endFrame: 1000, fps: 60, autoKey: false });
  assert.deepEqual(normalizeAnimationSettings({ startFrame: 20, endFrame: 4, fps: 0 }), { startFrame: 20, endFrame: 21, fps: 1, autoKey: false });
  assert.equal(normalizeAnimationSettings({ autoKey: true }).autoKey, true);
  assert.equal(normalizeAnimationSettings({ autoKey: 'true' }).autoKey, false);
});

test('keyframes normalize, sort, deduplicate by frame and reject malformed transforms', () => {
  const values = normalizeTransformKeyframes([
    pose(20, [20, 0, 0]),
    pose(1, [1, 0, 0]),
    pose(20, [21, 0, 0]),
    { frame: 30, position: [1, 2], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] },
    pose(0, [0, 0, 0]),
    pose(5, [5, 0, 0], [0, 0, 0, 2])
  ]);
  assert.deepEqual(values.map(item => item.frame), [1, 5, 20]);
  assert.deepEqual(values[1].quaternion, [0, 0, 0, 1]);
  assert.deepEqual(values[2].position, [21, 0, 0]);
});

test('insert keyframe creates sorted keys and replaces the pose at the same frame', () => {
  const initial = insertTransformKeyframe([], 24, pose(24, [2, 0, 0])).keyframes;
  const added = insertTransformKeyframe(initial, 1, pose(1, [0, 0, 0]));
  assert.equal(added.ok, true);
  assert.equal(added.updated, false);
  assert.deepEqual(added.keyframes.map(item => item.frame), [1, 24]);
  const replaced = insertTransformKeyframe(added.keyframes, 24, pose(24, [9, 0, 0]));
  assert.equal(replaced.updated, true);
  assert.deepEqual(replaced.keyframes[1].position, [9, 0, 0]);
});

test('keyframe cap rejects a new key but allows updating an existing frame', () => {
  const keys = Array.from({ length: ANIMATION_MAX_KEYFRAMES_PER_OBJECT }, (_, index) => pose(index + 1, [index, 0, 0]));
  assert.equal(insertTransformKeyframe(keys, 500, pose(500, [0, 0, 0])).ok, false);
  assert.equal(insertTransformKeyframe(keys, 60, pose(60, [60, 0, 0])).ok, true);
  assert.equal(ANIMATION_MAX_TRACKS, 256);
});

test('remove keyframe leaves other frames untouched and reports no-op deletes', () => {
  const keys = normalizeTransformKeyframes([pose(1, [0, 0, 0]), pose(20, [2, 0, 0])]);
  const removed = removeTransformKeyframe(keys, 1);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.keyframes.map(item => item.frame), [20]);
  assert.equal(removeTransformKeyframe(removed.keyframes, 1).changed, false);
});

test('evaluation holds endpoints and interpolates position and scale linearly', () => {
  const keys = [pose(10, [0, 2, 4], [0, 0, 0, 1], [1, 1, 1]), pose(30, [10, 4, 0], [0, 0, 0, 1], [3, 5, 7])];
  assert.deepEqual(evaluateTransformKeyframes(keys, 1).position, [0, 2, 4]);
  assert.deepEqual(evaluateTransformKeyframes(keys, 40).scale, [3, 5, 7]);
  const middle = evaluateTransformKeyframes(keys, 20);
  assert.deepEqual(middle.position, [5, 3, 2]);
  assert.deepEqual(middle.scale, [2, 3, 4]);
});

test('rotation interpolation uses normalized shortest-path quaternion SLERP', () => {
  const q0 = [0, 0, 0, 1];
  const q180 = [0, 0, 1, 0];
  const middle = evaluateTransformKeyframes([pose(1, [0, 0, 0], q0), pose(3, [0, 0, 0], q180)], 2).quaternion;
  assert.ok(Math.abs(middle[2] - Math.SQRT1_2) < 1e-8);
  assert.ok(Math.abs(middle[3] - Math.SQRT1_2) < 1e-8);
  const equivalent = evaluateTransformKeyframes([pose(1, [0, 0, 0], q0), pose(3, [0, 0, 0], [0, 0, 0, -1])], 2).quaternion;
  assert.ok(Math.abs(equivalent[3] - 1) < 1e-8);
});

test('current-frame key lookup matches only the requested frame', () => {
  const keys = [pose(10, [0, 0, 0]), pose(20, [1, 0, 0])];
  assert.equal(getTransformKeyframeAt(keys, 10)?.frame, 10);
  assert.equal(hasTransformKeyframe(keys, 20), true);
  assert.equal(hasTransformKeyframe(keys, 19.8), false);
});



test('transform interpolation modes persist per key and same-frame pose updates keep the mode', () => {
  const first = insertTransformKeyframe([], 1, pose(1, [0, 0, 0])).keyframes;
  const second = insertTransformKeyframe(first, 11, pose(11, [10, 0, 0])).keyframes;
  const changed = setTransformKeyframeInterpolation(second, 1, 'BEZIER');
  assert.equal(changed.changed, true);
  assert.equal(changed.keyframes[0].interpolation, 'BEZIER');
  const updated = insertTransformKeyframe(changed.keyframes, 1, pose(1, [2, 0, 0]));
  assert.equal(updated.keyframes[0].interpolation, 'BEZIER');
  assert.equal(setTransformKeyframeInterpolation(updated.keyframes, 5, 'CONSTANT').changed, false);
});

test('Constant and Bezier outgoing modes affect translation, scale and quaternion progress', () => {
  const constant = [pose(1, [0, 0, 0], [0, 0, 0, 1], [1, 1, 1]), { ...pose(11, [10, 0, 0], [0, 0, 1, 0], [3, 3, 3]), interpolation: 'LINEAR' }];
  constant[0].interpolation = 'CONSTANT';
  assert.deepEqual(evaluateTransformKeyframes(constant, 9).position, [0, 0, 0]);
  assert.deepEqual(evaluateTransformKeyframes(constant, 11).position, [10, 0, 0]);
  const bezier = [{ ...pose(1, [0, 0, 0], [0, 0, 0, 1], [1, 1, 1]), interpolation: 'BEZIER' }, pose(11, [10, 0, 0], [0, 0, 1, 0], [3, 3, 3])];
  const quarter = evaluateTransformKeyframes(bezier, 3.5);
  assert.ok(Math.abs(quarter.position[0] - 1.5625) < 1e-9);
  assert.ok(Math.abs(quarter.scale[0] - 1.3125) < 1e-9);
  assert.ok(Math.abs(quarter.quaternion[2] - Math.sin(Math.PI * 0.15625 / 2)) < 1e-8);
});


test('Dope Sheet transform retiming preserves values and outgoing interpolation', () => {
  const source = [
    { ...pose(1, [0, 0, 0]), interpolation: 'BEZIER' },
    { ...pose(12, [12, 0, 0]), interpolation: 'CONSTANT' },
    { ...pose(24, [24, 0, 0]), interpolation: 'LINEAR' }
  ];
  const moved = moveTransformKeyframe(source, 12, 18);
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.keyframes.map(key => key.frame), [1, 18, 24]);
  assert.deepEqual(moved.keyframes[1].position, [12, 0, 0]);
  assert.equal(moved.keyframes[1].interpolation, 'CONSTANT');
  assert.equal(source[1].frame, 12, 'the input list is immutable');
});

test('Dope Sheet refuses transform key collisions, missing keys and out-of-range retimes', () => {
  const source = [pose(1, [0, 0, 0]), pose(8, [8, 0, 0]), pose(16, [16, 0, 0])];
  assert.match(moveTransformKeyframe(source, 8, 16).reason, /already exists/);
  assert.match(moveTransformKeyframe(source, 9, 10).reason, /No transform key/);
  assert.match(moveTransformKeyframe(source, 8, 1001).reason, /within frames/);
  assert.match(moveTransformKeyframe(source, 8, 8).reason, /already at the playhead/);
});

test('custom Graph Editor handles survive transform normalization, same-frame updates and key retiming', () => {
  const source = [
    { ...pose(1, [0, 0, 0]), interpolation: 'BEZIER', curveHandles: { 'location.x': { out: { time: 0.25, value: 2 } } } },
    pose(12, [12, 0, 0])
  ];
  const normalized = normalizeTransformKeyframes(source);
  assert.deepEqual(normalized[0].curveHandles['location.x'].out, { time: 0.25, value: 2 });
  const updated = insertTransformKeyframe(normalized, 1, pose(1, [3, 0, 0]));
  assert.deepEqual(updated.keyframes[0].curveHandles['location.x'].out, { time: 0.25, value: 2 });
  const moved = moveTransformKeyframe(updated.keyframes, 1, 3);
  assert.deepEqual(moved.keyframes.find(item => item.frame === 3).curveHandles['location.x'].out, { time: 0.25, value: 2 });
});
