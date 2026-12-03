/** Neutral, compact studio lighting keeps material hues close to their sRGB Base Color. */
export const VIEWPORT_STUDIO_LIGHTING = Object.freeze({
  hemisphere: Object.freeze({ skyColor: 0xffffff, groundColor: 0x888888, intensity: 0.65 }),
  key: Object.freeze({ color: 0xffffff, intensity: 0.45 }),
  fill: Object.freeze({ color: 0xffffff, intensity: 0.15 })
});

