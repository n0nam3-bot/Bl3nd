import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GROUND_CONTACT_OFFSET } from '../src/core/GroundObject.js';
import {
  WATER_DEFAULT_SIZE, WATER_MIN_SIZE, WATER_MAX_SIZE, WATER_CONTACT_OFFSET,
  WATER_WAVE_HEIGHT_LIMIT, WATER_WAVE_CENTER_OFFSET, WATER_ANIMATION_DEFAULT_ENABLED, WATER_ANIMATION_DEFAULT_SPEED,
  WATER_ANIMATION_MAX_SURFACES, WATER_ANIMATION_VERTEX_BUDGET, WATER_ANIMATION_FRAME_INTERVAL_MS,
  WATER_FOAM_DEFAULT_STRENGTH, WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, WATER_SHORELINE_FOAM_DEFAULT_WIDTH, WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, WATER_CURRENT_DEFAULT_DIRECTION, WATER_CURRENT_DEFAULT_STRENGTH, WATER_WAVE_CHOPPINESS_DEFAULT, WATER_WAVE_CHOPPINESS_MIN, WATER_WAVE_CHOPPINESS_MAX, normalizeWaterWaveChoppiness, WATER_WAVE_LENGTH_DEFAULT, WATER_WAVE_LENGTH_MIN, WATER_WAVE_LENGTH_MAX, normalizeWaterWaveLength, WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, WATER_WAVE_PROFILE_SHARPNESS_MIN, WATER_WAVE_PROFILE_SHARPNESS_MAX, normalizeWaterWaveProfileSharpness, WATER_WAVE_DIRECTION_DEFAULT, normalizeWaterWaveDirection, WATER_WAVE_AMPLITUDE_DEFAULT, WATER_WAVE_AMPLITUDE_MIN, WATER_WAVE_AMPLITUDE_MAX, normalizeWaterWaveAmplitude, WATER_WAVE_TURBULENCE_DEFAULT, WATER_WAVE_TURBULENCE_MIN, WATER_WAVE_TURBULENCE_MAX, normalizeWaterWaveTurbulence, WATER_WAVE_PHASE_OFFSET_DEFAULT, WATER_WAVE_PHASE_OFFSET_MIN, WATER_WAVE_PHASE_OFFSET_MAX, normalizeWaterWavePhaseOffset, normalizeWaterFoamStrength, normalizeWaterShorelineFoamWidth, normalizeWaterShorelineFoamPatchScale, normalizeWaterCurrentDirection, normalizeWaterCurrentStrength, getWaterCurrentOffset,
  normalizeWaterSize, normalizeWaterWaveSpeed, advanceWaterAnimationClockState, getWaterPlacement, getWaterSurfaceSegments,
  evaluateWaterWaveHeight, evaluateAnimatedWaterWaveHeight, evaluateAnimatedWaterFoam, applyWaterWaveDisplacement, applyAnimatedWaterWaveDisplacement,
  applyAnimatedWaterFoamColors, captureWaterSurfaceBaseColors, restoreWaterSurfaceBaseColors,
  captureWaterSurfaceBaseHeights, restoreWaterSurfaceBaseHeights,
  isWaterObject, readWaterSize, readWaterAnimationSettings, setWaterAnimationSettings, selectAnimatedWaterMeshes, resizeWaterObject
} from '../src/core/WaterObject.js';

const sceneSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const indexSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
const modelIOSource = await readFile(new URL('../src/io/ModelIO.js', import.meta.url), 'utf8');
const historySource = await readFile(new URL('../src/core/HistoryLabel.js', import.meta.url), 'utf8');

function water({ x = 1, y = 1, z = 1, base = WATER_DEFAULT_SIZE } = {}) {
  return {
    scale: { x, y, z },
    userData: { bl3ndEnvironmentType: 'water', bl3ndWaterBaseSize: base },
    updateMatrixWorld(value) { this.updated = value; }
  };
}

test('Water footprint is finite and clamped to the supported 4–200 unit range', () => {
  assert.equal(normalizeWaterSize(NaN), WATER_DEFAULT_SIZE);
  assert.equal(normalizeWaterSize(Infinity), WATER_DEFAULT_SIZE);
  assert.equal(normalizeWaterSize(-500), WATER_MIN_SIZE);
  assert.equal(normalizeWaterSize(0), WATER_MIN_SIZE);
  assert.equal(normalizeWaterSize(9999), WATER_MAX_SIZE);
  assert.equal(normalizeWaterSize(37.5), 37.5);
});

test('Water placement follows cursor XY and sits just above the Ground receiver plane', () => {
  assert.deepEqual(getWaterPlacement([2, -3, 0]), [2, -3, -WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET]);
  assert.ok(Math.abs((GROUND_CONTACT_OFFSET - WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET) - WATER_WAVE_HEIGHT_LIMIT - 0.01) < 1e-9);
  assert.ok(Math.abs((GROUND_CONTACT_OFFSET - WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET) + WATER_WAVE_HEIGHT_LIMIT - 0.09) < 1e-9);
  assert.deepEqual(getWaterPlacement({ x: 4, y: 5, z: 8 }), [4, 5, 8 - WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET]);
  assert.deepEqual(getWaterPlacement([NaN, undefined, Infinity]), [0, 0, -WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET]);
});

test('Water identification and displayed size use saved base size plus live XY scale', () => {
  const object = water({ x: 2, y: 1 });
  assert.equal(isWaterObject(object), true);
  assert.equal(readWaterSize(object), 30);
  assert.equal(isWaterObject({ userData: { bl3ndEnvironmentType: 'ground' } }), false);
  assert.equal(readWaterSize({ userData: {} }), WATER_DEFAULT_SIZE);
});

test('Water resize preserves XY aspect ratio and Z scale, then updates world matrices', () => {
  const object = water({ x: 2, y: -1, z: 3 });
  const initialRatio = Math.abs(object.scale.x / object.scale.y);
  assert.deepEqual(resizeWaterObject(object, 60), { size: 60 });
  assert.equal(readWaterSize(object), 60);
  assert.equal(Math.abs(object.scale.x / object.scale.y), initialRatio);
  assert.equal(object.scale.z, 3);
  assert.equal(object.updated, true);
});

test('Water resize enforces bounds and refuses non-Water objects', () => {
  const object = water();
  assert.deepEqual(resizeWaterObject(object, 0), { size: WATER_MIN_SIZE });
  assert.deepEqual(resizeWaterObject(object, 500), { size: WATER_MAX_SIZE });
  assert.equal(resizeWaterObject({ scale: { x: 1, y: 1 }, userData: {} }, 60), false);
});

test('Water wave mesh density is bounded and scales with the requested footprint', () => {
  assert.equal(getWaterSurfaceSegments(4), 24);
  assert.ok(getWaterSurfaceSegments(80) > getWaterSurfaceSegments(20));
  assert.equal(getWaterSurfaceSegments(200), 48);
  assert.ok(getWaterSurfaceSegments(9999) <= 48);
});

test('Water wave profile is deterministic, layered and clamped to a safe displacement', () => {
  const samples = [];
  for (let row = 0; row <= 18; row++) {
    for (let column = 0; column <= 18; column++) {
      const x = (column / 18 - 0.5) * WATER_DEFAULT_SIZE;
      const y = (row / 18 - 0.5) * WATER_DEFAULT_SIZE;
      const first = evaluateWaterWaveHeight(x, y, WATER_DEFAULT_SIZE);
      assert.equal(first, evaluateWaterWaveHeight(x, y, WATER_DEFAULT_SIZE));
      assert.ok(Number.isFinite(first));
      assert.ok(Math.abs(first) <= WATER_WAVE_HEIGHT_LIMIT);
      samples.push(first);
    }
  }
  assert.ok(Math.max(...samples) > 0.03, 'the surface should contain visible raised wave crests');
  assert.ok(Math.min(...samples) < -0.03, 'the surface should contain visible lowered wave troughs');
  assert.ok(samples.every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT));
  assert.ok(Math.max(...samples) - Math.min(...samples) > 0.06, 'layered waves should create a measurable crest-to-trough range');
  assert.equal(evaluateWaterWaveHeight(NaN, 0), 0);
});


test('Water wave speed stays finite and inside the mobile-safe range', () => {
  assert.equal(normalizeWaterWaveSpeed(NaN), WATER_ANIMATION_DEFAULT_SPEED);
  assert.equal(normalizeWaterWaveSpeed(Infinity), WATER_ANIMATION_DEFAULT_SPEED);
  assert.equal(normalizeWaterWaveSpeed(0), 0.25);
  assert.equal(normalizeWaterWaveSpeed(9), 2);
  assert.equal(normalizeWaterWaveSpeed(1.15), 1.15);
});

