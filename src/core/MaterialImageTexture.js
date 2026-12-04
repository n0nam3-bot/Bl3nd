export const MATERIAL_IMAGE_LIMITS = Object.freeze({
  maxFileBytes: 8 * 1024 * 1024,
  maxSourcePixels: 16_000_000,
  maxDimension: 512,
  maxDataUrlCharacters: 680_000,
  maxSceneBytes: 4 * 1024 * 1024,
  quality: 0.78,
  dataQuality: 0.95
});

export const MATERIAL_IMAGE_CHANNELS = Object.freeze(['color', 'normal', 'roughness', 'metalness']);
export const MATERIAL_IMAGE_CHANNEL_LABELS = Object.freeze({
  color: 'Base Color',
  normal: 'Normal',
  roughness: 'Roughness',
  metalness: 'Metallic'
});

const CHANNEL_MAP_PROPERTIES = Object.freeze({
  color: 'map',
  normal: 'normalMap',
  roughness: 'roughnessMap',
  metalness: 'metalnessMap'
});
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp']);
const DATA_URL_PATTERN = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+={0,2}$/i;

function safeName(value) {
  const name = String(value || 'texture').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').trim();
  return (name || 'texture').slice(0, 80);
}

export function normalizeMaterialImageChannel(value, fallback = 'color') {
  const key = String(value || '').trim().toLowerCase();
  if (MATERIAL_IMAGE_CHANNELS.includes(key)) return key;
  return MATERIAL_IMAGE_CHANNELS.includes(fallback) ? fallback : null;
}

export function normalizeMaterialImageRecord(value) {
  if (!value || typeof value !== 'object') return null;
  const dataUrl = typeof value.dataUrl === 'string' ? value.dataUrl : '';
  const width = Number(value.width), height = Number(value.height);
  if (!DATA_URL_PATTERN.test(dataUrl) || dataUrl.length > MATERIAL_IMAGE_LIMITS.maxDataUrlCharacters) return null;
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1 ||
      width > MATERIAL_IMAGE_LIMITS.maxDimension || height > MATERIAL_IMAGE_LIMITS.maxDimension) return null;
  const mimeType = dataUrl.slice(5, dataUrl.indexOf(';')).toLowerCase();
  return { dataUrl, width, height, mimeType, name: safeName(value.name) };
}

export function validateMaterialImageFile(file) {
  if (!file || typeof file !== 'object') return { valid: false, reason: 'Choose a PNG, JPEG or WebP image.' };
  if (!ALLOWED_TYPES.has(String(file.type || '').toLowerCase())) {
    return { valid: false, reason: 'Only PNG, JPEG and WebP images are supported. SVG and animated images are not accepted.' };
  }
  if (!Number.isFinite(Number(file.size)) || file.size <= 0) return { valid: false, reason: 'The selected image is empty or unreadable.' };
  if (file.size > MATERIAL_IMAGE_LIMITS.maxFileBytes) return { valid: false, reason: 'Image files must be 8 MB or smaller.' };
  return { valid: true };
}

/** Decode and downsample an image locally before storing it in a scene snapshot. */
export async function prepareMaterialImageFile(file, {
  channel = 'color',
  createImageBitmapFn = globalThis.createImageBitmap,
  createCanvasFn = () => globalThis.document?.createElement?.('canvas')
} = {}) {
  const validation = validateMaterialImageFile(file);
  if (!validation.valid) throw new TypeError(validation.reason);
  if (typeof createImageBitmapFn !== 'function') throw new Error('This browser cannot decode local images safely.');
  const materialChannel = normalizeMaterialImageChannel(channel);
  const bitmap = await createImageBitmapFn(file);
  let canvas = null;
  try {
    const sourceWidth = Number(bitmap?.width), sourceHeight = Number(bitmap?.height);
    if (!Number.isInteger(sourceWidth) || !Number.isInteger(sourceHeight) || sourceWidth < 1 || sourceHeight < 1) {
      throw new TypeError('The selected file is not a valid still image.');
    }
    if (sourceWidth * sourceHeight > MATERIAL_IMAGE_LIMITS.maxSourcePixels) {
      throw new RangeError('The decoded image is too large. Use an image with 16 megapixels or fewer.');
    }
    canvas = createCanvasFn();
    if (!canvas?.getContext || typeof canvas.toDataURL !== 'function') throw new Error('A canvas is unavailable for safe image resizing.');
    const scale = Math.min(1, MATERIAL_IMAGE_LIMITS.maxDimension / Math.max(sourceWidth, sourceHeight));
    const width = Math.max(1, Math.round(sourceWidth * scale));
    const height = Math.max(1, Math.round(sourceHeight * scale));
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d', { alpha: true });
    if (!context) throw new Error('The browser could not create an image processing context.');
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = 'high';
    context.clearRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    // Non-color maps keep more source precision and are loaded without sRGB conversion.
    const quality = materialChannel === 'color' ? MATERIAL_IMAGE_LIMITS.quality : MATERIAL_IMAGE_LIMITS.dataQuality;
    const dataUrl = canvas.toDataURL('image/webp', quality);
    const record = normalizeMaterialImageRecord({ dataUrl, width, height, name: file.name });
    if (!record) throw new RangeError('The resized image could not be stored within the safe 512 px / 680 KB limit. Try a simpler or smaller image.');
    return record;
  } finally {
    bitmap?.close?.();
    if (canvas) { canvas.width = 0; canvas.height = 0; }
  }
}

