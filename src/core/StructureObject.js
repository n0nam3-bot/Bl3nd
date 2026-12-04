export const STRUCTURE_MIN_DIMENSION = 0.25;
export const STRUCTURE_MAX_DIMENSION = 50;

export const STRUCTURE_DEFAULTS = Object.freeze({
  wall: Object.freeze({ label: 'Wall', width: 8, depth: 0.4, height: 3 }),
  platform: Object.freeze({ label: 'Platform', width: 6, depth: 6, height: 0.5 }),
  pillar: Object.freeze({ label: 'Pillar', width: 1.1, depth: 1.1, height: 4 })
});

const AXIS_BY_DIMENSION = Object.freeze({ width: 'x', depth: 'y', height: 'z' });

export function normalizeStructureKind(value, fallback = 'wall') {
  const key = String(value || '').trim().toLowerCase();
  return Object.prototype.hasOwnProperty.call(STRUCTURE_DEFAULTS, key) ? key : fallback;
}

export function normalizeStructureDimension(value, fallback = 1) {
  const number = Number(value);
  const safeFallback = Number.isFinite(Number(fallback))
    ? Math.min(STRUCTURE_MAX_DIMENSION, Math.max(STRUCTURE_MIN_DIMENSION, Number(fallback)))
    : 1;
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(STRUCTURE_MAX_DIMENSION, Math.max(STRUCTURE_MIN_DIMENSION, number));
}

export function normalizeStructureDimensions(kind, values = {}) {
  const defaults = STRUCTURE_DEFAULTS[normalizeStructureKind(kind)];
  return {
    width: normalizeStructureDimension(values.width, defaults.width),
    depth: normalizeStructureDimension(values.depth, defaults.depth),
    height: normalizeStructureDimension(values.height, defaults.height)
  };
}

export function isStructureObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'structure'
    && Object.prototype.hasOwnProperty.call(STRUCTURE_DEFAULTS, object?.userData?.bl3ndStructureKind);
}

export function readStructureDimensions(object) {
  if (!isStructureObject(object)) return null;
  const base = object.userData?.bl3ndStructureBaseDimensions || STRUCTURE_DEFAULTS[object.userData.bl3ndStructureKind];
  const result = {};
  for (const [dimension, axis] of Object.entries(AXIS_BY_DIMENSION)) {
    const baseValue = normalizeStructureDimension(base?.[dimension], STRUCTURE_DEFAULTS[object.userData.bl3ndStructureKind][dimension]);
    const scale = Math.abs(Number(object.scale?.[axis]));
    result[dimension] = normalizeStructureDimension(baseValue * (Number.isFinite(scale) ? scale : 1), baseValue);
  }
  return result;
}

/** Set one or more local dimensions while preserving transform signs and rotation. */
export function resizeStructureObject(object, dimensions = {}) {
  if (!isStructureObject(object)) return false;
  const current = readStructureDimensions(object);
  const base = object.userData?.bl3ndStructureBaseDimensions || STRUCTURE_DEFAULTS[object.userData.bl3ndStructureKind];
  for (const [dimension, axis] of Object.entries(AXIS_BY_DIMENSION)) {
    if (!Object.prototype.hasOwnProperty.call(dimensions, dimension)) continue;
    const target = normalizeStructureDimension(dimensions[dimension], current[dimension]);
    const baseValue = normalizeStructureDimension(base?.[dimension], STRUCTURE_DEFAULTS[object.userData.bl3ndStructureKind][dimension]);
    const sign = Number(object.scale?.[axis]) < 0 ? -1 : 1;
    object.scale[axis] = sign * target / baseValue;
  }
  object.updateMatrixWorld?.(true);
  return readStructureDimensions(object);
}
