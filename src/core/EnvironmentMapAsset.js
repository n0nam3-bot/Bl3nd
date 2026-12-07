/** Bounds and file preparation for locally supplied Radiance RGBE environment maps. */
export const ENVIRONMENT_MAP_LIMITS = Object.freeze({
  maxFileBytes: 1024 * 1024,
  maxWidth: 1024,
  maxHeight: 512,
  maxPixels: 1024 * 512,
  maxHeaderBytes: 8192,
  maxNameLength: 96
});

const BASE64_PREFIX = 'data:application/octet-stream;base64,';
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

function asBytes(value) {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (ArrayBuffer.isView(value)) return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  throw new TypeError('The HDR file data is not a byte buffer.');
}

export function inspectRadianceHDRHeader(value) {
  const bytes = asBytes(value);
  if (!bytes.length || bytes.length > ENVIRONMENT_MAP_LIMITS.maxFileBytes) {
    throw new RangeError('HDR files must be between 1 byte and 1 MB.');
  }
  const header = new TextDecoder('latin1').decode(bytes.subarray(0, ENVIRONMENT_MAP_LIMITS.maxHeaderBytes));
  if (!/^#\?(?:RADIANCE|RGBE)(?:\r?\n)/.test(header)) {
    throw new TypeError('Choose a Radiance .hdr file with a valid RGBE header.');
  }
  if (!/^FORMAT=32-bit_rle_rgbe\s*$/m.test(header)) {
    throw new TypeError('Only 32-bit RLE RGBE HDR files are supported.');
  }
  const resolution = header.match(/(?:^|\n)[+-]Y\s+(\d+)\s+[+-]X\s+(\d+)\s*(?:\r?\n|$)/);
  if (!resolution) throw new TypeError('The HDR resolution header could not be read.');
  const height = Number(resolution[1]);
  const width = Number(resolution[2]);
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height)
      || width < 16 || height < 8
      || width > ENVIRONMENT_MAP_LIMITS.maxWidth
      || height > ENVIRONMENT_MAP_LIMITS.maxHeight
      || width * height > ENVIRONMENT_MAP_LIMITS.maxPixels) {
    throw new RangeError('HDR resolution must be at least 16×8 and no larger than 1024×512.');
  }
  return { width, height };
}

export function encodeEnvironmentMapBytes(value) {
  const bytes = asBytes(value);
  if (!bytes.length || bytes.length > ENVIRONMENT_MAP_LIMITS.maxFileBytes) {
    throw new RangeError('HDR files must be between 1 byte and 1 MB.');
  }
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize)));
  }
  if (typeof btoa !== 'function') throw new Error('Base64 encoding is unavailable in this browser.');
  return btoa(binary);
}

export function decodeEnvironmentMapData(value) {
  if (typeof value !== 'string' || value.length > Math.ceil(ENVIRONMENT_MAP_LIMITS.maxFileBytes * 4 / 3) + 8
      || !BASE64_PATTERN.test(value)) {
    throw new TypeError('The saved HDR environment data is invalid or too large.');
  }
  if (typeof atob !== 'function') throw new Error('Base64 decoding is unavailable in this browser.');
  const binary = atob(value);
  if (!binary.length || binary.length > ENVIRONMENT_MAP_LIMITS.maxFileBytes) {
    throw new RangeError('The saved HDR environment data exceeds the 1 MB limit.');
  }
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes.buffer;
}

export function normalizeEnvironmentMapName(value, fallback = '') {
  if (typeof value !== 'string') return fallback;
  const name = value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, ENVIRONMENT_MAP_LIMITS.maxNameLength);
  return name || fallback;
}

export async function prepareEnvironmentMapFile(file) {
  if (!file || typeof file.arrayBuffer !== 'function') throw new TypeError('Choose an HDR file to import.');
  const name = normalizeEnvironmentMapName(file.name, 'Environment.hdr');
  if (!/\.(?:hdr|rgbe)$/i.test(name)) throw new TypeError('Choose a .hdr or .rgbe file.');
  if (!Number.isFinite(file.size) || file.size < 1 || file.size > ENVIRONMENT_MAP_LIMITS.maxFileBytes) {
    throw new RangeError('HDR files must be 1 MB or smaller.');
  }
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes.byteLength !== file.size) throw new Error('The HDR file could not be read completely.');
  const dimensions = inspectRadianceHDRHeader(bytes);
  const data = encodeEnvironmentMapBytes(bytes);
  return {
    data,
    name,
    ...dimensions
  };
}
