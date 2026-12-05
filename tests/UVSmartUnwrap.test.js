import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSmartUVLayout } from '../src/core/UVSmartUnwrap.js';

const planePositions = new Float32Array([
  0, 0, 0,  2, 0, 0,  2, 1, 0,  0, 1, 0
]);
const planeIndices = new Uint32Array([0, 1, 2, 0, 2, 3]);

const cubePositions = new Float32Array([
  -1,-1,-1,  1,-1,-1,  1,1,-1,  -1,1,-1,
  -1,-1,1,   1,-1,1,   1,1,1,   -1,1,1
]);
const cubeIndices = new Uint32Array([
  0,2,1, 0,3,2, 4,5,6, 4,6,7,
  0,1,5, 0,5,4, 1,2,6, 1,6,5,
  2,3,7, 2,7,6, 3,0,4, 3,4,7
]);

const octaPositions = new Float32Array([
  1,0,0, -1,0,0, 0,1,0, 0,-1,0, 0,0,1, 0,0,-1
]);
const octaIndices = new Uint32Array([
  0,2,4, 2,1,4, 1,3,4, 3,0,4,
  2,0,5, 1,2,5, 3,1,5, 0,3,5
]);

function assertPacked(layout, cornerCount) {
  assert.equal(layout.ok, true, layout.reason);
  assert.equal(layout.cornerUVs.length, cornerCount * 2);
  for (const value of layout.cornerUVs) {
    assert.ok(Number.isFinite(value));
    assert.ok(value >= -1e-6 && value <= 1 + 1e-6, `UV coordinate outside the 0–1 tile: ${value}`);
  }
}

test('Smart unwrap conformally flattens a planar chart into one packed island', () => {
  const result = generateSmartUVLayout(planePositions, planeIndices);
  assertPacked(result, planeIndices.length);
  assert.equal(result.chartCount, 1);
  assert.equal(result.fallbackCharts, 0);
  assert.equal(result.angleSeamCount, 0);
});

test('Smart unwrap splits a hard-surface cube by face angle and packs six charts', () => {
  const result = generateSmartUVLayout(cubePositions, cubeIndices, [], { angleThreshold: 45 });
  assertPacked(result, cubeIndices.length);
  assert.equal(result.chartCount, 6);
  assert.equal(result.fallbackCharts, 0);
  assert.equal(result.angleSeamCount, 12);
});

test('Manual edge seams split a chart even when the face angle remains below threshold', () => {
  const result = generateSmartUVLayout(planePositions, planeIndices, [[0, 2]], { angleThreshold: 120 });
  assertPacked(result, planeIndices.length);
  assert.equal(result.chartCount, 2);
  assert.equal(result.manualSeamCount, 1);
});

test('Closed smooth surfaces use a bounded projection fallback when no angle seams are created', () => {
  const result = generateSmartUVLayout(octaPositions, octaIndices, [], { angleThreshold: 120 });
  assertPacked(result, octaIndices.length);
  assert.equal(result.chartCount, 1);
  assert.equal(result.fallbackCharts, 1);
});

test('A lower angle threshold creates smaller charts on a closed faceted surface', () => {
  const cut = generateSmartUVLayout(octaPositions, octaIndices, [], { angleThreshold: 45 });
  const smooth = generateSmartUVLayout(octaPositions, octaIndices, [], { angleThreshold: 120 });
  assertPacked(cut, octaIndices.length);
  assertPacked(smooth, octaIndices.length);
  assert.ok(cut.chartCount > smooth.chartCount);
  assert.equal(cut.angleSeamCount, 12);
});

test('Smart unwrap rejects malformed geometry and enforces the triangle budget without mutating inputs', () => {
  const beforePositions = [...planePositions];
  const beforeIndices = [...planeIndices];
  assert.equal(generateSmartUVLayout(new Float32Array([0, 0]), planeIndices).ok, false);
  assert.equal(generateSmartUVLayout(planePositions, new Uint32Array([0, 1, 999])).ok, false);
  assert.equal(generateSmartUVLayout(planePositions, planeIndices, [], { maxTriangles: 1 }).truncated, true);
  assert.deepEqual([...planePositions], beforePositions);
  assert.deepEqual([...planeIndices], beforeIndices);
});

test('Smart unwrap honors exact single and multi-vertex UV anchors while relaxing the rest of the chart', () => {
  const base = generateSmartUVLayout(planePositions, planeIndices);
  assertPacked(base, planeIndices.length);
  const onePin = { cornerIndex: 0, vertex: 0, u: base.cornerUVs[0], v: base.cornerUVs[1] };
  const one = generateSmartUVLayout(planePositions, planeIndices, [], {
    vertexPins: [onePin], currentUVs: base.cornerUVs
  });
  assertPacked(one, planeIndices.length);
  assert.equal(one.vertexPinCount, 1);
  assert.equal(one.anchoredChartCount, 1);
  assert.equal(one.cornerUVs[0], onePin.u);
  assert.equal(one.cornerUVs[1], onePin.v);

  const secondPin = { cornerIndex: 1, vertex: 1, u: base.cornerUVs[2], v: base.cornerUVs[3] };
  const two = generateSmartUVLayout(planePositions, planeIndices, [], {
    vertexPins: [onePin, secondPin], currentUVs: base.cornerUVs
  });
  assertPacked(two, planeIndices.length);
  assert.deepEqual([two.cornerUVs[0], two.cornerUVs[1]], [onePin.u, onePin.v]);
  assert.deepEqual([two.cornerUVs[2], two.cornerUVs[3]], [secondPin.u, secondPin.v]);
});

test('Smart unwrap preserves prior UV discontinuities as chart seams', () => {
  const cube = generateSmartUVLayout(cubePositions, cubeIndices, [], { angleThreshold: 45 });
  assertPacked(cube, cubeIndices.length);
  const preserved = generateSmartUVLayout(cubePositions, cubeIndices, [], {
    angleThreshold: 120, currentUVs: cube.cornerUVs
  });
  assertPacked(preserved, cubeIndices.length);
  assert.equal(preserved.chartCount, 6);
  assert.ok(preserved.existingUVSeamCount > 0);
});

test('Conflicting pins on one welded vertex and pins on closed charts reject safely', () => {
  const base = generateSmartUVLayout(planePositions, planeIndices);
  const conflict = generateSmartUVLayout(planePositions, planeIndices, [], {
    currentUVs: base.cornerUVs,
    vertexPins: [
      { cornerIndex: 0, vertex: 0, u: base.cornerUVs[0], v: base.cornerUVs[1] },
      { cornerIndex: 3, vertex: 0, u: base.cornerUVs[6] + 0.2, v: base.cornerUVs[7] }
    ]
  });
  assert.equal(conflict.ok, false);
  assert.match(conflict.reason, /conflicting pins/);

  const closed = generateSmartUVLayout(octaPositions, octaIndices, [], {
    angleThreshold: 120,
    vertexPins: [{ cornerIndex: 0, vertex: 0, u: 0.4, v: 0.4 }]
  });
  assert.equal(closed.ok, false);
  assert.match(closed.reason, /one clean boundary loop/);
});
