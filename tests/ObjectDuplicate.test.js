import test from 'node:test';
import assert from 'node:assert/strict';
import { getDuplicableObjects, makeDuplicateObjectName } from '../src/core/ObjectDuplicate.js';

test('duplicate sources follow scene order and include only selected visible editable objects', () => {
  const first = { name: 'Cube', visible: true, userData: { hem: {} } };
  const hidden = { name: 'Hidden', visible: false, userData: { hem: {} } };
  const noMesh = { name: 'Empty', visible: true, userData: {} };
  const second = { name: 'Sphere', visible: true, userData: { hem: {} } };
  const sources = getDuplicableObjects({
    objects: [first, hidden, noMesh, second],
    selectedObjects: new Set([second, hidden, first, noMesh])
  });
  assert.deepEqual(sources, [first, second]);
});

test('duplicate source selection accepts arrays and safely rejects missing inputs', () => {
  const object = { name: 'Cube', userData: { hem: {} } };
  assert.deepEqual(getDuplicableObjects({ objects: [object], selectedObjects: [object] }), [object]);
  assert.deepEqual(getDuplicableObjects(null), []);
  assert.deepEqual(getDuplicableObjects({ objects: [object], selectedObjects: null }), []);
});

test('duplicate names are readable and receive stable numeric suffixes only on collision', () => {
  assert.equal(makeDuplicateObjectName('Cube.001', []), 'Cube.001 Copy');
  assert.equal(makeDuplicateObjectName('Cube.001', new Set(['Cube.001 Copy'])), 'Cube.001 Copy 2');
  assert.equal(makeDuplicateObjectName('', ['Object Copy']), 'Object Copy 2');
  assert.equal(makeDuplicateObjectName('Sphere', ['Sphere Copy', 'Sphere Copy 2']), 'Sphere Copy 3');
});
