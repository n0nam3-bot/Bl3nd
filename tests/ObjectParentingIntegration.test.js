import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildSceneExplorerRows } from '../src/core/SceneExplorerModel.js';
import { setSceneObjectVisible } from '../src/core/ObjectVisibility.js';
import { resolveObjectSelection, resolveRestoredObjectSelection } from '../src/core/ObjectSelection.js';
import { isObjectHierarchyVisible, normalizeObjectParentIndices } from '../src/core/ObjectParenting.js';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [scene, transform, viewport, visibility, explorer, main, html, worker, separation, multiEdit, selectionOps, handoff, browser] = await Promise.all([
  read('src/core/SceneDocument.js'), read('src/operators/ModalTransform.js'), read('src/ui/Viewport.js'),
  read('src/core/ObjectVisibility.js'), read('src/ui/SceneExplorer.js'), read('src/main.js'), read('index.html'),
  read('sw.js'), read('src/core/MultiObjectSeparation.js'), read('src/core/MultiObjectEditMode.js'),
  read('src/operators/SelectionOperators.js'), read('HANDOFF.md'), read('tests/BROWSER_REGRESSION.md')
]);

function mesh(name, parent = null) {
  return { name, parent, visible: true, userData: { hem: { positions: [], faces: [] } } };
}

test('Object Mode selection and restore reject child meshes hidden by an ancestor', () => {
  const parent = mesh('Parent');
  const child = mesh('Child', parent);
  parent.visible = false;
  assert.deepEqual(resolveObjectSelection({ objects: [parent, child], selectedObjects: [], activeObject: null, mesh: child }), {
    selectedObjects: [], activeObject: null
  });
  assert.deepEqual(resolveRestoredObjectSelection({ objects: [parent, child], selectedIndices: [1], activeIndex: 1 }), {
    selectedObjects: [], activeObject: null
  });
  assert.deepEqual(resolveObjectSelection({ objects: [parent, child], selectedObjects: [], activeObject: null, action: 'select_all' }), {
    selectedObjects: [], activeObject: null
  });
});

test('hiding an object removes its complete descendant subtree from Object/Edit Mode selection', () => {
  const parent = mesh('Parent');
  const child = mesh('Child', parent);
  const grandchild = mesh('Grandchild', child);
  const sibling = mesh('Sibling');
  const scene = {
    objects: [parent, child, grandchild, sibling],
    activeObject: child,
    selectedObjects: new Set([parent, child, grandchild, sibling]),
    mode: 'edit',
    setMode(mode) { this.mode = mode; },
    syncObjectSelectionAppearance() { this.synced = true; }
  };
  assert.equal(setSceneObjectVisible(scene, parent, false), true);
  assert.deepEqual([...scene.selectedObjects], [sibling]);
  assert.equal(scene.activeObject, sibling);
  assert.equal(scene.mode, 'object');
  assert.equal(isObjectHierarchyVisible(child), false);
  assert.equal(scene.synced, true);
});

test('Scene Explorer exposes parent labels and depth indentation and does not expand invisible descendants', () => {
  const parent = mesh('Parent');
  const child = mesh('Child', parent);
  const rows = buildSceneExplorerRows({ objects: [parent, child] });
  assert.equal(rows.find(row => row.name === 'Parent').parentDepth, 0);
  assert.equal(rows.find(row => row.name === 'Child').parentName, 'Parent');
  assert.equal(rows.find(row => row.name === 'Child').parentDepth, 1);
  parent.visible = false;
  const hiddenRows = buildSceneExplorerRows({ objects: [parent, child], expandedObjects: new Set([parent, child]) });
  assert.equal(hiddenRows.find(row => row.name === 'Child').visible, false);
  assert.equal(hiddenRows.some(row => row.object === child && row.kind === 'vertices'), false);
});

test('scene document stores parent indices and restores the actual Three.js hierarchy before swapping scenes', () => {
  assert.match(scene, /parentIndex:\s*this\.objects\.includes\(mesh\.parent\)\s*\?\s*this\.objects\.indexOf\(mesh\.parent\)\s*:\s*-1/);
  assert.match(scene, /normalizeObjectParentIndices\(Array\.isArray\(data\.objects\) \? data\.objects : \[\]\)/);
  assert.match(scene, /stagedObjects\[parentIndex\]\.add\(stagedObjects\[index\]\)/);
  assert.match(scene, /objectParents:\s*new Map\(this\.objects\.map\(object => \[object, object\.parent\]\)\)/);
  assert.match(scene, /const parent = previousState\.objectParents\.get\(mesh\)/);
  assert.match(scene, /parent\.add\(mesh\)/);
});

test('Parent and Clear Parent preflight all selected roots before preserving world transforms with Object3D.attach', () => {
  const parentMethod = scene.match(/parentSelectedToActive\(\)\s*\{[\s\S]*?\n  \}/)?.[0] || '';
  const clearMethod = scene.match(/clearSelectedParent\(\)\s*\{[\s\S]*?\n  \}/)?.[0] || '';
  assert.match(parentMethod, /getWorldPreservingLocalTransform/);
  assert.match(parentMethod, /roots\.some\(object => isObjectAncestor\(object, parent\)\)/);
  assert.match(parentMethod, /parent\.attach\(plan\.object\)/);
  assert.match(parentMethod, /Parent operation was rolled back/);
  assert.match(clearMethod, /getWorldPreservingLocalTransform/);
  assert.match(clearMethod, /this\.content\.attach\(plan\.object\)/);
  assert.match(clearMethod, /Clear Parent was rolled back/);
});

