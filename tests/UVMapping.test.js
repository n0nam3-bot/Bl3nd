import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UV_TRANSFORM_DEFAULTS,
  UV_TRANSFORM_LIMITS,
  normalizeUVTransform,
  isDefaultUVTransform,
  calculatePlanarUVBounds,
  normalizePlanarUVBounds,
  applyPlanarUVs,
  applyUVTransform,
  buildUVPreviewSegments
} from '../src/core/UVMapping.js';

class Attribute {
  constructor(array, itemSize = 2) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; this.needsUpdate = false; }
}
class Geometry {
  constructor() { this.attributes = {}; this.index = null; }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
  setIndex(value) { this.index = value; }
}
const THREE = { Float32BufferAttribute: Attribute };

test('UV transforms normalize bounded scale, offset and rotation while retaining safe defaults', () => {
  assert.deepEqual(normalizeUVTransform(), { ...UV_TRANSFORM_DEFAULTS });
  assert.deepEqual(normalizeUVTransform({ scaleU: 99, scaleV: -2, offsetU: 9, offsetV: -9, rotation: 999 }), {
    scaleU: UV_TRANSFORM_LIMITS.scaleMax,
    scaleV: UV_TRANSFORM_LIMITS.scaleMin,
    offsetU: UV_TRANSFORM_LIMITS.offsetMax,
    offsetV: UV_TRANSFORM_LIMITS.offsetMin,
    rotation: UV_TRANSFORM_LIMITS.rotationMax
  });
  assert.equal(isDefaultUVTransform({ scaleU: 1, scaleV: 1, offsetU: 0, offsetV: 0, rotation: 0 }), true);
  assert.equal(isDefaultUVTransform({ scaleU: 2 }), false);
});

test('planar UV bounds choose the two largest local axes and preserve a stable source frame', () => {
  const positions = new Float32Array([
    0, 0, 0,  0, 3, 0,  0, 0, 2,
    0, 3, 2
  ]);
  const bounds = calculatePlanarUVBounds(positions);
  assert.deepEqual(bounds, { uAxis: 1, vAxis: 2, uMin: 0, uMax: 3, vMin: 0, vMax: 2 });
  assert.deepEqual(normalizePlanarUVBounds(bounds), bounds);
  assert.equal(normalizePlanarUVBounds({ uAxis: 0, vAxis: 0, uMin: 0, uMax: 1, vMin: 0, vMax: 1 }), null);
});

test('planar UV generation maps simple geometry into the 0–1 tile and accepts a retained projection frame', () => {
  const geometry = new Geometry();
  const positions = new Float32Array([0,0,0, 2,0,0, 0,1,0, 2,1,0]);
  assert.equal(applyPlanarUVs(THREE, geometry, positions), true);
  assert.deepEqual([...geometry.getAttribute('uv').array], [0,0, 1,0, 0,1, 1,1]);
  const retained = calculatePlanarUVBounds(positions);
  const piece = new Float32Array([0,0,0, 1,0,0, 0,1,0]);
  const second = new Geometry();
  assert.equal(applyPlanarUVs(THREE, second, piece, retained), true);
  assert.deepEqual([...second.getAttribute('uv').array], [0,0, 0.5,0, 0,1]);
});

test('UV transforms apply scale, offset and rotation about the tile center', () => {
  const geometry = new Geometry();
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1])));
  assert.equal(applyUVTransform(geometry, { scaleU: 2, scaleV: 1, offsetU: 0.25, offsetV: -0.25, rotation: 0 }), true);
  const values = [...geometry.getAttribute('uv').array];
  assert.deepEqual(values.map(value => Number(value.toFixed(4))), [-0.25,-0.25, 1.75,-0.25, -0.25,0.75]);
  assert.equal(geometry.getAttribute('uv').needsUpdate, true);
  assert.equal(applyUVTransform(new Geometry(), {}), false);
});

test('UV preview segments honor geometry indices and enforce a sample cap', () => {
  const geometry = new Geometry();
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1, 1,1])));
  geometry.setIndex({ array: new Uint32Array([0,1,2, 1,3,2]), count: 6 });
  const preview = buildUVPreviewSegments(geometry, 1);
  assert.equal(preview.triangles, 2);
  assert.equal(preview.sampledTriangles, 1);
  assert.equal(preview.segments.length, 12);
  assert.deepEqual(buildUVPreviewSegments(new Geometry()), { segments: new Float32Array(), triangles: 0, sampledTriangles: 0 });
});
