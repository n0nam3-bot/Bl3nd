import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addOriginOffsets,
  addTextureSpaceOffset,
  getGeometryBoundsCenter,
  getObjectOriginOffset,
  hasValidOriginPositions,
  normalizeTextureSpaceOffset
} from '../src/core/ObjectOrigin.js';

test('geometry-center origin uses the local-space bounds center, not the vertex average', () => {
  const positions = [[-2, -1, 0], [4, 1, 2], [1, 0, -2], [0, 0, 1]];
  assert.deepEqual(getGeometryBoundsCenter(positions), [1, 0, 0]);
  assert.deepEqual(getObjectOriginOffset(positions, 'geometry'), [1, 0, 0]);
});

test('origin calculations reject empty, malformed, non-finite and out-of-range topology', () => {
  for (const positions of [[], null, [[0, 0]], [[0, 0, NaN]], [[0, Infinity, 0]], [[1e9, 0, 0]]]) {
    assert.equal(hasValidOriginPositions(positions), false);
    assert.equal(getGeometryBoundsCenter(positions), null);
    assert.equal(getObjectOriginOffset(positions, 'cursor', [1, 2, 3]), null);
  }
});

test('3D Cursor origin accepts only finite bounded local coordinates', () => {
  const positions = [[-1, -1, -1], [1, 1, 1]];
  assert.deepEqual(getObjectOriginOffset(positions, 'cursor', [3.5, -2, 0.25]), [3.5, -2, 0.25]);
  assert.equal(getObjectOriginOffset(positions, 'cursor', [0, NaN, 0]), null);
  assert.deepEqual(getObjectOriginOffset(positions, 'geometry', [0, 0, 0]), [0, 0, 0]);
  assert.equal(getObjectOriginOffset(positions, 'unsupported', [0, 0, 0]), null);
});

test('texture-space offsets preserve their input buffer while restoring original local coordinates', () => {
  const source = new Float32Array([0, 1, 2, 3, 4, 5]);
  const shifted = addTextureSpaceOffset(source, [10, -2, 0.5]);
  assert.deepEqual(Array.from(source), [0, 1, 2, 3, 4, 5]);
  assert.deepEqual(Array.from(shifted), [10, -1, 2.5, 13, 2, 5.5]);
  assert.notEqual(shifted, source);
  assert.equal(addTextureSpaceOffset(source, [0, 0, 0]), source);
});

test('origin texture-space offsets normalize and accumulate within a finite cap', () => {
  assert.deepEqual(normalizeTextureSpaceOffset([NaN, Infinity, -Infinity]), [0, 0, 0]);
  assert.deepEqual(normalizeTextureSpaceOffset([1e12, -1e12, 2]), [1e8, -1e8, 2]);
  assert.deepEqual(addOriginOffsets([4, 5, 6], [-1, 2, 3]), [3, 7, 9]);
  assert.deepEqual(addOriginOffsets([1e8, -1e8, 0], [50, -50, 2]), [1e8, -1e8, 2]);
});
