import { isObjectHierarchyVisible } from './ObjectParenting.js';
export const WATER_DEFAULT_SIZE = 20;
export const WATER_MIN_SIZE = 4;
export const WATER_MAX_SIZE = 200;
export const WATER_CONTACT_OFFSET = 1.01;
export const WATER_MATERIAL_COLOR = 0x247f8a;
export const WATER_WAVE_HEIGHT_LIMIT = 0.04;
export const WATER_WAVE_CENTER_OFFSET = 0.04;
export const WATER_ANIMATION_DEFAULT_ENABLED = true;
export const WATER_ANIMATION_DEFAULT_SPEED = 0.7;
export const WATER_ANIMATION_MIN_SPEED = 0.25;
export const WATER_ANIMATION_MAX_SPEED = 2;
export const WATER_ANIMATION_MAX_SURFACES = 3;
export const WATER_ANIMATION_VERTEX_BUDGET = 8192;
export const WATER_ANIMATION_FRAME_INTERVAL_MS = 50;
export const WATER_ANIMATION_BOUND_PADDING = 0.08;
export const WATER_FOAM_DEFAULT_STRENGTH = 1;
export const WATER_FOAM_MIN_STRENGTH = 0;
export const WATER_FOAM_MAX_STRENGTH = 1;
export const WATER_SHORELINE_FOAM_DEFAULT_STRENGTH = 1;
export const WATER_SHORELINE_FOAM_DEFAULT_WIDTH = 1;
export const WATER_SHORELINE_FOAM_MIN_WIDTH = 0.25;
export const WATER_SHORELINE_FOAM_MAX_WIDTH = 2;
export const WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE = 1;
export const WATER_SHORELINE_FOAM_MIN_PATCH_SCALE = 0.5;
export const WATER_SHORELINE_FOAM_MAX_PATCH_SCALE = 2;
export const WATER_CURRENT_DEFAULT_DIRECTION = 0;
export const WATER_CURRENT_DEFAULT_STRENGTH = 0;
export const WATER_CURRENT_MIN_STRENGTH = 0;
export const WATER_CURRENT_MAX_STRENGTH = 2;
export const WATER_CURRENT_DRIFT_RATE = 0.45;
export const WATER_WAVE_CHOPPINESS_DEFAULT = 0;
export const WATER_WAVE_CHOPPINESS_MIN = 0;
export const WATER_WAVE_CHOPPINESS_MAX = 2;
export const WATER_WAVE_LENGTH_DEFAULT = 1;
export const WATER_WAVE_LENGTH_MIN = 0.5;
export const WATER_WAVE_LENGTH_MAX = 2;
export const WATER_WAVE_PROFILE_SHARPNESS_DEFAULT = 0;
export const WATER_WAVE_PROFILE_SHARPNESS_MIN = 0;
export const WATER_WAVE_PROFILE_SHARPNESS_MAX = 1;
export const WATER_WAVE_DIRECTION_DEFAULT = 0;
export const WATER_WAVE_AMPLITUDE_DEFAULT = 1;
export const WATER_WAVE_AMPLITUDE_MIN = 0;
export const WATER_WAVE_AMPLITUDE_MAX = 2;
export const WATER_WAVE_TURBULENCE_DEFAULT = 0;
export const WATER_WAVE_TURBULENCE_MIN = 0;
export const WATER_WAVE_TURBULENCE_MAX = 1;
export const WATER_WAVE_PHASE_OFFSET_DEFAULT = 0;
export const WATER_WAVE_PHASE_OFFSET_MIN = 0;
export const WATER_WAVE_PHASE_OFFSET_MAX = 360;
export const WATER_SHORELINE_FOAM_MAX = 0.46;
const WATER_SHALLOW_TINT_MULTIPLIERS = Object.freeze([0.88, 1.12, 1.18]);

const smoothStep = (minimum, maximum, value) => {
  const t = Math.max(0, Math.min(1, (value - minimum) / (maximum - minimum)));
  return t * t * (3 - 2 * t);
};

/** Keep the generated wave mesh modest for the mobile half-edge/edit pipeline. */
export function getWaterSurfaceSegments(value = WATER_DEFAULT_SIZE) {
  return Math.max(24, Math.min(48, Math.round(normalizeWaterSize(value) * 0.8)));
}

/** Validate the per-object motion rate; animation remains a local viewport preference. */
export function normalizeWaterWaveSpeed(value, fallback = WATER_ANIMATION_DEFAULT_SPEED) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_ANIMATION_MAX_SPEED, Math.max(WATER_ANIMATION_MIN_SPEED, fallbackNumber))
    : WATER_ANIMATION_DEFAULT_SPEED;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_ANIMATION_MAX_SPEED, Math.max(WATER_ANIMATION_MIN_SPEED, number));
}

/** Advance one object's accumulated wave phase without retroactively changing speed. */
export function advanceWaterAnimationClockState(state, timestamp, enabled, speed) {
  const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : 0;
  const nextSpeed = normalizeWaterWaveSpeed(speed);
  if (!state || !Number.isFinite(Number(state.lastTimestamp)) || !Number.isFinite(Number(state.phaseSeconds))) {
    return { phaseSeconds: 0, lastTimestamp: now, speed: nextSpeed };
  }
  const elapsed = Math.max(0, (now - Number(state.lastTimestamp)) / 1000);
  return {
    phaseSeconds: Number(state.phaseSeconds) + (enabled ? elapsed * normalizeWaterWaveSpeed(state.speed) : 0),
    lastTimestamp: now,
    speed: nextSpeed
  };
}

