export const GROUND_SURFACE_PAINT_MASK_SIZE = 256;
export const GROUND_SURFACE_PAINT_MASK_PIXELS = GROUND_SURFACE_PAINT_MASK_SIZE * GROUND_SURFACE_PAINT_MASK_SIZE;
export const GROUND_SURFACE_PAINT_MAX_POINTS = 512;
export const GROUND_SURFACE_PAINT_MAX_STAMPS = 8192;
export const GROUND_SURFACE_PAINT_MAX_WORK = 1_500_000;
export const GROUND_SURFACE_PAINT_RADIUS_MIN = 0.15;
export const GROUND_SURFACE_PAINT_RADIUS_MAX = 8;
export const GROUND_SURFACE_PAINT_STRENGTH_MIN = 0.05;
export const GROUND_SURFACE_PAINT_STRENGTH_MAX = 1;

/**
 * A missing mask means full procedural-layer coverage. Stored masks are compact
 * 8-bit coverage fields in Ground-local UV space; 0 hides the generated layer,
 * 255 exposes it. The source terrain and PBR maps are never modified.
 */
export function normalizeGroundSurfacePaintMask(value, { size = GROUND_SURFACE_PAINT_MASK_SIZE } = {}) {
  const count = Math.max(1, Math.min(512, Math.floor(Number(size) || GROUND_SURFACE_PAINT_MASK_SIZE))) ** 2;
  if (value === null || value === undefined) return null;
  let source = value;
  if (source instanceof ArrayBuffer) source = new Uint8Array(source);
  if (!ArrayBuffer.isView(source) && !Array.isArray(source)) return null;
  if (source.length !== count) return null;
  const mask = source instanceof Uint8Array ? new Uint8Array(source) : Uint8Array.from(source, item => {
    const numeric = Number(item);
    return Number.isFinite(numeric) ? Math.max(0, Math.min(255, Math.round(numeric))) : 255;
  });
  return mask;
}

export const GROUND_SURFACE_PAINT_PROFILES = Object.freeze(['natural', 'alpine', 'arid', 'rocky']);

function isFullCoverageMask(mask) {
  if (!mask) return true;
  for (let index = 0; index < mask.length; index++) if (mask[index] !== 255) return false;
  return true;
}

/**
 * Normalize the four independent biome masks. A missing profile means full
 * procedural coverage. Legacy single-mask records are copied to every profile
 * so existing v0.1.217 scenes retain their exact visible result after migration.
 */
export function normalizeGroundSurfacePaintMasks(value, legacyMask = null) {
  const isProfileMap = value && typeof value === 'object' && !Array.isArray(value)
    && !ArrayBuffer.isView(value) && !(value instanceof ArrayBuffer);
  const result = {};
  if (isProfileMap) {
    for (const profile of GROUND_SURFACE_PAINT_PROFILES) {
      const mask = normalizeGroundSurfacePaintMask(value[profile]);
      if (mask && !isFullCoverageMask(mask)) result[profile] = mask;
    }
    return result;
  }
  const legacy = normalizeGroundSurfacePaintMask(legacyMask ?? value);
  if (!legacy || isFullCoverageMask(legacy)) return result;
  for (const profile of GROUND_SURFACE_PAINT_PROFILES) result[profile] = new Uint8Array(legacy);
  return result;
}

export function getGroundSurfacePaintMask(masksValue, profile) {
  const key = String(profile || '').trim().toLowerCase();
  if (!GROUND_SURFACE_PAINT_PROFILES.includes(key)) return null;
  const masks = normalizeGroundSurfacePaintMasks(masksValue);
  return masks[key] || null;
}

/** Return a fresh map with only the requested profile's coverage changed. */
export function setGroundSurfacePaintMask(masksValue, profile, maskValue) {
  const key = String(profile || '').trim().toLowerCase();
  if (!GROUND_SURFACE_PAINT_PROFILES.includes(key)) return null;
  const masks = normalizeGroundSurfacePaintMasks(masksValue);
  const mask = normalizeGroundSurfacePaintMask(maskValue);
  if (!mask || isFullCoverageMask(mask)) delete masks[key];
  else masks[key] = mask;
  return masks;
}

export function serializeGroundSurfacePaintMasks(masksValue) {
  const masks = normalizeGroundSurfacePaintMasks(masksValue);
  return Object.fromEntries(Object.entries(masks).map(([profile, mask]) => [profile, Array.from(mask)]));
}

