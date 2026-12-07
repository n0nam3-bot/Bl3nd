import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENE_LIGHTING, STUDIO_ENVIRONMENT_WIDTH, STUDIO_ENVIRONMENT_HEIGHT, createStudioEnvironmentPixels, normalizeSceneLighting, sameSceneLighting } from '../src/core/SceneLighting.js';

test('scene lighting defaults to neutral viewport values without sharing mutable position data', () => {
  const first = normalizeSceneLighting();
  const second = normalizeSceneLighting();
  assert.deepEqual(first, {
    hemisphereIntensity: 0.65,
    keyIntensity: 0.45,
    fillIntensity: 0.15,
    environmentIntensity: 0.35,
    environmentRotation: 0,
    environmentMapData: '',
    environmentMapName: '',
    environmentMapWidth: 0,
    environmentMapHeight: 0,
    hemisphereSkyColor: 0xffffff,
    hemisphereGroundColor: 0x888888,
    keyColor: 0xffffff,
    fillColor: 0xffffff,
    keyPosition: [6, -5, 9]
  });
  first.keyPosition[0] = -10;
  assert.deepEqual(second.keyPosition, [6, -5, 9]);
});

test('scene lighting clamps intensity and direction values to safe ranges', () => {
  assert.deepEqual(normalizeSceneLighting({
    hemisphereIntensity: -1,
    keyIntensity: 4,
    fillIntensity: 1.25,
    keyPosition: [-90, 2.5, 35]
  }), {
    hemisphereIntensity: 0,
    keyIntensity: 2,
    fillIntensity: 1.25,
    environmentIntensity: 0.35,
    environmentRotation: 0,
    environmentMapData: '',
    environmentMapName: '',
    environmentMapWidth: 0,
    environmentMapHeight: 0,
    hemisphereSkyColor: 0xffffff,
    hemisphereGroundColor: 0x888888,
    keyColor: 0xffffff,
    fillColor: 0xffffff,
    keyPosition: [-20, 2.5, 20]
  });
});

test('scene lighting partial updates preserve omitted values from the prior settings', () => {
  assert.deepEqual(normalizeSceneLighting({ keyIntensity: 1.1 }, {
    hemisphereIntensity: 0.2,
    keyIntensity: 0.4,
    fillIntensity: 0.9,
    environmentIntensity: 0.35,
    environmentRotation: 0,
    environmentMapData: '',
    environmentMapName: '',
    environmentMapWidth: 0,
    environmentMapHeight: 0,
    hemisphereSkyColor: 0xeaf2ff,
    hemisphereGroundColor: 0x888888,
    keyColor: 0xffffff,
    fillColor: 0xffd2a1,
    keyPosition: [-3, 7, 4]
  }), {
    hemisphereIntensity: 0.2,
    keyIntensity: 1.1,
    fillIntensity: 0.9,
    environmentIntensity: 0.35,
    environmentRotation: 0,
    environmentMapData: '',
    environmentMapName: '',
    environmentMapWidth: 0,
    environmentMapHeight: 0,
    hemisphereSkyColor: 0xeaf2ff,
    hemisphereGroundColor: 0x888888,
    keyColor: 0xffffff,
    fillColor: 0xffd2a1,
    keyPosition: [-3, 7, 4]
  });
});

test('scene lighting rejects a zero-length key direction by restoring the safe default', () => {
  assert.deepEqual(normalizeSceneLighting({ keyPosition: [0, 0, 0] }).keyPosition, [...DEFAULT_SCENE_LIGHTING.keyPosition]);
});

test('scene lighting equality ignores object identity and detects real setting changes', () => {
  assert.equal(sameSceneLighting(normalizeSceneLighting(), { ...DEFAULT_SCENE_LIGHTING, keyPosition: [6, -5, 9] }), true);
  assert.equal(sameSceneLighting(DEFAULT_SCENE_LIGHTING, { ...DEFAULT_SCENE_LIGHTING, keyIntensity: 1 }), false);
});

