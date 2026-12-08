import test from 'node:test';
import assert from 'node:assert/strict';
import {
  GROUND_SURFACE_LAYER_TEXTURE_SIZE,
  GROUND_SURFACE_LAYER_MAX_RASTER_WORK,
  buildGroundSurfaceLayerTextureField,
  buildGroundSurfaceLayerRoughnessField,
  buildGroundSurfaceLayerNormalField,
  readGroundBaseTexturePixels,
  compositeGroundSurfaceLayerTexture,
  compositeGroundSurfaceLayerRoughnessTexture,
  compositeGroundSurfaceLayerNormalTexture,
  applyGroundSurfaceLayerUVs,
  createGroundSurfaceLayerMap,
  createGroundSurfaceLayerRoughnessMap,
  createGroundSurfaceLayerNormalMap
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



test('Ground color and roughness fields share one bounded triangle raster pass when requested', () => {
  const combined = buildGroundSurfaceLayerTextureField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64, includeRoughnessField: true
  });
  const roughnessOnly = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64
  });
  const colorOnly = buildGroundSurfaceLayerTextureField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64
  });
  assert.ok(combined?.roughnessValues);
  assert.deepEqual([...combined.roughnessValues], [...roughnessOnly.values]);
  assert.equal(colorOnly.roughnessValues, undefined, 'color-only callers do not allocate the extra 256×256 field');
});

test('Ground profile roughness fields add distinct bounded response for every biome profile', () => {
  const profiles = ['natural', 'alpine', 'arid', 'rocky'];
  const fields = profiles.map(profile => buildGroundSurfaceLayerRoughnessField(
    square.positions, square.normals, square.indices, { profile, strength: 1, size: 64 }
  ));
  for (const field of fields) {
    assert.ok(field);
    assert.equal(field.values.length, 64 * 64);
    assert.ok(field.coveredCount >= 64 * 64 * 0.92);
    for (const value of field.values) assert.ok(Number.isFinite(value) && value >= 0.72 && value <= 1.28);
  }
  assert.notDeepEqual([...fields[0].values], [...fields[1].values]);
  assert.notDeepEqual([...fields[1].values], [...fields[2].values]);
  assert.notDeepEqual([...fields[2].values], [...fields[3].values]);
});

test('Ground profile normal-height fields are bounded, deterministic and distinct for every terrain profile', () => {
  const profiles = ['natural', 'alpine', 'arid', 'rocky'];
  const fields = profiles.map(profile => buildGroundSurfaceLayerNormalField(
    square.positions, square.normals, square.indices, { profile, strength: 1, size: 64 }
  ));
  for (const field of fields) {
    assert.ok(field);
    assert.equal(field.values.length, 64 * 64);
    assert.ok(field.coveredCount >= 64 * 64 * 0.92);
    assert.ok([...field.values].every(value => Number.isFinite(value) && Math.abs(value) <= 0.15));
  }
  assert.deepEqual([...fields[0].values], [...buildGroundSurfaceLayerNormalField(
    square.positions, square.normals, square.indices, { profile: 'natural', strength: 1, size: 64 }
  ).values]);
  assert.notDeepEqual([...fields[0].values], [...fields[1].values]);
  assert.notDeepEqual([...fields[1].values], [...fields[2].values]);
  assert.notDeepEqual([...fields[2].values], [...fields[3].values]);
});

test('Ground normal-height field follows paint coverage, strength, detail scale and Alpine snow line', () => {
  const full = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64
  });
  const erased = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64, paintMask: new Uint8Array(256 * 256)
  });
  const subtle = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 0.4, size: 64
  });
  const fine = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64, detailScale: 2.5
  });
  const lowSnow = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64, snowLine: 0.55
  });
  const highSnow = buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64, snowLine: 0.95
  });
  assert.ok(full && erased && subtle && fine && lowSnow && highSnow);
  assert.ok([...erased.values].every(value => value === 0));
  const fullEnergy = full.values.reduce((sum, value) => sum + Math.abs(value), 0);
  const subtleEnergy = subtle.values.reduce((sum, value) => sum + Math.abs(value), 0);
  assert.ok(subtleEnergy < fullEnergy);
  assert.notDeepEqual([...full.values], [...fine.values]);
  assert.notDeepEqual([...lowSnow.values], [...highSnow.values]);
  assert.equal(buildGroundSurfaceLayerNormalField(square.positions, square.normals, square.indices, { profile: 'off' }), null);
});