export function normalizeWaterFoamStrength(value, fallback = WATER_FOAM_DEFAULT_STRENGTH) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_FOAM_MAX_STRENGTH, Math.max(WATER_FOAM_MIN_STRENGTH, fallbackNumber))
    : WATER_FOAM_DEFAULT_STRENGTH;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_FOAM_MAX_STRENGTH, Math.max(WATER_FOAM_MIN_STRENGTH, number));
}

export function normalizeWaterShorelineFoamWidth(value, fallback = WATER_SHORELINE_FOAM_DEFAULT_WIDTH) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_SHORELINE_FOAM_MAX_WIDTH, Math.max(WATER_SHORELINE_FOAM_MIN_WIDTH, fallbackNumber))
    : WATER_SHORELINE_FOAM_DEFAULT_WIDTH;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_SHORELINE_FOAM_MAX_WIDTH, Math.max(WATER_SHORELINE_FOAM_MIN_WIDTH, number));
}

export function normalizeWaterShorelineFoamPatchScale(value, fallback = WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_SHORELINE_FOAM_MAX_PATCH_SCALE, Math.max(WATER_SHORELINE_FOAM_MIN_PATCH_SCALE, fallbackNumber))
    : WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_SHORELINE_FOAM_MAX_PATCH_SCALE, Math.max(WATER_SHORELINE_FOAM_MIN_PATCH_SCALE, number));
}

/** Direction is measured in the Water object's local XY plane: 0° is +X and 90° is +Y. */
export function normalizeWaterCurrentDirection(value, fallback = WATER_CURRENT_DEFAULT_DIRECTION) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(360, Math.max(0, fallbackNumber))
    : WATER_CURRENT_DEFAULT_DIRECTION;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(360, Math.max(0, number));
}

export function normalizeWaterCurrentStrength(value, fallback = WATER_CURRENT_DEFAULT_STRENGTH) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_CURRENT_MAX_STRENGTH, Math.max(WATER_CURRENT_MIN_STRENGTH, fallbackNumber))
    : WATER_CURRENT_DEFAULT_STRENGTH;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_CURRENT_MAX_STRENGTH, Math.max(WATER_CURRENT_MIN_STRENGTH, number));
}

export function normalizeWaterWaveLength(value, fallback = WATER_WAVE_LENGTH_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_LENGTH_MAX, Math.max(WATER_WAVE_LENGTH_MIN, fallbackNumber))
    : WATER_WAVE_LENGTH_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_LENGTH_MAX, Math.max(WATER_WAVE_LENGTH_MIN, number));
}

export function normalizeWaterWaveChoppiness(value, fallback = WATER_WAVE_CHOPPINESS_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_CHOPPINESS_MAX, Math.max(WATER_WAVE_CHOPPINESS_MIN, fallbackNumber))
    : WATER_WAVE_CHOPPINESS_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_CHOPPINESS_MAX, Math.max(WATER_WAVE_CHOPPINESS_MIN, number));
}

export function normalizeWaterWaveProfileSharpness(value, fallback = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_PROFILE_SHARPNESS_MAX, Math.max(WATER_WAVE_PROFILE_SHARPNESS_MIN, fallbackNumber))
    : WATER_WAVE_PROFILE_SHARPNESS_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_PROFILE_SHARPNESS_MAX, Math.max(WATER_WAVE_PROFILE_SHARPNESS_MIN, number));
}

/** Wave pattern orientation in the Water object's local XY plane: 0° is +X, 90° is +Y. */
export function normalizeWaterWaveDirection(value, fallback = WATER_WAVE_DIRECTION_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(360, Math.max(0, fallbackNumber))
    : WATER_WAVE_DIRECTION_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(360, Math.max(0, number));
}

/** Overall animated wave height multiplier; the final profile remains clamped to the safe envelope. */
export function normalizeWaterWaveAmplitude(value, fallback = WATER_WAVE_AMPLITUDE_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_AMPLITUDE_MAX, Math.max(WATER_WAVE_AMPLITUDE_MIN, fallbackNumber))
    : WATER_WAVE_AMPLITUDE_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_AMPLITUDE_MAX, Math.max(WATER_WAVE_AMPLITUDE_MIN, number));
}

/** Irregular secondary wave-field warp; zero preserves the previous profile exactly. */
export function normalizeWaterWaveTurbulence(value, fallback = WATER_WAVE_TURBULENCE_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_TURBULENCE_MAX, Math.max(WATER_WAVE_TURBULENCE_MIN, fallbackNumber))
    : WATER_WAVE_TURBULENCE_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_TURBULENCE_MAX, Math.max(WATER_WAVE_TURBULENCE_MIN, number));
}

/** Shift the initial phase of the animated wave pattern without changing its rate. */
export function normalizeWaterWavePhaseOffset(value, fallback = WATER_WAVE_PHASE_OFFSET_DEFAULT) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_WAVE_PHASE_OFFSET_MAX, Math.max(WATER_WAVE_PHASE_OFFSET_MIN, fallbackNumber))
    : WATER_WAVE_PHASE_OFFSET_DEFAULT;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_WAVE_PHASE_OFFSET_MAX, Math.max(WATER_WAVE_PHASE_OFFSET_MIN, number));
}

