import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeUVChartQuality, uvStretchHeatColor, uvCornerLayoutSignature } from '../src/core/UVChartDiagnostics.js';

class Attribute {
  constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; }
}
class Geometry {
  constructor(positions, indices, uvs) {
    this.attributes = { position: new Attribute(new Float32Array(positions), 3), uv: new Attribute(new Float32Array(uvs), 2) };
    this.index = { array: new Uint32Array(indices), count: indices.length };
  }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
}
const island = { id: 0, triangleIndices: [0, 1] };
const square = (uvs = [0,0, 1,0, 1,1, 0,1]) => new Geometry(
  [0,0,0, 1,0,0, 1,1,0, 0,1,0], [0,1,2, 0,2,3], uvs
);

test('UV chart diagnostics report a flat, uniformly mapped chart as Good', () => {
  const result = analyzeUVChartQuality(square(), [island]);
  assert.equal(result.ok, true);
  assert.equal(result.chartCount, 1);
  assert.equal(result.gradeCounts.Good, 1);
  assert.ok(Math.abs(result.meanStretchFactor - 1) < 1e-5);
  assert.equal(result.invalidTriangles, 0);
  assert.equal(result.worstCharts[0].grade, 'Good');
});

test('UV chart diagnostics expose anisotropic stretch and rank the worst chart first', () => {
  const geometry = new Geometry(
    [0,0,0, 1,0,0, 1,1,0, 0,1,0, 2,0,0, 3,0,0, 3,1,0, 2,1,0],
    [0,1,2, 0,2,3, 4,5,6, 4,6,7],
    [0,0, 1,0, 1,1, 0,1, 4,0, 6,0, 6,0.3, 4,0.3]
  );
  const result = analyzeUVChartQuality(geometry, [
    { id: 0, triangleIndices: [0,1] }, { id: 1, triangleIndices: [2,3] }
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.charts.length, 2);
  assert.ok(result.worstCharts[0].meanStretchFactor > result.worstCharts[1].meanStretchFactor);
  assert.ok(result.worstCharts[0].grade === 'High' || result.worstCharts[0].grade === 'Severe');
});

test('UV chart quality is invariant to uniform UV rescaling', () => {
  const first = analyzeUVChartQuality(square(), [island]);
  const second = analyzeUVChartQuality(square([0,0, 8,0, 8,8, 0,8]), [island]);
  assert.equal(first.ok, true);
  assert.equal(second.ok, true);
  assert.ok(Math.abs(first.meanStretchFactor - second.meanStretchFactor) < 1e-5);
  assert.ok(Math.abs(first.charts[0].densityFactor - second.charts[0].densityFactor) < 1e-5);
});

test('UV chart diagnostic work is bounded and reports partial sampling', () => {
  const positions = [], indices = [], uvs = [];
  for (let triangle = 0; triangle < 20; triangle++) {
    const start = positions.length / 3;
    positions.push(triangle,0,0, triangle+1,0,0, triangle,1,0);
    indices.push(start,start+1,start+2);
    uvs.push(triangle,0, triangle+1,0, triangle,1);
  }
  const geometry = new Geometry(positions, indices, uvs);
  const result = analyzeUVChartQuality(geometry, [{ id: 2, triangleIndices: Array.from({ length: 20 }, (_, i) => i) }], null, { maxTriangles: 5 });
  assert.equal(result.ok, true);
  assert.equal(result.partial, true);
  assert.equal(result.sampledTriangles, 5);
  assert.equal(result.triangleCount, 20);
});

test('Charts missed by a partial sample are labeled Not sampled rather than Invalid', () => {
  const geometry = new Geometry(
    [0,0,0, 1,0,0, 0,1,0, 1,0,0, 2,0,0, 1,1,0],
    [0,1,2, 3,4,5],
    [0,0, 1,0, 0,1, 1,0, 2,0, 1,1]
  );
  const result = analyzeUVChartQuality(geometry, [
    { id: 0, triangleIndices: [0] }, { id: 1, triangleIndices: [1] }
  ], null, { maxTriangles: 1 });
  assert.equal(result.ok, true);
  assert.equal(result.partial, true);
  assert.equal(result.charts.find(chart => chart.id === 1).grade, 'Not sampled');
  assert.equal(result.gradeCounts['Not sampled'], 1);
  assert.equal(result.worstCharts.some(chart => chart.id === 1), false);
});

test('Invalid or missing UV geometry is rejected with a readable reason', () => {
  const geometry = square();
  geometry.attributes.uv = null;
  const result = analyzeUVChartQuality(geometry, [island]);
  assert.equal(result.ok, false);
  assert.match(result.reason, /UV layer/);
});

test('UV heatmap colors clamp and transition from low to high distortion', () => {
  assert.equal(uvStretchHeatColor(1), 'rgb(62, 190, 126)');
  assert.equal(uvStretchHeatColor(4), 'rgb(220, 83, 91)');
  assert.equal(uvStretchHeatColor(10), uvStretchHeatColor(4));
  assert.notEqual(uvStretchHeatColor(1.1), uvStretchHeatColor(2));
  assert.equal(uvStretchHeatColor(NaN), '#697582');
});


test('UV quality fingerprints stay stable for identical corners and change after layout edits', () => {
  const original = new Float32Array([0,0, 1,0, 1,1, 0,1]);
  const same = new Float32Array(original);
  const edited = new Float32Array([0,0, 1.2,0, 1,1, 0,1]);
  assert.equal(uvCornerLayoutSignature(original), uvCornerLayoutSignature(same));
  assert.notEqual(uvCornerLayoutSignature(original), uvCornerLayoutSignature(edited));
  assert.equal(uvCornerLayoutSignature([0, Number.NaN]), null);
  assert.equal(uvCornerLayoutSignature([0, 0, 1]), null);
});
