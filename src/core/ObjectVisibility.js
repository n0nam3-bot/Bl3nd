/** Change one scene object's visibility while keeping hidden objects out of transforms. */
export function setSceneObjectVisible(scene, object, visible) {
  if (!Array.isArray(scene?.objects) || !scene.objects.includes(object) || typeof visible !== 'boolean') return false;
  if ((object.visible !== false) === visible) return false;

  object.visible = visible;
  if (!visible) {
    const wasActive = scene.activeObject === object;
    const selected = scene.selectedObjects;
    if (selected && typeof selected.delete === 'function') selected.delete(object);

    if (wasActive) {
      if (scene.mode === 'edit') {
        if (typeof scene.setMode === 'function') scene.setMode('object');
        else scene.mode = 'object';
      }
      const nextActive = selected && typeof selected[Symbol.iterator] === 'function'
        ? [...selected].filter(candidate => scene.objects.includes(candidate) && candidate.visible !== false).at(-1) || null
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
