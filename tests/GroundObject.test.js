import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { WATER_CONTACT_OFFSET, WATER_WAVE_CENTER_OFFSET, WATER_WAVE_HEIGHT_LIMIT } from '../src/core/WaterObject.js';
import {
  GROUND_DEFAULT_SIZE, GROUND_MIN_SIZE, GROUND_MAX_SIZE, GROUND_CONTACT_OFFSET,
  GROUND_TERRAIN_HEIGHT_LIMIT, GROUND_TERRAIN_CENTER_OFFSET, GROUND_TERRAIN_PROFILE, GROUND_TERRAIN_SHAPES,
  GROUND_TERRAIN_HEIGHT_MIN, GROUND_TERRAIN_HEIGHT_MAX, normalizeGroundTerrainShape, normalizeGroundTerrainHeight,
  normalizeGroundTerrainSettings, getGroundTerrainDefaults, evaluateGroundTerrainRelief, applyGroundTerrainRelief,
  GROUND_REPOSITIONABLE_ENVIRONMENT_TYPES, isGroundRepositionableObject, buildGroundRepositionPlan,
  GROUND_SURFACE_PRESETS, GROUND_SURFACE_LAYER_PROFILES, GROUND_SURFACE_LAYER_CONTROL_DEFAULTS,
  normalizeGroundSurfaceLayerProfile, normalizeGroundSurfaceLayerStrength, normalizeGroundSurfaceLayerControls,
  normalizeGroundSurfaceLayerSettings, buildGroundSurfaceLayerColors, normalizeGroundSize, normalizeGroundSurfacePreset, inferGroundSurfacePreset, getGroundSurfacePreset,
  getGroundPlacement, getGroundSurfaceSegments, evaluateGroundTerrainHeight, applyGroundTerrainDisplacement,
  isGroundObject, readGroundSize, resizeGroundObject, sampleGroundSurfaceAt
} from '../src/core/GroundObject.js';

const sceneSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const indexSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

function ground({ x = 1, y = 1, z = 1, base = GROUND_DEFAULT_SIZE } = {}) {
  return {
    scale: { x, y, z },
    userData: { bl3ndEnvironmentType: 'ground', bl3ndGroundBaseSize: base },
    updateMatrixWorld(value) { this.updated = value; }
  };
}




test('Ground terrain layer profiles normalize safely and keep strength inside the supported range', () => {
  assert.deepEqual(Object.keys(GROUND_SURFACE_LAYER_PROFILES), ['off', 'natural', 'alpine', 'arid', 'rocky']);
  for (const profile of ['off', 'natural', 'alpine', 'arid', 'rocky']) {
    assert.equal(normalizeGroundSurfaceLayerProfile(profile.toUpperCase()), profile);
  }
  assert.equal(normalizeGroundSurfaceLayerProfile('unknown'), 'off');
  assert.equal(normalizeGroundSurfaceLayerProfile('unknown', 'rocky'), 'rocky');
  assert.equal(normalizeGroundSurfaceLayerStrength(-3), 0);
  assert.equal(normalizeGroundSurfaceLayerStrength(8), 1.5);
  assert.equal(normalizeGroundSurfaceLayerStrength(0.876), 0.88);
  assert.equal(normalizeGroundSurfaceLayerStrength('invalid'), 1);
  assert.deepEqual(normalizeGroundSurfaceLayerSettings('Alpine', 0.5), { profile: 'alpine', strength: 0.5 });
});

test('Ground layer controls normalize safely and preserve the v0.1.215 default appearance', () => {
  assert.deepEqual(GROUND_SURFACE_LAYER_CONTROL_DEFAULTS, {
    rockExposure: 0.5, snowLine: 0.795, transitionSoftness: 1, detailScale: 1
  });
  assert.deepEqual(normalizeGroundSurfaceLayerControls(), GROUND_SURFACE_LAYER_CONTROL_DEFAULTS);
  assert.deepEqual(normalizeGroundSurfaceLayerControls({
    rockExposure: 2, snowLine: 0.1, transitionSoftness: 5, detailScale: 0.1
  }), { rockExposure: 1, snowLine: 0.55, transitionSoftness: 2, detailScale: 0.5 });
  assert.deepEqual(normalizeGroundSurfaceLayerControls({
    rockExposure: null, snowLine: '', transitionSoftness: undefined, detailScale: 'invalid'
  }), GROUND_SURFACE_LAYER_CONTROL_DEFAULTS);
  const positions = new Float32Array([
    -5, -5, 0, 0, -5, 0, 5, -5, 0,
    -5, 5, 5, 0, 5, 5, 5, 5, 5
  ]);
  const normals = new Float32Array([
    0.65, 0, 0.76, 0.65, 0, 0.76, 0.65, 0, 0.76,
    0.65, 0, 0.76, 0.65, 0, 0.76, 0.65, 0, 0.76
  ]);
  const implicit = buildGroundSurfaceLayerColors(positions, normals, { profile: 'alpine', strength: 1 });
  const explicit = buildGroundSurfaceLayerColors(positions, normals, {
    profile: 'alpine', strength: 1, ...GROUND_SURFACE_LAYER_CONTROL_DEFAULTS
  });
  assert.deepEqual([...implicit], [...explicit], 'default controls must not alter the deployed v0.1.215 layer field');
});

