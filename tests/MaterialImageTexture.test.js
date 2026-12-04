import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MATERIAL_IMAGE_LIMITS,
  MATERIAL_IMAGE_CHANNELS,
  normalizeMaterialImageChannel,
  normalizeMaterialImageRecord,
  validateMaterialImageFile,
  prepareMaterialImageFile,
  materialImageRecordBytes,
  getMaterialImageTextureRecords,
  applyMaterialImageTexture
} from '../src/core/MaterialImageTexture.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, worker, labels, handoff] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../sw.js'), read('../src/core/HistoryLabel.js'), read('../HANDOFF.md')
]);

function validRecord(name = 'stone.webp') {
  return { dataUrl: 'data:image/webp;base64,AAAA', width: 256, height: 128, name };
}

test('material image import accepts only bounded PNG, JPEG and WebP still images', () => {
  assert.deepEqual(validateMaterialImageFile({ type: 'image/png', size: 1024 }), { valid: true });
  assert.deepEqual(validateMaterialImageFile({ type: 'image/jpeg', size: 1024 }), { valid: true });
  assert.deepEqual(validateMaterialImageFile({ type: 'image/webp', size: 1024 }), { valid: true });
  assert.equal(validateMaterialImageFile({ type: 'image/svg+xml', size: 200 }).valid, false);
  assert.equal(validateMaterialImageFile({ type: 'image/gif', size: 200 }).valid, false);
  assert.equal(validateMaterialImageFile({ type: 'image/png', size: MATERIAL_IMAGE_LIMITS.maxFileBytes + 1 }).valid, false);
});

test('material image records reject unsafe data URLs, oversized dimensions and excessive payloads', () => {
  assert.equal(normalizeMaterialImageRecord(validRecord()).width, 256);
  assert.equal(normalizeMaterialImageRecord({ ...validRecord(), dataUrl: 'https://example.test/image.png' }), null);
  assert.equal(normalizeMaterialImageRecord({ ...validRecord(), width: 513 }), null);
  assert.equal(normalizeMaterialImageRecord({ ...validRecord(), dataUrl: `data:image/png;base64,${'A'.repeat(MATERIAL_IMAGE_LIMITS.maxDataUrlCharacters)}` }), null);
  assert.ok(materialImageRecordBytes(validRecord()) > 0);
  assert.equal(materialImageRecordBytes(null), 0);
});

test('material image processing downsamples locally to a maximum 512px edge and releases temporary resources', async () => {
  const calls = { draw: 0, close: 0, canvasWidth: 0, canvasHeight: 0 };
  const file = { type: 'image/jpeg', size: 4096, name: 'my/stone.jpg' };
  const record = await prepareMaterialImageFile(file, {
    createImageBitmapFn: async () => ({ width: 2048, height: 1024, close() { calls.close++; } }),
    createCanvasFn: () => ({
      width: 0, height: 0,
      getContext() { return { imageSmoothingEnabled: false, imageSmoothingQuality: 'low', clearRect() {}, drawImage() { calls.draw++; } }; },
      toDataURL(type, quality) { assert.equal(type, 'image/webp'); assert.equal(quality, MATERIAL_IMAGE_LIMITS.quality); return 'data:image/webp;base64,AAAA'; }
    })
  });
  assert.deepEqual([record.width, record.height], [512, 256]);
  assert.equal(record.name, 'my_stone.jpg');
  assert.equal(calls.draw, 1);
  assert.equal(calls.close, 1);
});

test('material image processing rejects oversized decoded images and still releases bitmaps', async () => {
  let closed = 0;
  await assert.rejects(() => prepareMaterialImageFile({ type: 'image/png', size: 1024, name: 'huge.png' }, {
    createImageBitmapFn: async () => ({ width: 5000, height: 4000, close() { closed++; } }),
    createCanvasFn: () => { throw new Error('canvas should not be created'); }
  }), /16 megapixels/);
  assert.equal(closed, 1);
});