/** Build one local-XY orientation and choppiness basis per surface batch, not per vertex. */
function createWaterWaveOrientation(direction) {
  const degrees = normalizeWaterWaveDirection(direction);
  const angle = (degrees === 360 ? 0 : degrees) * Math.PI / 180;
  return { cos: Math.cos(angle), sin: Math.sin(angle) };
}

function createWaterWaveChoppinessSettings(direction, strength) {
  const amount = normalizeWaterWaveChoppiness(strength);
  if (amount <= 0) return null;
  const orientation = createWaterWaveOrientation(direction);
  // Preserve the established behavior: high-frequency choppiness follows Current Direction.
  const directionX = orientation.cos, directionY = orientation.sin;
  return { strength: amount, directionX, directionY, crossX: -directionY, crossY: directionX };
}

/** Deterministic render-only texture drift in Water-local XY units. */
export function getWaterCurrentOffset(timeSeconds = 0, direction = WATER_CURRENT_DEFAULT_DIRECTION, strength = WATER_CURRENT_DEFAULT_STRENGTH) {
  const time = Number(timeSeconds);
  if (!Number.isFinite(time)) return { x: 0, y: 0 };
  const degrees = normalizeWaterCurrentDirection(direction);
  const angle = (degrees === 360 ? 0 : degrees) * Math.PI / 180;
  const distance = Math.max(0, time) * normalizeWaterCurrentStrength(strength) * WATER_CURRENT_DRIFT_RATE;
  return { x: Math.cos(angle) * distance, y: Math.sin(angle) * distance };
}

export function readWaterAnimationSettings(object) {
  if (!isWaterObject(object)) return null;
  return {
    enabled: object.userData?.bl3ndWaterAnimated !== false,
    speed: normalizeWaterWaveSpeed(object.userData?.bl3ndWaterWaveSpeed),
    foamStrength: normalizeWaterFoamStrength(object.userData?.bl3ndWaterFoamStrength),
    shorelineFoamStrength: normalizeWaterFoamStrength(object.userData?.bl3ndWaterShorelineFoamStrength, WATER_SHORELINE_FOAM_DEFAULT_STRENGTH),
    shorelineFoamWidth: normalizeWaterShorelineFoamWidth(object.userData?.bl3ndWaterShorelineFoamWidth, WATER_SHORELINE_FOAM_DEFAULT_WIDTH),
    shorelineFoamPatchScale: normalizeWaterShorelineFoamPatchScale(object.userData?.bl3ndWaterShorelineFoamPatchScale, WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE),
    currentDirection: normalizeWaterCurrentDirection(object.userData?.bl3ndWaterCurrentDirection),
    currentStrength: normalizeWaterCurrentStrength(object.userData?.bl3ndWaterCurrentStrength),
    waveChoppiness: normalizeWaterWaveChoppiness(object.userData?.bl3ndWaterWaveChoppiness),
    waveLength: normalizeWaterWaveLength(object.userData?.bl3ndWaterWaveLength),
    waveProfileSharpness: normalizeWaterWaveProfileSharpness(object.userData?.bl3ndWaterWaveProfileSharpness),
    waveDirection: normalizeWaterWaveDirection(object.userData?.bl3ndWaterWaveDirection),
    waveAmplitude: normalizeWaterWaveAmplitude(object.userData?.bl3ndWaterWaveAmplitude),
    waveTurbulence: normalizeWaterWaveTurbulence(object.userData?.bl3ndWaterWaveTurbulence),
    wavePhaseOffset: normalizeWaterWavePhaseOffset(object.userData?.bl3ndWaterWavePhaseOffset)
  };
}

