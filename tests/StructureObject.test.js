import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GROUND_CONTACT_OFFSET } from '../src/core/GroundObject.js';
import {
  STRUCTURE_DEFAULTS, STRUCTURE_MIN_DIMENSION, STRUCTURE_MAX_DIMENSION,
  normalizeStructureKind, normalizeStructureDimension, normalizeStructureDimensions,
  isStructureObject, readStructureDimensions, resizeStructureObject
} from '../src/core/StructureObject.js';

const sceneSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const indexSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

function structure(kind = 'wall', { x = 1, y = 1, z = 1, base = STRUCTURE_DEFAULTS[kind] } = {}) {
  return {
    scale: { x, y, z },
    userData: { bl3ndEnvironmentType: 'structure', bl3ndStructureKind: kind, bl3ndStructureBaseDimensions: { ...base } },
    updateMatrixWorld(value) { this.updated = value; }
  };
}

test('structure kinds are restricted to Wall, Platform and Pillar', () => {
  assert.equal(normalizeStructureKind('wall'), 'wall');
  assert.equal(normalizeStructureKind('PLATFORM'), 'platform');
  assert.equal(normalizeStructureKind('pillar'), 'pillar');
  assert.equal(normalizeStructureKind('unknown'), 'wall');
  assert.deepEqual(Object.keys(STRUCTURE_DEFAULTS), ['wall', 'platform', 'pillar']);
});

test('structure dimensions are finite and bounded to 0.25–50 units', () => {
  assert.equal(normalizeStructureDimension(NaN, 3), 3);
  assert.equal(normalizeStructureDimension(Infinity, 2), 2);
  assert.equal(normalizeStructureDimension(-100), STRUCTURE_MIN_DIMENSION);
  assert.equal(normalizeStructureDimension(0), STRUCTURE_MIN_DIMENSION);
  assert.equal(normalizeStructureDimension(900), STRUCTURE_MAX_DIMENSION);
  assert.deepEqual(normalizeStructureDimensions('wall', { width: 12, depth: -1, height: 8 }), { width: 12, depth: 0.25, height: 8 });
  assert.deepEqual(normalizeStructureDimensions('platform'), { width: 6, depth: 6, height: 0.5 });
});

test('structure dimensions read base geometry size times current local scale', () => {
  const object = structure('wall', { x: -2, y: 0.5, z: 3 });
  assert.equal(isStructureObject(object), true);
  assert.deepEqual(readStructureDimensions(object), { width: 16, depth: 0.25, height: 9 });
  assert.equal(isStructureObject({ userData: { bl3ndEnvironmentType: 'ground' } }), false);
  assert.equal(readStructureDimensions({ userData: {} }), null);
});

test('dimension edits update only the requested local axis and preserve signs', () => {
  const object = structure('pillar', { x: -1, y: 2, z: 1.5 });
  const before = readStructureDimensions(object);
  const result = resizeStructureObject(object, { height: 12.5 });
  assert.deepEqual(result, { ...before, height: 12.5 });
  assert.equal(object.scale.x, -1);
  assert.equal(object.scale.y, 2);
  assert.equal(object.scale.z, 12.5 / STRUCTURE_DEFAULTS.pillar.height);
  assert.equal(object.updated, true);
});

test('dimension edits clamp limits and reject non-structure meshes', () => {
  const object = structure('platform');
  assert.equal(resizeStructureObject(object, { width: 0 }).width, STRUCTURE_MIN_DIMENSION);
  assert.equal(resizeStructureObject(object, { depth: 500 }).depth, STRUCTURE_MAX_DIMENSION);
  assert.equal(resizeStructureObject({ scale: { x: 1, y: 1, z: 1 }, userData: {} }, { width: 4 }), false);
});

test('SceneDocument creates editable Z-up box blockouts resting on the Ground plane', () => {
  assert.match(sceneSource, /addStructure\(kind = 'wall'/);
  assert.match(sceneSource, /new THREE\.BoxGeometry\(values\.width, values\.height, values\.depth, 1, 1, 1\)/);
  assert.match(sceneSource, /geometry\.rotateX\(Math\.PI \/ 2\)/);
  assert.match(sceneSource, /const baseZ = cursorZ - GROUND_CONTACT_OFFSET/);
  assert.match(sceneSource, /structure\.userData\.bl3ndEnvironmentType = 'structure'/);
  assert.match(sceneSource, /structure\.userData\.bl3ndStructureKind = structureKind/);
  assert.match(sceneSource, /structure\.castShadow = true/);
  assert.match(sceneSource, /structure\.receiveShadow = true/);
  assert.match(sceneSource, /setStructureDimensions\(structure = this\.activeObject/);
});

test('Structure kind and base dimensions survive duplication, snapshots and restore', () => {
  assert.match(sceneSource, /duplicate\.userData\.bl3ndStructureKind = source\.userData\.bl3ndStructureKind/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndStructureBaseDimensions = \{ \.\.\.source\.userData\.bl3ndStructureBaseDimensions \}/);
  assert.match(sceneSource, /structureKind: isStructureObject\(mesh\) \? mesh\.userData\.bl3ndStructureKind : null/);
  assert.match(sceneSource, /structureBaseDimensions: isStructureObject\(mesh\)/);
  assert.match(sceneSource, /item\.environmentType === 'structure'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndStructureBaseDimensions = normalizeStructureDimensions\(item\.structureKind, item\.structureBaseDimensions\)/);
});

test('Add → Surface → Structure exposes Wall/Platform/Pillar and bounded dimension controls', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.structure\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_structure_dimensions'/);
  assert.match(mainSource, /isStructureObject\(sceneDocument\.activeObject\)/);
  assert.match(mainSource, /\$\(`#structure-\$\{dimension\}`\)\.addEventListener\('change'/);
  assert.match(indexSource, /Add → Surface → Structure/);
  for (const dimension of ['width', 'depth', 'height']) {
    assert.match(indexSource, new RegExp(`id="structure-${dimension}"[^>]+min="0\\.25"[^>]+max="50"`));
  }
  assert.match(mainSource, /\['Wall','add_structure_wall'/);
  assert.match(mainSource, /\['Platform','add_structure_platform'/);
  assert.match(mainSource, /\['Pillar','add_structure_pillar'/);
  assert.match(workerSource, /\.\/src\/core\/StructureObject\.js/);
});
