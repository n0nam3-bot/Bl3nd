import test from 'node:test';
import assert from 'node:assert/strict';
import { alignUVIslandToLongestBoundary, alignUVIslandToBoundaryEdge, findUVIslandBoundaryEdgeAtPoint, getUVIslandBoundaryEdges } from '../src/core/UVIslandAlignment.js';
import { readFile } from 'node:fs/promises';

const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const htmlSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function makeGeometry(positions, indices) {
  return {
    getAttribute(name) {
      return name === 'position' ? { array: new Float32Array(positions), itemSize: 3 } : null;
    },
    getIndex() { return { array: new Uint32Array(indices) }; }
  };
}

function quadFixture() {
  const positions = [0, 0, 0, 2, 1, 0, 3, 3, 0, 1, 2, 0];
  const indices = [0, 1, 2, 0, 2, 3];
  const corners = new Float32Array([
    0.2, 0.2, 0.5, 0.35, 0.65, 0.65,
    0.2, 0.2, 0.65, 0.65, 0.35, 0.5
  ]);
  const island = {
    id: 0,
    triangleIndices: [0, 1],
    cornerIndices: [0, 1, 2, 3, 4, 5],
    minU: 0.2, maxU: 0.65, minV: 0.2, maxV: 0.65
  };
  return { geometry: makeGeometry(positions, indices), corners, island };
}

function length(values, a, b) {
  return Math.hypot(values[b * 2] - values[a * 2], values[b * 2 + 1] - values[a * 2 + 1]);
}

test('aligns the longest real boundary edge horizontally and excludes the internal diagonal', () => {
  const { geometry, corners, island } = quadFixture();
  const result = alignUVIslandToLongestBoundary(corners, geometry, island);
  assert.ok(result);
  const [a, b] = result.boundaryEdgeCorners;
  assert.deepEqual([a, b], [0, 1], 'the longer internal diagonal must not be treated as a chart boundary');
  const du = result.cornerUVs[b * 2] - result.cornerUVs[a * 2];
  const dv = result.cornerUVs[b * 2 + 1] - result.cornerUVs[a * 2 + 1];
  assert.ok(Math.abs(dv) < 1e-6, `boundary edge should be horizontal, got dv=${dv}`);
  assert.ok(length(result.cornerUVs, a, b) > 0);
});

test('alignment preserves every pairwise island distance, area, orientation and source bytes', () => {
  const { geometry, corners, island } = quadFixture();
  const before = Array.from(corners);
  const result = alignUVIslandToLongestBoundary(corners, geometry, island);
  assert.ok(result);
  assert.deepEqual(Array.from(corners), before);
  for (let a = 0; a < island.cornerIndices.length; a++) {
    for (let b = a + 1; b < island.cornerIndices.length; b++) {
      const first = island.cornerIndices[a], second = island.cornerIndices[b];
      assert.ok(Math.abs(length(corners, first, second) - length(result.cornerUVs, first, second)) < 1e-6);
    }
  }
  const tri = [0, 1, 2];
  const area = values => {
    const [a, b, c] = tri;
    return (values[b * 2] - values[a * 2]) * (values[c * 2 + 1] - values[a * 2 + 1])
      - (values[b * 2 + 1] - values[a * 2 + 1]) * (values[c * 2] - values[a * 2]);
  };
  assert.ok(Math.sign(area(corners)) === Math.sign(area(result.cornerUVs)));
});

test('rejects malformed chart partitions, degenerate boundaries and non-manifold edge incidence', () => {
  const { geometry, corners, island } = quadFixture();
  assert.equal(alignUVIslandToLongestBoundary(corners, geometry, { ...island, cornerIndices: [0, 1] }), null);
  assert.equal(alignUVIslandToLongestBoundary(corners, geometry, { ...island, triangleIndices: [0, 0] }), null);
  assert.equal(alignUVIslandToLongestBoundary(corners, geometry, { ...island, cornerIndices: [0, 1, 2, 3, 4, 4] }), null);
  const degenerate = new Float32Array(corners);
  for (let i = 0; i < degenerate.length; i += 2) { degenerate[i] = 0.5; degenerate[i + 1] = 0.5; }
  assert.equal(alignUVIslandToLongestBoundary(degenerate, geometry, island), null);
  const badGeometry = makeGeometry([0,0,0, 1,0,0, 0,1,0], [0,1,2, 0,1,2, 0,1,2]);
  const badCorners = new Float32Array([0,0, 1,0, 0,1, 0,0, 1,0, 0,1, 0,0, 1,0, 0,1]);
  const badIsland = { triangleIndices: [0,1,2], cornerIndices: [0,1,2,3,4,5,6,7,8], minU:0,maxU:1,minV:0,maxV:1 };
  assert.equal(alignUVIslandToLongestBoundary(badCorners, badGeometry, badIsland), null);
});

