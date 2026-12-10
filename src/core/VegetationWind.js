import { isObjectHierarchyVisible } from './ObjectParenting.js';
export const VEGETATION_WIND_DEFAULTS = Object.freeze({ enabled: true, speed: 0.65, strength: 0.2 });
export const VEGETATION_WIND_LIMITS = Object.freeze({
  minSpeed: 0.1,
  maxSpeed: 1.5,
  minStrength: 0,
  maxStrength: 0.5,
  maxObjects: 48,
  vertexBudget: 12000,
  frameIntervalMs: 50,
  maxDisplacement: 0.42
});

export function isVegetationWindObject(object) {
  const type = object?.userData?.bl3ndEnvironmentType;
  return type === 'tree' || type === 'grass' || type === 'flower';
}

export function deriveVegetationWindSeed(object) {
  if (!isVegetationWindObject(object)) return 1;
  const saved = Number(object.userData?.bl3ndVegetationWindSeed);
  if (Number.isSafeInteger(saved) && saved >= 0 && saved <= 0xffffffff) return saved >>> 0;
  const label = `${object.userData.bl3ndEnvironmentType}:${object.userData.bl3ndTreeKind || object.userData.bl3ndFlowerKind || ''}:${object.name || ''}:${Number(object.userData.bl3ndFlowerSeed) || 0}`;
  let hash = 2166136261;
  for (let index = 0; index < label.length; index++) {
    hash ^= label.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function normalizeVegetationWindSettings(settings = {}) {
  const source = settings && typeof settings === 'object' ? settings : {};
  const speed = Number(source.speed);
  const strength = Number(source.strength);
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : VEGETATION_WIND_DEFAULTS.enabled,
    speed: Number.isFinite(speed)
      ? Math.min(VEGETATION_WIND_LIMITS.maxSpeed, Math.max(VEGETATION_WIND_LIMITS.minSpeed, speed))
      : VEGETATION_WIND_DEFAULTS.speed,
    strength: Number.isFinite(strength)
      ? Math.min(VEGETATION_WIND_LIMITS.maxStrength, Math.max(VEGETATION_WIND_LIMITS.minStrength, strength))
      : VEGETATION_WIND_DEFAULTS.strength
  };
}

export function readVegetationWindSettings(object) {
  if (!isVegetationWindObject(object)) return null;
  return normalizeVegetationWindSettings({
    enabled: object.userData?.bl3ndVegetationWindEnabled,
    speed: object.userData?.bl3ndVegetationWindSpeed,
    strength: object.userData?.bl3ndVegetationWindStrength
  });
}

export function setVegetationWindSettings(object, settings = {}) {
  if (!isVegetationWindObject(object)) return false;
  const current = readVegetationWindSettings(object);
  const next = normalizeVegetationWindSettings({ ...current, ...settings });
  object.userData.bl3ndVegetationWindEnabled = next.enabled;
  object.userData.bl3ndVegetationWindSpeed = next.speed;
  object.userData.bl3ndVegetationWindStrength = next.strength;
  return next;
}

export function advanceVegetationWindClockState(state, timestamp, enabled, speed) {
  const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : 0;
  const settings = normalizeVegetationWindSettings({ speed });
  if (!state || !Number.isFinite(Number(state.lastTimestamp)) || !Number.isFinite(Number(state.phaseSeconds))) {
    return { phaseSeconds: 0, lastTimestamp: now, speed: settings.speed };
  }
  const elapsed = Math.max(0, (now - Number(state.lastTimestamp)) / 1000);
  return {
    phaseSeconds: Number(state.phaseSeconds) + (enabled ? elapsed * normalizeVegetationWindSettings({ speed: state.speed }).speed : 0),
    lastTimestamp: now,
    speed: settings.speed
  };
}

function readPositionValues(attribute) {
  const values = attribute?.array;
  if (!values || values.length < 9 || values.length % 3 !== 0) return null;
  for (let index = 0; index < values.length; index++) if (!Number.isFinite(Number(values[index]))) return null;
  return values;
}

function treeFoliageWeights(mesh, positions) {
  const vertexCount = positions.length / 3;
  const weights = new Float32Array(vertexCount);
  const index = mesh.geometry?.getIndex?.()?.array || mesh.geometry?.index?.array;
  const groups = Array.isArray(mesh.geometry?.groups) ? mesh.geometry.groups : [];
  if (!index || !groups.length) return weights;
  let maximumZ = -Infinity;
  for (let vertex = 0; vertex < vertexCount; vertex++) maximumZ = Math.max(maximumZ, positions[vertex * 3 + 2]);
  if (!Number.isFinite(maximumZ) || maximumZ <= 0) return weights;
  for (const group of groups) {
    if (!(Number(group.materialIndex) > 0)) continue;
    const start = Math.max(0, Math.floor(Number(group.start) || 0));
    const end = Math.min(index.length, start + Math.max(0, Math.floor(Number(group.count) || 0)));
    for (let cursor = start; cursor < end; cursor++) {
      const vertex = Number(index[cursor]);
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount) continue;
      const z = positions[vertex * 3 + 2];
      const normalizedHeight = Math.max(0, Math.min(1, z / maximumZ));
      const weight = normalizedHeight <= 0.28 ? 0 : ((normalizedHeight - 0.28) / 0.72) ** 1.35;
      if (weight > weights[vertex]) weights[vertex] = weight;
    }
  }
  return weights;
}

