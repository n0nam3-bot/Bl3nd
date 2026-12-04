import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, labels, handoff] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../src/core/HistoryLabel.js'), read('../HANDOFF.md')
]);

test('SceneDocument imports every material-slot helper it calls', () => {
  const imports = scene.match(/^import \{([^}]+)\} from ['\"]\.\/MaterialSettings\.js['\"];$/m);
  assert.ok(imports, 'SceneDocument must import its material settings helpers');
  const names = new Set(imports[1].split(',').map(name => name.trim()));
  for (const required of ['applyMaterialSettings', 'applyMaterialSlotSettings', 'inspectMaterialCapabilities', 'materialTargets', 'normalizeMaterialSettings', 'readMaterialSlotSettings', 'readMaterialSlotSettingsList']) {
    assert.ok(names.has(required), `Missing MaterialSettings import: ${required}`);
  }
});

test('SceneDocument names tree slots and reads one selected slot at a time', () => {
  assert.match(scene, /getMaterialSlotLabels\(mesh = this\.activeObject\)/);
  assert.match(scene, /return \['Bark', 'Foliage', 'Foliage Accent'\]\.slice/);
  assert.match(scene, /getMaterialSettings\(mesh = this\.activeObject, slotIndex = 0\)/);
  assert.match(scene, /readMaterialSlotSettings\(mesh\.material, index\)/);
  assert.match(scene, /getMaterialCapabilities\(mesh = this\.activeObject, slotIndex = 0\)/);
});

test('material slot values are stored per slot and reapplied during scene restore', () => {
  assert.match(scene, /materialSlotSettings: readMaterialSlotSettingsList\(mesh\.material\)/);
  assert.match(scene, /if \(Array\.isArray\(item\.materialSlotSettings\)\)/);
  assert.match(scene, /applyMaterialSlotSettings\(material, slotIndex, slotSettings, materialSettings\)/);
  assert.match(scene, /setMaterialSlotSettings\(settings, slotIndex, mesh = this\.activeObject\)/);
});

test('slot editing and object-wide texture scale use separate undoable commands', () => {
  assert.match(main, /commandBus\.register\('object\.set_material_slot'/);
  assert.match(main, /commandBus\.register\('object\.set_texture_scale'/);
  assert.match(main, /run\('object\.set_material_slot', \{ settings: current, slotIndex: activeMaterialSlotIndex \}\)/);
  assert.match(main, /run\('object\.set_texture_scale', \{ textureScale: value \}\)/);
  assert.match(labels, /'object\.set_material_slot': 'Adjust Material Slot'/);
  assert.match(labels, /'object\.set_texture_scale': 'Adjust Texture Scale'/);
});

test('Scene exposes a direct slot selector while retaining shared object UV scale', () => {
  assert.match(html, /id="material-slot"/);
  assert.match(html, /Material Slot<select id="material-slot"/);
  assert.match(html, /Texture Scale/);
  assert.match(main, /materialSlotSelect\.hidden = materialSlotLabels\.length <= 1/);
  assert.match(main, /Texture Scale changes UV repetition across the whole object/);
  assert.match(handoff, /independent material-slot editing/);
});