export function setWaterAnimationSettings(object, settings = {}) {
  if (!isWaterObject(object)) return false;
  const current = readWaterAnimationSettings(object);
  const next = {
    enabled: typeof settings.enabled === 'boolean' ? settings.enabled : current.enabled,
    speed: settings.speed === undefined ? current.speed : normalizeWaterWaveSpeed(settings.speed),
    foamStrength: settings.foamStrength === undefined ? current.foamStrength : normalizeWaterFoamStrength(settings.foamStrength),
    shorelineFoamStrength: settings.shorelineFoamStrength === undefined ? current.shorelineFoamStrength : normalizeWaterFoamStrength(settings.shorelineFoamStrength),
    shorelineFoamWidth: settings.shorelineFoamWidth === undefined ? current.shorelineFoamWidth : normalizeWaterShorelineFoamWidth(settings.shorelineFoamWidth),
    shorelineFoamPatchScale: settings.shorelineFoamPatchScale === undefined ? current.shorelineFoamPatchScale : normalizeWaterShorelineFoamPatchScale(settings.shorelineFoamPatchScale),
    currentDirection: settings.currentDirection === undefined ? current.currentDirection : normalizeWaterCurrentDirection(settings.currentDirection),
    currentStrength: settings.currentStrength === undefined ? current.currentStrength : normalizeWaterCurrentStrength(settings.currentStrength),
    waveChoppiness: settings.waveChoppiness === undefined ? current.waveChoppiness : normalizeWaterWaveChoppiness(settings.waveChoppiness),
    waveLength: settings.waveLength === undefined ? current.waveLength : normalizeWaterWaveLength(settings.waveLength),
    waveProfileSharpness: settings.waveProfileSharpness === undefined ? current.waveProfileSharpness : normalizeWaterWaveProfileSharpness(settings.waveProfileSharpness),
    waveDirection: settings.waveDirection === undefined ? current.waveDirection : normalizeWaterWaveDirection(settings.waveDirection),
    waveAmplitude: settings.waveAmplitude === undefined ? current.waveAmplitude : normalizeWaterWaveAmplitude(settings.waveAmplitude),
    waveTurbulence: settings.waveTurbulence === undefined ? current.waveTurbulence : normalizeWaterWaveTurbulence(settings.waveTurbulence),
    wavePhaseOffset: settings.wavePhaseOffset === undefined ? current.wavePhaseOffset : normalizeWaterWavePhaseOffset(settings.wavePhaseOffset)
  };
  object.userData.bl3ndWaterAnimated = next.enabled;
  object.userData.bl3ndWaterWaveSpeed = next.speed;
  object.userData.bl3ndWaterFoamStrength = next.foamStrength;
  object.userData.bl3ndWaterShorelineFoamStrength = next.shorelineFoamStrength;
  object.userData.bl3ndWaterShorelineFoamWidth = next.shorelineFoamWidth;
  object.userData.bl3ndWaterShorelineFoamPatchScale = next.shorelineFoamPatchScale;
  object.userData.bl3ndWaterCurrentDirection = next.currentDirection;
  object.userData.bl3ndWaterCurrentStrength = next.currentStrength;
  object.userData.bl3ndWaterWaveChoppiness = next.waveChoppiness;
  object.userData.bl3ndWaterWaveLength = next.waveLength;
  object.userData.bl3ndWaterWaveProfileSharpness = next.waveProfileSharpness;
  object.userData.bl3ndWaterWaveDirection = next.waveDirection;
  object.userData.bl3ndWaterWaveAmplitude = next.waveAmplitude;
  object.userData.bl3ndWaterWaveTurbulence = next.waveTurbulence;
  object.userData.bl3ndWaterWavePhaseOffset = next.wavePhaseOffset;
  return next;
}

/** Evaluate the layered profile with a precomputed current offset for frame-batched use. */
function evaluateAnimatedWaterWaveHeightAtOffset(px, py, span, time, current, choppiness = null, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveOrientation = null, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseRadians = 0) {
  const spatialSpan = span * normalizeWaterWaveLength(waveLength);
  const orientation = waveOrientation || createWaterWaveOrientation(WATER_WAVE_DIRECTION_DEFAULT);
  const dx = px - current.x, dy = py - current.y;
  // Rotate the sampled coordinates into the wave-pattern frame. Current advection
  // remains a separate Water-local XY translation and is not rotated by this control.
  const rotatedX = dx * orientation.cos + dy * orientation.sin;
  const rotatedY = -dx * orientation.sin + dy * orientation.cos;
  const u = rotatedX / spatialSpan + 0.5;
  const v = rotatedY / spatialSpan + 0.5;
  const tau = Math.PI * 2;
  const turbulence = waveTurbulence;
  let sampleU = u, sampleV = v;
  if (turbulence > 0) {
    // Two bounded, low-frequency domain-warp fields make the swell irregular
    // without changing its overall amplitude, the time rate or current vector.
    const warpU = Math.sin(tau * (u * 1.37 + v * 0.53) + time * 0.19 + wavePhaseRadians);
    const warpV = Math.cos(tau * (v * 1.21 - u * 0.47) - time * 0.16 + wavePhaseRadians);
    sampleU += (warpU * 0.038 + warpV * 0.012) * turbulence;
    sampleV += (warpV * 0.038 - warpU * 0.012) * turbulence;
  }
  const swell = Math.sin(tau * (sampleU * 2.35 + sampleV * 0.92) - time * 0.42 + wavePhaseRadians) * 0.074;
  const crossWave = Math.cos(tau * (sampleV * 4.55 - sampleU * 1.62) + 0.42 + time * 0.71 + wavePhaseRadians) * 0.033;
  const fineRipple = Math.sin(tau * (sampleU * 7.15 + sampleV * 5.25) + Math.cos(sampleV * tau * 1.15 + time * 0.24 + wavePhaseRadians) * 0.16 - time * 1.23 + wavePhaseRadians) * 0.012;
  const layered = swell + crossWave + fineRipple;
  const baseHeight = layered / 0.119 * WATER_WAVE_HEIGHT_LIMIT;
  let choppyHeight = 0;
  if (choppiness) {
    const along = u * choppiness.directionX + v * choppiness.directionY;
    const across = u * choppiness.crossX + v * choppiness.crossY;
    const phase = tau * (along * 8.4 + across * 2.1) - time * 1.65
      + Math.sin(tau * (across * 3.7) - time * 0.62 + wavePhaseRadians) * 0.2 + wavePhaseRadians;
    const crest = Math.sin(phase);
    const sharpenedCrest = Math.sign(crest) * Math.pow(Math.abs(crest), 0.72);
    const crossRipple = Math.sin(tau * (along * 5.2 - across * 3.1) - time * 1.05 + 0.35 + wavePhaseRadians);
    choppyHeight = (sharpenedCrest * 0.0052 + crossRipple * 0.0018) * choppiness.strength;
  }
  const scaledHeight = (baseHeight + choppyHeight) * waveAmplitude;
  const bounded = Math.max(-WATER_WAVE_HEIGHT_LIMIT, Math.min(WATER_WAVE_HEIGHT_LIMIT, scaledHeight));
  const sharpness = normalizeWaterWaveProfileSharpness(waveProfileSharpness);
  if (sharpness <= 0) return bounded;
  const normalized = bounded / WATER_WAVE_HEIGHT_LIMIT;
  const exponent = 1 + sharpness * 0.75;
  return Math.sign(normalized) * Math.pow(Math.abs(normalized), exponent) * WATER_WAVE_HEIGHT_LIMIT;
}