test('Ground layer controls independently adjust rock exposure, alpine snow elevation, transition width and detail scale', () => {
  const positions = new Float32Array([
    -8, -8, 0, 0, -8, 1, 8, -8, 2,
    -8, 0, 2.5, 0, 0, 4, 8, 0, 5,
    -8, 8, 6, 0, 8, 7, 8, 8, 8
  ]);
  const slopedNormals = new Float32Array(positions.length);
  for (let index = 0; index < slopedNormals.length; index += 3) {
    slopedNormals[index] = 0.65;
    slopedNormals[index + 1] = 0.04;
    slopedNormals[index + 2] = 0.76;
  }
  const colors = (profile, controls) => buildGroundSurfaceLayerColors(positions, slopedNormals, {
    profile, strength: 1, size: 20, ...controls
  });
  assert.notDeepEqual([...colors('natural', { rockExposure: 0 })], [...colors('natural', { rockExposure: 1 })]);
  assert.notDeepEqual([...colors('alpine', { snowLine: 0.55 })], [...colors('alpine', { snowLine: 0.95 })]);
  assert.notDeepEqual([...colors('natural', { transitionSoftness: 0.5 })], [...colors('natural', { transitionSoftness: 2 })]);
  assert.notDeepEqual([...colors('rocky', { detailScale: 0.5 })], [...colors('rocky', { detailScale: 2.5 })]);
  assert.ok([...colors('alpine', { snowLine: 0.55, rockExposure: 1, transitionSoftness: 2, detailScale: 2.5 })]
    .every(value => Number.isFinite(value) && value >= 0.35 && value <= 1.6));
});

test('Ground terrain layer colors are deterministic, bounded multipliers and never mutate editable positions or normals', () => {
  const positions = new Float32Array([
    -8, -8, 0, 0, -8, 0.5, 8, -8, 1.5,
    -8, 0, 0.1, 0, 0, 1.1, 8, 0, 2.2,
    -8, 8, 0.2, 0, 8, 1.4, 8, 8, 3.2
  ]);
  const normals = new Float32Array(positions.length);
  for (let index = 0; index < normals.length; index += 3) {
    normals[index] = (index % 2 ? 0.15 : 0.05);
    normals[index + 1] = 0.08;
    normals[index + 2] = 0.99;
  }
  const sourcePositions = [...positions], sourceNormals = [...normals];
  for (const profile of ['natural', 'alpine', 'arid', 'rocky']) {
    const colors = buildGroundSurfaceLayerColors(positions, normals, { profile, strength: 1, size: 20 });
    const repeated = buildGroundSurfaceLayerColors(positions, normals, { profile, strength: 1, size: 20 });
    assert.ok(colors instanceof Float32Array);
    assert.equal(colors.length, positions.length);
    assert.deepEqual([...colors], [...repeated]);
    assert.ok([...colors].every(value => Number.isFinite(value) && value >= 0.35 && value <= 1.6));
  }
  assert.deepEqual([...positions], sourcePositions);
  assert.deepEqual([...normals], sourceNormals);
});

test('Ground terrain layers use elevation and slope and restore the unlayered path when disabled', () => {
  const positions = new Float32Array([
    -5, -5, 0, 0, -5, 0, 5, -5, 0,
    -5, 5, 5, 0, 5, 5, 5, 5, 5
  ]);
  const flatNormals = new Float32Array([
    0, 0, 1, 0, 0, 1, 0, 0, 1,
    0, 0, 1, 0, 0, 1, 0, 0, 1
  ]);
  const slopeNormals = new Float32Array([
    0.65, 0, 0.76, 0.65, 0, 0.76, 0.65, 0, 0.76,
    0.65, 0, 0.76, 0.65, 0, 0.76, 0.65, 0, 0.76
  ]);
  const naturalFlat = buildGroundSurfaceLayerColors(positions, flatNormals, { profile: 'natural', strength: 1 });
  const naturalSlope = buildGroundSurfaceLayerColors(positions, slopeNormals, { profile: 'natural', strength: 1 });
  const alpineFlat = buildGroundSurfaceLayerColors(positions, flatNormals, { profile: 'alpine', strength: 1 });
  assert.notDeepEqual([...naturalFlat], [...naturalSlope], 'surface inclination should change the blend');
  assert.notDeepEqual([...naturalFlat], [...alpineFlat], 'each profile should have its own palette');
  assert.equal(buildGroundSurfaceLayerColors(positions, flatNormals, { profile: 'off', strength: 1 }), null);
  assert.equal(buildGroundSurfaceLayerColors(positions, flatNormals, { profile: 'natural', strength: 0 }), null);
});

test('Ground terrain layer generation rejects malformed geometry and malformed normals without partial output', () => {
  assert.equal(buildGroundSurfaceLayerColors([0, 0], [0, 0], { profile: 'natural' }), null);
  assert.equal(buildGroundSurfaceLayerColors([0, 0, NaN], [0, 0, 1], { profile: 'natural' }), null);
  assert.equal(buildGroundSurfaceLayerColors([0, 0, 0], [0, 0], { profile: 'natural' }), null);
  assert.equal(buildGroundSurfaceLayerColors([0, 0, 0], [0, 0, Infinity], { profile: 'natural' }), null);
});

