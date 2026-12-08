import { GROUND_DEFAULT_SIZE, buildGroundSurfaceLayerColors, normalizeGroundSize, normalizeGroundSurfaceLayerControls, normalizeGroundSurfaceLayerSettings } from './GroundObject.js';
import { sampleGroundSurfacePaintMask } from './GroundSurfaceLayerPaint.js';

export const GROUND_SURFACE_LAYER_TEXTURE_SIZE = 256;
export const GROUND_SURFACE_LAYER_MAX_VERTICES = 50_000;
export const GROUND_SURFACE_LAYER_MAX_TRIANGLES = 100_000;
export const GROUND_SURFACE_LAYER_MAX_RASTER_WORK = 4_000_000;

function wrap01(value) {
  return ((value % 1) + 1) % 1;
}

function srgbToLinear(value) {
  const channel = Math.max(0, Math.min(1, value));
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToSrgb(value) {
  const channel = Math.max(0, Math.min(1, value));
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * (channel ** (1 / 2.4)) - 0.055;
}

function hash(x, y, salt = 0) {
  let value = (Math.imul((x | 0) ^ (salt * 374761393), 668265263)
    + Math.imul((y | 0) ^ (salt * 1274126177), 2246822519)) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, cells, salt) {
  const gx = u * cells, gy = v * cells;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const tx = gx - x0, ty = gy - y0;
  const smooth = value => value * value * (3 - 2 * value);
  const sx = smooth(tx), sy = smooth(ty);
  const wrap = value => ((value % cells) + cells) % cells;
  const a = hash(wrap(x0), wrap(y0), salt);
  const b = hash(wrap(x0 + 1), wrap(y0), salt);
  const c = hash(wrap(x0), wrap(y0 + 1), salt);
  const d = hash(wrap(x0 + 1), wrap(y0 + 1), salt);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

/**
 * Rasterize the current editable Ground triangles into a high-resolution tint
 * field. The source Half-Edge positions/topology remain untouched. The map is
 * regenerated from the current geometry after every Ground rebuild.
 */
export function buildGroundSurfaceLayerTextureField(positions, normals, indices, options = {}) {
  const { profile = 'off', strength = 1, size = GROUND_SURFACE_LAYER_TEXTURE_SIZE } = options;
  const values = positions?.array || positions;
  const normalValues = normals?.array || normals;
  const indexValues = indices?.array || indices;
  const settings = { ...normalizeGroundSurfaceLayerSettings(profile, strength), ...normalizeGroundSurfaceLayerControls(options), size: normalizeGroundSize(options.size ?? GROUND_DEFAULT_SIZE) };
  const side = Math.max(32, Math.min(512, Math.floor(Number(size) || GROUND_SURFACE_LAYER_TEXTURE_SIZE)));
  if (settings.profile === 'off' || settings.strength <= 0 || !values || values.length < 9 || values.length % 3 !== 0
    || !indexValues || indexValues.length < 3 || indexValues.length % 3 !== 0) return null;
  if (normalValues && normalValues.length !== values.length) return null;
  const vertexCount = values.length / 3;
  const triangleCount = indexValues.length / 3;
  if (vertexCount > GROUND_SURFACE_LAYER_MAX_VERTICES || triangleCount > GROUND_SURFACE_LAYER_MAX_TRIANGLES) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const offset = vertex * 3;
    const x = Number(values[offset]), y = Number(values[offset + 1]), z = Number(values[offset + 2]);
    if (![x, y, z].every(Number.isFinite)) return null;
    if (normalValues && ![Number(normalValues[offset]), Number(normalValues[offset + 1]), Number(normalValues[offset + 2])].every(Number.isFinite)) return null;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const spanX = maxX - minX, spanY = maxY - minY;
  if (spanX <= 1e-8 || spanY <= 1e-8) return null;
  const vertexColors = buildGroundSurfaceLayerColors(values, normalValues, { ...settings, paintMask: null });
  if (!vertexColors) return null;

  const field = new Float32Array(side * side * 3);
  const layerControls = normalizeGroundSurfaceLayerControls(options);
  field.fill(1);
  const covered = new Uint8Array(side * side);
  let coveredCount = 0;
  let rasterWork = 0;
  for (let triangle = 0; triangle < indexValues.length; triangle += 3) {
    const ia = Number(indexValues[triangle]), ib = Number(indexValues[triangle + 1]), ic = Number(indexValues[triangle + 2]);
    if (![ia, ib, ic].every(index => Number.isInteger(index) && index >= 0 && index < vertexCount)) return null;
    const ax = (Number(values[ia * 3]) - minX) / spanX;
    const ay = (Number(values[ia * 3 + 1]) - minY) / spanY;
    const bx = (Number(values[ib * 3]) - minX) / spanX;
    const by = (Number(values[ib * 3 + 1]) - minY) / spanY;
    const cx = (Number(values[ic * 3]) - minX) / spanX;
    const cy = (Number(values[ic * 3 + 1]) - minY) / spanY;
    const denominator = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
    if (!Number.isFinite(denominator) || Math.abs(denominator) <= 1e-12) continue;
    const pixelMinX = Math.max(0, Math.floor(Math.min(ax, bx, cx) * side));
    const pixelMaxX = Math.min(side - 1, Math.floor(Math.max(ax, bx, cx) * side));
    const pixelMinY = Math.max(0, Math.floor(Math.min(ay, by, cy) * side));
    const pixelMaxY = Math.min(side - 1, Math.floor(Math.max(ay, by, cy) * side));
    const boundsWidth = pixelMaxX - pixelMinX + 1;
    const boundsHeight = pixelMaxY - pixelMinY + 1;
    if (boundsWidth > 0 && boundsHeight > 0) {
      rasterWork += boundsWidth * boundsHeight;
      if (rasterWork > GROUND_SURFACE_LAYER_MAX_RASTER_WORK) return null;
    }
    const aOffset = ia * 3, bOffset = ib * 3, cOffset = ic * 3;
    for (let py = pixelMinY; py <= pixelMaxY; py++) {
      const v = (py + 0.5) / side;
      for (let px = pixelMinX; px <= pixelMaxX; px++) {
        const pixel = py * side + px;
        if (covered[pixel]) continue;
        const u = (px + 0.5) / side;
        const wa = ((by - cy) * (u - cx) + (cx - bx) * (v - cy)) / denominator;
        const wb = ((cy - ay) * (u - cx) + (ax - cx) * (v - cy)) / denominator;
        const wc = 1 - wa - wb;
        if (wa < -1e-6 || wb < -1e-6 || wc < -1e-6) continue;
        const detailNoise = tileNoise(u, v, Math.max(1, Math.round(43 * layerControls.detailScale)), 307) * 0.50
          + tileNoise(u, v, Math.max(1, Math.round(97 * layerControls.detailScale)), 311) * 0.32
          + tileNoise(u, v, Math.max(1, Math.round(181 * layerControls.detailScale)), 313) * 0.18;
        const fineGrain = 0.94 + detailNoise * 0.12;
        const offset = pixel * 3;
        const coverage = sampleGroundSurfacePaintMask(options.paintMask, u, v);
        for (let channel = 0; channel < 3; channel++) {
          const tint = vertexColors[aOffset + channel] * wa
            + vertexColors[bOffset + channel] * wb
            + vertexColors[cOffset + channel] * wc;
          const maskedTint = 1 + (tint * fineGrain - 1) * coverage;
          field[offset + channel] = Math.max(0.2, Math.min(2, maskedTint));
        }
        covered[pixel] = 1;
        coveredCount++;
      }
    }
  }
  if (coveredCount < Math.floor(side * side * 0.92)) return null;
  return { size: side, minX, maxX, minY, maxY, values: field, coveredCount };
}

/** Extract raw pixels from DataTexture or locally loaded image textures. */
export function readGroundBaseTexturePixels(texture, {
  createCanvas = () => globalThis.document?.createElement?.('canvas')
} = {}) {
  const image = texture?.image;
  if (!image) return null;
  const width = Math.floor(Number(image.width || image.videoWidth || image.naturalWidth));
  const height = Math.floor(Number(image.height || image.videoHeight || image.naturalHeight));
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 || width * height > 1_000_000) return null;
  if (image.data && typeof image.data.length === 'number' && image.data.length >= width * height * 3) {
    const channels = image.data.length >= width * height * 4 ? 4 : 3;
    return { data: image.data, width, height, channels, flipY: texture.flipY === true };
  }
  let canvas;
  try {
    if (typeof globalThis.OffscreenCanvas === 'function') canvas = new globalThis.OffscreenCanvas(width, height);
    else canvas = createCanvas?.();
    if (!canvas?.getContext) return null;
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) return null;
    context.drawImage(image, 0, 0, width, height);
    const pixels = context.getImageData(0, 0, width, height);
    return { data: pixels.data, width, height, channels: 4, flipY: texture.flipY === true };
  } catch {
    return null;
  } finally {
    if (canvas && 'width' in canvas && typeof globalThis.OffscreenCanvas !== 'function') {
      canvas.width = 0; canvas.height = 0;
    }
  }
}