/** Deterministic layered waves. At zero choppiness this retains the previous profile exactly. */
export function evaluateAnimatedWaterWaveHeight(x, y, size = WATER_DEFAULT_SIZE, timeSeconds = 0, speed = 1, currentDirection = WATER_CURRENT_DEFAULT_DIRECTION, currentStrength = WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness = WATER_WAVE_CHOPPINESS_DEFAULT, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection = WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset = WATER_WAVE_PHASE_OFFSET_DEFAULT) {
  const px = Number(x), py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return 0;
  const span = normalizeWaterSize(size);
  const time = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) * normalizeWaterWaveSpeed(speed, 1) : 0;
  const current = getWaterCurrentOffset(time, currentDirection, currentStrength);
  const orientation = createWaterWaveOrientation(waveDirection);
  const choppiness = createWaterWaveChoppinessSettings(currentDirection, waveChoppiness);
  const amplitude = normalizeWaterWaveAmplitude(waveAmplitude);
  const turbulence = normalizeWaterWaveTurbulence(waveTurbulence);
  const phaseDegrees = normalizeWaterWavePhaseOffset(wavePhaseOffset);
  const phaseRadians = (phaseDegrees === 360 ? 0 : phaseDegrees) * Math.PI / 180;
  return evaluateAnimatedWaterWaveHeightAtOffset(px, py, span, time, current, choppiness, waveLength, waveProfileSharpness, orientation, amplitude, turbulence, phaseRadians);
}

function evaluateAnimatedWaterFoamAtOffset(px, py, span, time, current, choppiness = null, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveOrientation = null, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseRadians = 0) {
  const orientation = waveOrientation || createWaterWaveOrientation(WATER_WAVE_DIRECTION_DEFAULT);
  const center = evaluateAnimatedWaterWaveHeightAtOffset(px, py, span, time, current, choppiness, waveLength, waveProfileSharpness, orientation, waveAmplitude, waveTurbulence, wavePhaseRadians);
  const normalizedCrest = (center / WATER_WAVE_HEIGHT_LIMIT + 1) * 0.5;
  const crest = smoothStep(0.63, 0.94, normalizedCrest);
  const spatialSpan = span * normalizeWaterWaveLength(waveLength);
  const dx = px - current.x, dy = py - current.y;
  const u = (dx * orientation.cos + dy * orientation.sin) / spatialSpan + 0.5;
  const v = (-dx * orientation.sin + dy * orientation.cos) / spatialSpan + 0.5;
  const turbulence = waveTurbulence;
  let sampleU = u, sampleV = v;
  if (turbulence > 0) {
    const warpU = Math.sin(Math.PI * 2 * (u * 1.37 + v * 0.53) + time * 0.19);
    const warpV = Math.cos(Math.PI * 2 * (v * 1.21 - u * 0.47) - time * 0.16);
    sampleU += (warpU * 0.038 + warpV * 0.012) * turbulence;
    sampleV += (warpV * 0.038 - warpU * 0.012) * turbulence;
  }
  const grainA = Math.sin(Math.PI * 2 * (sampleU * 8.3 + sampleV * 3.7) - time * 0.94 + wavePhaseRadians);
  const grainB = Math.cos(Math.PI * 2 * (sampleV * 6.1 - sampleU * 2.9) + time * 0.71 + wavePhaseRadians);
  const breakup = smoothStep(0.12, 0.82, 0.5 + (grainA + grainB) * 0.25);
  return Math.max(0, Math.min(0.58, crest * breakup * 0.58));
}

/** Subtle crest foam is a render-only color multiplier; source material colors stay untouched. */
export function evaluateAnimatedWaterFoam(x, y, size = WATER_DEFAULT_SIZE, timeSeconds = 0, speed = 1, currentDirection = WATER_CURRENT_DEFAULT_DIRECTION, currentStrength = WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness = WATER_WAVE_CHOPPINESS_DEFAULT, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection = WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset = WATER_WAVE_PHASE_OFFSET_DEFAULT) {
  const px = Number(x), py = Number(y);
  if (!Number.isFinite(px) || !Number.isFinite(py)) return 0;
  const span = normalizeWaterSize(size);
  const time = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) * normalizeWaterWaveSpeed(speed, 1) : 0;
  const current = getWaterCurrentOffset(time, currentDirection, currentStrength);
  const orientation = createWaterWaveOrientation(waveDirection);
  const choppiness = createWaterWaveChoppinessSettings(currentDirection, waveChoppiness);
  const amplitude = normalizeWaterWaveAmplitude(waveAmplitude);
  const turbulence = normalizeWaterWaveTurbulence(waveTurbulence);
  const phaseDegrees = normalizeWaterWavePhaseOffset(wavePhaseOffset);
  const phaseRadians = (phaseDegrees === 360 ? 0 : phaseDegrees) * Math.PI / 180;
  return evaluateAnimatedWaterFoamAtOffset(px, py, span, time, current, choppiness, waveLength, waveProfileSharpness, orientation, amplitude, turbulence, phaseRadians);
}

