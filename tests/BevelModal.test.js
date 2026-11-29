import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { BevelModal } from '../src/operators/BevelModal.js';

const keyFor = (a,b) => a < b ? `${a}:${b}` : `${b}:${a}`;

function makeSession({ boundary = false } = {}) {
  const positions = boundary
    ? [[0,0,0],[2,0,0],[2,2,0],[0,2,0]]
    : [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]];
  const faces = boundary
    ? [[0,1,2,3]]
    : [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  const seed = hem.edges.find(edge => keyFor(...edge.vertices) === keyFor(...(boundary ? [0,1] : [4,5])));
  hem.selectEdge(seed.id);
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit', selectionMode: 'edge', activeObject: mesh,
    updateMesh() {},
    async serialize() {
      return {
        selectionMode: this.selectionMode,
        positions: mesh.userData.hem.positions.map(point => [...point]),
        faces: mesh.userData.hem.faces.map(face => [...face]),
        edgeSelection: [...mesh.userData.hem.edgeSelection]
      };
    },
    async restore(snapshot) {
      const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces);
      restored.setSelectionMode(snapshot.selectionMode || 'edge');
      restored.edgeSelection = new Set(snapshot.edgeSelection);
      mesh.userData.hem = restored;
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const viewport = {
    lastPointer: { x: 100, y: 50 },
    getPointerOrigin: () => ({ x: 100, y: 50 }),
    renderer: { domElement: { getBoundingClientRect: () => ({ left: 0, top: 0, right: 400, bottom: 200, width: 400, height: 200 }) } }
  };
  return { hem, mesh, document, commits, viewport, undoManager };
}

function makeTwoChainSession() {
  const source = makeSession();
  const base = new HalfEdgeMesh(
    [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
    [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]
  );
  const positions = [], faces = [];
  for (let component = 0; component < 2; component++) {
    const offset = positions.length;
    positions.push(...base.positions.map(([x,y,z]) => [x + component * 6,y,z]));
    faces.push(...base.faces.map(face => face.map(id => id + offset)));
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  const edgeByKey = new Map(hem.edges.map(edge => [keyFor(...edge.vertices), edge.id]));
  for (const path of [[4,5,6,7],[12,13,14,15]]) {
    for (let index = 0; index < path.length - 1; index++) hem.selectEdge(edgeByKey.get(keyFor(path[index],path[index+1])), true);
  }
  source.mesh.userData.hem = hem;
  return source;
}

test('Bevel modal previews supported edge and updates amount from numeric entry', async () => {
  const session = makeSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  assert.equal(modal.active, true);
  assert.equal(modal.amount, 0.25);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  modal.numeric = '';
  for (const key of ['0','.','5']) modal.appendNumeric(key);
  assert.equal(modal.amount, 0.5);
  assert.ok(Math.abs(modal.lastResult.width - 0.45) < 1e-10);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
});

test('Bevel modal drag changes width from its original preview anchor', async () => {
  const session = makeSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  modal.pointerMove({ x: 150, y: 50 });
  assert.equal(modal.amount, 0.35);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  await modal.cancel();
});

test('Bevel modal cancel restores the original mesh and creates no undo record', async () => {
  const session = makeSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  modal.setAmount(0.6);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal confirm records exactly one undo transaction', async () => {
  const session = makeSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  modal.setAmount(0.4);
  const result = await modal.confirm();
  assert.equal(modal.active, false);
  assert.equal(result.changed, true);
  assert.equal(result.amount, 0.4);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
  assert.equal(session.commits[0].after.faces.length, 7);
});


test('Bevel modal previews two independent chains and commits one undo transaction', async () => {
  const session = makeTwoChainSession();
  const statuses = [];
  const modal = new BevelModal({ ...session, status: message => statuses.push(message) });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.chainCount, 2);
  assert.ok(statuses.some(message => /2 independent chains/i.test(message)));
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.chainCount, 2);
  assert.equal(result.segments, 3);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
  assert.ok(statuses.at(-1).includes('2 independent chains'));
});


