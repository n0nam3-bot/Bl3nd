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
  const includeRoughnessField = options.includeRoughnessField === true;
  const includeNormalField = options.includeNormalField === true;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const offset = vertex * 3;
    const x = Number(values[offset]), y = Number(values[offset + 1]), z = Number(values[offset + 2]);
    if (![x, y, z].every(Number.isFinite)) return null;
    if (normalValues && ![Number(normalValues[offset]), Number(normalValues[offset + 1]), Number(normalValues[offset + 2])].every(Number.isFinite)) return null;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    if (includeRoughnessField || includeNormalField) { minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z); }
  }
  const spanX = maxX - minX, spanY = maxY - minY;
  if (spanX <= 1e-8 || spanY <= 1e-8) return null;
  const vertexColors = buildGroundSurfaceLayerColors(values, normalValues, { ...settings, paintMask: null });
  if (!vertexColors) return null;

  const field = new Float32Array(side * side * 3);
  const roughnessField = includeRoughnessField ? new Float32Array(side * side).fill(1) : null;
  const normalHeightField = includeNormalField ? new Float32Array(side * side) : null;
  const layerControls = normalizeGroundSurfaceLayerControls(options);
  field.fill(1);
  const covered = new Uint8Array(side * side);
  let coveredCount = 0;
  let rasterWork = 0;
  const heightRange = includeRoughnessField || includeNormalField ? maxZ - minZ : 0;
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
        if (roughnessField || normalHeightField) {
          const z = Number(values[aOffset + 2]) * wa + Number(values[bOffset + 2]) * wb + Number(values[cOffset + 2]) * wc;
          const height = heightRange > 1e-8 ? clamp01((z - minZ) / heightRange) : 0.36;
          let nx = 0, ny = 0, nz = 1;
          if (normalValues) {
            nx = Number(normalValues[aOffset]) * wa + Number(normalValues[bOffset]) * wb + Number(normalValues[cOffset]) * wc;
            ny = Number(normalValues[aOffset + 1]) * wa + Number(normalValues[bOffset + 1]) * wb + Number(normalValues[cOffset + 1]) * wc;
            nz = Number(normalValues[aOffset + 2]) * wa + Number(normalValues[bOffset + 2]) * wb + Number(normalValues[cOffset + 2]) * wc;
          }
          const normalLength = Math.hypot(nx, ny, nz);
          const slope = normalLength > 1e-8 ? clamp01(Math.hypot(nx, ny) / normalLength) : 0;
          if (roughnessField) {
            const profileMultiplier = groundSurfaceRoughnessMultiplier(settings.profile, height, slope, u, v, layerControls.detailScale, layerControls.snowLine);
            roughnessField[pixel] = 1 + (profileMultiplier - 1) * settings.strength * coverage;
          }
          if (normalHeightField) {
            normalHeightField[pixel] = groundSurfaceNormalHeight(settings.profile, height, slope, u, v, layerControls.detailScale, layerControls.snowLine)
              * settings.strength * coverage;
          }
        }
        covered[pixel] = 1;
        coveredCount++;
      }
    }
  }
  if (coveredCount < Math.floor(side * side * 0.92)) return null;
  return { size: side, minX, maxX, minY, maxY, values: field, ...(roughnessField ? { roughnessValues: roughnessField } : {}), ...(normalHeightField ? { normalHeightValues: normalHeightField } : {}), coveredCount };
}


function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function smoothstep(edge0, edge1, value) {
  const span = edge1 - edge0;
  const t = span === 0 ? 0 : clamp01((value - edge0) / span);
  return t * t * (3 - 2 * t);
}

