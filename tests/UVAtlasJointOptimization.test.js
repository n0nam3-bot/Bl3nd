import test from 'node:test';
import assert from 'node:assert/strict';
import { optimizeUVAtlasJointStretch, measureUVAtlasStretch } from '../src/core/UVStretchOptimizer.js';
import { optimizeExistingUVLayout, UV_ATLAS_STRETCH_JOINT_LIMITS } from '../src/core/UVAtlasStretchEditing.js';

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

function chartFixture(chartCount = 4) {
  const positions = [], indices = [], cornerUVs = [], islands = [];
  let vertexOffset = 0, triangleOffset = 0;
  for (let chartIndex = 0; chartIndex < chartCount; chartIndex++) {
    const localPositions = [], localUVs = [], localIndices = [];
    const curvature = 0.25 + chartIndex * 0.18;
    const col = chartIndex % 2, row = Math.floor(chartIndex / 2);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) {
      const u = x / 3, v = y / 2;
      localPositions.push(col * 4 + u * 3, row * 3 + v * 2,
        Math.sin(u * 8 + chartIndex * 0.17) * Math.cos(v * 5) * curvature);
      localUVs.push(0.04 + col * 0.48 + u * 0.38, 0.04 + row * 0.48 + v * 0.38);
    }
    for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) {
      const a = y * 4 + x, b = a + 1, c = a + 5, d = a + 4;
      localIndices.push(a, b, c, a, c, d);
    }
    positions.push(...localPositions);
    indices.push(...localIndices.map(vertex => vertex + vertexOffset));
    for (const vertex of localIndices) cornerUVs.push(...localUVs.slice(vertex * 2, vertex * 2 + 2));
    const triangleIndices = Array.from({ length: localIndices.length / 3 }, (_, index) => triangleOffset + index);
    const cornerIndices = triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]);
    const chartUVs = cornerIndices.map(corner => [cornerUVs[corner * 2], cornerUVs[corner * 2 + 1]]);
    islands.push({
      id: chartIndex,
      triangleIndices,
      cornerIndices,
      minU: Math.min(...chartUVs.map(point => point[0])),
      minV: Math.min(...chartUVs.map(point => point[1])),
      maxU: Math.max(...chartUVs.map(point => point[0])),
      maxV: Math.max(...chartUVs.map(point => point[1]))
    });
    vertexOffset += localPositions.length / 3;
    triangleOffset += localIndices.length / 3;
  }
  const geometry = new Geometry(positions, indices, cornerUVs);
  return {
    geometry,
    positions: new Float64Array(positions),
    indices: new Uint32Array(indices),
    corners: new Float32Array(cornerUVs),
    islands
  };
}

function chartMaps(data, pinnedCharts = []) {
  const pinned = new Set(pinnedCharts);
  return data.islands.map(island => {
    const triangles = island.triangleIndices.map(index => ({
      index,
      ids: Array.from(data.indices.slice(index * 3, index * 3 + 3))
    }));
    const uvByVertex = new Map();
    for (const triangle of triangles) for (let corner = 0; corner < 3; corner++) {
      const vertex = triangle.ids[corner];
      const cornerIndex = triangle.index * 3 + corner;
      const point = [data.corners[cornerIndex * 2], data.corners[cornerIndex * 2 + 1]];
      const previous = uvByVertex.get(vertex);
      if (previous && (previous[0] !== point[0] || previous[1] !== point[1])) throw new Error('Unexpected seam in fixture.');
      uvByVertex.set(vertex, point);
    }
    return { id: island.id, triangles, uvByVertex, eligible: true, pinned: pinned.has(island.id) };
  });
}

function cornersForIsland(corners, island) {
  return island.cornerIndices.flatMap(corner => [corners[corner * 2], corners[corner * 2 + 1]]);
}

test('joint solver updates every eligible chart in one shared atlas-density objective', () => {
  const data = chartFixture(4);
  const charts = chartMaps(data);
  const sourceUV = Array.from(data.corners);
  const sourcePositions = Array.from(data.positions);
  const result = optimizeUVAtlasJointStretch(charts, data.positions);

  assert.equal(result.ok, true, result.reason);
  assert.equal(result.candidateCharts, 4);
  assert.equal(result.deferredCandidateCharts, 0);
  assert.ok(result.iterationsPerChart <= 4);
  assert.ok(result.triangleEvaluationBudget <= 96000);
  assert.ok(result.after < result.before, `joint score did not improve: ${result.before} → ${result.after}`);
  assert.ok(result.improvedCharts >= 2, `expected simultaneous multi-chart movement, got ${result.improvedCharts}`);
  assert.deepEqual(Array.from(data.corners), sourceUV, 'source corner UVs remain immutable');
  assert.deepEqual(Array.from(data.positions), sourcePositions, 'source geometry remains immutable');
});

