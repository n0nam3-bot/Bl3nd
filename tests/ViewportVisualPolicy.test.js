import test from 'node:test';
import assert from 'node:assert/strict';
import { VIEWPORT_STUDIO_LIGHTING } from '../src/core/ViewportVisualPolicy.js';

test('viewport studio lighting uses neutral white and gray sources', () => {
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.skyColor, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.hemisphere.groundColor, 0x888888);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.key.color, 0xffffff);
  assert.equal(VIEWPORT_STUDIO_LIGHTING.fill.color, 0xffffff);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.hemisphere.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.key.intensity < 1);
  assert.ok(VIEWPORT_STUDIO_LIGHTING.fill.intensity < 1);
});