function sampleBaseTexture(source, u, v) {
  const { data, width, height, channels } = source;
  const wrappedU = wrap01(u), wrappedV = wrap01(source.flipY ? 1 - v : v);
  const x = wrappedU * width - 0.5, y = wrappedV * height - 0.5;
  const x0raw = Math.floor(x), y0raw = Math.floor(y);
  const tx = x - x0raw, ty = y - y0raw;
  const wrapX = value => ((value % width) + width) % width;
  const wrapY = value => ((value % height) + height) % height;
  const read = (px, py, channel) => Number(data[(wrapY(py) * width + wrapX(px)) * channels + Math.min(channel, channels - 1)]) / 255;
  const output = [];
  for (let channel = 0; channel < 4; channel++) {
    const sourceChannel = channel === 3 && channels === 3 ? 0 : channel;
    const a = read(x0raw, y0raw, sourceChannel), b = read(x0raw + 1, y0raw, sourceChannel);
    const c = read(x0raw, y0raw + 1, sourceChannel), d = read(x0raw + 1, y0raw + 1, sourceChannel);
    const top = a + (b - a) * tx, bottom = c + (d - c) * tx;
    output.push(channel === 3 && channels === 3 ? 1 : top + (bottom - top) * ty);
  }
  return output;
}

/** Composite the layer tint into a new map, leaving the original map untouched. */
export function compositeGroundSurfaceLayerTexture(source, field, {
  textureScale = 1, patternUnits = 4
} = {}) {
  if (!source?.data || !Number.isInteger(source.width) || !Number.isInteger(source.height)
    || !field?.values || !Number.isInteger(field.size) || field.values.length !== field.size * field.size * 3) return null;
  const side = field.size;
  const output = new Uint8Array(side * side * 4);
  const safeScale = Number.isFinite(Number(textureScale)) ? Math.max(0.25, Math.min(8, Number(textureScale))) : 1;
  for (let y = 0; y < side; y++) {
    const localY = field.minY + ((y + 0.5) / side) * (field.maxY - field.minY);
    for (let x = 0; x < side; x++) {
      const localX = field.minX + ((x + 0.5) / side) * (field.maxX - field.minX);
      const base = sampleBaseTexture(source, localX / patternUnits * safeScale, localY / patternUnits * safeScale);
      const fieldOffset = (y * side + x) * 3;
      const outputOffset = (y * side + x) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const tint = Math.max(0.2, Math.min(2, field.values[fieldOffset + channel]));
        const linear = Math.max(0, Math.min(1, srgbToLinear(base[channel]) * tint));
        output[outputOffset + channel] = Math.round(linearToSrgb(linear) * 255);
      }
      output[outputOffset + 3] = Math.round(Math.max(0, Math.min(1, base[3])) * 255);
    }
  }
  return output;
}