test('animated wave phases move layered crests while preserving the static height envelope', () => {
  const samples = [];
  for (let row = 0; row <= 12; row++) {
    for (let column = 0; column <= 12; column++) {
      const x = (column / 12 - 0.5) * WATER_DEFAULT_SIZE;
      const y = (row / 12 - 0.5) * WATER_DEFAULT_SIZE;
      const base = evaluateWaterWaveHeight(x, y, WATER_DEFAULT_SIZE);
      const atZero = evaluateAnimatedWaterWaveHeight(x, y, WATER_DEFAULT_SIZE, 0, 1);
      const later = evaluateAnimatedWaterWaveHeight(x, y, WATER_DEFAULT_SIZE, 2.4, 1);
      assert.equal(atZero, base);
      assert.ok(Number.isFinite(later));
      assert.ok(Math.abs(later) <= WATER_WAVE_HEIGHT_LIMIT);
      samples.push(Math.abs(later - base));
    }
  }
  assert.ok(samples.some(value => value > 0.015), 'a later phase must visibly change the source crest/trough positions');
  assert.equal(evaluateAnimatedWaterWaveHeight(NaN, 0, 20, 1), 0);
  assert.equal(evaluateAnimatedWaterWaveHeight(0, 0, 20, Infinity), evaluateWaterWaveHeight(0, 0, 20));
});


test('per-object Water animation clocks accumulate speed changes without phase jumps and pause cleanly', () => {
  let clock = advanceWaterAnimationClockState(null, 1000, true, 0.7);
  assert.equal(clock.phaseSeconds, 0);
  clock = advanceWaterAnimationClockState(clock, 2000, true, 0.7);
  assert.ok(Math.abs(clock.phaseSeconds - 0.7) < 1e-9);
  clock = advanceWaterAnimationClockState(clock, 3000, true, 2);
  assert.ok(Math.abs(clock.phaseSeconds - 1.4) < 1e-9, 'the interval before the speed change uses the previous speed');
  clock = advanceWaterAnimationClockState(clock, 4000, true, 2);
  assert.ok(Math.abs(clock.phaseSeconds - 3.4) < 1e-9);
  clock = advanceWaterAnimationClockState(clock, 5000, false, 2);
  clock = advanceWaterAnimationClockState(clock, 9000, false, 0.25);
  assert.ok(Math.abs(clock.phaseSeconds - 3.4) < 1e-9, 'disabled time does not advance the phase');
  clock = advanceWaterAnimationClockState(clock, 10000, true, 0.25);
  assert.ok(Math.abs(clock.phaseSeconds - 3.65) < 1e-9, 'the paused interval is excluded and resumed motion uses the newly selected speed');
});

test('animated water deformation changes only Z, restores the baked pose at time zero and rejects malformed data atomically', () => {
  const source = new Float32Array([-10, -10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0]);
  const attribute = { array: source, needsUpdate: false };
  const xy = [source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]];
  const moved = applyAnimatedWaterWaveDisplacement(attribute, 20, 1.75, 0.8);
  assert.equal(moved.vertexCount, 4);
  assert.equal(attribute.needsUpdate, true);
  assert.deepEqual([source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]], xy);
  const animatedZ = [source[2], source[5], source[8], source[11]];
  assert.ok(animatedZ.some(value => Math.abs(value) > 0.005));
  const restored = applyAnimatedWaterWaveDisplacement(attribute, 20, 0, 0.8);
  assert.ok(restored);
  const expected = new Float32Array([-10, -10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0]);
  applyWaterWaveDisplacement(expected, 20);
  assert.deepEqual(Array.from(source), Array.from(expected));
  const malformed = new Float32Array([0, 0, 0, 1, 1, 1, NaN, 0, 0]);
  const original = Array.from(malformed);
  assert.equal(applyAnimatedWaterWaveDisplacement(malformed, 20, 1), false);
  assert.deepEqual(Array.from(malformed), original);
});


test('Shoreline foam patch size is per-object, bounded and preserves the 100% pattern default', () => {
  const first = water(), second = water();
  assert.equal(readWaterAnimationSettings(first).shorelineFoamPatchScale, WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE);
  assert.equal(normalizeWaterShorelineFoamPatchScale(NaN), 1);
  assert.equal(normalizeWaterShorelineFoamPatchScale(0), 0.5);
  assert.equal(normalizeWaterShorelineFoamPatchScale(9), 2);
  assert.equal(normalizeWaterShorelineFoamPatchScale(1.35), 1.35);
  const updated = setWaterAnimationSettings(first, { shorelineFoamPatchScale: 1.5 });
  assert.equal(updated.shorelineFoamPatchScale, 1.5);
  assert.equal(first.userData.bl3ndWaterShorelineFoamPatchScale, 1.5);
  assert.equal(readWaterAnimationSettings(second).shorelineFoamPatchScale, 1);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamPatchScale: -1 }).shorelineFoamPatchScale, 0.5);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamPatchScale: 4 }).shorelineFoamPatchScale, 2);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).shorelineFoamPatchScale, 1, 'legacy Water keeps the original patch pattern');
});

test('Wave Choppiness defaults to exact legacy behavior and stores a bounded per-Water value', () => {
  const first = water(), second = water();
  assert.equal(WATER_WAVE_CHOPPINESS_DEFAULT, 0);
  assert.equal(normalizeWaterWaveChoppiness(NaN), 0);
  assert.equal(normalizeWaterWaveChoppiness(-1), WATER_WAVE_CHOPPINESS_MIN);
  assert.equal(normalizeWaterWaveChoppiness(9), WATER_WAVE_CHOPPINESS_MAX);
  assert.equal(normalizeWaterWaveChoppiness(0.75), 0.75);
  assert.equal(readWaterAnimationSettings(first).waveChoppiness, 0);
  const changed = setWaterAnimationSettings(first, { waveChoppiness: 1.25 });
  assert.equal(changed.waveChoppiness, 1.25);
  assert.equal(first.userData.bl3ndWaterWaveChoppiness, 1.25);
  assert.equal(readWaterAnimationSettings(second).waveChoppiness, 0, 'each Water keeps its own setting');
  assert.equal(setWaterAnimationSettings(first, { waveChoppiness: 99 }).waveChoppiness, 2);
  assert.equal(setWaterAnimationSettings(first, { waveChoppiness: -5 }).waveChoppiness, 0);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).waveChoppiness, 0, 'legacy scenes keep the existing wave profile');
});

test('Wave Choppiness adds local-direction ripples while zero strength preserves the prior wave and foam exactly', () => {
  const points = [];
  for (let y = -8; y <= 8; y += 1.6) for (let x = -8; x <= 8; x += 1.6) points.push([x, y]);
  const original = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 1));
  const zero = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 1, 0, 0, 0));
  const east = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 1, 0, 0, 1));
  const north = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 1, 90, 0, 1));
  const wrapped = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 1, 360, 0, 1));
  assert.deepEqual(zero, original, 'zero choppiness preserves the previous profile exactly');
  assert.notDeepEqual(east, original, 'non-zero choppiness adds high-frequency surface relief');
  assert.notDeepEqual(north, east, 'the ripple direction follows the Water-local current direction setting');
  assert.deepEqual(wrapped, east, '360° direction wraps to the same pattern as 0°');
  assert.ok(east.every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT), 'choppiness stays inside the existing displacement envelope');
  const foamOld = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.37, 1));
  const foamZero = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.37, 1, 0, 0, 0));
  const foamChoppy = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.37, 1, 0, 0, 1.5));
  assert.deepEqual(foamZero, foamOld, 'zero choppiness retains crest foam exactly');
  assert.notDeepEqual(foamChoppy, foamOld, 'crest foam follows choppy wave peaks');
  const positions = new Float32Array(points.flatMap(([x, y]) => [x, y, 0]));
  const baselineColors = new Float32Array(positions.length).fill(1);
  const plainColors = new Float32Array(baselineColors);
  const choppyColors = new Float32Array(baselineColors);
  applyAnimatedWaterFoamColors(positions, plainColors, 20, 1.37, 1, baselineColors, [0.02, 0.2, 0.25], 1, null, 1, 0, 0, 0);
  applyAnimatedWaterFoamColors(positions, choppyColors, 20, 1.37, 1, baselineColors, [0.02, 0.2, 0.25], 1, null, 1, 0, 0, 1.5);
  assert.notDeepEqual(Array.from(choppyColors), Array.from(plainColors), 'transient crest-foam colors use the choppy peak profile');
});

test('Animated Water batch applies bounded choppiness without changing XY or exceeding the existing height range', () => {
  const source = new Float32Array([-10, -10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0]);
  const positions = { array: source, needsUpdate: false };
  const xy = [source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]];
  const baseline = new Float32Array(source);
  const result = applyAnimatedWaterWaveDisplacement(positions, 20, 2.1, 1, 90, 0, 2);
  assert.equal(result.vertexCount, 4);
  assert.equal(positions.needsUpdate, true);
  assert.ok(result.minimumDisplacement >= -WATER_WAVE_HEIGHT_LIMIT);
  assert.ok(result.maximumDisplacement <= WATER_WAVE_HEIGHT_LIMIT);
  assert.notDeepEqual(Array.from(source), Array.from(baseline));
  assert.deepEqual([source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]], xy);
});

