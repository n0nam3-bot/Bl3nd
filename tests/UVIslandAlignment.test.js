import test from 'node:test';
import assert from 'node:assert/strict';
import { alignUVIslandToLongestBoundary, alignUVIslandToBoundaryEdge, findUVIslandBoundaryEdgeAtPoint, getUVIslandBoundaryEdges, straightenUVIslandBoundaryChain, straightenUVIslandBoundaryChains, circularizeUVIslandBoundaryLoop, circularizeUVIslandBoundaryLoops } from '../src/core/UVIslandAlignment.js';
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

function curvedGridFixture(bottom = [0, 0.3, 0.3, 0], middleY = 1, topY = 2) {
  const width = 4, height = 3;
  const positions = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) positions.push(x, y === 0 ? bottom[x] : y === 1 ? middleY : topY, 0);
  }
  const indices = [];
  for (let y = 0; y < height - 1; y++) {
    for (let x = 0; x < width - 1; x++) {
      const a = y * width + x, b = a + 1, d = (y + 1) * width + x, c = d + 1;
      indices.push(a, b, c, a, c, d);
    }
  }
  const cornerUVs = new Float32Array(indices.flatMap(vertex => [positions[vertex * 3], positions[vertex * 3 + 1]]));
  const triangleIndices = Array.from({ length: indices.length / 3 }, (_, index) => index);
  const island = {
    id: 0,
    triangleIndices,
    cornerIndices: Array.from({ length: indices.length }, (_, index) => index),
    minU: 0, maxU: width - 1, minV: Math.min(...bottom), maxV: 2
  };
  const geometry = makeGeometry(positions, indices);
  const boundary = getUVIslandBoundaryEdges(cornerUVs, geometry, island);
  const lowerBoundary = boundary.filter(edge => [indices[edge.firstCorner], indices[edge.secondCorner]].every(vertex => vertex < width));
  const upperBoundary = boundary.filter(edge => [indices[edge.firstCorner], indices[edge.secondCorner]].every(vertex => vertex >= (height - 1) * width));
  return { positions, indices, cornerUVs, island, geometry, boundary, lowerBoundary, upperBoundary };
}

test('straightens a connected curved boundary chain and relaxes the chart interior without changing topology', async () => {
  const { positions, indices, cornerUVs, island, geometry, lowerBoundary } = curvedGridFixture();
  const before = Array.from(cornerUVs);
  const result = straightenUVIslandBoundaryChain(cornerUVs, geometry, island,
    lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]));
  assert.ok(result);
  assert.equal(result.edgeCount, 3);
  assert.equal(result.chainVertexCount, 4);
  assert.ok(result.movedVertexCount >= 4, 'the boundary plus interior vertices should receive displacement');
  assert.ok(result.iterations > 1, 'the interior harmonic solve should converge over multiple passes');
  assert.deepEqual(Array.from(cornerUVs), before, 'source UV data must remain unchanged');
  assert.equal(indices.length, 36, 'the source triangle index buffer remains unchanged');
  const cornerForVertex = new Map();
  for (let corner = 0; corner < indices.length; corner++) if (!cornerForVertex.has(indices[corner])) cornerForVertex.set(indices[corner], corner);
  const chain = [0, 1, 2, 3].map(vertex => {
    const corner = cornerForVertex.get(vertex);
    return [result.cornerUVs[corner * 2], result.cornerUVs[corner * 2 + 1]];
  });
  const [start, end] = [chain[0], chain.at(-1)];
  for (const [u, v] of chain.slice(1, -1)) {
    const cross = (u - start[0]) * (end[1] - start[1]) - (v - start[1]) * (end[0] - start[0]);
    assert.ok(Math.abs(cross) < 1e-5, 'every selected boundary vertex should lie on the straight endpoint segment');
  }
  assert.deepEqual(chain[0], [0, 0]);
  assert.deepEqual(chain.at(-1), [3, 0]);
  assert.ok(result.cornerUVs.every(Number.isFinite));
  for (let triangle = 0; triangle < island.triangleIndices.length; triangle++) {
    const base = triangle * 3;
    const area = values => {
      const a = base * 2, b = (base + 1) * 2, c = (base + 2) * 2;
      return (values[b] - values[a]) * (values[c + 1] - values[a + 1])
        - (values[b + 1] - values[a + 1]) * (values[c] - values[a]);
    };
    assert.ok(area(cornerUVs) * area(result.cornerUVs) > 0, `triangle ${triangle} must not flip`);
  }
});