function flowerPetalWeights(mesh, positions) {
  const vertexCount = positions.length / 3;
  const weights = new Float32Array(vertexCount);
  const index = mesh.geometry?.getIndex?.()?.array || mesh.geometry?.index?.array;
  const groups = Array.isArray(mesh.geometry?.groups) ? mesh.geometry.groups : [];
  if (!index || !groups.length) return weights;
  for (const group of groups) {
    if (Number(group.materialIndex) !== 1) continue;
    const start = Math.max(0, Math.floor(Number(group.start) || 0));
    const end = Math.min(index.length, start + Math.max(0, Math.floor(Number(group.count) || 0)));
    for (let cursor = start; cursor < end; cursor++) {
      const vertex = Number(index[cursor]);
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= vertexCount) continue;
      const radial = Math.hypot(positions[vertex * 3], positions[vertex * 3 + 1]);
      const tipWeight = Math.max(0, Math.min(1, (radial - 0.1) / 0.39));
      if (tipWeight > weights[vertex]) weights[vertex] = tipWeight;
    }
  }
  return weights;
}

function grassBladeWeights(positions) {
  const vertexCount = positions.length / 3;
  const weights = new Float32Array(vertexCount);
  let maximumZ = -Infinity;
  for (let vertex = 0; vertex < vertexCount; vertex++) maximumZ = Math.max(maximumZ, positions[vertex * 3 + 2]);
  if (!Number.isFinite(maximumZ) || maximumZ <= 0) return weights;
  for (let vertex = 0; vertex < vertexCount; vertex++) {
    const z = Math.max(0, Math.min(maximumZ, positions[vertex * 3 + 2]));
    const normalizedHeight = z / maximumZ;
    // Pin every root and keep the lowest blade section nearly still.
    weights[vertex] = normalizedHeight <= 0.025 ? 0 : normalizedHeight ** 1.65;
  }
  return weights;
}

/** Capture immutable render positions and foliage-only influence weights once per geometry. */
export function captureVegetationWindBaseline(mesh) {
  if (!isVegetationWindObject(mesh)) return null;
  const geometry = mesh.geometry;
  const positions = geometry?.getAttribute?.('position');
  const values = readPositionValues(positions);
  if (!values) return null;
  const base = new Float32Array(values);
  const type = mesh.userData.bl3ndEnvironmentType;
  const weights = type === 'grass'
    ? grassBladeWeights(base)
    : type === 'flower' ? flowerPetalWeights(mesh, base)
      : treeFoliageWeights(mesh, base);
  let influenced = 0;
  for (const weight of weights) if (weight > 0) influenced++;
  if (!influenced) return null;
  return { positions: base, weights, vertexCount: base.length / 3, influencedVertexCount: influenced };
}

/** Deterministic two-layer gust; only viewport buffers are touched, never HalfEdge source positions. */
export function applyVegetationWind(positionAttribute, baseline, {
  timeSeconds = 0,
  speed = VEGETATION_WIND_DEFAULTS.speed,
  strength = VEGETATION_WIND_DEFAULTS.strength,
  seed = 1,
  kind = 'grass'
} = {}) {
  const values = readPositionValues(positionAttribute?.array ? positionAttribute : { array: positionAttribute });
  const source = baseline?.positions;
  const weights = baseline?.weights;
  if (!values || !source || !weights || values.length !== source.length || weights.length !== values.length / 3) return false;
  const settings = normalizeVegetationWindSettings({ speed, strength });
  const time = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) : 0;
  const phaseSeed = (Number(seed) >>> 0) / 4294967296 * Math.PI * 2;
  const amplitude = settings.strength * (kind === 'tree' ? 0.42 : kind === 'flower' ? 0.72 : 1.35);
  let maximumDisplacement = 0;
  for (let vertex = 0; vertex < weights.length; vertex++) {
    const offset = vertex * 3;
    const x = source[offset], y = source[offset + 1], weight = weights[vertex];
    const spatialPhase = (x * 0.31 + y * 0.23) + phaseSeed;
    const primary = Math.sin(time * 0.92 * settings.speed + spatialPhase);
    const secondary = Math.sin(time * 1.47 * settings.speed - spatialPhase * 0.71 + phaseSeed * 1.8);
    const gust = primary * 0.76 + secondary * 0.24;
    const displacement = amplitude * weight * gust;
    values[offset] = source[offset] + displacement * 0.82;
    values[offset + 1] = source[offset + 1] + displacement * 0.57;
    values[offset + 2] = source[offset + 2];
    maximumDisplacement = Math.max(maximumDisplacement, Math.abs(displacement));
  }
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: weights.length, influencedVertexCount: baseline.influencedVertexCount, maximumDisplacement };
}

export function restoreVegetationWindBaseline(positionAttribute, baseline) {
  const values = readPositionValues(positionAttribute?.array ? positionAttribute : { array: positionAttribute });
  const source = baseline?.positions;
  if (!values || !source || values.length !== source.length) return false;
  values.set(source);
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3 };
}

/** Stable scene order and hard count/vertex budgets keep low-power devices bounded. */
export function selectVegetationWindMeshes(meshes, {
  maxObjects = VEGETATION_WIND_LIMITS.maxObjects,
  vertexBudget = VEGETATION_WIND_LIMITS.vertexBudget
} = {}) {
  if (!Array.isArray(meshes)) return [];
  const objectLimit = Math.max(0, Math.floor(Number(maxObjects) || 0));
  const vertexLimit = Math.max(0, Math.floor(Number(vertexBudget) || 0));
  const selected = [];
  let vertices = 0;
  for (const mesh of meshes) {
    if (!isVegetationWindObject(mesh) || !isObjectHierarchyVisible(mesh) || readVegetationWindSettings(mesh)?.enabled !== true) continue;
    const count = Number(mesh.geometry?.getAttribute?.('position')?.count ?? mesh.geometry?.attributes?.position?.count);
    if (!Number.isInteger(count) || count < 3 || count > vertexLimit || vertices + count > vertexLimit) continue;
    if (selected.length >= objectLimit) break;
    selected.push(mesh);
    vertices += count;
  }
  return selected;
}