test('Water animation settings default on for legacy objects and remain independently editable', () => {
  const object = water();
  assert.deepEqual(readWaterAnimationSettings(object), { enabled: WATER_ANIMATION_DEFAULT_ENABLED, speed: WATER_ANIMATION_DEFAULT_SPEED, foamStrength: WATER_FOAM_DEFAULT_STRENGTH, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT });
  assert.deepEqual(setWaterAnimationSettings(object, { enabled: false, speed: 1.25 }), { enabled: false, speed: 1.25, foamStrength: WATER_FOAM_DEFAULT_STRENGTH, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT });
  assert.deepEqual(readWaterAnimationSettings(object), { enabled: false, speed: 1.25, foamStrength: WATER_FOAM_DEFAULT_STRENGTH, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT });
  assert.deepEqual(setWaterAnimationSettings(object, { speed: 99 }), { enabled: false, speed: 2, foamStrength: WATER_FOAM_DEFAULT_STRENGTH, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT });
  assert.equal(setWaterAnimationSettings({ userData: {} }, { enabled: true }), false);
});


test('Water foam strength is per-object, defaults to the existing full look and clamps safely', () => {
  const object = water();
  assert.equal(readWaterAnimationSettings(object).foamStrength, WATER_FOAM_DEFAULT_STRENGTH);
  assert.equal(normalizeWaterFoamStrength(NaN), 1);
  assert.equal(normalizeWaterFoamStrength(-2), 0);
  assert.equal(normalizeWaterFoamStrength(2), 1);
  assert.equal(normalizeWaterFoamStrength(0.35), 0.35);
  assert.deepEqual(setWaterAnimationSettings(object, { foamStrength: 0.35 }), {
    enabled: WATER_ANIMATION_DEFAULT_ENABLED, speed: WATER_ANIMATION_DEFAULT_SPEED, foamStrength: 0.35, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT
  });
  assert.equal(object.userData.bl3ndWaterFoamStrength, 0.35);
  assert.deepEqual(setWaterAnimationSettings(object, { foamStrength: 0 }), {
    enabled: WATER_ANIMATION_DEFAULT_ENABLED, speed: WATER_ANIMATION_DEFAULT_SPEED, foamStrength: 0, shorelineFoamStrength: WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT
  });
  assert.equal(readWaterAnimationSettings(water({ base: 12 })).foamStrength, 1, 'legacy water objects keep the existing foam appearance');
});


test('Water shoreline foam strength is independent, per-object and defaults to the full existing effect', () => {
  const first = water(), second = water();
  assert.equal(readWaterAnimationSettings(first).shorelineFoamStrength, WATER_SHORELINE_FOAM_DEFAULT_STRENGTH);
  assert.deepEqual(setWaterAnimationSettings(first, { shorelineFoamStrength: 0.4 }), {
    enabled: WATER_ANIMATION_DEFAULT_ENABLED, speed: WATER_ANIMATION_DEFAULT_SPEED,
    foamStrength: WATER_FOAM_DEFAULT_STRENGTH, shorelineFoamStrength: 0.4, shorelineFoamWidth: WATER_SHORELINE_FOAM_DEFAULT_WIDTH, shorelineFoamPatchScale: WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, currentDirection: WATER_CURRENT_DEFAULT_DIRECTION, currentStrength: WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness: WATER_WAVE_CHOPPINESS_DEFAULT, waveLength: WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness: WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection: WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude: WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence: WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset: WATER_WAVE_PHASE_OFFSET_DEFAULT
  });
  assert.equal(first.userData.bl3ndWaterShorelineFoamStrength, 0.4);
  assert.equal(readWaterAnimationSettings(second).shorelineFoamStrength, 1);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamStrength: -2 }).shorelineFoamStrength, 0);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamStrength: 2 }).shorelineFoamStrength, 1);
  assert.equal(readWaterAnimationSettings(water({ base: 12 })).shorelineFoamStrength, 1, 'legacy Water has unchanged shoreline foam by default');
});


test('Shoreline foam width is per-object, bounded and preserves the previous 100% default', () => {
  const first = water(), second = water();
  assert.equal(readWaterAnimationSettings(first).shorelineFoamWidth, WATER_SHORELINE_FOAM_DEFAULT_WIDTH);
  assert.equal(normalizeWaterShorelineFoamWidth(NaN), 1);
  assert.equal(normalizeWaterShorelineFoamWidth(0), 0.25);
  assert.equal(normalizeWaterShorelineFoamWidth(9), 2);
  assert.equal(normalizeWaterShorelineFoamWidth(0.65), 0.65);
  const updated = setWaterAnimationSettings(first, { shorelineFoamWidth: 1.5 });
  assert.equal(updated.shorelineFoamWidth, 1.5);
  assert.equal(first.userData.bl3ndWaterShorelineFoamWidth, 1.5);
  assert.equal(readWaterAnimationSettings(second).shorelineFoamWidth, 1);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamWidth: -1 }).shorelineFoamWidth, 0.25);
  assert.equal(setWaterAnimationSettings(first, { shorelineFoamWidth: 4 }).shorelineFoamWidth, 2);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).shorelineFoamWidth, 1, 'legacy Water retains the previous shoreline width');
});


test('Water animation restores each object’s exact saved vertex profile, including legacy flat and baked-wave meshes', () => {
  for (const initialZ of [0, -0.035, 0.028]) {
    const source = new Float32Array([-1, -1, initialZ, 1, -1, initialZ, -1, 1, initialZ, 1, 1, initialZ]);
    const attribute = { array: source, needsUpdate: false };
    const baseline = captureWaterSurfaceBaseHeights(attribute);
    const storedZ = Math.fround(initialZ);
    assert.deepEqual(Array.from(baseline), [storedZ, storedZ, storedZ, storedZ]);
    applyAnimatedWaterWaveDisplacement(attribute, 20, 1.7, 1.2);
    assert.ok([source[2], source[5], source[8], source[11]].some(value => Math.abs(value - storedZ) > 0.001));
    const restored = restoreWaterSurfaceBaseHeights(attribute, baseline);
    assert.equal(restored.vertexCount, 4);
    assert.equal(attribute.needsUpdate, true);
    assert.deepEqual([source[2], source[5], source[8], source[11]], [storedZ, storedZ, storedZ, storedZ]);
  }
  const malformed = new Float32Array([0, 0, 0, 1, 1, 1, NaN, 0, 0]);
  assert.equal(captureWaterSurfaceBaseHeights(malformed), false);
  const valid = new Float32Array([0, 0, 0, 1, 1, 1, 0, 1, 0]);
  const before = Array.from(valid);
  assert.equal(restoreWaterSurfaceBaseHeights(valid, [0, Infinity, 0]), false);
  assert.deepEqual(Array.from(valid), before, 'malformed saved positions must reject before changing the buffer');
});

test('Water crest foam is deterministic, bounded and advects with the wave phase', () => {
  const points = [];
  for (let y = -10; y <= 10; y += 2) for (let x = -10; x <= 10; x += 2) points.push([x, y]);
  const first = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 0.4, 1));
  const repeat = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 0.4, 1));
  const later = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 2.4, 1));
  assert.deepEqual(first, repeat);
  assert.ok(first.every(value => Number.isFinite(value) && value >= 0 && value <= 0.58));
  assert.ok(first.some(value => value > 0.05), 'foam should appear on a subset of wave crests');
  assert.notDeepEqual(first, later, 'foam breakup should move as the wave phase advances');
  assert.equal(evaluateAnimatedWaterFoam(NaN, 0, 20, 0), 0);
});

test('Water crest foam modifies only transient vertex-color multipliers and restores exact source colors', () => {
  const positions = new Float32Array([
    -10, -10, 0, 0, -10, 0, 10, -10, 0,
    -10, 0, 0, 0, 0, 0, 10, 0, 0,
    -10, 10, 0, 0, 10, 0, 10, 10, 0
  ]);
  const colorSource = new Float32Array(positions.length).fill(1);
  const colors = { array: new Float32Array(colorSource), needsUpdate: false };
  const baseline = captureWaterSurfaceBaseColors(colors);
  const positionsBefore = Array.from(positions);
  const result = applyAnimatedWaterFoamColors(positions, colors, 20, 0.7, 1, baseline, { r: 0.017, g: 0.22, b: 0.25 });
  assert.equal(result.vertexCount, 9);
  assert.ok(result.maximumFoam > 0);
  assert.equal(colors.needsUpdate, true);
  assert.deepEqual(Array.from(positions), positionsBefore, 'appearance must not alter the wave geometry');
  assert.ok(Array.from(colors.array).some(value => value > 1), 'white crest foam must brighten the existing material without changing its color');
  const restored = restoreWaterSurfaceBaseColors(colors, baseline);
  assert.equal(restored.vertexCount, 9);
  assert.deepEqual(Array.from(colors.array), Array.from(colorSource));
  assert.equal(colors.needsUpdate, true);
});

test('Water foam strength scales transient whitening without changing the saved baseline', () => {
  const positions = new Float32Array([
    -10, -10, 0, 0, -10, 0, 10, -10, 0,
    -10, 0, 0, 0, 0, 0, 10, 0, 0,
    -10, 10, 0, 0, 10, 0, 10, 10, 0
  ]);
  const baseline = new Float32Array(positions.length).fill(1);
  const makeColors = () => ({ array: new Float32Array(baseline), needsUpdate: false });
  const full = makeColors(), half = makeColors(), none = makeColors();
  const fullResult = applyAnimatedWaterFoamColors(positions, full, 20, 0.7, 1, baseline, { r: 0.017, g: 0.22, b: 0.25 });
  const halfResult = applyAnimatedWaterFoamColors(positions, half, 20, 0.7, 1, baseline, { r: 0.017, g: 0.22, b: 0.25 }, 0.5);
  const noneResult = applyAnimatedWaterFoamColors(positions, none, 20, 0.7, 1, baseline, { r: 0.017, g: 0.22, b: 0.25 }, 0);
  assert.ok(fullResult.maximumFoam > 0);
  assert.equal(halfResult.maximumFoam, fullResult.maximumFoam * 0.5);
  assert.equal(noneResult.maximumFoam, 0);
  assert.ok(Math.max(...half.array) < Math.max(...full.array));
  assert.deepEqual(Array.from(none.array), Array.from(baseline));
  assert.deepEqual(Array.from(baseline), new Array(positions.length).fill(1));
});