function groundSurfaceRoughnessMultiplier(profile, height, slope, u, v, detailScale, snowLine) {
  const coarse = tileNoise(u, v, Math.max(1, Math.round(9 * detailScale)), 419);
  const middle = tileNoise(u, v, Math.max(1, Math.round(27 * detailScale)), 421);
  const fine = tileNoise(u, v, Math.max(1, Math.round(83 * detailScale)), 431);
  const grain = tileNoise(u, v, Math.max(1, Math.round(167 * detailScale)), 433);
  const broad = coarse - 0.5;
  const breakup = middle - 0.5;
  const micro = fine - 0.5;
  const grit = grain - 0.5;
  let variation = 0;
  if (profile === 'natural') {
    const vegetation = 1 - smoothstep(0.38, 0.78, slope);
    variation = broad * 0.075 + breakup * 0.075 + micro * 0.055 + grit * 0.035 - vegetation * 0.018;
  } else if (profile === 'alpine') {
    const snow = smoothstep(snowLine, Math.min(1, snowLine + 0.12), height);
    const exposedRock = clamp01(slope * 1.15 + height * 0.18 - 0.3);
    const crystal = (grit * 0.07 + Math.abs(micro) * 0.045);
    const rockGrain = broad * 0.08 + breakup * 0.09 + micro * 0.06;
    variation = rockGrain * (0.55 + exposedRock * 0.7) * (1 - snow * 0.48) + crystal * (0.35 + snow * 0.35) - snow * 0.035;
  } else if (profile === 'arid') {
    const ripple = 0.5 + 0.5 * Math.sin((v * 36 * detailScale + coarse * 1.8) * Math.PI * 2);
    variation = (ripple - 0.5) * 0.13 + breakup * 0.055 + micro * 0.045 + grit * 0.025;
  } else if (profile === 'rocky') {
    const ridge = 1 - Math.abs(middle * 2 - 1);
    const fissure = 1 - Math.abs(fine * 2 - 1);
    variation = (ridge - 0.5) * 0.15 + (fissure - 0.5) * 0.09 + broad * 0.07 + grit * 0.045 + (slope - 0.35) * 0.035;
  }
  return Math.max(0.72, Math.min(1.28, 1 + variation));
}


/**
 * A low-amplitude, tileable micro-height field for tangent-space normal detail.
 * Profile identity, local terrain height/slope, controls and the active paint
 * mask all contribute. The field is kept as height so the final composite can
 * derive normals with stable finite differences at the fixed texture size.
 */
function groundSurfaceNormalHeight(profile, height, slope, u, v, detailScale, snowLine) {
  const scale = Math.max(0.5, Math.min(2.5, Number(detailScale) || 1));
  const noise = (cells, salt) => tileNoise(u, v, Math.max(1, Math.min(120, Math.round(cells * scale))), salt) - 0.5;
  const broad = noise(9, 541);
  const middle = noise(29, 547);
  const fine = noise(71, 557);
  const grain = noise(103, 563);
  if (profile === 'natural') {
    const softSoil = 1 - smoothstep(0.45, 0.9, slope) * 0.28;
    return (broad * 0.046 + middle * 0.025 + fine * 0.013 + grain * 0.006) * softSoil;
  }
  if (profile === 'alpine') {
    const snow = smoothstep(snowLine, Math.min(1, snowLine + 0.12), height);
    const exposedRock = clamp01(slope * 1.15 + height * 0.18 - 0.3);
    const rock = broad * 0.048 + middle * 0.03 + fine * 0.015;
    const crystal = Math.abs(grain) * 0.01;
    return rock * (0.45 + exposedRock * 0.8) * (1 - snow * 0.68) + crystal * (0.35 + snow * 0.65);
  }
  if (profile === 'arid') {
    const ripple = Math.sin((v * 18 * scale + (broad + 0.5) * 1.3) * Math.PI * 2) * 0.028;
    return ripple + middle * 0.022 + fine * 0.012 + grain * 0.005;
  }
  if (profile === 'rocky') {
    const ridge = 1 - Math.abs((middle + 0.5) * 2 - 1);
    const fissure = 1 - Math.abs((fine + 0.5) * 2 - 1);
    return (ridge - 0.5) * 0.055 + (fissure - 0.5) * 0.028 + broad * 0.022 + grain * 0.008 + (slope - 0.35) * 0.004;
  }
  return 0;
}

/**
 * Build a subtle, profile-specific roughness response from the same editable
 * Ground triangles and active profile paint mask used by the color composite.
 * Values are multipliers around 1, so a zero-coverage pixel leaves the source
 * roughness map unchanged. No source material pixels or mesh data are mutated.
 */
