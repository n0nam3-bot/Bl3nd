export const GROUND_COVER_WIND_LIMITS = Object.freeze({
  minStrength: 0,
  maxStrength: 1,
  defaultStrength: 0.35,
  maxLeanRadians: 0.18,
  frameIntervalMs: 50
});

export function normalizeGroundCoverWindStrength(value, fallback = GROUND_COVER_WIND_LIMITS.defaultStrength) {
  const parsed = value === null || value === undefined || value === '' ? NaN : Number(value);
  const fallbackValue = Number.isFinite(Number(fallback)) ? Number(fallback) : GROUND_COVER_WIND_LIMITS.defaultStrength;
  const safe = Number.isFinite(parsed) ? parsed : fallbackValue;
  return Math.round(Math.min(GROUND_COVER_WIND_LIMITS.maxStrength,
    Math.max(GROUND_COVER_WIND_LIMITS.minStrength, safe)) * 100) / 100;
}

/** A stable world-breeze lean for one render-only ground-cover instance. */
export function computeGroundCoverWindAngle({ x = 0, y = 0, index = 0, timeSeconds = 0, strength = GROUND_COVER_WIND_LIMITS.defaultStrength } = {}) {
  const values = [x, y, index, timeSeconds, strength].map(Number);
  if (!values.every(Number.isFinite)) return 0;
  const [worldX, worldY, instanceIndex, time, rawStrength] = values;
  const amount = normalizeGroundCoverWindStrength(rawStrength);
  if (amount <= 0) return 0;
  const primaryPhase = time * 1.35 + worldX * 0.37 + worldY * 0.23 + instanceIndex * 0.91;
  const gustPhase = time * 0.41 + worldX * 0.11 - worldY * 0.13 + instanceIndex * 0.29;
  const wave = Math.sin(primaryPhase) * 0.82 + Math.sin(gustPhase) * 0.18;
  return wave * amount * GROUND_COVER_WIND_LIMITS.maxLeanRadians;
}
