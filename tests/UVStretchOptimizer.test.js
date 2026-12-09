import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSmartUVLayout } from '../src/core/UVSmartUnwrap.js';
import { measureUVAtlasStretch, optimizeUVAtlasStretch } from '../src/core/UVStretchOptimizer.js';

function curvedGrid(columns = 8, rows = 6) {
  const positions = [], indices = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < columns; x++) {
      const u = x / (columns - 1), v = y / (rows - 1);
      positions.push(u * 3, v * 2, Math.sin(u * 8) * Math.cos(v * 5) * 0.7);
    }
  }
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
    const a = y * columns + x, b = a + 1, c = a + columns + 1, d = a + columns;
    indices.push(a, b, c, a, c, d);
  }
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}

function twoCurvedComponents() {
  const first = curvedGrid(8, 6), second = curvedGrid(8, 6);
  const vertexOffset = first.positions.length / 3;
  const positions = [...first.positions];
  for (let index = 0; index < second.positions.length; index += 3) {
    positions.push(second.positions[index] * 1.35 + 5, second.positions[index + 1] * 1.35, 0);
  }
  const indices = [...first.indices, ...second.indices.map(vertex => vertex + vertexOffset)];
  return { positions: new Float32Array(positions), indices: new Uint32Array(indices) };
}


function chartFromCornerLayout(indices, cornerUVs, triangleOffset = 0, triangleCount = indices.length / 3) {
  const triangles = [];
  const uvByVertex = new Map();
  for (let local = 0; local < triangleCount; local++) {
    const triangleIndex = triangleOffset + local;
    const ids = [0, 1, 2].map(corner => indices[triangleIndex * 3 + corner]);
    triangles.push({ index: triangleIndex, ids });
    for (let corner = 0; corner < 3; corner++) {
      const uv = [cornerUVs[(triangleIndex * 3 + corner) * 2], cornerUVs[(triangleIndex * 3 + corner) * 2 + 1]];
      const previous = uvByVertex.get(ids[corner]);
      if (previous && (Math.abs(previous[0] - uv[0]) > 1e-7 || Math.abs(previous[1] - uv[1]) > 1e-7)) {
        throw new Error('Fixture unexpectedly contains a UV seam.');
      }
      uvByVertex.set(ids[corner], uv);
    }
  }
  return { triangles, uvByVertex, eligible: true };
}

function assertConsistentTriangleOrientation(layout, indices) {
  let orientation = 0;
  for (let triangle = 0; triangle < indices.length / 3; triangle++) {
    const corners = [0, 1, 2].map(corner => {
      const offset = (triangle * 3 + corner) * 2;
      return [layout.cornerUVs[offset], layout.cornerUVs[offset + 1]];
    });
    const area = (corners[1][0] - corners[0][0]) * (corners[2][1] - corners[0][1])
      - (corners[1][1] - corners[0][1]) * (corners[2][0] - corners[0][0]);
    assert.ok(Number.isFinite(area) && Math.abs(area) > 1e-10, `triangle ${triangle} became degenerate`);
    const sign = Math.sign(area);
    if (orientation) assert.equal(sign, orientation, `triangle ${triangle} flipped`);
    orientation = sign;
  }
}

test('Smart unwrap lowers measured stretch on a curved chart without flipping triangles', () => {
  const { positions, indices } = curvedGrid();
  const sourcePositions = [...positions], sourceIndices = [...indices];
  const result = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.chartCount, 1);
  assert.equal(result.stretchOptimizedCharts, 1);
  assert.ok(result.stretchReductionPercent >= 1, `expected a meaningful reduction, got ${result.stretchReductionPercent}%`);
  assert.ok(result.stretchAfter < result.stretchBefore);
  assertConsistentTriangleOrientation(result, indices);
  assert.ok([...result.cornerUVs].every(value => Number.isFinite(value) && value >= -1e-6 && value <= 1 + 1e-6));
  assert.deepEqual([...positions], sourcePositions);
  assert.deepEqual([...indices], sourceIndices);
});

test('Stretch refinement is deterministic for identical source topology and settings', () => {
  const { positions, indices } = curvedGrid(7, 5);
  const first = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  const second = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(first.ok, true, first.reason);
  assert.equal(second.ok, true, second.reason);
  assert.deepEqual([...first.cornerUVs], [...second.cornerUVs]);
  assert.equal(first.stretchOptimizedCharts, second.stretchOptimizedCharts);
  assert.equal(first.stretchReductionPercent, second.stretchReductionPercent);
});

test('Planar charts remain unchanged when the existing conformal layout is already optimal', () => {
  const positions = new Float32Array([0, 0, 0, 2, 0, 0, 2, 1, 0, 0, 1, 0]);
  const indices = new Uint32Array([0, 1, 2, 0, 2, 3]);
  const result = generateSmartUVLayout(positions, indices);
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.stretchOptimizedCharts, 0);
  assert.equal(result.stretchReductionPercent, 0);
});

