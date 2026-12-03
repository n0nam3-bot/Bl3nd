import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_SCENE_LIGHTING, normalizeSceneLighting, sameSceneLighting } from '../src/core/SceneLighting.js';

test('scene lighting defaults to neutral viewport values without sharing mutable position data', () => {
  const first = normalizeSceneLighting();
  const second = normalizeSceneLighting();
  assert.deepEqual(first, {
    hemisphereIntensity: 0.65,
    keyIntensity: 0.45,
    fillIntensity: 0.15,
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
    keyPosition: [-20, 2.5, 20]
  });
});

test('scene lighting partial updates preserve omitted values from the prior settings', () => {
  assert.deepEqual(normalizeSceneLighting({ keyIntensity: 1.1 }, {
    hemisphereIntensity: 0.2,
    keyIntensity: 0.4,
    fillIntensity: 0.9,
    keyPosition: [-3, 7, 4]
  }), {
    hemisphereIntensity: 0.2,
    keyIntensity: 1.1,
    fillIntensity: 0.9,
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