test('Object deletion preserves surviving descendants under the closest remaining ancestor', () => {
  const deletion = scene.match(/deleteActiveObject\(\)\s*\{[\s\S]*?\n  \}/)?.[0] || '';
  assert.match(deletion, /targetSet\.has\(mesh\.parent\)/);
  assert.match(deletion, /getWorldPreservingLocalTransform\(mesh, destination\)/);
  assert.match(deletion, /plan\.destination\.attach\(plan\.mesh\)/);
  assert.match(deletion, /mesh\.removeFromParent\(\)/);
});

test('duplicating parent and child together reproduces the hierarchy while a child-only copy retains its source parent', () => {
  const duplicate = scene.match(/duplicateSelectedObjects\(\)\s*\{[\s\S]*?\n  \}/)?.[0] || '';
  assert.match(duplicate, /const duplicateBySource = new Map\(sources\.map\(\(source, index\) => \[source, duplicates\[index\]\]\)\)/);
  assert.match(duplicate, /duplicateBySource\.get\(source\.parent\)/);
  assert.match(duplicate, /this\.objects\.includes\(source\.parent\) \? source\.parent : this\.content/);
});

test('Object Mode multi-transform resolves parent before descendant and applies selected scale only once', () => {
  assert.match(transform, /depth:\s*getSceneObjectDepth\(object, this\.document\.objects\)/);
  assert.match(transform, /\.sort\(\(a, b\) => a\.depth - b\.depth\)/);
  assert.match(transform, /selectedTransformObjects\.has\(parent\)/);
  assert.match(transform, /if \(!inheritsSelectedScale\)/);
});

test('viewport picking and element-region selection respect inherited parent visibility', () => {
  assert.match(viewport, /isViewportObjectVisible\(object\)/);
  assert.match(viewport, /getVisibleSceneMeshes\(\{ selectableOnly = false \} = \{\}\)/);
  assert.match(viewport, /intersectObjects\(pickableObjects, false\)/);
  assert.match(selectionOps, /isObjectHierarchyVisible\(mesh\)/);
  assert.match(multiEdit, /isObjectHierarchyVisible/);
});

test('direct Outliner Parent/Clear Parent actions are CommandBus transactions with nested Help', () => {
  assert.match(html, /id="scene-explorer-parent-objects"/);
  assert.match(html, /id="scene-explorer-clear-parent"/);
  assert.match(explorer, /object\.parent_to_active/);
  assert.match(explorer, /object\.clear_parent/);
  assert.match(main, /commandBus\.register\('object\.parent_to_active'/);
  assert.match(main, /commandBus\.register\('object\.clear_parent'/);
  assert.match(html, /<summary>Object Parenting<\/summary>/);
  assert.match(main, /Finish or cancel the active operation before changing object parenting/);
});

test('Separate Selection inherits the source parent and the offline shell precaches parenting support', () => {
  assert.match(separation, /document\.objects\.includes\(record\.source\.parent\) \? record\.source\.parent : document\.content/);
  assert.match(worker, /'\.\/src\/core\/ObjectParenting\.js'/);
  assert.match(handoff, /v0\.1\.273 — Object Parenting/);
  assert.match(browser, /v0\.1\.273 — Object Parenting/);
  assert.deepEqual(normalizeObjectParentIndices([{ parentIndex: -1 }, { parentIndex: 0 }]), [-1, 0]);
});

test('hidden ancestors suspend child Water/Wind preview, Local View inclusion and selection-lock fallback', async () => {
  const [water, wind, localView, locks, ground, documentSource] = await Promise.all([
    read('src/core/WaterObject.js'), read('src/core/VegetationWind.js'), read('src/core/LocalViewState.js'),
    read('src/core/ObjectSelectionLock.js'), read('src/core/GroundObject.js'), read('src/core/SceneDocument.js')
  ]);
  assert.match(water, /!isObjectHierarchyVisible\(mesh\)/);
  assert.match(wind, /!isObjectHierarchyVisible\(mesh\)/);
  assert.match(localView, /sceneSet\.has\(object\) && isObjectHierarchyVisible\(object\)/);
  assert.match(locks, /isObjectHierarchyVisible\(candidate\)/);
  assert.match(ground, /isObjectHierarchyVisible\(ground\)/);
  assert.match(documentSource, /targets\.every\(mesh => this\.objects\.includes\(mesh\) && isObjectHierarchyVisible\(mesh\)\)/);
});

test('Object parenting and release markers are present in the 0.1.273 handoff', () => {
  assert.match(handoff, /Parent selected objects to the active object/);
  assert.match(handoff, /parentIndex/);
  assert.match(html, /APP_RELEASE = '0\.1\.276'/);
  assert.match(worker, /'0\.1\.276'/);
  assert.match(main, /object\.parent_to_active/);
});
