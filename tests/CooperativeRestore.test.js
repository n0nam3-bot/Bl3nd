import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import {
  buildRestoredGeometryDataCooperatively,
  hydrateHalfEdgeMeshCooperatively
} from '../src/core/CooperativeRestore.js';

function summarizeTopology(mesh) {
  return {
    positions: mesh.positions,
    faces: mesh.faces,
    vertices: mesh.vertices.map(vertex => [vertex.id, vertex.halfEdge?.id ?? null]),
    edges: mesh.edges.map(edge => [edge.id, [...edge.vertices], edge.halfEdges.map(item => item.id)]),
    halfEdges: mesh.halfEdges.map(item => [
      item.id, item.origin, item.face.id, item.edge.id,
      item.next?.id ?? null, item.prev?.id ?? null, item.twin?.id ?? null
    ]),
    faceRecords: mesh.faceRecords.map(face => [face.id, [...face.vertices], face.halfEdge?.id ?? null]),
    selectionMode: mesh.selectionMode,
    vertexSelection: [...mesh.vertexSelection].sort((a, b) => a - b),
    edgeSelection: [...mesh.edgeSelection].sort((a, b) => a - b),
    faceSelection: [...mesh.faceSelection].sort((a, b) => a - b)
  };
}

function referenceNormals(positions, indices) {
  const normals = new Float32Array(positions.length);
  for (let offset = 0; offset + 2 < indices.length; offset += 3) {
    const a = indices[offset] * 3;
    const b = indices[offset + 1] * 3;
    const c = indices[offset + 2] * 3;
    const cbx = positions[c] - positions[b];
    const cby = positions[c + 1] - positions[b + 1];
    const cbz = positions[c + 2] - positions[b + 2];
    const abx = positions[a] - positions[b];
    const aby = positions[a + 1] - positions[b + 1];
    const abz = positions[a + 2] - positions[b + 2];
    const normal = [cby * abz - cbz * aby, cbz * abx - cbx * abz, cbx * aby - cby * abx];
    for (const vertex of [a, b, c]) {
      normals[vertex] += normal[0];
      normals[vertex + 1] += normal[1];
      normals[vertex + 2] += normal[2];
    }
  }
  for (let offset = 0; offset < normals.length; offset += 3) {
    const length = Math.hypot(normals[offset], normals[offset + 1], normals[offset + 2]);
    if (length) {
      normals[offset] /= length;
      normals[offset + 1] /= length;
      normals[offset + 2] /= length;
    }
  }
  return normals;
}

function makeSnapshotMesh() {
  const positions = [
    [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
    [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1],
    [2, 0, 0], [2, 1, 0]
  ];
  const faces = [
    [0, 3, 2, 1], [4, 5, 6, 7], [0, 1, 5, 4],
    [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7],
    [1, 8, 9, 2], [0, 1, 8]
  ];
  return {
    positions,
    faces,
    selection: { vertices: [0, 1, 7], edges: [0, 3], faces: [1, 4] }
  };
}

test('cooperative hydration reproduces the synchronous half-edge topology and selection state', async () => {
  const item = makeSnapshotMesh();
  const reference = new HalfEdgeMesh(item.positions, item.faces);
  reference.vertexSelection = new Set(item.selection.vertices);
  reference.edgeSelection = new Set(item.selection.edges);
  reference.faceSelection = new Set(item.selection.faces);
  reference.selectionMode = 'edge';

  let yields = 0;
  const hydrated = await hydrateHalfEdgeMeshCooperatively(item, 'edge', {
    yieldEvery: 5,
    yieldControl: async () => { yields++; }
  });

  assert.ok(yields > 10, 'large topology hydration must yield repeatedly');
  assert.deepEqual(summarizeTopology(hydrated), summarizeTopology(reference));
  assert.equal(hydrated.validateTopology().valid, reference.validateTopology().valid);
  assert.deepEqual(hydrated.triangleFaceMap(), reference.triangleFaceMap());
});

test('cooperative render-buffer generation matches the existing indexed geometry data', async () => {
  const item = makeSnapshotMesh();
  const mesh = new HalfEdgeMesh(item.positions, item.faces);
  const expected = mesh.toBufferGeometry();
  let yields = 0;
  const actual = await buildRestoredGeometryDataCooperatively(mesh, {
    yieldEvery: 7,
    yieldControl: async () => { yields++; }
  });

  assert.ok(yields > 5, 'render-buffer preparation must yield repeatedly');
  assert.deepEqual([...actual.positions], [...expected.positions]);
  assert.deepEqual([...actual.indices], [...expected.indices]);
  assert.deepEqual([...actual.normals], [...referenceNormals(expected.positions, expected.indices)]);
  assert.deepEqual(actual.boundingSphereCenter, [1, 0.5, 0.5]);
  assert.ok(Math.abs(actual.boundingSphereRadius - Math.sqrt(1.5)) < 1e-12);
});

test('cooperative hydration observes cancellation and leaves the source snapshot untouched', async () => {
  const item = makeSnapshotMesh();
  const before = JSON.stringify(item);
  const controller = new AbortController();
  await assert.rejects(
    () => hydrateHalfEdgeMeshCooperatively(item, 'face', {
      yieldEvery: 1,
      signal: controller.signal,
      yieldControl: async () => { controller.abort(); }
    }),
    error => error?.name === 'AbortError'
  );
  assert.equal(JSON.stringify(item), before);
});

test('cooperative topology copying yields inside a single unusually large face record', async () => {
  const count = 3000;
  const positions = Array.from({ length: count }, (_, index) => [Math.cos(index), Math.sin(index), 0]);
  const item = { positions, faces: [Array.from({ length: count }, (_, index) => index)] };
  let yields = 0;
  const hydrated = await hydrateHalfEdgeMeshCooperatively(item, 'face', {
    yieldEvery: 256,
    yieldControl: async () => { yields++; }
  });
  assert.ok(yields >= 20, 'one large face must not be copied in one uninterrupted array operation');
  assert.equal(hydrated.positions.length, count);
  assert.equal(hydrated.faces[0].length, count);
  assert.equal(hydrated.halfEdges.length, count);
});

test('cooperative geometry preparation observes cancellation before returning buffers', async () => {
  const item = makeSnapshotMesh();
  const mesh = new HalfEdgeMesh(item.positions, item.faces);
  const controller = new AbortController();
  await assert.rejects(
    () => buildRestoredGeometryDataCooperatively(mesh, {
      yieldEvery: 1,
      signal: controller.signal,
      yieldControl: async () => { controller.abort(); }
    }),
    error => error?.name === 'AbortError'
  );
});
