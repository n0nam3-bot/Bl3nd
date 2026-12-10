import { isObjectHierarchyVisible } from './ObjectParenting.js';
/** Resolve selected, visible, editable objects in stable scene order. */
export function getDuplicableObjects(input = {}) {
  const { objects = [], selectedObjects = [] } = input && typeof input === 'object' ? input : {};
  const selected = selectedObjects instanceof Set
    ? selectedObjects
    : new Set(Array.isArray(selectedObjects) ? selectedObjects : []);
  return objects.filter(object => selected.has(object) && isObjectHierarchyVisible(object) && object?.userData?.hem);
}

/** Create a deterministic, non-colliding display name for a duplicate. */
export function makeDuplicateObjectName(sourceName, existingNames = []) {
  const base = `${String(sourceName || 'Object').trim() || 'Object'} Copy`;
  const names = existingNames instanceof Set ? existingNames : new Set(existingNames || []);
  if (!names.has(base)) return base;
  let suffix = 2;
  while (names.has(`${base} ${suffix}`)) suffix++;
  return `${base} ${suffix}`;
}
