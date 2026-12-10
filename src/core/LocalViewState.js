import { isObjectHierarchyVisible } from './ObjectParenting.js';
/**
 * Temporary viewport-only object isolation. It uses a reserved Three.js layer
 * instead of changing Object3D.visible, so scene visibility and snapshots are
 * never modified by Local View.
 */
export const LOCAL_VIEW_HIDDEN_LAYER = 30;

function asArray(value) {
  if (Array.isArray(value)) return value;
  if (value && typeof value[Symbol.iterator] === 'function') return [...value];
  return [];
}

function supportsLayers(object) {
  return Boolean(object?.layers && Number.isInteger(object.layers.mask) && typeof object.layers.set === 'function');
}

export class LocalViewState {
  constructor({ hiddenLayer = LOCAL_VIEW_HIDDEN_LAYER } = {}) {
    this.hiddenLayer = Number.isInteger(hiddenLayer) && hiddenLayer >= 0 && hiddenLayer <= 31
      ? hiddenLayer : LOCAL_VIEW_HIDDEN_LAYER;
    this.originalMasks = new Map();
    this.included = new Set();
  }

  get active() {
    return this.originalMasks.size > 0;
  }

  get includedCount() {
    return this.included.size;
  }

  enter(objects = [], selectedObjects = []) {
    if (this.active) return false;
    const sceneObjects = [...new Set(asArray(objects).filter(supportsLayers))];
    const sceneSet = new Set(sceneObjects);
    const selected = [...new Set(asArray(selectedObjects).filter(object =>
      sceneSet.has(object) && isObjectHierarchyVisible(object)
    ))];
    if (!sceneObjects.length || !selected.length) return false;

    this.included = new Set(selected);
    try {
      for (const object of sceneObjects) {
        this.originalMasks.set(object, object.layers.mask);
        if (this.included.has(object)) continue;
        object.layers.set(this.hiddenLayer);
      }
    } catch {
      this.exit();
      return false;
    }
    return true;
  }

  /**
   * Reconcile scene additions/deletions and include any newly selected meshes.
   * Existing Local View members remain visible if the user deselects them.
   */
  sync(objects = [], selectedObjects = []) {
    if (!this.active) return false;
    const sceneObjects = [...new Set(asArray(objects).filter(supportsLayers))];
    const sceneSet = new Set(sceneObjects);
    const selected = new Set(asArray(selectedObjects).filter(object =>
      sceneSet.has(object) && isObjectHierarchyVisible(object)
    ));
    let changed = false;

    for (const [object, mask] of this.originalMasks) {
      if (sceneSet.has(object)) continue;
      try { object.layers.mask = mask; } catch { /* detached scene object */ }
      this.originalMasks.delete(object);
      this.included.delete(object);
      changed = true;
    }

    for (const object of sceneObjects) {
      if (!this.originalMasks.has(object)) {
        this.originalMasks.set(object, object.layers.mask);
        changed = true;
      }
      if (selected.has(object)) this.included.add(object);
      const originalMask = this.originalMasks.get(object);
      const targetMask = this.included.has(object) ? originalMask : (1 << this.hiddenLayer);
      if (object.layers.mask !== targetMask) {
        try { object.layers.mask = targetMask; changed = true; }
        catch { /* retain the last safe layer state */ }
      }
    }
    return changed;
  }

  exit() {
    if (!this.active) return false;
    for (const [object, mask] of this.originalMasks) {
      try { object.layers.mask = mask; } catch { /* object may already be disposed */ }
    }
    this.originalMasks.clear();
    this.included.clear();
    return true;
  }
}
