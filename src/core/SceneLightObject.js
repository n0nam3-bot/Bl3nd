export const SCENE_LIGHT_TYPES = Object.freeze(['point', 'spot', 'area']);
export const SCENE_LIGHT_SHADOW_QUALITIES = Object.freeze(['low', 'standard', 'high']);

export const DEFAULT_SCENE_LIGHT_SETTINGS = Object.freeze({
  type: 'point',
  name: 'Point',
  position: Object.freeze([7, -9, 7]),
  rotation: Object.freeze([0, 0, 0]),
  color: '#ffffff',
  intensity: 40,
  visible: true,
  castShadow: false,
  shadowQuality: 'standard',
  shadowBias: -0.0001,
  shadowNormalBias: 0.02,
  shadowRadius: 1,
  distance: 0,
  decay: 2,
  angle: Math.PI / 6,
  penumbra: 0.25,
  width: 4,
  height: 2
});

const TYPE_DEFAULTS = Object.freeze({
  point: Object.freeze({ name: 'Point', intensity: 40 }),
  spot: Object.freeze({ name: 'Spot', intensity: 80 }),
  area: Object.freeze({ name: 'Area', intensity: 4 })
});
const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};
const cleanName = (value, fallback) => {
  if (typeof value !== 'string') return fallback;
  const result = Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 80).join('');
  return result || fallback;
};
const vector3 = (value, fallback, limit) => {
  if (!Array.isArray(value) || value.length < 3) return [...fallback];
  return value.slice(0, 3).map((item, index) => clamp(item, -limit, limit, fallback[index]));
};
const color = (value, fallback = DEFAULT_SCENE_LIGHT_SETTINGS.color) => {
  const raw = String(value ?? '').trim();
  if (/^#[0-9a-f]{6}$/i.test(raw)) return raw.toLowerCase();
  if (/^[0-9a-f]{6}$/i.test(raw)) return `#${raw.toLowerCase()}`;
  return fallback;
};

/** Normalize the serializable data for one independent Point, Spot or Area light. */
export function normalizeSceneLightSettings(settings = {}, fallback = DEFAULT_SCENE_LIGHT_SETTINGS) {
  const source = settings && typeof settings === 'object' ? settings : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_SCENE_LIGHT_SETTINGS;
  const type = SCENE_LIGHT_TYPES.includes(source.type) ? source.type : (SCENE_LIGHT_TYPES.includes(base.type) ? base.type : 'point');
  const typeDefault = TYPE_DEFAULTS[type];
  const defaultName = typeDefault.name;
  const baseName = type !== base.type ? defaultName : cleanName(base.name, defaultName);
  const basePosition = Array.isArray(base.position) ? base.position : DEFAULT_SCENE_LIGHT_SETTINGS.position;
  const baseRotation = Array.isArray(base.rotation) ? base.rotation : DEFAULT_SCENE_LIGHT_SETTINGS.rotation;
  const baseColor = color(base.color, DEFAULT_SCENE_LIGHT_SETTINGS.color);
  const number = (key, min, max, defaultValue) => {
    const baseValue = key === 'intensity' && type !== base.type ? typeDefault.intensity : base[key];
    return clamp(source[key], min, max, clamp(baseValue, min, max, defaultValue));
  };
  return {
    id: cleanName(source.id, cleanName(base.id, '')),
    type,
    name: cleanName(source.name, baseName),
    position: vector3(source.position, basePosition, 1000000),
    rotation: vector3(source.rotation, baseRotation, Math.PI * 100),
    color: color(source.color, baseColor),
    intensity: number('intensity', 0, 5000, typeDefault.intensity),
    visible: source.visible === undefined ? base.visible !== false : source.visible !== false,
    castShadow: type !== 'area' && (source.castShadow === undefined ? base.type === type && base.castShadow === true : source.castShadow === true),
    shadowQuality: SCENE_LIGHT_SHADOW_QUALITIES.includes(source.shadowQuality)
      ? source.shadowQuality
      : (base.type === type && SCENE_LIGHT_SHADOW_QUALITIES.includes(base.shadowQuality) ? base.shadowQuality : 'standard'),
    shadowBias: clamp(source.shadowBias, -0.01, 0.01, clamp(base.type === type ? base.shadowBias : undefined, -0.01, 0.01, -0.0001)),
    shadowNormalBias: clamp(source.shadowNormalBias, 0, 0.2, clamp(base.type === type ? base.shadowNormalBias : undefined, 0, 0.2, 0.02)),
    shadowRadius: clamp(source.shadowRadius, 0, 8, clamp(base.type === type ? base.shadowRadius : undefined, 0, 8, type === 'point' ? 1 : 2)),
    distance: number('distance', 0, 1000000, 0),
    decay: number('decay', 0.1, 4, 2),
    angle: number('angle', 0.01, Math.PI / 2, Math.PI / 6),
    penumbra: number('penumbra', 0, 1, 0.25),
    width: number('width', 0.01, 100000, 4),
    height: number('height', 0.01, 100000, 2)
  };
}

/** Compare normalized settings without relying on object or vector identity. */
export function sameSceneLightSettings(left, right) {
  if (!left || !right) return false;
  const a = normalizeSceneLightSettings(left);
  const b = normalizeSceneLightSettings(right);
  return a.id === b.id && a.type === b.type && a.name === b.name && a.color === b.color &&
    a.intensity === b.intensity && a.visible === b.visible && a.castShadow === b.castShadow &&
    a.shadowQuality === b.shadowQuality && a.shadowBias === b.shadowBias &&
    a.shadowNormalBias === b.shadowNormalBias && a.shadowRadius === b.shadowRadius && a.distance === b.distance &&
    a.decay === b.decay && a.angle === b.angle && a.penumbra === b.penumbra &&
    a.width === b.width && a.height === b.height &&
    a.position.every((value, index) => value === b.position[index]) &&
    a.rotation.every((value, index) => value === b.rotation[index]);
}

/** Read detached primitive settings from one live Three.js light. */
export function serializeSceneLight(light) {
  if (!light?.userData?.bl3ndLightId) return null;
  const type = light.userData.bl3ndLightType;
  if (!SCENE_LIGHT_TYPES.includes(type)) return null;
  return normalizeSceneLightSettings({
    id: light.userData.bl3ndLightId,
    type,
    name: light.name,
    position: light.position?.toArray?.(),
    rotation: light.rotation?.toArray?.().slice(0, 3),
    color: `#${light.color?.getHexString?.() || 'ffffff'}`,
    intensity: light.intensity,
    visible: light.userData.bl3ndLightVisible !== false,
    castShadow: light.castShadow === true,
    shadowQuality: light.userData.bl3ndShadowQuality || 'standard',
    shadowBias: light.shadow?.bias,
    shadowNormalBias: light.shadow?.normalBias,
    shadowRadius: light.shadow?.radius,
    distance: light.distance,
    decay: light.decay,
    angle: light.angle,
    penumbra: light.penumbra,
    width: light.width,
    height: light.height
  });
}


/**
 * Resolve a bounded preview shadow budget. Point maps render six cube faces,
 * so mobile devices are capped one tier lower than PC for both light types.
 */
export function resolveSceneLightShadowSettings(settings = {}, { deviceTier = 'Mobile' } = {}) {
  const type = SCENE_LIGHT_TYPES.includes(settings?.type) ? settings.type : 'point';
  if (type === 'area') {
    return { supported: false, enabled: false, mapSize: 0, near: 0.1, far: 0 };
  }
  const requestedDistance = Number(settings?.distance);
  const hasDistance = Number.isFinite(requestedDistance) && requestedDistance > 0;
  const boundedFar = (maximum, fallback) => hasDistance
    ? Math.min(maximum, Math.max(0.2, requestedDistance))
    : fallback;
  const quality = SCENE_LIGHT_SHADOW_QUALITIES.includes(settings?.shadowQuality)
    ? settings.shadowQuality : 'standard';
  const tierIndex = SCENE_LIGHT_SHADOW_QUALITIES.indexOf(quality);
  const pointSizes = [128, 256, 512];
  const spotSizes = [256, 512, 1024];
  const requestedMapSize = (type === 'point' ? pointSizes : spotSizes)[tierIndex];
  const isPC = String(deviceTier).toLowerCase() === 'pc';
  const maximumMapSize = type === 'point' ? (isPC ? 512 : 256) : (isPC ? 1024 : 512);
  const mapSize = Math.min(requestedMapSize, maximumMapSize);
  const defaultRadius = type === 'point' ? 1 : 2;
  return {
    supported: true,
    enabled: settings?.castShadow === true,
    quality,
    requestedMapSize,
    mapSize,
    qualityCapped: mapSize < requestedMapSize,
    near: 0.1,
    far: boundedFar(type === 'point' ? 500 : 2000, type === 'point' ? 500 : 2000),
    bias: clamp(settings?.shadowBias, -0.01, 0.01, -0.0001),
    normalBias: clamp(settings?.shadowNormalBias, 0, 0.2, 0.02),
    radius: clamp(settings?.shadowRadius, 0, 8, defaultRadius)
  };
}