test('straightens multiple separate open boundary chains in one shared interior relaxation', () => {
  const { indices, cornerUVs, island, geometry, lowerBoundary, upperBoundary } = curvedGridFixture();
  const selected = [...lowerBoundary, ...upperBoundary].map(edge => [edge.firstCorner, edge.secondCorner]);
  const result = straightenUVIslandBoundaryChains(cornerUVs, geometry, island, selected);
  assert.ok(result);
  assert.equal(result.chainCount, 2);
  assert.equal(result.edgeCount, 6);
  assert.equal(result.chainVertexCount, 8);
  assert.ok(result.movedVertexCount >= 4, 'the two boundary constraints should relax the shared interior');

  const cornersByVertex = new Map();
  for (let corner = 0; corner < indices.length; corner++) {
    if (!cornersByVertex.has(indices[corner])) cornersByVertex.set(indices[corner], corner);
  }
  for (const vertices of [[0, 1, 2, 3], [8, 9, 10, 11]]) {
    const points = vertices.map(vertex => {
      const corner = cornersByVertex.get(vertex);
      return [result.cornerUVs[corner * 2], result.cornerUVs[corner * 2 + 1]];
    });
    const start = points[0], end = points.at(-1);
    for (const [u, v] of points.slice(1, -1)) {
      const cross = (u - start[0]) * (end[1] - start[1]) - (v - start[1]) * (end[0] - start[0]);
      assert.ok(Math.abs(cross) < 1e-5, 'each selected chain must lie on its own endpoint chord');
    }
  }
  assert.equal(result.cornerUVs.length, cornerUVs.length);
});

test('multiple-chain straightening rejects a valid chain combined with an isolated edge', () => {
  const fixture = curvedGridFixture();
  const pair = edge => [edge.firstCorner, edge.secondCorner];
  const branch = [pair(fixture.lowerBoundary[0]), pair(fixture.lowerBoundary[1]), pair(fixture.upperBoundary[0])];
  assert.equal(straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, branch), null);
});

test('straightening rejects disconnected, closed, duplicate, internal and under-selected edge sets', () => {
  const fixture = curvedGridFixture();
  const pair = edge => [edge.firstCorner, edge.secondCorner];
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    [pair(fixture.lowerBoundary[0])]), null);
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    [pair(fixture.lowerBoundary[0]), pair(fixture.lowerBoundary[2])]), null, 'disconnected edges are not one chain');
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    fixture.boundary.map(pair)), null, 'a closed boundary loop has no stable straightening endpoints');
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    [pair(fixture.lowerBoundary[0]), pair(fixture.lowerBoundary[0])]), null);
  const internal = fixture.indices.findIndex((vertex, corner) => corner % 3 === 0 && vertex === 0);
  assert.ok(internal >= 0);
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    [[0, 2], pair(fixture.lowerBoundary[0])]), null, 'internal diagonals cannot join the boundary chain');
});

test('straightening rejects a candidate that would invert or collapse chart triangles', () => {
  const fixture = curvedGridFixture([0, 3, -2.5, 0], 2.7, 5);
  const result = straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island,
    fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]));
  assert.equal(result, null, 'a boundary displacement that folds the chart must be rejected');
});

test('straightening enforces bounded triangle and node budgets', () => {
  const fixture = curvedGridFixture();
  const edges = fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]);
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island, edges, { maxTriangles: 1 }), null);
  assert.equal(straightenUVIslandBoundaryChain(fixture.cornerUVs, fixture.geometry, fixture.island, edges, { maxNodes: 2 }), null);
});


