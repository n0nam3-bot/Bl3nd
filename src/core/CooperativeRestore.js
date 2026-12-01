import { HalfEdgeMesh, Vertex, Edge, HalfEdge, Face } from './HalfEdgeMesh.js';
import { yieldToMainThread } from './SnapshotStream.js';

const DEFAULT_BATCH_SIZE = 2048;
const VALID_SELECTION_MODES = new Set(['vertex', 'edge', 'face']);

function makeWorkScheduler({ yieldEvery = DEFAULT_BATCH_SIZE, yieldControl = yieldToMainThread, signal } = {}) {
  const limit = Math.max(1, Math.min(65536, Math.floor(Number(yieldEvery) || DEFAULT_BATCH_SIZE)));
  let pending = 0;
  const checkAbort = () => {
    if (!signal?.aborted) return;
    const error = new Error('Scene restoration was cancelled.');
    error.name = 'AbortError';
    throw error;
  };
  return {
    checkAbort,
    async step(units = 1) {
      pending += units;
      if (pending < limit) { checkAbort(); return; }
      pending %= limit;
      checkAbort();
      await yieldControl();
      checkAbort();
    },
    async flush() {
      checkAbort();
      if (pending) {
        pending = 0;
        await yieldControl();
      }
      checkAbort();
    }
  };
}

function edgeKey(a, b) {
  return a < b ? `${a}:${b}` : `${b}:${a}`;
}

async function copyRows(rows, scheduler) {
  const source = Array.isArray(rows) ? rows : [];
  const copied = new Array(source.length);
  for (let row = 0; row < source.length; row++) {
    const value = source[row];
    if (Array.isArray(value)) {
      const next = new Array(value.length);
      for (let column = 0; column < value.length; column++) {
        next[column] = value[column];
        await scheduler.step();
      }
      copied[row] = next;
    } else {
      copied[row] = value;
      await scheduler.step();
    }
  }
  return copied;
}

async function copySelection(values, limit, scheduler) {
  const result = new Set();
  if (!values || typeof values[Symbol.iterator] !== 'function') return result;
  for (const value of values) {
    // Match rebuild()'s existing upper-bound policy while also preventing
    // negative/non-integer IDs from becoming unusable selection entries.
    if (Number.isInteger(value) && value >= 0 && value < limit) result.add(value);
    await scheduler.step();
  }
  return result;
}

/**
 * Hydrate a snapshot's editable half-edge data without one long synchronous
 * constructor/rebuild. The returned mesh is private until the caller commits it.
 */
export async function hydrateHalfEdgeMeshCooperatively(item, selectionMode = 'face', options = {}) {
  const scheduler = makeWorkScheduler(options);
  scheduler.checkAbort();
  const mesh = new HalfEdgeMesh();
  mesh.positions = await copyRows(item?.positions, scheduler);
  mesh.faces = await copyRows(item?.faces, scheduler);

  mesh.vertices = new Array(mesh.positions.length);
  for (let id = 0; id < mesh.positions.length; id++) {
    mesh.vertices[id] = new Vertex(id, mesh.positions[id]);
    await scheduler.step();
  }

  mesh.edges = [];
  mesh.halfEdges = [];
  mesh.faceRecords = [];
  const edgeMap = new Map();
  for (let faceId = 0; faceId < mesh.faces.length; faceId++) {
    const indices = mesh.faces[faceId];
    const face = new Face(faceId);
    face.vertices = new Array(indices.length);
    for (let index = 0; index < indices.length; index++) {
      face.vertices[index] = indices[index];
      await scheduler.step();
    }
    const cycle = [];
    for (let i = 0; i < indices.length; i++) {
      const a = indices[i], b = indices[(i + 1) % indices.length];
      if (mesh.vertices[a] && mesh.vertices[b] && a !== b) {
        const key = edgeKey(a, b);
        let edge = edgeMap.get(key);
        if (!edge) {
          edge = new Edge(mesh.edges.length, Math.min(a, b), Math.max(a, b));
          edgeMap.set(key, edge);
          mesh.edges.push(edge);
        }
        const halfEdge = new HalfEdge(mesh.halfEdges.length, a, face, edge);
        mesh.halfEdges.push(halfEdge);
        edge.halfEdges.push(halfEdge);
        cycle.push(halfEdge);
        if (!mesh.vertices[a].halfEdge) mesh.vertices[a].halfEdge = halfEdge;
      }
      await scheduler.step();
    }
    if (cycle.length) {
      for (let index = 0; index < cycle.length; index++) {
        cycle[index].next = cycle[(index + 1) % cycle.length];
        cycle[index].prev = cycle[(index - 1 + cycle.length) % cycle.length];
        await scheduler.step();
      }
      face.halfEdge = cycle[0];
    }
    mesh.faceRecords.push(face);
    await scheduler.step();
  }

  for (const edge of mesh.edges) {
    if (edge.halfEdges.length === 2) {
      const [a, b] = edge.halfEdges;
      if (a.origin === b.next.origin) { a.twin = b; b.twin = a; }
    }
    await scheduler.step();
  }

  mesh.selectionMode = VALID_SELECTION_MODES.has(selectionMode) ? selectionMode : 'face';
  const selection = item?.selection || {};
  mesh.vertexSelection = await copySelection(selection.vertices, mesh.vertices.length, scheduler);
  mesh.edgeSelection = await copySelection(selection.edges, mesh.edges.length, scheduler);
  mesh.faceSelection = await copySelection(selection.faces, mesh.faceRecords.length, scheduler);
  await scheduler.flush();
  return mesh;
}

