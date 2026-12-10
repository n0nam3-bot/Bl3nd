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

function makeScene(objects, mode = 'object', activeObject = null, selectedObjects = null) {
  return {
    objects, mode, activeObject, selectionMode: 'face',
    selectedObjects: new Set(selectedObjects || (activeObject ? [activeObject] : [])),
    getEditModeMeshes() { return this.objects.filter(object => this.selectedObjects.has(object) && object.visible !== false && object.userData?.hem); },
    setActive(object, options = {}) {
      this.activeObject = object;
      if (!options.preserveSelection) this.selectedObjects = new Set([object]);
    },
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

test('Scene Explorer switches the active mesh within the multi-object Edit Mode set without clearing other cages', () => {
  const first = makeCube(), second = makeCube();
  const scene = makeScene([first, second], 'edit', first, [first, second]);
  first.userData.hem.setSelectionMode('face');
  first.userData.hem.selectFace(2);
  second.userData.hem.setSelectionMode('face');
  const secondEdge = second.userData.hem.edges[3].id;
  assert.equal(selectSceneExplorerElement(scene, { object: second, elementMode: 'edge', elementId: secondEdge }), true);
  assert.equal(scene.activeObject, second);
  assert.equal(scene.mode, 'edit');
  assert.deepEqual([...second.userData.hem.edgeSelection], [secondEdge]);
  assert.equal(first.userData.hem.selectionMode, 'edge');
  assert.equal(second.userData.hem.selectionMode, 'edge');
  assert.equal(first.userData.hem.edgeSelection.size, 4);
  assert.deepEqual([...scene.selectedObjects], [first, second]);
});

test('Scene Explorer cannot switch Edit Mode to a mesh outside the selected object set', () => {
  const first = makeCube(), second = makeCube(), outsider = makeCube();
  const scene = makeScene([first, second, outsider], 'edit', first, [first, second]);
  first.userData.hem.setSelectionMode('vertex');
  first.userData.hem.selectVertex(1);
  assert.equal(selectSceneExplorerElement(scene, { object: outsider, elementMode: 'face', elementId: 0 }), false);
  assert.equal(scene.activeObject, first);
  assert.equal(scene.mode, 'edit');
  assert.deepEqual([...scene.selectedObjects], [first, second]);
  assert.deepEqual([...first.userData.hem.vertexSelection], [1]);
  assert.equal(outsider.userData.hem.faceSelection.size, 0);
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
