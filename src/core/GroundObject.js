import { isObjectHierarchyVisible } from './ObjectParenting.js';
import { sampleGroundSurfacePaintMask } from './GroundSurfaceLayerPaint.js';
export const GROUND_DEFAULT_SIZE = 20;
export const GROUND_MIN_SIZE = 4;
export const GROUND_MAX_SIZE = 200;
export const GROUND_CONTACT_OFFSET = 1.02;
export const GROUND_TERRAIN_HEIGHT_LIMIT = 0.02;
export const GROUND_TERRAIN_CENTER_OFFSET = GROUND_TERRAIN_HEIGHT_LIMIT;
export const GROUND_TERRAIN_PROFILE = 'microtopography-v1';
export const GROUND_TERRAIN_SHAPES = Object.freeze({
  flat: Object.freeze({ label: 'Flat', height: 0.02 }),
  rolling: Object.freeze({ label: 'Rolling Hills', height: 1.5 }),
  hills: Object.freeze({ label: 'Hills', height: 3.5 }),
  mountains: Object.freeze({ label: 'Mountains', height: 7.5 })
});
export const GROUND_TERRAIN_HEIGHT_MIN = 0;
export const GROUND_TERRAIN_HEIGHT_MAX = 16;
export const GROUND_MATERIAL_COLOR = 0x777f89;

// Lightweight PBR presets, not downloaded textures. Ground can still be
// fine-tuned with the shared material controls.
export const GROUND_SURFACE_PRESETS = Object.freeze({
  neutral: Object.freeze({ label: 'Neutral', color: 0x777f89, roughness: 0.96, metalness: 0 }),
  grass: Object.freeze({ label: 'Grass', color: 0x567d3d, roughness: 0.98, metalness: 0 }),
  sand: Object.freeze({ label: 'Sand', color: 0xc5ad79, roughness: 0.97, metalness: 0 }),
  concrete: Object.freeze({ label: 'Concrete', color: 0x92969a, roughness: 0.9, metalness: 0.02 }),
  asphalt: Object.freeze({ label: 'Asphalt', color: 0x343a40, roughness: 0.94, metalness: 0.01 }),
  snow: Object.freeze({ label: 'Snow', color: 0xdce5eb, roughness: 0.88, metalness: 0 })
});

export const GROUND_SURFACE_LAYER_PROFILES = Object.freeze({
  off: Object.freeze({ label: 'Off' }),
  natural: Object.freeze({ label: 'Natural' }),
  alpine: Object.freeze({ label: 'Alpine' }),
  arid: Object.freeze({ label: 'Arid' }),
  rocky: Object.freeze({ label: 'Rocky' })
});
export const GROUND_SURFACE_LAYER_STRENGTH_MIN = 0;
export const GROUND_SURFACE_LAYER_STRENGTH_MAX = 1.5;
export const GROUND_SURFACE_LAYER_STRENGTH_DEFAULT = 1;
export const GROUND_SURFACE_LAYER_CONTROL_DEFAULTS = Object.freeze({
  rockExposure: 0.5,
  snowLine: 0.795,
  transitionSoftness: 1,
  detailScale: 1
});

export function normalizeGroundSurfaceLayerControls(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  const clamp = (candidate, fallback, minimum, maximum, digits = 3) => {
    if (candidate === null || candidate === undefined || candidate === '') return fallback;
    const numeric = Number(candidate);
    const safe = Number.isFinite(numeric) ? numeric : fallback;
    const bounded = Math.max(minimum, Math.min(maximum, safe));
    const factor = 10 ** digits;
    return Math.round(bounded * factor) / factor;
  };
  return {
    rockExposure: clamp(source.rockExposure, GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.rockExposure, 0, 1),
    snowLine: clamp(source.snowLine, GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.snowLine, 0.55, 0.95),
    transitionSoftness: clamp(source.transitionSoftness, GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.transitionSoftness, 0.5, 2),
    detailScale: clamp(source.detailScale, GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.detailScale, 0.5, 2.5)
  };
}