test('Crest and shoreline foam strengths independently control only their own whitening layer', () => {
  const positions = new Float32Array([-10, -10, 0, 0, -10, 0, 10, -10, 0, -10, 0, 0, 0, 0, 0, 10, 0, 0]);
  const baseline = new Float32Array(positions.length).fill(1);
  const shore = new Float32Array([0.46, 0.46, 0.46, 0.46, 0.46, 0.46]);
  const colors = () => ({ array: new Float32Array(baseline), needsUpdate: false });
  const crestOnly = colors(), crestDefault = colors(), shoreOnly = colors(), bothOff = colors();
  const crestResult = applyAnimatedWaterFoamColors(positions, crestOnly, 20, 0.8, 1, baseline, [0.02, 0.2, 0.25], 0.5, shore, 0);
  const crestWithoutShore = applyAnimatedWaterFoamColors(positions, crestDefault, 20, 0.8, 1, baseline, [0.02, 0.2, 0.25], 0.5);
  const shoreResult = applyAnimatedWaterFoamColors(positions, shoreOnly, 20, 0.8, 1, baseline, [0.02, 0.2, 0.25], 0, shore, 0.5);
  const offResult = applyAnimatedWaterFoamColors(positions, bothOff, 20, 0.8, 1, baseline, [0.02, 0.2, 0.25], 0, shore, 0);
  assert.ok(crestResult.maximumFoam > 0);
  assert.equal(crestResult.maximumFoam, crestWithoutShore.maximumFoam, 'crest control is independent of shoreline strength');
  assert.ok(shoreResult.maximumFoam > 0, 'shoreline remains visible when crest strength is zero');
  assert.ok(Math.abs(shoreResult.maximumFoam - 0.23) < 1e-6, 'shoreline uses its own strength');
  assert.equal(offResult.maximumFoam, 0);
  assert.deepEqual(Array.from(bothOff.array), Array.from(baseline));
  assert.ok(Math.max(...crestOnly.array) > 1, 'crest strength still produces peak foam');
  assert.ok(Math.max(...shoreOnly.array) > 1, 'shoreline strength still produces shore foam');
});


test('Water foam color update validates all source buffers before mutating any value', () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]);
  const colors = new Float32Array([1, 1, 1, 1, 1, 1, 1, 1, 1]);
  const before = Array.from(colors);
  assert.equal(applyAnimatedWaterFoamColors(positions, colors, 20, 1, 1, [1, 1, NaN, 1, 1, 1, 1, 1, 1]), false);
  assert.equal(applyAnimatedWaterFoamColors(positions, colors, 20, Infinity, 1), false);
  assert.equal(applyAnimatedWaterFoamColors(positions, new Float32Array([1, 1, 1]), 20, 1), false);
  assert.deepEqual(Array.from(colors), before);
  assert.equal(captureWaterSurfaceBaseColors(new Float32Array([1, 1, NaN, 1, 1, 1, 1, 1, 1])), false);
  assert.equal(restoreWaterSurfaceBaseColors(colors, [1, 1, 1]), false);
});

test('Water animation candidate selection enforces per-frame surface and total vertex budgets', () => {
  const make = (count, enabled = true, visible = true) => ({
    visible, userData: { bl3ndEnvironmentType: 'water', bl3ndWaterAnimated: enabled },
    geometry: { getAttribute: () => ({ count }) }
  });
  const candidates = [make(3000), make(3000), make(3000), make(20), make(10, false), make(10, true, false)];
  const selected = selectAnimatedWaterMeshes(candidates);
  assert.equal(WATER_ANIMATION_MAX_SURFACES, 3);
  assert.equal(WATER_ANIMATION_VERTEX_BUDGET, 8192);
  assert.equal(selected.length, 3, 'the remaining budget may still admit a later smaller surface');
  assert.equal(selected[0], candidates[0]);
  assert.equal(selected[1], candidates[1]);
  assert.equal(selected[2], candidates[3]);
  assert.ok(selected.reduce((sum, mesh) => sum + mesh.geometry.getAttribute('position').count, 0) <= WATER_ANIMATION_VERTEX_BUDGET);
  assert.equal(WATER_ANIMATION_FRAME_INTERVAL_MS, 50);
  assert.deepEqual(selectAnimatedWaterMeshes([make(9000)]), []);
});

test('Water wave displacement modifies only local Z and validates the full attribute before mutation', () => {
  const source = new Float32Array([
    -10, -10, 0,  10, -10, 0,  -10, 10, 0,
    10, 10, 0
  ]);
  const attribute = { array: source, needsUpdate: false };
  const beforeXY = [source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]];
  const result = applyWaterWaveDisplacement(attribute, 20);
  assert.deepEqual(result && result.vertexCount, 4);
  assert.equal(attribute.needsUpdate, true);
  assert.deepEqual([source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]], beforeXY);
  assert.ok(source[2] !== 0 || source[5] !== 0 || source[8] !== 0 || source[11] !== 0);
  assert.ok([source[2], source[5], source[8], source[11]].every(value => Math.abs(value) <= WATER_WAVE_HEIGHT_LIMIT));
  const malformed = new Float32Array([0, 0, 0, 1, 1, 1, NaN, 0, 0]);
  const original = Array.from(malformed);
  assert.equal(applyWaterWaveDisplacement(malformed, 20), false);
  assert.deepEqual(Array.from(malformed), original, 'invalid positions must reject before changing any vertex');
  assert.equal(applyWaterWaveDisplacement(new Float32Array([0, 0, 0]), 20), false);
});

test('SceneDocument creates Water as an editable, subdivided and wave-shaped glossy receiver', () => {
  assert.match(sceneSource, /addWater\(\{[\s\S]{0,130}this\.setMode\('object'\)/);
  assert.match(sceneSource, /new THREE\.PlaneGeometry\(waterSize, waterSize, segments, segments\)/);
  assert.match(sceneSource, /applyWaterWaveDisplacement\(geometry\.getAttribute\('position'\), waterSize\)/);
  assert.match(sceneSource, /if \(!normalsPreservedBySeamSplit\) geometry\.computeVertexNormals\(\)/);
  assert.match(sceneSource, /geometry\.computeBoundingSphere\(\)/);
  assert.match(sceneSource, /bl3ndWaterWaveProfile = 'static-ripple-v1'/);
  assert.match(sceneSource, /color: WATER_MATERIAL_COLOR, roughness: 0\.24, metalness: 0\.08/);
  assert.match(sceneSource, /water\.castShadow = false/);
  assert.match(sceneSource, /water\.receiveShadow = true/);
  assert.match(sceneSource, /water\.userData\.bl3ndEnvironmentType = 'water'/);
  assert.match(sceneSource, /water\.userData\.bl3ndWaterBaseSize = waterSize/);
  assert.match(sceneSource, /water\.userData\.bl3ndWaterAnimated = WATER_ANIMATION_DEFAULT_ENABLED/);
  assert.match(sceneSource, /setWaterSize\(water = this\.activeObject/);
  assert.match(sceneSource, /setWaterAnimation\(water = this\.activeObject/);
});

test('Water type and bounded base footprint survive duplicate, snapshot and restore', () => {
  assert.match(sceneSource, /duplicate\.userData\.bl3ndEnvironmentType = 'water'/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterBaseSize/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterAnimated = waterAnimation\?\.enabled/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterFoamStrength = waterAnimation\?\.foamStrength/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterShorelineFoamStrength = waterAnimation\?\.shorelineFoamStrength/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterShorelineFoamWidth = waterAnimation\?\.shorelineFoamWidth/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterShorelineFoamPatchScale = waterAnimation\?\.shorelineFoamPatchScale/);
  assert.match(sceneSource, /waterFoamStrength: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /foamStrength: item\.waterFoamStrength === undefined \? WATER_FOAM_DEFAULT_STRENGTH : item\.waterFoamStrength/);
  assert.match(sceneSource, /waterShorelineFoamStrength: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /shorelineFoamStrength: item\.waterShorelineFoamStrength === undefined \? WATER_SHORELINE_FOAM_DEFAULT_STRENGTH : item\.waterShorelineFoamStrength/);
  assert.match(sceneSource, /waterShorelineFoamWidth: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /shorelineFoamWidth: item\.waterShorelineFoamWidth === undefined \? WATER_SHORELINE_FOAM_DEFAULT_WIDTH : item\.waterShorelineFoamWidth/);
  assert.match(sceneSource, /waterShorelineFoamPatchScale: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /shorelineFoamPatchScale: item\.waterShorelineFoamPatchScale === undefined \? WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE : item\.waterShorelineFoamPatchScale/);
  assert.match(sceneSource, /waterAnimated: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /typeof item\.waterAnimated === 'boolean' \? item\.waterAnimated : WATER_ANIMATION_DEFAULT_ENABLED/);
  assert.match(sceneSource, /waterBaseSize: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /if \(item\.environmentType === 'water'\)/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndWaterBaseSize = normalizeWaterSize\(item\.waterBaseSize\)/);
});

test('Water current settings are independent per object, bounded and preserve the previous look when disabled', () => {
  const first = water(), second = water();
  assert.equal(readWaterAnimationSettings(first).currentDirection, WATER_CURRENT_DEFAULT_DIRECTION);
  assert.equal(readWaterAnimationSettings(first).currentStrength, WATER_CURRENT_DEFAULT_STRENGTH);
  assert.equal(normalizeWaterCurrentDirection(NaN), 0);
  assert.equal(normalizeWaterCurrentDirection(-10), 0);
  assert.equal(normalizeWaterCurrentDirection(375), 360);
  assert.equal(normalizeWaterCurrentDirection(135), 135);
  assert.equal(normalizeWaterCurrentStrength(NaN), 0);
  assert.equal(normalizeWaterCurrentStrength(-1), 0);
  assert.equal(normalizeWaterCurrentStrength(3), 2);
  assert.equal(normalizeWaterCurrentStrength(1.25), 1.25);

  const updated = setWaterAnimationSettings(first, { currentDirection: 135, currentStrength: 1.25 });
  assert.equal(updated.currentDirection, 135);
  assert.equal(updated.currentStrength, 1.25);
  assert.equal(first.userData.bl3ndWaterCurrentDirection, 135);
  assert.equal(first.userData.bl3ndWaterCurrentStrength, 1.25);
  assert.equal(readWaterAnimationSettings(second).currentStrength, 0);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).currentStrength, 0, 'legacy Water retains the previous look');

  assert.deepEqual(getWaterCurrentOffset(2, 0, 0), { x: 0, y: 0 });
  const east = getWaterCurrentOffset(2, 0, 1);
  const north = getWaterCurrentOffset(2, 90, 1);
  const eastAt360 = getWaterCurrentOffset(2, 360, 1);
  assert.ok(east.x > 0 && Math.abs(east.y) < 1e-10);
  assert.ok(Math.abs(north.x) < 1e-10 && north.y > 0);
  assert.deepEqual(eastAt360, east, '360° is equivalent to 0°');

  const points = [];
  for (let y = -6; y <= 6; y += 2) for (let x = -6; x <= 6; x += 2) points.push([x, y]);
  const still = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.4, 1));
  const disabled = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.4, 1, 90, 0));
  const moving = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.4, 1, 90, 1.5));
  assert.deepEqual(disabled, still, 'zero current exactly preserves existing wave evaluation');
  assert.notDeepEqual(moving, still, 'non-zero current advects the wave profile');
  const foamStill = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.4, 1));
  const foamMoving = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.4, 1, 90, 1.5));
  assert.notDeepEqual(foamMoving, foamStill, 'crest foam breakup follows the current');
});

