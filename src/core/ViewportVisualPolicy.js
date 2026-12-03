/** Neutral, compact studio lighting keeps material hues close to their sRGB Base Color. */
export const VIEWPORT_STUDIO_LIGHTING = Object.freeze({
  hemisphere: Object.freeze({ skyColor: 0xffffff, groundColor: 0x888888, intensity: 0.65 }),
  key: Object.freeze({ color: 0xffffff, intensity: 0.45 }),
  fill: Object.freeze({ color: 0xffffff, intensity: 0.15 })
});

/** The modeling grid is a top-side floor reference, not an underside overlay. */
export function shouldShowGroundGrid(cameraZ, gridZ = 0, clearance = 0.02) {
  if (!Number.isFinite(cameraZ) || !Number.isFinite(gridZ) || !Number.isFinite(clearance) || clearance < 0) return false;
  return cameraZ > gridZ + clearance;
}