/** Capture an optional render-only color multiplier so Edit Mode/export can restore it exactly. */
export function captureWaterSurfaceBaseColors(colorAttribute) {
  const values = colorAttribute?.array || colorAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  const colors = new Float32Array(values.length);
  for (let index = 0; index < values.length; index++) {
    const value = Number(values[index]);
    if (!Number.isFinite(value)) return false;
    colors[index] = value;
  }
  return colors;
}

/** Restore the original neutral/custom vertex-color multiplier exactly. */
export function restoreWaterSurfaceBaseColors(colorAttribute, baseColors) {
  const values = colorAttribute?.array || colorAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0
      || !baseColors || baseColors.length !== values.length) return false;
  for (let index = 0; index < values.length; index++) {
    if (!Number.isFinite(Number(values[index])) || !Number.isFinite(Number(baseColors[index]))) return false;
  }
  for (let index = 0; index < values.length; index++) values[index] = baseColors[index];
  if (colorAttribute?.array) colorAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3 };
}

/** Blend each vertex's material multiplier toward white at moving wave crests. */
export function applyAnimatedWaterFoamColors(positionAttribute, colorAttribute, size = WATER_DEFAULT_SIZE, timeSeconds = 0, speed = 1, baseColors = null, materialColor = [1, 1, 1], foamStrength = WATER_FOAM_DEFAULT_STRENGTH, shorelineFoam = null, shorelineFoamStrength = WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, currentDirection = WATER_CURRENT_DEFAULT_DIRECTION, currentStrength = WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness = WATER_WAVE_CHOPPINESS_DEFAULT, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection = WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset = WATER_WAVE_PHASE_OFFSET_DEFAULT, shallowTintSamples = null) {
  const positions = positionAttribute?.array || positionAttribute;
  const colors = colorAttribute?.array || colorAttribute;
  if (!positions || typeof positions.length !== 'number' || positions.length < 9 || positions.length % 3 !== 0
      || !colors || typeof colors.length !== 'number' || colors.length !== positions.length) return false;
  const sourceColors = baseColors || colors;
  if (!sourceColors || sourceColors.length !== colors.length) return false;
  const baseMaterial = Array.isArray(materialColor) || ArrayBuffer.isView(materialColor)
    ? materialColor : [materialColor?.r, materialColor?.g, materialColor?.b];
  if (baseMaterial.length < 3) return false;
  const material = [Number(baseMaterial[0]), Number(baseMaterial[1]), Number(baseMaterial[2])];
  if (material.some(value => !Number.isFinite(value) || value < 0)) return false;
  for (let index = 0; index < positions.length; index++) {
    if (!Number.isFinite(Number(positions[index])) || !Number.isFinite(Number(sourceColors[index]))) return false;
  }
  for (const value of [size, timeSeconds, speed]) if (!Number.isFinite(Number(value))) return false;
  const safeMaterial = material.map(value => Math.max(0.0001, value));
  if (shorelineFoam && (typeof shorelineFoam.length !== 'number' || shorelineFoam.length !== positions.length / 3)) return false;
  if (shorelineFoam) for (let index = 0; index < shorelineFoam.length; index++) {
    if (!Number.isFinite(Number(shorelineFoam[index]))) return false;
  }
  if (shallowTintSamples && (typeof shallowTintSamples.length !== 'number' || shallowTintSamples.length !== positions.length / 3)) return false;
  if (shallowTintSamples) for (let index = 0; index < shallowTintSamples.length; index++) {
    const value = Number(shallowTintSamples[index]);
    if (!Number.isFinite(value) || value < 0 || value > 1) return false;
  }
  const safeFoamStrength = normalizeWaterFoamStrength(foamStrength);
  const safeShorelineFoamStrength = normalizeWaterFoamStrength(shorelineFoamStrength, WATER_SHORELINE_FOAM_DEFAULT_STRENGTH);
  const safeCurrentDirection = normalizeWaterCurrentDirection(currentDirection);
  const safeCurrentStrength = normalizeWaterCurrentStrength(currentStrength);
  const span = normalizeWaterSize(size);
  const phase = Number(timeSeconds);
  const waveSpeed = normalizeWaterWaveSpeed(speed, 1);
  const animationTime = phase * waveSpeed;
  const currentOffset = getWaterCurrentOffset(animationTime, safeCurrentDirection, safeCurrentStrength);
  const safeWaveDirection = normalizeWaterWaveDirection(waveDirection);
  const safeWaveAmplitude = normalizeWaterWaveAmplitude(waveAmplitude);
  const safeWaveTurbulence = normalizeWaterWaveTurbulence(waveTurbulence);
  const phaseDegrees = normalizeWaterWavePhaseOffset(wavePhaseOffset);
  const wavePhaseRadians = (phaseDegrees === 360 ? 0 : phaseDegrees) * Math.PI / 180;
  const waveOrientation = createWaterWaveOrientation(safeWaveDirection);
  const choppiness = createWaterWaveChoppinessSettings(safeCurrentDirection, waveChoppiness);
  let maximumFoam = 0;
  let maximumShallowTint = 0;
  for (let index = 0; index < positions.length; index += 3) {
    const crestFoam = evaluateAnimatedWaterFoamAtOffset(positions[index], positions[index + 1], span, animationTime, currentOffset, choppiness, waveLength, waveProfileSharpness, waveOrientation, safeWaveAmplitude, safeWaveTurbulence, wavePhaseRadians);
    const shoreFoam = shorelineFoam ? Math.max(0, Math.min(WATER_SHORELINE_FOAM_MAX, Number(shorelineFoam[index / 3]))) : 0;
    const foam = Math.max(crestFoam * safeFoamStrength, shoreFoam * safeShorelineFoamStrength);
    const tint = shallowTintSamples ? Math.max(0, Math.min(1, Number(shallowTintSamples[index / 3]))) : 0;
    maximumFoam = Math.max(maximumFoam, foam);
    maximumShallowTint = Math.max(maximumShallowTint, tint);
    // A restrained linear-space cyan bias makes shallow near-shore water lighter
    // and clearer. It is applied from the immutable baseline every frame.
    for (let channel = 0; channel < 3; channel++) {
      const source = sourceColors[index + channel];
      const shadedSource = source * (1 + (WATER_SHALLOW_TINT_MULTIPLIERS[channel] - 1) * tint);
      // Material colors are linear; multiply by the inverse baseline to approach white exactly.
      const whiteMultiplier = 1 / safeMaterial[channel];
      colors[index + channel] = shadedSource + foam * (whiteMultiplier - shadedSource);
    }
  }
  if (colorAttribute?.array) colorAttribute.needsUpdate = true;
  return { vertexCount: positions.length / 3, maximumFoam, maximumShallowTint };
}

