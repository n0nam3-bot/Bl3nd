import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { LoopCutModal } from '../src/operators/LoopCutModal.js';

function makeQuad(name, { selected = true } = {}) {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
    [[0,1,2,3]]
  );
  hem.setSelectionMode('edge');
  if (selected) {
    const seed = hem.edges.find(edge => edge.vertices.includes(0) && edge.vertices.includes(1));
    hem.selectEdge(seed.id);
  }
  return { name, userData: { hem } };
}

function makeGroupSession(meshes, { activeObject = meshes[0], updateMesh = () => {} } = {}) {
  const document = {
    mode: 'edit',
    selectionMode: 'edge',
    activeObject,
    selectedObjects: new Set(meshes),
    objects: meshes,
    getEditModeMeshes() { return meshes; },
    updateMesh,
    async serialize() {
      return meshes.map(mesh => ({
        name: mesh.name,
        positions: mesh.userData.hem.positions.map(point => [...point]),
        faces: mesh.userData.hem.faces.map(face => [...face]),
        edgeSelection: [...mesh.userData.hem.edgeSelection]
      }));
    },
    async restore(snapshot) {
      snapshot.forEach((item, index) => {
        const restored = new HalfEdgeMesh(item.positions, item.faces);
        restored.setSelectionMode('edge');
        restored.edgeSelection = new Set(item.edgeSelection);
        meshes[index].userData.hem = restored;
      });
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const viewport = {
    lastPointer: null,
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 }) } }
  };
  return { meshes, document, commits, viewport, undoManager };
}

test('multi-object Loop Cut previews every selected mesh and confirms as one Undo transaction', async () => {
  const a = makeQuad('Left');
  const b = makeQuad('Right');
  const session = makeGroupSession([a, b]);
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), true);
  assert.equal(modal.meshes.length, 2);
  assert.deepEqual([a.userData.hem.faces.length, b.userData.hem.faces.length], [2, 2]);
  assert.equal(modal.lastResult.meshCount, 2);
  assert.equal(modal.lastResult.loopCount, 2);
  assert.equal(modal.lastResult.insertedVertices, 4);
  assert.equal(modal.setCutCount(3), true);
  assert.equal(modal.lastResult.insertedVertices, 12);
  assert.deepEqual([a.userData.hem.faces.length, b.userData.hem.faces.length], [4, 4]);
  assert.equal(modal.setOffset(0.6), true);
  const expectedOffsets = [0.35, 0.6, 0.85].flatMap(value => [Number(value.toFixed(8)), Number(value.toFixed(8))]).sort((left, right) => left - right);
  assert.deepEqual(a.userData.hem.positions.slice(4).map(point => Number(point[0].toFixed(8))).sort((left, right) => left - right), expectedOffsets);
  assert.deepEqual(b.userData.hem.positions.slice(4).map(point => Number(point[0].toFixed(8))).sort((left, right) => left - right), expectedOffsets);

  const result = await modal.confirm();
  assert.equal(result.meshCount, 2);
  assert.equal(result.cuts, 3);
  assert.equal(result.meshes.length, 2);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Loop Cut · 2 meshes');
  assert.equal(session.commits[0].after[0].faces.length, 4);
  assert.equal(session.commits[0].after[1].faces.length, 4);
});

test('multi-object Loop Cut leaves group members without selected seed edges unchanged', async () => {
  const a = makeQuad('Selected');
  const b = makeQuad('No seed', { selected: false });
  const untouched = b.userData.hem;
  const session = makeGroupSession([a, b]);
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), true);
  assert.equal(modal.meshes.length, 1);
  assert.equal(modal.meshes[0], a);
  assert.equal(b.userData.hem, untouched);
  assert.equal(b.userData.hem.faces.length, 1);
  const result = await modal.confirm();
  assert.equal(result.meshCount, 1);
  assert.equal(b.userData.hem, untouched);
});

test('multi-object Loop Cut finds a participating non-active mesh when active mesh has no seed', async () => {
  const active = makeQuad('Active', { selected: false });
  const seeded = makeQuad('Seeded');
  const session = makeGroupSession([active, seeded], { activeObject: active });
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), true);
  assert.equal(modal.mesh, seeded);
  assert.equal(modal.meshes.length, 1);
  assert.equal(seeded.userData.hem.faces.length, 2);
  assert.equal(active.userData.hem.faces.length, 1);
  await modal.cancel();
});