export function buildGroundSurfaceLayerRoughnessField(positions, normals, indices, options = {}) {
  const field = buildGroundSurfaceLayerTextureField(positions, normals, indices, {
    ...options,
    includeRoughnessField: true
  });
  if (!field?.roughnessValues) return null;
  return {
    size: field.size,
    minX: field.minX,
    maxX: field.maxX,
    minY: field.minY,
    maxY: field.maxY,
    values: field.roughnessValues,
    coveredCount: field.coveredCount
  };
}

/**
 * Build profile-specific tangent-space micro-height from the same bounded
 * triangle raster pass used by Base Color and Roughness.
 */
export function buildGroundSurfaceLayerNormalField(positions, normals, indices, options = {}) {
  const field = buildGroundSurfaceLayerTextureField(positions, normals, indices, {
    ...options,
    includeNormalField: true
  });
  if (!field?.normalHeightValues) return null;
  return {
    size: field.size,
    minX: field.minX,
    maxX: field.maxX,
    minY: field.minY,
    maxY: field.maxY,
    values: field.normalHeightValues,
    coveredCount: field.coveredCount
  };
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


/** Composite profile roughness into the green channel used by MeshStandardMaterial. */
export function compositeGroundSurfaceLayerRoughnessTexture(source, field, {
  textureScale = 1, patternUnits = 4
} = {}) {
  if (!source?.data || !Number.isInteger(source.width) || !Number.isInteger(source.height)
    || !field?.values || !Number.isInteger(field.size) || field.values.length !== field.size * field.size) return null;
  const side = field.size;
  const output = new Uint8Array(side * side * 4);
  const safeScale = Number.isFinite(Number(textureScale)) ? Math.max(0.25, Math.min(8, Number(textureScale))) : 1;
  for (let y = 0; y < side; y++) {
    const localY = field.minY + ((y + 0.5) / side) * (field.maxY - field.minY);
    for (let x = 0; x < side; x++) {
      const localX = field.minX + ((x + 0.5) / side) * (field.maxX - field.minX);
      const base = sampleBaseTexture(source, localX / patternUnits * safeScale, localY / patternUnits * safeScale);
      const offset = (y * side + x) * 4;
      const roughness = Math.max(0, Math.min(1, base[1] * field.values[y * side + x]));
      const value = Math.round(roughness * 255);
      output[offset] = value;
      output[offset + 1] = value;
      output[offset + 2] = value;
      output[offset + 3] = 255;
    }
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
    { ...settings, includeRoughnessField: settings.includeRoughnessField === true, size: GROUND_SURFACE_LAYER_TEXTURE_SIZE }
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
  if (settings.includeRoughnessField === true && field.roughnessValues) {
    texture.userData.bl3ndGroundSurfaceLayerRoughnessField = {
      size: field.size, minX: field.minX, maxX: field.maxX, minY: field.minY, maxY: field.maxY,
      values: field.roughnessValues, coveredCount: field.coveredCount
    };
  }
  if (settings.includeNormalField === true && field.normalHeightValues) {
    texture.userData.bl3ndGroundSurfaceLayerNormalHeightField = {
      size: field.size, minX: field.minX, maxX: field.maxX, minY: field.minY, maxY: field.maxY,
      values: field.normalHeightValues, coveredCount: field.coveredCount
    };
  }
  return texture;
}

/** Build a linear roughness DataTexture on the Ground's normalized second UV set. */
export function createGroundSurfaceLayerRoughnessMap(THREE, roughnessTexture, geometry, settings = {}) {
  const source = readGroundBaseTexturePixels(roughnessTexture);
  if (!source || typeof THREE?.DataTexture !== 'function') return null;
  const reusableField = settings.field;
  const field = reusableField?.values?.length === GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2
    ? reusableField
    : buildGroundSurfaceLayerRoughnessField(
      geometry?.getAttribute?.('position'), geometry?.getAttribute?.('normal'), geometry?.index,
      { ...settings, size: GROUND_SURFACE_LAYER_TEXTURE_SIZE }
    );
  if (!field) return null;
  const pixels = compositeGroundSurfaceLayerRoughnessTexture(source, field, settings);
  if (!pixels) return null;
  const texture = new THREE.DataTexture(pixels, field.size, field.size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.flipY = false;
  texture.channel = 1;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  texture.userData ||= {};
  texture.userData.bl3ndGroundSurfaceLayerRoughnessMap = true;
  return texture;
}

/** Composite micro-height gradients with the existing tangent-space normal map. */
export function compositeGroundSurfaceLayerNormalTexture(source, field, {
  textureScale = 1, patternUnits = 4, normalStrength = 1
} = {}) {
  if (!source?.data || !Number.isInteger(source.width) || !Number.isInteger(source.height)
    || !field?.values || !Number.isInteger(field.size) || field.values.length !== field.size * field.size) return null;
  const side = field.size;
  const output = new Uint8Array(side * side * 4);
  const safeScale = Number.isFinite(Number(textureScale)) ? Math.max(0.25, Math.min(8, Number(textureScale))) : 1;
  const safeStrength = Number.isFinite(Number(normalStrength)) ? Math.max(0, Math.min(2, Number(normalStrength))) : 1;
  const derivativeScale = 0.18 * safeStrength;
  const readHeight = (x, y) => field.values[Math.max(0, Math.min(side - 1, y)) * side + Math.max(0, Math.min(side - 1, x))];
  for (let y = 0; y < side; y++) {
    const localY = field.minY + ((y + 0.5) / side) * (field.maxY - field.minY);
    for (let x = 0; x < side; x++) {
      const localX = field.minX + ((x + 0.5) / side) * (field.maxX - field.minX);
      const base = sampleBaseTexture(source, localX / patternUnits * safeScale, localY / patternUnits * safeScale);
      const heightLeft = readHeight(x - 1, y), heightRight = readHeight(x + 1, y);
      const heightDown = readHeight(x, y - 1), heightUp = readHeight(x, y + 1);
      const detailX = -(heightRight - heightLeft) * side * 0.5 * derivativeScale;
      const detailY = -(heightUp - heightDown) * side * 0.5 * derivativeScale;
      const offset = (y * side + x) * 4;
      if (Math.abs(detailX) + Math.abs(detailY) < 1e-7) {
        for (let channel = 0; channel < 4; channel++) output[offset + channel] = Math.round(base[channel] * 255);
        continue;
      }
      const sourceX = base[0] * 2 - 1;
      const sourceY = base[1] * 2 - 1;
      const sourceZ = Math.max(0.15, base[2] * 2 - 1);
      const slopeX = sourceX / sourceZ + detailX;
      const slopeY = sourceY / sourceZ + detailY;
      const length = Math.hypot(slopeX, slopeY, 1) || 1;
      output[offset] = Math.round((slopeX / length * 0.5 + 0.5) * 255);
      output[offset + 1] = Math.round((slopeY / length * 0.5 + 0.5) * 255);
      output[offset + 2] = Math.round((1 / length * 0.5 + 0.5) * 255);
      output[offset + 3] = Math.round(Math.max(0, Math.min(1, base[3])) * 255);
    }
  }
  return output;
}

/** Build a linear tangent-space Normal DataTexture on the Ground's second UV set. */
export function createGroundSurfaceLayerNormalMap(THREE, normalTexture, geometry, settings = {}) {
  const source = readGroundBaseTexturePixels(normalTexture);
  if (!source || typeof THREE?.DataTexture !== 'function') return null;
  const reusableField = settings.field;
  const field = reusableField?.values?.length === GROUND_SURFACE_LAYER_TEXTURE_SIZE ** 2
    ? reusableField
    : buildGroundSurfaceLayerNormalField(
      geometry?.getAttribute?.('position'), geometry?.getAttribute?.('normal'), geometry?.index,
      { ...settings, size: GROUND_SURFACE_LAYER_TEXTURE_SIZE }
    );
  if (!field) return null;
  const pixels = compositeGroundSurfaceLayerNormalTexture(source, field, settings);
  if (!pixels) return null;
  const texture = new THREE.DataTexture(pixels, field.size, field.size, THREE.RGBAFormat);
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.flipY = false;
  texture.channel = 1;
  texture.colorSpace = THREE.NoColorSpace;
  texture.needsUpdate = true;
  texture.userData ||= {};
  texture.userData.bl3ndGroundSurfaceLayerNormalMap = true;
  return texture;
}