test('Vertex-pinned charts preserve exact anchors and skip free-chart stretch refinement', () => {
  const { positions, indices } = curvedGrid();
  const base = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(base.ok, true, base.reason);
  const cornerIndex = 0;
  const pin = {
    cornerIndex,
    vertex: indices[cornerIndex],
    u: base.cornerUVs[cornerIndex * 2],
    v: base.cornerUVs[cornerIndex * 2 + 1]
  };
  const result = generateSmartUVLayout(positions, indices, [], {
    angleThreshold: 180,
    currentUVs: base.cornerUVs,
    vertexPins: [pin]
  });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.stretchOptimizedCharts, 0);
  assert.equal(result.anchoredChartCount, 1);
  assert.equal(result.cornerUVs[cornerIndex * 2], pin.u);
  assert.equal(result.cornerUVs[cornerIndex * 2 + 1], pin.v);
});


test('Atlas stretch diagnostics use one shared texel-density reference across charts', () => {
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 0, 1, 0,
    2, 0, 0, 3, 0, 0, 2, 1, 0
  ]);
  const triangles = [
    { index: 0, ids: [0, 1, 2] },
    { index: 1, ids: [3, 4, 5] }
  ];
  const first = new Map([[0, [0, 0]], [1, [1, 0]], [2, [0, 1]]]);
  const second = new Map([[3, [0, 0]], [4, [1, 0]], [5, [0, 1]]]);
  const balanced = measureUVAtlasStretch([
    { triangles: [triangles[0]], uvByVertex: first },
    { triangles: [triangles[1]], uvByVertex: second }
  ], positions);
  const denserSecond = new Map([[3, [0, 0]], [4, [2, 0]], [5, [0, 2]]]);
  const unbalanced = measureUVAtlasStretch([
    { triangles: [triangles[0]], uvByVertex: first },
    { triangles: [triangles[1]], uvByVertex: denserSecond }
  ], positions);
  assert.ok(balanced && unbalanced);
  assert.ok(Math.abs(balanced.score - 4) < 1e-6, `expected balanced score near 4, got ${balanced.score}`);
  assert.ok(unbalanced.score > balanced.score + 0.5, 'shared atlas density must reveal inter-chart scale mismatch');
  assert.equal(unbalanced.triangleCount, 2);
});

test('Smart unwrap applies bounded atlas-global refinement across multiple charts', () => {
  const { positions, indices } = twoCurvedComponents();
  const sourcePositions = [...positions], sourceIndices = [...indices];
  const result = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.chartCount, 2);
  assert.equal(result.stretchOptimizationMode, 'atlas-global');
  assert.ok(result.stretchOptimizedCharts >= 1);
  assert.ok(result.stretchAfter < result.stretchBefore);
  assert.ok(result.stretchReductionPercent > 0);
  assert.ok(result.stretchIterationsPerChart > 0 && result.stretchIterationsPerChart <= 36);
  assert.ok(result.stretchTriangleEvaluationBudget > 0 && result.stretchTriangleEvaluationBudget <= 180000);
  assertConsistentTriangleOrientation(result, indices);
  assert.ok([...result.cornerUVs].every(value => Number.isFinite(value) && value >= -1e-6 && value <= 1 + 1e-6));
  assert.deepEqual([...positions], sourcePositions);
  assert.deepEqual([...indices], sourceIndices);
});

test('Atlas-global refinement preserves pinned chart anchors and never worsens its shared score', () => {
  const { positions, indices } = twoCurvedComponents();
  const initial = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(initial.ok, true, initial.reason);
  const cornerIndex = (8 - 1) * (6 - 1) * 6;
  const pin = {
    cornerIndex,
    vertex: indices[cornerIndex],
    u: initial.cornerUVs[cornerIndex * 2],
    v: initial.cornerUVs[cornerIndex * 2 + 1]
  };
  const result = generateSmartUVLayout(positions, indices, [], {
    angleThreshold: 180,
    currentUVs: initial.cornerUVs,
    vertexPins: [pin]
  });
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.stretchOptimizationMode, 'atlas-global');
  assert.equal(result.anchoredChartCount, 1);
  assert.ok(result.stretchOptimizedCharts >= 0);
  assert.ok(result.stretchAfter <= result.stretchBefore + 1e-8);
  assert.ok(result.stretchSkippedPinnedCharts >= 1);
  assert.equal(result.cornerUVs[cornerIndex * 2], pin.u);
  assert.equal(result.cornerUVs[cornerIndex * 2 + 1], pin.v);
  assertConsistentTriangleOrientation(result, indices);
});