function makeChainAndSingleSession() {
  const source = makeTwoChainSession();
  const base = new HalfEdgeMesh(
    [[-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]],
    [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]]
  );
  const positions = [], faces = [];
  for (let component = 0; component < 2; component++) {
    const offset = positions.length;
    positions.push(...base.positions.map(([x,y,z]) => [x + component * 6,y,z]));
    faces.push(...base.faces.map(face => face.map(id => id + offset)));
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  const edgeByKey = new Map(hem.edges.map(edge => [keyFor(...edge.vertices), edge.id]));
  for (const pair of [[4,5],[5,6],[6,7]]) hem.selectEdge(edgeByKey.get(keyFor(...pair)), true);
  hem.selectEdge(edgeByKey.get(keyFor(12,13)), true);
  source.mesh.userData.hem = hem;
  return source;
}

test('Bevel modal previews a chain with a disjoint single edge and commits one undo transaction', async () => {
  const session = makeChainAndSingleSession();
  const statuses = [];
  const modal = new BevelModal({ ...session, status: message => statuses.push(message) });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.chainCount, 1);
  assert.equal(modal.lastResult.singleEdgeCount, 1);
  assert.ok(statuses.some(message => /1 chain \+ 1 single edge/i.test(message)));
  assert.equal(modal.setSegments(4), true, modal.lastError);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.chainCount, 1);
  assert.equal(result.singleEdgeCount, 1);
  assert.equal(result.segments, 4);
  assert.equal(session.commits.length, 1);
  assert.ok(statuses.at(-1).includes('1 chain + 1 single edge'));
});

test('Bevel modal cancel restores combined chain and single-edge sources without an undo record', async () => {
  const session = makeChainAndSingleSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.singleEdgeCount, 1);
  assert.equal(modal.setSegments(5), true, modal.lastError);
  assert.equal(modal.setAmount(0.35), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal cancel restores both independent chain sources with no undo record', async () => {
  const session = makeTwoChainSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.chainCount, 2);
  assert.equal(modal.setSegments(5), true, modal.lastError);
  assert.equal(modal.setAmount(0.35), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

function makeValenceFourSession(targetValence = 4) {
  const positions = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[0,0,1]
  ];
  const faces = [
    [0,3,2,1], [0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7],
    [4,5,8], [5,6,8], [6,7,8], [7,4,8]
  ];
  const splitFace = (faceKey, center) => {
    const faceIndex = faces.findIndex(face => face.join(',') === faceKey);
    assert.notEqual(faceIndex, -1);
    const [a,b,c] = faces[faceIndex];
    const centerId = positions.push(center) - 1;
    faces.splice(faceIndex, 1, [a,b,centerId], [b,c,centerId], [c,a,centerId]);
  };
  if (targetValence >= 5) splitFace('4,5,8', [0,-2/3,1]);
  if (targetValence >= 6) splitFace('5,6,8', [2/3,0,1]);
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  for (const pair of [[0,4],[4,5],[5,1]]) {
    const edge = hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    assert.ok(edge);
    hem.selectEdge(edge.id, true);
  }
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit', selectionMode: 'edge', activeObject: mesh,
    updateMesh() {},
    async serialize() {
      return {
        selectionMode: this.selectionMode,
        positions: mesh.userData.hem.positions.map(point => [...point]),
        faces: mesh.userData.hem.faces.map(face => [...face]),
        edgeSelection: [...mesh.userData.hem.edgeSelection]
      };
    },
    async restore(snapshot) {
      const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces);
      restored.setSelectionMode('edge');
      restored.edgeSelection = new Set(snapshot.edgeSelection);
      mesh.userData.hem = restored;
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  return { hem, mesh, document, commits, undoManager };
}

test('Bevel modal previews valence-four cap patches and commits one undo transaction', async () => {
  const session = makeValenceFourSession();
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.capPatches, 2);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.capPatches, 2);
  assert.equal(result.segments, 3);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal cancel restores valence-four cap patches without an undo record', async () => {
  const session = makeValenceFourSession();
  const before = await session.document.serialize();
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal previews valence-six cap patches and commits one undo transaction', async () => {
  const session = makeValenceFourSession(6);
  const statuses = [];
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status(message) { statuses.push(message); }, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.capPatches, 9);
  assert.equal(modal.lastResult.profileScale, 0.25);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.ok(statuses.some(message => message.includes('high-valence profile limited to 25%')));
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.capPatches, 9);
  assert.equal(result.segments, 4);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal cancellation restores a valence-six cap patch preview without an undo record', async () => {
  const session = makeValenceFourSession(6);
  const before = await session.document.serialize();
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(5), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