test('scene lighting accepts hex color inputs, clamps malformed values to prior settings and preserves independent tints', () => {
  assert.deepEqual(normalizeSceneLighting({
    hemisphereSkyColor: '#dcecff', hemisphereGroundColor: '745c48', keyColor: '#ffb36a', fillColor: 0x9ccfff
  }), {
    ...DEFAULT_SCENE_LIGHTING,
    keyPosition: [...DEFAULT_SCENE_LIGHTING.keyPosition],
    hemisphereSkyColor: 0xdcecff, hemisphereGroundColor: 0x745c48, keyColor: 0xffb36a, fillColor: 0x9ccfff
  });
  const updated = normalizeSceneLighting({ keyColor: '#nothex', fillColor: -1 }, {
    ...DEFAULT_SCENE_LIGHTING, hemisphereSkyColor: 0xdef0ff, keyColor: 0xffcc88, fillColor: 0x99bbdd
  });
  assert.equal(updated.hemisphereSkyColor, 0xdef0ff);
  assert.equal(updated.keyColor, 0xffcc88);
  assert.equal(updated.fillColor, 0x99bbdd);
});

test('scene lighting equality detects color-only changes and ignores matching color representations', () => {
  assert.equal(sameSceneLighting({ keyColor: '#ffcc88' }, { ...DEFAULT_SCENE_LIGHTING, keyColor: 0xffcc88 }), true);
  assert.equal(sameSceneLighting({ ...DEFAULT_SCENE_LIGHTING, keyColor: '#ffffff' }, DEFAULT_SCENE_LIGHTING), true);
  assert.equal(sameSceneLighting(DEFAULT_SCENE_LIGHTING, { ...DEFAULT_SCENE_LIGHTING, hemisphereGroundColor: 0x222222 }), false);
});


test('studio environment strength is bounded, backward-compatible and participates in equality', () => {
  assert.equal(normalizeSceneLighting().environmentIntensity, 0.35);
  assert.equal(normalizeSceneLighting({ environmentIntensity: -4 }).environmentIntensity, 0);
  assert.equal(normalizeSceneLighting({ environmentIntensity: 4 }).environmentIntensity, 1.5);
  assert.equal(normalizeSceneLighting({ environmentIntensity: 0.8 }).environmentIntensity, 0.8);
  assert.equal(sameSceneLighting(DEFAULT_SCENE_LIGHTING, { ...DEFAULT_SCENE_LIGHTING, environmentIntensity: 0.8 }), false);
});

function pixelAt(pixels, x, y) {
  const offset = (y * STUDIO_ENVIRONMENT_WIDTH + x) * 4;
  return Array.from(pixels.slice(offset, offset + 4));
}

function luminance(pixel) {
  return pixel[0] * 0.2126 + pixel[1] * 0.7152 + pixel[2] * 0.0722;
}

test('procedural studio environment is deterministic, bounded and contains a sky-to-ground gradient', () => {
  const first = createStudioEnvironmentPixels();
  const second = createStudioEnvironmentPixels();
  assert.equal(STUDIO_ENVIRONMENT_WIDTH, 256);
  assert.equal(STUDIO_ENVIRONMENT_HEIGHT, 128);
  assert.ok(first instanceof Uint8Array);
  assert.equal(first.length, STUDIO_ENVIRONMENT_WIDTH * STUDIO_ENVIRONMENT_HEIGHT * 4);
  assert.deepEqual(first, second);
  for (let index = 0; index < first.length; index += 4) {
    assert.ok(first[index] <= 255 && first[index + 1] <= 255 && first[index + 2] <= 255);
    assert.equal(first[index + 3], 255);
  }
  const zenith = pixelAt(first, 128, 0);
  const nadir = pixelAt(first, 128, STUDIO_ENVIRONMENT_HEIGHT - 1);
  assert.ok(luminance(zenith) > luminance(nadir), 'the environment should fade from a brighter sky to a darker studio floor');
});

