export const DEFAULT_MATERIAL_SETTINGS = Object.freeze({
  color: 0xc8cbd0,
  roughness: 0.64,
  metalness: 0.08,
  textureScale: 1,
  detailStrength: 1
});

const clamp01 = value => Math.min(1, Math.max(0, value));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const MATERIAL_COLOR_SPACE = 'srgb';

function parseColor(value) {
  if (typeof value === 'string') {
    const text = value.trim();
    const match = text.match(/^#?([\da-f]{6})$/i) || text.match(/^0x([\da-f]{6})$/i);
    if (!match) return null;
    return Number.parseInt(match[1], 16);
  }
  if (!Number.isSafeInteger(value) || value < 0 || value > 0xffffff) return null;
  return value;
}

function finiteOr(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

export function normalizeMaterialSettings(value = {}, fallback = DEFAULT_MATERIAL_SETTINGS) {
  const source = value && typeof value === 'object' ? value : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_MATERIAL_SETTINGS;
  return {
    color: parseColor(source.color) ?? parseColor(base.color) ?? DEFAULT_MATERIAL_SETTINGS.color,
    roughness: clamp01(finiteOr(source.roughness, finiteOr(base.roughness, DEFAULT_MATERIAL_SETTINGS.roughness))),
    metalness: clamp01(finiteOr(source.metalness, finiteOr(base.metalness, DEFAULT_MATERIAL_SETTINGS.metalness))),
    textureScale: clamp(finiteOr(source.textureScale, finiteOr(base.textureScale, DEFAULT_MATERIAL_SETTINGS.textureScale)), 0.25, 8),
    detailStrength: clamp(finiteOr(source.detailStrength, finiteOr(base.detailStrength, DEFAULT_MATERIAL_SETTINGS.detailStrength)), 0, 2)
  };
}

export function materialTargets(material) {
  return (Array.isArray(material) ? material : [material]).filter(item => item && typeof item === 'object');
}

export function inspectMaterialCapabilities(material) {
  const targets = materialTargets(material);
  return {
    slots: targets.length,
    color: targets.length > 0 && targets.every(item => typeof item.color?.setHex === 'function'),
    pbr: targets.length > 0 && targets.every(item =>
      typeof item.color?.setHex === 'function' &&
      typeof item.roughness === 'number' && typeof item.metalness === 'number'
    )
  };
}

export function readMaterialSettings(material, fallback = DEFAULT_MATERIAL_SETTINGS) {
  return readMaterialSlotSettings(material, 0, fallback);
}

export function readMaterialSlotSettings(material, slotIndex = 0, fallback = DEFAULT_MATERIAL_SETTINGS) {
  const targets = materialTargets(material);
  const index = Number.isInteger(slotIndex) ? slotIndex : 0;
  const target = index >= 0 ? targets[index] : null;
  return normalizeMaterialSettings({
    color: target?.color?.getHex?.(MATERIAL_COLOR_SPACE),
    roughness: target?.roughness,
    metalness: target?.metalness,
    detailStrength: target?.normalScale?.x
  }, fallback);
}

export function readMaterialSlotSettingsList(material, fallback = DEFAULT_MATERIAL_SETTINGS) {
  return materialTargets(material).map((_, index) => readMaterialSlotSettings(material, index, fallback));
}

/** Apply one shared PBR control set to every material slot on an object. */
export function applyMaterialSettings(material, value, fallback = DEFAULT_MATERIAL_SETTINGS) {
  const targets = materialTargets(material);
  const settings = normalizeMaterialSettings(value, fallback);
  let updated = 0;
  for (const item of targets) {
    if (typeof item.color?.setHex !== 'function') continue;
    item.color.setHex(settings.color, MATERIAL_COLOR_SPACE);
    if (typeof item.roughness === 'number') item.roughness = settings.roughness;
    if (typeof item.metalness === 'number') item.metalness = settings.metalness;
    if (item.normalScale?.set) item.normalScale.set(settings.detailStrength, settings.detailStrength);
    else if (item.normalScale && typeof item.normalScale === 'object') {
      item.normalScale.x = settings.detailStrength;
      item.normalScale.y = settings.detailStrength;
    }
    item.needsUpdate = true;
    updated++;
  }
  return { updated, settings };
}


/** Apply settings to exactly one material slot, leaving every sibling untouched. */
export function applyMaterialSlotSettings(material, slotIndex, value, fallback = DEFAULT_MATERIAL_SETTINGS) {
  const targets = materialTargets(material);
  const index = Number.isInteger(slotIndex) ? slotIndex : -1;
  const target = index >= 0 ? targets[index] : null;
  if (!target || typeof target.color?.setHex !== 'function') return { updated: 0, settings: readMaterialSlotSettings(target, 0, fallback) };
  const current = readMaterialSlotSettings(target, 0, fallback);
  const settings = normalizeMaterialSettings(value, current);
  target.color.setHex(settings.color, MATERIAL_COLOR_SPACE);
  if (typeof target.roughness === 'number') target.roughness = settings.roughness;
  if (typeof target.metalness === 'number') target.metalness = settings.metalness;
  if (target.normalScale?.set) target.normalScale.set(settings.detailStrength, settings.detailStrength);
  else if (target.normalScale && typeof target.normalScale === 'object') {
    target.normalScale.x = settings.detailStrength;
    target.normalScale.y = settings.detailStrength;
  }
  target.needsUpdate = true;
  return { updated: 1, settings };
}

export function materialColorInputValue(color) {
  return `#${normalizeMaterialSettings({ color }).color.toString(16).padStart(6, '0')}`;
}
