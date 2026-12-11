import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, explorer, keyboard, html, worker, document, separation, duplicate, joinSource, browser, handoff] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../src/ui/SceneExplorer.js'),
  read('../src/input/KeyboardController.js'), read('../index.html'), read('../sw.js'),
  read('../src/core/CommandBus.js'), read('../src/core/MeshSeparation.js'), read('../src/core/ObjectDuplicate.js'),
  read('../src/core/JoinObjects.js'), read('./BROWSER_REGRESSION.md'), read('../HANDOFF.md')
]);

test('Join Objects uses one ordinary CommandBus undo/autosave transaction', () => {
  assert.match(main, /commandBus\.register\('object\.join'/);
  assert.match(main, /sceneDocument\.joinSelectedObjects\(\)/);
  const command = main.slice(main.indexOf("commandBus.register('object.join'"), main.indexOf("commandBus.register('scene.collection.create'"));
  assert.doesNotMatch(command, /recordUndo\s*:\s*false/);
  assert.match(document, /const before = entry\.recordUndo \? await payload\.document\?\.serialize\?\.\(\) : null/);
  assert.match(document, /undoManager\?\.record/);
  assert.match(scene, /joinSelectedObjects\(\)/);
  assert.match(scene, /faceMaterialIndices/);
  assert.match(scene, /restoreChunked/);
});

test('Join Objects uses a direct Outliner List action and nested Help without browser-reserved shortcuts', () => {
  assert.match(html, /id="scene-explorer-join-objects"[^>]*>Join<\/button>/);
  assert.match(explorer, /#scene-explorer-join-objects/);
  assert.match(explorer, /dispatch\?\.\('object\.join'/);
  assert.doesNotMatch(keyboard, /object\.join/);
  assert.doesNotMatch(html, /Ctrl\+J|Cmd\+J/);
  assert.match(html, /<summary>Join Objects<\/summary>/);
  assert.match(html, /one Undo\/Redo step/);
});

test('joined face-material assignments survive scene snapshots, duplicate and Separate Selection', () => {
  assert.match(scene, /faceMaterialIndices\s*,/);
  assert.match(scene, /bl3ndFaceMaterialIndices = plan\.faceMaterialIndices\.slice\(\)/);
  assert.match(scene, /restoredFaceMaterialIndices/);
  assert.match(scene, /faceMaterialTopologySignature/);
  assert.match(scene, /bl3ndFaceMaterialIndices = source\.userData\.bl3ndFaceMaterialIndices\.slice\(\)/);
  assert.match(scene, /separated\.userData\.bl3ndFaceMaterialIndices = split\.separatedMaterialIndices\.slice\(\)/);
  assert.match(separation, /selectedFaceIds/);
  assert.match(separation, /remainingFaceIds/);
  assert.match(scene, /faceMaterialTopologySignature\(sourceHem\)/);
  assert.match(duplicate, /getDuplicableObjects/);
});

test('Join Objects preflights hierarchy and disposes replaced resources only after commit', () => {
  assert.match(joinSource, /getWorldPreservingLocalTransform\(child, activeObject\)/);
  assert.match(scene, /for \(const childPlan of plan\.childPlans\)/);
  assert.match(scene, /if \(!stillUsed && !joinedMaterials\.includes\(material\)\) dispose\(material\)/);
  assert.match(scene, /oldGeometries/);
  assert.match(scene, /survivors\]\.some\(mesh => mesh\.geometry === geometry\)/);
  assert.match(scene, /Join Objects was rolled back/);
});

test('Join Objects app-shell and browser acceptance cover transform/material/group behavior', () => {
  assert.match(worker, /'\.\/src\/core\/JoinObjects\.js'/);
  assert.match(browser, /Join Objects/);
  assert.match(browser, /world transforms/);
  assert.match(handoff, /v0\.1\.275 — Join Objects/);
  assert.match(handoff, /browser-reserved keyboard shortcut/);
});