/** Backwards-compatible static profile used when creating/editing the source mesh. */
export function evaluateWaterWaveHeight(x, y, size = WATER_DEFAULT_SIZE) {
  return evaluateAnimatedWaterWaveHeight(x, y, size, 0, 1);
}

/** Update only local Z. The validated height envelope preserves Ground clearance. */
export function applyAnimatedWaterWaveDisplacement(positionAttribute, size = WATER_DEFAULT_SIZE, timeSeconds = 0, speed = 1, currentDirection = WATER_CURRENT_DEFAULT_DIRECTION, currentStrength = WATER_CURRENT_DEFAULT_STRENGTH, waveChoppiness = WATER_WAVE_CHOPPINESS_DEFAULT, waveLength = WATER_WAVE_LENGTH_DEFAULT, waveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, waveDirection = WATER_WAVE_DIRECTION_DEFAULT, waveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT, waveTurbulence = WATER_WAVE_TURBULENCE_DEFAULT, wavePhaseOffset = WATER_WAVE_PHASE_OFFSET_DEFAULT) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  for (let index = 0; index < values.length; index++) {
    if (!Number.isFinite(Number(values[index]))) return false;
  }
  const span = normalizeWaterSize(size);
  const animationSpeed = normalizeWaterWaveSpeed(speed, 1);
  const time = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) * animationSpeed : 0;
  const currentOffset = getWaterCurrentOffset(time, currentDirection, currentStrength);
  const waveOrientation = createWaterWaveOrientation(waveDirection);
  const choppiness = createWaterWaveChoppinessSettings(currentDirection, waveChoppiness);
  const safeWaveAmplitude = normalizeWaterWaveAmplitude(waveAmplitude);
  const safeWaveTurbulence = normalizeWaterWaveTurbulence(waveTurbulence);
  const phaseDegrees = normalizeWaterWavePhaseOffset(wavePhaseOffset);
  const wavePhaseRadians = (phaseDegrees === 360 ? 0 : phaseDegrees) * Math.PI / 180;
  let minimum = Infinity, maximum = -Infinity;
  for (let index = 0; index < values.length; index += 3) {
    const displacement = evaluateAnimatedWaterWaveHeightAtOffset(values[index], values[index + 1], span, time, currentOffset, choppiness, waveLength, waveProfileSharpness, waveOrientation, safeWaveAmplitude, safeWaveTurbulence, wavePhaseRadians);
    values[index + 2] = displacement;
    minimum = Math.min(minimum, displacement);
    maximum = Math.max(maximum, displacement);
  }
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3, minimumDisplacement: minimum, maximumDisplacement: maximum };
}

/** Capture the exact saved local Z profile before the viewport deforms a Water mesh. */
export function captureWaterSurfaceBaseHeights(positionAttribute) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  for (let index = 0; index < values.length; index++) if (!Number.isFinite(Number(values[index]))) return false;
  const heights = new Float32Array(values.length / 3);
  for (let index = 0; index < heights.length; index++) heights[index] = values[index * 3 + 2];
  return heights;
}