const GROUND_SURFACE_LAYER_TINTS = Object.freeze({
  natural: Object.freeze({
    grass: Object.freeze([0.76, 1.12, 0.76]),
    soil: Object.freeze([1.16, 0.95, 0.78]),
    rock: Object.freeze([0.91, 0.95, 1.04]),
    snow: Object.freeze([1.10, 1.13, 1.18])
  }),
  alpine: Object.freeze({
    grass: Object.freeze([0.76, 1.06, 0.82]),
    soil: Object.freeze([1.15, 0.96, 0.82]),
    rock: Object.freeze([0.87, 0.94, 1.07]),
    snow: Object.freeze([1.17, 1.19, 1.23])
  }),
  arid: Object.freeze({
    grass: Object.freeze([0.95, 1.02, 0.86]),
    soil: Object.freeze([1.13, 0.96, 0.80]),
    rock: Object.freeze([1.04, 1.00, 0.91]),
    snow: Object.freeze([1.04, 1.03, 1.00]),
    sand: Object.freeze([1.18, 1.08, 0.82])
  }),
  rocky: Object.freeze({
    grass: Object.freeze([0.82, 1.05, 0.80]),
    soil: Object.freeze([1.12, 1.00, 0.85]),
    rock: Object.freeze([0.88, 0.93, 1.03]),
    snow: Object.freeze([1.08, 1.10, 1.13])
  })
});

export function normalizeGroundSurfaceLayerProfile(value, fallback = 'off') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(GROUND_SURFACE_LAYER_PROFILES, key)) return key;
  return Object.prototype.hasOwnProperty.call(GROUND_SURFACE_LAYER_PROFILES, fallback) ? fallback : 'off';
}

export function normalizeGroundSurfaceLayerStrength(value, fallback = GROUND_SURFACE_LAYER_STRENGTH_DEFAULT) {
  const fallbackNumber = fallback === null || fallback === undefined || fallback === '' ? NaN : Number(fallback);
  const fallbackValue = Number.isFinite(fallbackNumber)
    ? Math.min(GROUND_SURFACE_LAYER_STRENGTH_MAX, Math.max(GROUND_SURFACE_LAYER_STRENGTH_MIN, fallbackNumber))
    : GROUND_SURFACE_LAYER_STRENGTH_DEFAULT;
  if (value === null || value === undefined || value === '') return fallbackValue;
  const candidate = Number(value);
  if (!Number.isFinite(candidate)) return fallbackValue;
  return Math.round(Math.min(GROUND_SURFACE_LAYER_STRENGTH_MAX, Math.max(GROUND_SURFACE_LAYER_STRENGTH_MIN, candidate)) * 100) / 100;
}

export function normalizeGroundSurfaceLayerSettings(profile = 'off', strength = GROUND_SURFACE_LAYER_STRENGTH_DEFAULT) {
  return {
    profile: normalizeGroundSurfaceLayerProfile(profile),
    strength: normalizeGroundSurfaceLayerStrength(strength)
  };
}

function smoothstep(edge0, edge1, value) {
  const span = edge1 - edge0;
  const t = span === 0 ? 0 : Math.max(0, Math.min(1, (value - edge0) / span));
  return t * t * (3 - 2 * t);
}

function softenedStep(edge0, edge1, value, softness = 1) {
  const center = (edge0 + edge1) * 0.5;
  const halfWidth = Math.max(1e-4, (edge1 - edge0) * Math.max(0.5, softness) * 0.5);
  return smoothstep(center - halfWidth, center + halfWidth, value);
}

function groundSurfaceLayerWeights(profile, height, slope, noise, controls) {
  const elevation = Math.max(0, Math.min(1, height + (noise - 0.5) * 0.14));
  const incline = Math.max(0, Math.min(1, slope + (noise - 0.5) * 0.12));
  let grass = 1, soil = 0, rock = 0, snow = 0, sand = 0;
  const step = (low, high, sample) => softenedStep(low, high, sample, controls.transitionSoftness);
  const rockSlope = incline + (controls.rockExposure - GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.rockExposure) * 0.6;
  const snowElevation = elevation + (GROUND_SURFACE_LAYER_CONTROL_DEFAULTS.snowLine - controls.snowLine);
  if (profile === 'natural') {
    rock = Math.max(step(0.46, 0.72, rockSlope), step(0.72, 0.94, elevation) * 0.38);
    soil = step(0.39, 0.64, elevation) * (1 - rock) * 0.68;
    grass = Math.max(0, 1 - rock - soil);
  } else if (profile === 'alpine') {
    rock = Math.max(step(0.40, 0.68, rockSlope), step(0.57, 0.82, elevation) * 0.52);
    snow = step(0.68, 0.91, snowElevation) * (1 - rock * 0.62);
    soil = step(0.30, 0.53, elevation) * Math.max(0, 1 - rock - snow) * 0.58;
    grass = Math.max(0, 1 - rock - snow - soil);
  } else if (profile === 'arid') {
    rock = step(0.58, 0.84, rockSlope + elevation * 0.12);
    soil = step(0.34, 0.64, elevation) * (1 - rock) * 0.24;
    sand = Math.max(0, 1 - rock - soil);
    grass = 0;
  } else if (profile === 'rocky') {
    rock = Math.max(step(0.34, 0.63, rockSlope), step(0.67, 0.9, elevation) * 0.46);
    soil = step(0.40, 0.66, elevation) * (1 - rock) * 0.36;
    grass = Math.max(0, 1 - rock - soil);
  }
  const total = grass + soil + rock + snow + sand;
  if (!Number.isFinite(total) || total <= 1e-8) return { grass: 1, soil: 0, rock: 0, snow: 0, sand: 0 };
  return { grass: grass / total, soil: soil / total, rock: rock / total, snow: snow / total, sand: sand / total };
}