/**
 * Build the same indexed position/index buffers as HalfEdgeMesh.toBufferGeometry,
 * plus vertex normals and a bounding sphere, while yielding between bounded
 * work slices. One individual n-gon triangulation remains a single sync call.
 */
export async function buildRestoredGeometryDataCooperatively(mesh, options = {}) {
  const scheduler = makeWorkScheduler(options);
  scheduler.checkAbort();

  const positions = new Float32Array(mesh.positions.length * 3);
  for (let index = 0; index < mesh.positions.length; index++) {
    const point = mesh.positions[index];
    positions[index * 3] = point?.[0] ?? 0;
    positions[index * 3 + 1] = point?.[1] ?? 0;
    positions[index * 3 + 2] = point?.[2] ?? 0;
    await scheduler.step(3);
  }

  const indexValues = [];
  for (let faceId = 0; faceId < mesh.faces.length; faceId++) {
    const triangles = mesh.triangulateFace(faceId);
    for (const triangle of triangles) {
      indexValues.push(triangle[0], triangle[1], triangle[2]);
      await scheduler.step(3);
    }
    await scheduler.step();
  }
  const indices = new Uint32Array(indexValues.length);
  for (let index = 0; index < indexValues.length; index++) {
    indices[index] = indexValues[index];
    await scheduler.step();
  }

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
    const nx = cby * abz - cbz * aby;
    const ny = cbz * abx - cbx * abz;
    const nz = cbx * aby - cby * abx;
    for (const vertex of [a, b, c]) {
      normals[vertex] += nx;
      normals[vertex + 1] += ny;
      normals[vertex + 2] += nz;
    }
    await scheduler.step(3);
  }
  for (let offset = 0; offset < normals.length; offset += 3) {
    const length = Math.hypot(normals[offset], normals[offset + 1], normals[offset + 2]);
    if (length > 0) {
      normals[offset] /= length;
      normals[offset + 1] /= length;
      normals[offset + 2] /= length;
    }
    await scheduler.step(3);
  }

  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (let offset = 0; offset < positions.length; offset += 3) {
    for (let axis = 0; axis < 3; axis++) {
      min[axis] = Math.min(min[axis], positions[offset + axis]);
      max[axis] = Math.max(max[axis], positions[offset + axis]);
    }
    await scheduler.step(3);
  }
  const center = positions.length
    ? min.map((value, axis) => (value + max[axis]) * 0.5)
    : [0, 0, 0];
  let radiusSquared = 0;
  for (let offset = 0; offset < positions.length; offset += 3) {
    const dx = positions[offset] - center[0];
    const dy = positions[offset + 1] - center[1];
    const dz = positions[offset + 2] - center[2];
    radiusSquared = Math.max(radiusSquared, dx * dx + dy * dy + dz * dz);
    await scheduler.step(3);
  }
  await scheduler.flush();
  return { positions, indices, normals, boundingSphereCenter: center, boundingSphereRadius: Math.sqrt(radiusSquared) };
}
