import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeUVPinnedTriangles,
  getPinnedUVIslandIds,
  updateUVPinnedTriangles,
  packUVIslandsWithPins
} from '../src/core/UVIslandPins.js';

const islands = [
  { id: 0, triangleIndices: [0], cornerIndices: [0, 1, 2], minU: 0.1, maxU: 0.3, minV: 0.1, maxV: 0.3 },
  { id: 1, triangleIndices: [1], cornerIndices: [3, 4, 5], minU: 0.62, maxU: 0.82, minV: 0.62, maxV: 0.82 }
];
const corners = new Float32Array([
  0.1,0.1, 0.3,0.1, 0.1,0.3,
  0.62,0.62, 0.82,0.62, 0.62,0.82
]);

test('UV pin triangle records are deduplicated, sorted and bounded by source topology', () => {
  assert.deepEqual(normalizeUVPinnedTriangles([2, 1, 2, -1, 9, 1.5, '0'], 3), [0, 1, 2]);
  assert.deepEqual(normalizeUVPinnedTriangles([1, 2], 2), [1]);
  assert.deepEqual(normalizeUVPinnedTriangles('not-an-array', 3), []);
  assert.deepEqual(normalizeUVPinnedTriangles([0], 25001), []);
});

test('island pin state resolves from its source triangle IDs and survives island splits', () => {
  assert.deepEqual([...getPinnedUVIslandIds(islands, [0])], [0]);
  const split = [
    { id: 2, triangleIndices: [0], cornerIndices: [0, 1, 2] },
    { id: 3, triangleIndices: [1], cornerIndices: [3, 4, 5] }
  ];
  assert.deepEqual([...getPinnedUVIslandIds(split, [0, 1])], [2, 3]);
  assert.deepEqual(updateUVPinnedTriangles([], islands[0], true, 2), [0]);
  assert.deepEqual(updateUVPinnedTriangles([0, 1], islands[0], false, 2), [1]);
  assert.equal(updateUVPinnedTriangles([], { triangleIndices: [4] }, true, 2), null);
});

test('packing preserves pinned island coordinates exactly and places free islands around it', () => {
  const before = new Float32Array(corners);
  const packed = packUVIslandsWithPins(corners, islands, [0], { padding: 0.02 });
  assert.ok(packed instanceof Float32Array);
  assert.deepEqual([...packed.slice(0, 6)], [...corners.slice(0, 6)], 'pinned triangle corners must be unchanged');
  assert.ok(packed.slice(6).every(value => value >= 0 && value <= 1));
  const freeBounds = {
    minU: Math.min(packed[6], packed[8], packed[10]),
    maxU: Math.max(packed[6], packed[8], packed[10]),
    minV: Math.min(packed[7], packed[9], packed[11]),
    maxV: Math.max(packed[7], packed[9], packed[11])
  };
  const fixed = islands[0];
  const gap = 0.02;
  const separated = freeBounds.maxU <= fixed.minU - gap || freeBounds.minU >= fixed.maxU + gap
    || freeBounds.maxV <= fixed.minV - gap || freeBounds.minV >= fixed.maxV + gap;
  assert.equal(separated, true, 'free island bounds must leave padding around pinned bounds');
  assert.deepEqual([...corners], [...before], 'packing must not mutate input coordinates');
});

test('all-pinned packing returns an identical copy without moving any island', () => {
  const packed = packUVIslandsWithPins(corners, islands, [0, 1]);
  assert.ok(packed instanceof Float32Array);
  assert.deepEqual([...packed], [...corners]);
  assert.notEqual(packed, corners);
});

test('pinned packing rejects fixed islands that leave the tile or overlap each other', () => {
  const outside = [{ ...islands[0], minU: -0.1, maxU: 0.1 }];
  assert.equal(packUVIslandsWithPins(corners.slice(0, 6), outside, [0]), null);
  const overlapping = [
    islands[0],
    { ...islands[1], minU: 0.2, maxU: 0.4, minV: 0.2, maxV: 0.4 }
  ];
  assert.equal(packUVIslandsWithPins(corners, overlapping, [0, 1]), null);
});

test('unbounded or malformed corner data and excessive island counts reject safely', () => {
  assert.equal(packUVIslandsWithPins([0, 0, Infinity, 0, 0, 1], [islands[0]], [0]), null);
  assert.equal(packUVIslandsWithPins([0, 0], islands, [0]), null);
  assert.equal(packUVIslandsWithPins(corners, islands, [0], { maxIslands: 1 }), null);
});
