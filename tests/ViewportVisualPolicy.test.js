import test from 'node:test';
import assert from 'node:assert/strict';
import { shouldShowGroundGrid, VIEWPORT_STUDIO_LIGHTING } from '../src/core/ViewportVisualPolicy.js';

test('ground grid remains visible from above and hides at or below its floor plane', () => {
  assert.equal(shouldShowGroundGrid(7, -0.002), true);
  assert.equal(shouldShowGroundGrid(0.5, -0.002), true);
  assert.equal(shouldShowGroundGrid(0.018, -0.002), false);
  assert.equal(shouldShowGroundGrid(-0.002, -0.002), false);
  assert.equal(shouldShowGroundGrid(-10, -0.002), false);
});

test('ground grid policy rejects invalid coordinates and invalid clearance', () => {
  assert.equal(shouldShowGroundGrid(Number.NaN, 0), false);
  assert.equal(shouldShowGroundGrid(1, Number.POSITIVE_INFINITY), false);
  assert.equal(shouldShowGroundGrid(1, 0, -1), false);
});

test('viewport studio lighting is neutral and intentionally lower intensity', () => {
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.skyColor, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.groundColor, 0x888888);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.key.color, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.fill.color, 0xffffff);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.hemisphere.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.key.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.fill.intensity < 1);
});