function makeValenceTerminalSession(targetValence = 6) {
  const positions = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
    [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],[0,0,1],[0,0,-1]
  ];
  const faces = [
    [0,3,9],[3,2,9],[2,1,9],[1,0,9],
    [0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7],
    [4,5,8],[5,6,8],[6,7,8],[7,4,8]
  ];
  const splitTriangle = faceIndex => {
    const [a,b,c] = faces[faceIndex];
    const centerId = positions.push([0,1,2].map(axis =>
      (positions[a][axis] + positions[b][axis] + positions[c][axis]) / 3
    )) - 1;
    faces.splice(faceIndex, 1, [a,b,centerId], [b,c,centerId], [c,a,centerId]);
  };
  if (targetValence >= 5) splitTriangle(faces.findIndex(face => face.length === 3 && face.includes(0) && face.includes(3)));
  if (targetValence >= 6) {
    splitTriangle(faces.findIndex(face => face.length === 3 && face.includes(0) && face.includes(1)));
    splitTriangle(faces.findIndex(face => face.length === 3 && face.includes(1) && face.includes(2)));
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  for (const pair of [[0,4],[4,5],[5,1]]) {
    const edge = hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    assert.ok(edge);
    hem.selectEdge(edge.id, true);
  }
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit', selectionMode: 'edge', activeObject: mesh,
    updateMesh() {},
    async serialize() {
      return {
        selectionMode: this.selectionMode,
        positions: mesh.userData.hem.positions.map(point => [...point]),
        faces: mesh.userData.hem.faces.map(face => [...face]),
        edgeSelection: [...mesh.userData.hem.edgeSelection]
      };
    },
    async restore(snapshot) {
      const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces);
      restored.setSelectionMode('edge');
      restored.edgeSelection = new Set(snapshot.edgeSelection);
      mesh.userData.hem = restored;
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  return { hem, mesh, document, commits, undoManager };
}

test('Bevel modal previews valence-six terminal cap patches and commits one undo transaction', async () => {
  const session = makeValenceTerminalSession(6);
  const statuses = [];
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status(message) { statuses.push(message); }, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.maxChainValence, 6);
  assert.equal(modal.lastResult.profileScale, 0.25);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.ok(statuses.some(message => message.includes('high-valence profile limited to 25%')));
  assert.equal(modal.setProfile(1), true, modal.lastError);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.maxChainValence, 6);
  assert.equal(result.profileScale, 0.25);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal cancellation restores a valence-five terminal cap preview without an undo record', async () => {
  const session = makeValenceTerminalSession(5);
  const before = await session.document.serialize();
  const modal = new BevelModal({ document: session.document, undoManager: session.undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.maxChainValence, 5);
  assert.equal(modal.setSegments(5), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal refuses boundary edges without changing the source mesh', async () => {
  const session = makeSession({ boundary: true });
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), false);
  assert.match(modal.lastError, /closed interior manifold|boundary/i);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal rejects invalid numeric width and keeps the last valid preview', async () => {
  const session = makeSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  modal.numeric = '';
  for (const key of ['0','.','9']) modal.appendNumeric(key);
  const before = await session.document.serialize();
  modal.appendNumeric('9');
  assert.equal(modal.amount, 0.9);
  assert.deepEqual(await session.document.serialize(), before);
  await modal.cancel();
});


test('Bevel modal previews and commits a two-edge miter in one undo transaction', async () => {
  const session = makeSession();
  const adjacent = session.hem.edges.find(edge => keyFor(...edge.vertices) === keyFor(5, 6));
  assert.ok(adjacent);
  session.hem.selectEdge(adjacent.id, true);
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.active, true);
  assert.equal(modal.seedEdgeIds.length, 2);
  assert.equal(modal.lastResult.bevelCount, 2);
  assert.equal(modal.lastResult.miterEdges, 1);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setAmount(0.4), true);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.bevelCount, 2);
  assert.equal(result.selectedEdges, 6);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
  assert.equal(session.commits[0].after.faces.length, 8);
});

test('Bevel modal cancellation restores a two-edge miter preview without an undo record', async () => {
  const session = makeSession();
  const adjacent = session.hem.edges.find(edge => keyFor(...edge.vertices) === keyFor(5, 6));
  session.hem.selectEdge(adjacent.id, true);
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});


