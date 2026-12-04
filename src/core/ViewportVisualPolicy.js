/**
 * The studio Key Light is a fill/shape illumination source, not a scene shadow
 * caster. Point/Spot scene lights own the preview shadow path so one object does
 * not receive a second offset silhouette from the always-on studio rig.
 */
export const STUDIO_KEY_CASTS_SHADOWS = false;

/** Neutral, compact studio lighting keeps material hues close to their sRGB Base Color. */
export const VIEWPORT_STUDIO_LIGHTING = Object.freeze({
  hemisphere: Object.freeze({ skyColor: 0xffffff, groundColor: 0x888888, intensity: 0.65 }),
  key: Object.freeze({ color: 0xffffff, intensity: 0.45 }),
  fill: Object.freeze({ color: 0xffffff, intensity: 0.15 })
});



/**
 * Use a much lighter grid while the camera is below the work plane. Looking
 * upward makes the full floor grid dominate the viewport; switching to the
 * coarser grid keeps the floor reference visible without drawing every cell.
 * Hysteresis prevents detail from flickering when the camera crosses the plane.
 */
export function chooseGroundGridDetail(cameraZ, gridZ = 0, currentDetail = null, hysteresis = 0.15) {
  if (!Number.isFinite(cameraZ) || !Number.isFinite(gridZ) || !Number.isFinite(hysteresis) || hysteresis < 0) {
    return currentDetail === 'coarse' ? 'coarse' : 'fine';
  }
  if (currentDetail !== 'fine' && currentDetail !== 'coarse') {
    return cameraZ < gridZ ? 'coarse' : 'fine';
  }
  if (currentDetail === 'coarse') return cameraZ > gridZ + hysteresis ? 'fine' : 'coarse';
  return cameraZ < gridZ - hysteresis ? 'coarse' : 'fine';
}
