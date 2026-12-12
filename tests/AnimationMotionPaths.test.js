import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_MOTION_PATH_LIMITS,
  buildAnimationMotionPathSamples,
  normalizeAnimationMotionPathSettings
} from '../src/core/AnimationMotionPaths.js';

test('motion path settings clamp frame ranges and sampling intervals', () => {
  assert.deepEqual(normalizeAnimationMotionPathSettings({ startFrame: 8, endFrame: 40, sampleStep: 4 }), {
    startFrame: 8, endFrame: 40, sampleStep: 4
  });
  assert.deepEqual(normalizeAnimationMotionPathSettings({ startFrame: -50, endFrame: 9000, sampleStep: 100 }), {
    startFrame: 1, endFrame: 1000, sampleStep: 20
  });
  assert.equal(ANIMATION_MOTION_PATH_LIMITS.maxTargets, 8);
  assert.equal(ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget, 256);
  assert.equal(ANIMATION_MOTION_PATH_LIMITS.maxSamplesTotal, 2048);
});

test('motion path samples include exact endpoints and authored key frames in sorted order', () => {
  const result = buildAnimationMotionPathSamples({ startFrame: 2, endFrame: 18, sampleStep: 8 }, frame => [frame, frame * 2, -frame], [7, 12, 7, 99]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.points.map(point => point.frame), [2, 7, 10, 12, 18]);
  assert.equal(result.points.find(point => point.frame === 7).keyframe, true);
  assert.equal(result.points.find(point => point.frame === 12).keyframe, true);
  assert.equal(result.points[0].endpoint, true);
  assert.equal(result.points.at(-1).endpoint, true);
  assert.deepEqual(result.points[2].position, [10, 20, -10]);
});

test('dense motion paths stay inside the per-target budget while preserving endpoints and key ticks', () => {
  const result = buildAnimationMotionPathSamples({ startFrame: 1, endFrame: 1000, sampleStep: 1 }, frame => [frame, 0, 0], Array.from({ length: 400 }, (_, index) => index + 1));
  assert.equal(result.ok, true);
  assert.ok(result.sampleCount <= ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget);
  assert.equal(result.points[0].frame, 1);
  assert.equal(result.points.at(-1).frame, 1000);
  assert.equal(result.points.filter(point => point.keyframe).length, result.keyframeCount);
  assert.ok(result.keyframeCount > 0);
});

test('path sampling deterministically downsamples regular points when key ticks consume the budget', () => {
  const config = { startFrame: 1, endFrame: 1000, sampleStep: 1 };
  const keys = Array.from({ length: 250 }, (_, index) => index + 1);
  const first = buildAnimationMotionPathSamples(config, frame => [frame, frame % 2, 0], keys);
  const second = buildAnimationMotionPathSamples(config, frame => [frame, frame % 2, 0], keys);
  assert.deepEqual(first, second);
  assert.ok(first.sampleCount <= 256);
  assert.equal(first.points[0].frame, 1);
  assert.equal(first.points.at(-1).frame, 1000);
});

test('motion path rejects invalid ranges and missing sampling callbacks', () => {
  assert.equal(buildAnimationMotionPathSamples({ startFrame: 10, endFrame: 10 }, () => [0, 0, 0]).ok, false);
  assert.equal(buildAnimationMotionPathSamples({}, null).ok, false);
});

test('motion path rejects non-finite world-space samples instead of rendering corrupt geometry', () => {
  const result = buildAnimationMotionPathSamples({ startFrame: 1, endFrame: 4, sampleStep: 1 }, frame => frame === 3 ? [0, NaN, 0] : [frame, 0, 0]);
  assert.equal(result.ok, false);
  assert.match(result.reason, /finite world-space position at frame 3/);
});

test('motion path reports sampling exceptions as a bounded failure', () => {
  const result = buildAnimationMotionPathSamples({ startFrame: 1, endFrame: 4, sampleStep: 1 }, frame => {
    if (frame === 2) throw new Error('not ready');
    return [frame, 0, 0];
  });
  assert.equal(result.ok, false);
  assert.match(result.reason, /frame 2/);
});
