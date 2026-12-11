import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import {
  optimizeExistingUVLayout,
  UV_ATLAS_STRETCH_EDIT_LIMITS,
  UV_ATLAS_STRETCH_LARGE_LIMITS
} from '../src/core/UVAtlasStretchEditing.js';

class Attribute {
  constructor(array, itemSize) {
    this.array = new Float32Array(array);
    this.itemSize = itemSize;
    this.count = this.array.length / itemSize;
  }
}

class Geometry {
  constructor(positions, indices, uvs) {
    this.attributes = {
      position: new Attribute(positions, 3),
      uv: new Attribute(uvs, 2)
    };
    this.index = { array: new Uint32Array(indices), count: indices.length };
  }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
}

function makeGrid(chartIndex, chartColumn, chartRow) {
  const positions = [], uvs = [], indices = [];
  const curvature = chartIndex < 3 ? 0.82 : 0.28;
  const uvOriginU = 0.02 + chartColumn * 0.24;
  const uvOriginV = 0.02 + chartRow * 0.24;
  const uvScale = 0.18;
  const surfaceScale = 1;
  for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
    const u = x / 3, v = y / 2;
    positions.push(
      chartColumn * 5 + u * 3 * surfaceScale,
      chartRow * 4 + v * 2 * surfaceScale,
      Math.sin(u * 8 + chartIndex * 0.13) * Math.cos(v * 5) * curvature
    );
    uvs.push(uvOriginU + u * uvScale, uvOriginV + v * uvScale);
  }
  for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) {
    const a = y * 4 + x, b = a + 1, c = a + 5, d = a + 4;
    indices.push(a, b, c, a, c, d);
  }
  return { positions, uvs, indices };
}

function makeIsland(id, triangleIndices, corners) {
  const cornerIndices = triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]);
  const uv = cornerIndices.map(corner => [corners[corner * 2], corners[corner * 2 + 1]]);
  return {
    id,
    triangleIndices,
    cornerIndices,
    minU: Math.min(...uv.map(point => point[0])),
    minV: Math.min(...uv.map(point => point[1])),
    maxU: Math.max(...uv.map(point => point[0])),
    maxV: Math.max(...uv.map(point => point[1]))
  };
}

function largeAtlas(chartCount = 16) {
  const positions = [], indices = [], cornerUVs = [], islands = [];
  let vertexOffset = 0, triangleOffset = 0;
  for (let chartIndex = 0; chartIndex < chartCount; chartIndex++) {
    const chart = makeGrid(chartIndex, chartIndex % 4, Math.floor(chartIndex / 4));
    positions.push(...chart.positions);
    indices.push(...chart.indices.map(vertex => vertex + vertexOffset));
    for (const vertex of chart.indices) cornerUVs.push(...chart.uvs.slice(vertex * 2, vertex * 2 + 2));
    const triangles = Array.from({ length: chart.indices.length / 3 }, (_, index) => triangleOffset + index);
    islands.push(makeIsland(chartIndex, triangles, cornerUVs));
    vertexOffset += chart.positions.length / 3;
    triangleOffset += chart.indices.length / 3;
  }
  const geometry = new Geometry(positions, indices, cornerUVs);
  return {
    geometry,
    islands,
    corners: new Float32Array(cornerUVs),
    positions: new Float32Array(positions),
    indices: new Uint32Array(indices)
  };
}

function cornersForIsland(corners, island) {
  return island.cornerIndices.flatMap(corner => [corners[corner * 2], corners[corner * 2 + 1]]);
}

test('larger-atlas tier deterministically refines a 16-chart authored atlas within its evaluation budget', () => {
  const data = largeAtlas();
  const source = Array.from(data.corners);
  const sourcePositions = Array.from(data.positions);
  const sourceIndices = Array.from(data.indices);
  assert.equal(data.islands.length, 16);
  assert.equal(data.indices.length / 3, 192);

  const first = optimizeExistingUVLayout(
    data.geometry, data.islands, data.corners, [], UV_ATLAS_STRETCH_LARGE_LIMITS
  );
  const second = optimizeExistingUVLayout(
    data.geometry, data.islands, data.corners, [], UV_ATLAS_STRETCH_LARGE_LIMITS
  );

  assert.equal(first.ok, true, first.reason);
  assert.equal(second.ok, true, second.reason);
  assert.equal(first.candidateCharts, 3);
  assert.equal(first.availableCandidateCharts, 16);
  assert.equal(first.deferredCandidateCharts, 13);
  assert.deepEqual(first.candidateChartIndexes, [0, 1, 2], 'only the three highest atlas-distortion contributors are optimized');
  assert.ok(first.iterationsPerChart <= 8);
  assert.ok(first.triangleEvaluationBudget <= 540000);
  assert.ok(first.after < first.before);
  assert.ok(first.cornerUVs.every(value => Number.isFinite(value) && value >= -1e-6 && value <= 1 + 1e-6));
  assert.deepEqual(Array.from(first.cornerUVs), Array.from(second.cornerUVs));
  assert.deepEqual(first.candidateChartIndexes, second.candidateChartIndexes);
  assert.deepEqual(Array.from(data.corners), source, 'source UVs remain immutable');
  assert.deepEqual(Array.from(data.positions), sourcePositions, 'mesh positions remain immutable');
  assert.deepEqual(Array.from(data.indices), sourceIndices, 'source topology remains immutable');
});

