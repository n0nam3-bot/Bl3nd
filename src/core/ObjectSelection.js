import { isObjectHierarchyVisible } from './ObjectParenting.js';
/**
 * Resolve Object Mode selection without mutating the scene document.
 * The active object is always part of a non-empty selection. Additive toggles
 * preserve selection order and fall back to the most recently retained object
 * when the active object is removed.
 */
export function resolveObjectSelection({
  objects = [],
  selectedObjects = [],
  activeObject = null,
  mesh = null,
  additive = false,
  toggle = false
} = {}) {
  const validObjects = new Set(objects);
  const canSelect = object => validObjects.has(object) && isObjectHierarchyVisible(object) && object?.userData?.selectionLocked !== true;
  const current = [...new Set(selectedObjects)].filter(canSelect);
  const activeIsValid = validObjects.has(activeObject) && current.includes(activeObject);
  const currentActive = activeIsValid ? activeObject : current.at(-1) || null;

  if (!mesh) {
    return { selectedObjects: additive ? current : [], activeObject: additive ? currentActive : null };
  }
  if (!canSelect(mesh)) return { selectedObjects: current, activeObject: currentActive };

  if (!additive) {
    return { selectedObjects: [mesh], activeObject: mesh };
  }

  if (!mesh || !validObjects.has(mesh)) {
    return { selectedObjects: current, activeObject: currentActive };
  }

  const selected = [...current];
  const index = selected.indexOf(mesh);
  if (toggle && index >= 0) selected.splice(index, 1);
  else if (index < 0) selected.push(mesh);

  const isStillSelected = selected.includes(mesh);
  const nextActive = isStillSelected ? mesh :
    (selected.includes(currentActive) ? currentActive : selected.at(-1) || null);
  return { selectedObjects: selected, activeObject: nextActive };
}


/**
 * Restore the active and selected objects from a scene snapshot. Snapshots
 * written before selectedIndices existed retain the historical active/last
 * object fallback; a present but empty selectedIndices array is authoritative
 * and must preserve an intentionally empty Object Mode selection.
 */
export function resolveRestoredObjectSelection({
  objects = [],
  selectedIndices,
  activeIndex = -1
} = {}) {
  const hasStoredSelection = Array.isArray(selectedIndices);
  const selected = hasStoredSelection
    ? [...new Set(selectedIndices.filter(index => Number.isInteger(index) && index >= 0 && index < objects.length))]
        .map(index => objects[index])
        .filter(object => object && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true)
    : [];
  const candidateActive = Number.isInteger(activeIndex) && activeIndex >= 0 && activeIndex < objects.length
    ? objects[activeIndex]
    : null;
  const storedActive = candidateActive && isObjectHierarchyVisible(candidateActive) && candidateActive.userData?.selectionLocked !== true
    ? candidateActive
    : null;
  const legacyActive = !hasStoredSelection
    ? objects.slice().reverse().find(object => object && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true) || null
    : null;
  const activeObject = storedActive || selected.at(-1) || legacyActive;
  if (activeObject && !selected.includes(activeObject)) selected.push(activeObject);
  return { selectedObjects: selected, activeObject };
}


/** Resolve bulk Object Mode selection actions without mutating scene state. */
export function resolveObjectSelectionAction({
  objects = [],
  selectedObjects = [],
  activeObject = null,
  action = ''
} = {}) {
  const visible = objects.filter(object => object && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true);
  const current = new Set(selectedObjects instanceof Set ? selectedObjects : (selectedObjects || []));
  let next;

  if (action === 'select_all') next = visible;
  else if (action === 'invert_selection') next = visible.filter(object => !current.has(object));
  else if (action === 'deselect_all') next = [];
  else return null;

  return {
    selectedObjects: next,
    activeObject: next.includes(activeObject) ? activeObject : next.at(-1) || null
  };
}
