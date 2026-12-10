import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { FaceOperationModal } from '../src/operators/FaceOperationModal.js';

function makeCube(offsetX = 0) {
  const positions = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
  ].map(([x,y,z]) => [x + offsetX, y, z]);
  const hem = new HalfEdgeMesh(positions, [
    [0,3,2,1],[4,5,6,7],[0,1,5,4],
    [1,2,6,5],[2,3,7,6],[3,0,4,7]
  ]);
  hem.setSelectionMode('face');
  hem.selectFace(1);
  return hem;
}

function makePlane(offsetX = 0) {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[1,1,0],[0,1,0]].map(([x,y,z]) => [x + offsetX, y, z]),
    [[0,1,2,3]]
  );
  hem.setSelectionMode('face');
  hem.selectFace(0);
  return hem;
}

function makeSession(meshes) {
  const updates = [], commits = [];
  const document = {
    mode: 'edit', selectionMode: 'face', activeObject: meshes[0],
    getEditModeMeshes() { return meshes; },
    updateMesh(mesh) { updates.push(mesh); },
    async serialize() {
      return {
        mode: this.mode,
        selectionMode: this.selectionMode,
        objects: meshes.map(mesh => ({
          name: mesh.name,
          positions: mesh.userData.hem.positions.map(point => [...point]),
          faces: mesh.userData.hem.faces.map(face => [...face]),
          faceSelection: [...mesh.userData.hem.faceSelection]
        }))
      };
    },
    async restore(snapshot) {
      snapshot.objects.forEach((item, index) => {
        const hem = new HalfEdgeMesh(item.positions, item.faces);
        hem.setSelectionMode('face');
        hem.faceSelection = new Set(item.faceSelection);
        meshes[index].userData.hem = hem;
      });
      this.mode = snapshot.mode;
      this.selectionMode = snapshot.selectionMode;
    }
  };
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const viewport = { renderer: { domElement: { getBoundingClientRect: () => ({ left:0, top:0, right:400, bottom:400, width:400, height:400 }) } } };
  return { document, undoManager, viewport, updates, commits };
}

test('multi-object Extrude previews every participating mesh from immutable source and commits one Undo entry', async () => {
  const meshes = [
    { name: 'Cube A', userData: { hem: makeCube(0) } },
    { name: 'Cube B', userData: { hem: makeCube(5) } }
  ];
  const originals = meshes.map(mesh => mesh.userData.hem);
  const sourceFaceCounts = originals.map(hem => hem.faces.length);
  const session = makeSession(meshes);
  const modal = new FaceOperationModal(session);

  assert.equal(await modal.begin('extrude'), true, modal.lastError);
  assert.equal(modal.meshes.length, 2);
  assert.equal(modal.lastResult.meshCount, 2);
  assert.equal(modal.lastResult.selectedFaces, 2);
  assert.deepEqual(meshes.map(mesh => mesh.userData.hem.faces.length), sourceFaceCounts.map(count => count + 4));
  assert.ok(meshes.every(mesh => mesh.userData.hem.validateTopology().valid));

  assert.equal(modal.setValue(1.75), true, modal.lastError);
  assert.equal(meshes[0].userData.hem.positions[8][2], 2.75);
  assert.equal(meshes[1].userData.hem.positions[8][2], 2.75);
  assert.notEqual(meshes[0].userData.hem, meshes[1].userData.hem);

  const result = await modal.confirm();
  assert.equal(result.operation, 'extrude');
  assert.equal(result.meshCount, 2);
  assert.deepEqual(result.meshes, meshes);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Extrude · 2 meshes');
  assert.ok(originals.every((hem, index) => meshes[index].userData.hem !== hem));
});

