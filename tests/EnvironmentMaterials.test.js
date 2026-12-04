import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEnvironmentUVs, buildEnvironmentTexturePixels, normalizeEnvironmentPattern } from '../src/core/EnvironmentMaterials.js';

test('environment patterns are allow-listed and invalid IDs fall back safely', () => {
  assert.equal(normalizeEnvironmentPattern('Grass'), 'grass');
  assert.equal(normalizeEnvironmentPattern('neutral'), 'soil');
  assert.equal(normalizeEnvironmentPattern('masonry'), 'masonry');
  assert.equal(normalizeEnvironmentPattern('../image.png'), 'soil');
  assert.equal(normalizeEnvironmentPattern('bad', 'water'), 'water');
});

test('procedural patterns build bounded repeat-ready color, normal and roughness pixels', () => {
  for (const pattern of ['soil', 'grass', 'sand', 'concrete', 'asphalt', 'snow', 'water', 'masonry', 'wood', 'stone', 'bark', 'foliage']) {
    const pixels = buildEnvironmentTexturePixels(pattern, 32);
    assert.equal(pixels.size, 32);
    assert.equal(pixels.color.length, 32 * 32 * 4);
    assert.equal(pixels.normal.length, 32 * 32 * 4);
    assert.equal(pixels.roughness.length, 32 * 32 * 4);
    assert.ok(pixels.color.every(Number.isFinite));
    assert.ok(pixels.normal.every(Number.isFinite));
    assert.ok(pixels.roughness.every(Number.isFinite));
    assert.equal(pixels.color[3], 255);
    assert.equal(pixels.normal[3], 255);
    assert.equal(pixels.roughness[3], 255);
  }
});

test('ground, water, masonry, wood, stone, bark and foliage patterns are not all identical', () => {
  const signatures = ['grass', 'sand', 'water', 'masonry', 'wood', 'bark', 'foliage']
    .map(pattern => [...buildEnvironmentTexturePixels(pattern, 32).normal].slice(0, 64).join(','));
  assert.equal(new Set(signatures).size, signatures.length);
});


test('surface UV generation repeats planar floor/water maps and projects vertical environment maps', () => {
  class Attribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; } }
  const geometry = { setAttribute(name, attribute) { this[name] = attribute; } };
  const THREE = { Float32BufferAttribute: Attribute };
  const positions = new Float32Array([0,0,0, 4,0,0, 0,4,0]);
  assert.equal(applyEnvironmentUVs(THREE, geometry, positions, { pattern: 'water' }), true);
  assert.deepEqual([...geometry.uv.array], [0,0, 1,0, 0,1]);
  assert.equal(applyEnvironmentUVs(THREE, geometry, positions, { pattern: 'wood' }), true);
  assert.equal(geometry.uv.count, 3);
  assert.ok([...geometry.uv.array].every(Number.isFinite));
});


test('procedural maps keep opposing texture borders close enough for repeat wrapping', () => {
  for (const pattern of ['grass', 'sand', 'concrete', 'asphalt', 'snow', 'water', 'masonry', 'wood', 'stone', 'bark', 'foliage']) {
    const pixels = buildEnvironmentTexturePixels(pattern, 64);
    let difference = 0;
    for (let y = 0; y < 64; y++) {
      const left = pixels.color[(y * 64) * 4];
      const right = pixels.color[(y * 64 + 63) * 4];
      difference += Math.abs(left - right);
    }
    assert.ok(difference / 64 < 90, `${pattern} pattern has a hard horizontal seam`);
  }
});
