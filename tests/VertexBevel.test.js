import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { BevelModal } from '../src/operators/BevelModal.js';

const keyFor = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

function makeCube() {
  return {
    positions: [
      [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
      [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
    ],
    faces: [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]
  };
}

function makePyramid(valence, offset = 0) {
  const positions = [[offset,0,1]];
  for (let index = 0; index < valence; index++) {
    const angle = 2 * Math.PI * index / valence;
    positions.push([offset + Math.cos(angle), Math.sin(angle), 0]);
  }
  const faces = [];
  for (let index = 0; index < valence; index++) {
    faces.push([0, 1 + index, 1 + ((index + 1) % valence)]);
  }
  faces.push(Array.from({ length: valence }, (_, index) => valence - index));
  return { positions, faces };
}

function makeTwoPyramids(valence = 4) {
  const first = makePyramid(valence, 0);
  const second = makePyramid(valence, 5);
  return {
    positions: [...first.positions, ...second.positions],
    faces: [...first.faces, ...second.faces.map(face => face.map(id => id + first.positions.length))]
  };
}

function selectVertices(hem, ids) {
  hem.setSelectionMode('vertex');
  hem.clearSelection();
  hem.vertexSelection = new Set(ids);
  return hem;
}

function makeModalSession() {
  const source = makeCube();
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit',
    selectionMode: 'vertex',
    activeObject: mesh,
    updateMesh() {},
    async serialize() {
      const current = mesh.userData.hem;
      return {
        selectionMode: current.selectionMode,
        positions: current.positions.map(point => [...point]),
        faces: current.faces.map(face => [...face]),
        vertexSelection: [...current.vertexSelection],
        edgeSelection: [...current.edgeSelection],
        faceSelection: [...current.faceSelection]
      };
    },
    async restore(snapshot) {
      const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces);
      restored.setSelectionMode(snapshot.selectionMode || 'vertex');
      restored.vertexSelection = new Set(snapshot.vertexSelection || []);
      restored.edgeSelection = new Set(snapshot.edgeSelection || []);
      restored.faceSelection = new Set(snapshot.faceSelection || []);
      mesh.userData.hem = restored;
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const viewport = {
    lastPointer: { x: 100, y: 50 },
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 }) } }
  };
  return { hem, mesh, document, commits, viewport, undoManager };
}

test('Vertex Bevel truncates a cube corner and selects the new cap perimeter', () => {
  const source = makeCube();
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.bevelCount, 1);
  assert.equal(result.maxFanValence, 3);
  assert.equal(result.capBoundaryVertices, 3);
  assert.equal(result.createdFaces, 1);
  assert.equal(hem.faces.length, 7);
  assert.equal(hem.vertexSelection.size, 3);
  assert.equal(hem.validateTopology().valid, true);
});

test('Vertex Bevel supports closed planar fans from valence four through eight', () => {
  for (let valence = 4; valence <= 8; valence++) {
    const source = makePyramid(valence);
    const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0]);
    const result = hem.bevelSelectedVertices({ amount: 0.25 });
    assert.equal(result.changed, true, `valence ${valence}: ${result.reason}`);
    assert.equal(result.maxFanValence, valence);
    assert.equal(result.capBoundaryVertices, valence);
    assert.equal(result.createdFaces, valence);
    assert.equal(hem.vertexSelection.size, valence);
    assert.equal(hem.validateTopology().valid, true);
  }
});

test('Vertex Bevel is orientation-independent on rotated high-valence fans', () => {
  const ax = 0.41, ay = 0.83, az = -0.27;
  const rotate = point => {
    const [x, y, z] = point;
    const cx = Math.cos(ax), sx = Math.sin(ax);
    const cy = Math.cos(ay), sy = Math.sin(ay);
    const cz = Math.cos(az), sz = Math.sin(az);
    const rx = [x, y * cx - z * sx, y * sx + z * cx];
    const ry = [rx[0] * cy + rx[2] * sy, rx[1], -rx[0] * sy + rx[2] * cy];
    return [ry[0] * cz - ry[1] * sz, ry[0] * sz + ry[1] * cz, ry[2]];
  };
  for (let valence = 3; valence <= 8; valence++) {
    const source = makePyramid(valence);
    const hem = selectVertices(new HalfEdgeMesh(source.positions.map(rotate), source.faces), [0]);
    const result = hem.bevelSelectedVertices({ amount: 0.3 });
    assert.equal(result.changed, true, `rotated valence ${valence}: ${result.reason}`);
    assert.equal(result.maxFanValence, valence);
    assert.equal(hem.validateTopology().valid, true);
  }
});

test('Vertex Bevel rejects non-planar incident faces without mutation', () => {
  const source = makeCube();
  source.positions[5][2] = 0.6;
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
  assert.equal(hem.validateTopology({ allowSafeWarpedQuads: true }).valid, true);
  const before = { positions: hem.positions.map(point => [...point]), faces: hem.faces.map(face => [...face]) };
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, false);
  assert.match(result.reason, /simple, planar and convex/i);
  assert.deepEqual(hem.positions, before.positions);
  assert.deepEqual(hem.faces, before.faces);
});

test('Vertex Bevel accepts a wide but non-collapsing corner amount', () => {
  for (const amount of [0.01, 0.25, 0.45, 0.8, 0.95]) {
    const source = makeCube();
    const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
    const result = hem.bevelSelectedVertices({ amount });
    assert.equal(result.changed, true, `amount ${amount}: ${result.reason}`);
    assert.equal(hem.validateTopology().valid, true);
  }
});