test('straightens boundary chains around exact interior UV vertex pins', () => {
  const fixture = curvedGridFixture();
  const cornersByVertex = new Map();
  for (let corner = 0; corner < fixture.indices.length; corner++) {
    if (!cornersByVertex.has(fixture.indices[corner])) cornersByVertex.set(fixture.indices[corner], corner);
  }
  const pinnedCorner = cornersByVertex.get(5); // interior vertex in the 4x3 grid
  const beforePin = [fixture.cornerUVs[pinnedCorner * 2], fixture.cornerUVs[pinnedCorner * 2 + 1]];
  const result = straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island,
    fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]), { pinnedCornerIndices: [pinnedCorner] });
  assert.ok(result);
  assert.equal(result.pinnedAnchorCount, 1);
  assert.deepEqual([result.cornerUVs[pinnedCorner * 2], result.cornerUVs[pinnedCorner * 2 + 1]], beforePin,
    'the exact pinned UV coordinate must not move');
  const movedInteriorCorners = [...cornersByVertex.entries()]
    .filter(([vertex]) => vertex !== 5 && vertex >= 4 && vertex <= 7)
    .map(([, corner]) => corner);
  assert.ok(movedInteriorCorners.some(corner => Math.hypot(
    result.cornerUVs[corner * 2] - fixture.cornerUVs[corner * 2],
    result.cornerUVs[corner * 2 + 1] - fixture.cornerUVs[corner * 2 + 1]) > 1e-6),
  'un-pinned interior vertices should still relax around the fixed anchor');
});


test('keeps multiple independent UV vertex pins fixed during one shared relaxation', () => {
  const fixture = curvedGridFixture();
  const cornersByVertex = new Map();
  for (let corner = 0; corner < fixture.indices.length; corner++) {
    if (!cornersByVertex.has(fixture.indices[corner])) cornersByVertex.set(fixture.indices[corner], corner);
  }
  const pins = [cornersByVertex.get(5), cornersByVertex.get(6)];
  const anchorPositions = pins.map(corner => [fixture.cornerUVs[corner * 2], fixture.cornerUVs[corner * 2 + 1]]);
  const result = straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island,
    fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]), { pinnedCornerIndices: pins });
  assert.ok(result);
  assert.equal(result.pinnedAnchorCount, 2);
  pins.forEach((corner, index) => {
    assert.deepEqual([result.cornerUVs[corner * 2], result.cornerUVs[corner * 2 + 1]], anchorPositions[index]);
  });
});

test('allows a pinned boundary-chain endpoint but rejects a pinned intermediate chain corner', () => {
  const fixture = curvedGridFixture();
  const cornersByVertex = new Map();
  for (let corner = 0; corner < fixture.indices.length; corner++) {
    if (!cornersByVertex.has(fixture.indices[corner])) cornersByVertex.set(fixture.indices[corner], corner);
  }
  const edges = fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]);
  const endpoint = cornersByVertex.get(0);
  const endpointResult = straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [endpoint] });
  assert.ok(endpointResult, 'a fixed chain endpoint already lies at its own chord endpoint');
  assert.deepEqual([endpointResult.cornerUVs[endpoint * 2], endpointResult.cornerUVs[endpoint * 2 + 1]], [0, 0]);

  const intermediate = cornersByVertex.get(1);
  assert.equal(straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [intermediate] }), null,
  'a pinned intermediate chain node cannot be moved onto the endpoint chord');
});

test('rejects malformed or duplicate UV pin corner constraints', () => {
  const fixture = curvedGridFixture();
  const edges = fixture.lowerBoundary.map(edge => [edge.firstCorner, edge.secondCorner]);
  assert.equal(straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [fixture.cornerUVs.length / 2] }), null);
  assert.equal(straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [4, 4] }), null);
  assert.equal(straightenUVIslandBoundaryChains(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [1.5] }), null);
});

