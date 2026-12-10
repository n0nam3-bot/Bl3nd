import { isObjectAncestor, isObjectHierarchyVisible } from './ObjectParenting.js';

/** Change one scene object's visibility while keeping hidden objects out of transforms. */
export function setSceneObjectVisible(scene, object, visible) {
  if (!Array.isArray(scene?.objects) || !scene.objects.includes(object) || typeof visible !== 'boolean') return false;
  if ((object.visible !== false) === visible) return false;

  object.visible = visible;
  if (!visible) {
    const hiddenSubtree = scene.objects.filter(candidate => candidate === object || isObjectAncestor(object, candidate));
    const hiddenSet = new Set(hiddenSubtree);
    const wasActive = hiddenSet.has(scene.activeObject);
    const selected = scene.selectedObjects;
    if (selected && typeof selected.delete === 'function') {
      for (const candidate of hiddenSubtree) selected.delete(candidate);
    }

    if (wasActive) {
      if (scene.mode === 'edit') {
        if (typeof scene.setMode === 'function') scene.setMode('object');
        else scene.mode = 'object';
      }
      const nextActive = selected && typeof selected[Symbol.iterator] === 'function'
        ? [...selected].filter(candidate => scene.objects.includes(candidate) && isObjectHierarchyVisible(candidate)).at(-1) || null
        : null;
      scene.activeObject = nextActive;
    }
    scene.syncObjectSelectionAppearance?.();
  }
  return true;
}

/** Reveal every hidden scene object without changing the current selection. */
export function revealHiddenSceneObjects(scene) {
  if (!Array.isArray(scene?.objects)) return 0;
  let revealed = 0;
  for (const object of scene.objects) {
    if (object && object.visible === false) {
      object.visible = true;
      revealed++;
    }
  }
  return revealed;
}