test('Water is exposed through Add, selectable Scene size controls and offline app shell', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.water\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_size'/);
  assert.match(mainSource, /isWaterObject\(sceneDocument\.activeObject\)/);
  assert.match(mainSource, /#water-size'\)\.addEventListener\('change'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_animation'/);
  assert.match(mainSource, /advanceAnimatedWaterClock\(object, performance\.now\(\), previousSettings\.enabled, previousSettings\.speed\)/);
  assert.match(mainSource, /#water-animate'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#water-wave-speed'\)\.addEventListener\('change'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_foam_strength'/);
  assert.match(mainSource, /#water-foam-strength'\)\.addEventListener\('change'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_shoreline_foam_strength'/);
  assert.match(mainSource, /#water-shoreline-foam-strength'\)\.addEventListener\('change'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_shoreline_foam_width'/);
  assert.match(mainSource, /#water-shoreline-foam-width'\)\.addEventListener\('change'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_shoreline_foam_patch_scale'/);
  assert.match(mainSource, /#water-shoreline-foam-patch-scale'\)\.addEventListener\('change'/);
  assert.match(indexSource, /Add → Surface → Water/);
  assert.match(indexSource, /id="water-size"[^>]+min="4"[^>]+max="200"/);
  assert.match(indexSource, /id="water-settings" hidden/);
  assert.match(indexSource, /id="water-animate" type="checkbox"/);
  assert.match(indexSource, /id="water-wave-speed"[^>]+min="0\.25"[^>]+max="2"/);
  assert.match(indexSource, /id="water-foam-strength"[^>]+min="0"[^>]+max="1"/);
  assert.match(indexSource, /Crest Foam Strength/);
  assert.match(indexSource, /id="water-shoreline-foam-strength"[^>]+min="0"[^>]+max="1"/);
  assert.match(indexSource, /Shoreline Foam Strength/);
  assert.match(indexSource, /id="water-shoreline-foam-width"[^>]+min="0\.25"[^>]+max="2"/);
  assert.match(indexSource, /Shoreline Foam Width/);
  assert.match(indexSource, /id="water-shoreline-foam-patch-scale"[^>]+min="0\.5"[^>]+max="2"/);
  assert.match(indexSource, /Shoreline Foam Patch Size/);
  assert.match(indexSource, /Shoreline Foam Width changes the ribbon\/depth band from 25% to 200%/);
  assert.match(workerSource, /\.\/src\/core\/WaterObject\.js/);
  assert.match(viewportSource, /updateAnimatedWaterSurfaces\((?:performance\.now\(\)|now)\)/);
  assert.match(viewportSource, /computeVertexNormals/);
  assert.match(viewportSource, /WATER_ANIMATION_FRAME_INTERVAL_MS/);
  assert.match(viewportSource, /WATER_ANIMATION_VERTEX_BUDGET/);
  assert.match(viewportSource, /updated \+ positions\.count > WATER_ANIMATION_VERTEX_BUDGET/);
  assert.match(viewportSource, /prepareAnimatedWaterSurface\(mesh\)/);
  assert.match(viewportSource, /waterAnimationBasePositions = new WeakMap\(\)/);
  assert.match(viewportSource, /waterAnimationBaseColors = new WeakMap\(\)/);
  assert.match(viewportSource, /applyAnimatedWaterFoamColors\(positions, colors, size, phaseSeconds, 1, baselineColors, materialColor, settings\.foamStrength, shorelineAppearance\?\.foam \?\? null, settings\.shorelineFoamStrength, settings\.currentDirection, settings\.currentStrength, settings\.waveChoppiness, settings\.waveLength, settings\.waveProfileSharpness, settings\.waveDirection, settings\.waveAmplitude, settings\.waveTurbulence, settings\.wavePhaseOffset, shorelineAppearance\?\.shallowTint \?\? null\)/);
  assert.match(viewportSource, /foamWidth: settings\.shorelineFoamWidth/);
  assert.match(viewportSource, /foamPatchScale: settings\.shorelineFoamPatchScale/);
  assert.match(viewportSource, /material\.vertexColors = true/);
  assert.match(viewportSource, /restoreWaterSurfaceBaseColors\(colors, baselineColors\)/);
  assert.match(viewportSource, /waterAnimationDeformedGeometries = new WeakSet\(\)/);
  assert.match(viewportSource, /waterAnimationDeformedGeometries\.delete\(geometry\)/);
  assert.match(viewportSource, /waterAnimationDeformedGeometries\.add\(geometry\)/);
  assert.match(viewportSource, /advanceWaterAnimationClockState/);
  assert.match(viewportSource, /previousMeshes = new Set\(this\.waterAnimationMeshes\)/);
  assert.match(viewportSource, /captureWaterSurfaceBaseHeights/);
  assert.match(viewportSource, /restoreWaterSurfaceBaseHeights/);
  assert.match(viewportSource, /if \(!wasEditing && targets\.length\) \{\s*this\.resetAllWaterSurfacesToSourcePose\(\);\s*this\.resetAllVegetationWindToSourcePose\(\);\s*\}/);
  assert.match(viewportSource, /this\.resetAllWaterSurfacesToSourcePose\(\);/);
  assert.match(viewportSource, /pauseWaterAnimationsForExport/);
  assert.match(viewportSource, /resetAllWaterSurfacesToSourcePose\(\)/);
  assert.match(modelIOSource, /pauseWaterAnimationsForExport/);
  assert.match(modelIOSource, /finally \{\s*resumeWaterAnimation\?\.\(\);/);
  assert.match(historySource, /'object\.set_water_animation': 'Adjust Water Wave Motion'/);
  assert.match(historySource, /'object\.set_water_foam_strength': 'Adjust Water Crest Foam'/);
  assert.match(historySource, /'object\.set_water_shoreline_foam_strength': 'Adjust Water Shoreline Foam'/);
  assert.match(historySource, /'object\.set_water_shoreline_foam_width': 'Adjust Water Shoreline Foam Width'/);
  assert.match(historySource, /'object\.set_water_shoreline_foam_patch_scale': 'Adjust Water Shoreline Foam Patch Size'/);
  assert.match(historySource, /'object\.set_water_current': 'Adjust Water Current'/);
  assert.match(historySource, /'object\.set_water_wave_choppiness': 'Adjust Water Wave Choppiness'/);
  assert.match(historySource, /'object\.set_water_wave_length': 'Adjust Water Wave Length'/);
  assert.match(historySource, /'object\.set_water_wave_profile_sharpness': 'Adjust Water Profile Sharpness'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_current'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_choppiness'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_length'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_profile_sharpness'/);
  assert.match(mainSource, /#water-wave-choppiness'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#water-wave-length'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#water-wave-profile-sharpness'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#water-current-direction'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#water-current-strength'\)\.addEventListener\('change'/);
  assert.match(indexSource, /id="water-wave-choppiness"[^>]+min="0"[^>]+max="2"/);
  assert.match(indexSource, /Wave Choppiness/);
  assert.match(indexSource, /id="water-current-direction"[^>]+min="0"[^>]+max="360"/);
  assert.match(indexSource, /id="water-current-strength"[^>]+min="0"[^>]+max="2"/);
  assert.match(sceneSource, /waterCurrentDirection:/);
  assert.match(sceneSource, /waterCurrentStrength:/);
  assert.match(sceneSource, /waterWaveChoppiness:/);
  assert.match(sceneSource, /waterWaveLength:/);
  assert.match(sceneSource, /waterWaveProfileSharpness:/);
  assert.match(sceneSource, /bl3ndWaterWaveLength/);
  assert.match(sceneSource, /bl3ndWaterWaveProfileSharpness/);
  assert.match(sceneSource, /bl3ndWaterWaveChoppiness/);
  assert.match(sceneSource, /waterWaveChoppiness:/);
  assert.match(sceneSource, /waterWaveLength:/);
  assert.match(sceneSource, /bl3ndWaterWaveLength/);
  assert.match(sceneSource, /waveChoppiness: item\.waterWaveChoppiness === undefined \? WATER_WAVE_CHOPPINESS_DEFAULT/);
  assert.match(viewportSource, /currentDirection: settings\.currentDirection/);
  assert.match(viewportSource, /settings\.waveChoppiness/);
  assert.match(viewportSource, /settings\.waveLength/);
  assert.match(viewportSource, /settings\.waveProfileSharpness/);
  assert.match(viewportSource, /currentStrength: settings\.currentStrength/);
  assert.match(indexSource, /APP_RELEASE = '0\.1\.279'/);
  assert.match(workerSource, /RELEASE_VERSION = new URL\(self\.location\.href\)\.searchParams\.get\('v'\) \|\| '0\.1\.279'/);
});

test('Wave Length is a bounded per-Water setting with exact 1x legacy parity', () => {
  const first = water(), second = water();
  assert.equal(WATER_WAVE_LENGTH_DEFAULT, 1);
  assert.equal(normalizeWaterWaveLength(NaN), 1);
  assert.equal(normalizeWaterWaveLength(-1), WATER_WAVE_LENGTH_MIN);
  assert.equal(normalizeWaterWaveLength(9), WATER_WAVE_LENGTH_MAX);
  assert.equal(normalizeWaterWaveLength(0.75), 0.75);
  assert.equal(readWaterAnimationSettings(first).waveLength, 1);
  const updated = setWaterAnimationSettings(first, { waveLength: 1.5 });
  assert.equal(updated.waveLength, 1.5);
  assert.equal(first.userData.bl3ndWaterWaveLength, 1.5);
  assert.equal(readWaterAnimationSettings(second).waveLength, 1, 'each Water keeps its own wavelength');
  assert.equal(setWaterAnimationSettings(first, { waveLength: 99 }).waveLength, 2);
  assert.equal(setWaterAnimationSettings(first, { waveLength: 0 }).waveLength, 0.5);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).waveLength, 1, 'legacy Water retains the existing pattern');

  const points = [];
  for (let y = -8; y <= 8; y += 1) for (let x = -8; x <= 8; x += 1) points.push([x, y]);
  const baseline = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1));
  const explicitDefault = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, WATER_WAVE_LENGTH_DEFAULT));
  const short = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 0.5));
  const long = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 2));
  assert.deepEqual(explicitDefault, baseline, '1x is byte-for-byte identical to the v0.1.230 wave profile');
  assert.notDeepEqual(short, baseline, 'short wavelength increases spatial frequency');
  assert.notDeepEqual(long, baseline, 'long wavelength broadens the wave spacing');
  assert.notDeepEqual(short, long, 'minimum and maximum wavelength profiles are distinct');
  assert.ok([...short, ...long].every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT), 'all wavelengths remain inside the displacement envelope');

  const foamBaseline = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1));
  const foamLong = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 2));
  assert.notDeepEqual(foamLong, foamBaseline, 'crest-foam breakup follows the changed wavelength');
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_length'/);
  assert.match(mainSource, /#water-wave-length'\)\.addEventListener\('change'/);
  assert.match(indexSource, /id="water-wave-length"[^>]+min="0\.5"[^>]+max="2"/);
  assert.match(indexSource, /Wave Length/);
  assert.match(indexSource, /id="water-wave-profile-sharpness"[^>]+min="0"[^>]+max="1"/);
  assert.match(indexSource, /Wave Profile Sharpness/);
  assert.match(sceneSource, /waterWaveLength:/);
  assert.match(sceneSource, /bl3ndWaterWaveLength/);
  assert.match(sceneSource, /waveLength: item\.waterWaveLength === undefined \? WATER_WAVE_LENGTH_DEFAULT/);
  assert.match(viewportSource, /settings\.waveLength/);
  assert.match(indexSource, /APP_RELEASE = '0\.1\.279'/);
  assert.match(workerSource, /RELEASE_VERSION = new URL\(self\.location\.href\)\.searchParams\.get\('v'\) \|\| '0\.1\.279'/);
});

