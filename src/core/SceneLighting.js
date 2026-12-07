/** Scene-level studio lighting settings stored with snapshots and local recovery. */
export const DEFAULT_SCENE_LIGHTING = Object.freeze({
  hemisphereIntensity: 0.65,
  keyIntensity: 0.45,
  fillIntensity: 0.15,
  hemisphereSkyColor: 0xffffff,
  hemisphereGroundColor: 0x888888,
  keyColor: 0xffffff,
  fillColor: 0xffffff,
  keyPosition: Object.freeze([6, -5, 9])
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finiteOr = (value, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};

function normalizeColor(value, fallback) {
  if (typeof value === 'string') {
    const match = value.trim().match(/^#?([0-9a-f]{6})$/i);
    if (match) return Number.parseInt(match[1], 16);
  }
  return Number.isSafeInteger(value) && value >= 0 && value <= 0xffffff ? value : fallback;
}

export function normalizeSceneLighting(value = {}, fallback = DEFAULT_SCENE_LIGHTING) {
  const source = value && typeof value === 'object' ? value : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_SCENE_LIGHTING;
  const fallbackPosition = Array.isArray(base.keyPosition) && base.keyPosition.length === 3
    ? base.keyPosition
    : DEFAULT_SCENE_LIGHTING.keyPosition;
  const rawPosition = Array.isArray(source.keyPosition) ? source.keyPosition : fallbackPosition;
  let keyPosition = [0, 1, 2].map(index => clamp(
    finiteOr(rawPosition[index], finiteOr(fallbackPosition[index], DEFAULT_SCENE_LIGHTING.keyPosition[index])),
    -20,
    20
  ));
  if (Math.hypot(...keyPosition) < 0.25) keyPosition = [...DEFAULT_SCENE_LIGHTING.keyPosition];

  return {
    hemisphereIntensity: clamp(finiteOr(source.hemisphereIntensity, finiteOr(base.hemisphereIntensity, DEFAULT_SCENE_LIGHTING.hemisphereIntensity)), 0, 2),
    keyIntensity: clamp(finiteOr(source.keyIntensity, finiteOr(base.keyIntensity, DEFAULT_SCENE_LIGHTING.keyIntensity)), 0, 2),
    fillIntensity: clamp(finiteOr(source.fillIntensity, finiteOr(base.fillIntensity, DEFAULT_SCENE_LIGHTING.fillIntensity)), 0, 2),
    hemisphereSkyColor: normalizeColor(source.hemisphereSkyColor, normalizeColor(base.hemisphereSkyColor, DEFAULT_SCENE_LIGHTING.hemisphereSkyColor)),
    hemisphereGroundColor: normalizeColor(source.hemisphereGroundColor, normalizeColor(base.hemisphereGroundColor, DEFAULT_SCENE_LIGHTING.hemisphereGroundColor)),
    keyColor: normalizeColor(source.keyColor, normalizeColor(base.keyColor, DEFAULT_SCENE_LIGHTING.keyColor)),
    fillColor: normalizeColor(source.fillColor, normalizeColor(base.fillColor, DEFAULT_SCENE_LIGHTING.fillColor)),
    keyPosition
  };
}

export function sameSceneLighting(left, right) {
  const a = normalizeSceneLighting(left);
  const b = normalizeSceneLighting(right);
  return a.hemisphereIntensity === b.hemisphereIntensity &&
    a.keyIntensity === b.keyIntensity &&
    a.fillIntensity === b.fillIntensity &&
    a.hemisphereSkyColor === b.hemisphereSkyColor &&
    a.hemisphereGroundColor === b.hemisphereGroundColor &&
    a.keyColor === b.keyColor &&
    a.fillColor === b.fillColor &&
    a.keyPosition.every((value, index) => value === b.keyPosition[index]);
}
