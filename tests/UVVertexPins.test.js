import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_UV_VERTEX_PINS,
  normalizeUVVertexPins,
  updateUVVertexPins,
  getUVVertexPinTriangleIndices
} from '../src/core/UVVertexPins.js';

test('UV vertex pins validate source corners, clamp storage and sort deterministically', () => {
  const pins = normalizeUVVertexPins([
    { cornerIndex: 7, vertex: 3, u: 0.8, v: 0.4 },
    { cornerIndex: 1, vertex: 0, u: 0.1, v: 0.2 },
    { cornerIndex: 7, vertex: 3, u: 0.9, v: 0.5 },
    { cornerIndex: 8, vertex: 4, u: Infinity, v: 0 },
    { cornerIndex: 9, vertex: 5, u: 20, v: 0 },
    { cornerIndex: -1, vertex: 0, u: 0, v: 0 }
  ], 12, 6);
  assert.deepEqual(pins, [
    { cornerIndex: 1, vertex: 0, u: 0.1, v: 0.2 },
    { cornerIndex: 7, vertex: 3, u: 0.8, v: 0.4 }
  ]);
  assert.deepEqual(normalizeUVVertexPins(pins, 12, 6), pins);
  assert.deepEqual(normalizeUVVertexPins(pins, 75001, 6), []);
});

test('UV vertex pin updates add, replace and remove exact corner anchors', () => {
  const first = { cornerIndex: 0, vertex: 2, u: 0.25, v: 0.75 };
  const added = updateUVVertexPins([], first, true, 12, 4);
  assert.deepEqual(added, [first]);
  const replaced = updateUVVertexPins(added, { ...first, u: 0.4 }, true, 12, 4);
  assert.deepEqual(replaced, [{ ...first, u: 0.4 }]);
  assert.deepEqual(updateUVVertexPins(replaced, first, false, 12, 4), []);
  assert.equal(updateUVVertexPins([], { cornerIndex: 0, vertex: 9, u: 0, v: 0 }, true, 12, 4), null);
});

test('UV vertex pin storage is bounded to 512 anchors and reports source triangle IDs', () => {
  const input = Array.from({ length: MAX_UV_VERTEX_PINS + 50 }, (_, cornerIndex) => ({
    cornerIndex, vertex: cornerIndex % 20, u: cornerIndex / 1000, v: 0.5
  }));
  const normalized = normalizeUVVertexPins(input, 3000, 20);
  assert.equal(normalized.length, MAX_UV_VERTEX_PINS);
  const triangles = getUVVertexPinTriangleIndices(normalized);
  assert.deepEqual(triangles, [...new Set(normalized.map(pin => Math.floor(pin.cornerIndex / 3)))].sort((a, b) => a - b));
  assert.deepEqual(getUVVertexPinTriangleIndices([{ cornerIndex: 2 }, { cornerIndex: 3 }, { cornerIndex: -1 }, {}]), [0, 1]);
});