export function sampleGroundSurfacePaintMask(maskValue, u, v, size = GROUND_SURFACE_PAINT_MASK_SIZE) {
  const mask = maskValue;
  if (!mask) return 1;
  const side = Math.max(1, Math.floor(Number(size) || GROUND_SURFACE_PAINT_MASK_SIZE));
  if (mask.length !== side * side) return 1;
  if (!Number.isFinite(Number(u)) || !Number.isFinite(Number(v))) return 1;
  const x = Math.max(0, Math.min(1, Number(u))) * (side - 1);
  const y = Math.max(0, Math.min(1, Number(v))) * (side - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y);
  const x1 = Math.min(side - 1, x0 + 1), y1 = Math.min(side - 1, y0 + 1);
  const tx = x - x0, ty = y - y0;
  const a = mask[y0 * side + x0] / 255;
  const b = mask[y0 * side + x1] / 255;
  const c = mask[y1 * side + x0] / 255;
  const d = mask[y1 * side + x1] / 255;
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function clamp(value, minimum, maximum, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? Math.max(minimum, Math.min(maximum, numeric)) : fallback;
}

function smoothstep01(value) {
  const t = Math.max(0, Math.min(1, value));
  return t * t * (3 - 2 * t);
}

/** Apply one continuous brush stroke to a private copy of the Ground mask. */
export function applyGroundSurfacePaintStroke(maskValue, points, {
  mode = 'paint', radius = 2, strength = 0.65,
  minX = -10, maxX = 10, minY = -10, maxY = 10,
  size = GROUND_SURFACE_PAINT_MASK_SIZE
} = {}) {
  const side = Math.max(16, Math.min(512, Math.floor(Number(size) || GROUND_SURFACE_PAINT_MASK_SIZE)));
  const input = Array.isArray(points) ? points : [];
  if (!input.length || input.length > GROUND_SURFACE_PAINT_MAX_POINTS) return { changed: false, reason: 'invalid-points', mask: maskValue || null, changedPixels: 0, work: 0 };
  if (mode !== 'paint' && mode !== 'erase') return { changed: false, reason: 'invalid-mode', mask: maskValue || null, changedPixels: 0, work: 0 };
  const left = Number(minX), right = Number(maxX), bottom = Number(minY), top = Number(maxY);
  const spanX = right - left, spanY = top - bottom;
  if (![left, right, bottom, top, spanX, spanY].every(Number.isFinite) || spanX <= 1e-6 || spanY <= 1e-6) {
    return { changed: false, reason: 'invalid-bounds', mask: maskValue || null, changedPixels: 0, work: 0 };
  }
  const brushRadius = clamp(radius, GROUND_SURFACE_PAINT_RADIUS_MIN, GROUND_SURFACE_PAINT_RADIUS_MAX, 2);
  const opacity = clamp(strength, GROUND_SURFACE_PAINT_STRENGTH_MIN, GROUND_SURFACE_PAINT_STRENGTH_MAX, 0.65);
  const samples = [];
  for (const point of input) {
    const u = Number(point?.u), v = Number(point?.v);
    if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
    samples.push({ u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)) });
  }
  if (!samples.length) return { changed: false, reason: 'invalid-points', mask: maskValue || null, changedPixels: 0, work: 0 };

  const normalizedMask = normalizeGroundSurfacePaintMask(maskValue, { size: side });
  const mask = normalizedMask || new Uint8Array(side * side).fill(255);
  const radiusU = brushRadius / spanX;
  const radiusV = brushRadius / spanY;
  const radiusPixelsX = Math.max(1, Math.ceil(radiusU * side));
  const radiusPixelsY = Math.max(1, Math.ceil(radiusV * side));
  const target = mode === 'paint' ? 255 : 0;
  let work = 0;
  let changedPixels = 0;
  const segments = [];
  let totalStamps = 1;
  if (samples.length === 1) segments.push({ previous: samples[0], next: samples[0], steps: 1 });
  else {
    for (let segment = 1; segment < samples.length; segment++) {
      const previous = samples[segment - 1], next = samples[segment];
      const distance = Math.hypot((next.u - previous.u) * spanX, (next.v - previous.v) * spanY);
      const steps = Math.max(1, Math.ceil(distance / (brushRadius * 0.28)));
      totalStamps += steps;
      if (totalStamps > GROUND_SURFACE_PAINT_MAX_STAMPS) {
        return { changed: false, reason: 'stamp-budget', mask: maskValue || null, changedPixels: 0, work: 0 };
      }
      segments.push({ previous, next, steps });
    }
  }

  const stampSpacing = Math.max(1, Math.floor(brushRadius * 0.18 * side / Math.max(spanX, spanY)));
  let lastPixelX = -Infinity, lastPixelY = -Infinity;
  const stamp = point => {
    const centerX = Math.max(0, Math.min(side - 1, Math.round(point.u * (side - 1))));
    const centerY = Math.max(0, Math.min(side - 1, Math.round(point.v * (side - 1))));
    if (Math.hypot(centerX - lastPixelX, centerY - lastPixelY) < stampSpacing) return true;
    lastPixelX = centerX; lastPixelY = centerY;
    const x0 = Math.max(0, centerX - radiusPixelsX), x1 = Math.min(side - 1, centerX + radiusPixelsX);
    const y0 = Math.max(0, centerY - radiusPixelsY), y1 = Math.min(side - 1, centerY + radiusPixelsY);
    const rx = Math.max(1, radiusU * side), ry = Math.max(1, radiusV * side);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        work++;
        if (work > GROUND_SURFACE_PAINT_MAX_WORK) return false;
        const normalizedDistance = Math.hypot((x - centerX) / rx, (y - centerY) / ry);
        if (normalizedDistance >= 1) continue;
        const falloff = 1 - smoothstep01(normalizedDistance);
        const alpha = opacity * falloff;
        if (alpha <= 1e-5) continue;
        const offset = y * side + x;
        const previous = mask[offset];
        const next = Math.round(previous + (target - previous) * alpha);
        if (next !== previous) {
          mask[offset] = next;
          changedPixels++;
        }
      }
    }
    return true;
  };

  for (let segmentIndex = 0; segmentIndex < segments.length; segmentIndex++) {
    const { previous, next, steps } = segments[segmentIndex];
    const startStep = segmentIndex === 0 ? 0 : 1;
    for (let step = startStep; step <= steps; step++) {
      const t = step / steps;
      const point = {
        u: previous.u + (next.u - previous.u) * t,
        v: previous.v + (next.v - previous.v) * t
      };
      if (!stamp(point)) {
        return { changed: false, reason: 'work-budget', mask: maskValue || null, changedPixels: 0, work };
      }
    }
  }
  if (!changedPixels) return { changed: false, reason: 'no-change', mask: maskValue || null, changedPixels: 0, work };
  let isDefault = true;
  for (let index = 0; index < mask.length; index++) {
    if (mask[index] !== 255) { isDefault = false; break; }
  }
  return { changed: true, mask: isDefault ? null : mask, changedPixels, work, mode, radius: brushRadius, strength: opacity };
}