test('rotation is deterministic and leaves corners outside the selected island untouched', () => {
  const { geometry, corners, island } = quadFixture();
  const allCorners = new Float32Array([...corners, 0.9, 0.9, 0.95, 0.9, 0.9, 0.95]);
  const expandedIsland = { ...island, cornerIndices: [...island.cornerIndices] };
  const expandedGeometry = makeGeometry([0,0,0,2,1,0,3,3,0,1,2,0, 4,4,0,5,4,0,4,5,0], [0,1,2,0,2,3,4,5,6]);
  const first = alignUVIslandToLongestBoundary(allCorners, expandedGeometry, expandedIsland);
  const second = alignUVIslandToLongestBoundary(allCorners, expandedGeometry, expandedIsland);
  assert.ok(first && second);
  assert.deepEqual(Array.from(first.cornerUVs), Array.from(second.cornerUVs));
  assert.deepEqual(Array.from(first.cornerUVs.slice(12)), Array.from(allCorners.slice(12)));
});


test('boundary-edge picking returns only true chart boundaries and ignores the triangulation diagonal', () => {
  const { geometry, corners, island } = quadFixture();
  const edges = getUVIslandBoundaryEdges(corners, geometry, island);
  assert.ok(edges);
  assert.equal(edges.length, 4, 'the two-triangle quad has four perimeter edges');
  assert.equal(edges.some(edge =>
    (edge.firstCorner === 2 && edge.secondCorner === 3)
    || (edge.firstCorner === 3 && edge.secondCorner === 2)), false);

  const hit = findUVIslandBoundaryEdgeAtPoint(corners, geometry, island, { u: 0.5, v: 0.575 }, { tileSize: 100, radius: 4 });
  assert.ok(hit);
  assert.deepEqual([hit.firstCorner, hit.secondCorner], [4, 5]);
  assert.ok(hit.distancePixels < 1e-6);

  const diagonalHit = findUVIslandBoundaryEdgeAtPoint(corners, geometry, island, { u: 0.425, v: 0.425 }, { tileSize: 100, radius: 3 });
  assert.equal(diagonalHit, null, 'an internal diagonal must not become a selectable edge');
});

test('a specifically selected shorter boundary edge aligns horizontally instead of the longest edge', () => {
  const { geometry, corners, island } = quadFixture();
  const before = Array.from(corners);
  const result = alignUVIslandToBoundaryEdge(corners, geometry, island, [4, 5]);
  assert.ok(result);
  assert.deepEqual(result.boundaryEdgeCorners, [4, 5]);
  const du = result.cornerUVs[10] - result.cornerUVs[8];
  const dv = result.cornerUVs[11] - result.cornerUVs[9];
  assert.ok(Math.abs(dv) < 1e-6, `selected boundary edge should be horizontal, got dv=${dv}`);
  assert.ok(Math.abs(du) > 0.1);
  assert.deepEqual(Array.from(corners), before);
});

test('specific alignment rejects an internal diagonal and malformed edge selections', () => {
  const { geometry, corners, island } = quadFixture();
  assert.equal(alignUVIslandToBoundaryEdge(corners, geometry, island, [2, 3]), null);
  assert.equal(alignUVIslandToBoundaryEdge(corners, geometry, island, [0, 0]), null);
  assert.equal(alignUVIslandToBoundaryEdge(corners, geometry, island, [0, 99]), null);
  assert.equal(alignUVIslandToBoundaryEdge(corners, geometry, island, [0]), null);
});

test('boundary-edge hit testing rejects malformed points and points outside the touch radius', () => {
  const { geometry, corners, island } = quadFixture();
  assert.equal(findUVIslandBoundaryEdgeAtPoint(corners, geometry, island, { u: NaN, v: 0.5 }), null);
  assert.equal(findUVIslandBoundaryEdgeAtPoint(corners, geometry, island, { u: 0.5, v: 0.5 }, { radius: -1 }), null);
  assert.equal(findUVIslandBoundaryEdgeAtPoint(corners, geometry, island, { u: 0.1, v: 0.95 }, { tileSize: 100, radius: 0.1 }), null);
});

test('UV preview offers an explicit boundary-edge selection mode and selected-edge alignment action', () => {
  assert.match(htmlSource, /id="uv-edge-select"/);
  assert.match(htmlSource, /id="uv-align-selected-edge"/);
  assert.match(mainSource, /findUVIslandBoundaryEdgeAtPoint\(corners, geometry, selectedIsland, point/);
  assert.match(mainSource, /alignUVIslandToBoundaryEdge\(corners, geometry, island, \[edge\.firstCorner, edge\.secondCorner\]\)/);
  assert.match(mainSource, /uvPreviewSelectedBoundaryEdge/);
});
