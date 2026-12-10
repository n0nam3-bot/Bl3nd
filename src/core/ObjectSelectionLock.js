import { isObjectHierarchyVisible } from './ObjectParenting.js';
/** Selection lock is independent of viewport visibility and mesh editability. */
export function isObjectSelectionLocked(object) {
  return object?.userData?.selectionLocked === true;
}

/** Locking immediately removes the target from Object Mode selection. */
export function setSceneObjectSelectionLocked(scene, object, locked) {
  if (!Array.isArray(scene?.objects) || !scene.objects.includes(object) || typeof locked !== 'boolean') return false;
  if (isObjectSelectionLocked(object) === locked) return false;

  object.userData ||= {};
  object.userData.selectionLocked = locked;
  if (locked) {
    const wasActive = scene.activeObject === object;
    if (wasActive && scene.mode === 'edit') {
      if (typeof scene.setMode === 'function') scene.setMode('object');
      else scene.mode = 'object';
    }
    const selected = new Set([...(scene.selectedObjects || [])].filter(candidate =>
      candidate !== object && scene.objects.includes(candidate) &&
      isObjectHierarchyVisible(candidate) && !isObjectSelectionLocked(candidate)
    ));
    scene.selectedObjects = selected;
    if (wasActive || !selected.has(scene.activeObject)) {
      scene.activeObject = [...selected].at(-1) || null;
    }
    scene.syncObjectSelectionAppearance?.();
  }
  return true;
}

/** Unlocking never changes selection; users choose when to select the object again. */
export function unlockAllSceneObjects(scene) {
  if (!Array.isArray(scene?.objects)) return 0;
  let unlocked = 0;
  for (const object of scene.objects) {
    if (!isObjectSelectionLocked(object)) continue;
    object.userData.selectionLocked = false;
    unlocked++;
  }
  return unlocked;
}
