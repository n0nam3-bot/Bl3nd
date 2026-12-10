import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneExplorer } from '../src/ui/SceneExplorer.js';

function makeExplorer({ isAdditive = () => false } = {}) {
  const tree = {
    addEventListener(type, handler) { if (type === 'click') this.clickHandler = handler; },
    contains() { return true; }
  };
  const revealButton = {
    hidden: false, attributes: {},
    addEventListener(type, handler) { if (type === 'click') this.clickHandler = handler; },
    setAttribute(name, value) { this.attributes[name] = value; }
  };
  const selectionButtons = Object.fromEntries([
    '#scene-explorer-select-all-objects',
    '#scene-explorer-invert-object-selection',
    '#scene-explorer-deselect-objects'
  ].map(selector => [selector, { addEventListener(type, handler) { if (type === 'click') this.clickHandler = handler; } }]));
  const selectionActions = { hidden: false };
  const addCollectionButton = { hidden: false, addEventListener(type, handler) { if (type === 'click') this.clickHandler = handler; } };
  const root = { querySelector: selector => selector === '#scene-explorer-add-collection' ? addCollectionButton : selector === '#scene-explorer-tree' ? tree :
    selector === '#scene-explorer-reveal-all' ? revealButton :
    selector === '#scene-explorer-object-actions' ? selectionActions : selectionButtons[selector] || null };
  const scene = { mode: 'object', collections: [{ id: 'collection-1', name: 'Collection' }], activeCollectionId: 'collection-1', objects: [{ name: 'Cube', visible: true, userData: {} }], selectedObjects: new Set(), cameras: [{ name: 'Camera', fov: 48, userData: {} }], activeCamera: null, lights: [], activeLight: null };
  const calls = [];
  let viewingCamera = null;
  const explorer = new SceneExplorer(root, {
    getDocument: () => scene,
    getViewingCamera: () => viewingCamera,
    dispatch: (name, payload) => calls.push({ name, payload }),
    isAdditive
  });
  return { explorer, scene, calls, tree, revealButton, addCollectionButton, setViewingCamera: camera => { viewingCamera = camera; } };
}

function clickAction(explorer, action, data = {}, shiftKey = false) {
  const button = { dataset: { explorerAction: action, objectIndex: '0', ...data } };
  explorer.onTreeClick({ target: { closest: () => button }, shiftKey });
}

test('Scene Explorer rows dispatch individual vertex, edge and face selection commands', () => {
  const { explorer, scene, calls } = makeExplorer();
  clickAction(explorer, 'select-vertex', { vertexId: '6' });
  clickAction(explorer, 'select-edge', { edgeId: '3' });
  clickAction(explorer, 'select-face', { faceId: '2' });
  assert.deepEqual(calls.map(call => call.name), [
    'explorer.select_vertex', 'explorer.select_edge', 'explorer.select_face'
  ]);
  assert.deepEqual(calls.map(call => call.payload.elementId), [6, 3, 2]);
  assert.ok(calls.every(call => call.payload.object === scene.objects[0]));
});

test('Scene Explorer row selection reuses Shift and touch Add to Selection', () => {
  const { explorer, calls } = makeExplorer({ isAdditive: kind => kind === 'edge' });
  clickAction(explorer, 'select-vertex', { vertexId: '1' }, true);
  clickAction(explorer, 'select-edge', { edgeId: '4' });
  clickAction(explorer, 'select-face', { faceId: '5' });
  assert.deepEqual(calls.map(call => call.payload.additive), [true, true, false]);
});

test('Scene Explorer ignores malformed element row IDs', () => {
  const { explorer, calls } = makeExplorer();
  clickAction(explorer, 'select-edge', { edgeId: 'not-a-number' });
  clickAction(explorer, 'select-vertex', { vertexId: '-1' });
  assert.equal(calls.length, 0);
});


test('Scene Explorer visibility rows dispatch reversible show/hide state', () => {
  const { explorer, scene, calls } = makeExplorer();
  clickAction(explorer, 'toggle-visibility');
  assert.equal(calls[0].name, 'explorer.toggle_visibility');
  assert.equal(calls[0].payload.object, scene.objects[0]);
  assert.equal(calls[0].payload.visible, false);

  scene.objects[0].visible = false;
  clickAction(explorer, 'toggle-visibility');
  assert.equal(calls[1].payload.visible, true);
});

