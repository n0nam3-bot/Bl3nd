/** Declarative, bounded property drivers. No user-authored code or dynamic evaluation. */
export const PROPERTY_DRIVER_LIMITS = Object.freeze({
  perObject: 8,
  idLength: 48,
  nameLength: 64,
  maxSlotIndex: 127,
  multiplier: 1e4,
  offset: 1e7,
  value: 1e7,
  sceneTotal: 256
});

const AXES = Object.freeze(['x', 'y', 'z']);
const TRANSFORM_PROPERTIES = Object.freeze([
  'location_x', 'location_y', 'location_z',
  'rotation_x', 'rotation_y', 'rotation_z',
  'scale_x', 'scale_y', 'scale_z'
]);
const MATERIAL_PROPERTIES = Object.freeze(['roughness', 'metalness', 'detail_strength']);
const PROPERTY_SET = new Set([...TRANSFORM_PROPERTIES, ...MATERIAL_PROPERTIES]);
const SOURCE_OBJECT_ID = /^(?:object|camera|light)-[a-zA-Z0-9_-]{1,48}$/;

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max, fallback) {
  return Math.max(min, Math.min(max, finite(value, fallback)));
}

function cleanText(value, fallback, maxLength) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
  return text || fallback;
}

export function getPropertyDriverPropertyInfo(property) {
  const key = String(property ?? '').trim().toLowerCase();
  if (!PROPERTY_SET.has(key)) return null;
  if (TRANSFORM_PROPERTIES.includes(key)) {
    const [family, axis] = key.split('_');
    return { key, kind: 'transform', family, axis, label: `${family === 'location' ? 'Location' : family === 'rotation' ? 'Rotation' : 'Scale'} ${axis.toUpperCase()}` };
  }
  return { key, kind: 'material', family: 'material', channel: key, label: key === 'detail_strength' ? 'Normal Detail Strength' : key[0].toUpperCase() + key.slice(1) };
}

function normalizeSlotIndex(value, property) {
  const info = getPropertyDriverPropertyInfo(property);
  if (info?.kind !== 'material') return 0;
  const number = Number(value);
  return Number.isInteger(number) ? Math.max(0, Math.min(PROPERTY_DRIVER_LIMITS.maxSlotIndex, number)) : 0;
}

function targetKey(record) {
  return `${record.targetProperty}:${record.targetSlotIndex}`;
}

export function normalizePropertyDriver(input, fallbackId = 'driver-1', ownerObjectId = null) {
  if (!input || typeof input !== 'object') return null;
  const sourceObjectId = String(input.sourceObjectId ?? '').trim();
  if (!SOURCE_OBJECT_ID.test(sourceObjectId)) return null;
  if (ownerObjectId && sourceObjectId === String(ownerObjectId)) return null;
  const sourceProperty = String(input.sourceProperty ?? '').trim().toLowerCase();
  const targetProperty = String(input.targetProperty ?? '').trim().toLowerCase();
  if (!PROPERTY_SET.has(sourceProperty) || !PROPERTY_SET.has(targetProperty)) return null;
  const id = cleanText(input.id, fallbackId, PROPERTY_DRIVER_LIMITS.idLength);
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id)) return null;
  const multiplier = clamp(input.multiplier, -PROPERTY_DRIVER_LIMITS.multiplier, PROPERTY_DRIVER_LIMITS.multiplier, 1);
  const offset = clamp(input.offset, -PROPERTY_DRIVER_LIMITS.offset, PROPERTY_DRIVER_LIMITS.offset, 0);
  let min = clamp(input.min, -PROPERTY_DRIVER_LIMITS.value, PROPERTY_DRIVER_LIMITS.value, -PROPERTY_DRIVER_LIMITS.value);
  let max = clamp(input.max, -PROPERTY_DRIVER_LIMITS.value, PROPERTY_DRIVER_LIMITS.value, PROPERTY_DRIVER_LIMITS.value);
  if (min > max) [min, max] = [max, min];
  return {
    id,
    name: cleanText(input.name, `${getPropertyDriverPropertyInfo(sourceProperty).label} → ${getPropertyDriverPropertyInfo(targetProperty).label}`, PROPERTY_DRIVER_LIMITS.nameLength),
    sourceObjectId,
    sourceProperty,
    sourceSlotIndex: normalizeSlotIndex(input.sourceSlotIndex, sourceProperty),
    targetProperty,
    targetSlotIndex: normalizeSlotIndex(input.targetSlotIndex, targetProperty),
    enabled: input.enabled !== false,
    influence: Math.round(clamp(input.influence, 0, 1, 1) * 1e6) / 1e6,
    multiplier: Math.round(multiplier * 1e6) / 1e6,
    offset: Math.round(offset * 1e6) / 1e6,
    clampEnabled: input.clampEnabled === true,
    min: Math.round(min * 1e6) / 1e6,
    max: Math.round(max * 1e6) / 1e6
  };
}

export function normalizePropertyDrivers(input, ownerObjectId = null) {
  if (!Array.isArray(input)) return [];
  const output = [];
  const ids = new Set();
  const destinations = new Set();
  for (const source of input) {
    if (output.length >= PROPERTY_DRIVER_LIMITS.perObject) break;
    const record = normalizePropertyDriver(source, `driver-${output.length + 1}`, ownerObjectId);
    if (!record || ids.has(record.id) || destinations.has(targetKey(record))) continue;
    ids.add(record.id);
    destinations.add(targetKey(record));
    output.push(record);
  }
  return output;
}

