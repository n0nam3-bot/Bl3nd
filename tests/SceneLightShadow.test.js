import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeSceneLightSettings, resolveSceneLightShadowSettings } from '../src/core/SceneLightObject.js';

test('Point light shadows use a bounded six-face map and respect finite distance', () => {
  const settings = normalizeSceneLightSettings({ type: 'point', castShadow: true, distance: 18 });
  assert.deepEqual(resolveSceneLightShadowSettings(settings), {
    supported: true, enabled: true, quality: 'standard', requestedMapSize: 256,
    mapSize: 256, qualityCapped: false, near: 0.1, far: 18,
    bias: -0.0001, normalBias: 0.02, radius: 1
  });
});

test('unlimited Point light shadows use the conservative fallback far plane', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', castShadow: true, distance: 0 }).far, 500);
});

test('Spot light shadows use a higher-resolution cone map and obey light distance', () => {
  const settings = normalizeSceneLightSettings({ type: 'spot', castShadow: true, distance: 42 });
  assert.deepEqual(resolveSceneLightShadowSettings(settings), {
    supported: true, enabled: true, quality: 'standard', requestedMapSize: 512,
    mapSize: 512, qualityCapped: false, near: 0.1, far: 42,
    bias: -0.0001, normalBias: 0.02, radius: 2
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

test('Low, Standard and High presets select bounded Point cube-map sizes', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', shadowQuality: 'low' }).mapSize, 128);
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', shadowQuality: 'standard' }).mapSize, 256);
  assert.equal(resolveSceneLightShadowSettings({ type: 'point', shadowQuality: 'high' }, { deviceTier: 'PC' }).mapSize, 512);
});

test('Low, Standard and High presets select bounded Spot cone-map sizes', () => {
  assert.equal(resolveSceneLightShadowSettings({ type: 'spot', shadowQuality: 'low' }).mapSize, 256);
  assert.equal(resolveSceneLightShadowSettings({ type: 'spot', shadowQuality: 'standard' }).mapSize, 512);
  assert.equal(resolveSceneLightShadowSettings({ type: 'spot', shadowQuality: 'high' }, { deviceTier: 'PC' }).mapSize, 1024);
});

test('mobile tier caps the High preset at Standard without changing the saved selection', () => {
  const point = resolveSceneLightShadowSettings({ type: 'point', shadowQuality: 'high' }, { deviceTier: 'Mobile' });
  const spot = resolveSceneLightShadowSettings({ type: 'spot', shadowQuality: 'high' }, { deviceTier: 'Mobile' });
  assert.equal(point.quality, 'high');
  assert.equal(point.requestedMapSize, 512);
  assert.equal(point.mapSize, 256);
  assert.equal(point.qualityCapped, true);
  assert.equal(spot.requestedMapSize, 1024);
  assert.equal(spot.mapSize, 512);
  assert.equal(spot.qualityCapped, true);
});

test('shadow artifact controls are applied through bounded policy values', () => {
  const shadow = resolveSceneLightShadowSettings({
    type: 'point', shadowBias: 0.009, shadowNormalBias: 0.16, shadowRadius: 7.5
  });
  assert.equal(shadow.bias, 0.009);
  assert.equal(shadow.normalBias, 0.16);
  assert.equal(shadow.radius, 7.5);
  const bounded = resolveSceneLightShadowSettings({
    type: 'spot', shadowBias: -1, shadowNormalBias: 10, shadowRadius: 100
  });
  assert.equal(bounded.bias, -0.01);
  assert.equal(bounded.normalBias, 0.2);
  assert.equal(bounded.radius, 8);
});