test('joint solver leaves mixed-winding and ambiguous per-vertex seam charts exact', () => {
  const data = chartFixture(4);
  const charts = chartMaps(data);
  const mixedChart = charts[0];
  let mixedFound = false;
  const candidates = [[-0.1, -0.1], [0.9, -0.1], [-0.1, 0.9], [0.9, 0.9], [1.2, 0.3], [0.3, 1.2], [-0.4, 0.4]];
  for (const vertex of mixedChart.uvByVertex.keys()) {
    const original = mixedChart.uvByVertex.get(vertex);
    for (const candidate of candidates) {
      mixedChart.uvByVertex.set(vertex, candidate);
      const metric = measureUVAtlasStretch(charts, data.positions);
      if (metric?.mixedOrientationCharts.includes(0)) {
        mixedFound = true;
        break;
      }
    }
    if (mixedFound) break;
    mixedChart.uvByVertex.set(vertex, original);
  }
  assert.equal(mixedFound, true, 'fixture must include at least one mixed-winding chart');

  const ambiguousChart = charts[1];
  const ambiguousBefore = new Map();
  for (const triangle of ambiguousChart.triangles) for (let corner = 0; corner < 3; corner++) {
    const key = `${triangle.index}:${corner}`;
    const uv = ambiguousChart.uvByVertex.get(triangle.ids[corner]);
    ambiguousBefore.set(key, [...uv]);
  }
  ambiguousChart.uvByVertex = new Map(ambiguousBefore);
  ambiguousChart.eligible = false;
  const mixedBefore = new Map([...mixedChart.uvByVertex].map(([key, uv]) => [key, [...uv]]));
  const result = optimizeUVAtlasJointStretch(charts, data.positions);

  assert.equal(result.ok, true, result.reason);
  assert.deepEqual(Array.from(result.charts[0].uvByVertex), Array.from(mixedBefore));
  assert.deepEqual(Array.from(result.charts[1].uvByVertex), Array.from(ambiguousBefore));
  assert.ok(result.after < result.before, 'supported charts should still improve around the fixed contributors');
});

test('joint solve is deterministic and keeps pinned charts exact while movable charts improve', () => {
  const data = chartFixture(4);
  const charts = chartMaps(data, [0]);
  const pinnedBefore = new Map(charts[0].uvByVertex);
  const first = optimizeUVAtlasJointStretch(charts, data.positions);
  const second = optimizeUVAtlasJointStretch(charts, data.positions);

  assert.equal(first.ok, true, first.reason);
  assert.equal(second.ok, true, second.reason);
  assert.deepEqual(Array.from(first.charts[0].uvByVertex), Array.from(pinnedBefore));
  assert.deepEqual(Array.from(first.charts[1].uvByVertex), Array.from(second.charts[1].uvByVertex));
  assert.equal(first.before, second.before);
  assert.equal(first.after, second.after);
  assert.ok(first.after < first.before);
  assert.equal(first.fixedCharts, 1);
});

test('joint existing-layout action repacks in 0–1, preserves fixed charts and returns one UV candidate', () => {
  const data = chartFixture(4);
  const fixedBefore = cornersForIsland(data.corners, data.islands[0]);
  const result = optimizeExistingUVLayout(
    data.geometry, data.islands, data.corners, [0], UV_ATLAS_STRETCH_JOINT_LIMITS
  );

  assert.equal(result.ok, true, result.reason);
  assert.ok(result.after < result.before);
  assert.ok(result.cornerUVs.every(value => Number.isFinite(value) && value >= -1e-6 && value <= 1 + 1e-6));
  assert.deepEqual(cornersForIsland(result.cornerUVs, data.islands[0]), fixedBefore);
  assert.equal(result.limits.joint, true);
  assert.ok(result.triangleEvaluationBudget <= UV_ATLAS_STRETCH_JOINT_LIMITS.maxTriangleEvaluations);
});

test('joint solver fails closed for unsupported chart count, triangle count and work budget', () => {
  const data = chartFixture(4);
  const charts = chartMaps(data);
  assert.equal(optimizeUVAtlasJointStretch(charts, data.positions, { maxCharts: 3 }).ok, false);
  assert.equal(optimizeUVAtlasJointStretch(charts, data.positions, { maxTriangles: 10 }).ok, false);
  assert.equal(optimizeUVAtlasJointStretch(charts, data.positions, { maxTriangleEvaluations: 1 }).ok, false);
});

test('UI exposes a separate direct joint action and keeps it inside the current CommandBus/Help flow', async () => {
  const fs = await import('node:fs/promises');
  const main = await fs.readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const html = await fs.readFile(new URL('../index.html', import.meta.url), 'utf8');
  const helper = await fs.readFile(new URL('../src/core/UVAtlasStretchEditing.js', import.meta.url), 'utf8');
  assert.match(main, /UV_ATLAS_STRETCH_JOINT_LIMITS/);
  assert.match(main, /#uv-optimize-joint'\)\.addEventListener\('click'/);
  assert.match(main, /run\('object\.set_uv_corner_overrides', \{ cornerUVs: Array\.from\(result\.cornerUVs\), object \}\)/);
  assert.match(html, /id="uv-optimize-joint"[^>]*>Optimize Atlas Together<\/button>/);
  assert.match(html, /one joint gradient solve across every eligible chart/);
  assert.match(helper, /optimizeUVAtlasJointStretch/);
  assert.match(helper, /maxTriangleEvaluations: 96000/);
});
