const SCALE_TARGET_MODES = Object.freeze(['off', 'uniform', 'local-x', 'local-y', 'local-z']);
const SCALE_TARGET_ELEMENT_MODES = Object.freeze(['vertex', 'edge', 'edge-midpoint', 'face-center']);

export { SCALE_TARGET_MODES, SCALE_TARGET_ELEMENT_MODES };

export function normalizeScaleTargetMode(value, fallback = 'off') {
  return SCALE_TARGET_MODES.includes(value)
    ? value
    : SCALE_TARGET_MODES.includes(fallback) ? fallback : 'off';
}

/** Normalize the matching source/target geometric element policy. */
export function normalizeScaleTargetElement(value, fallback = 'vertex') {
  return SCALE_TARGET_ELEMENT_MODES.includes(value)
    ? value
    : SCALE_TARGET_ELEMENT_MODES.includes(fallback) ? fallback : 'vertex';
}

function finitePoint(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite)
    ? value.slice(0, 3).map(Number)
    : null;
}

function normalizedAxis(value) {
  const axis = finitePoint(value);
  if (!axis) return null;
  const length = Math.hypot(...axis);
  return Number.isFinite(length) && length > 1e-10
    ? axis.map(component => component / length)
    : null;
}

/**
 * Calculate a positive scale factor that matches a selected source vertex's
 * pivot distance to a visible target vertex's pivot distance. Axis modes match
 * signed distance along one explicitly chosen local axis. This is distance
 * alignment, not a claim that two arbitrary 3D points become coincident.
 */
export function resolveScaleTargetFactor({
  mode = 'off',
  sourceWorldPoint = null,
  targetWorldPoint = null,
  pivotWorldPoint = null,
  axisVector = null,
  minFactor = 0.001,
  maxFactor = 1000
} = {}) {
  const normalizedMode = normalizeScaleTargetMode(mode);
  const source = finitePoint(sourceWorldPoint);
  const target = finitePoint(targetWorldPoint);
  const pivot = finitePoint(pivotWorldPoint);
  const minimum = Number(minFactor);
  const maximum = Number(maxFactor);
  if (normalizedMode === 'off' || !source || !target || !pivot ||
      !Number.isFinite(minimum) || !Number.isFinite(maximum) || minimum <= 0 || maximum < minimum) return null;

  const sourceOffset = source.map((value, axis) => value - pivot[axis]);
  const targetOffset = target.map((value, axis) => value - pivot[axis]);
  let sourceDistance;
  let targetDistance;

  if (normalizedMode === 'uniform') {
    sourceDistance = Math.hypot(...sourceOffset);
    targetDistance = Math.hypot(...targetOffset);
  } else {
    const axis = normalizedAxis(axisVector);
    if (!axis) return null;
    // The caller supplies the active object's normalized local-axis direction.
    // Mode-to-component matching is enforced by the modal and scale operator.
    sourceDistance = sourceOffset[0] * axis[0] + sourceOffset[1] * axis[1] + sourceOffset[2] * axis[2];
    targetDistance = targetOffset[0] * axis[0] + targetOffset[1] * axis[1] + targetOffset[2] * axis[2];
  }

  if (!Number.isFinite(sourceDistance) || !Number.isFinite(targetDistance) ||
      Math.abs(sourceDistance) <= 1e-8 || Math.abs(targetDistance) <= 1e-8 ||
      Math.sign(sourceDistance) !== Math.sign(targetDistance)) return null;
  const factor = targetDistance / sourceDistance;
  if (!Number.isFinite(factor) || factor <= 0 || factor < minimum || factor > maximum) return null;
  return Number(factor.toPrecision(12));
}
