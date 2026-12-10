import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { MeshOperators } from '../src/operators/MeshOperators.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [mainSource, htmlSource, swSource] = await Promise.all([
  read('../src/main.js'), read('../index.html'), read('../sw.js')
]);

function makeMergeMesh(name, { distance = 0.0001, selected = true, mode = 'vertex' } = {}) {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,distance,0],[1,distance,0],[0,-1,0]],
    [[0,1,2],[4,3,5]]
  );
  hem.setSelectionMode(mode);
  if (selected && mode === 'vertex') hem.vertexSelection = new Set([0,1,3,4]);
  if (selected && mode === 'edge') {
    const a = hem.edges.find(edge => edge.vertices[0] === 0 && edge.vertices[1] === 1);
    const b = hem.edges.find(edge => edge.vertices[0] === 3 && edge.vertices[1] === 4);
    hem.edgeSelection = new Set([a.id,b.id]);
  }
  if (selected && mode === 'face') hem.faceSelection = new Set([0,1]);
  return { name, visible: true, userData: { hem } };
}

function makeScene(meshes, { activeObject = meshes[0], updateMesh = null } = {}) {
  const updated = [];
  const document = {
    mode: 'edit',
    selectionMode: meshes[0]?.userData.hem.selectionMode || 'vertex',
    selectedObjects: new Set(meshes), objects: meshes, activeObject,
    getEditModeMeshes() { return meshes; },
    updateMesh(mesh) { updated.push(mesh); updateMesh?.(mesh); }
  };
  return { document, updated };
}

const topology = mesh => JSON.stringify({ positions: mesh.userData.hem.positions, faces: mesh.userData.hem.faces });

test('multi-object Merge by Distance builds independent selected-mesh candidates in one commit', () => {
  const a = makeMergeMesh('Left');
  const b = makeMergeMesh('Right');
  const untouched = makeMergeMesh('Untouched', { selected: false });
  const originalUntouched = untouched.userData.hem;
  const scene = makeScene([a,b,untouched]);
  assert.equal(MeshOperators.mergeByDistance(scene.document, 0.001), true);
  assert.deepEqual(scene.updated, [a,b]);
  for (const mesh of [a,b]) {
    assert.equal(mesh.userData.hem.positions.length, 4);
    assert.equal(mesh.userData.hem.validateTopology({ allowSafeWarpedQuads: true }).valid, true);
    assert.equal(mesh.userData.hem.vertexSelection.size, 2);
  }
  assert.notEqual(a.userData.hem, b.userData.hem);
  assert.equal(untouched.userData.hem, originalUntouched);
  assert.deepEqual(scene.document.lastMergeByDistanceSummary, {
    distance: 0.001, meshCount: 2, mergedVertexCount: 4, mergedGroupCount: 4,
    removedDegenerateFaces: 0, removedDuplicateFaces: 0
  });
});

test('selected non-active participant merges while a selected mesh with no pairs remains untouched', () => {
  const active = makeMergeMesh('Active', { distance: 0.1 });
  const secondary = makeMergeMesh('Secondary', { distance: 0.0001 });
  const scene = makeScene([active,secondary]);
  const activeSource = active.userData.hem;
  assert.equal(MeshOperators.mergeByDistance(scene.document, 0.001), true);
  assert.equal(active.userData.hem, activeSource);
  assert.equal(secondary.userData.hem.positions.length, 4);
  assert.deepEqual(scene.updated, [secondary]);
  assert.equal(scene.document.lastMergeByDistanceSummary.meshCount, 1);
});

test('a later invalid participant rejects every group candidate before source replacement', () => {
  const valid = makeMergeMesh('Valid');
  const invalidHem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,-1,0],[0,0,1]],
    [[0,1,2],[1,0,3],[0,1,4]]
  );
  invalidHem.setSelectionMode('vertex');
  invalidHem.vertexSelection = new Set([0,1]);
  const invalid = { name: 'Invalid', visible: true, userData: { hem: invalidHem } };
  const beforeValid = topology(valid), beforeInvalid = topology(invalid);
  const validSource = valid.userData.hem, invalidSource = invalid.userData.hem;
  const scene = makeScene([valid,invalid]);
  assert.equal(MeshOperators.mergeByDistance(scene.document, 0.001), false);
  assert.equal(valid.userData.hem, validSource);
  assert.equal(invalid.userData.hem, invalidSource);
  assert.equal(topology(valid), beforeValid);
  assert.equal(topology(invalid), beforeInvalid);
  assert.deepEqual(scene.updated, []);
  assert.match(scene.document.lastMeshOperationError, /Invalid.*invalid topology/i);
});