test('Ground terrain layer controls and snapshot restoration are directly wired to the Ground panel', () => {
  for (const id of [
    'ground-surface-layer-profile', 'ground-surface-layer-strength', 'ground-surface-layer-strength-value',
    'ground-rock-exposure', 'ground-snow-line', 'ground-layer-softness', 'ground-layer-detail-scale'
  ]) {
    assert.match(indexSource, new RegExp(`id=["']${id}["']`));
  }
  assert.match(mainSource, /object\.set_ground_surface_layers/);
  assert.match(sceneSource, /setGroundSurfaceLayers\(profile, strength/);
  assert.match(sceneSource, /groundSurfaceLayerProfile:/);
  assert.match(sceneSource, /groundSurfaceLayerStrength:/);
  assert.match(sceneSource, /groundSurfaceLayerControls:/);
  assert.match(sceneSource, /bl3ndGroundSurfaceLayerControls = normalizeGroundSurfaceLayerControls/);
  assert.match(sceneSource, /bl3ndGroundSurfaceLayerProfile = groundSurfaceLayers\.profile/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndGroundSurfaceLayerControls/);
  assert.match(sceneSource, /normalizeGroundSurfaceLayerControls\(\{ \.\.\.currentControls, \.\.\.controls \}\)/);
  assert.match(mainSource, /ground-snow-line/);
  assert.match(mainSource, /transitionSoftness/);
  assert.match(sceneSource, /buildGroundSurfaceLayerColors\(/);
  assert.match(sceneSource, /vertexColors: groundSurfaceLayers\.profile !== 'off'/);
});

test('Ground surface sampling keeps the cursor fallback when no Ground exists', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    applyNormalMatrix() { return this; }
    normalize() { return this; }
    negate() { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
  }
  class Box3 { setFromObject() { this.min = { z: -4 }; this.max = { z: 4 }; return this; } }
  class Raycaster {
    set(origin, direction) { this.origin = origin; this.direction = direction; }
    intersectObjects() { return []; }
  }
  const THREE = { Vector3, Box3, Raycaster };
  const fallback = sampleGroundSurfaceAt(THREE, [], 2, 3, { fallbackZ: -7 });
  assert.deepEqual({ foundGround: fallback.foundGround, hit: fallback.hit, height: fallback.height }, {
    foundGround: false, hit: false, height: -7
  });
});

test('Ground sampling raycasts only visible Ground meshes and returns their world hit elevation', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    applyNormalMatrix() { return this; }
    normalize() { return this; }
    negate() { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
  }
  class Box3 { setFromObject() { this.min = { z: -2 }; this.max = { z: 8 }; return this; } }
  class Matrix3 { getNormalMatrix() { return this; } }
  class Raycaster {
    set(origin, direction) { this.origin = origin; this.direction = direction; }
    intersectObjects(objects) {
      this.candidates = objects;
      return objects.filter(object => object.testHit).map(object => ({
        object, point: new Vector3(0, 0, object.testHit.height), face: { normal: new Vector3(0, 0, 1) }
      })).sort((a, b) => b.point.z - a.point.z);
    }
  }
  const THREE = { Vector3, Box3, Matrix3, Raycaster };
  const visibleGround = ground();
  visibleGround.geometry = {};
  visibleGround.testHit = { height: 2.125 };
  const hiddenGround = ground();
  hiddenGround.geometry = {};
  hiddenGround.visible = false;
  hiddenGround.testHit = { height: 9 };
  const notGround = { visible: true, geometry: {}, testHit: { height: 20 }, userData: {} };
  const sampled = sampleGroundSurfaceAt(THREE, [visibleGround, hiddenGround, notGround], 1.5, -2.5, { fallbackZ: -1 });
  assert.equal(sampled.foundGround, true);
  assert.equal(sampled.hit, true);
  assert.equal(sampled.height, 2.125);
  assert.equal(sampled.ground, visibleGround);
  assert.equal(sampled.normal.z, 1);
  assert.equal(visibleGround.updated, true);
});

test('Ground sampling distinguishes points outside all visible Ground footprints', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    applyNormalMatrix() { return this; }
    normalize() { return this; }
    negate() { return this; }
  }
  class Box3 { setFromObject() { this.min = { z: -2 }; this.max = { z: 2 }; return this; } }
  class Raycaster { set() {} intersectObjects() { return []; } }
  const THREE = { Vector3, Box3, Raycaster };
  const visibleGround = ground();
  visibleGround.geometry = {};
  const sampled = sampleGroundSurfaceAt(THREE, [visibleGround], 100, 100, { fallbackZ: -1 });
  assert.deepEqual({ foundGround: sampled.foundGround, hit: sampled.hit, height: sampled.height }, {
    foundGround: true, hit: false, height: null
  });
});

test('Ground footprint is finite and clamped to the supported 4–200 unit range', () => {
  assert.equal(normalizeGroundSize(NaN), GROUND_DEFAULT_SIZE);
  assert.equal(normalizeGroundSize(Infinity), GROUND_DEFAULT_SIZE);
  assert.equal(normalizeGroundSize(-500), GROUND_MIN_SIZE);
  assert.equal(normalizeGroundSize(0), GROUND_MIN_SIZE);
  assert.equal(normalizeGroundSize(9999), GROUND_MAX_SIZE);
  assert.equal(normalizeGroundSize(37.5), 37.5);
});

test('Ground terrain placement keeps its highest point at the original contact plane and Water clearance intact', () => {
  assert.deepEqual(getGroundPlacement([2, -3, 0]), [2, -3, -GROUND_CONTACT_OFFSET - GROUND_TERRAIN_CENTER_OFFSET]);
  assert.deepEqual(getGroundPlacement({ x: 4, y: 5, z: 8 }), [4, 5, 8 - GROUND_CONTACT_OFFSET - GROUND_TERRAIN_CENTER_OFFSET]);
  assert.deepEqual(getGroundPlacement([NaN, undefined, Infinity]), [0, 0, -GROUND_CONTACT_OFFSET - GROUND_TERRAIN_CENTER_OFFSET]);
  const groundHighest = -GROUND_CONTACT_OFFSET - GROUND_TERRAIN_CENTER_OFFSET + GROUND_TERRAIN_HEIGHT_LIMIT;
  const waterLowest = -WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET - WATER_WAVE_HEIGHT_LIMIT;
  assert.ok(Math.abs(groundHighest + GROUND_CONTACT_OFFSET) < 1e-9);
  assert.ok(waterLowest - groundHighest >= 0.0099, 'the lowest Water trough must remain clear of the highest Ground point');
});

test('Ground identification and displayed size use saved base size plus live XY scale', () => {
  const object = ground({ x: 2, y: 1 });
  assert.equal(isGroundObject(object), true);
  assert.equal(readGroundSize(object), 30);
  assert.equal(isGroundObject({ userData: {} }), false);
  assert.equal(readGroundSize({ userData: {} }), GROUND_DEFAULT_SIZE);
});

test('Ground size changes preserve XY aspect ratio and Z scale, then update world matrices', () => {
  const object = ground({ x: 2, y: -1, z: 3 });
  const initialRatio = Math.abs(object.scale.x / object.scale.y);
  const result = resizeGroundObject(object, 60);
  assert.deepEqual(result, { size: 60 });
  assert.equal(readGroundSize(object), 60);
  assert.equal(Math.abs(object.scale.x / object.scale.y), initialRatio);
  assert.equal(object.scale.z, 3);
  assert.equal(object.updated, true);
});

