import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUND_SURFACE_LAYER_TEXTURE_SIZE,
  GROUND_SURFACE_LAYER_MAX_RASTER_WORK,
  buildGroundSurfaceLayerTextureField,
  readGroundBaseTexturePixels,
  compositeGroundSurfaceLayerTexture,
  applyGroundSurfaceLayerUVs,
  createGroundSurfaceLayerMap
} from '../src/core/GroundSurfaceLayerTexture.js';

const square = {
  positions: new Float32Array([
    -2, -2, 0, 2, -2, 0, 2, 2, 1.5, -2, 2, 0.5
  ]),
  normals: new Float32Array([
    0, 0, 1, 0, 0, 1, 0.75, 0, 0.66, 0.58, 0, 0.81
  ]),
  indices: new Uint16Array([0, 1, 2, 0, 2, 3])
};

test('Ground surface texture field rasterizes edited triangles into a bounded high-resolution mask', () => {
  const field = buildGroundSurfaceLayerTextureField(square.positions, square.normals, square.indices, {
    profile: 'natural', strength: 1, size: 64
  });
  assert.ok(field);
  assert.equal(field.size, 64);
  assert.equal(field.values.length, 64 * 64 * 3);
  assert.ok(field.coveredCount >= 64 * 64 * 0.92);
  assert.deepEqual([field.minX, field.maxX, field.minY, field.maxY], [-2, 2, -2, 2]);
  for (const value of field.values) assert.ok(Number.isFinite(value) && value >= 0.2 && value <= 2);
});

test('Ground texture masks vary below the editable vertex spacing and react to the current slope', () => {
  const flatNormals = new Float32Array(square.normals.length);
  for (let index = 2; index < flatNormals.length; index += 3) flatNormals[index] = 1;
  const flat = buildGroundSurfaceLayerTextureField(square.positions, flatNormals, square.indices, {
    profile: 'alpine', strength: 1, size: 64
  });
  const slope = buildGroundSurfaceLayerTextureField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64
  });
  assert.ok(flat && slope);
  assert.notDeepEqual([...flat.values], [...slope.values]);
  assert.ok(new Set([...slope.values].map(value => value.toFixed(3))).size > 20, 'the generated map adds fine spatial detail');
});

test('Ground texture rasterizer rejects off profiles, malformed normals and invalid triangle indices', () => {
  assert.equal(buildGroundSurfaceLayerTextureField(square.positions, square.normals, square.indices, { profile: 'off' }), null);
  assert.equal(buildGroundSurfaceLayerTextureField(square.positions, new Float32Array([0, 0, 1]), square.indices, { profile: 'natural' }), null);
  assert.equal(buildGroundSurfaceLayerTextureField(square.positions, square.normals, [0, 1, 99], { profile: 'natural' }), null);
  assert.equal(buildGroundSurfaceLayerTextureField([0, 0, 0], [0, 0, 1], [0, 0, 0], { profile: 'natural' }), null);
  assert.equal(GROUND_SURFACE_LAYER_MAX_RASTER_WORK, 4_000_000);
  const repeatedLargeTriangles = Array.from({ length: 100 }, () => [0, 1, 2]).flat();
  assert.equal(buildGroundSurfaceLayerTextureField(square.positions, square.normals, repeatedLargeTriangles, { profile: 'natural', size: 256 }), null, 'repeated large projected triangles exceed the deterministic CPU work cap');
});

test('Ground texture mask responds to the custom rock, snow, softness and detail controls', () => {
  const build = controls => buildGroundSurfaceLayerTextureField(
    square.positions, square.normals, square.indices,
    { profile: 'alpine', strength: 1, size: 64, ...controls }
  );
  const defaultField = build({});
  const lowExposure = build({ rockExposure: 0 });
  const highExposure = build({ rockExposure: 1 });
  const lowSnow = build({ snowLine: 0.55 });
  const highSnow = build({ snowLine: 0.95 });
  const fineDetail = build({ detailScale: 2.5 });
  assert.ok(defaultField && lowExposure && highExposure && lowSnow && highSnow && fineDetail);
  assert.notDeepEqual([...lowExposure.values], [...highExposure.values]);
  assert.notDeepEqual([...lowSnow.values], [...highSnow.values]);
  assert.notDeepEqual([...defaultField.values], [...fineDetail.values]);
});

test('Ground base texture reader handles DataTexture pixels without canvas access', () => {
  const data = new Uint8Array([20, 40, 60, 255, 80, 100, 120, 128]);
  const pixels = readGroundBaseTexturePixels({ image: { data, width: 2, height: 1 }, flipY: false });
  assert.deepEqual({ width: pixels.width, height: pixels.height, channels: pixels.channels, flipY: pixels.flipY }, {
    width: 2, height: 1, channels: 4, flipY: false
  });
  assert.equal(pixels.data, data);
});

test('Ground base texture reader can safely read a loaded local image through a canvas', () => {
  let drawn = false;
  const fakeImage = { width: 2, height: 2 };
  const canvas = {
    width: 0, height: 0,
    getContext() {
      return {
        drawImage(image) { drawn = image === fakeImage; },
        getImageData() { return { data: new Uint8ClampedArray(16).fill(128) }; }
      };
    }
  };
  const pixels = readGroundBaseTexturePixels({ image: fakeImage, flipY: true }, { createCanvas: () => canvas });
  assert.ok(drawn);
  assert.equal(pixels.width, 2);
  assert.equal(pixels.channels, 4);
  assert.equal(pixels.flipY, true);
  assert.equal(canvas.width, 0, 'temporary canvas is released after sampling');
});

