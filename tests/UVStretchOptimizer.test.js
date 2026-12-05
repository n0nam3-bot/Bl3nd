import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSmartUVLayout } from '../src/core/UVSmartUnwrap.js';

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
