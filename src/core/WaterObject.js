export const WATER_DEFAULT_SIZE = 20;
export const WATER_MIN_SIZE = 4;
export const WATER_MAX_SIZE = 200;
export const WATER_CONTACT_OFFSET = 1.01;
export const WATER_MATERIAL_COLOR = 0x247f8a;
export const WATER_WAVE_HEIGHT_LIMIT = 0.04;
export const WATER_WAVE_CENTER_OFFSET = 0.04;

/** Keep the generated wave mesh modest for the mobile half-edge/edit pipeline. */
export function getWaterSurfaceSegments(value = WATER_DEFAULT_SIZE) {
  return Math.max(24, Math.min(48, Math.round(normalizeWaterSize(value) * 0.8)));
}

/** Deterministic, layered low-amplitude wave relief in the plane's local XY space. */
export function evaluateWaterWaveHeight(x, y, size = WATER_DEFAULT_SIZE) {
  const px = Number(x), py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return 0;
  const span = normalizeWaterSize(size);
  const u = px / span + 0.5;
  const v = py / span + 0.5;
  const tau = Math.PI * 2;
  const swell = Math.sin(tau * (u * 2.35 + v * 0.92)) * 0.074;
  const crossWave = Math.cos(tau * (v * 4.55 - u * 1.62) + 0.42) * 0.033;
  const fineRipple = Math.sin(tau * (u * 7.15 + v * 5.25) + Math.cos(v * tau * 1.15) * 0.16) * 0.012;
  const layered = swell + crossWave + fineRipple;
  // Center troughs and crests around the object origin. getWaterPlacement()
  // lifts that origin by the same bounded amplitude, keeping the full mesh
  // above the separate Ground receiver without flattening negative troughs.
  return Math.max(-WATER_WAVE_HEIGHT_LIMIT, Math.min(WATER_WAVE_HEIGHT_LIMIT, layered / 0.119 * WATER_WAVE_HEIGHT_LIMIT));
}

/** Apply wave relief to a new PlaneGeometry position attribute without changing XY. */
export function applyWaterWaveDisplacement(positionAttribute, size = WATER_DEFAULT_SIZE) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  for (let index = 0; index < values.length; index++) {
    if (!Number.isFinite(Number(values[index]))) return false;
  }
  const span = normalizeWaterSize(size);
  let minimum = Infinity, maximum = -Infinity;
  for (let index = 0; index < values.length; index += 3) {
    const displacement = evaluateWaterWaveHeight(values[index], values[index + 1], span);
    values[index + 2] += displacement;
    minimum = Math.min(minimum, displacement);
    maximum = Math.max(maximum, displacement);
  }
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3, minimumDisplacement: minimum, maximumDisplacement: maximum };
}

export function normalizeWaterSize(value, fallback = WATER_DEFAULT_SIZE) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_MAX_SIZE, Math.max(WATER_MIN_SIZE, fallbackNumber))
    : WATER_DEFAULT_SIZE;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_MAX_SIZE, Math.max(WATER_MIN_SIZE, number));
}

export function getWaterPlacement(cursor = [0, 0, 0]) {
  const point = Array.isArray(cursor) ? cursor : [cursor?.x, cursor?.y, cursor?.z];
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  return [finite(point[0]), finite(point[1]), finite(point[2]) - WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET];
}

export function isWaterObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'water';
}

function measureWaterSize(object) {
  if (!isWaterObject(object)) return 0;
  const base = Number(object.userData?.bl3ndWaterBaseSize);
  const baseSize = Number.isFinite(base) && base > 0 ? base : WATER_DEFAULT_SIZE;
  const scaleX = Math.abs(Number(object.scale?.x));
  const scaleY = Math.abs(Number(object.scale?.y));
  const meanScale = (Number.isFinite(scaleX) ? scaleX : 1) + (Number.isFinite(scaleY) ? scaleY : 1);
  return baseSize * meanScale / 2;
}

export function readWaterSize(object) {
  const measured = measureWaterSize(object);
  return measured > 0 ? normalizeWaterSize(measured) : WATER_DEFAULT_SIZE;
}

/** Resize only the local XY footprint; preserve signs, Z scale and existing XY aspect ratio. */
export function resizeWaterObject(object, requestedSize) {
  if (!isWaterObject(object)) return false;
  const target = normalizeWaterSize(requestedSize);
  const current = measureWaterSize(object);
  if (!Number.isFinite(current) || current <= 1e-6) {
    const base = Number(object.userData?.bl3ndWaterBaseSize) || WATER_DEFAULT_SIZE;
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
