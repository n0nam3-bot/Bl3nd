import { isObjectHierarchyVisible } from './ObjectParenting.js';
const SELECTION_MODES = Object.freeze(['vertex', 'edge', 'face']);

export function resolveEditModeMeshes({ objects = [], selectedObjects = [], activeObject = null } = {}) {
  const orderedObjects = Array.isArray(objects) ? objects : [];
  const selected = selectedObjects instanceof Set ? selectedObjects : new Set(selectedObjects || []);
  const targets = orderedObjects.filter(object =>
    selected.has(object) && isObjectHierarchyVisible(object) && object?.userData?.hem
  );
  if (targets.length) return targets;
  return activeObject && orderedObjects.includes(activeObject) && isObjectHierarchyVisible(activeObject) && activeObject.userData?.hem
    ? [activeObject]
    : [];
}

export function resolveEditModeSelectionSet(hem, mode = hem?.selectionMode) {
  if (!hem) return null;
  if (mode === 'vertex') return hem.vertexSelection;
  if (mode === 'edge') return hem.edgeSelection;
  if (mode === 'face') return hem.faceSelection;
  return null;
}

export function initializeEditModeSelections(meshes = [], mode = 'face') {
  if (!SELECTION_MODES.includes(mode)) return 0;
  let initialized = 0;
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    if (!hem) continue;
    hem.setSelectionMode(mode);
    if (hem.vertexSelection.size || hem.edgeSelection.size || hem.faceSelection.size) continue;
    const selection = resolveEditModeSelectionSet(hem, mode);
    const count = mode === 'vertex' ? hem.vertices.length : mode === 'edge' ? hem.edges.length : hem.faces.length;
    for (let id = 0; id < count; id++) selection.add(id);
    initialized++;
  }
  return initialized;
}

export function setEditModeSelectionMode(meshes = [], mode = 'face') {
  if (!SELECTION_MODES.includes(mode)) return 0;
  let changed = 0;
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    if (!hem) continue;
    hem.setSelectionMode(mode);
    changed++;
  }
  return changed;
}

export function clearEditModeSelections(meshes = []) {
  let cleared = 0;
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    if (!hem) continue;
    hem.clearSelection();
    cleared++;
  }
  return cleared;
}

export function selectAllEditModeElements(meshes = [], mode = 'face') {
  let selected = 0;
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    const target = resolveEditModeSelectionSet(hem, mode);
    if (!target) continue;
    hem.clearSelection();
    const count = mode === 'vertex' ? hem.vertices.length : mode === 'edge' ? hem.edges.length : hem.faces.length;
    for (let id = 0; id < count; id++) target.add(id);
    selected += count;
  }
  return selected;
}

export function invertEditModeSelections(meshes = [], mode = 'face') {
  let selected = 0;
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    const target = resolveEditModeSelectionSet(hem, mode);
    if (!target) continue;
    const count = mode === 'vertex' ? hem.vertices.length : mode === 'edge' ? hem.edges.length : hem.faces.length;
    const inverted = new Set();
    for (let id = 0; id < count; id++) if (!target.has(id)) inverted.add(id);
    hem.clearSelection();
    if (mode === 'vertex') hem.vertexSelection = inverted;
    else if (mode === 'edge') hem.edgeSelection = inverted;
    else hem.faceSelection = inverted;
    selected += inverted.size;
  }
  return selected;
}

export function isEditModeMeshTarget(meshes = [], mesh = null) {
  return Boolean(mesh && Array.isArray(meshes) && meshes.includes(mesh));
}
