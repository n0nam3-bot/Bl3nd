import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, handoff] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'),
  read('../index.html'), read('../HANDOFF.md')
]);

test('environment material settings are per object and only enable on generated texture materials', () => {
  assert.match(scene, /texture: Boolean\(mesh\.userData\.bl3ndSurfacePattern\)/);
  assert.match(scene, /textureScale: normalizeEnvironmentTextureScale\(mesh\.userData\.bl3ndTextureScale, 1\)/);
  assert.match(scene, /const textureScaleChanged = next\.textureScale !== current\.textureScale/);
  assert.match(scene, /if \(textureScaleChanged\) this\.updateMesh\(mesh\)/);
  assert.match(scene, /item\.normalScale\?\.set\?\.\(next\.detailStrength, next\.detailStrength\)/);
});

test('texture settings survive edit rebuilds, duplication, separation and scene restore', () => {
  assert.match(scene, /textureScale: mesh\.userData\.bl3ndTextureScale \|\| 1/);
  assert.match(scene, /textureScale: source\.userData\.bl3ndTextureScale \|\| 1/);
  assert.match(scene, /separated\.userData\.bl3ndTextureScale = normalizeEnvironmentTextureScale\(source\.userData\.bl3ndTextureScale, 1\)/);
  assert.ok(scene.includes('materialSettings,\n        materialSlotSettings: readMaterialSlotSettingsList(mesh.material),'));
  assert.match(scene, /materialSlotSettings: readMaterialSlotSettingsList\(mesh\.material\)/);
  assert.match(scene, /scale: materialSettings\.textureScale/);
  assert.match(scene, /!restoredTreeKind && !restoredFlowerKind && \(item\.surfacePattern \|\| \['ground', 'water', 'structure', 'rock'\]\.includes\(item\.environmentType\)\)/);
  assert.match(scene, /mesh\.userData\.bl3ndTextureScale = normalizeEnvironmentTextureScale\(materialSettings\.textureScale, 1\)/);
  assert.match(scene, /createEnvironmentMaterial\(THREE, surfacePattern, \{ \.\.\.materialSettings/);
  assert.match(scene, /createTreeMaterials\(THREE, restoredTreeKind, item\.treeMaterialColors \|\| \{\}, materialSettings\)/);
});

test('Scene controls commit texture scale and detail strength through the existing material command', () => {
  assert.match(html, /id="material-texture-scale"[^>]*min="0\.25" max="8"/);
  assert.match(html, /id="material-detail-strength"[^>]*min="0" max="2"/);
  assert.match(main, /textureScale: \$\('#material-texture-scale-value'\)/);
  assert.match(main, /detailStrength: \$\('#material-detail-strength-value'\)/);
  assert.match(main, /run\('object\.set_texture_scale', \{ textureScale: value \}\)/);
  assert.match(main, /run\('object\.set_material_slot', \{ settings: current, slotIndex: activeMaterialSlotIndex \}\)/);
  assert.match(handoff, /Texture Scale/);
  assert.match(handoff, /Detail Strength/);
});
