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
  const root = { querySelector: selector => selector === '#scene-explorer-tree' ? tree :
    selector === '#scene-explorer-reveal-all' ? revealButton :
    selector === '#scene-explorer-object-actions' ? selectionActions : selectionButtons[selector] || null };
  const scene = { mode: 'object', objects: [{ name: 'Cube', visible: true }], cameras: [{ name: 'Camera', fov: 48, userData: {} }], activeCamera: null };
  const calls = [];
  const explorer = new SceneExplorer(root, {
    getDocument: () => scene,
    dispatch: (name, payload) => calls.push({ name, payload }),
    isAdditive
  });
  return { explorer, scene, calls, tree, revealButton };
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


test('Scene Explorer camera selection stays separate from mesh selection and guide visibility toggles independently', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  camera.userData.bl3ndCameraGuideVisible = true;
  clickAction(explorer, 'select-camera', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-visibility', { cameraIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), ['scene.camera.select', 'scene.camera.set_guide_visibility']);
  assert.equal(calls[0].payload.camera, camera);
  assert.equal(calls[1].payload.camera, camera);
  assert.equal(calls[1].payload.visible, false);
  assert.equal(scene.objects[0].name, 'Cube', 'camera actions do not replace mesh selection state');
});

test('Scene Explorer camera row exposes compact circle visibility beside Rename and Lock', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Camera.001', fov: 52, active: true, locked: false, visible: true
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const rename = row.children.find(child => child.dataset.explorerAction === 'rename-camera');
  const lock = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-lock');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-visibility');
  assert.ok(select);
  assert.ok(rename);
  assert.ok(lock);
  assert.equal(rename.attributes['aria-label'], 'Rename Camera.001');
  assert.equal(lock.attributes['aria-pressed'], 'false');
  assert.match(lock.innerHTML, /fill="none"/);
  assert.equal(select.attributes['aria-selected'], 'true');
  assert.equal(select.attributes['aria-label'], 'Camera.001, camera object, active');
  assert.equal(visibility.className, 'scene-explorer-visibility');
  assert.equal(visibility.textContent, '◉');
  assert.equal(visibility.attributes['aria-label'], 'Hide Camera.001 camera guide');
  assert.equal(visibility.attributes['aria-pressed'], 'false');
});

test('hidden camera guide uses the hollow circle but camera remains selectable', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Hidden Camera', fov: 48, active: false, locked: false, visible: false
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-visibility');
  assert.equal(select.disabled, false);
  assert.match(select.className, /is-hidden/);
  assert.match(select.attributes['aria-label'], /camera guide hidden/);
  assert.equal(visibility.textContent, '○');
  assert.equal(visibility.attributes['aria-label'], 'Show Hidden Camera camera guide');
  assert.equal(visibility.attributes['aria-pressed'], 'true');
  assert.match(row.className, /is-hidden/);
});

test('Scene Explorer camera Rename and Lock actions use camera-specific commands', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  clickAction(explorer, 'rename-camera', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-lock', { cameraIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), ['scene.camera.rename', 'scene.camera.set_selection_lock']);
  assert.equal(calls[0].payload.camera, camera);
  assert.equal(calls[1].payload.camera, camera);
  assert.equal(calls[1].payload.locked, true);
});

test('Scene Explorer camera row exposes direct Delete beside Select, Rename, Lock and visibility', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Camera.001', fov: 48, active: false, locked: false
  }));
  const actions = row.children.map(child => child.dataset.explorerAction);
  assert.deepEqual(actions, ['select-camera', 'rename-camera', 'toggle-camera-lock', 'toggle-camera-visibility', 'delete-camera']);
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

test('locked camera rows cannot be selected but can toggle guide visibility and unlock', () => {
  const { explorer, scene, calls } = makeExplorer();
  const camera = scene.cameras[0];
  camera.userData.selectionLocked = true;
  clickAction(explorer, 'select-camera', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-visibility', { cameraIndex: '0' });
  clickAction(explorer, 'toggle-camera-lock', { cameraIndex: '0' });
  assert.deepEqual(calls.map(call => call.name), ['scene.camera.set_guide_visibility', 'scene.camera.set_selection_lock']);
  assert.equal(calls[0].payload.camera, camera);
  assert.equal(calls[0].payload.visible, false);
  assert.equal(calls[1].payload.locked, false);
});

test('Scene Explorer locked camera row is disabled and uses the filled lock glyph', () => {
  const { explorer } = makeExplorer();
  const row = withFakeDocument(() => explorer.makeCameraRow({
    kind: 'camera', cameraIndex: 0, name: 'Locked Camera', fov: 48, active: false, locked: true
  }));
  const select = row.children.find(child => child.dataset.explorerAction === 'select-camera');
  const lock = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-lock');
  const visibility = row.children.find(child => child.dataset.explorerAction === 'toggle-camera-visibility');
  const remove = row.children.find(child => child.dataset.explorerAction === 'delete-camera');
  assert.equal(select.disabled, true);
  assert.match(select.attributes['aria-label'], /selection locked/);
  assert.equal(lock.attributes['aria-pressed'], 'true');
  assert.match(lock.innerHTML, /<rect[^>]+fill="currentColor"/);
  assert.equal(visibility.disabled, undefined);
  assert.equal(remove.disabled, undefined, 'an explicit Delete action remains available on locked rows');
});