test('Scene Explorer object lock control dispatches per-object selection-lock changes', () => {
  const { explorer, scene, calls } = makeExplorer();
  clickAction(explorer, 'toggle-selection-lock');
  assert.equal(calls[0].name, 'object.set_selection_lock');
  assert.equal(calls[0].payload.object, scene.objects[0]);
  assert.equal(calls[0].payload.locked, true);
  scene.objects[0].userData = { selectionLocked:true };
  clickAction(explorer, 'toggle-selection-lock');
  assert.equal(calls[1].payload.locked, false);
});

test('Scene Explorer lock button is accessible and locked rows cannot be selected', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeObjectRow({
    kind:'object', objectIndex:0, name:'Locked Cube', visible:true, locked:true,
    active:false, selected:false, expanded:false, vertexCount:8, edgeCount:12, faceCount:6
  }));
  const select = row.children.find(child=>child.dataset.explorerAction==='select-object');
  const lock = row.children.find(child=>child.dataset.explorerAction==='toggle-selection-lock');
  assert.equal(select.disabled,true);
  assert.match(select.attributes['aria-label'],/selection locked/);
  assert.match(lock.innerHTML, /<svg class="scene-explorer-lock-icon"/);
  assert.match(lock.innerHTML, /fill="currentColor"/);
  assert.match(lock.innerHTML, /<rect[^>]+fill="currentColor"/);
  assert.equal(lock.attributes['aria-pressed'],'true');
});

test('Scene Explorer draws the unlocked lock as an outline only', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeObjectRow({
    kind:'object', objectIndex:0, name:'Cube', visible:true, locked:false,
    active:true, selected:true, expanded:false, vertexCount:8, edgeCount:12, faceCount:6
  }));
  const lock = row.children.find(child=>child.dataset.explorerAction==='toggle-selection-lock');
  assert.match(lock.innerHTML, /fill="none"/);
  assert.match(lock.innerHTML, /stroke="currentColor"/);
  assert.doesNotMatch(lock.innerHTML, /fill="currentColor"/);
  assert.equal(lock.attributes['aria-pressed'],'false');
});

test('Scene Explorer hides row lock controls outside Object Mode', () => {
  const { explorer, scene } = makeExplorer();
  scene.mode='edit';
  const row=withFakeDocument(()=>explorer.makeObjectRow({
    kind:'object',objectIndex:0,name:'Cube',visible:true,locked:false,active:true,selected:true,expanded:true,
    vertexCount:8,edgeCount:12,faceCount:6
  }));
  assert.equal(row.children.some(child=>child.dataset.explorerAction==='toggle-selection-lock'),false);
});

test('Scene Explorer Show Hidden control dispatches the scene-wide reveal command', () => {
  const { revealButton, calls } = makeExplorer();
  assert.equal(typeof revealButton.clickHandler, 'function');
  revealButton.clickHandler();
  assert.deepEqual(calls, [{ name: 'object.reveal_all', payload: {} }]);
});

test('Scene Explorer provides All, Invert and None Object Mode selection actions', () => {
  const { explorer, calls } = makeExplorer();
  explorer.selectAllObjectsButton.clickHandler();
  explorer.invertObjectSelectionButton.clickHandler();
  explorer.deselectObjectsButton.clickHandler();
  assert.deepEqual(calls.map(call => call.name), [
    'object.select_all', 'object.invert_selection', 'object.deselect_all'
  ]);
});

test('Scene Explorer bulk selection controls hide in Edit Mode and disable redundant actions', () => {
  const { explorer, scene } = makeExplorer();
  scene.selectedObjects = new Set([scene.objects[0]]);
  explorer.refreshObjectSelectionActions(scene);
  assert.equal(explorer.objectSelectionActions.hidden, false);
  assert.equal(explorer.selectAllObjectsButton.disabled, true);
  assert.equal(explorer.invertObjectSelectionButton.disabled, false);
  assert.equal(explorer.deselectObjectsButton.disabled, false);

  scene.mode = 'edit';
  explorer.refreshObjectSelectionActions(scene);
  assert.equal(explorer.objectSelectionActions.hidden, true);
});


function withFakeDocument(run) {
  const previous = globalThis.document;
  globalThis.document = {
    createElement(tagName) {
      return {
        tagName,
        dataset: {},
        attributes: {},
        children: [],
        append(...children) { this.children.push(...children); },
        setAttribute(name, value) { this.attributes[name] = value; }
      };
    }
  };
  try { return run(); }
  finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}