test('merge invalidates UV topology annotations but preserves them on render rebuild rollback', () => {
  const a = makeMergeMesh('First');
  const b = makeMergeMesh('Second');
  const originalA = a.userData.hem, originalB = b.userData.hem;
  const seamA = [[0,1]], seamB = [[1,4]];
  const pinsB = [{ triangle: 0, vertex: 1 }];
  a.userData.bl3ndUVSeamEdges = seamA;
  a.userData.bl3ndUVSeamSignature = 'old-a';
  b.userData.bl3ndUVSeamEdges = seamB;
  b.userData.bl3ndUVSeamSignature = 'old-b';
  b.userData.bl3ndUVPinnedTriangles = pinsB;
  const originalGeometryB = { disposed: false, dispose() { this.disposed = true; } };
  const candidateGeometryB = { disposed: false, dispose() { this.disposed = true; } };
  b.geometry = originalGeometryB;
  let thrown = false;
  const scene = makeScene([a,b], {
    updateMesh(mesh) {
      if (mesh !== b) return;
      if (mesh.userData.hem !== originalB && !thrown) {
        thrown = true;
        mesh.geometry = candidateGeometryB;
        throw new Error('injected merge render failure');
      }
      if (mesh.userData.hem === originalB) throw new Error('injected source render recovery failure');
    }
  });
  assert.equal(MeshOperators.mergeByDistance(scene.document, 0.001), false);
  assert.equal(a.userData.hem, originalA);
  assert.equal(b.userData.hem, originalB);
  assert.equal(a.userData.bl3ndUVSeamEdges, seamA);
  assert.equal(a.userData.bl3ndUVSeamSignature, 'old-a');
  assert.equal(b.userData.bl3ndUVSeamEdges, seamB);
  assert.equal(b.userData.bl3ndUVSeamSignature, 'old-b');
  assert.equal(b.userData.bl3ndUVPinnedTriangles, pinsB);
  assert.equal(b.geometry, originalGeometryB);
  assert.equal(candidateGeometryB.disposed, true);
  assert.match(scene.document.lastMeshOperationError, /injected merge render failure/i);
});

test('successful merge clears stale UV corner/seam/pin data and keeps unrelated object data', () => {
  const mesh = makeMergeMesh('UV mesh');
  const seam = [[0,1]], pins = [{ triangle: 0 }];
  mesh.userData.bl3ndUVSeamEdges = seam;
  mesh.userData.bl3ndUVCornerOverrides = [{ corner: 0, uv: [0.25,0.75] }];
  mesh.userData.bl3ndUVPinnedTriangles = pins;
  mesh.userData.bl3ndCollectionId = 'collection-a';
  mesh.userData.bl3ndParentIndex = 4;
  const scene = makeScene([mesh]);
  assert.equal(MeshOperators.mergeByDistance(scene.document, 0.001), true);
  assert.equal('bl3ndUVSeamEdges' in mesh.userData, false);
  assert.equal('bl3ndUVCornerOverrides' in mesh.userData, false);
  assert.equal('bl3ndUVPinnedTriangles' in mesh.userData, false);
  assert.equal(mesh.userData.bl3ndCollectionId, 'collection-a');
  assert.equal(mesh.userData.bl3ndParentIndex, 4);
});

test('desktop/touch commands expose Merge by Distance with a visible distance control and nested Help topic', () => {
  assert.match(mainSource, /commandBus\.register\('mesh\.merge_by_distance'/);
  assert.match(mainSource, /MeshOperators\.mergeByDistance\(sceneDocument, distance\)/);
  assert.match(mainSource, /merge-by-distance-btn/);
  assert.match(mainSource, /mobile-merge-by-distance/);
  assert.match(htmlSource, /id="merge-distance"/);
  assert.match(htmlSource, /id="merge-by-distance-btn"/);
  assert.match(htmlSource, /id="mobile-merge-by-distance"/);
  assert.match(htmlSource, /<summary>Merge by Distance<\/summary>/);
});
