import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScaleTargetMode, resolveScaleTargetFactor } from '../src/core/ScaleTargetDistance.js';

test('scale target modes normalize to a small explicit opt-in set', () => {
  assert.equal(normalizeScaleTargetMode('off'), 'off');
  assert.equal(normalizeScaleTargetMode('uniform'), 'uniform');
  assert.equal(normalizeScaleTargetMode('local-y'), 'local-y');
  assert.equal(normalizeScaleTargetMode('global-x'), 'off');
  assert.equal(normalizeScaleTargetMode('bad', 'local-z'), 'local-z');
});

test('uniform scale matches pivot-to-source distance with pivot-to-target distance', () => {
  const factor = resolveScaleTargetFactor({
    mode: 'uniform', sourceWorldPoint: [0, 0, 4], targetWorldPoint: [0, 0, 10], pivotWorldPoint: [0, 0, 0]
  });
  assert.equal(factor, 2.5);
});

test('uniform distance works with an arbitrary pivot and non-collinear points', () => {
  const factor = resolveScaleTargetFactor({
    mode: 'uniform', sourceWorldPoint: [3, 4, 0], targetWorldPoint: [10, 0, 0], pivotWorldPoint: [0, 0, 0]
  });
  assert.equal(factor, 2);
});

test('local-axis target scale matches signed distance along the chosen axis', () => {
  const factor = resolveScaleTargetFactor({
    mode: 'local-x', sourceWorldPoint: [2, 20, 0], targetWorldPoint: [6, -50, 90],
    pivotWorldPoint: [0, 0, 0], axisVector: [1, 0, 0]
  });
  assert.equal(factor, 3);
});

test('axis distance supports a rotated local basis', () => {
  const factor = resolveScaleTargetFactor({
    mode: 'local-y', sourceWorldPoint: [-2, 0, 0], targetWorldPoint: [-6, 0, 0],
    pivotWorldPoint: [0, 0, 0], axisVector: [-1, 0, 0]
  });
  assert.equal(factor, 3);
});

test('axis distance rejects opposite-side targets because negative scale is not implicit', () => {
  assert.equal(resolveScaleTargetFactor({
    mode: 'local-z', sourceWorldPoint: [0, 0, 2], targetWorldPoint: [0, 0, -4],
    pivotWorldPoint: [0, 0, 0], axisVector: [0, 0, 1]
  }), null);
});

test('scale target rejects zero distances, invalid points, invalid axes and unsupported modes', () => {
  const base = { mode: 'uniform', sourceWorldPoint: [0, 0, 0], targetWorldPoint: [0, 0, 2], pivotWorldPoint: [0, 0, 0] };
  assert.equal(resolveScaleTargetFactor(base), null);
  assert.equal(resolveScaleTargetFactor({ ...base, sourceWorldPoint: [1, 0, 0], targetWorldPoint: [0, 0, 0] }), null);
  assert.equal(resolveScaleTargetFactor({ ...base, mode: 'off', sourceWorldPoint: [1, 0, 0] }), null);
  assert.equal(resolveScaleTargetFactor({ ...base, mode: 'local-x', sourceWorldPoint: [1, 0, 0] }), null);
  assert.equal(resolveScaleTargetFactor({ ...base, sourceWorldPoint: [NaN, 0, 0] }), null);
});

test('scale target clamps nothing silently and rejects extreme ratios outside safe limits', () => {
  assert.equal(resolveScaleTargetFactor({
    mode: 'uniform', sourceWorldPoint: [1, 0, 0], targetWorldPoint: [1001, 0, 0], pivotWorldPoint: [0, 0, 0]
  }), null);
  assert.equal(resolveScaleTargetFactor({
    mode: 'uniform', sourceWorldPoint: [1, 0, 0], targetWorldPoint: [0.0001, 0, 0], pivotWorldPoint: [0, 0, 0]
  }), null);
});