test('Scene Explorer object rows expose an accessible pencil action that renames that exact row', () => {
  const { explorer, scene, calls } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeObjectRow({
    kind: 'object', objectIndex: 0, name: 'Cube', visible: true,
    active: false, selected: false, expanded: false,
    vertexCount: 8, edgeCount: 12, faceCount: 6
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-object');
  assert.ok(select, 'object row should retain its selectable name region');
  const details = select.children.find(child => child.className === 'scene-explorer-object-details');
  assert.ok(details, 'object metadata should be grouped below the object name');
  assert.deepEqual(details.children.map(child => child.textContent), ['Cube', '8V · 12E · 6F']);
  assert.equal(select.title, 'Cube', 'full object name remains available as a tooltip');
  assert.match(select.attributes['aria-label'], /8 vertices, 12 edges, 6 faces/);
  const pencil = row.children.find(child => child.dataset.explorerAction === 'rename-object');
  assert.ok(pencil, 'object row should include a rename button');
  assert.equal(pencil.dataset.objectIndex, '0');
  assert.equal(pencil.attributes['aria-label'], 'Rename Cube');
  clickAction(explorer, 'rename-object');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'object.rename');
  assert.equal(calls[0].payload.object, scene.objects[0]);
  assert.equal(scene.objects[0].name, 'Cube', 'opening rename must not mutate the scene before the command prompt confirms');
});

test('Scene Explorer allows a hidden object row to be renamed without selecting it', () => {
  const { explorer, scene, calls } = makeExplorer();
  scene.objects[0].visible = false;
  const row = withFakeDocument(() => explorer.makeObjectRow({
    kind: 'object', objectIndex: 0, name: 'Hidden Cube', visible: false,
    active: false, selected: false, expanded: false,
    vertexCount: 8, edgeCount: 12, faceCount: 6
  }));
  const pencil = row.children.find(child => child.dataset.explorerAction === 'rename-object');
  assert.ok(pencil);
  assert.equal(pencil.disabled, undefined);
  clickAction(explorer, 'rename-object');
  assert.equal(calls[0].name, 'object.rename');
  assert.equal(calls[0].payload.object, scene.objects[0]);
});

test('Scene Explorer hides the row rename action while in Edit Mode', () => {
  const { explorer, scene } = makeExplorer();
  scene.mode = 'edit';
  const row = withFakeDocument(() => explorer.makeObjectRow({
    kind: 'object', objectIndex: 0, name: 'Cube', visible: true,
    active: true, selected: true, expanded: true,
    vertexCount: 8, edgeCount: 12, faceCount: 6
  }));
  assert.equal(row.children.some(child => child.dataset.explorerAction === 'rename-object'), false);
});


test('Scene Explorer camera selection, Camera View and guide visibility are independent actions', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  camera.userData.bl3ndCameraGuideVisible = true;
  clickAction(explorer, 'select-camera', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-view', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-visibility', { cameraIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), [
    'scene.camera.select', 'view.camera', 'scene.camera.set_guide_visibility'
  ]);
  assert.equal(calls[0].payload.camera, camera);
  assert.equal(calls[1].payload.camera, camera);
  assert.equal(calls[2].payload.camera, camera);
  assert.equal(calls[2].payload.visible, false);
  assert.equal(scene.objects[0].name, 'Cube', 'camera actions do not replace mesh selection state');
});

test('camera view eye sends the row camera to the shared view command', () => {
  const { explorer, scene, calls } = makeExplorer();
  clickAction(explorer, 'toggle-camera-view', { cameraIndex: '0' });
  assert.deepEqual(calls, [{ name: 'view.camera', payload: { camera: scene.cameras[0] } }]);
});

test('Scene Explorer camera row replaces Lock with a closed-eye Camera View action', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Camera.001', fov: 52, active: true, viewing: false, visible: true
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const rename = row.children.find(child => child.dataset.explorerAction === 'rename-camera');
  const view = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-view');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-visibility');
  assert.ok(select);
  assert.ok(rename);
  assert.ok(view);
  assert.equal(row.children.some(child => child.dataset.explorerAction === 'toggle-camera-lock'), false);
  assert.equal(rename.attributes['aria-label'], 'Rename Camera.001');
  assert.equal(select.disabled, undefined, 'camera selection is never lock-disabled');
  assert.equal(select.attributes['aria-selected'], 'true');
  assert.equal(select.attributes['aria-label'], 'Camera.001, camera object, active');
  assert.equal(view.attributes['aria-label'], 'Enter Camera View · Camera.001');
  assert.equal(view.attributes['aria-pressed'], 'false');
  assert.match(view.innerHTML, /scene-explorer-camera-view-icon/);
  assert.match(view.innerHTML, /M1\.8 10\.2/, 'the non-viewing state uses the closed-eye glyph');
  assert.equal(visibility.className, 'scene-explorer-visibility');
  assert.equal(visibility.textContent, '◉');
  assert.equal(visibility.attributes['aria-label'], 'Hide Camera.001 camera guide');
  assert.equal(visibility.attributes['aria-pressed'], 'false');
});