test('image records are stored and applied to one material slot with sRGB repeat texture settings', async () => {
  const targets = [
    { color: { setHex() {} }, userData: {}, map: 'fallback-a', normalMap: null, roughnessMap: null, metalnessMap: null },
    { color: { setHex() {} }, userData: {}, map: 'fallback-b', normalMap: null, roughnessMap: null, metalnessMap: null }
  ];
  class TextureLoader { async loadAsync(url) { return { url, dispose() {}, needsUpdate: false }; } }
  const THREE = { TextureLoader, SRGBColorSpace: 'srgb', RepeatWrapping: 1000, LinearMipmapLinearFilter: 1001, LinearFilter: 1002 };
  const applied = await applyMaterialImageTexture(THREE, targets, 1, validRecord());
  assert.equal(applied, true);
  assert.equal(targets[0].map, 'fallback-a');
  assert.equal(targets[1].map.colorSpace, 'srgb');
  assert.equal(targets[1].map.wrapS, 1000);
  assert.equal(targets[1].map.wrapT, 1000);
  assert.equal(getMaterialImageTextureRecords(targets)[1].name, 'stone.webp');
  await applyMaterialImageTexture(THREE, targets, 1, null, 'fallback-b');
  assert.equal(targets[1].map, 'fallback-b');
  assert.equal(getMaterialImageTextureRecords(targets)[1], null);
});