/** Add a second UV set spanning the editable Ground footprint. */
export function applyGroundSurfaceLayerUVs(THREE, geometry, positions) {
  const values = positions?.array || positions;
  if (!THREE?.Float32BufferAttribute || !geometry?.setAttribute || !values || values.length < 6 || values.length % 3 !== 0) return false;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let index = 0; index < values.length; index += 3) {
    const x = Number(values[index]), y = Number(values[index + 1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  const spanX = maxX - minX, spanY = maxY - minY;
  if (spanX <= 1e-8 || spanY <= 1e-8) return false;
  const uv = new Float32Array(values.length / 3 * 2);
  for (let index = 0; index < values.length / 3; index++) {
    uv[index * 2] = (Number(values[index * 3]) - minX) / spanX;
    uv[index * 2 + 1] = (Number(values[index * 3 + 1]) - minY) / spanY;
  }
  geometry.setAttribute('uv1', new THREE.Float32BufferAttribute(uv, 2));
  return true;
}

/** Build a ready-to-use sRGB DataTexture on the Ground's second UV channel. */
export function createGroundSurfaceLayerMap(THREE, baseTexture, geometry, settings = {}) {
  const source = readGroundBaseTexturePixels(baseTexture);
  if (!source || typeof THREE?.DataTexture !== 'function') return null;
  const field = buildGroundSurfaceLayerTextureField(
    geometry?.getAttribute?.('position'), geometry?.getAttribute?.('normal'), geometry?.index,
    { ...settings, size: GROUND_SURFACE_LAYER_TEXTURE_SIZE }
  );
  if (!field) return null;
  const pixels = compositeGroundSurfaceLayerTexture(source, field, settings);
  if (!pixels) return null;
  const texture = new THREE.DataTexture(pixels, field.size, field.size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.flipY = false;
  texture.channel = 1;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  texture.userData ||= {};
  texture.userData.bl3ndGroundSurfaceLayerMap = true;
  return texture;
}