test('Bevel modal previews and commits multiple separated edges as one undo step', async () => {
  const basePositions = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1],
    [4,-1,-1],[6,-1,-1],[6,1,-1],[4,1,-1],[4,-1,1],[6,-1,1],[6,1,1],[4,1,1]
  ];
  const cubeFaces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  const hem = new HalfEdgeMesh(basePositions, [...cubeFaces, ...cubeFaces.map(face => face.map(id => id + 8))]);
  hem.setSelectionMode('edge');
  for (const pair of [[4,5],[12,13]]) {
    const edge = hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    hem.selectEdge(edge.id, true);
  }
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit', selectionMode: 'edge', activeObject: mesh,
    updateMesh() {},
    async serialize() { return { selectionMode: this.selectionMode, positions: mesh.userData.hem.positions.map(point => [...point]), faces: mesh.userData.hem.faces.map(face => [...face]), edgeSelection: [...mesh.userData.hem.edgeSelection] }; },
    async restore(snapshot) { const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces); restored.setSelectionMode('edge'); restored.edgeSelection = new Set(snapshot.edgeSelection); mesh.userData.hem = restored; }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const modal = new BevelModal({ document, undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true);
  assert.equal(modal.seedEdgeIds.length, 2);
  modal.setAmount(0.4);
  assert.equal(mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.bevelCount, 2);
  assert.equal(result.insertedVertices, 8);
  assert.equal(commits.length, 1);
  assert.equal(commits[0].label, 'Bevel');
});


test('Bevel modal previews and commits multiple independent miter junctions in one undo transaction', async () => {
  const basePositions = [
    [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],[-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
  ];
  const baseFaces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
  const positions = [], faces = [];
  for (let component = 0; component < 2; component++) {
    const offset = positions.length;
    positions.push(...basePositions.map(([x,y,z]) => [x + component * 4,y,z]));
    faces.push(...baseFaces.map(face => face.map(id => id + offset)));
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  for (let component = 0; component < 2; component++) {
    const offset = component * 8;
    for (const pair of [[4,5],[5,6]]) {
      const edge = hem.edges.find(item => keyFor(...item.vertices) === keyFor(pair[0] + offset,pair[1] + offset));
      assert.ok(edge);
      hem.selectEdge(edge.id, true);
    }
  }
  const mesh = { userData: { hem } };
  const document = {
    mode: 'edit', selectionMode: 'edge', activeObject: mesh,
    updateMesh() {},
    async serialize() {
      return {
        selectionMode: this.selectionMode,
        positions: mesh.userData.hem.positions.map(point => [...point]),
        faces: mesh.userData.hem.faces.map(face => [...face]),
        edgeSelection: [...mesh.userData.hem.edgeSelection]
      };
    },
    async restore(snapshot) {
      const restored = new HalfEdgeMesh(snapshot.positions, snapshot.faces);
      restored.setSelectionMode(snapshot.selectionMode || 'edge');
      restored.edgeSelection = new Set(snapshot.edgeSelection);
      mesh.userData.hem = restored;
    }
  };
  const commits = [];
  const undoManager = { async record(label, before, after) { commits.push({ label, before, after }); } };
  const modal = new BevelModal({ document, undoManager, viewport: {}, status() {}, onChange() {} });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.miterCount, 2);
  assert.equal(modal.lastResult.selectedEdges, 12);
  assert.equal(mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setAmount(0.4), true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.miterCount, 2);
  assert.equal(result.selectedEdges, 12);
  assert.equal(commits.length, 1);
  assert.equal(commits[0].label, 'Bevel');
  assert.equal(commits[0].after.faces.length, 16);
});


test('Bevel modal previews, commits and records a three-edge chain as one undo transaction', async () => {
  const session = makeSession();
  session.hem.clearSelection();
  for (const pair of [[4,5],[5,6],[6,7]]) {
    const edge = session.hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    assert.ok(edge);
    session.hem.selectEdge(edge.id, true);
  }
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.seedEdgeIds.length, 3);
  assert.equal(modal.lastResult.miterCount, 2);
  assert.equal(modal.lastResult.endCaps, 2);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setAmount(0.4), true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.bevelCount, 3);
  assert.equal(result.miterEdges, 2);
  assert.equal(result.selectedEdges, 8);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
  assert.equal(session.commits[0].after.faces.length, 9);
});