test('SceneDocument persists, restores and limits per-slot local image records', () => {
  assert.match(scene, /materialImageTextures: getMaterialImageTextureRecords\(mesh\.material, 'color'\)/);
  assert.match(scene, /materialImageTextureChannels: \{/);
  assert.match(scene, /savedImageChannels/);
  assert.match(scene, /await applyMaterialImageTexture\(THREE, material, slotIndex, imageRecord, fallbackMap, true, imageChannel\)/);
  assert.match(scene, /async setMaterialImageTexture\(imageRecord, slotIndex, mesh = this\.activeObject, channel = 'color'\)/);
  assert.match(scene, /MATERIAL_IMAGE_LIMITS\.maxSceneBytes/);
  assert.match(scene, /mesh\.geometry\?\.getAttribute\?\.\('uv'\)/);
});

test('Scene offers direct import/clear actions for UV-mapped materials and uses an undoable command', () => {
  assert.match(html, /id="material-image-channel"/);
  for (const channel of ['color', 'normal', 'roughness', 'metalness']) assert.match(html, new RegExp('value="' + channel + '"'));
  assert.match(html, /id="material-image-import"/);
  assert.match(html, /id="material-image-clear"/);
  assert.match(html, /id="material-image-file" type="file" accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(main, /prepareMaterialImageFile\(file, \{ channel: activeMaterialImageChannel \}\)/);
  assert.match(main, /commandBus\.register\('object\.set_material_image'/);
  assert.match(main, /run\('object\.set_material_image'/);
  assert.match(labels, /if \(key === 'object\.set_material_image'\)/);
  assert.match(worker, /\.\/src\/core\/MaterialImageTexture\.js/);
  assert.match(handoff, /bounded local Base Color image import/);
});


test('material image channels normalize safely and preserve legacy Base Color records', () => {
  assert.deepEqual(MATERIAL_IMAGE_CHANNELS, ['color', 'normal', 'roughness', 'metalness']);
  assert.equal(normalizeMaterialImageChannel('NORMAL'), 'normal');
  assert.equal(normalizeMaterialImageChannel('metalness'), 'metalness');
  assert.equal(normalizeMaterialImageChannel('height', null), null);
  const legacy = [{ userData: { bl3ndImageTexture: validRecord('legacy.webp') } }];
  assert.equal(getMaterialImageTextureRecords(legacy, 'color')[0].name, 'legacy.webp');
  assert.equal(getMaterialImageTextureRecords(legacy, 'normal')[0], null);
});

test('Normal, Roughness and Metallic images target independent linear data-map channels', async () => {
  const target = {
    color: { setHex() {} }, userData: {}, map: 'color-fallback',
    normalMap: 'normal-fallback', roughnessMap: 'roughness-fallback', metalnessMap: 'metalness-fallback'
  };
  class TextureLoader { async loadAsync(url) { return { url, userData: {}, dispose() {}, needsUpdate: false }; } }
  const THREE = { TextureLoader, SRGBColorSpace: 'srgb', NoColorSpace: '', RepeatWrapping: 1000, LinearMipmapLinearFilter: 1001, LinearFilter: 1002 };
  for (const [channel, property, fallback] of [
    ['normal', 'normalMap', 'normal-fallback'],
    ['roughness', 'roughnessMap', 'roughness-fallback'],
    ['metalness', 'metalnessMap', 'metalness-fallback']
  ]) {
    assert.equal(await applyMaterialImageTexture(THREE, target, 0, validRecord(channel + '.webp'), null, false, channel), true);
    assert.equal(target[property].colorSpace, '');
    assert.equal(target[property].wrapS, 1000);
    assert.equal(getMaterialImageTextureRecords([target], channel)[0].name, channel + '.webp');
    assert.equal(getMaterialImageTextureRecords([target], 'color')[0], null);
    assert.equal(await applyMaterialImageTexture(THREE, target, 0, null, fallback, false, channel), true);
    assert.equal(target[property], fallback);
    assert.equal(getMaterialImageTextureRecords([target], channel)[0], null);
  }
  assert.equal(target.map, 'color-fallback');
});

test('data-map preparation uses the high-quality encode while Base Color keeps its existing quality', async () => {
  const qualities = [];
  const createCanvasFn = () => ({
    width: 0, height: 0,
    getContext() { return { clearRect() {}, drawImage() {}, imageSmoothingEnabled: false, imageSmoothingQuality: 'low' }; },
    toDataURL(type, quality) { qualities.push(quality); return 'data:image/webp;base64,AAAA'; }
  });
  const createImageBitmapFn = async () => ({ width: 256, height: 128, close() {} });
  await prepareMaterialImageFile({ type: 'image/png', size: 1024, name: 'color.png' }, { createImageBitmapFn, createCanvasFn });
  await prepareMaterialImageFile({ type: 'image/png', size: 1024, name: 'normal.png' }, { channel: 'normal', createImageBitmapFn, createCanvasFn });
  assert.deepEqual(qualities, [MATERIAL_IMAGE_LIMITS.quality, MATERIAL_IMAGE_LIMITS.dataQuality]);
});

test('SceneDocument serializes all data channels, restores legacy color-only records and budgets channels together', () => {
  assert.match(scene, /materialImageTextures: getMaterialImageTextureRecords\(mesh\.material, 'color'\)/);
  assert.match(scene, /materialImageTextureChannels: \{/);
  assert.match(scene, /savedImageChannels/);
  assert.match(scene, /for \(const imageChannel of MATERIAL_IMAGE_CHANNELS\)/);
  assert.match(scene, /MATERIAL_IMAGE_LIMITS\.maxSceneBytes/);
  assert.match(scene, /async setMaterialImageTexture\(imageRecord, slotIndex, mesh = this\.activeObject, channel = 'color'\)/);
});

test('Scene exposes the four image map channels and wires channel-aware command/History labels', () => {
  assert.match(html, /id="material-image-channel"/);
  for (const channel of ['color', 'normal', 'roughness', 'metalness']) assert.ok(html.includes('value="' + channel + '"'));
  assert.match(main, /commandBus\.register\('object\.set_material_image'/);
  assert.match(main, /setMaterialImageTexture\(imageRecord, slotIndex, object, channel\)/);
  assert.match(main, /prepareMaterialImageFile\(file, \{ channel: activeMaterialImageChannel \}\)/);
  assert.match(labels, /Set \$\{channel\} Image/);
  assert.match(handoff, /bl3nd-v0\.1\.169-multichannel-material-textures-delta\.zip/);
});
