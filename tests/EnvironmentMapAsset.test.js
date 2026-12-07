import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ENVIRONMENT_MAP_LIMITS,
  decodeEnvironmentMapData,
  encodeEnvironmentMapBytes,
  inspectRadianceHDRHeader,
  normalizeEnvironmentMapName,
  prepareEnvironmentMapFile
} from '../src/core/EnvironmentMapAsset.js';

function makeHDRHeader({ width = 512, height = 256, format = '32-bit_rle_rgbe' } = {}) {
  return new TextEncoder().encode(`#?RADIANCE\nFORMAT=${format}\n\n-Y ${height} +X ${width}\n`);
}

function fileFrom(bytes, name = 'test.hdr') {
  return {
    name,
    size: bytes.byteLength,
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength)
  };
}

test('Radiance HDR header dimensions are read without decoding pixel payloads', () => {
  assert.deepEqual(inspectRadianceHDRHeader(makeHDRHeader()), { width: 512, height: 256 });
  assert.deepEqual(inspectRadianceHDRHeader(makeHDRHeader({ width: 1024, height: 512 })), { width: 1024, height: 512 });
});

test('Radiance HDR header rejects wrong signatures, formats, missing dimensions and oversized resolution', () => {
  assert.throws(() => inspectRadianceHDRHeader(new TextEncoder().encode('not an hdr')), /Radiance/);
  assert.throws(() => inspectRadianceHDRHeader(makeHDRHeader({ format: '32-bit_rgbe' })), /RLE RGBE/);
  assert.throws(() => inspectRadianceHDRHeader(new TextEncoder().encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n')), /resolution/);
  assert.throws(() => inspectRadianceHDRHeader(makeHDRHeader({ width: 2048, height: 1024 })), /resolution/);
  assert.throws(() => inspectRadianceHDRHeader(new Uint8Array(ENVIRONMENT_MAP_LIMITS.maxFileBytes + 1)), /1 MB/);
});

test('HDR base64 encoding and decoding preserve the original bytes', () => {
  const source = new Uint8Array([0, 1, 2, 127, 128, 254, 255]);
  const encoded = encodeEnvironmentMapBytes(source);
  assert.deepEqual(new Uint8Array(decodeEnvironmentMapData(encoded)), source);
  assert.throws(() => decodeEnvironmentMapData('not base64!'), /invalid or too large/);
  assert.throws(() => decodeEnvironmentMapData(''), /invalid or too large/);
});

test('local HDR file preparation returns validated dimensions, safe name and base64 data', async () => {
  const header = makeHDRHeader({ width: 256, height: 128 });
  const asset = await prepareEnvironmentMapFile(fileFrom(header, '  showroom.hdr  '));
  assert.deepEqual({ name: asset.name, width: asset.width, height: asset.height }, {
    name: 'showroom.hdr', width: 256, height: 128
  });
  assert.deepEqual(new Uint8Array(decodeEnvironmentMapData(asset.data)), header);
});

test('local HDR import rejects unsupported names, missing files and oversized input before storage', async () => {
  const header = makeHDRHeader();
  await assert.rejects(() => prepareEnvironmentMapFile(null), /Choose an HDR file/);
  await assert.rejects(() => prepareEnvironmentMapFile(fileFrom(header, 'studio.png')), /\.hdr or \.rgbe/);
  await assert.rejects(() => prepareEnvironmentMapFile({
    name: 'large.hdr', size: ENVIRONMENT_MAP_LIMITS.maxFileBytes + 1, arrayBuffer: async () => new ArrayBuffer(0)
  }), /1 MB or smaller/);
  await assert.rejects(() => prepareEnvironmentMapFile({
    name: 'truncated.hdr', size: header.byteLength + 1, arrayBuffer: async () => header.buffer
  }), /read completely/);
});

test('HDR asset names remove control characters and are capped', () => {
  assert.equal(normalizeEnvironmentMapName('  studio\n.hdr  '), 'studio.hdr');
  assert.equal(normalizeEnvironmentMapName('x'.repeat(120)), 'x'.repeat(96));
  assert.equal(normalizeEnvironmentMapName('\u0000\u0001'), '');
});