/**
 * Build non-destructive vertex tint multipliers from local elevation and slope.
 * The output multiplies the selected Ground material, retaining its base color,
 * generated texture maps, UVs and editable Half-Edge positions/topology.
 */
export function buildGroundSurfaceLayerColors(positions, normals, options = {}) {
  const { profile = 'off', strength = GROUND_SURFACE_LAYER_STRENGTH_DEFAULT, size = GROUND_DEFAULT_SIZE } = options;
  const values = positions?.array || positions;
  const normalValues = normals?.array || normals;
  const settings = normalizeGroundSurfaceLayerSettings(profile, strength);
  const controls = normalizeGroundSurfaceLayerControls(options);
  if (settings.profile === 'off' || settings.strength <= 0 || !values || typeof values.length !== 'number' || values.length < 3 || values.length % 3 !== 0) return null;
  if (normalValues) {
    if (normalValues.length !== values.length) return null;
    for (let index = 0; index < normalValues.length; index++) {
      if (!Number.isFinite(Number(normalValues[index]))) return null;
    }
  }
  const count = values.length / 3;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;
  for (let index = 0; index < count; index++) {
    const z = Number(values[index * 3 + 2]);
    if (!Number.isFinite(Number(values[index * 3])) || !Number.isFinite(Number(values[index * 3 + 1])) || !Number.isFinite(z)) return null;
    const x = Number(values[index * 3]), y = Number(values[index * 3 + 1]);
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);
  }
  const span = normalizeGroundSize(size);
  const heightRange = maxZ - minZ;
  const palette = GROUND_SURFACE_LAYER_TINTS[settings.profile];
  const colors = new Float32Array(values.length);
  for (let index = 0; index < count; index++) {
    const offset = index * 3;
    const x = Number(values[offset]), y = Number(values[offset + 1]), z = Number(values[offset + 2]);
    const height = heightRange > 0.08
      ? Math.max(0, Math.min(1, (z - minZ) / heightRange))
      : Math.max(0, Math.min(1, 0.36 + ((z - minZ) / Math.max(0.001, heightRange || 0.001)) * 0.20));
    let nx = 0, ny = 0, nz = 1;
    if (normalValues) {
      nx = Number(normalValues[offset]);
      ny = Number(normalValues[offset + 1]);
      nz = Number(normalValues[offset + 2]);
      const normalLength = Math.hypot(nx, ny, nz);
      if (!Number.isFinite(normalLength) || normalLength <= 1e-8) { nx = 0; ny = 0; nz = 1; }
      else { nx /= normalLength; ny /= normalLength; nz /= normalLength; }
    }
    const slope = Math.max(0, Math.min(1, Math.hypot(nx, ny)));
    const u = x / span + 0.5, v = y / span + 0.5;
    const coarseNoise = groundTileNoise(u, v, Math.max(1, Math.round(5 * controls.detailScale)), 223);
    const fineNoise = groundTileNoise(u, v, Math.max(1, Math.round(13 * controls.detailScale)), 227);
    const noise = coarseNoise * 0.72 + fineNoise * 0.28;
    const weights = groundSurfaceLayerWeights(settings.profile, height, slope, noise, controls);
    const keys = ['grass', 'soil', 'rock', 'snow', 'sand'];
    const tint = [1, 1, 1];
    for (const key of keys) {
      const weight = weights[key];
      const layerTint = palette[key];
      if (!(weight > 0) || !layerTint) continue;
      for (let channel = 0; channel < 3; channel++) tint[channel] += (layerTint[channel] - 1) * weight;
    }
    const grain = 0.97 + noise * 0.06;
    const paintCoverage = sampleGroundSurfacePaintMask(
      options.paintMask, (x - minX) / Math.max(1e-8, maxX - minX), (y - minY) / Math.max(1e-8, maxY - minY)
    );
    for (let channel = 0; channel < 3; channel++) {
      const intensified = 1 + (tint[channel] - 1) * settings.strength;
      const masked = 1 + (intensified * grain - 1) * paintCoverage;
      colors[offset + channel] = Math.max(0.35, Math.min(1.6, masked));
    }
  }
  return colors;
}

