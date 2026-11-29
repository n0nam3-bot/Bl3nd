import test from 'node:test';
import assert from 'node:assert/strict';
import { MAX_OBJECT_NAME_LENGTH, normalizeObjectName, makeUniqueObjectName } from '../src/core/ObjectRename.js';

test('object names trim surrounding whitespace and replace control characters', () => {
  assert.equal(normalizeObjectName('  Main\n Mesh\tA  '), 'Main  Mesh A');
  assert.equal(normalizeObjectName('   '), '');
  assert.equal(normalizeObjectName(null), '');
});

test('object names are bounded without splitting Unicode code points', () => {
  const normalized = normalizeObjectName(`${'A'.repeat(MAX_OBJECT_NAME_LENGTH - 1)}😀B`);
  assert.equal(Array.from(normalized).length, MAX_OBJECT_NAME_LENGTH);
  assert.equal(normalized.endsWith('😀'), true);
});

test('unique names preserve an available name and ignore the target object', () => {
  const target = { name: 'Old Name' };
  const other = { name: 'Other' };
  assert.equal(makeUniqueObjectName('New Name', [target, other], target), 'New Name');
  assert.equal(makeUniqueObjectName('Old Name', [target, other], target), 'Old Name');
});

test('colliding names receive the next available Blender-style numeric suffix', () => {
  const objects = [{ name: 'Cube' }, { name: 'Cube.001' }, { name: 'Cube.003' }];
  assert.equal(makeUniqueObjectName('Cube', objects), 'Cube.002');
  assert.equal(makeUniqueObjectName('Cube.001', objects), 'Cube.002');
  assert.equal(makeUniqueObjectName('Cube', [...objects, { name: 'Cube.002' }]), 'Cube.004');
});

test('unusable or empty names cannot create an object name', () => {
  assert.equal(makeUniqueObjectName('  \n\t  ', []), '');
  assert.equal(makeUniqueObjectName(undefined, []), '');
});