export function materialImageRecordBytes(record) {
  const normalized = normalizeMaterialImageRecord(record);
  return normalized ? Math.ceil(normalized.dataUrl.length * 0.75) : 0;
}

/** Read the records for one channel while retaining compatibility with the old color-only field. */
export function getMaterialImageTextureRecords(material, channel = 'color') {
  const key = normalizeMaterialImageChannel(channel, null);
  if (!key) return [];
  const targets = (Array.isArray(material) ? material : [material]).filter(item => item && typeof item === 'object');
  return targets.map(target => {
    const channelRecords = target.userData?.bl3ndImageTextures;
    const saved = channelRecords && Object.prototype.hasOwnProperty.call(channelRecords, key)
      ? channelRecords[key]
      : key === 'color' ? target.userData?.bl3ndImageTexture : null;
    return normalizeMaterialImageRecord(saved);
  });
}

export async function loadMaterialImageTexture(THREE, record, channel = 'color') {
  const key = normalizeMaterialImageChannel(channel, null);
  if (!key) throw new TypeError('The requested material image channel is not supported.');
  const normalized = normalizeMaterialImageRecord(record);
  if (!normalized) throw new TypeError('The saved material image is invalid or exceeds the safe limits.');
  if (typeof THREE?.TextureLoader !== 'function') throw new Error('Three.js image texture loading is unavailable.');
  const texture = await new THREE.TextureLoader().loadAsync(normalized.dataUrl);
  texture.colorSpace = key === 'color' ? THREE.SRGBColorSpace : (THREE.NoColorSpace ?? '');
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.userData ||= {};
  texture.userData.bl3ndImageChannel = key;
  texture.needsUpdate = true;
  return texture;
}

/** Restore or clear exactly one slot/channel. Failed reloads retain the local record and generated fallback. */
export async function applyMaterialImageTexture(
  THREE, material, slotIndex, record, fallbackMap = null, retainRecordOnFailure = false, channel = 'color'
) {
  const key = normalizeMaterialImageChannel(channel, null);
  const property = key ? CHANNEL_MAP_PROPERTIES[key] : null;
  const targets = (Array.isArray(material) ? material : [material]).filter(item => item && typeof item === 'object');
  const target = Number.isInteger(slotIndex) && slotIndex >= 0 ? targets[slotIndex] : null;
  if (!target || !property || !(property in target) || typeof target.color?.setHex !== 'function') return false;

  target.userData ||= {};
  target.userData.bl3ndImageTextures ||= {};
  const previousTexture = target[property];
  const disposePrevious = () => {
    if (previousTexture?.userData?.bl3ndImageChannel === key) previousTexture.dispose?.();
  };

  if (record == null) {
    delete target.userData.bl3ndImageTextures[key];
    if (key === 'color') delete target.userData.bl3ndImageTexture;
    if (!Object.keys(target.userData.bl3ndImageTextures).length) delete target.userData.bl3ndImageTextures;
    target[property] = fallbackMap || null;
    disposePrevious();
    target.needsUpdate = true;
    return true;
  }

  const normalized = normalizeMaterialImageRecord(record);
  if (!normalized) return false;
  target.userData.bl3ndImageTextures[key] = normalized;
  if (key === 'color') target.userData.bl3ndImageTexture = normalized;
  try {
    const texture = await loadMaterialImageTexture(THREE, normalized, key);
    target[property] = texture;
    disposePrevious();
    target.needsUpdate = true;
    return true;
  } catch {
    target[property] = fallbackMap || previousTexture || null;
    if (fallbackMap) disposePrevious();
    if (!retainRecordOnFailure) {
      delete target.userData.bl3ndImageTextures[key];
      if (key === 'color') delete target.userData.bl3ndImageTexture;
      if (!Object.keys(target.userData.bl3ndImageTextures).length) delete target.userData.bl3ndImageTextures;
    }
    target.needsUpdate = true;
    return false;
  }
}
