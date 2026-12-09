import test from 'node:test';
import assert from 'node:assert/strict';
import { averageSelectionPoints, getEditSelectionLocalCenters } from '../src/core/SelectionCenter.js';

const hem = ({ selectionMode, vertexSelection = [], edgeSelection = [], faceSelection = [], positions, edges = [], faces = [], triangles = {} }) => ({
  selectionMode,
  vertexSelection: new Set(vertexSelection),
  edgeSelection: new Set(edgeSelection),
  faceSelection: new Set(faceSelection),
  positions,
  edges,
  faces,
  triangulateFace: faceId => triangles[faceId] || []
});

test('Vertex selection returns each selected local point in stable ID order', () => {
  const mesh = hem({
    selectionMode: 'vertex', vertexSelection: [2, 0],
    positions: [[0, 2, 4], [99, 99, 99], [4, 6, 8]], faces: []
  });
  assert.deepEqual(getEditSelectionLocalCenters(mesh), [[0, 2, 4], [4, 6, 8]]);
  assert.deepEqual(averageSelectionPoints(getEditSelectionLocalCenters(mesh)), [2, 4, 6]);
});

test('Edge selection averages edge midpoints and does not overweight shared endpoints', () => {
  const mesh = hem({
    selectionMode: 'edge', edgeSelection: [1, 0],
    positions: [[0, 0, 0], [2, 0, 0], [2, 4, 0]],
    edges: [{ vertices: [0, 1] }, { vertices: [1, 2] }], faces: []
  });
  assert.deepEqual(getEditSelectionLocalCenters(mesh), [[1, 0, 0], [2, 2, 0]]);
  assert.deepEqual(averageSelectionPoints(getEditSelectionLocalCenters(mesh)), [1.5, 1, 0]);
});

test('Face selection uses area-weighted triangle centroids, including unequal triangle areas', () => {
  const mesh = hem({
    selectionMode: 'face', faceSelection: [0],
    positions: [[0, 0, 0], [4, 0, 0], [0, 2, 0], [4, 1, 0]],
    faces: [[0, 1, 2, 3]],
    triangles: { 0: [[0, 1, 2], [1, 3, 2]] }
  });
  const [center] = getEditSelectionLocalCenters(mesh);
  assert.ok(Math.abs(center[0] - 16 / 9) < 1e-12);
  assert.ok(Math.abs(center[1] - 7 / 9) < 1e-12);
  assert.ok(Math.abs(center[2]) < 1e-12);
  assert.deepEqual(averageSelectionPoints([center]), center);
});

test('Multiple selected face centers are equally weighted after each face area centroid is computed', () => {
  const mesh = hem({
    selectionMode: 'face', faceSelection: [1, 0],
    positions: [[0, 0, 0], [2, 0, 0], [0, 2, 0], [10, 0, 0], [12, 0, 0], [10, 2, 0]],
    faces: [[0, 1, 2], [3, 4, 5]],
    triangles: { 0: [[0, 1, 2]], 1: [[3, 4, 5]] }
  });
  const centers = getEditSelectionLocalCenters(mesh);
  assert.deepEqual(centers, [[2 / 3, 2 / 3, 0], [10 + 2 / 3, 2 / 3, 0]]);
  const average = averageSelectionPoints(centers);
  assert.ok(Math.abs(average[0] - (5 + 2 / 3)) < 1e-12);
  assert.ok(Math.abs(average[1] - 2 / 3) < 1e-12);
  assert.equal(average[2], 0);
});

test('Empty, stale, invalid and degenerate selections fail closed', () => {
  assert.equal(getEditSelectionLocalCenters(hem({ selectionMode: 'vertex', positions: [], faces: [] })), null);
  assert.equal(getEditSelectionLocalCenters(hem({ selectionMode: 'vertex', vertexSelection: [4], positions: [[0, 0, 0]], faces: [] })), null);
  assert.equal(getEditSelectionLocalCenters(hem({ selectionMode: 'edge', edgeSelection: [0], positions: [[0, 0, 0]], edges: [{ vertices: [0, 2] }], faces: [] })), null);
  assert.equal(getEditSelectionLocalCenters(hem({ selectionMode: 'face', faceSelection: [0], positions: [[0, 0, 0], [1, 0, 0], [2, 0, 0]], faces: [[0, 1, 2]], triangles: { 0: [[0, 1, 2]] } })), null);
  assert.equal(averageSelectionPoints([]), null);
  assert.equal(averageSelectionPoints([[0, 0, 0], [NaN, 1, 2]]), null);
});