test('Ground resize enforces minimum/maximum and refuses regular meshes', () => {
  const object = ground();
  assert.deepEqual(resizeGroundObject(object, 0), { size: GROUND_MIN_SIZE });
  assert.equal(readGroundSize(object), GROUND_MIN_SIZE);
  assert.deepEqual(resizeGroundObject(object, 500), { size: GROUND_MAX_SIZE });
  assert.equal(readGroundSize(object), GROUND_MAX_SIZE);
  assert.equal(resizeGroundObject({ scale: { x: 1, y: 1 }, userData: {} }, 60), false);
});

test('Ground surface presets are bounded PBR values and unknown records remain backward-compatible', () => {
  assert.deepEqual(Object.keys(GROUND_SURFACE_PRESETS), ['neutral', 'grass', 'sand', 'concrete', 'asphalt', 'snow']);
  for (const [id, preset] of Object.entries(GROUND_SURFACE_PRESETS)) {
    assert.equal(normalizeGroundSurfacePreset(id), id);
    assert.equal(getGroundSurfacePreset(id).id, id);
    assert.ok(Number.isInteger(preset.color) && preset.color >= 0 && preset.color <= 0xffffff);
    assert.ok(preset.roughness >= 0 && preset.roughness <= 1);
    assert.ok(preset.metalness >= 0 && preset.metalness <= 1);
  }
  assert.equal(normalizeGroundSurfacePreset('custom'), 'custom');
  assert.equal(normalizeGroundSurfacePreset('unknown'), 'neutral');
  assert.equal(getGroundSurfacePreset('custom'), null);
  assert.equal(inferGroundSurfacePreset(undefined, GROUND_SURFACE_PRESETS.grass), 'grass');
  assert.equal(inferGroundSurfacePreset(undefined, { color: 0x123456, roughness: 0.5, metalness: 0.2 }), 'custom');
  assert.equal(inferGroundSurfacePreset('custom', GROUND_SURFACE_PRESETS.grass), 'custom');
});

test('Ground terrain density and deterministic height relief stay inside the Water-safe elevation envelope', () => {
  assert.equal(getGroundSurfaceSegments(4), 24);
  assert.equal(getGroundSurfaceSegments(20), 24);
  assert.equal(getGroundSurfaceSegments(200), 48);
  assert.ok(getGroundSurfaceSegments(9999) <= 48);
  const heights = [];
  for (let row = 0; row <= 30; row++) {
    for (let column = 0; column <= 30; column++) {
      const x = (column / 30 - 0.5) * GROUND_DEFAULT_SIZE;
      const y = (row / 30 - 0.5) * GROUND_DEFAULT_SIZE;
      const value = evaluateGroundTerrainHeight(x, y, GROUND_DEFAULT_SIZE);
      assert.equal(value, evaluateGroundTerrainHeight(x, y, GROUND_DEFAULT_SIZE));
      assert.ok(Number.isFinite(value));
      assert.ok(value >= 0 && value <= GROUND_TERRAIN_HEIGHT_LIMIT);
      heights.push(value);
    }
  }
  assert.ok(Math.max(...heights) > GROUND_TERRAIN_HEIGHT_LIMIT * 0.8);
  assert.ok(Math.min(...heights) < GROUND_TERRAIN_HEIGHT_LIMIT * 0.1);
  assert.ok(Math.max(...heights) - Math.min(...heights) > GROUND_TERRAIN_HEIGHT_LIMIT * 0.8);
  for (let step = 0; step <= 20; step++) {
    const edge = (step / 20 - 0.5) * GROUND_DEFAULT_SIZE;
    assert.ok(Math.abs(evaluateGroundTerrainHeight(-GROUND_DEFAULT_SIZE / 2, edge) - evaluateGroundTerrainHeight(GROUND_DEFAULT_SIZE / 2, edge)) < 1e-9);
    assert.ok(Math.abs(evaluateGroundTerrainHeight(edge, -GROUND_DEFAULT_SIZE / 2) - evaluateGroundTerrainHeight(edge, GROUND_DEFAULT_SIZE / 2)) < 1e-9);
  }
  assert.equal(evaluateGroundTerrainHeight(NaN, 0), 0);
});

test('Ground displacement changes only Z and validates all vertices before mutation', () => {
  const source = new Float32Array([-10, -10, 0, 10, -10, 0, -10, 10, 0, 10, 10, 0]);
  const attribute = { array: source, needsUpdate: false };
  const beforeXY = [source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]];
  const result = applyGroundTerrainDisplacement(attribute, 20);
  assert.equal(result?.vertexCount, 4);
  assert.equal(attribute.needsUpdate, true);
  assert.deepEqual([source[0], source[1], source[3], source[4], source[6], source[7], source[9], source[10]], beforeXY);
  assert.ok([source[2], source[5], source[8], source[11]].every(value => value >= 0 && value <= GROUND_TERRAIN_HEIGHT_LIMIT));
  const malformed = new Float32Array([0, 0, 0, 1, 1, 1, NaN, 0, 0]);
  const original = Array.from(malformed);
  assert.equal(applyGroundTerrainDisplacement(malformed, 20), false);
  assert.deepEqual(Array.from(malformed), original);
  assert.equal(applyGroundTerrainDisplacement(new Float32Array([0, 0, 0]), 20), false);
});

