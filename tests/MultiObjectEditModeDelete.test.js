import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { MeshOperators } from '../src/operators/MeshOperators.js';

function makeQuadPair() {
  return new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[2,0,0],[2,1,0]],
    [[0,1,2,3],[1,4,5,2]]
  );
}
function makeScene({ invalidSecond = false } = {}) {
  const meshes = ['First', 'Second'].map(name => ({ name, userData: { hem: makeQuadPair() } }));
  for (const mesh of meshes) {
    mesh.userData.hem.selectionMode = 'face';
    mesh.userData.hem.faceSelection = new Set([0]);
  }
  if (invalidSecond) meshes[1].userData.hem.faceSelection = new Set([999]);
  const updated = [];
  return {
    meshes, updated,
    mode: 'edit', selectionMode: 'face', activeObject: meshes[0],
    getEditModeMeshes() { return meshes; },
    updateMesh(mesh) { updated.push(mesh); }
  };
}

test('multi-object Delete stages every mesh candidate and commits one independent result per selected object', () => {
  const scene = makeScene();
  const originals = scene.meshes.map(mesh => mesh.userData.hem);
  assert.equal(MeshOperators.deleteSelected(scene), true);
  assert.equal(scene.updated.length, 2);
  for (let index = 0; index < 2; index++) {
    const next = scene.meshes[index].userData.hem;
    assert.notEqual(next, originals[index]);
    assert.equal(next.faces.length, 1);
    assert.equal(next.faceSelection.size, 0);
  }
  assert.notEqual(scene.meshes[0].userData.hem, scene.meshes[1].userData.hem);
});

test('multi-object Delete rejects an invalid candidate without partially changing earlier meshes', () => {
  const scene = makeScene({ invalidSecond: true });
  const originals = scene.meshes.map(mesh => mesh.userData.hem);
  assert.equal(MeshOperators.deleteSelected(scene), false);
  assert.deepEqual(scene.meshes.map(mesh => mesh.userData.hem), originals);
  assert.deepEqual(scene.updated, []);
});

test('multi-object Delete with no selected components is a no-op', () => {
  const scene = makeScene();
  for (const mesh of scene.meshes) mesh.userData.hem.faceSelection.clear();
  assert.equal(MeshOperators.deleteSelected(scene), false);
  assert.equal(scene.updated.length, 0);
});