test('Ground roughness field honors the active profile mask, strength and detail scale', () => {
  const full = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64
  });
  const erased = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64, paintMask: new Uint8Array(256 * 256)
  });
  const subtle = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 0.4, size: 64
  });
  const fine = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'rocky', strength: 1, size: 64, detailScale: 2.5
  });
  const lowSnow = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64, snowLine: 0.55
  });
  const highSnow = buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, {
    profile: 'alpine', strength: 1, size: 64, snowLine: 0.95
  });
  assert.ok(full && erased && subtle && fine && lowSnow && highSnow);
  assert.ok([...erased.values].every(value => value === 1), 'erased coverage leaves the source roughness unchanged');
  const fullDeviation = full.values.reduce((sum, value) => sum + Math.abs(value - 1), 0);
  const subtleDeviation = subtle.values.reduce((sum, value) => sum + Math.abs(value - 1), 0);
  assert.ok(subtleDeviation < fullDeviation);
  assert.notDeepEqual([...full.values], [...fine.values]);
  assert.notDeepEqual([...lowSnow.values], [...highSnow.values], 'Alpine roughness follows its saved snow-line threshold');
  assert.equal(buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, square.indices, { profile: 'off' }), null);
  assert.equal(buildGroundSurfaceLayerRoughnessField(square.positions, square.normals, [0, 1, 99], { profile: 'natural' }), null);
});

test('Ground roughness composite modulates the source green channel without mutating it', () => {
  const source = { data: new Uint8Array([220, 180, 140, 255]), width: 1, height: 1, channels: 4, flipY: false };
  const field = { size: 2, minX: -2, maxX: 2, minY: -2, maxY: 2, values: new Float32Array([0.8, 0.9, 1.1, 1.2]) };
  const original = [...source.data];
  const output = compositeGroundSurfaceLayerRoughnessTexture(source, field);
  assert.equal(output.length, 2 * 2 * 4);
  assert.deepEqual([...source.data], original);
  assert.ok(output[1] < 180);
  assert.ok(output[5] < 180);
  assert.ok(output[9] > 180);
  assert.ok(output[13] > 180);
  for (let index = 0; index < output.length; index += 4) {
    assert.equal(output[index], output[index + 1]);
    assert.equal(output[index + 1], output[index + 2]);
    assert.equal(output[index + 3], 255);
  }
});

test('Ground normal composite preserves the source normal when the active paint mask is empty', () => {
  const source = { data: new Uint8Array([128, 128, 255, 255]), width: 1, height: 1, channels: 4, flipY: false };
  const field = { size: 4, minX: -2, maxX: 2, minY: -2, maxY: 2, values: new Float32Array(16) };
  const before = [...source.data];
  const output = compositeGroundSurfaceLayerNormalTexture(source, field);
  assert.equal(output.length, 4 * 4 * 4);
  for (let index = 0; index < output.length; index += 4) assert.deepEqual([...output.slice(index, index + 4)], before);
  assert.deepEqual([...source.data], before, 'the source normal texture is never mutated');
});

