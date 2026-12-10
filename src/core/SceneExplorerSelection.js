import { isObjectHierarchyVisible } from './ObjectParenting.js';
const ELEMENT_SELECTORS = Object.freeze({
  vertex: { collection: 'vertices', select: 'selectVertex' },
  edge: { collection: 'edges', select: 'selectEdge' },
  face: { collection: 'faces', select: 'selectFace' }
});

/** Apply one Scene Explorer row selection through the existing edit-selection API. */
export function selectSceneExplorerElement(scene, { object, elementMode, elementId, additive = false } = {}) {
  const selector = ELEMENT_SELECTORS[elementMode];
  const hem = object?.userData?.hem;
  const collection = hem?.[selector?.collection];
  if (!selector || !scene?.objects?.includes(object) || !isObjectHierarchyVisible(object) || object?.userData?.selectionLocked === true || !Array.isArray(collection) ||
      !Number.isInteger(elementId) || elementId < 0 || elementId >= collection.length) return false;

  const wasEditing = scene.mode === 'edit';
  const editTargets = wasEditing
    ? (scene.getEditModeMeshes?.() || [...(scene.selectedObjects || [])])
    : [];
  const wasEditingGroupMember = wasEditing && editTargets.includes(object);
  if (wasEditing && !wasEditingGroupMember) return false;
  if (wasEditingGroupMember) {
    if (scene.activeObject !== object) scene.setActive(object, { preserveSelection: true });
  } else {
    scene.setActive(object);
    scene.setMode('edit');
  }

  scene.selectionMode = elementMode;
  const modeTargets = wasEditingGroupMember ? editTargets : [object];
  for (const target of modeTargets) target.userData.hem.setSelectionMode(elementMode);
  if (!wasEditingGroupMember) hem.clearSelection();
  hem[selector.select](elementId, wasEditingGroupMember && Boolean(additive));
  return true;
}
