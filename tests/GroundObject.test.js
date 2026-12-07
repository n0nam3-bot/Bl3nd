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
  GROUND_SURFACE_PRESETS, normalizeGroundSize, normalizeGroundSurfacePreset, inferGroundSurfacePreset, getGroundSurfacePreset,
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
  assert.match(mainSource, /regroundEnvironmentOnGround\(ground\)/);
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
  assert.match(indexSource, /Reground Vegetation &amp; Rocks/);
  assert.match(indexSource, /one Undo step/);
});

test('Surface submenu remains reachable by mouse, touch and its Add-menu Back action', () => {
  assert.match(mainSource, /\['Surface','add_surface_menu',4\]/);
  assert.match(mainSource, /'surface-types': \{ title: 'SURFACE'/);
  assert.match(mainSource, /\['Ground','add_ground',4\]/);
  assert.match(workerSource, /\.\/src\/core\/GroundObject\.js/);
  assert.match(workerSource, /0\.1\.212/);
});