export function normalizeGroundSurfacePreset(value, fallback = 'neutral') {
  const key = String(value || '').trim().toLowerCase();
  if (key === 'custom') return 'custom';
  if (Object.prototype.hasOwnProperty.call(GROUND_SURFACE_PRESETS, key)) return key;
  return Object.prototype.hasOwnProperty.call(GROUND_SURFACE_PRESETS, fallback) ? fallback : 'neutral';
}

/** Older Ground snapshots have no preset ID; infer it without hiding custom edits. */

export function normalizeGroundTerrainShape(value, fallback = 'flat') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(GROUND_TERRAIN_SHAPES, key)) return key;
  return Object.prototype.hasOwnProperty.call(GROUND_TERRAIN_SHAPES, fallback) ? fallback : 'flat';
}

export function normalizeGroundTerrainHeight(value, fallback = 1.5) {
  const defaultValue = Number.isFinite(Number(fallback))
    ? Math.min(GROUND_TERRAIN_HEIGHT_MAX, Math.max(GROUND_TERRAIN_HEIGHT_MIN, Number(fallback)))
    : GROUND_TERRAIN_SHAPES.rolling.height;
  const candidate = Number(value);
  if (!Number.isFinite(candidate)) return defaultValue;
  return Math.round(Math.min(GROUND_TERRAIN_HEIGHT_MAX, Math.max(GROUND_TERRAIN_HEIGHT_MIN, candidate)) * 100) / 100;
}

export function getGroundTerrainDefaults(shape = 'flat') {
  const id = normalizeGroundTerrainShape(shape);
  return { shape: id, height: GROUND_TERRAIN_SHAPES[id].height, label: GROUND_TERRAIN_SHAPES[id].label };
}

export function normalizeGroundTerrainSettings(shape = 'flat', height) {
  const defaults = getGroundTerrainDefaults(shape);
  return { shape: defaults.shape, height: normalizeGroundTerrainHeight(height, defaults.height) };
}

export function inferGroundSurfacePreset(value, materialSettings = {}) {
  const key = String(value || '').trim().toLowerCase();
  if (key === 'custom' || Object.prototype.hasOwnProperty.call(GROUND_SURFACE_PRESETS, key)) return key;
  const color = Number(materialSettings?.color);
  const roughness = Number(materialSettings?.roughness);
  const metalness = Number(materialSettings?.metalness);
  const match = Object.entries(GROUND_SURFACE_PRESETS).find(([, preset]) =>
    color === preset.color && roughness === preset.roughness && metalness === preset.metalness
  );
  return match?.[0] || 'custom';
}

export function getGroundSurfacePreset(value) {
  const key = normalizeGroundSurfacePreset(value);
  const preset = GROUND_SURFACE_PRESETS[key];
  return preset ? { id: key, ...preset } : null;
}

export function normalizeGroundSize(value, fallback = GROUND_DEFAULT_SIZE) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(GROUND_MAX_SIZE, Math.max(GROUND_MIN_SIZE, fallbackNumber))
    : GROUND_DEFAULT_SIZE;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(GROUND_MAX_SIZE, Math.max(GROUND_MIN_SIZE, number));
}

/** Keep the mesh grid small enough for the mobile editable half-edge path. */
export function getGroundSurfaceSegments(value = GROUND_DEFAULT_SIZE) {
  return Math.max(24, Math.min(48, Math.round(normalizeGroundSize(value) * 0.8)));
}