test('Atlas-global refinement is deterministic across repeated multi-chart unwraps', () => {
  const { positions, indices } = twoCurvedComponents();
  const first = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  const second = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(first.ok, true, first.reason);
  assert.equal(second.ok, true, second.reason);
  assert.equal(first.stretchOptimizationMode, 'atlas-global');
  assert.equal(second.stretchOptimizationMode, 'atlas-global');
  assert.deepEqual([...first.cornerUVs], [...second.cornerUVs]);
  assert.equal(first.stretchOptimizedCharts, second.stretchOptimizedCharts);
  assert.equal(first.stretchBefore, second.stretchBefore);
  assert.equal(first.stretchAfter, second.stretchAfter);
  assert.equal(first.stretchTriangleEvaluationBudget, second.stretchTriangleEvaluationBudget);
});

test('Atlas-global refinement cleanly returns unchanged charts when its work budget is too small', () => {
  const { positions, indices } = twoCurvedComponents();
  const layout = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(layout.ok, true, layout.reason);
  const split = (8 - 1) * (6 - 1) * 2;
  const charts = [
    chartFromCornerLayout(indices, layout.cornerUVs, 0, split),
    chartFromCornerLayout(indices, layout.cornerUVs, split, indices.length / 3 - split)
  ];
  const before = charts.map(chart => [...chart.uvByVertex.entries()].map(([id, uv]) => [id, [...uv]]));
  const result = optimizeUVAtlasStretch(charts, positions, { maxTriangleEvaluations: indices.length / 3 * (charts.length * 3 + 4) + 1 });
  assert.equal(result.ok, true);
  assert.equal(result.improvedCharts, 0);
  assert.equal(result.iterationsPerChart, 0);
  assert.equal(result.before, result.after);
  assert.deepEqual(result.charts.map(chart => [...chart.uvByVertex.entries()].map(([id, uv]) => [id, [...uv]])), before);
});

test('Atlas-global refinement rejects chart counts above its mobile-safe cap', () => {
  const { positions, indices } = curvedGrid(3, 2);
  const layout = generateSmartUVLayout(positions, indices, [], { angleThreshold: 180 });
  assert.equal(layout.ok, true, layout.reason);
  const chart = chartFromCornerLayout(indices, layout.cornerUVs);
  const result = optimizeUVAtlasStretch(Array.from({ length: 9 }, () => chart), positions);
  assert.equal(result.ok, false);
  assert.match(result.reason, /limited to small chart sets/);
});


test('Mixed-orientation charts contribute to the atlas score but remain fixed during refinement', () => {
  const { positions: curvedPositions, indices: curvedIndices } = curvedGrid(8, 6);
  const curvedLayout = generateSmartUVLayout(curvedPositions, curvedIndices, [], { angleThreshold: 180 });
  assert.equal(curvedLayout.ok, true, curvedLayout.reason);
  const curvedChart = chartFromCornerLayout(curvedIndices, curvedLayout.cornerUVs);
  for (const [vertex, uv] of curvedChart.uvByVertex) {
    const x = vertex % 8, y = Math.floor(vertex / 8);
    if (x > 0 && x < 7 && y > 0 && y < 5) {
      uv[0] += Math.sin(vertex * 2.13) * 0.01;
      uv[1] += Math.cos(vertex * 1.73) * 0.01;
    }
  }

  const offset = curvedPositions.length / 3;
  const positions = new Float32Array([
    ...curvedPositions,
    10, 0, 0, 11, 0, 0, 11, 1, 0, 10, 1, 0
  ]);
  const mixedChart = {
    eligible: true,
    triangles: [
      { index: 0, ids: [offset, offset + 1, offset + 2] },
      { index: 1, ids: [offset, offset + 2, offset + 3] }
    ],
    uvByVertex: new Map([
      [offset, [0, 0]], [offset + 1, [1, 0]], [offset + 2, [1, 1]], [offset + 3, [1, 0]]
    ])
  };
  const metric = measureUVAtlasStretch([curvedChart, mixedChart], positions);
  assert.ok(metric, 'mixed-orientation charts remain measurable as fixed contributors');
  assert.deepEqual(metric.mixedOrientationCharts, [1]);
  const beforeMixed = [...mixedChart.uvByVertex.entries()].map(([id, uv]) => [id, [...uv]]);
  const result = optimizeUVAtlasStretch([curvedChart, mixedChart], positions);
  assert.equal(result.ok, true);
  assert.ok(result.improvedCharts >= 1);
  assert.ok(result.after < result.before);
  assert.deepEqual([...result.charts[1].uvByVertex.entries()].map(([id, uv]) => [id, [...uv]]), beforeMixed);
});


