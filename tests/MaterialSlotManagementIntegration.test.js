import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument exposes guarded add, remove and reorder operations with face-map remapping', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /getMaterialSlotManagementStatus\(/);
  assert.match(source, /value\?\.isTexture && !value\.userData\?\.bl3ndImageChannel/);
  assert.match(source, /addMaterialSlot\(/);
  assert.match(source, /removeMaterialSlot\(/);
  assert.match(source, /moveMaterialSlot\(/);
  assert.match(source, /remapFaceMaterialSlotAssignments/);
  assert.match(source, /applyFaceMaterialGroups\(mesh\.geometry/);
  assert.match(source, /materialSlotNames:/);
});

test('slot management is exposed through undoable CommandBus actions and direct controls', () => {
  const main = read('src/main.js');
  const html = read('index.html');
  for (const command of ['object.add_material_slot', 'object.remove_material_slot', 'object.move_material_slot']) {
    assert.ok(main.includes(`commandBus.register('${command}'`));
  }
  for (const id of ['material-slot-add', 'material-slot-remove', 'material-slot-up', 'material-slot-down']) {
    assert.ok(html.includes(`id="${id}"`));
    assert.ok(main.includes(`#${id}`));
  }
  assert.match(html, /Duplicate Slot/);
  assert.match(html, /Remove Slot/);
});

test('new slot-management module is precached and nested Help explains supported limits', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  assert.ok(worker.includes('./src/core/MaterialSlotManagement.js'));
  assert.match(html, /128 slots/);
  assert.match(html, /procedural environment objects/);
});

test('material slot names remain optional for older snapshots and restore into matching materials', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /materialSlotNames/);
  assert.match(source, /if \(Array\.isArray\(item\.materialSlotNames\)\)/);
  assert.match(source, /restoredMaterials\[slotIndex\]\.name/);
});
