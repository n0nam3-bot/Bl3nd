import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { BevelModal } from '../src/operators/BevelModal.js';

const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

function makeCube(name, mode = 'edge', { selected = true, vertexId = 0, faceId = 1 } = {}) {
  const hem = new HalfEdgeMesh(
    [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
    [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]
  );
  hem.setSelectionMode(mode);
  if (selected && mode === 'edge') {
    const edge = hem.edges.find(item => edgeKey(...item.vertices) === edgeKey(4, 5));
    hem.selectEdge(edge.id);
  } else if (selected && mode === 'vertex') {
    hem.vertexSelection = new Set([vertexId]);
  } else if (selected && mode === 'face') {
    hem.faceSelection = new Set([faceId]);
  }
  return { name, userData: { hem } };
}

function makeBoundaryQuad(name) {
  const hem = new HalfEdgeMesh([[0,0,0],[2,0,0],[2,2,0],[0,2,0]], [[0,1,2,3]]);
  hem.setSelectionMode('edge');
  hem.selectEdge(hem.edges.find(edge => edgeKey(...edge.vertices) === edgeKey(0, 1)).id);
  return { name, userData: { hem } };
}

function makeGroupSession(meshes, { activeObject = meshes[0], updateMesh = () => {} } = {}) {
  const selectionMode = meshes[0].userData.hem.selectionMode;
  const document = {
    mode: 'edit', selectionMode, activeObject,
    selectedObjects: new Set(meshes), objects: meshes,
    getEditModeMeshes() { return meshes; },
    updateMesh,
    async serialize() {
      return meshes.map(mesh => {
        const hem = mesh.userData.hem;
        return {
          name: mesh.name,
          selectionMode: hem.selectionMode,
          positions: hem.positions.map(point => [...point]),
          faces: hem.faces.map(face => [...face]),
          edgeSelection: [...hem.edgeSelection],
          vertexSelection: [...hem.vertexSelection],
          faceSelection: [...hem.faceSelection]
        };
      });
    },
    async restore(snapshot) {
      snapshot.forEach((record, index) => {
        const hem = new HalfEdgeMesh(record.positions, record.faces);
        hem.setSelectionMode(record.selectionMode);
        hem.edgeSelection = new Set(record.edgeSelection);
        hem.vertexSelection = new Set(record.vertexSelection);
        hem.faceSelection = new Set(record.faceSelection);
        meshes[index].userData.hem = hem;
      });
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const viewport = { lastPointer: null, renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 }) } } };
  return { meshes, document, commits, viewport, undoManager };
}

test('multi-object Edge Bevel previews independent meshes, shares controls and confirms one Undo transaction', async () => {
  const a = makeCube('Left');
  const b = makeCube('Right');
  const session = makeGroupSession([a, b]);
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.meshes.length, 2);
  assert.equal(modal.lastResult.meshCount, 2);
  assert.equal(modal.lastResult.meshResults.length, 2);
  assert.equal(a.userData.hem.validateTopology().valid, true);
  assert.equal(b.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setAmount(0.4), true, modal.lastError);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.equal(modal.setProfile(0.65), true, modal.lastError);
  assert.equal(a.userData.hem.validateTopology().valid, true);
  assert.equal(b.userData.hem.validateTopology().valid, true);

  const result = await modal.confirm();
  assert.equal(result.meshCount, 2);
  assert.deepEqual(result.meshes, [a, b]);
  assert.equal(result.mode, 'edge');
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel · 2 meshes');
  assert.equal(session.commits[0].after.length, 2);
});

test('multi-object Bevel leaves group members without selected components untouched', async () => {
  const a = makeCube('Selected A');
  const b = makeCube('Selected B');
  const untouchedMesh = makeCube('No selection', 'edge', { selected: false });
  const untouched = untouchedMesh.userData.hem;
  const session = makeGroupSession([a, b, untouchedMesh]);
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.meshes.length, 2);
  assert.equal(untouchedMesh.userData.hem, untouched);
  assert.equal(untouched.faces.length, 6);
  const result = await modal.confirm();
  assert.equal(result.meshCount, 2);
  assert.equal(untouchedMesh.userData.hem, untouched);
});

