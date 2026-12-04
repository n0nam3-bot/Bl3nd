import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  MATERIAL_IMAGE_LIMITS,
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
    { color: { setHex() {} }, userData: {}, map: 'fallback-a' },
    { color: { setHex() {} }, userData: {}, map: 'fallback-b' }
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
  assert.match(scene, /materialImageTextures: getMaterialImageTextureRecords\(mesh\.material\)/);
  assert.match(scene, /normalizeMaterialImageRecord\(item\.materialImageTextures\[slotIndex\]\)/);
  assert.match(scene, /await applyMaterialImageTexture\(THREE, material, slotIndex, imageRecord, fallbackMap, true\)/);
  assert.match(scene, /async setMaterialImageTexture\(imageRecord, slotIndex, mesh = this\.activeObject\)/);
  assert.match(scene, /MATERIAL_IMAGE_LIMITS\.maxSceneBytes/);
  assert.match(scene, /mesh\.geometry\?\.getAttribute\?\.\('uv'\)/);
});

test('Scene offers direct import/clear actions for UV-mapped materials and uses an undoable command', () => {
  assert.match(html, /id="material-image-import"/);
  assert.match(html, /id="material-image-clear"/);
  assert.match(html, /id="material-image-file" type="file" accept="image\/png,image\/jpeg,image\/webp"/);
  assert.match(main, /prepareMaterialImageFile\(file\)/);
  assert.match(main, /commandBus\.register\('object\.set_material_image'/);
  assert.match(main, /run\('object\.set_material_image'/);
  assert.match(labels, /'object\.set_material_image': 'Set Material Image'/);
  assert.match(worker, /\.\/src\/core\/MaterialImageTexture\.js/);
  assert.match(handoff, /bounded local Base Color image import/);
});