test('Ground composite texture preserves the original base map at neutral tint and keeps alpha', () => {
  const source = { data: new Uint8Array([96, 140, 190, 128]), width: 1, height: 1, channels: 4, flipY: false };
  const field = { size: 2, minX: -2, maxX: 2, minY: -2, maxY: 2, values: new Float32Array(12).fill(1) };
  const output = compositeGroundSurfaceLayerTexture(source, field);
  for (let index = 0; index < output.length; index += 4) {
    assert.ok(Math.abs(output[index] - 96) <= 1);
    assert.ok(Math.abs(output[index + 1] - 140) <= 1);
    assert.ok(Math.abs(output[index + 2] - 190) <= 1);
    assert.equal(output[index + 3], 128);
  }
  assert.deepEqual([...source.data], [96, 140, 190, 128], 'the base map is never modified');
});

test('Ground composite texture multiplies layer tint in linear color space and honors texture scale', () => {
  const source = { data: new Uint8Array([110, 110, 110, 255]), width: 1, height: 1, channels: 4, flipY: false };
  const field = { size: 2, minX: 0, maxX: 4, minY: 0, maxY: 4, values: new Float32Array(12).fill(1.35) };
  const output = compositeGroundSurfaceLayerTexture(source, field, { textureScale: 2 });
  assert.ok(output[0] > 110 && output[1] > 110 && output[2] > 110);
  assert.equal(output[3], 255);
});

test('Ground layer UV helper writes a normalized second channel without changing positions', () => {
  class Float32BufferAttribute {
    constructor(array, itemSize) { this.array = array; this.itemSize = itemSize; }
  }
  const geometry = { setAttribute(name, attribute) { this[name] = attribute; } };
  const positions = new Float32Array(square.positions);
  assert.equal(applyGroundSurfaceLayerUVs({ Float32BufferAttribute }, geometry, positions), true);
  assert.equal(geometry.uv1.itemSize, 2);
  assert.deepEqual([...geometry.uv1.array], [0, 0, 1, 0, 1, 1, 0, 1]);
  assert.deepEqual([...positions], [...square.positions]);
});

test('Ground texture layer map integration stays renderer-compatible and rebuilds after source changes', async () => {
  const { readFile } = await import('node:fs/promises');
  const scene = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(scene, /createGroundSurfaceLayerMap\(THREE, sourceMap, geometry/);
  assert.match(scene, /applyGroundSurfaceLayerUVs\(THREE, geometry/);
  assert.match(scene, /bl3ndGroundSurfaceLayerSourceMap/);
  assert.match(scene, /bl3ndGroundSurfaceLayerCompositeMap/);
  assert.match(worker, /\.\/src\/core\/GroundSurfaceLayerTexture\.js/);
  assert.match(html, /Texture-driven terrain masks/);
  assert.equal(GROUND_SURFACE_LAYER_TEXTURE_SIZE, 256);
});


test('Ground composite map uses the second UV channel and regenerates at the fixed texture budget', () => {
  const basePixels = new Uint8Array(4 * 4 * 4);
  for (let index = 0; index < basePixels.length; index += 4) {
    basePixels[index] = 120;
    basePixels[index + 1] = 150;
    basePixels[index + 2] = 180;
    basePixels[index + 3] = 255;
  }
  const baseTexture = { image: { data: basePixels, width: 4, height: 4 }, flipY: false };
  const attributes = {
    position: { array: square.positions },
    normal: { array: square.normals }
  };
  const geometry = {
    index: { array: square.indices },
    getAttribute(name) { return attributes[name] || null; }
  };
  class DataTexture {
    constructor(data, width, height, format) {
      this.image = { data, width, height };
      this.format = format;
    }
    dispose() { this.disposed = true; }
  }
  const THREE = {
    DataTexture,
    RGBAFormat: 'rgba',
    ClampToEdgeWrapping: 'clamp',
    LinearFilter: 'linear',
    LinearMipmapLinearFilter: 'mipmap-linear',
    SRGBColorSpace: 'srgb'
  };
  const map = createGroundSurfaceLayerMap(THREE, baseTexture, geometry, { profile: 'natural', strength: 1 });
  assert.ok(map);
  assert.equal(map.image.width, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.image.height, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.image.data.length, GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2 * 4);
  assert.equal(map.channel, 1);
  assert.equal(map.flipY, false);
  assert.equal(map.wrapS, 'clamp');
  assert.equal(map.colorSpace, 'srgb');
  assert.equal(map.userData.bl3ndGroundSurfaceLayerMap, true);
  assert.equal(baseTexture.image.data, basePixels, 'the original base map remains the independent source');
});

test('Ground layer map fails closed when a browser cannot read a source texture', async () => {
  const { readFile } = await import('node:fs/promises');
  const scene = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
  assert.match(scene, /if \(!textured\) \{\s*for \(const target of groundMaterialList\(mesh\)\)/);
  assert.match(scene, /const enabled = groundLayersEnabled;/);
  assert.match(scene, /target\.vertexColors !== enabled/);
  assert.match(scene, /if \(target\.map === composite\) target\.map = sourceMap \|\| null/);
  assert.equal(createGroundSurfaceLayerMap({ DataTexture: class {} }, { image: {} }, {}, { profile: 'natural' }), null);
});
