import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GROUND_COVER_WIND_LIMITS,
  computeGroundCoverWindAngle,
  normalizeGroundCoverWindStrength
} from '../src/core/GroundCoverWind.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [viewportSource, sceneSource, indexSource, workerSource, handoffSource] = await Promise.all([
  read('../src/ui/Viewport.js'), read('../src/core/SceneDocument.js'), read('../index.html'),
  read('../sw.js'), read('../HANDOFF.md')
]);

test('ground-cover breeze strength is finite, clamped and backward-compatible', () => {
  assert.equal(normalizeGroundCoverWindStrength(undefined), GROUND_COVER_WIND_LIMITS.defaultStrength);
  assert.equal(normalizeGroundCoverWindStrength(''), GROUND_COVER_WIND_LIMITS.defaultStrength);
  assert.equal(normalizeGroundCoverWindStrength(-2), 0);
  assert.equal(normalizeGroundCoverWindStrength(5), 1);
  assert.equal(normalizeGroundCoverWindStrength(NaN), GROUND_COVER_WIND_LIMITS.defaultStrength);
});

test('ground-cover sway is deterministic, spatially varied and bounded by the maximum lean', () => {
  const input = { x: 2.1, y: -3.7, index: 12, timeSeconds: 8.25, strength: 0.8 };
  const first = computeGroundCoverWindAngle(input);
  assert.equal(first, computeGroundCoverWindAngle(input));
  assert.ok(Math.abs(first) <= GROUND_COVER_WIND_LIMITS.maxLeanRadians * input.strength);
  assert.notEqual(first, computeGroundCoverWindAngle({ ...input, x: input.x + 1 }));
  assert.notEqual(first, computeGroundCoverWindAngle({ ...input, index: input.index + 1 }));
});

test('zero breeze, malformed input and invalid strength fail safely to a neutral pose', () => {
  assert.equal(computeGroundCoverWindAngle({ timeSeconds: 4, strength: 0 }), 0);
  assert.equal(computeGroundCoverWindAngle({ x: NaN, timeSeconds: 4, strength: 1 }), 0);
  assert.equal(computeGroundCoverWindAngle({ x: 1, y: 2, index: 3, timeSeconds: 4, strength: Infinity }), 0);
});

test('Ground cover wind animates only instance matrices and restores the exact source pose when disabled', () => {
  assert.match(viewportSource, /updateAnimatedGroundCoverWind\(timestamp = performance\.now\(\)\)/);
  assert.match(viewportSource, /GROUND_COVER_WIND_LIMITS\.frameIntervalMs/);
  assert.match(viewportSource, /computeGroundCoverWindAngle\(/);
  assert.match(viewportSource, /mesh\.setMatrixAt\(index, scratch\.compose\)/);
  assert.match(viewportSource, /mesh\.instanceMatrix\.array\.set\(record\.baseMatrices\)/);
  assert.match(viewportSource, /record\.windActive = false/);
  assert.match(viewportSource, /record\.windActive = true/);
  assert.match(viewportSource, /const canAnimate = this\.running && !this\.editOverlay/);
  assert.match(sceneSource, /normalizeGroundCoverSettings\(ground\.userData\.bl3ndGroundCoverSettings\)/);
  assert.match(indexSource, /id="ground-cover-wind"/);
  assert.match(indexSource, /set it to 0 to keep the cover still/i);
  assert.match(workerSource, /GroundCoverWind\.js/);
  assert.match(handoffSource, /v0\.1\.258 — Animated GPU-Instanced Ground Cover/);
});