test('Ground normal composite adds bounded tangent-space detail without changing alpha', () => {
  const source = { data: new Uint8Array([128, 128, 255, 96]), width: 1, height: 1, channels: 4, flipY: false };
  const values = new Float32Array([
    0, 0.01, 0.02, 0.03,
    0, 0.01, 0.02, 0.03,
    0, 0.01, 0.02, 0.03,
    0, 0.01, 0.02, 0.03
  ]);
  const field = { size: 4, minX: 0, maxX: 4, minY: 0, maxY: 4, values };
  const output = compositeGroundSurfaceLayerNormalTexture(source, field);
  assert.ok(output.some((value, index) => index % 4 !== 3 && value !== 128 && value !== 255));
  for (let index = 0; index < output.length; index += 4) {
    const length = Math.hypot(output[index] * 2 / 255 - 1, output[index + 1] * 2 / 255 - 1, output[index + 2] * 2 / 255 - 1);
    assert.ok(length > 0.96 && length < 1.04);
    assert.equal(output[index + 3], 96);
  }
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
  assert.match(scene, /createGroundSurfaceLayerRoughnessMap/);
  assert.match(scene, /createGroundSurfaceLayerNormalMap/);
  assert.match(scene, /includeRoughnessField: Boolean\(sourceRoughnessMap\)/);
  assert.match(scene, /field: reusableRoughnessField/);
  assert.match(scene, /delete texture\.userData\.bl3ndGroundSurfaceLayerRoughnessField/);
  assert.match(scene, /delete texture\.userData\.bl3ndGroundSurfaceLayerNormalHeightField/);
  assert.match(scene, /bl3ndGroundSurfaceLayerSourceRoughnessMap/);
  assert.match(scene, /bl3ndGroundSurfaceLayerRoughnessMap/);
  assert.match(scene, /bl3ndGroundSurfaceLayerSourceNormalMap/);
  assert.match(scene, /bl3ndGroundSurfaceLayerNormalMap/);
  assert.match(scene, /includeNormalField: Boolean\(sourceNormalMap\)/);
  assert.match(scene, /field: reusableNormalField/);
  assert.match(scene, /mesh\.userData\.bl3ndGroundSurfaceLayerSourceNormalMap = groundMaterialList\(mesh\)\[0\]\?\.normalMap \|\| null/);
  assert.match(worker, /\.\/src\/core\/GroundSurfaceLayerTexture\.js/);
  assert.match(html, /Texture-driven terrain masks/);
  assert.match(html, /profile-driven (linear )?Roughness/);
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
  assert.match(scene, /if \(composite && target\.map === composite\) target\.map = sourceMap \|\| null/);
  assert.match(scene, /if \(roughnessComposite && target\.roughnessMap === roughnessComposite\) target\.roughnessMap = sourceRoughnessMap \|\| null/);
  assert.match(scene, /if \(normalComposite && target\.normalMap === normalComposite\) target\.normalMap = sourceNormalMap \|\| null/);
  assert.match(scene, /disposeResource\(mesh\.userData\?\.bl3ndGroundSurfaceLayerNormalMap\)/);
  assert.match(scene, /clearGroundSurfaceLayerMap\(mesh, \{ fallbackVertexColors: false \}\)/);
  assert.equal(createGroundSurfaceLayerMap({ DataTexture: class {} }, { image: {} }, {}, { profile: 'natural' }), null);
});

test('Ground profile roughness map uses UV1 and a linear data texture', () => {
  const sourcePixels = new Uint8Array(4 * 4 * 4);
  for (let index = 0; index < sourcePixels.length; index += 4) {
    sourcePixels[index] = 170;
    sourcePixels[index + 1] = 210;
    sourcePixels[index + 2] = 240;
    sourcePixels[index + 3] = 255;
  }
  const source = { image: { data: sourcePixels, width: 4, height: 4 }, flipY: false };
  const attributes = { position: { array: square.positions }, normal: { array: square.normals } };
  const geometry = { index: { array: square.indices }, getAttribute(name) { return attributes[name] || null; } };
  class DataTexture {
    constructor(data, width, height, format) { this.image = { data, width, height }; this.format = format; }
    dispose() { this.disposed = true; }
  }
  const THREE = {
    DataTexture, RGBAFormat: 'rgba', ClampToEdgeWrapping: 'clamp', LinearFilter: 'linear',
    LinearMipmapLinearFilter: 'mipmap-linear', NoColorSpace: 'linear'
  };
  const colorSource = { image: { data: sourcePixels, width: 4, height: 4 }, flipY: false };
  const colorMap = createGroundSurfaceLayerMap(THREE, colorSource, geometry, {
    profile: 'natural', strength: 1, includeRoughnessField: true
  });
  const reusableField = colorMap?.userData?.bl3ndGroundSurfaceLayerRoughnessField;
  assert.ok(reusableField, 'the color raster pass makes its roughness result available to the paired map');
  const map = createGroundSurfaceLayerRoughnessMap(THREE, source, geometry, {
    profile: 'natural', strength: 1, field: reusableField
  });
  assert.ok(map);
  assert.equal(map.image.width, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.image.height, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.channel, 1);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, 'linear');
  assert.equal(map.userData.bl3ndGroundSurfaceLayerRoughnessMap, true);
  assert.equal(source.image.data, sourcePixels);
});



