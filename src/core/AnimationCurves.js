export const ANIMATION_INTERPOLATION_MODES = Object.freeze(['CONSTANT', 'LINEAR', 'BEZIER']);
export const DEFAULT_ANIMATION_INTERPOLATION = 'LINEAR';

/** Normalize an outgoing keyframe segment mode. Unknown/legacy values remain linear. */
export function normalizeAnimationInterpolation(value, fallback = DEFAULT_ANIMATION_INTERPOLATION) {
  const candidate = String(value ?? '').trim().toUpperCase();
  if (ANIMATION_INTERPOLATION_MODES.includes(candidate)) return candidate;
  if (fallback === null) return null;
  const safeFallback = String(fallback ?? DEFAULT_ANIMATION_INTERPOLATION).trim().toUpperCase();
  return ANIMATION_INTERPOLATION_MODES.includes(safeFallback) ? safeFallback : DEFAULT_ANIMATION_INTERPOLATION;
}

/**
 * Resolve normalized segment progress. Bezier uses a deterministic auto-handle
 * cubic (smoothstep); Constant holds the outgoing value until the next key.
 */
export function evaluateAnimationInterpolation(mode, progress) {
  const t = Number(progress);
  if (!Number.isFinite(t)) return 0;
  const bounded = Math.max(0, Math.min(1, t));
  switch (normalizeAnimationInterpolation(mode)) {
    case 'CONSTANT': return bounded >= 1 ? 1 : 0;
    case 'BEZIER': return bounded * bounded * (3 - 2 * bounded);
    default: return bounded;
  }
}