test('larger-atlas tier retains deferred charts as exact fixed obstacles during repacking', () => {
  const data = largeAtlas();
  const result = optimizeExistingUVLayout(
    data.geometry, data.islands, data.corners, [], UV_ATLAS_STRETCH_LARGE_LIMITS
  );
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.fixedCharts, 13);
  const moved = new Set(result.candidateChartIndexes);
  for (const island of data.islands) {
    if (moved.has(island.id)) continue;
    assert.deepEqual(cornersForIsland(result.cornerUVs, island), cornersForIsland(data.corners, island));
  }
});

test('default small-atlas limits remain unchanged and larger work needs explicit tier settings', () => {
  const data = largeAtlas();
  const defaultResult = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);
  assert.equal(defaultResult.ok, false);
  assert.match(defaultResult.reason, /1–8/);
  assert.equal(UV_ATLAS_STRETCH_EDIT_LIMITS.maxCharts, 8);
  assert.equal(UV_ATLAS_STRETCH_EDIT_LIMITS.maxTriangles, 512);
  assert.equal(UV_ATLAS_STRETCH_EDIT_LIMITS.maxVertices, 4096);
  assert.equal(UV_ATLAS_STRETCH_LARGE_LIMITS.maxCharts, 16);
  assert.equal(UV_ATLAS_STRETCH_LARGE_LIMITS.maxTriangles, 1200);
  assert.equal(UV_ATLAS_STRETCH_LARGE_LIMITS.maxVertices, 6000);
  assert.equal(UV_ATLAS_STRETCH_LARGE_LIMITS.maxCandidateCharts, 3);
  assert.equal(UV_ATLAS_STRETCH_LARGE_LIMITS.maxTriangleEvaluations, 540000);
});

test('larger-atlas tier rejects chart, triangle and used-vertex counts over its caps', () => {
  const tooManyCharts = largeAtlas(17);
  const chartResult = optimizeExistingUVLayout(
    tooManyCharts.geometry, tooManyCharts.islands, tooManyCharts.corners, [], UV_ATLAS_STRETCH_LARGE_LIMITS
  );
  assert.equal(chartResult.ok, false);
  assert.match(chartResult.reason, /1–16/);

  const tooManyTriangles = largeAtlas(16);
  const largeCount = largeAtlas(16);
  assert.ok(tooManyTriangles.indices.length / 3 <= 1200);
  // Direct limit override check keeps the source fixture small while proving the triangle gate is enforced.
  const triangleResult = optimizeExistingUVLayout(
    largeCount.geometry, largeCount.islands, largeCount.corners, [],
    { ...UV_ATLAS_STRETCH_LARGE_LIMITS, maxTriangles: 100 }
  );
  assert.equal(triangleResult.ok, false);
  assert.match(triangleResult.reason, /100 triangles/);

  const vertexResult = optimizeExistingUVLayout(
    largeCount.geometry, largeCount.islands, largeCount.corners, [],
    { ...UV_ATLAS_STRETCH_LARGE_LIMITS, maxVertices: 100 }
  );
  assert.equal(vertexResult.ok, false);
  assert.match(vertexResult.reason, /100 source-vertex/);
});

test('UI reuses the same UV-corner CommandBus commit and exposes the larger-atlas cap in Help', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const main = readFileSync(resolve(root, 'src/main.js'), 'utf8');
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const helper = readFileSync(resolve(root, 'src/core/UVAtlasStretchEditing.js'), 'utf8');
  const optimizer = readFileSync(resolve(root, 'src/core/UVStretchOptimizer.js'), 'utf8');
  const worker = readFileSync(resolve(root, 'sw.js'), 'utf8');
  const release = JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8')).version;

  assert.match(main, /UV_ATLAS_STRETCH_LARGE_LIMITS/);
  assert.match(main, /Optimize Larger UV Atlas/);
  assert.match(main, /run\('object\.set_uv_corner_overrides', \{ cornerUVs: Array\.from\(result\.cornerUVs\), object \}\)/);
  assert.match(main, /result\.deferredCandidateCharts/);
  assert.match(html, /id="uv-optimize-stretch"[^>]*>Optimize Existing UV Stretch<\/button>/);
  assert.match(html, /16 charts, 1,200 triangles and 6,000 used vertices/);
  assert.match(helper, /maxCandidateCharts: 3/);
  assert.match(optimizer, /weightedExcess/);
  assert.equal(release, '0.1.285');
  assert.match(html, /APP_RELEASE = '0\.1\.285'/);
  assert.match(worker, /\|\| '0\.1\.285'/);
});