test('Ground terrain profile settings are normalized and expose bounded recommended heights', () => {
  assert.deepEqual(Object.keys(GROUND_TERRAIN_SHAPES), ['flat', 'rolling', 'hills', 'mountains']);
  for (const [id, item] of Object.entries(GROUND_TERRAIN_SHAPES)) {
    assert.equal(normalizeGroundTerrainShape(id), id);
    assert.equal(getGroundTerrainDefaults(id).shape, id);
    assert.ok(Number.isFinite(item.height));
  }
  assert.equal(normalizeGroundTerrainShape('unknown'), 'flat');
  assert.equal(normalizeGroundTerrainShape('unknown', 'hills'), 'hills');
  assert.equal(normalizeGroundTerrainHeight(-10), GROUND_TERRAIN_HEIGHT_MIN);
  assert.equal(normalizeGroundTerrainHeight(999), GROUND_TERRAIN_HEIGHT_MAX);
  assert.equal(normalizeGroundTerrainHeight(NaN, 2.5), 2.5);
  assert.deepEqual(normalizeGroundTerrainSettings('hills', 3.456), { shape: 'hills', height: 3.46 });
});

test('Rolling, Hills and Mountains relief is deterministic, bounded, distinct and feathered to the perimeter', () => {
  for (const shape of ['rolling', 'hills', 'mountains']) {
    const height = getGroundTerrainDefaults(shape).height;
    const values = [];
    for (let row = 0; row <= 48; row++) {
      for (let column = 0; column <= 48; column++) {
        const x = (column / 48 - 0.5) * GROUND_DEFAULT_SIZE;
        const y = (row / 48 - 0.5) * GROUND_DEFAULT_SIZE;
        const value = evaluateGroundTerrainRelief(x, y, GROUND_DEFAULT_SIZE, shape, height);
        assert.equal(value, evaluateGroundTerrainRelief(x, y, GROUND_DEFAULT_SIZE, shape, height));
        assert.ok(Number.isFinite(value) && value >= 0 && value <= height);
        values.push(value);
      }
    }
    assert.ok(Math.max(...values) > height * 0.55, `${shape} should create visible relief`);
    assert.ok(Math.min(...values) < height * 0.01, `${shape} should retain low valleys`);
    assert.equal(evaluateGroundTerrainRelief(-GROUND_DEFAULT_SIZE / 2, 0, GROUND_DEFAULT_SIZE, shape, height), 0);
    assert.equal(evaluateGroundTerrainRelief(GROUND_DEFAULT_SIZE / 2, 0, GROUND_DEFAULT_SIZE, shape, height), 0);
    assert.equal(evaluateGroundTerrainRelief(0, -GROUND_DEFAULT_SIZE / 2, GROUND_DEFAULT_SIZE, shape, height), 0);
    assert.equal(evaluateGroundTerrainRelief(0, GROUND_DEFAULT_SIZE / 2, GROUND_DEFAULT_SIZE, shape, height), 0);
  }
  assert.notEqual(evaluateGroundTerrainRelief(0, 0, 20, 'rolling', 2), evaluateGroundTerrainRelief(0, 0, 20, 'mountains', 2));
  assert.equal(evaluateGroundTerrainRelief(NaN, 0, 20, 'hills', 3), 0);
  assert.equal(evaluateGroundTerrainRelief(0, 0, 20, 'hills', 0), 0);
});

test('Applying a terrain profile changes only Z and preserves vertex identity and face topology', () => {
  const positions = [
    [-10, -10, 0], [-5, -10, 0], [0, -10, 0], [5, -10, 0], [10, -10, 0],
    [-10, -5, 0], [-5, -5, 0], [0, -5, 0], [5, -5, 0], [10, -5, 0],
    [-10, 0, 0], [-5, 0, 0], [0, 0, 0], [5, 0, 0], [10, 0, 0],
    [-10, 5, 0], [-5, 5, 0], [0, 5, 0], [5, 5, 0], [10, 5, 0],
    [-10, 10, 0], [-5, 10, 0], [0, 10, 0], [5, 10, 0], [10, 10, 0]
  ];
  const faces = [[0, 1, 6], [0, 6, 5], [1, 2, 7], [1, 7, 6]];
  const hem = { positions, faces };
  const xy = positions.map(point => point.slice(0, 2));
  const beforeFaces = structuredClone(faces);
  const result = applyGroundTerrainRelief(hem, 20, 'hills', 4);
  assert.equal(result.changed, true);
  assert.equal(result.vertexCount, positions.length);
  assert.deepEqual(positions.map(point => point.slice(0, 2)), xy);
  assert.deepEqual(faces, beforeFaces);
  assert.ok(positions.some(point => point[2] > 0.5));
  assert.ok(positions.every(point => Number.isFinite(point[2]) && point[2] >= 0 && point[2] <= 4));
  const stable = positions.map(point => [...point]);
  assert.equal(applyGroundTerrainRelief(hem, 20, 'hills', 4).changed, false);
  assert.deepEqual(positions, stable);
  const malformed = { positions: [[0, 0, 0], [1, 0, NaN], [0, 1, 0]] };
  const malformedBefore = structuredClone(malformed.positions);
  assert.equal(applyGroundTerrainRelief(malformed, 20, 'mountains', 8), false);
  assert.deepEqual(malformed.positions, malformedBefore);
  assert.equal(applyGroundTerrainRelief({ positions: [[0, 0, 0]] }, 20, 'hills', 3), false);
});