test('Atlas-global evaluation budget accounts for every candidate chart in a dense small atlas', () => {
  const columns = 8, rows = 5;
  const chartPositions = [], charts = [];
  const chartVertexCount = columns * rows;
  const chartTriangles = (columns - 1) * (rows - 1) * 2;
  for (let chartIndex = 0; chartIndex < 8; chartIndex++) {
    const vertexOffset = chartIndex * chartVertexCount;
    const triangleOffset = chartIndex * chartTriangles;
    const uvByVertex = new Map();
    for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
      const u = x / (columns - 1), v = y / (rows - 1);
      chartPositions.push(u * 3 + chartIndex * 8, v * 2, Math.sin(u * 8) * Math.cos(v * 5) * 0.25);
      uvByVertex.set(vertexOffset + y * columns + x, [u, v]);
    }
    const triangles = [];
    for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
      const a = vertexOffset + y * columns + x, b = a + 1, c = a + columns + 1, d = a + columns;
      const base = triangleOffset + triangles.length;
      triangles.push({ index: base, ids: [a, b, c] }, { index: base + 1, ids: [a, c, d] });
    }
    charts.push({ triangles, uvByVertex, eligible: true });
  }
  const positions = new Float32Array(chartPositions);
  const result = optimizeUVAtlasStretch(charts, positions);
  assert.equal(result.ok, true);
  assert.equal(result.candidateCharts, 8);
  assert.equal(result.triangleCount, 448);
  assert.ok(result.iterationsPerChart > 0 && result.iterationsPerChart < 36);
  const reserved = result.triangleCount * (charts.length * 3 + 4);
  const expectedEstimate = reserved + result.triangleCount * result.iterationsPerChart * 13 * result.candidateCharts;
  assert.equal(result.triangleEvaluationBudget, expectedEstimate);
  assert.ok(result.triangleEvaluationBudget <= 180000);
});


test('Atlas-global refinement corrects inter-chart texel-density mismatch with rigid chart scaling', () => {
  const positions = new Float32Array([
    0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0,
    3, 0, 0, 4, 0, 0, 4, 1, 0, 3, 1, 0
  ]);
  const makeChart = (offset, scale) => ({
    eligible: true,
    triangles: [
      { index: offset ? 2 : 0, ids: [offset, offset + 1, offset + 2] },
      { index: offset ? 3 : 1, ids: [offset, offset + 2, offset + 3] }
    ],
    uvByVertex: new Map([
      [offset, [0, 0]], [offset + 1, [scale, 0]], [offset + 2, [scale, scale]], [offset + 3, [0, scale]]
    ])
  });
  const charts = [makeChart(0, 1), makeChart(4, 2)];
  const before = measureUVAtlasStretch(charts, positions);
  assert.ok(before && before.score > 4.5);
  const result = optimizeUVAtlasStretch(charts, positions);
  assert.equal(result.ok, true);
  assert.ok(result.after < result.before, `expected shared density score improvement ${result.before} -> ${result.after}`);
  const after = measureUVAtlasStretch(result.charts, positions);
  assert.ok(after);
  const beforeDensities = charts.map(chart => measureUVAtlasStretch([chart], positions).globalTexelDensity);
  const afterDensities = result.charts.map(chart => measureUVAtlasStretch([chart], positions).globalTexelDensity);
  assert.ok(Math.abs(beforeDensities[0] - beforeDensities[1]) > 0.9, 'fixture starts with a clear inter-chart density mismatch');
  assert.ok(Math.abs(afterDensities[0] - afterDensities[1]) < 1e-5, `chart densities should converge, got ${afterDensities.join(', ')}`);
  // Rigid scaling changes size only; relative edge lengths within the chart remain equal.
  const sourceEdge = Math.hypot(...[charts[0].uvByVertex.get(1)[0] - charts[0].uvByVertex.get(0)[0], charts[0].uvByVertex.get(1)[1] - charts[0].uvByVertex.get(0)[1]]);
  const scaledEdge = Math.hypot(...[result.charts[0].uvByVertex.get(1)[0] - result.charts[0].uvByVertex.get(0)[0], result.charts[0].uvByVertex.get(1)[1] - result.charts[0].uvByVertex.get(0)[1]]);
  const sourceDiagonal = Math.hypot(...[charts[0].uvByVertex.get(2)[0] - charts[0].uvByVertex.get(0)[0], charts[0].uvByVertex.get(2)[1] - charts[0].uvByVertex.get(0)[1]]);
  const scaledDiagonal = Math.hypot(...[result.charts[0].uvByVertex.get(2)[0] - result.charts[0].uvByVertex.get(0)[0], result.charts[0].uvByVertex.get(2)[1] - result.charts[0].uvByVertex.get(0)[1]]);
  assert.ok(Math.abs(scaledDiagonal / sourceDiagonal - scaledEdge / sourceEdge) < 1e-6);
  assert.deepEqual([...result.charts[1].triangles], [...charts[1].triangles]);
});