test('procedural studio environment places broad softbox highlights and responds to light colors', () => {
  const neutral = createStudioEnvironmentPixels();
  const warm = createStudioEnvironmentPixels({ keyColor: '#ff6618', fillColor: '#4d9cff' });
  const keyPanel = pixelAt(neutral, Math.round(0.2 * STUDIO_ENVIRONMENT_WIDTH), Math.round(0.29 * (STUDIO_ENVIRONMENT_HEIGHT - 1)));
  const nearby = pixelAt(neutral, Math.round(0.44 * STUDIO_ENVIRONMENT_WIDTH), Math.round(0.29 * (STUDIO_ENVIRONMENT_HEIGHT - 1)));
  assert.ok(luminance(keyPanel) > luminance(nearby) + 25, 'the key softbox must be a visible broad highlight');
  const warmKeyPanel = pixelAt(warm, Math.round(0.2 * STUDIO_ENVIRONMENT_WIDTH), Math.round(0.29 * (STUDIO_ENVIRONMENT_HEIGHT - 1)));
  assert.ok(warmKeyPanel[0] > warmKeyPanel[2] + 40, 'the Key color should tint its procedural reflection panel');
  assert.notDeepEqual(warmKeyPanel, keyPanel, 'Key color should change the procedural reflection panel');
});


test('scene lighting stores a bounded local HDR asset and metadata in snapshots', () => {
  const saved = {
    ...DEFAULT_SCENE_LIGHTING,
    environmentMapData: 'AQIDBA==',
    environmentMapName: 'studio.hdr',
    environmentMapWidth: 512,
    environmentMapHeight: 256
  };
  const restored = normalizeSceneLighting(saved);
  assert.deepEqual(restored, saved);
  assert.equal(sameSceneLighting(saved, restored), true);
  assert.equal(sameSceneLighting(saved, { ...saved, environmentMapData: 'BQYHCA==' }), false);
  assert.equal(sameSceneLighting(saved, { ...saved, environmentMapName: 'other.hdr' }), false);
});

test('scene lighting partial updates retain the local HDR asset and invalid oversize data does not replace it', () => {
  const saved = {
    ...DEFAULT_SCENE_LIGHTING,
    environmentMapData: 'AQIDBA==',
    environmentMapName: 'studio.hdr',
    environmentMapWidth: 512,
    environmentMapHeight: 256
  };
  const updated = normalizeSceneLighting({ environmentIntensity: 0.8 }, saved);
  assert.equal(updated.environmentMapData, saved.environmentMapData);
  assert.equal(updated.environmentMapName, saved.environmentMapName);
  assert.equal(updated.environmentMapWidth, 512);
  assert.equal(updated.environmentMapHeight, 256);
  assert.equal(normalizeSceneLighting({ environmentMapData: 'x'.repeat(1400001) }, saved).environmentMapData, saved.environmentMapData);
});


test('environment rotation defaults to zero, clamps to a full turn and participates in equality', () => {
  assert.equal(normalizeSceneLighting().environmentRotation, 0);
  assert.equal(normalizeSceneLighting({ environmentRotation: -45 }).environmentRotation, 0);
  assert.equal(normalizeSceneLighting({ environmentRotation: 420 }).environmentRotation, 360);
  assert.equal(normalizeSceneLighting({ environmentRotation: 137 }).environmentRotation, 137);
  assert.equal(normalizeSceneLighting({ environmentRotation: 'bad' }).environmentRotation, 0);
  assert.equal(sameSceneLighting(DEFAULT_SCENE_LIGHTING, { ...DEFAULT_SCENE_LIGHTING, environmentRotation: 90 }), false);
  assert.equal(sameSceneLighting({ ...DEFAULT_SCENE_LIGHTING, environmentRotation: 90 }, { ...DEFAULT_SCENE_LIGHTING, environmentRotation: 90 }), true);
});