test('multi-object Inset applies the same normalized amount to independent mesh candidates', async () => {
  const meshes = [
    { name: 'Plane A', userData: { hem: makePlane(0) } },
    { name: 'Plane B', userData: { hem: makePlane(4) } }
  ];
  const session = makeSession(meshes);
  const modal = new FaceOperationModal(session);
  assert.equal(await modal.begin('inset'), true, modal.lastError);
  assert.equal(modal.lastResult.meshCount, 2);
  assert.deepEqual(meshes.map(mesh => mesh.userData.hem.faces.length), [5, 5]);
  assert.ok(meshes.every(mesh => mesh.userData.hem.validateTopology().valid));
  assert.equal(modal.setValue(0.2), true, modal.lastError);
  const result = await modal.confirm();
  assert.equal(result.operation, 'inset');
  assert.equal(result.meshCount, 2);
  assert.equal(result.selectedFaces, 2);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Inset · 2 meshes');
});

test('multi-object face-operation cancel restores every mesh and creates no Undo entry', async () => {
  const meshes = [
    { name: 'Cube A', userData: { hem: makeCube(0) } },
    { name: 'Cube B', userData: { hem: makeCube(5) } }
  ];
  const session = makeSession(meshes);
  const before = await session.document.serialize();
  const modal = new FaceOperationModal(session);
  assert.equal(await modal.begin('extrude'), true, modal.lastError);
  assert.equal(modal.setValue(2.25), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('one unsupported candidate rejects a multi-object preview before any mesh is changed', async () => {
  const meshes = [
    { name: 'Valid Cube', userData: { hem: makeCube(0) } },
    { name: 'Rejected Cube', userData: { hem: makeCube(20) } }
  ];
  const originals = meshes.map(mesh => mesh.userData.hem);
  const originalExtrude = HalfEdgeMesh.prototype.extrudeSelectedRegion;
  HalfEdgeMesh.prototype.extrudeSelectedRegion = function (distance) {
    if (this.positions.some(([x]) => x > 10)) return { changed: false, reason: 'synthetic candidate rejection' };
    return originalExtrude.call(this, distance);
  };
  try {
    const session = makeSession(meshes);
    const modal = new FaceOperationModal(session);
    assert.equal(await modal.begin('extrude'), false);
    assert.match(modal.lastError, /Rejected Cube.*synthetic candidate rejection/i);
    assert.deepEqual(meshes.map(mesh => mesh.userData.hem), originals);
    assert.equal(session.updates.length, 0);
    assert.equal(session.commits.length, 0);
  } finally {
    HalfEdgeMesh.prototype.extrudeSelectedRegion = originalExtrude;
  }
});


test('a render rebuild failure restores every mesh topology before the modal can continue', async () => {
  const meshes = [
    { name: 'First Mesh', userData: { hem: makeCube(0) } },
    { name: 'Second Mesh', userData: { hem: makeCube(5) } }
  ];
  const originals = meshes.map(mesh => mesh.userData.hem);
  const session = makeSession(meshes);
  const originalUpdate = session.document.updateMesh;
  let failOnce = true;
  session.document.updateMesh = mesh => {
    if (mesh === meshes[1] && failOnce) {
      failOnce = false;
      throw new Error('synthetic render rebuild failure');
    }
    originalUpdate(mesh);
  };
  const modal = new FaceOperationModal(session);
  await assert.rejects(modal.begin('extrude'), /synthetic render rebuild failure/);
  assert.deepEqual(meshes.map(mesh => mesh.userData.hem), originals);
  assert.equal(session.updates.length, 3); // first preview + both source-geometry restorations
  assert.equal(session.commits.length, 0);
  assert.equal(modal.active, false);
});

test('multi-object operation ignores group members without selected faces but keeps the group intact', async () => {
  const meshes = [
    { name: 'Selected Cube', userData: { hem: makeCube(0) } },
    { name: 'Unselected Cube', userData: { hem: (() => { const hem = makeCube(5); hem.clearSelection(); return hem; })() } }
  ];
  const session = makeSession(meshes);
  const modal = new FaceOperationModal(session);
  assert.equal(await modal.begin('extrude'), true, modal.lastError);
  assert.deepEqual(modal.meshes, [meshes[0]]);
  assert.equal(meshes[1].userData.hem.faceSelection.size, 0);
  const result = await modal.confirm();
  assert.deepEqual(result.meshes, [meshes[0]]);
  assert.equal(session.commits.length, 1);
});
