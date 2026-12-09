import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sceneDocumentSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const explorerSource = await readFile(new URL('../src/ui/SceneExplorer.js', import.meta.url), 'utf8');
const swSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

test('inactive topology eviction is limited to cold, unselected, non-active supported meshes', () => {
  assert.match(sceneDocumentSource, /mesh === this\.activeObject/);
  assert.match(sceneDocumentSource, /this\.selectedObjects\.has\(mesh\)/);
  assert.match(sceneDocumentSource, /protectedCheck\(mesh\)/);
  assert.match(sceneDocumentSource, /mesh\.userData\?\.evaluatedGeometry/);
  assert.match(sceneDocumentSource, /mesh\.userData\?\.modifiers\?\.length/);
  assert.match(sceneDocumentSource, /isGroundObject\(mesh\)/);
  assert.match(sceneDocumentSource, /isWaterObject\(mesh\)/);
  assert.match(sceneDocumentSource, /this\.mode === 'edit'/);
  assert.match(sceneDocumentSource, /bl3ndColdLoadRequests/);
  assert.match(sceneDocumentSource, /await this\.inactiveMeshStore\.sweep\(existingReferences\)[\s\S]*?for \(const mesh of this\.objects\)/);
  const hydration = sceneDocumentSource.slice(sceneDocumentSource.indexOf('async ensureObjectMeshHot'), sceneDocumentSource.indexOf('async offloadInactiveMeshes'));
  assert.doesNotMatch(hydration, /inactiveMeshStore\.remove\(reference\)/);
  assert.match(hydration, /next serialized sweep/);
});

test('cold topology is rehydrated before edit, viewport element selection and duplicate paths', () => {
  assert.match(mainSource, /await sceneDocument\.ensureObjectMeshHot\(mesh\)/);
  assert.match(mainSource, /name === 'object\.duplicate'[\s\S]*?getSelectedObjects\(\)/);
  assert.match(mainSource, /name === 'mode\.set' && payload\?\.mode === 'edit'/);
  assert.match(mainSource, /await sceneDocument\.ensureObjectMeshHot\(hit\.object\)[\s\S]*?faceIdForTriangle/);
  assert.match(mainSource, /commandBus\.register\('object\.ensure_mesh_hot'/);
});

test('scene snapshots materialize sidecars and omit transient OPFS references', () => {
  assert.match(sceneDocumentSource, /bl3ndColdMeshRef[\s\S]*?inactiveMeshStore\?\.read/);
  assert.match(sceneDocumentSource, /positions: positions|positions,/);
  assert.match(sceneDocumentSource, /delete mesh\.userData\.hem/);
  const snapshotRecord = sceneDocumentSource.slice(sceneDocumentSource.indexOf('objects[index] = {'), sceneDocumentSource.indexOf('objects[index] = {') + 8000);
  assert.doesNotMatch(snapshotRecord, /bl3ndColdMeshRef|bl3ndColdMeshStats/);
});

test('Scene Explorer warms cold objects before expansion and typed element search', () => {
  assert.match(explorerSource, /object\.userData\?\.bl3ndColdMeshRef[\s\S]*?object\.ensure_mesh_hot/);
  assert.match(explorerSource, /warmColdObjectsForElementSearch/);
  assert.match(explorerSource, /manuallyExpandedObjects/);
  assert.match(explorerSource, /onExpansionChange\?\.\(object, this\.isObjectExpanded\(object\)\)/);
});

test('inactive mesh store module is part of the offline app shell', () => {
  assert.match(swSource, /\.\/src\/core\/InactiveMeshStore\.js/);
});
