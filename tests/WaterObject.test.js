import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GROUND_CONTACT_OFFSET } from '../src/core/GroundObject.js';
import {
  WATER_DEFAULT_SIZE, WATER_MIN_SIZE, WATER_MAX_SIZE, WATER_CONTACT_OFFSET,
  normalizeWaterSize, getWaterPlacement, isWaterObject, readWaterSize, resizeWaterObject
} from '../src/core/WaterObject.js';

const sceneSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const indexSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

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
  assert.deepEqual(getWaterPlacement([2, -3, 0]), [2, -3, -WATER_CONTACT_OFFSET]);
  assert.ok(Math.abs((GROUND_CONTACT_OFFSET - WATER_CONTACT_OFFSET) - 0.01) < 1e-9);
  assert.deepEqual(getWaterPlacement({ x: 4, y: 5, z: 8 }), [4, 5, 8 - WATER_CONTACT_OFFSET]);
  assert.deepEqual(getWaterPlacement([NaN, undefined, Infinity]), [0, 0, -WATER_CONTACT_OFFSET]);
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

test('SceneDocument creates Water as a separate editable glossy receiver', () => {
  assert.match(sceneSource, /addWater\(\{[\s\S]{0,130}this\.setMode\('object'\)/);
  assert.match(sceneSource, /new THREE\.PlaneGeometry\(waterSize, waterSize, 1, 1\)/);
  assert.match(sceneSource, /color: WATER_MATERIAL_COLOR, roughness: 0\.24, metalness: 0\.08/);
  assert.match(sceneSource, /water\.castShadow = false/);
  assert.match(sceneSource, /water\.receiveShadow = true/);
  assert.match(sceneSource, /water\.userData\.bl3ndEnvironmentType = 'water'/);
  assert.match(sceneSource, /water\.userData\.bl3ndWaterBaseSize = waterSize/);
  assert.match(sceneSource, /setWaterSize\(water = this\.activeObject/);
});

test('Water type and bounded base footprint survive duplicate, snapshot and restore', () => {
  assert.match(sceneSource, /duplicate\.userData\.bl3ndEnvironmentType = 'water'/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndWaterBaseSize/);
  assert.match(sceneSource, /waterBaseSize: mesh\.userData\.bl3ndEnvironmentType === 'water'/);
  assert.match(sceneSource, /if \(item\.environmentType === 'water'\)/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndWaterBaseSize = normalizeWaterSize\(item\.waterBaseSize\)/);
});

test('Water is exposed through Add, selectable Scene size controls and offline app shell', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.water\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_size'/);
  assert.match(mainSource, /isWaterObject\(sceneDocument\.activeObject\)/);
  assert.match(mainSource, /#water-size'\)\.addEventListener\('change'/);
  assert.match(indexSource, /Add → Surface → Water/);
  assert.match(indexSource, /id="water-size"[^>]+min="4"[^>]+max="200"/);
  assert.match(indexSource, /id="water-settings" hidden/);
  assert.match(workerSource, /\.\/src\/core\/WaterObject\.js/);
});