/** Restore the captured source-mesh Z profile without changing XY or topology. */
export function restoreWaterSurfaceBaseHeights(positionAttribute, baseHeights) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0
      || !baseHeights || baseHeights.length !== values.length / 3) return false;
  for (let index = 0; index < values.length; index++) if (!Number.isFinite(Number(values[index]))) return false;
  for (let index = 0; index < baseHeights.length; index++) if (!Number.isFinite(Number(baseHeights[index]))) return false;
  for (let index = 0; index < baseHeights.length; index++) values[index * 3 + 2] = baseHeights[index];
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: baseHeights.length };
}

/** Deterministic scene-order work selection prevents unbounded per-frame geometry work. */
export function selectAnimatedWaterMeshes(meshes, {
  maxSurfaces = WATER_ANIMATION_MAX_SURFACES,
  vertexBudget = WATER_ANIMATION_VERTEX_BUDGET
} = {}) {
  if (!Array.isArray(meshes)) return [];
  const surfaceLimit = Math.max(0, Math.floor(Number(maxSurfaces) || 0));
  const vertexLimit = Math.max(0, Math.floor(Number(vertexBudget) || 0));
  const selected = [];
  let vertices = 0;
  for (const mesh of meshes) {
    if (!isWaterObject(mesh) || !isObjectHierarchyVisible(mesh) || readWaterAnimationSettings(mesh)?.enabled !== true) continue;
    const count = Number(mesh.geometry?.getAttribute?.('position')?.count ?? mesh.geometry?.attributes?.position?.count);
    if (!Number.isInteger(count) || count < 3 || count > vertexLimit || vertices + count > vertexLimit) continue;
    if (selected.length >= surfaceLimit) break;
    selected.push(mesh);
    vertices += count;
  }
  return selected;
}

/** Apply wave relief to a new PlaneGeometry position attribute without changing XY. */
export function applyWaterWaveDisplacement(positionAttribute, size = WATER_DEFAULT_SIZE) {
  const values = positionAttribute?.array || positionAttribute;
  if (!values || typeof values.length !== 'number' || values.length < 9 || values.length % 3 !== 0) return false;
  for (let index = 0; index < values.length; index++) {
    if (!Number.isFinite(Number(values[index]))) return false;
  }
  const span = normalizeWaterSize(size);
  let minimum = Infinity, maximum = -Infinity;
  for (let index = 0; index < values.length; index += 3) {
    const displacement = evaluateWaterWaveHeight(values[index], values[index + 1], span);
    values[index + 2] += displacement;
    minimum = Math.min(minimum, displacement);
    maximum = Math.max(maximum, displacement);
  }
  if (positionAttribute?.array) positionAttribute.needsUpdate = true;
  return { vertexCount: values.length / 3, minimumDisplacement: minimum, maximumDisplacement: maximum };
}

export function normalizeWaterSize(value, fallback = WATER_DEFAULT_SIZE) {
  const fallbackNumber = Number(fallback);
  const safeFallback = Number.isFinite(fallbackNumber)
    ? Math.min(WATER_MAX_SIZE, Math.max(WATER_MIN_SIZE, fallbackNumber))
    : WATER_DEFAULT_SIZE;
  const number = Number(value);
  if (!Number.isFinite(number)) return safeFallback;
  return Math.min(WATER_MAX_SIZE, Math.max(WATER_MIN_SIZE, number));
}

export function getWaterPlacement(cursor = [0, 0, 0]) {
  const point = Array.isArray(cursor) ? cursor : [cursor?.x, cursor?.y, cursor?.z];
  const finite = (value, fallback = 0) => Number.isFinite(Number(value)) ? Number(value) : fallback;
  return [finite(point[0]), finite(point[1]), finite(point[2]) - WATER_CONTACT_OFFSET + WATER_WAVE_CENTER_OFFSET];
}

export function isWaterObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'water';
}

function measureWaterSize(object) {
  if (!isWaterObject(object)) return 0;
  const base = Number(object.userData?.bl3ndWaterBaseSize);
  const baseSize = Number.isFinite(base) && base > 0 ? base : WATER_DEFAULT_SIZE;
  const scaleX = Math.abs(Number(object.scale?.x));
  const scaleY = Math.abs(Number(object.scale?.y));
  const meanScale = (Number.isFinite(scaleX) ? scaleX : 1) + (Number.isFinite(scaleY) ? scaleY : 1);
  return baseSize * meanScale / 2;
}

export function readWaterSize(object) {
  const measured = measureWaterSize(object);
  return measured > 0 ? normalizeWaterSize(measured) : WATER_DEFAULT_SIZE;
}

/** Resize only the local XY footprint; preserve signs, Z scale and existing XY aspect ratio. */
export function resizeWaterObject(object, requestedSize) {
  if (!isWaterObject(object)) return false;
  const target = normalizeWaterSize(requestedSize);
  const current = measureWaterSize(object);
  if (!Number.isFinite(current) || current <= 1e-6) {
    const base = Number(object.userData?.bl3ndWaterBaseSize) || WATER_DEFAULT_SIZE;
    const ratio = target / base;
    object.scale.x = (Number(object.scale?.x) < 0 ? -1 : 1) * ratio;
    object.scale.y = (Number(object.scale?.y) < 0 ? -1 : 1) * ratio;
  } else {
    const ratio = target / current;
    object.scale.x *= ratio;
    object.scale.y *= ratio;
  }
  object.updateMatrixWorld?.(true);
  return { size: target };
}