function groundHash(x, y, salt = 0) {
  let value = (Math.imul((x | 0) ^ (salt * 374761393), 668265263)
    + Math.imul((y | 0) ^ (salt * 1274126177), 2246822519)) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function groundTileNoise(u, v, cells, salt) {
  const gx = u * cells, gy = v * cells;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const tx = gx - x0, ty = gy - y0;
  const smooth = value => value * value * (3 - 2 * value);
  const sx = smooth(tx), sy = smooth(ty);
  const wrap = value => ((value % cells) + cells) % cells;
  const a = groundHash(wrap(x0), wrap(y0), salt);
  const b = groundHash(wrap(x0 + 1), wrap(y0), salt);
  const c = groundHash(wrap(x0), wrap(y0 + 1), salt);
  const d = groundHash(wrap(x0 + 1), wrap(y0 + 1), salt);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

/** Deterministic, edge-feathered terrain profiles for editable Ground meshes. */
export function evaluateGroundTerrainRelief(x, y, size = GROUND_DEFAULT_SIZE, shape = 'flat', height) {
  const px = Number(x), py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return 0;
  const settings = normalizeGroundTerrainSettings(shape, height);
  if (settings.shape === 'flat') {
    const scale = settings.height / GROUND_TERRAIN_HEIGHT_LIMIT;
    return evaluateGroundTerrainHeight(px, py, size) * scale;
  }
  if (settings.height <= 0) return 0;
  const span = normalizeGroundSize(size);
  const u = px / span + 0.5, v = py / span + 0.5;
  const tau = Math.PI * 2;
  const broadWave = 0.5
    + 0.2 * Math.sin(tau * (u * 1.35 + v * 0.52))
    + 0.16 * Math.cos(tau * (v * 1.08 - u * 0.68));
  const coarse = groundTileNoise(u, v, 3, 109);
  const medium = groundTileNoise(u, v, 7, 127);
  const fine = groundTileNoise(u, v, 13, 149);
  let field;
  if (settings.shape === 'rolling') {
    field = 0.16 + broadWave * 0.62 + coarse * 0.16 + medium * 0.06;
  } else if (settings.shape === 'hills') {
    field = 0.08 + broadWave * 0.48 + coarse * 0.25 + medium * 0.14 + fine * 0.05;
  } else {
    const ridgeBase = Math.max(0, Math.min(1, 0.12 + broadWave * 0.43 + coarse * 0.31 + medium * 0.11 + fine * 0.05));
    field = Math.pow(Math.max(0, 1 - Math.abs(2 * ridgeBase - 1)), 0.82);
  }
  const normalized = Math.max(0, Math.min(1, (field - 0.12) / 0.82));
  const shaped = normalized * normalized * (3 - 2 * normalized);
  const edgeDistance = Math.max(0, Math.min(u, 1 - u, v, 1 - v));
  const edgeT = Math.max(0, Math.min(1, edgeDistance / 0.16));
  const edgeFade = edgeT * edgeT * (3 - 2 * edgeT);
  return shaped * edgeFade * settings.height;
}

/** Replace only local Z values; XY footprint, vertex IDs and face topology remain unchanged. */
export function applyGroundTerrainRelief(hem, size = GROUND_DEFAULT_SIZE, shape = 'flat', height) {
  const positions = hem?.positions;
  if (!Array.isArray(positions) || positions.length < 4) return false;
  if (positions.some(point => !Array.isArray(point) || point.length < 3 || !point.slice(0, 3).every(Number.isFinite))) return false;
  const settings = normalizeGroundTerrainSettings(shape, height);
  const nextHeights = positions.map(point => evaluateGroundTerrainRelief(point[0], point[1], size, settings.shape, settings.height));
  if (nextHeights.some(value => !Number.isFinite(value))) return false;
  let changed = false, minimum = Infinity, maximum = -Infinity;
  for (let index = 0; index < positions.length; index++) {
    const value = nextHeights[index];
    if (Math.abs(positions[index][2] - value) > 1e-7) changed = true;
    minimum = Math.min(minimum, value);
    maximum = Math.max(maximum, value);
  }
  if (!changed) return { ...settings, vertexCount: positions.length, minimumDisplacement: minimum, maximumDisplacement: maximum, changed: false };
  for (let index = 0; index < positions.length; index++) positions[index][2] = nextHeights[index];
  return { ...settings, vertexCount: positions.length, minimumDisplacement: minimum, maximumDisplacement: maximum, changed: true };
}

/** Deterministic, tiled broad-to-fine terrain variation for newly added Ground. */
export function evaluateGroundTerrainHeight(x, y, size = GROUND_DEFAULT_SIZE) {
  const px = Number(x), py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return 0;
  const span = normalizeGroundSize(size);
  const u = px / span + 0.5;
  const v = py / span + 0.5;
  const tau = Math.PI * 2;
  const broad = 0.5
    + 0.22 * Math.sin(tau * (u * 2 + v))
    + 0.18 * Math.cos(tau * (v - u));
  const coarse = groundTileNoise(u, v, 5, 23);
  const medium = groundTileNoise(u, v, 11, 47);
  const fine = groundTileNoise(u, v, 23, 79);
  const layered = broad * 0.38 + coarse * 0.34 + medium * 0.2 + fine * 0.08;
  const normalized = Math.max(0, Math.min(1, (layered - 0.19) / 0.66));
  const shaped = normalized * normalized * (3 - 2 * normalized);
  return shaped * GROUND_TERRAIN_HEIGHT_LIMIT;
}

/** Apply bounded upward-only relief; XY coordinates and original vertex order stay intact. */
export function applyGroundTerrainDisplacement(positionAttribute, size = GROUND_DEFAULT_SIZE) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  for (let index = 0; index < values.length; index++) {
    if (!Number.isFinite(Number(values[index]))) return false;
  }
  const span = normalizeGroundSize(size);
  let minimum = Infinity, maximum = -Infinity;
  for (let index = 0; index < values.length; index += 3) {
    const displacement = evaluateGroundTerrainHeight(values[index], values[index + 1], span);
    values[index + 2] += displacement;
    minimum = Math.min(minimum, displacement);
    maximum = Math.max(maximum, displacement);
  }
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3, minimumDisplacement: minimum, maximumDisplacement: maximum };
}