test('UV Editor enables boundary-chain straightening on vertex-pinned charts and passes anchors to the solver', () => {
  assert.match(mainSource, /selectedIslandBoundaryAvailable/);
  assert.match(mainSource, /straightenUVIslandBoundaryChains\([\s\S]{0,500}pinnedCornerIndices/);
  assert.match(mainSource, /getPinnedUVIslandIds\(state\.islands, object\.userData\?\.bl3ndUVPinnedTriangles \|\| \[\]\)/);
  assert.match(htmlSource, /Vertex pins stay at their exact UV coordinates as hard anchors during relaxation/);
});

test('UV Editor exposes the connected-boundary straightening action through CommandBus', () => {
  assert.ok(htmlSource.includes('id="uv-straighten-boundary"'));
  assert.match(htmlSource, /Straighten Selected Boundary/);
  assert.match(mainSource, /uvPreviewSelectedBoundaryEdges/);
  assert.match(mainSource, /straightenUVIslandBoundaryChains\(/);
  assert.match(mainSource, /commandBus\.register\('object\.straighten_uv_boundary'/);
  assert.match(mainSource, /run\('object\.straighten_uv_boundary'/);
});


function closedBoundaryFanFixture() {
  const positions = [
    1, 1, 0,
    0, 0, 0,
    2.4, 0.1, 0,
    2, 2.2, 0,
    -0.2, 1.6, 0
  ];
  const indices = [0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 1];
  const cornerUVs = new Float32Array(indices.flatMap(vertex => [positions[vertex * 3], positions[vertex * 3 + 1]]));
  const triangleIndices = [0, 1, 2, 3];
  const island = {
    id: 0,
    triangleIndices,
    cornerIndices: Array.from({ length: indices.length }, (_, index) => index),
    minU: -0.2, maxU: 2.4, minV: 0, maxV: 2.2
  };
  const geometry = makeGeometry(positions, indices);
  const boundary = getUVIslandBoundaryEdges(cornerUVs, geometry, island);
  return { positions, indices, cornerUVs, island, geometry, boundary };
}


function closedTwoLoopAnnulusFixture() {
  const positions = [
    0, 0, 0, 4, 0, 0, 4, 4, 0, 0, 4, 0,
    1, 1, 0, 3, 1, 0, 3, 3, 0, 1, 3, 0
  ];
  const indices = [];
  for (let corner = 0; corner < 4; corner++) {
    const next = (corner + 1) % 4;
    const outerA = corner, outerB = next, innerA = 4 + corner, innerB = 4 + next;
    indices.push(outerA, outerB, innerB, outerA, innerB, innerA);
  }
  const cornerUVs = new Float32Array(indices.flatMap(vertex => [positions[vertex * 3], positions[vertex * 3 + 1]]));
  const island = {
    id: 0,
    triangleIndices: Array.from({ length: indices.length / 3 }, (_, index) => index),
    cornerIndices: Array.from({ length: indices.length }, (_, index) => index),
    minU: 0, maxU: 4, minV: 0, maxV: 4
  };
  const geometry = makeGeometry(positions, indices);
  const boundary = getUVIslandBoundaryEdges(cornerUVs, geometry, island);
  return { positions, indices, cornerUVs, island, geometry, boundary };
}

test('circularizes one complete closed UV boundary loop with perimeter-preserving radius and retained winding', () => {
  const { positions, indices, cornerUVs, island, geometry, boundary } = closedBoundaryFanFixture();
  assert.equal(boundary.length, 4);
  const before = Array.from(cornerUVs);
  const originalPerimeter = boundary.reduce((sum, edge) => sum + Math.hypot(edge.du, edge.dv), 0);
  const result = circularizeUVIslandBoundaryLoop(cornerUVs, geometry, island,
    boundary.map(edge => [edge.firstCorner, edge.secondCorner]));
  assert.ok(result);
  assert.equal(result.edgeCount, 4);
  assert.equal(result.boundaryVertexCount, 4);
  assert.ok(result.movedVertexCount >= 4);
  assert.ok(Math.abs(result.radius - originalPerimeter / (Math.PI * 2)) < 1e-6);
  assert.deepEqual(Array.from(cornerUVs), before, 'source UV coordinates remain immutable');

  const firstCornerForVertex = new Map();
  for (let corner = 0; corner < indices.length; corner++) if (!firstCornerForVertex.has(indices[corner])) firstCornerForVertex.set(indices[corner], corner);
  const boundaryVertices = [1, 2, 3, 4].map(vertex => {
    const corner = firstCornerForVertex.get(vertex);
    return [result.cornerUVs[corner * 2], result.cornerUVs[corner * 2 + 1]];
  });
  const center = [
    [1, 2, 3, 4].reduce((sum, vertex) => sum + positions[vertex * 3], 0) / 4,
    [1, 2, 3, 4].reduce((sum, vertex) => sum + positions[vertex * 3 + 1], 0) / 4
  ];
  const radii = boundaryVertices.map(point => Math.hypot(point[0] - center[0], point[1] - center[1]));
  assert.ok(radii.every(radius => Math.abs(radius - result.radius) < 1e-5), 'loop vertices lie on one circle');

  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const old = [0, 1, 2].map(offset => [before[(base + offset) * 2], before[(base + offset) * 2 + 1]]);
    const next = [0, 1, 2].map(offset => [result.cornerUVs[(base + offset) * 2], result.cornerUVs[(base + offset) * 2 + 1]]);
    const cross = points => (points[1][0] - points[0][0]) * (points[2][1] - points[0][1])
      - (points[1][1] - points[0][1]) * (points[2][0] - points[0][0]);
    assert.ok(cross(old) * cross(next) > 0, 'triangle winding remains unchanged');
    assert.ok(Math.abs(cross(next)) >= Math.abs(cross(old)) * 0.002, 'triangle retains its minimum area');
  }
});

test('circularizes nested UV boundary loops independently while preserving triangle winding', () => {
  const { indices, cornerUVs, island, geometry, boundary } = closedTwoLoopAnnulusFixture();
  const result = circularizeUVIslandBoundaryLoops(cornerUVs, geometry, island,
    boundary.map(edge => [edge.firstCorner, edge.secondCorner]));
  assert.ok(result);
  assert.equal(result.loopCount, 2);
  const firstCornerByVertex = new Map();
  for (let corner = 0; corner < indices.length; corner++) {
    if (!firstCornerByVertex.has(indices[corner])) firstCornerByVertex.set(indices[corner], corner);
  }
  const radiusFor = vertices => {
    const points = vertices.map(vertex => {
      const corner = firstCornerByVertex.get(vertex);
      return [result.cornerUVs[corner * 2], result.cornerUVs[corner * 2 + 1]];
    });
    const center = [2, 2];
    const radii = points.map(point => Math.hypot(point[0] - center[0], point[1] - center[1]));
    assert.ok(radii.every(radius => Math.abs(radius - radii[0]) < 1e-5));
    return radii[0];
  };
  assert.ok(Math.abs(radiusFor([0, 1, 2, 3]) - 16 / (Math.PI * 2)) < 1e-5);
  assert.ok(Math.abs(radiusFor([4, 5, 6, 7]) - 8 / (Math.PI * 2)) < 1e-5);
  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const area = values => {
      const a = [values[base * 2], values[base * 2 + 1]];
      const b = [values[(base + 1) * 2], values[(base + 1) * 2 + 1]];
      const c = [values[(base + 2) * 2], values[(base + 2) * 2 + 1]];
      return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    };
    assert.ok(area(cornerUVs) * area(result.cornerUVs) > 0, `triangle ${triangle} keeps its winding`);
  }
});

test('circular UV boundary relaxation preserves interior pins but rejects pins on the selected loop', () => {
  const fixture = closedBoundaryFanFixture();
  const edges = fixture.boundary.map(edge => [edge.firstCorner, edge.secondCorner]);
  const centerCorner = 0;
  const result = circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [centerCorner] });
  assert.ok(result);
  assert.deepEqual([result.cornerUVs[centerCorner * 2], result.cornerUVs[centerCorner * 2 + 1]], [1, 1]);
  const boundaryCorner = fixture.boundary[0].firstCorner;
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { pinnedCornerIndices: [boundaryCorner] }), null);
});

