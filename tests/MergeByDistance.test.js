import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import {
  DEFAULT_MERGE_DISTANCE, MAX_MERGE_DISTANCE, clampMergeDistance,
  mergeSelectedVerticesByDistance
} from '../src/core/MergeByDistance.js';

function pairedTriangles(mode = 'vertex') {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,0.0001,0],[1,0.0001,0],[0,-1,0]],
    [[0,1,2],[4,3,5]]
  );
  hem.setSelectionMode(mode);
  if (mode === 'vertex') hem.vertexSelection = new Set([0,1,3,4]);
  if (mode === 'face') hem.faceSelection = new Set([0,1]);
  if (mode === 'edge') {
    const first = hem.edges.find(edge => edge.vertices[0] === 0 && edge.vertices[1] === 1);
    const second = hem.edges.find(edge => edge.vertices[0] === 3 && edge.vertices[1] === 4);
    hem.edgeSelection = new Set([first.id, second.id]);
  }
  return hem;
}

const topology = hem => JSON.stringify({ positions: hem.positions, faces: hem.faces });

test('vertex Merge by Distance welds selected duplicates into a manifold shared edge', () => {
  const source = pairedTriangles();
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, true);
  assert.equal(result.mergedVertexCount, 2);
  assert.equal(result.mergedGroupCount, 2);
  assert.equal(result.beforeVertexCount, 6);
  assert.equal(result.afterVertexCount, 4);
  assert.deepEqual(result.candidate.faces, [[0,1,2],[1,0,3]]);
  assert.equal(result.candidate.validateTopology({ allowSafeWarpedQuads: true }).valid, true);
  assert.equal(result.candidate.vertexSelection.size, 2);
  assert.equal(source.positions.length, 6);
});

test('Edge Select resolves selected edge endpoints and remaps surviving edge selection', () => {
  const source = pairedTriangles('edge');
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, true);
  assert.equal(result.mergedVertexCount, 2);
  assert.equal(result.candidate.selectionMode, 'edge');
  assert.equal(result.candidate.edgeSelection.size, 1);
  assert.deepEqual([...result.candidate.edgeSelection].map(id => result.candidate.edges[id].vertices).sort(), [[0,1]]);
});

test('Face Select resolves only selected face vertices and keeps their face selection', () => {
  const source = pairedTriangles('face');
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, true);
  assert.equal(result.mergedVertexCount, 2);
  assert.deepEqual([...result.candidate.faceSelection], [0,1]);
});

test('distance zero merges exact selected duplicates but does not merge nearby points', () => {
  const source = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,0,0.00001],[1,0,0],[0,-1,0]],
    [[0,1,2],[4,3,5]]
  );
  source.setSelectionMode('vertex');
  source.vertexSelection = new Set([0,1,3,4]);
  const result = mergeSelectedVerticesByDistance(source, 0);
  assert.equal(result.changed, true);
  assert.equal(result.mergedVertexCount, 1);
  assert.equal(result.afterVertexCount, 5);
});

test('anchored clusters prevent a near-vertex chain from bridging a larger gap', () => {
  const source = new HalfEdgeMesh(
    [[0,0,0],[0.0008,0,0],[0.0016,0,0],[0,1,0],[-1,0,0],[0.0008,1,0],[1,0,0],[0.0016,1,0],[2,0,0]],
    [[0,3,4],[1,5,6],[2,7,8]]
  );
  source.setSelectionMode('vertex');
  source.vertexSelection = new Set([0,1,2]);
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, true);
  assert.equal(result.mergedVertexCount, 1);
  assert.equal(result.afterVertexCount, 8);
});

test('newly degenerate/duplicate faces are removed and unused vertices are compacted', () => {
  const source = new HalfEdgeMesh(
    [[0,0,0],[0.0001,0,0],[0,1,0],[0,0,1]],
    [[0,2,1],[0,1,3],[1,2,3],[2,0,3]]
  );
  source.setSelectionMode('vertex');
  source.vertexSelection = new Set([0,1]);
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, true);
  assert.equal(result.removedDegenerateFaces, 2);
  assert.equal(result.removedDuplicateFaces, 1);
  assert.deepEqual(result.candidate.faces, [[0,1,2]]);
  assert.equal(result.candidate.positions.length, 3);
  assert.deepEqual([...result.candidate.vertexSelection], [0]);
  assert.equal(result.candidate.validateTopology({ allowSafeWarpedQuads: true }).valid, true);
});

test('unselected nearby vertices are never pulled into a merge cluster', () => {
  const source = pairedTriangles();
  source.vertexSelection = new Set([0,1]);
  const result = mergeSelectedVerticesByDistance(source, 0.001);
  assert.equal(result.changed, false);
  assert.match(result.reason, /No selected vertices/);
  assert.equal(source.positions.length, 6);
});

test('no selected components and no nearby selected pairs are safe no-ops', () => {
  const source = pairedTriangles();
  source.vertexSelection.clear();
  assert.equal(mergeSelectedVerticesByDistance(source, 0.001).changed, false);
  const far = pairedTriangles();
  assert.match(mergeSelectedVerticesByDistance(far, 0.00001).reason, /No selected vertices/);
});

test('invalid source topology rejects before creating a candidate', () => {
  const source = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,-1,0],[0,0,1]],
    [[0,1,2],[1,0,3],[0,1,4]]
  );
  source.setSelectionMode('vertex');
  source.vertexSelection = new Set([0,1]);
  const before = topology(source);
  const result = mergeSelectedVerticesByDistance(source, 0.01);
  assert.equal(result.changed, false);
  assert.match(result.reason, /invalid topology/i);
  assert.equal(topology(source), before);
});

test('malformed selected edge or face records reject without throwing or mutating', () => {
  const edgeSource = pairedTriangles('edge');
  const edgeId = [...edgeSource.edgeSelection][0];
  edgeSource.edges[edgeId] = null;
  const edgeResult = mergeSelectedVerticesByDistance(edgeSource, 0.001);
  assert.equal(edgeResult.changed, false);
  assert.match(edgeResult.reason, /malformed selected edge/i);

  const faceSource = pairedTriangles('face');
  faceSource.faces[0] = null;
  const faceResult = mergeSelectedVerticesByDistance(faceSource, 0.001);
  assert.equal(faceResult.changed, false);
  assert.match(faceResult.reason, /malformed selected face/i);
});

test('distance normalization is finite and bounded', () => {
  assert.equal(DEFAULT_MERGE_DISTANCE, 0.001);
  assert.equal(clampMergeDistance(undefined), 0.001);
  assert.equal(clampMergeDistance('0.25'), 0.25);
  assert.equal(clampMergeDistance(-1), 0);
  assert.equal(clampMergeDistance(MAX_MERGE_DISTANCE * 2), MAX_MERGE_DISTANCE);
  assert.equal(clampMergeDistance(Infinity), DEFAULT_MERGE_DISTANCE);
  assert.equal(clampMergeDistance(Symbol('bad')), DEFAULT_MERGE_DISTANCE);
});
