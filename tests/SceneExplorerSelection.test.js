import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { selectSceneExplorerElement } from '../src/core/SceneExplorerSelection.js';

function makeCube() {
  const hem = new HalfEdgeMesh([
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
  ], [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]);
  return { name: 'Cube', userData: { hem } };
}

function makeScene(objects, mode = 'object', activeObject = null) {
  return {
    objects, mode, activeObject, selectionMode: 'face',
    setActive(object) { this.activeObject = object; },
    setMode(mode) { this.mode = mode === 'edit' ? 'edit' : 'object'; }
  };
}

test('selecting a vertex from Object Mode activates its mesh and enters Vertex Select', () => {
  const object = makeCube();
  const scene = makeScene([object]);
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'vertex', elementId: 6 }), true);
  assert.equal(scene.activeObject, object);
  assert.equal(scene.mode, 'edit');
  assert.equal(scene.selectionMode, 'vertex');
  assert.equal(object.userData.hem.selectionMode, 'vertex');
  assert.deepEqual([...object.userData.hem.vertexSelection], [6]);
});

test('selecting an edge switches to Edge Select and selects only the requested edge', () => {
  const object = makeCube();
  const scene = makeScene([object], 'edit', object);
  const edgeId = object.userData.hem.edges.find(edge => edge.vertices.includes(0) && edge.vertices.includes(1)).id;
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'edge', elementId: edgeId }), true);
  assert.equal(scene.selectionMode, 'edge');
  assert.equal(object.userData.hem.selectionMode, 'edge');
  assert.deepEqual([...object.userData.hem.edgeSelection], [edgeId]);
  assert.equal(object.userData.hem.vertexSelection.size, 0);
  assert.equal(object.userData.hem.faceSelection.size, 0);
});

test('selecting another row changes modes and Shift/Add toggles within that mode', () => {
  const object = makeCube();
  const scene = makeScene([object], 'edit', object);
  const hem = object.userData.hem;
  hem.setSelectionMode('vertex');
  hem.selectVertex(0);
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'vertex', elementId: 7, additive: true }), true);
  assert.deepEqual([...hem.vertexSelection].sort((a, b) => a - b), [0, 7]);
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'vertex', elementId: 0, additive: true }), true);
  assert.deepEqual([...hem.vertexSelection], [7]);
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'face', elementId: 2 }), true);
  assert.equal(scene.selectionMode, 'face');
  assert.deepEqual([...hem.faceSelection], [2]);
});

test('selecting an element on another object activates that object and clears the prior object cage selection', () => {
  const first = makeCube(), second = makeCube();
  const scene = makeScene([first, second], 'edit', first);
  first.userData.hem.setSelectionMode('vertex');
  first.userData.hem.selectVertex(2);
  second.userData.hem.setSelectionMode('edge');
  const secondEdge = second.userData.hem.edges[3].id;
  assert.equal(selectSceneExplorerElement(scene, { object: second, elementMode: 'edge', elementId: secondEdge }), true);
  assert.equal(scene.activeObject, second);
  assert.equal(scene.mode, 'edit');
  assert.deepEqual([...second.userData.hem.edgeSelection], [secondEdge]);
});

test('invalid row targets and element IDs are rejected without changing scene state', () => {
  const object = makeCube(), other = makeCube();
  const scene = makeScene([object], 'object');
  const before = {
    mode: scene.mode,
    activeObject: scene.activeObject,
    selectionMode: scene.selectionMode,
    vertexSelection: [...object.userData.hem.vertexSelection]
  };
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'vertex', elementId: 99 }), false);
  assert.equal(selectSceneExplorerElement(scene, { object: other, elementMode: 'edge', elementId: 0 }), false);
  assert.equal(selectSceneExplorerElement(scene, { object, elementMode: 'halfedge', elementId: 0 }), false);
  assert.deepEqual({
    mode: scene.mode,
    activeObject: scene.activeObject,
    selectionMode: scene.selectionMode,
    vertexSelection: [...object.userData.hem.vertexSelection]
  }, before);
});