test('active Camera View shows the open eye and exposes an Exit action', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Viewing Camera', fov: 48, active: false, viewing: true, visible: false
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const view = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-view');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-visibility');
  assert.equal(select.disabled, undefined, 'hidden guides do not prevent selection');
  assert.equal(select.attributes['aria-label'], 'Viewing Camera, camera object, currently in Camera View, camera guide hidden');
  assert.equal(view.attributes['aria-label'], 'Exit Camera View · Viewing Camera');
  assert.equal(view.attributes['aria-pressed'], 'true');
  assert.match(view.className, /is-viewing/);
  assert.match(view.innerHTML, /<circle cx="9" cy="9" r="2\.15"/, 'the viewing state uses the open-eye pupil');
  assert.equal(visibility.textContent, '○', 'the frustum visibility control remains independent');
});

test('Scene Explorer camera row exposes direct Delete beside selection, rename and both eye controls', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Camera.001', fov: 48, active: false, viewing: false, visible: true
  }));
  const actions = row.children.map(child => child.dataset.explorerAction);
  assert.deepEqual(actions, ['select-camera', 'rename-camera', 'toggle-camera-view', 'toggle-camera-visibility', 'delete-camera']);
  const remove = row.children.find(child => child.dataset.explorerAction === 'delete-camera');
  assert.equal(remove.textContent, '×');
  assert.equal(remove.attributes['aria-label'], 'Delete Camera.001');
  assert.equal(remove.disabled, undefined);
});

test('camera Delete confirms and removes the exact camera without requiring active selection', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  scene.activeCamera = null;
  const previousConfirm = globalThis.confirm;
  globalThis.confirm = message => message.includes('Camera');
  try { clickAction(explorer, 'delete-camera', { cameraIndex: '0' }); }
  finally {
    if (previousConfirm === undefined) delete globalThis.confirm;
    else globalThis.confirm = previousConfirm;
  }
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'scene.camera.remove');
  assert.equal(calls[0].payload.camera, camera);
});

test('camera Delete cancellation does not dispatch removal', () => {
  const { explorer, calls } = makeExplorer();
  const previousConfirm = globalThis.confirm;
  globalThis.confirm = () => false;
  try { clickAction(explorer, 'delete-camera', { cameraIndex: '0' }); }
  finally {
    if (previousConfirm === undefined) delete globalThis.confirm;
    else globalThis.confirm = previousConfirm;
  }
  assert.equal(calls.length, 0);
});

test('legacy camera lock data no longer blocks selecting or viewing a camera', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  camera.userData.selectionLocked = true;
  clickAction(explorer, 'select-camera', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-view', { cameraIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), ['scene.camera.select', 'view.camera']);
  assert.equal(calls[0].payload.camera, camera);
  assert.equal(calls[1].payload.camera, camera);
});

test('camera row no longer renders a selection Lock control', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Previously Locked Camera', fov: 48, active: false, viewing: false, visible: true
  }));
  assert.equal(row.children.some(child => child.dataset.explorerAction === 'toggle-camera-lock'), false);
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const view = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-view');
  const remove = row.children.find(child => child.dataset.explorerAction === 'delete-camera');
  assert.equal(select.disabled, undefined);
  assert.ok(view);
  assert.equal(remove.disabled, undefined, 'Delete remains available from the camera row');
});


test('Scene Explorer light rows dispatch selection, visibility, rename and confirmed delete for the exact light', () => {
  const { explorer, scene, calls } = makeExplorer();
  const light = { name: 'Key Spot', intensity: 80, visible: true, userData: { bl3ndLightType: 'spot', bl3ndLightVisible: true }, color: { getHexString: () => 'ffffff' } };
  scene.lights = [light];
  clickAction(explorer, 'select-light', { lightIndex: '0' });
  clickAction(explorer, 'toggle-light-visibility', { lightIndex: '0' });
  clickAction(explorer, 'rename-light', { lightIndex: '0' });
  clickAction(explorer, 'delete-light', { lightIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), [
    'scene.light.select', 'scene.light.set_visibility', 'scene.light.rename', 'scene.light.remove'
  ]);
  assert.ok(calls.every(call => call.payload.light === light));
  assert.equal(calls[1].payload.visible, false);
});