test('Ground re-position planning stages only vegetation and rocks, preserves world X/Y and skips footprint misses', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    applyNormalMatrix() { return this; }
    normalize() { return this; }
    negate() { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
  }
  class Box3 {
    setFromObject(object) { this.min = { z: object.testBounds.min }; this.max = { z: object.testBounds.max }; return this; }
  }
  class Matrix3 { getNormalMatrix() { return this; } }
  class Raycaster {
    set(origin, direction) { this.origin = origin; this.direction = direction; }
    intersectObjects(objects) {
      return objects.flatMap(object => {
        const height = object.heightAt(this.origin.x, this.origin.y);
        return Number.isFinite(height) ? [{ object, point: new Vector3(this.origin.x, this.origin.y, height), face: { normal: new Vector3(0, 0, 1) } }] : [];
      });
    }
  }
  const THREE = { Vector3, Box3, Matrix3, Raycaster };
  const ground = {
    userData: { bl3ndEnvironmentType: 'ground' }, visible: true, geometry: {}, matrixWorld: {},
    testBounds: { min: -3, max: 8 }, updateMatrixWorld() {},
    heightAt(x) { return x > 10 ? null : 2 + x * 0.5; }
  };
  const parent = {
    offset: { x: 2, y: 3, z: 4 }, updateWorldMatrix() {},
    worldToLocal(point) { point.x -= this.offset.x; point.y -= this.offset.y; point.z -= this.offset.z; return point; }
  };
  const makeObject = (type, position, objectParent = null) => ({
    userData: { bl3ndEnvironmentType: type }, position: new Vector3(...position), parent: objectParent,
    updateWorldMatrix() {},
    getWorldPosition(target) {
      target.x = this.position.x + (this.parent?.offset.x || 0);
      target.y = this.position.y + (this.parent?.offset.y || 0);
      target.z = this.position.z + (this.parent?.offset.z || 0);
      return target;
    }
  });
  const tree = makeObject('tree', [1, 2, 0]);
  const grass = makeObject('grass', [1, 2, 0], parent);
  const rockOutside = makeObject('rock', [15, 0, 0]);
  const flowerAligned = makeObject('flower', [0, 0, 2]);
  const structure = makeObject('structure', [1, 1, 0]);
  assert.deepEqual(GROUND_REPOSITIONABLE_ENVIRONMENT_TYPES, ['tree', 'grass', 'flower', 'rock']);
  assert.equal(isGroundRepositionableObject(tree), true);
  assert.equal(isGroundRepositionableObject(structure), false);

  const plan = buildGroundRepositionPlan(THREE, ground, [tree, grass, rockOutside, flowerAligned, structure]);
  assert.equal(plan.eligible, 4);
  assert.equal(plan.moved, 2);
  assert.equal(plan.skippedOutsideGround, 1);
  assert.equal(plan.unchanged, 1);
  assert.equal(tree.position.z, 0, 'planning must not mutate before the complete batch is accepted');
  assert.deepEqual(plan.plans[0].nextLocalPosition, new Vector3(1, 2, 2.5));
  assert.deepEqual(plan.plans[1].nextLocalPosition, new Vector3(1, 2, -0.5));
  assert.equal(plan.plans[1].deltaWorldZ, -0.5);
  assert.equal(rockOutside.position.z, 0);
  assert.equal(structure.position.z, 0);
});

