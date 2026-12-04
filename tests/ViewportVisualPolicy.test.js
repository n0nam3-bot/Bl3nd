import test from 'node:test';
import assert from 'node:assert/strict';
import { chooseGroundGridDetail, STUDIO_KEY_CASTS_SHADOWS, VIEWPORT_STUDIO_LIGHTING } from '../src/core/ViewportVisualPolicy.js';

test('studio Key Light illuminates but does not cast a duplicate viewport shadow', () => {
  assert.equal(STUDIO_KEY_CASTS_SHADOWS, false);
});

test('viewport studio lighting uses neutral white and gray sources', () => {
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.skyColor, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.groundColor, 0x888888);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.key.color, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.fill.color, 0xffffff);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.hemisphere.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.key.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.fill.intensity < 1);
});


test('ground grid uses a coarse but still visible layout when the camera is underneath', () => {
  assert.equal(chooseGroundGridDetail(5, -0.002), 'fine');
  assert.equal(chooseGroundGridDetail(-5, -0.002), 'coarse');
  assert.equal(chooseGroundGridDetail(-0.3, -0.002, 'fine'), 'coarse');
});

test('ground grid detail uses hysteresis when orbiting across the work plane', () => {
  assert.equal(chooseGroundGridDetail(-0.3, -0.002, 'coarse'), 'coarse');
  assert.equal(chooseGroundGridDetail(0.1, -0.002, 'coarse'), 'coarse');
  assert.equal(chooseGroundGridDetail(0.2, -0.002, 'coarse'), 'fine');
  assert.equal(chooseGroundGridDetail(-0.3, -0.002, 'fine'), 'coarse');
});

test('ground grid detail preserves the previous layout for invalid camera values', () => {
  assert.equal(chooseGroundGridDetail(Number.NaN, 0, 'coarse'), 'coarse');
  assert.equal(chooseGroundGridDetail(1, Number.POSITIVE_INFINITY, 'fine'), 'fine');
  assert.equal(chooseGroundGridDetail(1, 0, 'fine', -1), 'fine');
});