test('closed-boundary circularization rejects open, disconnected, branched, internal and malformed selections', () => {
  const fixture = closedBoundaryFanFixture();
  const edges = fixture.boundary.map(edge => [edge.firstCorner, edge.secondCorner]);
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, edges.slice(0, 3)), null);
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, [edges[0], edges[1], edges[2], edges[0]]), null);
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, [...edges, [0, 2]]), null);
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, [[0, 2], ...edges.slice(0, 3)]), null);
  assert.equal(circularizeUVIslandBoundaryLoop(fixture.cornerUVs, fixture.geometry, fixture.island, edges,
    { maxTriangles: 2 }), null);
  const annulus = closedTwoLoopAnnulusFixture();
  assert.equal(annulus.boundary.length, 8);
  const result = circularizeUVIslandBoundaryLoops(annulus.cornerUVs, annulus.geometry, annulus.island,
    annulus.boundary.map(edge => [edge.firstCorner, edge.secondCorner]));
  assert.ok(result, 'two complete nested boundary loops circularize together');
  assert.equal(result.loopCount, 2);
  assert.equal(result.edgeCount, 8);
  assert.equal(result.boundaryVertexCount, 8);
  const sortedRadii = [...result.radii].sort((a, b) => a - b);
  assert.ok(Math.abs(sortedRadii[0] - 8 / (Math.PI * 2)) < 1e-5);
  assert.ok(Math.abs(sortedRadii[1] - 16 / (Math.PI * 2)) < 1e-5);
  assert.equal(result.radius, null, 'multi-loop result reports per-loop radii');
  assert.equal(circularizeUVIslandBoundaryLoops(annulus.cornerUVs, annulus.geometry, annulus.island,
    annulus.boundary.map(edge => [edge.firstCorner, edge.secondCorner]),
    { pinnedCornerIndices: [annulus.boundary[0].firstCorner] }), null,
  'a pin on any selected loop rejects the complete multi-loop operation');

  const outerEdges = annulus.boundary.filter(edge => annulus.indices[edge.firstCorner] < 4 && annulus.indices[edge.secondCorner] < 4);
  const innerEdges = annulus.boundary.filter(edge => annulus.indices[edge.firstCorner] >= 4 && annulus.indices[edge.secondCorner] >= 4);
  assert.equal(outerEdges.length, 4);
  assert.equal(innerEdges.length, 4);
  assert.equal(circularizeUVIslandBoundaryLoops(annulus.cornerUVs, annulus.geometry, annulus.island,
    [...outerEdges, ...innerEdges.slice(0, 3)].map(edge => [edge.firstCorner, edge.secondCorner])), null,
  'a complete loop plus an incomplete second loop rejects atomically');

  const shiftedPositions = [
    0, 0, 0, 4, 0, 0, 4, 4, 0, 0, 4, 0,
    0.1, 0.1, 0, 3.9, 0.1, 0, 3.9, 2.1, 0, 0.1, 2.1, 0
  ];
  const shiftedCorners = new Float32Array(annulus.indices.flatMap(vertex => [shiftedPositions[vertex * 3], shiftedPositions[vertex * 3 + 1]]));
  assert.equal(circularizeUVIslandBoundaryLoops(shiftedCorners, makeGeometry(shiftedPositions, annulus.indices), annulus.island,
    annulus.boundary.map(edge => [edge.firstCorner, edge.secondCorner])), null,
  'rejects circular target loops that would change original nesting');

  const bowTie = closedBoundaryFanFixture();
  const uvByVertex = [[0.8, 1.5], [0, 0], [3, 3], [0, 2], [2, 0]];
  const crossingCorners = new Float32Array(bowTie.indices.flatMap(vertex => uvByVertex[vertex]));
  assert.equal(circularizeUVIslandBoundaryLoops(crossingCorners, bowTie.geometry, bowTie.island,
    bowTie.boundary.map(edge => [edge.firstCorner, edge.secondCorner])), null,
  'rejects a self-intersecting source boundary instead of hiding the invalid UV chart');
});

test('UV Editor exposes multi-loop circularization as a direct undoable action', () => {
  assert.ok(htmlSource.includes('id="uv-circularize-boundary"'));
  assert.match(htmlSource, /Circularize Selected Boundaries/);
  assert.match(mainSource, /circularizeUVIslandBoundaryLoops\(/);
  assert.match(mainSource, /run\('object\.circularize_uv_boundary'/);
  assert.match(mainSource, /commandBus\.register\('object\.circularize_uv_boundary'/);
});