export function getGroundPlacement(cursor = [0, 0, 0]) {
  const point = Array.isArray(cursor) ? cursor : [cursor?.x, cursor?.y, cursor?.z];
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  // Terrain rises by at most the center offset, so its highest point remains
  // at the former flat-ground plane and stays below the Water clearance plane.
  return [finite(point[0]), finite(point[1]), finite(point[2]) - GROUND_CONTACT_OFFSET - GROUND_TERRAIN_CENTER_OFFSET];
}

export function isGroundObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'ground';
}

export const GROUND_REPOSITIONABLE_ENVIRONMENT_TYPES = Object.freeze(['tree', 'grass', 'flower', 'rock']);
export const GROUND_SLOPE_ALIGNABLE_ENVIRONMENT_TYPES = Object.freeze(['grass', 'flower', 'rock']);

export function isGroundRepositionableObject(object) {
  return GROUND_REPOSITIONABLE_ENVIRONMENT_TYPES.includes(object?.userData?.bl3ndEnvironmentType);
}

function alignLocalQuaternionToGroundNormal(THREE, object, normal) {
  if (!THREE?.Quaternion || !THREE?.Matrix4 || typeof object?.getWorldQuaternion !== 'function'
    || !object.quaternion || typeof object.quaternion.clone !== 'function' || !normal) return false;

  const worldQuaternion = object.getWorldQuaternion(new THREE.Quaternion());
  if (![worldQuaternion?.x, worldQuaternion?.y, worldQuaternion?.z, worldQuaternion?.w].every(Number.isFinite)) return false;
  const up = normal.clone();
  if (![up.x, up.y, up.z].every(Number.isFinite) || up.lengthSq() < 1e-10) return false;
  up.normalize();
  if (up.z < 0) up.negate();

  // Preserve the object's current heading after projecting it onto the new
  // tangent plane, rather than resetting its azimuth to a global axis.
  const heading = new THREE.Vector3(1, 0, 0).applyQuaternion(worldQuaternion);
  heading.addScaledVector(up, -heading.dot(up));
  if (heading.lengthSq() < 1e-8) {
    heading.set(0, 1, 0).applyQuaternion(worldQuaternion);
    heading.addScaledVector(up, -heading.dot(up));
  }
  if (heading.lengthSq() < 1e-8) {
    const fallback = Math.abs(up.x) < 0.8
      ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    heading.copy(fallback).addScaledVector(up, -fallback.dot(up));
  }
  if (heading.lengthSq() < 1e-8) return false;
  heading.normalize();
  const side = new THREE.Vector3().crossVectors(up, heading);
  if (side.lengthSq() < 1e-8) return false;
  side.normalize();

  const basis = new THREE.Matrix4().makeBasis(heading, side, up);
  const targetWorldQuaternion = new THREE.Quaternion().setFromRotationMatrix(basis).normalize();
  let targetLocalQuaternion = targetWorldQuaternion;
  if (object.parent) {
    if (typeof object.parent.getWorldQuaternion !== 'function') return false;
    const parentWorldQuaternion = object.parent.getWorldQuaternion(new THREE.Quaternion());
    if (![parentWorldQuaternion?.x, parentWorldQuaternion?.y, parentWorldQuaternion?.z, parentWorldQuaternion?.w].every(Number.isFinite)) return false;
    targetLocalQuaternion = parentWorldQuaternion.clone().invert().multiply(targetWorldQuaternion).normalize();
  }
  if (![targetLocalQuaternion?.x, targetLocalQuaternion?.y, targetLocalQuaternion?.z, targetLocalQuaternion?.w].every(Number.isFinite)) return false;
  return targetLocalQuaternion;
}

