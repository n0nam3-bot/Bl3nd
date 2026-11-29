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
  if (!selector || !scene?.objects?.includes(object) || object?.visible === false || object?.userData?.selectionLocked === true || !Array.isArray(collection) ||
      !Number.isInteger(elementId) || elementId < 0 || elementId >= collection.length) return false;

  const wasEditingObject = scene.mode === 'edit' && scene.activeObject === object;
  if (!wasEditingObject) {
    if (scene.mode === 'edit') scene.setMode('object');
    scene.setActive(object);
    scene.setMode('edit');
  }

  scene.selectionMode = elementMode;
  hem.setSelectionMode(elementMode);
  if (!wasEditingObject) hem.clearSelection();
  hem[selector.select](elementId, wasEditingObject && Boolean(additive));
  return true;
}