test('Bevel modal previews and commits a four-edge chain as one undo transaction', async () => {
  const session = makeSession();
  session.hem.clearSelection();
  const path = [0, 1, 2, 6, 7];
  for (let index = 0; index < path.length - 1; index++) {
    const edge = session.hem.edges.find(item => keyFor(...item.vertices) === keyFor(path[index], path[index + 1]));
    assert.ok(edge);
    session.hem.selectEdge(edge.id, true);
  }
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.seedEdgeIds.length, 4);
  assert.equal(modal.lastResult.chainLength, 4);
  assert.equal(modal.lastResult.miterCount, 3);
  assert.equal(modal.lastResult.endCaps, 2);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.chainLength, 4);
  assert.equal(result.miterCount, 3);
  assert.equal(result.endCaps, 2);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal cancellation restores the original three-edge chain without an undo record', async () => {
  const session = makeSession();
  session.hem.clearSelection();
  for (const pair of [[4,5],[5,6],[6,7]]) {
    const edge = session.hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    session.hem.selectEdge(edge.id, true);
  }
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

test('Bevel modal adjusts segments and profile from the immutable source, then commits once', async () => {
  const session = makeSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.equal(modal.setProfile(0.8), true, modal.lastError);
  assert.equal(modal.segments, 3);
  assert.equal(modal.profile, 0.8);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.segments, 3);
  assert.equal(result.profile, 0.8);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal cancel restores the source after changing segments and profile', async () => {
  const session = makeSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true);
  assert.equal(modal.setSegments(4), true);
  assert.equal(modal.setProfile(0.2), true);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});

function makeChainMiterPairSingleSession() {
  const session = makeSession();
  const source = session.mesh.userData.hem;
  const positions = [], faces = [];
  for (let component = 0; component < 3; component++) {
    const offset = positions.length;
    positions.push(...source.positions.map(([x, y, z]) => [x + component * 6, y, z]));
    faces.push(...source.faces.map(face => face.map(id => id + offset)));
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode('edge');
  const edgeByKey = new Map(hem.edges.map(edge => [keyFor(...edge.vertices), edge.id]));
  for (const pair of [[4,5],[5,6],[6,7],[12,13],[13,14],[16,17]]) {
    const edgeId = edgeByKey.get(keyFor(...pair));
    assert.notEqual(edgeId, undefined);
    hem.selectEdge(edgeId, true);
  }
  session.mesh.userData.hem = hem;
  return session;
}

test('Bevel modal previews and commits a chain, miter pair and single edge as one transaction', async () => {
  const session = makeChainMiterPairSingleSession();
  const messages = [];
  const modal = new BevelModal({ ...session, status: message => messages.push(message) });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.chainCount, 1);
  assert.equal(modal.lastResult.miterPairCount, 1);
  assert.equal(modal.lastResult.singleEdgeCount, 1);
  assert.equal(modal.chainSummary(), ' · 1 chain + 1 miter pair + 1 single edge');
  assert.match(messages.at(-1), /1 chain \+ 1 miter pair \+ 1 single edge/);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.equal(modal.setProfile(0.8), true, modal.lastError);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.chainCount, 1);
  assert.equal(result.miterPairCount, 1);
  assert.equal(result.singleEdgeCount, 1);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
});

test('Bevel modal cancels a mixed chain/miter/single preview without an undo record', async () => {
  const session = makeChainMiterPairSingleSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.equal(modal.setProfile(0.2), true, modal.lastError);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});


function makeValenceMiterPairSession(targetValence = 6) {
  const session = makeValenceFourSession(targetValence);
  const hem = session.mesh.userData.hem;
  hem.clearSelection();
  for (const pair of [[4,5],[5,1]]) {
    const edge = hem.edges.find(item => keyFor(...item.vertices) === keyFor(...pair));
    assert.ok(edge);
    hem.selectEdge(edge.id, true);
  }
  return session;
}

test('Bevel modal previews a high-valence two-edge miter, reports the cap limit and commits one undo step', async () => {
  const session = makeValenceMiterPairSession(6);
  const statuses = [];
  const modal = new BevelModal({ ...session, status: message => statuses.push(message) });
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.lastResult.miterPairCount, 1);
  assert.equal(modal.lastResult.maxChainValence, 6);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  assert.equal(modal.setSegments(3), true, modal.lastError);
  assert.ok(statuses.some(message => /1 miter pair/.test(message)));
  assert.ok(statuses.some(message => /profile limited to 25%/.test(message)));
  assert.equal(modal.setProfile(1), true, modal.lastError);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.miterPairCount, 1);
  assert.equal(result.profileScale, 0.25);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Bevel');
});

test('Bevel modal Cancel restores a high-valence two-edge miter source without an undo record', async () => {
  const session = makeValenceMiterPairSession(6);
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});