test('Wave Profile Sharpness is a bounded per-Water shape control with exact zero-strength parity', () => {
  const first = water(), second = water();
  assert.equal(WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, 0);
  assert.equal(normalizeWaterWaveProfileSharpness(NaN), 0);
  assert.equal(normalizeWaterWaveProfileSharpness(-1), WATER_WAVE_PROFILE_SHARPNESS_MIN);
  assert.equal(normalizeWaterWaveProfileSharpness(3), WATER_WAVE_PROFILE_SHARPNESS_MAX);
  assert.equal(normalizeWaterWaveProfileSharpness(0.45), 0.45);
  assert.equal(readWaterAnimationSettings(first).waveProfileSharpness, 0);
  const changed = setWaterAnimationSettings(first, { waveProfileSharpness: 0.75 });
  assert.equal(changed.waveProfileSharpness, 0.75);
  assert.equal(first.userData.bl3ndWaterWaveProfileSharpness, 0.75);
  assert.equal(readWaterAnimationSettings(second).waveProfileSharpness, 0, 'each Water retains its own profile shape');
  assert.equal(setWaterAnimationSettings(first, { waveProfileSharpness: 9 }).waveProfileSharpness, 1);
  assert.equal(setWaterAnimationSettings(first, { waveProfileSharpness: -1 }).waveProfileSharpness, 0);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).waveProfileSharpness, 0, 'legacy Water preserves the prior wave profile');

  const points = [];
  for (let y = -8; y <= 8; y += 1) for (let x = -8; x <= 8; x += 1) points.push([x, y]);
  const baseline = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1));
  const explicitDefault = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1, 0));
  const shaped = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1, 1));
  assert.deepEqual(explicitDefault, baseline, '0% is byte-for-byte identical to the v0.1.231 wave profile');
  assert.notDeepEqual(shaped, baseline, 'higher profile sharpness changes crest/trough shape without changing spatial frequency');
  assert.ok(shaped.every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT), 'profile shaping preserves the full height envelope');

  const foamBaseline = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1));
  const foamShaped = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.23, 1, 35, 0.8, 0.9, 1, 1));
  assert.notDeepEqual(foamShaped, foamBaseline, 'crest foam sampling follows the shaped wave peaks');
  assert.match(sceneSource, /waterWaveProfileSharpness:/);
  assert.match(sceneSource, /waveProfileSharpness: item\.waterWaveProfileSharpness === undefined \? WATER_WAVE_PROFILE_SHARPNESS_DEFAULT/);
  assert.match(sceneSource, /bl3ndWaterWaveProfileSharpness/);
  assert.match(viewportSource, /settings\.waveProfileSharpness/);
});

test('Water crest foam restores original material vertex-color flags on reset', async () => {
  const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
  assert.match(viewportSource, /waterAnimationOriginalVertexColors = new WeakMap\(\)/);
  assert.match(viewportSource, /originalVertexColors\.set\(material, material\.vertexColors === true\)/);
  assert.match(viewportSource, /material\.vertexColors = enabled/);
  assert.match(viewportSource, /this\.waterAnimationOriginalVertexColors\.delete\(geometry\)/);
  assert.match(viewportSource, /restoreWaterSurfaceBaseColors\(colors, baselineColors\)/);
});



