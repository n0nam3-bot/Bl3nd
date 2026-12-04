export const GROUND_DEFAULT_SIZE = 20;
export const GROUND_MIN_SIZE = 4;
export const GROUND_MAX_SIZE = 200;
export const GROUND_CONTACT_OFFSET = 1.02;
export const GROUND_MATERIAL_COLOR = 0x777f89;

export function normalizeGroundSize(value, fallback = GROUND_DEFAULT_SIZE) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(GROUND_MAX_SIZE, Math.max(GROUND_MIN_SIZE, fallbackNumber))
    : GROUND_DEFAULT_SIZE;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(GROUND_MAX_SIZE, Math.max(GROUND_MIN_SIZE, number));
}

export function getGroundPlacement(cursor = [0, 0, 0]) {
  const point = Array.isArray(cursor) ? cursor : [cursor?.x, cursor?.y, cursor?.z];
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  return [finite(point[0]), finite(point[1]), finite(point[2]) - GROUND_CONTACT_OFFSET];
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