test('Vertex Bevel batches independent corners into one validated candidate', () => {
  const source = makeTwoPyramids(5);
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0, 6]);
  const result = hem.bevelSelectedVertices({ amount: 0.3 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.bevelCount, 2);
  assert.equal(result.capBoundaryVertices, 10);
  assert.equal(result.createdFaces, 10);
  assert.equal(hem.vertexSelection.size, 10);
  assert.equal(hem.validateTopology().valid, true);
});

test('Vertex Bevel batches opposite corners on the same connected cube', () => {
  const source = makeCube();
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0, 6]);
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.bevelCount, 2);
  assert.equal(result.createdFaces, 2);
  assert.equal(result.capBoundaryVertices, 6);
  assert.equal(hem.vertexSelection.size, 6);
  assert.equal(hem.validateTopology().valid, true);
});

test('Vertex Bevel rejects adjacent or overlapping selections without source mutation', () => {
  const source = makeCube();
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6, 5]);
  const before = { positions: hem.positions.map(point => [...point]), faces: hem.faces.map(face => [...face]) };
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, false);
  assert.match(result.reason, /overlap|share a face/i);
  assert.deepEqual(hem.positions, before.positions);
  assert.deepEqual(hem.faces, before.faces);
});

test('Vertex Bevel rejects open boundary fans without mutation', () => {
  const hem = selectVertices(new HalfEdgeMesh([[0,0,0],[2,0,0],[0,2,0]], [[0,1,2]]), [0]);
  const before = { positions: hem.positions.map(point => [...point]), faces: hem.faces.map(face => [...face]) };
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, false);
  assert.match(result.reason, /closed manifold fan/i);
  assert.deepEqual(hem.positions, before.positions);
  assert.deepEqual(hem.faces, before.faces);
});

test('Vertex Bevel rejects valence nine without mutation', () => {
  const source = makePyramid(9);
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0]);
  const before = { positions: hem.positions.map(point => [...point]), faces: hem.faces.map(face => [...face]) };
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, false);
  assert.match(result.reason, /valence three through eight/i);
  assert.deepEqual(hem.positions, before.positions);
  assert.deepEqual(hem.faces, before.faces);
});

test('Vertex Bevel rejects non-manifold source topology without mutation', () => {
  const source = makeCube();
  source.faces.push([6,5,1]);
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
  const before = { positions: hem.positions.map(point => [...point]), faces: hem.faces.map(face => [...face]) };
  const result = hem.bevelSelectedVertices({ amount: 0.25 });
  assert.equal(result.changed, false);
  assert.match(result.reason, /existing topology warnings/i);
  assert.deepEqual(hem.positions, before.positions);
  assert.deepEqual(hem.faces, before.faces);
});

test('Vertex Bevel rejects unsupported selection sizes and modes', () => {
  const source = makeCube();
  const edgeMode = new HalfEdgeMesh(source.positions, source.faces);
  edgeMode.setSelectionMode('edge');
  edgeMode.edgeSelection.add(0);
  assert.equal(edgeMode.bevelSelectedVertices().changed, false);
  const pair = makeTwoPyramids(4);
  const tooMany = selectVertices(new HalfEdgeMesh(pair.positions, pair.faces), Array.from({ length: 9 }, (_, index) => index));
  const before = { positions: tooMany.positions.map(point => [...point]), faces: tooMany.faces.map(face => [...face]) };
  const result = tooMany.bevelSelectedVertices();
  assert.equal(result.changed, false);
  assert.match(result.reason, /one to eight selected vertices/i);
  assert.deepEqual(tooMany.positions, before.positions);
  assert.deepEqual(tooMany.faces, before.faces);
});

test('Vertex Bevel modal retains the one-segment flat chamfer and accepts a round-trip to it', async () => {
  const session = makeModalSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.mode, 'vertex');
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setAmount(0.5), true);
  assert.equal(modal.setSegments(2), true, modal.lastError);
  assert.equal(modal.setProfile(0.8), true, modal.lastError);
  assert.equal(modal.setSegments(1), true, modal.lastError);
  assert.equal(modal.segments, 1);
  assert.equal(modal.profile, 0.8);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  await modal.cancel();
  assert.equal(session.commits.length, 0);
});

test('Vertex Bevel modal cancel restores the exact source scene and selection', async () => {
  const session = makeModalSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  modal.setAmount(0.6);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Vertex Bevel modal confirm records exactly one undo transaction', async () => {
  const session = makeModalSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  modal.setAmount(0.4);
  const result = await modal.confirm();
  assert.equal(modal.active, false);
  assert.equal(result.changed, true);
  assert.equal(result.amount, 0.4);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Vertex Bevel');
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
});

test('Vertex Bevel amount is derived from each corner short edge independently', () => {
  const source = makeTwoPyramids(4);
  source.positions[6] = source.positions[6].map((value, axis) => value + (axis === 0 ? 0.4 : 0));
  const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0, 6]);
  const result = hem.bevelSelectedVertices({ amount: 0.2 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.widths.length, 2);
  assert.ok(result.widths.every(width => Number.isFinite(width) && width > 0));
  assert.equal(hem.validateTopology().valid, true);
});
