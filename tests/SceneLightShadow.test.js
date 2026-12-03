import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSceneLightSettings, resolveSceneLightShadowSettings } from '../src/core/SceneLightObject.js';

test('Point light shadows use a bounded six-face map and respect finite distance', () => {
  const settings = normalizeSceneLightSettings({ type: 'point', castShadow: true, distance: 18 });
  assert.deepEqual(resolveSceneLightShadowSettings(settings), {
    supported: true, enabled: true, mapSize: 256, near: 0.1, far: 18
  });
});

test('unlimited Point light shadows use the conservative fallback far plane', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', castShadow: true, distance: 0 }).far, 500);
});

test('Spot light shadows use a higher-resolution cone map and obey light distance', () => {
  const settings = normalizeSceneLightSettings({ type: 'spot', castShadow: true, distance: 42 });
  assert.deepEqual(resolveSceneLightShadowSettings(settings), {
    supported: true, enabled: true, mapSize: 512, near: 0.1, far: 42
  });
});


test('Point shadow far plane is capped for extreme light distances', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', castShadow: true, distance: 900000 }).far, 500);
});

test('Spot shadow far plane is capped for extreme light distances', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'spot', castShadow: true, distance: 900000 }).far, 2000);
});

test('Area lights never claim unsupported shadow-map support, even when requested', () => {
  const settings = normalizeSceneLightSettings({ type: 'area', castShadow: true });
  assert.equal(settings.castShadow, false);
  assert.deepEqual(resolveSceneLightShadowSettings(settings), {
    supported: false, enabled: false, mapSize: 0, near: 0.1, far: 0
  });
});

test('old light records and partial updates safely default shadows off', () => {
  const legacy = normalizeSceneLightSettings({ type: 'spot', name: 'Legacy' });
  const partial = normalizeSceneLightSettings({ intensity: 20 }, legacy);
  assert.equal(legacy.castShadow, false);
  assert.equal(partial.castShadow, false);
});
