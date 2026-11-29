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
  const root = { querySelector: selector => selector === '#scene-explorer-tree' ? tree : selector === '#scene-explorer-reveal-all' ? revealButton : null };
  const scene = { objects: [{ name: 'Cube', visible: true }] };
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

test('Scene Explorer Show Hidden control dispatches the scene-wide reveal command', () => {
  const { revealButton, calls } = makeExplorer();
  assert.equal(typeof revealButton.clickHandler, 'function');
  revealButton.clickHandler();
  assert.deepEqual(calls, [{ name: 'object.reveal_all', payload: {} }]);
});
