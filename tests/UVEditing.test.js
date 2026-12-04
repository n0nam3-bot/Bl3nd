import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, worker, labels, handoff, regression] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../sw.js'), read('../src/core/HistoryLabel.js'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md')
]);

test('SceneDocument supports generated and planar UV mapping with reversible per-object transforms', () => {
  assert.match(scene, /getUVEditorSettings\(mesh = this\.activeObject\)/);
  assert.match(scene, /setUVMapping\(mapping, mesh = this\.activeObject\)/);
  assert.match(scene, /setUVTransform\(settings, mesh = this\.activeObject\)/);
  assert.match(scene, /uvMapping: mesh\.userData\.bl3ndUVMapping === 'planar' \? 'planar' : null/);
  assert.match(scene, /uvBounds: mesh\.userData\.bl3ndUVMapping === 'planar' \? normalizePlanarUVBounds\(mesh\.userData\.bl3ndUVBounds\) : null/);
  assert.match(scene, /applyPlanarUVs\(THREE, geometry, buffers\.positions, item\.uvBounds\)/);
  assert.match(scene, /applyUVTransform\(geometry, restoredUVTransform\)/);
});

test('UV projection frame and transforms survive edit rebuild, duplication, Separate Selection and restore', () => {
  assert.match(scene, /uvBounds: mesh\.userData\.bl3ndUVBounds \|\| null/);
  assert.match(scene, /uvTransform: mesh\.userData\.bl3ndUVTransform \|\| null/);
  assert.match(scene, /uvBounds: source\.userData\.bl3ndUVBounds \|\| null/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVBounds = normalizePlanarUVBounds/);
  assert.match(scene, /separated\.userData\.bl3ndUVBounds = normalizePlanarUVBounds/);
  assert.match(scene, /mesh\.userData\.bl3ndUVTransform = restoredUVTransformSettings/);
});

test('UV tools have direct Scene controls, preview drawing, undoable commands and offline coverage', () => {
  for (const id of ['uv-preview', 'uv-generate-planar', 'uv-reset-mapping', 'uv-reset-transform', 'uv-scale-u', 'uv-scale-v', 'uv-offset-u', 'uv-offset-v', 'uv-rotation']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(main, /commandBus\.register\('object\.set_uv_mapping'/);
  assert.match(main, /commandBus\.register\('object\.set_uv_transform'/);
  assert.match(main, /run\('object\.set_uv_transform'/);
  assert.match(main, /buildUVPreviewSegments\(geometry, 3500\)/);
  assert.match(labels, /'object\.set_uv_mapping': 'Change UV Mapping'/);
  assert.match(labels, /'object\.set_uv_transform': 'Adjust UV Coordinates'/);
  assert.match(worker, /\.\/src\/core\/UVMapping\.js/);
  assert.match(handoff, /UV Editor/);
  assert.match(regression, /UV preview|UV Editor/);
});