test('Optional slope alignment rotates Grass, Flowers and Rocks to the sampled normal while preserving projected heading', () => {
  class Vector3 {
    constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    clone() { return new Vector3(this.x, this.y, this.z); }
    copy(value) { this.x = value.x; this.y = value.y; this.z = value.z; return this; }
    add(value) { this.x += value.x; this.y += value.y; this.z += value.z; return this; }
    sub(value) { this.x -= value.x; this.y -= value.y; this.z -= value.z; return this; }
    dot(value) { return this.x * value.x + this.y * value.y + this.z * value.z; }
    lengthSq() { return this.dot(this); }
    normalize() { const length = Math.sqrt(this.lengthSq()) || 1; return this.set(this.x / length, this.y / length, this.z / length); }
    negate() { return this.set(-this.x, -this.y, -this.z); }
    addScaledVector(value, scale) { this.x += value.x * scale; this.y += value.y * scale; this.z += value.z * scale; return this; }
    crossVectors(a, b) { return this.set(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
    applyNormalMatrix() { return this; }
    applyQuaternion(q) {
      const x = this.x, y = this.y, z = this.z;
      const ix = q.w * x + q.y * z - q.z * y;
      const iy = q.w * y + q.z * x - q.x * z;
      const iz = q.w * z + q.x * y - q.y * x;
      const iw = -q.x * x - q.y * y - q.z * z;
      return this.set(
        ix * q.w + iw * -q.x + iy * -q.z - iz * -q.y,
        iy * q.w + iw * -q.y + iz * -q.x - ix * -q.z,
        iz * q.w + iw * -q.z + ix * -q.y - iy * -q.x
      );
    }
  }
  class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) { this.set(x, y, z, w); }
    set(x, y, z, w) { this.x = x; this.y = y; this.z = z; this.w = w; return this; }
    clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
    copy(value) { return this.set(value.x, value.y, value.z, value.w); }
    dot(value) { return this.x * value.x + this.y * value.y + this.z * value.z + this.w * value.w; }
    normalize() { const length = Math.sqrt(this.dot(this)) || 1; this.x /= length; this.y /= length; this.z /= length; this.w /= length; return this; }
    invert() { this.x *= -1; this.y *= -1; this.z *= -1; return this; }
    multiply(value) {
      const x = this.x, y = this.y, z = this.z, w = this.w;
      return this.set(x * value.w + w * value.x + y * value.z - z * value.y,
        y * value.w + w * value.y + z * value.x - x * value.z,
        z * value.w + w * value.z + x * value.y - y * value.x,
        w * value.w - x * value.x - y * value.y - z * value.z);
    }
    setFromRotationMatrix(matrix) {
      const e = matrix.elements;
      const m11 = e[0], m12 = e[4], m13 = e[8];
      const m21 = e[1], m22 = e[5], m23 = e[9];
      const m31 = e[2], m32 = e[6], m33 = e[10];
      const trace = m11 + m22 + m33;
      if (trace > 0) {
        const scale = 0.5 / Math.sqrt(trace + 1);
        this.w = 0.25 / scale; this.x = (m32 - m23) * scale; this.y = (m13 - m31) * scale; this.z = (m21 - m12) * scale;
      } else if (m11 > m22 && m11 > m33) {
        const scale = 2 * Math.sqrt(1 + m11 - m22 - m33);
        this.w = (m32 - m23) / scale; this.x = 0.25 * scale; this.y = (m12 + m21) / scale; this.z = (m13 + m31) / scale;
      } else if (m22 > m33) {
        const scale = 2 * Math.sqrt(1 + m22 - m11 - m33);
        this.w = (m13 - m31) / scale; this.x = (m12 + m21) / scale; this.y = 0.25 * scale; this.z = (m23 + m32) / scale;
      } else {
        const scale = 2 * Math.sqrt(1 + m33 - m11 - m22);
        this.w = (m21 - m12) / scale; this.x = (m13 + m31) / scale; this.y = (m23 + m32) / scale; this.z = 0.25 * scale;
      }
      return this.normalize();
    }
  }
  class Matrix4 {
    makeBasis(x, y, z) {
      this.elements = [x.x, x.y, x.z, 0, y.x, y.y, y.z, 0, z.x, z.y, z.z, 0, 0, 0, 0, 1];
      return this;
    }
  }
  class Box3 { setFromObject() { this.min = { z: -2 }; this.max = { z: 8 }; return this; } }
  class Matrix3 { getNormalMatrix() { return this; } }
  class Raycaster {
    set() {}
    intersectObjects(objects) {
      return objects.map(object => ({ object, point: new Vector3(0, 0, 0), face: { normal: new Vector3(0.6, 0, 0.8) } }));
    }
  }
  const THREE = { Vector3, Quaternion, Matrix4, Box3, Matrix3, Raycaster };
  const ground = { userData: { bl3ndEnvironmentType: 'ground' }, visible: true, geometry: {}, matrixWorld: {}, updateMatrixWorld() {} };
  const makeObject = type => ({
    userData: { bl3ndEnvironmentType: type }, position: new Vector3(2, 3, 0), quaternion: new Quaternion(),
    updateWorldMatrix() {}, getWorldPosition(target) { return target.copy(this.position); },
    getWorldQuaternion(target) { return target.copy(this.quaternion); }
  });
  const grass = makeObject('grass');
  const flower = makeObject('flower');
  const rock = makeObject('rock');
  const tree = makeObject('tree');
  const objects = [grass, flower, rock, tree];
  const unchangedDefault = buildGroundRepositionPlan(THREE, ground, objects);
  assert.equal(unchangedDefault.plans.length, 0, 'vertical-only behavior remains the default');
  const plan = buildGroundRepositionPlan(THREE, ground, objects, { alignToSurface: true });
  assert.equal(plan.moved, 3, 'rotation-only corrections are still planned objects');
  assert.equal(plan.aligned, 3);
  assert.deepEqual(plan.plans.map(step => step.object), [grass, flower, rock]);
  assert.ok(plan.plans.every(step => step.nextLocalQuaternion));
  assert.ok(plan.plans.every(step => step.deltaWorldZ === 0 && step.nextLocalPosition === null));
  assert.equal(tree.quaternion.dot(new Quaternion()), 1, 'Trees stay upright');

  const alignedUp = new Vector3(0, 0, 1).applyQuaternion(plan.plans[0].nextLocalQuaternion);
  assert.ok(Math.abs(alignedUp.x - 0.6) < 1e-6);
  assert.ok(Math.abs(alignedUp.y) < 1e-6);
  assert.ok(Math.abs(alignedUp.z - 0.8) < 1e-6);
  const alignedHeading = new Vector3(1, 0, 0).applyQuaternion(plan.plans[0].nextLocalQuaternion);
  assert.ok(Math.abs(alignedHeading.x - 0.8) < 1e-6);
  assert.ok(Math.abs(alignedHeading.y) < 1e-6);
  assert.ok(Math.abs(alignedHeading.z + 0.6) < 1e-6);

  grass.quaternion.copy(plan.plans[0].nextLocalQuaternion);
  const repeated = buildGroundRepositionPlan(THREE, ground, [grass], { alignToSurface: true });
  assert.equal(repeated.plans.length, 0, 'repeating slope alignment is a no-op');
  assert.equal(repeated.unchanged, 1);

  const parent = {
    position: new Vector3(4, -2, 1), quaternion: new Quaternion(0, 0, Math.sin(Math.PI / 4), Math.cos(Math.PI / 4)),
    updateWorldMatrix() {}, getWorldQuaternion(target) { return target.copy(this.quaternion); },
    worldToLocal(point) { return point.sub(this.position).applyQuaternion(this.quaternion.clone().invert()); }
  };
  const parentedRock = makeObject('rock');
  parentedRock.parent = parent;
  parentedRock.getWorldPosition = function (target) { return target.copy(this.position).applyQuaternion(parent.quaternion).add(parent.position); };
  parentedRock.getWorldQuaternion = function (target) { return target.copy(parent.quaternion).multiply(this.quaternion); };
  const parentedPlan = buildGroundRepositionPlan(THREE, ground, [parentedRock], { alignToSurface: true });
  assert.equal(parentedPlan.aligned, 1, 'parented props receive a parent-local target rotation');
  const resultingWorldQuaternion = parent.quaternion.clone().multiply(parentedPlan.plans[0].nextLocalQuaternion);
  const parentedUp = new Vector3(0, 0, 1).applyQuaternion(resultingWorldQuaternion);
  const parentedHeading = new Vector3(1, 0, 0).applyQuaternion(resultingWorldQuaternion);
  assert.ok(Math.abs(parentedUp.x - 0.6) < 1e-6 && Math.abs(parentedUp.z - 0.8) < 1e-6);
  assert.ok(Math.abs(parentedHeading.x) < 1e-6 && Math.abs(parentedHeading.y - 1) < 1e-6);
});

test('Ground re-position planning refuses an invalid or hidden target Ground without mutation', () => {
  const THREE = { Vector3: class Vector3 { constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; } } };
  const visibleGround = { userData: { bl3ndEnvironmentType: 'ground' }, visible: true, geometry: {} };
  const hiddenGround = { ...visibleGround, visible: false };
  assert.equal(buildGroundRepositionPlan(THREE, hiddenGround, []), false);
  assert.equal(buildGroundRepositionPlan(THREE, { userData: {}, geometry: {} }, []), false);
  assert.equal(buildGroundRepositionPlan(THREE, visibleGround, null), false);
});

