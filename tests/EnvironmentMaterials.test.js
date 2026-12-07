import test from 'node:test';
import assert from 'node:assert/strict';
import { applyEnvironmentUVs, buildEnvironmentTexturePixels, normalizeEnvironmentPattern, normalizeEnvironmentTextureScale, createEnvironmentMaterial } from '../src/core/EnvironmentMaterials.js';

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


test('environment texture scale normalizes to a bounded quarter-to-eight repeat multiplier', () => {
  assert.equal(normalizeEnvironmentTextureScale(2.5), 2.5);
  assert.equal(normalizeEnvironmentTextureScale(0), 0.25);
  assert.equal(normalizeEnvironmentTextureScale(99), 8);
  assert.equal(normalizeEnvironmentTextureScale('bad'), 1);
  assert.equal(normalizeEnvironmentTextureScale('bad', 3), 3);
});

test('UV texture scale changes repeat density without mutating shared texture state', () => {
  class Attribute { constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; } }
  const makeGeometry = () => ({ setAttribute(name, attribute) { this[name] = attribute; } });
  const THREE = { Float32BufferAttribute: Attribute };
  const positions = new Float32Array([0,0,0, 4,0,0, 0,4,0]);
  const normal = makeGeometry(), doubled = makeGeometry();
  applyEnvironmentUVs(THREE, normal, positions, { pattern: 'grass' });
  applyEnvironmentUVs(THREE, doubled, positions, { pattern: 'grass', scale: 2 });
  assert.deepEqual([...normal.uv.array], [0,0, 1,0, 0,1]);
  assert.deepEqual([...doubled.uv.array], [0,0, 2,0, 0,2]);
});


test('procedural material creation applies a bounded normal-detail strength', () => {
  class DataTexture {
    constructor(data, width, height) { this.image = { data, width, height }; }
  }
  class Material {
    constructor(settings) {
      Object.assign(this, settings);
      this.normalScale = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } };
    }
  }
  const THREE = {
    RepeatWrapping: 1000, LinearFilter: 1001, LinearMipmapLinearFilter: 1002,
    RGBAFormat: 1023, SRGBColorSpace: 'srgb', DoubleSide: 2,
    DataTexture, MeshStandardMaterial: Material
  };
  const material = createEnvironmentMaterial(THREE, 'grass', { detailStrength: 1.75 });
  assert.equal(material.normalScale.x, 1.75);
  assert.equal(material.normalScale.y, 1.75);
  const flat = createEnvironmentMaterial(THREE, 'grass', { detailStrength: -4 });
  assert.equal(flat.normalScale.x, 0);
  assert.equal(flat.normalScale.y, 0);
});


test('environment materials can enable render-only vertex-color tinting without changing map generation', () => {
  class DataTexture { constructor(data, width, height) { this.image = { data, width, height }; } }
  class Material { constructor(settings) { Object.assign(this, settings); this.normalScale = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } }; } }
  const THREE = {
    RepeatWrapping: 1000, LinearFilter: 1001, LinearMipmapLinearFilter: 1002,
    RGBAFormat: 1023, SRGBColorSpace: 'srgb', DoubleSide: 2, DataTexture, MeshStandardMaterial: Material
  };
  const layered = createEnvironmentMaterial(THREE, 'soil', { vertexColors: true });
  const ordinary = createEnvironmentMaterial(THREE, 'soil');
  assert.equal(layered.vertexColors, true);
  assert.equal(ordinary.vertexColors, false);
  assert.ok(layered.map && layered.normalMap && layered.roughnessMap);
  assert.equal(layered.color, ordinary.color);
});
