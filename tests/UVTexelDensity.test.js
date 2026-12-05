import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeAndPackUVTexelDensity } from '../src/core/UVTexelDensity.js';
import { analyzeUVChartQuality } from '../src/core/UVChartDiagnostics.js';

class Attribute {
  constructor(array, itemSize) { this.array = new Float32Array(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
}
class Geometry {
  constructor(positions, indices, uvs) {
    this.attributes = { position: new Attribute(positions, 3), uv: new Attribute(uvs, 2) };
    this.index = { array: new Uint32Array(indices), count: indices.length };
  }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
}

function fixture(firstScale = 0.25, secondScale = 0.5) {
  const positions = [
    0,0,0, 1,0,0, 1,1,0, 0,1,0,
    2,0,0, 3,0,0, 3,1,0, 2,1,0
  ];
  const indices = [0,1,2, 0,2,3, 4,5,6, 4,6,7];
  const first = [0.1,0.1, 0.1 + firstScale,0.1, 0.1 + firstScale,0.1 + firstScale, 0.1,0.1 + firstScale];
  const second = [0.4,0.1, 0.4 + secondScale,0.1, 0.4 + secondScale,0.1 + secondScale, 0.4,0.1 + secondScale];
  const corners = new Float32Array([
    ...first.slice(0,2), ...first.slice(2,4), ...first.slice(4,6),
    ...first.slice(0,2), ...first.slice(4,6), ...first.slice(6,8),
    ...second.slice(0,2), ...second.slice(2,4), ...second.slice(4,6),
    ...second.slice(0,2), ...second.slice(4,6), ...second.slice(6,8)
  ]);
  const islands = [
    { id: 0, triangleIndices: [0,1], cornerIndices: [0,1,2,3,4,5], minU: 0.1, minV: 0.1, maxU: 0.1 + firstScale, maxV: 0.1 + firstScale },
    { id: 1, triangleIndices: [2,3], cornerIndices: [6,7,8,9,10,11], minU: 0.4, minV: 0.1, maxU: 0.4 + secondScale, maxV: 0.1 + secondScale }
  ];
  const geometry = new Geometry(positions, indices, corners);
  return { geometry, corners, islands };
}

function analyze(data, maxTriangles = 6000) {
  return analyzeUVChartQuality(data.geometry, data.islands, data.corners, { maxTriangles });
}

function densityRatio(geometry, islands, corners) {
  const result = analyzeUVChartQuality(geometry, islands, corners);
  assert.equal(result.ok, true);
  const values = result.charts.map(chart => chart.densityFactor);
  return Math.max(...values) / Math.min(...values);
}

test('normalizes unequal chart texel density and packs the complete atlas', () => {
  const data = fixture(0.25, 0.5);
  const before = densityRatio(data.geometry, data.islands, data.corners);
  const result = normalizeAndPackUVTexelDensity(data.corners, data.islands, analyze(data));
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.movableCharts, 2);
  assert.equal(result.fixedCharts, 0);
  assert.ok(result.changedCharts >= 1);
  assert.ok(densityRatio(data.geometry, data.islands, result.cornerUVs) < 1.0001);
  assert.ok(result.cornerUVs.every(value => value >= 0 && value <= 1));
  assert.ok(before > 1.9);
});


test('uniform-density charts keep their relative scale unchanged', () => {
  const data = fixture(0.25, 0.25);
  const result = normalizeAndPackUVTexelDensity(data.corners, data.islands, analyze(data));
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.changedCharts, 0);
  assert.ok(densityRatio(data.geometry, data.islands, result.cornerUVs) < 1.0001);
});

test('whole-island pins remain byte-for-byte fixed while other charts normalize', () => {
  const data = fixture(0.25, 0.5);
  const before = new Float32Array(data.corners);
  const result = normalizeAndPackUVTexelDensity(data.corners, data.islands, analyze(data), [0]);
  assert.equal(result.ok, true, result.reason);
  assert.equal(result.fixedCharts, 1);
  for (let index = 0; index < 12; index++) assert.equal(result.cornerUVs[index], before[index]);
  assert.ok(result.cornerUVs.slice(12).some((value, index) => value !== before[index + 12]));
});

test('source corner coordinates are never mutated and repeat results are deterministic', () => {
  const data = fixture(0.25, 0.5);
  const original = Array.from(data.corners);
  const analysis = analyze(data);
  const first = normalizeAndPackUVTexelDensity(data.corners, data.islands, analysis);
  const second = normalizeAndPackUVTexelDensity(data.corners, data.islands, analysis);
  assert.equal(resultFingerprint(first.cornerUVs), resultFingerprint(second.cornerUVs));
  assert.deepEqual(Array.from(data.corners), original);
});

function resultFingerprint(values) {
  return Array.from(values).map(value => Number(value).toFixed(7)).join(',');
}

test('partial or invalid analyses reject before producing a candidate', () => {
  const data = fixture();
  const partial = analyze(data, 1);
  const partialResult = normalizeAndPackUVTexelDensity(data.corners, data.islands, partial);
  assert.equal(partialResult.ok, false);
  assert.match(partialResult.reason, /complete/);
  const invalid = { ...analyze(data), invalidTriangles: 1 };
  assert.equal(normalizeAndPackUVTexelDensity(data.corners, data.islands, invalid).ok, false);
});

test('corrections beyond the conservative scale range reject safely', () => {
  const data = fixture(0.01, 0.5);
  const result = normalizeAndPackUVTexelDensity(data.corners, data.islands, analyze(data));
  assert.equal(result.ok, false);
  assert.match(result.reason, /safe/);
});

test('all-pinned charts and incomplete island partitions are rejected', () => {
  const data = fixture();
  const allPinned = normalizeAndPackUVTexelDensity(data.corners, data.islands, analyze(data), [0,2]);
  assert.equal(allPinned.ok, false);
  assert.match(allPinned.reason, /Every UV chart is pinned/);
  const incomplete = normalizeAndPackUVTexelDensity(data.corners, [data.islands[0]], analyze(data));
  assert.equal(incomplete.ok, false);
  assert.match(incomplete.reason, /complete|chart|triangle/i);
  const wrongCorners = [{ ...data.islands[0], cornerIndices: [0,1,2,3,4,11] }, data.islands[1]];
  const mismatched = normalizeAndPackUVTexelDensity(data.corners, wrongCorners, analyze(data));
  assert.equal(mismatched.ok, false);
  assert.match(mismatched.reason, /corner references/);
});

test('zero-area and malformed UV inputs reject without mutation', () => {
  const data = fixture();
  const zero = new Float32Array(data.corners);
  zero.fill(0);
  const zeroAnalysis = analyzeUVChartQuality(data.geometry, data.islands, zero);
  const zeroResult = normalizeAndPackUVTexelDensity(zero, data.islands, zeroAnalysis);
  assert.equal(zeroResult.ok, false);
  const malformed = new Float32Array(data.corners);
  malformed[0] = Number.NaN;
  const malformedResult = normalizeAndPackUVTexelDensity(malformed, data.islands, analyze(data));
  assert.equal(malformedResult.ok, false);
});
