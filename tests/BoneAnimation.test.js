import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONE_ANIMATION_LIMITS,
  evaluateBoneAnimationKeyframes,
  getBoneAnimationKeyframeAt,
  insertBoneAnimationKeyframe,
  normalizeBoneAnimationKeyframes,
  normalizeBoneAnimationPose,
  removeBoneAnimationKeyframe
} from '../src/core/BoneAnimation.js';

const pose = (x = 0, rz = 0, scale = 1) => ({
  location: [x, 0, 0],
  rotation: [0, 0, rz],
  scale: [scale, scale, scale]
});

test('bone animation keys normalize, deduplicate by frame and sort deterministically', () => {
  const keys = normalizeBoneAnimationKeyframes([
    { frame: 20, pose: pose(2), interpolation: 'BEZIER' },
    { frame: 10, pose: pose(1) },
    { frame: 20.4, pose: pose(3), interpolation: 'CONSTANT' },
    { frame: 0, pose: pose(4) },
    { frame: 1001, pose: pose(5) },
    null
  ]);
  assert.deepEqual(keys.map(key => key.frame), [10, 20]);
  assert.equal(keys[1].pose.location[0], 3);
  assert.equal(keys[1].interpolation, 'CONSTANT');
});

test('pose normalization clamps malformed vectors to safe identity values', () => {
  assert.deepEqual(normalizeBoneAnimationPose({ location: [NaN, 2, 3], rotation: [0, 0, 4], scale: [1, 0, 1] }), {
    location: [0, 0, 0], rotation: [0, 0, 4], scale: [1, 1, 1]
  });
  assert.deepEqual(normalizeBoneAnimationPose({ location: [BONE_ANIMATION_LIMITS.coordinate * 2, 0, 0] }).location, [0, 0, 0]);
});

test('insert creates a key and replacement preserves the existing outgoing interpolation', () => {
  const first = insertBoneAnimationKeyframe([], 12, pose(1));
  assert.equal(first.ok, true);
  assert.equal(first.changed, true);
  const keyed = normalizeBoneAnimationKeyframes([{ ...first.keyframe, interpolation: 'BEZIER' }]);
  const replacement = insertBoneAnimationKeyframe(keyed, 12, pose(2));
  assert.equal(replacement.changed, true);
  assert.equal(replacement.updated, true);
  assert.equal(replacement.keyframe.interpolation, 'BEZIER');
  assert.equal(replacement.keyframe.pose.location[0], 2);
});

test('insert rejects frames outside the supported range and enforces the per-bone cap', () => {
  assert.equal(insertBoneAnimationKeyframe([], 0, pose()).ok, false);
  assert.equal(insertBoneAnimationKeyframe([], 1001, pose()).ok, false);
  const full = Array.from({ length: BONE_ANIMATION_LIMITS.maxKeyframesPerBone }, (_, index) => ({ frame: index + 1, pose: pose(index) }));
  assert.equal(insertBoneAnimationKeyframe(full, BONE_ANIMATION_LIMITS.maxFrame, pose(999)).ok, false);
  assert.equal(insertBoneAnimationKeyframe(full, 1, pose(999)).ok, true);
});

test('evaluation clamps endpoints and linearly blends location, Euler rotation and scale', () => {
  const keys = [
    { frame: 1, pose: pose(0, 0, 1), interpolation: 'LINEAR' },
    { frame: 11, pose: pose(10, Math.PI, 3), interpolation: 'LINEAR' }
  ];
  assert.deepEqual(evaluateBoneAnimationKeyframes(keys, 0), pose(0, 0, 1));
  assert.deepEqual(evaluateBoneAnimationKeyframes(keys, 6), pose(5, Math.PI / 2, 2));
  assert.deepEqual(evaluateBoneAnimationKeyframes(keys, 100), pose(10, Math.PI, 3));
});

test('constant and Bezier interpolation reuse the shared animation curve semantics', () => {
  const constant = [
    { frame: 1, pose: pose(0), interpolation: 'CONSTANT' },
    { frame: 11, pose: pose(10), interpolation: 'LINEAR' }
  ];
  assert.equal(evaluateBoneAnimationKeyframes(constant, 10).location[0], 0);
  const bezier = [
    { frame: 1, pose: pose(0), interpolation: 'BEZIER' },
    { frame: 11, pose: pose(10), interpolation: 'LINEAR' }
  ];
  assert.equal(evaluateBoneAnimationKeyframes(bezier, 6).location[0], 5);
  assert.equal(evaluateBoneAnimationKeyframes(bezier, 3.5).location[0], 1.5625);
});

test('key lookup uses a small frame tolerance and remove is non-destructive when absent', () => {
  const keys = [{ frame: 8, pose: pose(8) }, { frame: 14, pose: pose(14) }];
  assert.equal(getBoneAnimationKeyframeAt(keys, 8.0005)?.frame, 8);
  assert.equal(getBoneAnimationKeyframeAt(keys, 9), null);
  assert.equal(removeBoneAnimationKeyframe(keys, 99).changed, false);
  const removed = removeBoneAnimationKeyframe(keys, 8);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.keyframes.map(key => key.frame), [14]);
});

test('bone animation input remains bounded and ignores malformed records', () => {
  const many = Array.from({ length: 160 }, (_, index) => ({ frame: index + 1, pose: pose(index) }));
  const normalized = normalizeBoneAnimationKeyframes(many);
  assert.equal(normalized.length, 120);
  assert.equal(normalized[0].frame, 1);
  assert.equal(normalized.at(-1).frame, 120);
  assert.equal(evaluateBoneAnimationKeyframes([], 1), null);
  assert.equal(evaluateBoneAnimationKeyframes(normalized, NaN), null);
});