test('multi-object Bevel finds selected non-active participants when the active mesh has no seed', async () => {
  const active = makeCube('Active', 'edge', { selected: false });
  const selected = makeCube('Selected');
  const session = makeGroupSession([active, selected], { activeObject: active });
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.mesh, selected);
  assert.deepEqual(modal.meshes, [selected]);
  const result = await modal.confirm();
  assert.deepEqual(result.meshes, [selected]);
  assert.equal(session.commits.length, 1);
});

test('multi-object Bevel rejects the complete group when a later edge neighborhood is unsupported', async () => {
  const a = makeCube('Valid');
  const b = makeBoundaryQuad('Boundary mesh');
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const session = makeGroupSession([a, b]);
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /Boundary mesh rejected the group Bevel/i);
  assert.equal(a.userData.hem, aSource);
  assert.equal(b.userData.hem, bSource);
  assert.equal(session.commits.length, 0);
});

test('multi-object Bevel Cancel restores every participating mesh with no Undo entry', async () => {
  const a = makeCube('Left');
  const b = makeCube('Right');
  const session = makeGroupSession([a, b]);
  const before = await session.document.serialize();
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setAmount(0.55), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('multi-object Bevel rolls all HEM references back when a later render rebuild throws', async () => {
  const a = makeCube('First');
  const b = makeCube('Second');
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const session = makeGroupSession([a, b], {
    updateMesh(mesh) {
      if (mesh === b && mesh.userData.hem !== bSource) throw new Error('injected render rebuild failure');
    }
  });
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /injected render rebuild failure/i);
  assert.equal(a.userData.hem, aSource);
  assert.equal(b.userData.hem, bSource);
  assert.equal(session.commits.length, 0);
});

test('failed multi-object Bevel slide/amount preview preserves the last accepted preview and settings', async () => {
  const a = makeCube('First');
  const b = makeCube('Second');
  let fail = false;
  let acceptedB = null;
  const session = makeGroupSession([a, b], {
    updateMesh(mesh) {
      if (fail && mesh === b && mesh.userData.hem !== acceptedB) throw new Error('injected amount preview failure');
    }
  });
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  const acceptedA = a.userData.hem;
  acceptedB = b.userData.hem;
  fail = true;

  assert.equal(modal.setAmount(0.45), false);
  assert.equal(modal.amount, 0.25);
  assert.equal(a.userData.hem, acceptedA);
  assert.equal(b.userData.hem, acceptedB);
  assert.equal(session.commits.length, 0);
  fail = false;
  await modal.cancel();
});

test('multi-object Vertex Bevel uses independent closed-fan candidates and one group transaction', async () => {
  const a = makeCube('Left', 'vertex');
  const b = makeCube('Right', 'vertex');
  const session = makeGroupSession([a, b]);
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.mode, 'vertex');
  assert.equal(modal.lastResult.meshCount, 2);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.equal(modal.lastResult.maxFanValence, 3);
  const result = await modal.confirm();
  assert.equal(result.mode, 'vertex');
  assert.equal(result.bevelCount, 2);
  assert.equal(result.meshCount, 2);
  assert.equal(session.commits.length, 1);
});

test('multi-object Face Bevel validates and applies supported faces on each mesh with shared settings', async () => {
  const a = makeCube('Left', 'face');
  const b = makeCube('Right', 'face');
  const session = makeGroupSession([a, b]);
  const modal = new BevelModal(session);

  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.mode, 'face-region');
  assert.equal(modal.faceBevelMode, 'multi-mesh');
  assert.equal(modal.lastResult.meshCount, 2);
  assert.equal(modal.setHeightAmount(0.3), true, modal.lastError);
  assert.equal(modal.setSegments(2), true, modal.lastError);
  assert.equal(a.userData.hem.validateTopology().valid, true);
  assert.equal(b.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.operation, 'face-multi-mesh');
  assert.equal(result.meshCount, 2);
  assert.equal(result.selectedFaces, 2);
  assert.equal(session.commits.length, 1);
});
