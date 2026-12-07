export const GROUND_DEFAULT_SIZE = 20;
export const GROUND_MIN_SIZE = 4;
export const GROUND_MAX_SIZE = 200;
export const GROUND_CONTACT_OFFSET = 1.02;
export const GROUND_TERRAIN_HEIGHT_LIMIT = 0.02;
export const GROUND_TERRAIN_CENTER_OFFSET = GROUND_TERRAIN_HEIGHT_LIMIT;
export const GROUND_TERRAIN_PROFILE = 'microtopography-v1';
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

export function normalizeGroundSurfacePreset(value, fallback = 'neutral') {
  const key = String(value || '').trim().toLowerCase();
  if (key === 'custom') return 'custom';
  if (Object.prototype.hasOwnProperty.call(GROUND_SURFACE_PRESETS, key)) return key;
  return Object.prototype.hasOwnProperty.call(GROUND_SURFACE_PRESETS, fallback) ? fallback : 'neutral';
}

/** Older Ground snapshots have no preset ID; infer it without hiding custom edits. */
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
