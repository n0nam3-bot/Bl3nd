import test from 'node:test';
import assert from 'node:assert/strict';
import { ANIMATION_BAKE_LIMITS, buildAnimationBakeFrames } from '../src/core/AnimationBake.js';

test('bake frame schedule preserves range endpoints and all in-range authored events', () => {
  const result = buildAnimationBakeFrames({ startFrame: 2, endFrame: 18, sampleStep: 8 }, [7, 12, 7, 99]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.frames, [2, 7, 10, 12, 18]);
  assert.equal(result.startFrame, 2);
  assert.equal(result.endFrame, 18);
  assert.equal(result.sampleStep, 8);
});

test('bake scheduling evenly thins regular samples without dropping authored events', () => {
  const required = Array.from({ length: 60 }, (_, index) => index * 3 + 2);
  const config = { startFrame: 1, endFrame: 1000, sampleStep: 1 };
  const first = buildAnimationBakeFrames(config, required);
  const second = buildAnimationBakeFrames(config, required);
  assert.deepEqual(first, second);
  assert.equal(first.ok, true);
  assert.ok(first.thinned);
  assert.ok(first.frames.length <= ANIMATION_BAKE_LIMITS.maxFramesPerTrack);
  for (const frame of required) assert.ok(first.frames.includes(frame));
  assert.equal(first.frames[0], 1);
  assert.equal(first.frames.at(-1), 1000);
});

test('bake scheduling rejects more authored events than a target track can store', () => {
  const result = buildAnimationBakeFrames({ startFrame: 1, endFrame: 300, sampleStep: 4 }, Array.from({ length: 121 }, (_, index) => index + 2));
  assert.equal(result.ok, false);
  assert.match(result.reason, /120 keys per track/);
});

test('bake schedule clamps ranges and falls back to a supported sample step', () => {
  const result = buildAnimationBakeFrames({ startFrame: -10, endFrame: 8000, sampleStep: 3 }, []);
  assert.equal(result.ok, true);
  assert.equal(result.startFrame, 1);
  assert.equal(result.endFrame, 1000);
  assert.equal(result.sampleStep, 4);
  assert.ok(result.frames.length <= 120);
});

test('bake scheduling handles narrow ranges and duplicate/out-of-range events', () => {
  const result = buildAnimationBakeFrames({ startFrame: 20, endFrame: 22, sampleStep: 24 }, [19, 20, 21, 21, 23]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.frames, [20, 21, 22]);
});