/**
 * Build a complete, non-mutating placement plan for existing vegetation and
 * rocks against one selected Ground. World-space XY anchors are retained and
 * only the world Z anchor changes. Optional slope alignment rotates Grass,
 * Flowers and Rocks to the sampled normal while retaining projected heading;
 * Trees deliberately remain upright. Structures, Water and imported meshes
 * are excluded because their origins do not represent ground roots.
 */
export function buildGroundRepositionPlan(THREE, ground, objects = [], { alignToSurface = false } = {}) {
  if (!THREE?.Vector3 || !isGroundObject(ground) || !isObjectHierarchyVisible(ground) || !ground.geometry || !Array.isArray(objects)) return false;
  ground.updateMatrixWorld?.(true);
  const candidates = objects.filter(isGroundRepositionableObject);
  const plans = [];
  let skippedOutsideGround = 0;
  let unchanged = 0;
  let aligned = 0;

  for (const object of candidates) {
    if (!object?.position || typeof object.getWorldPosition !== 'function') return false;
    object.updateWorldMatrix?.(true, false);
    const worldPosition = object.getWorldPosition(new THREE.Vector3());
    if (![worldPosition?.x, worldPosition?.y, worldPosition?.z].every(Number.isFinite)) return false;
    const sample = sampleGroundSurfaceAt(THREE, [ground], worldPosition.x, worldPosition.y, { fallbackZ: worldPosition.z });
    if (!sample?.foundGround || !sample.hit || !Number.isFinite(sample.height)) {
      skippedOutsideGround++;
      continue;
    }

    const delta = sample.height - worldPosition.z;
    const positionChanged = Math.abs(delta) > 1e-4;
    let nextLocalQuaternion = null;
    if (alignToSurface && GROUND_SLOPE_ALIGNABLE_ENVIRONMENT_TYPES.includes(object.userData?.bl3ndEnvironmentType)) {
      const targetQuaternion = alignLocalQuaternionToGroundNormal(THREE, object, sample.normal);
      if (!targetQuaternion) return false;
      const currentQuaternion = object.quaternion;
      const dot = Math.min(1, Math.abs(currentQuaternion.dot(targetQuaternion)));
      if (1 - dot > 1e-8) {
        nextLocalQuaternion = targetQuaternion;
        aligned++;
      }
    }
    if (!positionChanged && !nextLocalQuaternion) {
      unchanged++;
      continue;
    }

    let targetLocal = null;
    if (positionChanged) {
      const targetWorld = worldPosition.clone();
      targetWorld.z = sample.height;
      targetLocal = targetWorld.clone();
      if (object.parent) {
        if (typeof object.parent.worldToLocal !== 'function') return false;
        object.parent.updateWorldMatrix?.(true, false);
        targetLocal = object.parent.worldToLocal(targetLocal);
      }
      if (![targetLocal?.x, targetLocal?.y, targetLocal?.z].every(Number.isFinite)) return false;
    }
    plans.push({ object, nextLocalPosition: targetLocal, nextLocalQuaternion, deltaWorldZ: delta });
  }

  return { plans, eligible: candidates.length, moved: plans.length, aligned, alignToSurface: Boolean(alignToSurface), skippedOutsideGround, unchanged };
}