test('SceneDocument creates Ground as an ordinary editable, subdivided, smooth shadow-receiving mesh', () => {
  assert.match(sceneSource, /addGround\(\{[\s\S]{0,130}this\.setMode\('object'\)/);
  assert.match(sceneSource, /new THREE\.PlaneGeometry\(groundSize, groundSize, segments, segments\)/);
  assert.match(sceneSource, /applyGroundTerrainDisplacement\(geometry\.getAttribute\('position'\), groundSize\)/);
  assert.match(sceneSource, /bl3ndGroundTerrainProfile = GROUND_TERRAIN_PROFILE/);
  assert.match(sceneSource, /flatShading: false/);
  assert.match(sceneSource, /this\.addMeshFromGeometry\(geometry, name, position, material\)/);
  assert.match(sceneSource, /ground\.castShadow = false/);
  assert.match(sceneSource, /ground\.receiveShadow = true/);
  assert.match(sceneSource, /ground\.userData\.bl3ndEnvironmentType = 'ground'/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundBaseSize = groundSize/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundTerrainProfile = GROUND_TERRAIN_PROFILE/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundTerrainShape = 'flat'/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundTerrainHeight = GROUND_TERRAIN_HEIGHT_LIMIT/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundSurfacePreset = 'neutral'/);
  assert.match(sceneSource, /setGroundSize\(ground = this\.activeObject/);
  assert.match(sceneSource, /setGroundTerrain\(shape, height, ground = this\.activeObject/);
  assert.match(sceneSource, /applyGroundTerrainRelief\(ground\.userData\.hem/);
  assert.match(sceneSource, /this\.updateMesh\(ground\)/);
  assert.match(sceneSource, /setGroundSurfacePreset\(presetId, ground = this\.activeObject\)/);
  assert.match(sceneSource, /this\.syncObjectSelectionAppearance\(\);\s*return \{ size: readGroundSize\(ground\) \}/);
});

test('Ground shadow flags and environment metadata survive SceneDocument snapshots and restores', () => {
  assert.match(sceneSource, /castShadow: mesh\.castShadow !== false/);
  assert.match(sceneSource, /receiveShadow: mesh\.receiveShadow !== false/);
  assert.match(sceneSource, /environmentType: mesh\.userData\.bl3ndEnvironmentType \|\| null/);
  assert.match(sceneSource, /groundBaseSize: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(sceneSource, /groundSurfacePreset: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(sceneSource, /groundTerrainShape: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(sceneSource, /groundTerrainHeight: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(sceneSource, /bl3ndGroundTerrainShape = normalizeGroundTerrainShape\(item\.groundTerrainShape\)/);
  assert.match(sceneSource, /bl3ndGroundTerrainHeight = normalizeGroundTerrainSettings/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndGroundTerrainShape = normalizeGroundTerrainShape/);
  assert.match(sceneSource, /if \(item\.environmentType === 'ground'\)/);
  assert.match(sceneSource, /bl3ndGroundSurfacePreset = inferGroundSurfacePreset\(item\.groundSurfacePreset, materialSettings\)/);
  assert.match(sceneSource, /mesh\.castShadow = false;\s*mesh\.receiveShadow = true;/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndEnvironmentType = 'ground'/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndGroundSurfacePreset = normalizeGroundSurfacePreset\(source\.userData\.bl3ndGroundSurfacePreset\)/);
});

test('Ground can be created and resized through undoable UI commands and is only shown for an active Ground', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.ground\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_ground_size'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_ground_surface_preset'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_ground_terrain'/);
  assert.match(mainSource, /commandBus\.register\('scene\.ground\.reground_environment'/);
  assert.match(mainSource, /regroundEnvironmentOnGround\(ground, \{ alignToSurface \}\)/);
  assert.match(mainSource, /#ground-reground-align-slope/);
  assert.match(mainSource, /#ground-reground-environment'\)\.addEventListener\('click'/);
  assert.match(mainSource, /isGroundObject\(sceneDocument\.activeObject\)/);
  assert.match(mainSource, /#ground-size'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#ground-surface-preset'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#ground-terrain-shape'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#ground-terrain-height'\)\.addEventListener\('change'/);
  assert.match(indexSource, /Add → Surface → Ground/);
  assert.match(indexSource, /id="ground-size"[^>]+min="4"[^>]+max="200"/);
  assert.match(indexSource, /id="ground-surface-preset"/);
  for (const preset of ['neutral', 'grass', 'sand', 'concrete', 'asphalt', 'snow']) {
    assert.match(indexSource, new RegExp(`<option value="${preset}"`));
  }
  assert.match(indexSource, /id="ground-settings" hidden/);
  assert.match(indexSource, /id=\"ground-terrain-shape\"/);
  assert.match(indexSource, /id=\"ground-terrain-height\"[^>]+max=\"16\"/);
  assert.match(indexSource, /Flat|Rolling Hills|Hills|Mountains/);
  assert.match(indexSource, /Terrain profiles replace only vertex height/);
  assert.match(indexSource, /id=\"ground-reground-environment\"/);
  assert.match(indexSource, /id=\"ground-reground-align-slope\"/);
  assert.match(indexSource, /Align Grass, Flowers &amp; Rocks to slope/);
  assert.match(indexSource, /Reground Vegetation &amp; Rocks/);
  assert.match(indexSource, /one Undo step/);
});

test('Surface submenu remains reachable by mouse, touch and its Add-menu Back action', () => {
  assert.match(mainSource, /\['Surface','add_surface_menu',4\]/);
  assert.match(mainSource, /'surface-types': \{ title: 'SURFACE'/);
  assert.match(mainSource, /\['Ground','add_ground',4\]/);
  assert.match(workerSource, /\.\/src\/core\/GroundObject\.js/);
  assert.match(workerSource, /0\.1\.284/);
});
