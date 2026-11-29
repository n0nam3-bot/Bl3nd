import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { BevelModal } from '../src/operators/BevelModal.js';
import { bevelSelectedVerticesSegmented } from '../src/operators/VertexBevelSegments.js';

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

const snapshot = hem => ({
  positions: hem.positions.map(point => [...point]),
  faces: hem.faces.map(face => [...face]),
  selectionMode: hem.selectionMode,
  vertexSelection: [...hem.vertexSelection]
});

function rotated(point) {
  const [x, y, z] = point;
  const ax = 0.41, ay = 0.83, az = -0.27;
  const cx = Math.cos(ax), sx = Math.sin(ax);
  const cy = Math.cos(ay), sy = Math.sin(ay);
  const cz = Math.cos(az), sz = Math.sin(az);
  const rx = [x, y * cx - z * sx, y * sx + z * cx];
  const ry = [rx[0] * cy + rx[2] * sy, rx[1], -rx[0] * sy + rx[2] * cy];
  return [ry[0] * cz - ry[1] * sz, ry[0] * sz + ry[1] * cz, ry[2]];
}

test('segmented Vertex Bevel keeps the original flat cap geometry at one segment', () => {
  for (const [valence, source] of [[3, makeCube()], [4, makePyramid(4)], [8, makePyramid(8)]]) {
    const vertexId = valence === 3 ? 6 : 0;
    const expected = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [vertexId]);
    const expectedResult = expected.bevelSelectedVertices({ amount: 0.25 });
    const actual = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [vertexId]);
    const result = bevelSelectedVerticesSegmented(actual, { amount: 0.25, segments: 1, profile: 0.5 });
    assert.equal(result.changed, true, result.reason);
    assert.equal(expectedResult.changed, true);
    assert.equal(result.segments, 1);
    assert.equal(result.profile, 0.5);
    assert.equal(result.capBoundaryVertices, valence);
    assert.deepEqual(actual.positions, expected.positions);
    assert.deepEqual(actual.faces, expected.faces);
    assert.deepEqual([...actual.vertexSelection], [...expected.vertexSelection]);
    assert.equal(actual.validateTopology().valid, true);
  }
});

test('Vertex Bevel builds valid triangular transition bands for segments two through eight', () => {
  for (let valence = 3; valence <= 8; valence++) {
    const source = valence === 3 ? makeCube() : makePyramid(valence);
    for (let segments = 2; segments <= 8; segments++) {
      const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [valence === 3 ? 6 : 0]);
      const result = bevelSelectedVerticesSegmented(hem, { amount: 0.25, segments, profile: 0.5 });
      assert.equal(result.changed, true, `valence ${valence}, segments ${segments}: ${result.reason}`);
      assert.equal(result.segments, segments);
      assert.equal(result.createdFaces, valence * (2 * (segments - 1) + 1));
      assert.equal(result.capBoundaryVertices, valence);
      assert.equal(hem.vertexSelection.size, valence);
      assert.ok(hem.faces.every(face => face.length >= 3));
      assert.equal(hem.validateTopology().valid, true);
      assert.ok(hem.faces.every((face, faceId) => hem.triangulateFace(faceId).length > 0));
    }
  }
});

test('Vertex Bevel profile selects concave, rounded and convex offsets', () => {
  const results = [0, 0.5, 1].map(profile => {
    const source = makePyramid(4);
    const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0]);
    const result = bevelSelectedVerticesSegmented(hem, { amount: 0.3, segments: 4, profile });
    assert.equal(result.changed, true, result.reason);
    assert.equal(hem.validateTopology().valid, true);
    return { result, positions: hem.positions };
  });
  assert.equal(results[0].result.profile, 0);
  assert.equal(results[1].result.profile, 0.5);
  assert.equal(results[2].result.profile, 1);
  assert.notDeepEqual(results[0].positions, results[1].positions);
  assert.notDeepEqual(results[1].positions, results[2].positions);
});

