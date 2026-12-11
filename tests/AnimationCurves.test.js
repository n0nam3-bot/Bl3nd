import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_INTERPOLATION_MODES,
  DEFAULT_ANIMATION_INTERPOLATION,
  evaluateAnimationInterpolation,
  normalizeAnimationInterpolation
} from '../src/core/AnimationCurves.js';

test('animation interpolation modes are bounded and legacy or unknown values default to Linear', () => {
  assert.deepEqual(ANIMATION_INTERPOLATION_MODES, ['CONSTANT', 'LINEAR', 'BEZIER']);
  assert.equal(DEFAULT_ANIMATION_INTERPOLATION, 'LINEAR');
  assert.equal(normalizeAnimationInterpolation(undefined), 'LINEAR');
  assert.equal(normalizeAnimationInterpolation('smooth'), 'LINEAR');
  assert.equal(normalizeAnimationInterpolation('bezier'), 'BEZIER');
  assert.equal(normalizeAnimationInterpolation('constant'), 'CONSTANT');
  assert.equal(normalizeAnimationInterpolation('invalid', null), null);
});

test('linear interpolation clamps invalid or out-of-range segment progress', () => {
  assert.equal(evaluateAnimationInterpolation('LINEAR', -1), 0);
  assert.equal(evaluateAnimationInterpolation('LINEAR', 0.25), 0.25);
  assert.equal(evaluateAnimationInterpolation('LINEAR', 1.5), 1);
  assert.equal(evaluateAnimationInterpolation('LINEAR', Number.NaN), 0);
});

test('constant interpolation holds the outgoing value and changes exactly at the next key', () => {
  assert.equal(evaluateAnimationInterpolation('CONSTANT', 0.9999), 0);
  assert.equal(evaluateAnimationInterpolation('CONSTANT', 1), 1);
  assert.equal(evaluateAnimationInterpolation('CONSTANT', 2), 1);
});

test('Bezier Auto is a monotonic cubic with horizontal automatic handles at the endpoints', () => {
  const values = Array.from({ length: 11 }, (_, index) => evaluateAnimationInterpolation('BEZIER', index / 10));
  assert.equal(values[0], 0);
  assert.equal(values[5], 0.5);
  assert.equal(values[10], 1);
  assert.ok(values.every((value, index) => index === 0 || value >= values[index - 1]));
  assert.ok(values[1] < 0.1 && values[9] > 0.9);
});
