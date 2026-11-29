import test from 'node:test';
import assert from 'node:assert/strict';
import { SceneExplorer } from '../src/ui/SceneExplorer.js';

function makeExplorer({ isAdditive = () => false } = {}) {
  const tree = {
    addEventListener(type, handler) { if (type === 'click') this.clickHandler = handler; },
    contains() { return true; }
  };
  const root = { querySelector: selector => selector === '#scene-explorer-tree' ? tree : null };
  const scene = { objects: [{ name: 'Cube' }] };
  const calls = [];
  const explorer = new SceneExplorer(root, {
    getDocument: () => scene,
    dispatch: (name, payload) => calls.push({ name, payload }),
    isAdditive
  });
  return { explorer, scene, calls, tree };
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
