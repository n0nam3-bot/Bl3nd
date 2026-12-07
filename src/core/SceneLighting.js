/** Scene-level studio lighting settings stored with snapshots and local recovery. */
export const DEFAULT_SCENE_LIGHTING = Object.freeze({
  hemisphereIntensity: 0.65,
  keyIntensity: 0.45,
  fillIntensity: 0.15,
  environmentIntensity: 0.35,
  environmentRotation: 0,
  environmentMapData: '',
  environmentMapName: '',
  environmentMapWidth: 0,
  environmentMapHeight: 0,
  hemisphereSkyColor: 0xffffff,
  hemisphereGroundColor: 0x888888,
  keyColor: 0xffffff,
  fillColor: 0xffffff,
  keyPosition: Object.freeze([6, -5, 9])
});

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

export const STUDIO_ENVIRONMENT_WIDTH = 256;
export const STUDIO_ENVIRONMENT_HEIGHT = 128;

function colorChannels(value) {
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

function mixChannels(a, b, amount) {
  const t = clamp(amount, 0, 1);
  return a.map((channel, index) => channel * (1 - t) + b[index] * t);
}

function smoothStep(value) {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
}

function softPanelWeight(u, v, centerU, centerV, halfWidth, halfHeight, strength) {
  const rawDistance = Math.abs(u - centerU);
  const distanceU = Math.min(rawDistance, 1 - rawDistance);
  const distanceV = Math.abs(v - centerV);
  const horizontal = Math.pow(distanceU / halfWidth, 6);
  const vertical = Math.pow(distanceV / halfHeight, 6);
  return strength * Math.exp(-1.15 * (horizontal + vertical));
}

/**
 * Build a small deterministic sRGB equirectangular studio environment.
 * It is deliberately LDR and bounded: a soft sky/ground gradient plus two
 * broad softboxes, not an HDRI, background image or physical light transport.
 */
export function createStudioEnvironmentPixels(value = DEFAULT_SCENE_LIGHTING) {
  const settings = normalizeSceneLighting(value);
  const width = STUDIO_ENVIRONMENT_WIDTH;
  const height = STUDIO_ENVIRONMENT_HEIGHT;
  const skyTint = colorChannels(settings.hemisphereSkyColor);
  const groundTint = colorChannels(settings.hemisphereGroundColor);
  const keyTint = colorChannels(settings.keyColor);
  const fillTint = colorChannels(settings.fillColor);
  const skyTop = mixChannels([72, 88, 108], skyTint, 0.42);
  const skyHorizon = mixChannels([220, 220, 215], skyTint, 0.22);
  const groundHorizon = mixChannels([156, 158, 154], groundTint, 0.32);
  const groundBottom = mixChannels([42, 48, 56], groundTint, 0.3);
  const keyPanel = mixChannels(keyTint, [255, 250, 242], 0.16);
  const fillPanel = mixChannels(fillTint, [220, 236, 255], 0.2);
  const pixels = new Uint8Array(width * height * 4);

  for (let y = 0; y < height; y++) {
    const v = y / (height - 1);
    const base = v <= 0.5
      ? mixChannels(skyTop, skyHorizon, smoothStep(v / 0.5))
      : mixChannels(groundHorizon, groundBottom, smoothStep((v - 0.5) / 0.5));
    for (let x = 0; x < width; x++) {
      const u = x / width;
      const keyWeight = softPanelWeight(u, v, 0.2, 0.29, 0.115, 0.11, 0.78);
      const fillWeight = softPanelWeight(u, v, 0.69, 0.36, 0.095, 0.14, 0.56);
      const stripWeight = softPanelWeight(u, v, 0.97, 0.24, 0.035, 0.18, 0.32);
      const lit = mixChannels(mixChannels(mixChannels(base, keyPanel, keyWeight), fillPanel, fillWeight), [245, 248, 255], stripWeight);
      const offset = (y * width + x) * 4;
      pixels[offset] = Math.round(clamp(lit[0], 0, 255));
      pixels[offset + 1] = Math.round(clamp(lit[1], 0, 255));
      pixels[offset + 2] = Math.round(clamp(lit[2], 0, 255));
      pixels[offset + 3] = 255;
    }
  }
  return pixels;
}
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
    environmentIntensity: clamp(finiteOr(source.environmentIntensity, finiteOr(base.environmentIntensity, DEFAULT_SCENE_LIGHTING.environmentIntensity)), 0, 1.5),
    environmentRotation: clamp(finiteOr(source.environmentRotation, finiteOr(base.environmentRotation, DEFAULT_SCENE_LIGHTING.environmentRotation)), 0, 360),
    environmentMapData: typeof source.environmentMapData === 'string' && source.environmentMapData.length <= 1400000
      ? source.environmentMapData : (typeof base.environmentMapData === 'string' ? base.environmentMapData : ''),
    environmentMapName: typeof source.environmentMapName === 'string' ? source.environmentMapName.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 96) : (base.environmentMapName || ''),
    environmentMapWidth: Number.isInteger(source.environmentMapWidth) ? clamp(source.environmentMapWidth, 0, 1024) : clamp(finiteOr(base.environmentMapWidth, 0), 0, 1024),
    environmentMapHeight: Number.isInteger(source.environmentMapHeight) ? clamp(source.environmentMapHeight, 0, 512) : clamp(finiteOr(base.environmentMapHeight, 0), 0, 512),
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
    a.environmentIntensity === b.environmentIntensity &&
    a.environmentRotation === b.environmentRotation &&
    a.environmentMapData === b.environmentMapData &&
    a.environmentMapName === b.environmentMapName &&
    a.environmentMapWidth === b.environmentMapWidth &&
    a.environmentMapHeight === b.environmentMapHeight &&
    a.hemisphereSkyColor === b.hemisphereSkyColor &&
    a.hemisphereGroundColor === b.hemisphereGroundColor &&
    a.keyColor === b.keyColor &&
    a.fillColor === b.fillColor &&
    a.keyPosition.every((value, index) => value === b.keyPosition[index]);
}