test('Wave Direction rotates the local wave field independently from Current Direction', () => {
  const first = water(), second = water();
  assert.equal(WATER_WAVE_DIRECTION_DEFAULT, 0);
  assert.equal(normalizeWaterWaveDirection(NaN), 0);
  assert.equal(normalizeWaterWaveDirection(-90), 0);
  assert.equal(normalizeWaterWaveDirection(450), 360);
  assert.equal(normalizeWaterWaveDirection(135), 135);
  assert.equal(readWaterAnimationSettings(first).waveDirection, 0, 'legacy Water keeps its original pattern orientation');
  const updated = setWaterAnimationSettings(first, { waveDirection: 90 });
  assert.equal(updated.waveDirection, 90);
  assert.equal(first.userData.bl3ndWaterWaveDirection, 90);
  assert.equal(readWaterAnimationSettings(second).waveDirection, 0, 'Wave Direction is independent per Water object');
  assert.equal(setWaterAnimationSettings(first, { waveDirection: 999 }).waveDirection, 360);

  const points = [];
  for (let y = -8; y <= 8; y += 1) for (let x = -8; x <= 8; x += 1) points.push([x + 0.17, y - 0.23]);
  const at = (x, y, direction, currentDirection = 17) => evaluateAnimatedWaterWaveHeight(
    x, y, 20, 1.37, 0.85, currentDirection, 0, 0, 1.2, 0.35, direction
  );
  const baseline = points.map(([x, y]) => at(x, y, 0));
  const rotated = points.map(([x, y]) => at(x, y, 90));
  const rotatedCoordinates = points.map(([x, y]) => at(y, -x, 0));
  const wrapped = points.map(([x, y]) => at(x, y, 360));
  assert.ok(rotated.every((value, index) => Math.abs(value - rotatedCoordinates[index]) < 1e-12), '90° rotates the complete layered profile around Water-local Z');
  assert.deepEqual(wrapped, baseline, '360° is exactly equivalent to the default 0° orientation');
  assert.notDeepEqual(rotated, baseline, 'rotating the wave axis visibly changes the sampled field');
  assert.ok([...baseline, ...rotated].every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT));

  const foam = (x, y, direction) => evaluateAnimatedWaterFoam(x, y, 20, 1.37, 0.85, 17, 0, 0, 1.2, 0.35, direction);
  const rotatedFoam = points.map(([x, y]) => foam(x, y, 90));
  const rotatedFoamCoordinates = points.map(([x, y]) => foam(y, -x, 0));
  assert.ok(rotatedFoam.every((value, index) => Math.abs(value - rotatedFoamCoordinates[index]) < 1e-12), 'crest-foam breakup rotates with its wave profile');

  const otherCurrent = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 0.85, 271, 0, 0, 1.2, 0.35, 90));
  assert.deepEqual(otherCurrent, rotated, 'with zero current strength, changing Current Direction does not rotate the wave field');
  const currentAdvected = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.37, 0.85, 90, 0.8, 0, 1.2, 0.35, 90));
  assert.notDeepEqual(currentAdvected, rotated, 'Current Direction remains an independent advection control');

  assert.match(sceneSource, /waterWaveDirection:/);
  assert.match(sceneSource, /waveDirection: item\.waterWaveDirection === undefined \? WATER_WAVE_DIRECTION_DEFAULT/);
  assert.match(sceneSource, /bl3ndWaterWaveDirection/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_direction'/);
  assert.match(mainSource, /#water-wave-direction'\)\.addEventListener\('change'/);
  assert.match(historySource, /'object\.set_water_wave_direction': 'Adjust Water Wave Direction'/);
  assert.match(viewportSource, /settings\.waveDirection/);
  assert.match(indexSource, /id="water-wave-direction"[^>]+min="0"[^>]+max="360"/);
  assert.match(indexSource, /Wave Direction/);
  assert.match(indexSource, /id="water-wave-amplitude"[^>]+min="0"[^>]+max="2"/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_amplitude'/);
  assert.match(mainSource, /#water-wave-amplitude'\)\.addEventListener\('change'/);
  assert.match(historySource, /'object\.set_water_wave_amplitude': 'Adjust Water Wave Amplitude'/);
  assert.match(sceneSource, /waterWaveAmplitude:/);
  assert.match(sceneSource, /waveAmplitude: item\.waterWaveAmplitude === undefined \? WATER_WAVE_AMPLITUDE_DEFAULT/);
  assert.match(viewportSource, /settings\.waveAmplitude/);
  assert.match(indexSource, /APP_RELEASE = '0\.1\.279'/);
  assert.match(workerSource, /RELEASE_VERSION = new URL\(self\.location\.href\)\.searchParams\.get\('v'\) \|\| '0\.1\.279'/);
});


test('Wave Amplitude scales the animated height and crest foam within the unchanged envelope', () => {
  const first = water(), second = water();
  assert.equal(WATER_WAVE_AMPLITUDE_DEFAULT, 1);
  assert.equal(normalizeWaterWaveAmplitude(NaN), 1);
  assert.equal(normalizeWaterWaveAmplitude(-1), WATER_WAVE_AMPLITUDE_MIN);
  assert.equal(normalizeWaterWaveAmplitude(9), WATER_WAVE_AMPLITUDE_MAX);
  assert.equal(normalizeWaterWaveAmplitude(0.65), 0.65);
  assert.equal(readWaterAnimationSettings(first).waveAmplitude, 1, 'new and legacy Water retain the previous wave height');
  const changed = setWaterAnimationSettings(first, { waveAmplitude: 1.5 });
  assert.equal(changed.waveAmplitude, 1.5);
  assert.equal(first.userData.bl3ndWaterWaveAmplitude, 1.5);
  assert.equal(readWaterAnimationSettings(second).waveAmplitude, 1, 'each Water keeps its own amplitude');
  assert.equal(setWaterAnimationSettings(first, { waveAmplitude: 99 }).waveAmplitude, 2);
  assert.equal(setWaterAnimationSettings(first, { waveAmplitude: -2 }).waveAmplitude, 0);
  assert.equal(readWaterAnimationSettings(water({ base: 8 })).waveAmplitude, 1, 'legacy Water defaults to exact prior behavior');

  const points = [];
  for (let y = -8; y <= 8; y += 1) for (let x = -8; x <= 8; x += 1) points.push([x + 0.19, y - 0.11]);
  const sample = (x, y, amplitude) => evaluateAnimatedWaterWaveHeight(
    x, y, 20, 1.41, 0.9, 23, 0.65, 0.7, 1.1, 0.25, 35, amplitude
  );
  const baseline = points.map(([x, y]) => sample(x, y, 1));
  const explicitDefault = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(
    x, y, 20, 1.41, 0.9, 23, 0.65, 0.7, 1.1, 0.25, 35
  ));
  const flat = points.map(([x, y]) => sample(x, y, 0));
  const amplified = points.map(([x, y]) => sample(x, y, 2));
  assert.deepEqual(explicitDefault, baseline, '1× reproduces the v0.1.233 profile exactly');
  assert.ok(flat.every(value => value === 0), '0× removes animated displacement without changing spatial phase');
  assert.notDeepEqual(amplified, baseline, '2× increases the overall wave height');
  assert.ok([...baseline, ...flat, ...amplified].every(value => value >= -WATER_WAVE_HEIGHT_LIMIT && value <= WATER_WAVE_HEIGHT_LIMIT), 'all amplitude values remain inside the fixed height envelope');

  const foamBaseline = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.41, 0.9, 23, 0.65, 0.7, 1.1, 0.25, 35, 1));
  const foamFlat = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.41, 0.9, 23, 0.65, 0.7, 1.1, 0.25, 35, 0));
  assert.ok(foamFlat.every(value => value === 0), 'crest foam follows the flattened animated profile');
  assert.notDeepEqual(foamBaseline, foamFlat, 'crest foam remains tied to the amplitude-scaled crests');

  const positions = new Float32Array(points.slice(0, 3).flatMap(([x, y]) => [x, y, 0.04]));
  const zeroResult = applyAnimatedWaterWaveDisplacement(positions, 20, 1.41, 0.9, 23, 0.65, 0.7, 1.1, 0.25, 35, 0);
  assert.equal(zeroResult.minimumDisplacement, 0);
  assert.equal(zeroResult.maximumDisplacement, 0);
  assert.ok(positions.every((value, index) => index % 3 !== 2 || value === 0), 'render Z becomes flat at zero amplitude');

  assert.match(sceneSource, /waterWaveAmplitude:/);
  assert.match(sceneSource, /bl3ndWaterWaveAmplitude/);
  assert.match(sceneSource, /waveAmplitude: item\.waterWaveAmplitude === undefined \? WATER_WAVE_AMPLITUDE_DEFAULT/);
  assert.match(viewportSource, /settings\.waveAmplitude/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_amplitude'/);
  assert.match(historySource, /'object\.set_water_wave_amplitude': 'Adjust Water Wave Amplitude'/);
  assert.match(indexSource, /id="water-wave-amplitude"[^>]+min="0"[^>]+max="2"/);
});

