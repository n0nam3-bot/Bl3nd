import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GROUND_DEFAULT_SIZE, GROUND_MIN_SIZE, GROUND_MAX_SIZE, GROUND_CONTACT_OFFSET,
  normalizeGroundSize, getGroundPlacement, isGroundObject, readGroundSize, resizeGroundObject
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

test('Ground footprint is finite and clamped to the supported 4–200 unit range', () => {
  assert.equal(normalizeGroundSize(NaN), GROUND_DEFAULT_SIZE);
  assert.equal(normalizeGroundSize(Infinity), GROUND_DEFAULT_SIZE);
  assert.equal(normalizeGroundSize(-500), GROUND_MIN_SIZE);
  assert.equal(normalizeGroundSize(0), GROUND_MIN_SIZE);
  assert.equal(normalizeGroundSize(9999), GROUND_MAX_SIZE);
  assert.equal(normalizeGroundSize(37.5), 37.5);
});

test('Ground placement follows the cursor XY and sits 1.02 units below its Z', () => {
  assert.deepEqual(getGroundPlacement([2, -3, 0]), [2, -3, -GROUND_CONTACT_OFFSET]);
  assert.deepEqual(getGroundPlacement({ x: 4, y: 5, z: 8 }), [4, 5, 8 - GROUND_CONTACT_OFFSET]);
  assert.deepEqual(getGroundPlacement([NaN, undefined, Infinity]), [0, 0, -GROUND_CONTACT_OFFSET]);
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

test('SceneDocument creates Ground as an ordinary editable, shadow-receiving mesh', () => {
  assert.match(sceneSource, /addGround\(\{[\s\S]{0,130}this\.setMode\('object'\)/);
  assert.match(sceneSource, /new THREE\.PlaneGeometry\(groundSize, groundSize, 1, 1\)/);
  assert.match(sceneSource, /this\.addMeshFromGeometry\(geometry, name, position, material\)/);
  assert.match(sceneSource, /ground\.castShadow = false/);
  assert.match(sceneSource, /ground\.receiveShadow = true/);
  assert.match(sceneSource, /ground\.userData\.bl3ndEnvironmentType = 'ground'/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundBaseSize = groundSize/);
  assert.match(sceneSource, /setGroundSize\(ground = this\.activeObject/);
  assert.match(sceneSource, /this\.syncObjectSelectionAppearance\(\);\s*return \{ size: readGroundSize\(ground\) \}/);
});

test('Ground shadow flags and environment metadata survive SceneDocument snapshots and restores', () => {
  assert.match(sceneSource, /castShadow: mesh\.castShadow !== false/);
  assert.match(sceneSource, /receiveShadow: mesh\.receiveShadow !== false/);
  assert.match(sceneSource, /environmentType: mesh\.userData\.bl3ndEnvironmentType \|\| null/);
  assert.match(sceneSource, /groundBaseSize: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(sceneSource, /if \(item\.environmentType === 'ground'\)/);
  assert.match(sceneSource, /mesh\.castShadow = false;\s*mesh\.receiveShadow = true;/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndEnvironmentType = 'ground'/);
});

test('Ground can be created and resized through undoable UI commands and is only shown for an active Ground', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.ground\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_ground_size'/);
  assert.match(mainSource, /isGroundObject\(sceneDocument\.activeObject\)/);
  assert.match(mainSource, /#ground-size'\)\.addEventListener\('change'/);
  assert.match(indexSource, /Add → Surface → Ground/);
  assert.match(indexSource, /id="ground-size"[^>]+min="4"[^>]+max="200"/);
  assert.match(indexSource, /id="ground-settings" hidden/);
});

test('Surface submenu remains reachable by mouse, touch and its Add-menu Back action', () => {
  assert.match(mainSource, /\['Surface','add_surface_menu',4\]/);
  assert.match(mainSource, /'surface-types': \{ title: 'SURFACE'/);
  assert.match(mainSource, /\['Ground','add_ground',4\]/);
  assert.match(workerSource, /\.\/src\/core\/GroundObject\.js/);
});