test('high-valence segmented Vertex Bevel limits profile amplitude and stays valid', () => {
  for (let valence = 5; valence <= 8; valence++) {
    for (const profile of [0, 0.5, 1]) {
      const source = makePyramid(valence);
      const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0]);
      const result = bevelSelectedVerticesSegmented(hem, { amount: 0.35, segments: 5, profile });
      assert.equal(result.changed, true, `valence ${valence}, profile ${profile}: ${result.reason}`);
      assert.equal(result.profileScale, 0.25);
      assert.equal(hem.vertexSelection.size, valence);
      assert.equal(hem.validateTopology().valid, true);
    }
  }
});

test('segmented Vertex Bevel supports disjoint corners in one candidate and rejects overlap unchanged', () => {
  const source = makeCube();
  const disjoint = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0, 6]);
  const result = bevelSelectedVerticesSegmented(disjoint, { amount: 0.25, segments: 3, profile: 0.5 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.bevelCount, 2);
  assert.equal(disjoint.vertexSelection.size, 6);
  assert.equal(disjoint.validateTopology().valid, true);

  const overlapping = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [0, 5]);
  const before = snapshot(overlapping);
  const rejected = bevelSelectedVerticesSegmented(overlapping, { amount: 0.25, segments: 3, profile: 0.5 });
  assert.equal(rejected.changed, false);
  assert.deepEqual(snapshot(overlapping), before);
});

test('rotated high-valence corners keep a valid segmented surface', () => {
  const source = makePyramid(8);
  const hem = selectVertices(new HalfEdgeMesh(source.positions.map(rotated), source.faces), [0]);
  const result = bevelSelectedVerticesSegmented(hem, { amount: 0.3, segments: 6, profile: 0.75 });
  assert.equal(result.changed, true, result.reason);
  assert.equal(result.profileScale, 0.25);
  assert.equal(hem.validateTopology().valid, true);
});

test('invalid segment/profile values reject without changing the mesh', () => {
  for (const options of [{ segments: 0 }, { segments: 9 }, { segments: 1.5 }, { profile: -0.01 }, { profile: 1.01 }, { profile: Number.NaN }]) {
    const source = makeCube();
    const hem = selectVertices(new HalfEdgeMesh(source.positions, source.faces), [6]);
    const before = snapshot(hem);
    const result = bevelSelectedVerticesSegmented(hem, { amount: 0.25, segments: options.segments ?? 3, profile: options.profile ?? 0.5 });
    assert.equal(result.changed, false);
    assert.deepEqual(snapshot(hem), before);
  }
});

test('Vertex Bevel modal previews segment/profile adjustments and commits one undo transaction', async () => {
  const session = makeModalSession();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(4), true, modal.lastError);
  assert.equal(modal.setProfile(0.85), true, modal.lastError);
  assert.equal(modal.setAmount(0.4), true, modal.lastError);
  assert.match(modal.previewStatus(), /4 segment\(s\)/);
  assert.match(modal.previewStatus(), /profile 0\.85/);
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
  const result = await modal.confirm();
  assert.equal(result.changed, true);
  assert.equal(result.segments, 4);
  assert.equal(result.profile, 0.85);
  assert.equal(session.commits.length, 1);
  assert.equal(session.commits[0].label, 'Vertex Bevel');
  assert.equal(session.mesh.userData.hem.validateTopology().valid, true);
});

test('Vertex Bevel modal cancel restores the original scene after segmented profile previews', async () => {
  const session = makeModalSession();
  const before = await session.document.serialize();
  const modal = new BevelModal(session);
  assert.equal(await modal.begin(), true, modal.lastError);
  assert.equal(modal.setSegments(5), true, modal.lastError);
  assert.equal(modal.setProfile(0), true, modal.lastError);
  assert.notDeepEqual(await session.document.serialize(), before);
  assert.equal(await modal.cancel(), true);
  assert.deepEqual(await session.document.serialize(), before);
  assert.equal(session.commits.length, 0);
});