test('Water wave turbulence is bounded, defaults to exact prior-profile parity, and creates deterministic irregularity', () => {
  assert.equal(WATER_WAVE_TURBULENCE_DEFAULT, 0);
  assert.equal(WATER_WAVE_TURBULENCE_MIN, 0);
  assert.equal(WATER_WAVE_TURBULENCE_MAX, 1);
  assert.equal(normalizeWaterWaveTurbulence(NaN), 0);
  assert.equal(normalizeWaterWaveTurbulence(Infinity), 0);
  assert.equal(normalizeWaterWaveTurbulence(-1), 0);
  assert.equal(normalizeWaterWaveTurbulence(4), 1);
  assert.equal(normalizeWaterWaveTurbulence(0.35), 0.35);

  const points = [];
  for (let row = 0; row <= 16; row++) {
    for (let column = 0; column <= 16; column++) {
      points.push([(column / 16 - 0.5) * 20, (row / 16 - 0.5) * 20]);
    }
  }
  const baseline = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1));
  const explicitZero = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 0));
  const turbulent = points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 1));
  assert.deepEqual(explicitZero, baseline, '0% must preserve the previous wave profile exactly');
  assert.ok(turbulent.some((value, index) => Math.abs(value - baseline[index]) > 0.0002), 'non-zero turbulence must irregularly warp the base swell profile');
  assert.deepEqual(turbulent, points.map(([x, y]) => evaluateAnimatedWaterWaveHeight(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 1)), 'the domain warp remains deterministic');
  assert.ok(turbulent.every(value => Number.isFinite(value) && Math.abs(value) <= WATER_WAVE_HEIGHT_LIMIT), 'turbulence stays inside the fixed displacement envelope');

  const foamBaseline = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1));
  const foamZero = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 0));
  const foamTurbulent = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 1));
  assert.deepEqual(foamZero, foamBaseline, 'zero turbulence preserves the previous crest foam exactly');
  assert.ok(foamTurbulent.some((value, index) => Math.abs(value - foamBaseline[index]) > 0.005), 'crest foam breakup follows the warped wave field');

  const positions = new Float32Array(points.slice(0, 24).flatMap(([x, y]) => [x, y, 0.04]));
  const result = applyAnimatedWaterWaveDisplacement(positions, 20, 1.73, 0.8, 37, 0.45, 0.85, 1.2, 0.2, 73, 1, 1);
  assert.ok(result.minimumDisplacement >= -WATER_WAVE_HEIGHT_LIMIT);
  assert.ok(result.maximumDisplacement <= WATER_WAVE_HEIGHT_LIMIT);
  assert.ok(positions.every((value, index) => index % 3 !== 2 || Math.abs(value) <= WATER_WAVE_HEIGHT_LIMIT));
});

test('Water wave turbulence is per-object, preserves partial updates, and persists through scene copy/restore', () => {
  const first = water();
  const second = water();
  assert.equal(readWaterAnimationSettings(first).waveTurbulence, WATER_WAVE_TURBULENCE_DEFAULT);
  const updated = setWaterAnimationSettings(first, { waveTurbulence: 0.65 });
  assert.equal(updated.waveTurbulence, 0.65);
  assert.equal(readWaterAnimationSettings(second).waveTurbulence, WATER_WAVE_TURBULENCE_DEFAULT);
  assert.equal(setWaterAnimationSettings(first, { waveLength: 1.5 }).waveTurbulence, 0.65, 'unrelated partial settings must not reset turbulence');
  assert.equal(setWaterAnimationSettings({ userData: { bl3ndEnvironmentType: 'ground' } }, { waveTurbulence: 1 }), false);

  assert.match(sceneSource, /waterWaveTurbulence:/);
  assert.match(sceneSource, /bl3ndWaterWaveTurbulence/);
  assert.match(sceneSource, /waveTurbulence: item\.waterWaveTurbulence === undefined \? WATER_WAVE_TURBULENCE_DEFAULT/);
  assert.match(viewportSource, /settings\.waveTurbulence/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_turbulence'/);
  assert.match(mainSource, /normalizeWaterWaveTurbulence/);
  assert.match(historySource, /'object\.set_water_wave_turbulence': 'Adjust Water Wave Turbulence'/);
  assert.match(indexSource, /id="water-wave-turbulence"[^>]+min="0"[^>]+max="1"/);
});


test('Water wave phase offset is bounded, wraps at 360°, and shifts animation without changing the clock rate', () => {
  assert.equal(WATER_WAVE_PHASE_OFFSET_DEFAULT, 0);
  assert.equal(WATER_WAVE_PHASE_OFFSET_MIN, 0);
  assert.equal(WATER_WAVE_PHASE_OFFSET_MAX, 360);
  assert.equal(normalizeWaterWavePhaseOffset(NaN), 0);
  assert.equal(normalizeWaterWavePhaseOffset(Infinity), 0);
  assert.equal(normalizeWaterWavePhaseOffset(-90), 0);
  assert.equal(normalizeWaterWavePhaseOffset(420), 360);
  assert.equal(normalizeWaterWavePhaseOffset(135), 135);

  const points = [];
  for (let row = 0; row <= 12; row++) {
    for (let column = 0; column <= 12; column++) {
      points.push([(column / 12 - 0.5) * 20 + 0.13, (row / 12 - 0.5) * 20 - 0.17]);
    }
  }
  const evaluate = (x, y, time, offset) => evaluateAnimatedWaterWaveHeight(
    x, y, 20, time, 0.85, 42, 0.6, 0.7, 1.2, 0.3, 77, 1.1, 0.45, offset
  );
  const baseline = points.map(([x, y]) => evaluate(x, y, 1.25, 0));
  const explicitZero = points.map(([x, y]) => evaluate(x, y, 1.25, 360));
  const phaseShifted = points.map(([x, y]) => evaluate(x, y, 1.25, 90));
  assert.deepEqual(explicitZero, baseline, '360° must wrap to the exact 0° wave profile');
  assert.ok(phaseShifted.some((value, index) => Math.abs(value - baseline[index]) > 0.0001), 'non-zero phase offset changes the initial wave phase');
  assert.ok(phaseShifted.every(value => Number.isFinite(value) && Math.abs(value) <= WATER_WAVE_HEIGHT_LIMIT), 'phase offset retains the existing height envelope');
  assert.deepEqual(phaseShifted, points.map(([x, y]) => evaluate(x, y, 1.25, 90)), 'phase sampling remains deterministic');
  const later = points.map(([x, y]) => evaluate(x, y, 1.95, 90));
  assert.notDeepEqual(later, phaseShifted, 'elapsed animation time continues to advance independently of the fixed phase offset');

  const foamBase = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.25, 0.85, 42, 0.6, 0.7, 1.2, 0.3, 77, 1.1, 0.45, 0));
  const foamShifted = points.map(([x, y]) => evaluateAnimatedWaterFoam(x, y, 20, 1.25, 0.85, 42, 0.6, 0.7, 1.2, 0.3, 77, 1.1, 0.45, 90));
  assert.ok(foamShifted.some((value, index) => Math.abs(value - foamBase[index]) > 0.005), 'crest foam follows the shifted wave phase');

  const positionsZero = new Float32Array(points.slice(0, 30).flatMap(([x, y]) => [x, y, 0.04]));
  const positionsWrapped = positionsZero.slice();
  applyAnimatedWaterWaveDisplacement(positionsZero, 20, 1.25, 0.85, 42, 0.6, 0.7, 1.2, 0.3, 77, 1.1, 0.45, 0);
  applyAnimatedWaterWaveDisplacement(positionsWrapped, 20, 1.25, 0.85, 42, 0.6, 0.7, 1.2, 0.3, 77, 1.1, 0.45, 360);
  assert.deepEqual(positionsWrapped, positionsZero, '360° batch displacement matches 0° exactly');
  assert.ok(positionsZero.every((value, index) => index % 3 !== 2 || Math.abs(value) <= WATER_WAVE_HEIGHT_LIMIT));
});

test('Water wave phase offset is per-object, saved, duplicated and exposed through Scene controls', () => {
  const first = water();
  const second = water();
  assert.equal(readWaterAnimationSettings(first).wavePhaseOffset, WATER_WAVE_PHASE_OFFSET_DEFAULT, 'new and legacy Water default to the prior phase');
  assert.equal(setWaterAnimationSettings(first, { wavePhaseOffset: 135 }).wavePhaseOffset, 135);
  assert.equal(first.userData.bl3ndWaterWavePhaseOffset, 135);
  assert.equal(readWaterAnimationSettings(second).wavePhaseOffset, 0, 'phase offsets are per Water object');
  assert.equal(setWaterAnimationSettings(first, { waveTurbulence: 0.4 }).wavePhaseOffset, 135, 'partial settings preserve the phase offset');
  assert.equal(setWaterAnimationSettings(first, { wavePhaseOffset: 999 }).wavePhaseOffset, 360);
  assert.equal(setWaterAnimationSettings({ userData: { bl3ndEnvironmentType: 'ground' } }, { wavePhaseOffset: 90 }), false);

  assert.match(sceneSource, /waterWavePhaseOffset:/);
  assert.match(sceneSource, /bl3ndWaterWavePhaseOffset/);
  assert.match(sceneSource, /wavePhaseOffset: item\.waterWavePhaseOffset === undefined \? WATER_WAVE_PHASE_OFFSET_DEFAULT/);
  assert.match(viewportSource, /settings\.wavePhaseOffset/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_wave_phase_offset'/);
  assert.match(mainSource, /normalizeWaterWavePhaseOffset/);
  assert.match(historySource, /'object\.set_water_wave_phase_offset': 'Adjust Water Wave Phase Offset'/);
  assert.match(indexSource, /id="water-wave-phase-offset"[^>]+min="0"[^>]+max="360"/);
});
