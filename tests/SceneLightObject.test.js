import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCENE_LIGHT_SETTINGS,
  normalizeSceneLightSettings,
  resolveSceneLightShadowSettings,
  sameSceneLightSettings,
  serializeSceneLight
} from '../src/core/SceneLightObject.js';

test('scene light defaults are detached and normalize to a Point light', () => {
  const first = normalizeSceneLightSettings();
  const second = normalizeSceneLightSettings();
  assert.equal(first.type, 'point');
  assert.equal(first.name, 'Point');
  assert.equal(first.castShadow, false);
  assert.deepEqual(first.position, [7, -9, 7]);
  first.position[0] = 99;
  assert.deepEqual(second.position, [7, -9, 7]);
});

test('Point, Spot and Area keep their individual type defaults', () => {
  assert.equal(normalizeSceneLightSettings({ type: 'point' }).intensity, 40);
  assert.equal(normalizeSceneLightSettings({ type: 'spot' }).intensity, 80);
  assert.equal(normalizeSceneLightSettings({ type: 'area' }).intensity, 4);
  assert.equal(normalizeSceneLightSettings({ type: 'area' }).width, 4);
  assert.equal(normalizeSceneLightSettings({ type: 'area' }).height, 2);
  assert.equal(normalizeSceneLightSettings({ type: 'spot' }).castShadow, false);
});

test('light settings clamp numeric values and reject invalid vectors and colors safely', () => {
  const result = normalizeSceneLightSettings({
    type: 'spot', name: '  Spot\u0000 One  ', position: [1e9, 'bad', -1e9],
    rotation: [0, 0, 0], color: 'red', intensity: 1e9, distance: -5,
    decay: 9, angle: 4, penumbra: -1, width: -2, height: 1e9, castShadow: 'yes'
  });
  assert.equal(result.name, 'Spot One');
  assert.deepEqual(result.position, [1000000, -9, -1000000]);
  assert.equal(result.color, '#ffffff');
  assert.equal(result.intensity, 5000);
  assert.equal(result.distance, 0);
  assert.equal(result.castShadow, false);
  assert.equal(result.decay, 4);
  assert.equal(result.angle, Math.PI / 2);
  assert.equal(result.penumbra, 0);
  assert.equal(result.width, 0.01);
  assert.equal(result.height, 100000);
});

test('light updates preserve omitted values from the current type settings', () => {
  const current = normalizeSceneLightSettings({ type: 'area', name: 'Key Card', width: 8, height: 3, intensity: 6 });
  const next = normalizeSceneLightSettings({ color: '#aabbcc' }, current);
  assert.equal(next.type, 'area');
  assert.equal(next.name, 'Key Card');
  assert.equal(next.width, 8);
  assert.equal(next.height, 3);
  assert.equal(next.intensity, 6);
  assert.equal(next.color, '#aabbcc');
});

test('light equality compares actual normalized values', () => {
  const settings = normalizeSceneLightSettings({ type: 'spot', id: 'light-001', name: 'Accent' });
  assert.equal(sameSceneLightSettings(settings, { ...settings, position: [...settings.position] }), true);
  assert.equal(sameSceneLightSettings(settings, { ...settings, angle: 0.2 }), false);
  assert.equal(sameSceneLightSettings(settings, { ...settings, castShadow: true }), false);
});

test('live light serialization validates the light type and detaches vectors', () => {
  const light = {
    userData: { bl3ndLightId: 'light-001', bl3ndLightType: 'point', bl3ndLightVisible: false },
    name: 'Fill', position: { toArray: () => [1, 2, 3] }, rotation: { toArray: () => [0.1, 0.2, 0.3, 1] },
    color: { getHexString: () => 'abcdef' }, intensity: 12, castShadow: true, distance: 7, decay: 1.5
  };
  const result = serializeSceneLight(light);
  assert.equal(result.id, 'light-001');
  assert.equal(result.type, 'point');
  assert.equal(result.visible, false);
  assert.equal(result.castShadow, true);
  assert.equal(result.color, '#abcdef');
  assert.deepEqual(result.position, [1, 2, 3]);
  assert.equal(serializeSceneLight({ userData: { bl3ndLightId: 'bad', bl3ndLightType: 'camera' } }), null);
});

assert.equal(normalizeSceneLightSettings().color, DEFAULT_SCENE_LIGHT_SETTINGS.color);
