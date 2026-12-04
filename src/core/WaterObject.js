export const WATER_DEFAULT_SIZE = 20;
export const WATER_MIN_SIZE = 4;
export const WATER_MAX_SIZE = 200;
export const WATER_CONTACT_OFFSET = 1.01;
export const WATER_MATERIAL_COLOR = 0x247f8a;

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
  return [finite(point[0]), finite(point[1]), finite(point[2]) - WATER_CONTACT_OFFSET];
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