test('Ground Base Color raster shares one triangle pass with roughness and normal-height fields', () => {
  const sourcePixels = new Uint8Array(4 * 4 * 4);
  for (let index = 0; index < sourcePixels.length; index += 4) {
    sourcePixels[index] = 118;
    sourcePixels[index + 1] = 144;
    sourcePixels[index + 2] = 92;
    sourcePixels[index + 3] = 255;
  }
  const source = { image: { data: sourcePixels, width: 4, height: 4 }, flipY: false };
  const attributes = { position: { array: square.positions }, normal: { array: square.normals } };
  const geometry = { index: { array: square.indices }, getAttribute(name) { return attributes[name] || null; } };
  class DataTexture {
    constructor(data, width, height, format) { this.image = { data, width, height }; this.format = format; }
    dispose() { this.disposed = true; }
  }
  const THREE = {
    DataTexture, RGBAFormat: 'rgba', ClampToEdgeWrapping: 'clamp', LinearFilter: 'linear',
    LinearMipmapLinearFilter: 'mipmap-linear', SRGBColorSpace: 'srgb', NoColorSpace: 'linear'
  };
  const colorMap = createGroundSurfaceLayerMap(THREE, source, geometry, {
    profile: 'rocky', strength: 1, includeRoughnessField: true, includeNormalField: true, size: 64
  });
  const roughnessField = colorMap?.userData?.bl3ndGroundSurfaceLayerRoughnessField;
  const normalField = colorMap?.userData?.bl3ndGroundSurfaceLayerNormalHeightField;
  assert.ok(roughnessField?.values?.length === GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2);
  assert.ok(normalField?.values?.length === GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2);
  assert.ok(normalField.values.some(value => Math.abs(value) > 1e-5));
  assert.equal(normalField.coveredCount, roughnessField.coveredCount);
  assert.equal(source.image.data, sourcePixels);
});

test('Ground profile Normal DataTexture reuses the shared field and stays linear on UV1', () => {
  const normalPixels = new Uint8Array(4 * 4 * 4);
  for (let index = 0; index < normalPixels.length; index += 4) {
    normalPixels[index] = 128;
    normalPixels[index + 1] = 128;
    normalPixels[index + 2] = 255;
    normalPixels[index + 3] = 255;
  }
  const source = { image: { data: normalPixels, width: 4, height: 4 }, flipY: false };
  const attributes = { position: { array: square.positions }, normal: { array: square.normals } };
  const geometry = { index: { array: square.indices }, getAttribute(name) { return attributes[name] || null; } };
  class DataTexture {
    constructor(data, width, height, format) { this.image = { data, width, height }; this.format = format; }
    dispose() { this.disposed = true; }
  }
  const THREE = {
    DataTexture, RGBAFormat: 'rgba', ClampToEdgeWrapping: 'clamp', LinearFilter: 'linear',
    LinearMipmapLinearFilter: 'mipmap-linear', NoColorSpace: 'linear'
  };
  const sharedMap = createGroundSurfaceLayerMap(THREE, {
    image: { data: new Uint8Array(4 * 4 * 4).fill(180), width: 4, height: 4 }, flipY: false
  }, geometry, { profile: 'alpine', strength: 1, includeNormalField: true });
  const sharedField = sharedMap?.userData?.bl3ndGroundSurfaceLayerNormalHeightField;
  assert.ok(sharedField);
  const map = createGroundSurfaceLayerNormalMap(THREE, source, geometry, {
    profile: 'alpine', strength: 1, field: sharedField, textureScale: 1.5
  });
  assert.ok(map);
  assert.equal(map.image.width, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.image.height, GROUND_SURFACE_LAYER_TEXTURE_SIZE);
  assert.equal(map.image.data.length, GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2 * 4);
  assert.equal(map.channel, 1);
  assert.equal(map.flipY, false);
  assert.equal(map.colorSpace, 'linear');
  assert.equal(map.userData.bl3ndGroundSurfaceLayerNormalMap, true);
  assert.notDeepEqual([...map.image.data.slice(0, 3)], [128, 128, 255]);
  assert.deepEqual([...normalPixels.slice(0, 4)], [128, 128, 255, 255]);
});
