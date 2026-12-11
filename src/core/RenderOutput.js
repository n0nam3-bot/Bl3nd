export const DEFAULT_RENDER_OUTPUT_PRESETS = Object.freeze({
  hd: Object.freeze({ id: 'hd', label: 'HD · 1280 × 720', width: 1280, height: 720 }),
  fullHd: Object.freeze({ id: 'full-hd', label: 'Full HD · 1920 × 1080', width: 1920, height: 1080 }),
  qhd: Object.freeze({ id: 'qhd', label: 'QHD · 2560 × 1440', width: 2560, height: 1440 })
});

const MAX_MOBILE_RENDER_PIXELS = 1280 * 720;
const MAX_DESKTOP_RENDER_PIXELS = 2560 * 1440;
const MAX_RENDER_DIMENSION = 2560;

function isPcTier(tier) {
  return String(tier || '').toLowerCase().includes('pc');
}

/** Return only the camera-output sizes supported by the detected device tier. */
export function getRenderOutputPresets(deviceTier = 'Mobile') {
  const presets = [DEFAULT_RENDER_OUTPUT_PRESETS.hd];
  if (isPcTier(deviceTier)) presets.push(DEFAULT_RENDER_OUTPUT_PRESETS.fullHd, DEFAULT_RENDER_OUTPUT_PRESETS.qhd);
  return presets.map(preset => ({ ...preset }));
}

export function getDefaultRenderOutputPreset(deviceTier = 'Mobile') {
  return isPcTier(deviceTier) ? 'full-hd' : 'hd';
}

/** Resolve a UI preset to bounded pixel dimensions; unsupported tiers fail closed. */
export function resolveRenderOutputPreset(presetId, deviceTier = 'Mobile') {
  const preset = Object.values(DEFAULT_RENDER_OUTPUT_PRESETS).find(item => item.id === presetId);
  if (!preset) return { ok: false, reason: 'Choose a supported render output size.' };
  const supported = getRenderOutputPresets(deviceTier).some(item => item.id === preset.id);
  if (!supported) return { ok: false, reason: `${preset.label} is not available on this device tier.` };
  const maxPixels = isPcTier(deviceTier) ? MAX_DESKTOP_RENDER_PIXELS : MAX_MOBILE_RENDER_PIXELS;
  if (preset.width > MAX_RENDER_DIMENSION || preset.height > MAX_RENDER_DIMENSION || preset.width * preset.height > maxPixels) {
    return { ok: false, reason: 'The requested render size exceeds this device’s safe output budget.' };
  }
  return { ok: true, ...preset, aspect: preset.width / preset.height, pixels: preset.width * preset.height };
}

/** Build a stable, filesystem-safe PNG download name without using the scene name. */
export function buildRenderOutputFilename(cameraName = 'Camera', date = new Date()) {
  const cleaned = Array.from(String(cameraName || 'Camera')
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim())
    .slice(0, 48)
    .join('') || 'Camera';
  const validDate = date instanceof Date && Number.isFinite(date.getTime()) ? date : new Date();
  const stamp = [validDate.getUTCFullYear(), String(validDate.getUTCMonth() + 1).padStart(2, '0'), String(validDate.getUTCDate()).padStart(2, '0')].join('-');
  return `Bl3nd_${cleaned.replace(/\s/g, '_')}_${stamp}.png`;
}