export function createPropertyDriverRecord(input = {}, existingInput = [], ownerObjectId = null) {
  const existing = normalizePropertyDrivers(existingInput, ownerObjectId);
  if (existing.length >= PROPERTY_DRIVER_LIMITS.perObject) {
    return { ok: false, reason: `An object can have at most ${PROPERTY_DRIVER_LIMITS.perObject} property drivers.` };
  }
  const sourceObjectId = String(input.sourceObjectId ?? '').trim();
  if (!SOURCE_OBJECT_ID.test(sourceObjectId) || (ownerObjectId && sourceObjectId === ownerObjectId)) {
    return { ok: false, reason: 'Choose another scene object as the driver source.' };
  }
  if (!getPropertyDriverPropertyInfo(input.sourceProperty) || !getPropertyDriverPropertyInfo(input.targetProperty)) {
    return { ok: false, reason: 'Choose supported source and driven properties.' };
  }
  const sourceSlotIndex = normalizeSlotIndex(input.sourceSlotIndex, input.sourceProperty);
  const targetSlotIndex = normalizeSlotIndex(input.targetSlotIndex, input.targetProperty);
  if (existing.some(item => item.targetProperty === String(input.targetProperty).toLowerCase() && item.targetSlotIndex === targetSlotIndex)) {
    return { ok: false, reason: 'That destination property already has a driver on this mesh.' };
  }
  const names = new Set(existing.map(item => item.name.toLowerCase()));
  const baseName = cleanText(input.name, `${getPropertyDriverPropertyInfo(input.sourceProperty).label} → ${getPropertyDriverPropertyInfo(input.targetProperty).label}`, PROPERTY_DRIVER_LIMITS.nameLength);
  let name = baseName;
  for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) name = `${baseName.slice(0, 54)} ${suffix}`;
  const usedIds = new Set(existing.map(item => item.id));
  let id = String(input.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id) || usedIds.has(id)) {
    let suffix = existing.length + 1;
    do { id = `driver-${suffix++}`; } while (usedIds.has(id) && suffix < 1000);
  }
  const record = normalizePropertyDriver({ ...input, id, name, sourceObjectId, sourceSlotIndex, targetSlotIndex }, id, ownerObjectId);
  if (!record) return { ok: false, reason: 'The property driver settings are invalid.' };
  return { ok: true, driver: record, drivers: [...existing, record] };
}

export function updatePropertyDriverRecord(inputDrivers, driverId, settings = {}, ownerObjectId = null) {
  const drivers = normalizePropertyDrivers(inputDrivers, ownerObjectId);
  const index = drivers.findIndex(item => item.id === String(driverId));
  if (index < 0) return { changed: false, reason: 'Select an existing property driver before updating it.' };
  const next = normalizePropertyDriver({ ...drivers[index], ...settings, id: drivers[index].id }, drivers[index].id, ownerObjectId);
  if (!next) return { changed: false, reason: 'The property driver settings are invalid.' };
  if (drivers.some((item, i) => i !== index && item.targetProperty === next.targetProperty && item.targetSlotIndex === next.targetSlotIndex)) {
    return { changed: false, reason: 'That destination property already has another driver on this mesh.' };
  }
  if (JSON.stringify(next) === JSON.stringify(drivers[index])) return { changed: false, reason: 'The property driver already has those settings.' };
  drivers[index] = next;
  return { changed: true, drivers, driver: next };
}

export function removePropertyDriverRecord(inputDrivers, driverId, ownerObjectId = null) {
  const drivers = normalizePropertyDrivers(inputDrivers, ownerObjectId);
  const next = drivers.filter(item => item.id !== String(driverId));
  if (next.length === drivers.length) return { changed: false, reason: 'Select an existing property driver to remove.' };
  return { changed: true, drivers: next };
}

export function movePropertyDriverRecord(inputDrivers, driverId, direction, ownerObjectId = null) {
  const drivers = normalizePropertyDrivers(inputDrivers, ownerObjectId);
  const index = drivers.findIndex(item => item.id === String(driverId));
  const delta = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
  const destination = index + delta;
  if (index < 0 || !delta) return { changed: false, reason: 'Select an existing property driver and choose Up or Down.' };
  if (destination < 0 || destination >= drivers.length) return { changed: false, reason: `The driver is already at the ${delta < 0 ? 'top' : 'bottom'} of its stack.` };
  const [driver] = drivers.splice(index, 1);
  drivers.splice(destination, 0, driver);
  return { changed: true, drivers, driver, fromIndex: index, toIndex: destination };
}

export function evaluatePropertyDriver(sourceValue, baseValue, driverInput) {
  const driver = normalizePropertyDriver(driverInput);
  const source = Number(sourceValue), base = Number(baseValue);
  if (!driver || !driver.enabled || driver.influence <= 0 || !Number.isFinite(source) || !Number.isFinite(base)) return Number.isFinite(base) ? base : null;
  let driven = source * driver.multiplier + driver.offset;
  if (!Number.isFinite(driven)) return null;
  if (driver.clampEnabled) driven = Math.max(driver.min, Math.min(driver.max, driven));
  const result = base + (driven - base) * driver.influence;
  return Number.isFinite(result) ? result : null;
}