test('Scene Explorer light row exposes a large selectable name, direct rename, hide/show and delete controls', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeLightRow({
    kind: 'light', lightIndex: 2, name: 'Softbox', type: 'area', intensity: 4, active: true, visible: false
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-light');
  const rename = row.children.find(child => child.dataset.explorerAction === 'rename-light');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-light-visibility');
  const remove = row.children.find(child => child.dataset.explorerAction === 'delete-light');
  assert.ok(select);
  assert.equal(select.dataset.lightIndex, '2');
  assert.match(select.attributes['aria-label'], /area light, active, hidden/);
  assert.equal(rename.attributes['aria-label'], 'Rename Softbox');
  assert.equal(visibility.textContent, '○');
  assert.equal(visibility.attributes['aria-pressed'], 'true');
  assert.equal(remove.attributes['aria-label'], 'Delete Softbox');
});


test('Scene Explorer Add Collection button dispatches one undoable collection-create action', () => {
  const { addCollectionButton, calls } = makeExplorer();
  assert.equal(typeof addCollectionButton.clickHandler, 'function');
  addCollectionButton.clickHandler();
  assert.deepEqual(calls, [{ name: 'scene.collection.create', payload: {} }]);
});

test('Scene Explorer collection actions route the exact collection record or ID', () => {
  const { explorer, scene, calls } = makeExplorer();
  const collection = scene.collections[0];
  clickAction(explorer, 'select-collection', { collectionId: collection.id });
  clickAction(explorer, 'rename-collection', { collectionId: collection.id });
  clickAction(explorer, 'move-selection-to-collection', { collectionId: collection.id });
  clickAction(explorer, 'delete-collection', { collectionId: collection.id });
  clickAction(explorer, 'create-child-collection', { collectionId: collection.id });
  clickAction(explorer, 'indent-collection', { collectionId: collection.id, parentId: 'parent' });
  clickAction(explorer, 'outdent-collection', { collectionId: collection.id, parentId: '' });
  assert.deepEqual(calls.map(call => call.name), [
    'scene.collection.set_active', 'scene.collection.rename',
    'scene.collection.move_selection', 'scene.collection.delete', 'scene.collection.create',
    'scene.collection.reparent', 'scene.collection.reparent'
  ]);
  assert.equal(calls[0].payload.collectionId, collection.id);
  assert.equal(calls[1].payload.collection, collection);
  assert.equal(calls[2].payload.collectionId, collection.id);
  assert.equal(calls[3].payload.collectionId, collection.id);
  assert.deepEqual(calls[4].payload, { parentId: collection.id });
  assert.deepEqual(calls[5].payload, { collectionId: collection.id, parentId: 'parent' });
  assert.deepEqual(calls[6].payload, { collectionId: collection.id, parentId: null });
});

test('Scene Explorer renders collection counts and disables Move without a selection', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCollectionRow({
    kind: 'collection', collectionId: 'collection-1', name: 'Architecture',
    objectCount: 3, descendantObjectCount: 3, selectedCount: 0, active: true, expanded: true, hasChildren: true, canDelete: true,
  }));
  assert.equal(row.className.includes('is-active'), true);
  const select = row.children.find(child => child.dataset.explorerAction === 'select-collection');
  assert.equal(select.dataset.collectionId, 'collection-1');
  const toggle = row.children.find(child => child.dataset.explorerAction === 'toggle-collection');
  assert.equal(toggle.attributes['aria-expanded'], 'true');
  assert.deepEqual(select.children[1].children.map(child => child.textContent), ['Architecture', '3 DIRECT · 3 TOTAL OBJECTS']);
  const move = row.children.find(child => child.dataset.explorerAction === 'move-selection-to-collection');
  assert.equal(move.disabled, true);
});

test('Scene Explorer hides collection mutation actions in Edit Mode and protects the last collection', () => {
  const { explorer, scene } = makeExplorer();
  scene.mode = 'edit';
  const row = withFakeDocument(() => explorer.makeCollectionRow({
    kind: 'collection', collectionId: 'collection-1', name: 'Collection',
    objectCount: 1, selectedCount: 1, active: true, expanded: true, canDelete: false
  }));
  assert.equal(row.children.some(child => ['rename-collection', 'move-selection-to-collection', 'delete-collection', 'create-child-collection', 'indent-collection', 'outdent-collection'].includes(child.dataset.explorerAction)), false);
});