/**
 * Sample the visible Ground meshes at a world-space XY point. The actual
 * transformed render mesh is raycast so resized, rotated, edited and restored
 * Ground objects all remain authoritative. When no Ground exists, retain the
 * legacy cursor-plane fallback; when Ground exists but misses, callers can
 * skip that scatter point rather than leave vegetation floating.
 */
export function sampleGroundSurfaceAt(THREE, objects = [], x, y, { fallbackZ = 0 } = {}) {
  const px = Number(x), py = Number(y);
  const fallback = Number.isFinite(Number(fallbackZ)) ? Number(fallbackZ) : -GROUND_CONTACT_OFFSET;
  const up = new THREE.Vector3(0, 0, 1);
  if (!Number.isFinite(px) || !Number.isFinite(py)) {
    return { foundGround: false, hit: false, height: fallback, normal: up, ground: null };
  }

  const grounds = (Array.isArray(objects) ? objects : [])
    .filter(object => isGroundObject(object) && isObjectHierarchyVisible(object) && object.geometry);
  if (!grounds.length) {
    return { foundGround: false, hit: false, height: fallback, normal: up, ground: null };
  }

  let highest = -Infinity;
  let lowest = Infinity;
  const bounds = new THREE.Box3();
  for (const ground of grounds) {
    ground.updateMatrixWorld?.(true);
    bounds.setFromObject(ground);
    if (Number.isFinite(bounds.max?.z)) highest = Math.max(highest, bounds.max.z);
    if (Number.isFinite(bounds.min?.z)) lowest = Math.min(lowest, bounds.min.z);
  }
  if (!Number.isFinite(highest) || !Number.isFinite(lowest)) {
    return { foundGround: true, hit: false, height: null, normal: up, ground: null };
  }

  const raycaster = new THREE.Raycaster();
  raycaster.set(new THREE.Vector3(px, py, highest + 1), new THREE.Vector3(0, 0, -1));
  raycaster.far = Math.max(2, highest - lowest + 2);
  const hit = raycaster.intersectObjects(grounds, false)
    .find(intersection => grounds.includes(intersection?.object) && Number.isFinite(intersection?.point?.z));
  if (!hit) return { foundGround: true, hit: false, height: null, normal: up, ground: null };

  let normal = up.clone();
  if (hit.face?.normal && hit.object?.matrixWorld && THREE.Matrix3) {
    normal = hit.face.normal.clone()
      .applyNormalMatrix(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
      .normalize();
    if (normal.z < 0) normal.negate();
  }
  return { foundGround: true, hit: true, height: hit.point.z, normal, ground: hit.object };
}

function measureGroundSize(object) {
  if (!isGroundObject(object)) return 0;
  const base = Number(object.userData?.bl3ndGroundBaseSize);
  const baseSize = Number.isFinite(base) && base > 0 ? base : GROUND_DEFAULT_SIZE;
  const scaleX = Math.abs(Number(object.scale?.x));
  const scaleY = Math.abs(Number(object.scale?.y));
  const meanScale = (Number.isFinite(scaleX) ? scaleX : 1) + (Number.isFinite(scaleY) ? scaleY : 1);
  return baseSize * meanScale / 2;
}

export function readGroundSize(object) {
  const measured = measureGroundSize(object);
  return measured > 0 ? normalizeGroundSize(measured) : GROUND_DEFAULT_SIZE;
}

/** Resize only the local XY footprint; preserve signs, Z scale and existing XY aspect ratio. */
export function resizeGroundObject(object, requestedSize) {
  if (!isGroundObject(object)) return false;
  const target = normalizeGroundSize(requestedSize);
  const current = measureGroundSize(object);
  if (!Number.isFinite(current) || current <= 1e-6) {
    const base = Number(object.userData?.bl3ndGroundBaseSize) || GROUND_DEFAULT_SIZE;
    const ratio = target / base;
    object.scale.x = (Number(object.scale?.x) < 0 ? -1 : 1) * ratio;
    object.scale.y = (Number(object.scale?.y) < 0 ? -1 : 1) * ratio;
  } else {
    const ratio = target / current;
    object.scale.x *= ratio;
    object.scale.y *= ratio;
  }
  object.updateMatrixWorld?.(true);
  return { size: target };
}