test('multi-object Loop Cut rejects the whole group when a later mesh has an unsupported seed', async () => {
  const a = makeQuad('Valid');
  const invalid = new HalfEdgeMesh([[0,0,0],[1,0,0],[0,1,0]], [[0,1,2]]);
  invalid.setSelectionMode('edge');
  invalid.selectEdge(invalid.edges[0].id);
  const b = { name: 'Unsupported triangle', userData: { hem: invalid } };
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const session = makeGroupSession([a, b]);
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /Unsupported triangle rejected the group Loop Cut/i);
  assert.equal(a.userData.hem, aSource);
  assert.equal(b.userData.hem, bSource);
  assert.deepEqual([a.userData.hem.faces.length, b.userData.hem.faces.length], [1, 1]);
  assert.equal(session.commits.length, 0);
});

test('multi-object Loop Cut enforces the eight-seed group work limit before preview', async () => {
  const makeQuadCluster = name => {
    const positions = [], faces = [];
    for (let index = 0; index < 3; index++) {
      const start = positions.length;
      positions.push([index * 2,0,0],[index * 2 + 1,0,0],[index * 2 + 1,1,0],[index * 2,1,0]);
      faces.push([start,start + 1,start + 2,start + 3]);
    }
    const hem = new HalfEdgeMesh(positions, faces);
    hem.setSelectionMode('edge');
    return { name, userData: { hem } };
  };
  const a = makeQuadCluster('Many seeds');
  a.userData.hem.edgeSelection = new Set([...a.userData.hem.edges].slice(0, 5).map(edge => edge.id));
  const b = makeQuadCluster('More seeds');
  b.userData.hem.edgeSelection = new Set([...b.userData.hem.edges].slice(0, 4).map(edge => edge.id));
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const session = makeGroupSession([a, b]);
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /up to eight seed edges across the complete Edit Mode group/i);
  assert.equal(a.userData.hem, aSource);
  assert.equal(b.userData.hem, bSource);
});

test('multi-object Loop Cut cancel restores every mesh and creates no Undo entry', async () => {
  const a = makeQuad('Left');
  const b = makeQuad('Right');
  const session = makeGroupSession([a, b]);
  const before = await session.document.serialize();
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), true);
  assert.equal(modal.setOffset(0.7), true);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
  assert.equal(modal.active, false);
});

test('multi-object Loop Cut rolls back all topology when a render rebuild fails mid-group', async () => {
  const a = makeQuad('First');
  const b = makeQuad('Second');
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const session = makeGroupSession([a, b], {
    updateMesh(mesh) {
      if (mesh === b && mesh.userData.hem !== bSource) throw new Error('injected render rebuild failure');
    }
  });
  const modal = new LoopCutModal(session);

  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /injected render rebuild failure/);
  assert.equal(a.userData.hem, aSource);
  assert.equal(b.userData.hem, bSource);
  assert.deepEqual([a.userData.hem.faces.length, b.userData.hem.faces.length], [1, 1]);
  assert.equal(session.commits.length, 0);
});


test('multi-object Loop Cut preserves the last accepted group preview when a later slide rebuild fails', async () => {
  const a = makeQuad('First');
  const b = makeQuad('Second');
  let fail = false;
  let priorB = null;
  const session = makeGroupSession([a, b], {
    updateMesh(mesh) {
      if (fail && mesh === b && mesh.userData.hem !== priorB) throw new Error('injected slide rebuild failure');
    }
  });
  const modal = new LoopCutModal(session);
  assert.equal(await modal.begin(), true);
  const priorA = a.userData.hem;
  priorB = b.userData.hem;
  fail = true;

  assert.equal(modal.setOffset(0.7), false);
  assert.equal(modal.offset, 0.5);
  assert.equal(modal.lastResult.offset, 0.5);
  assert.equal(a.userData.hem, priorA);
  assert.equal(b.userData.hem, priorB);
  assert.equal(session.commits.length, 0);
  fail = false;
  await modal.cancel();
});
