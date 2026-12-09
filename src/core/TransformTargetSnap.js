const MAX_NEAR_TARGETS = 8;
const MAX_CANDIDATE_CHECKS = 12288;

function finitePoint(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite)
    ? value.slice(0, 3)
    : null;
}

function screenPoint(value) {
  if (!value || !Number.isFinite(value.x) || !Number.isFinite(value.y) ||
      (value.z !== undefined && (!Number.isFinite(value.z) || value.z < -1 || value.z > 1)) ||
      (value.w !== undefined && (!Number.isFinite(value.w) || value.w <= 1e-8))) return null;
  return value;
}

function closestPointOnSegment(pointer, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSq = dx * dx + dy * dy;
  const t = lengthSq > 1e-12
    ? Math.max(0, Math.min(1, ((pointer.x - a.x) * dx + (pointer.y - a.y) * dy) / lengthSq))
    : 0;
  const x = a.x + dx * t;
  const y = a.y + dy * t;
  return { t, x, y, distance: Math.hypot(pointer.x - x, pointer.y - y) };
}

function compareTargets(a, b) {
  if (Math.abs(a.screenDistance - b.screenDistance) > 1e-8) return a.screenDistance - b.screenDistance;
  const ownerA = String(a.object?.uuid || a.object?.id || '');
  const ownerB = String(b.object?.uuid || b.object?.id || '');
  if (ownerA !== ownerB) return ownerA.localeCompare(ownerB);
  return (Number(a.elementId) || 0) - (Number(b.elementId) || 0);
}

function retainNearest(targets, candidate) {
  let index = targets.findIndex(item => compareTargets(candidate, item) < 0);
  if (index < 0) index = targets.length;
  if (index >= MAX_NEAR_TARGETS) return;
  targets.splice(index, 0, candidate);
  if (targets.length > MAX_NEAR_TARGETS) targets.pop();
}

/**
 * Resolve a screen-space Move target from a bounded, preprojected viewport cache.
 * Occlusion is delegated to isVisible so the renderer can reject targets hidden
 * behind another visible mesh without changing selection or pointer ownership.
 */
export function resolveTransformTargetSnap({
  mode = 'vertex',
  pointer = null,
  vertices = [],
  edges = [],
  maxDistance = 18,
  isVisible = null,
  maxCandidateChecks = MAX_CANDIDATE_CHECKS
} = {}) {
  if (!['vertex', 'edge'].includes(mode) || !pointer ||
      !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y) ||
      !Number.isFinite(maxDistance) || maxDistance < 0) return null;

  const candidates = [];
  const source = mode === 'edge' ? edges : vertices;
  const limit = Math.max(0, Math.min(MAX_CANDIDATE_CHECKS, Math.floor(Number(maxCandidateChecks) || 0)));
  const count = Math.min(source.length, limit);

  if (mode === 'vertex') {
    for (let index = 0; index < count; index++) {
      const item = source[index];
      const worldPoint = finitePoint(item?.worldPoint);
      const screen = screenPoint(item?.screen);
      if (!worldPoint || !screen) continue;
      const distance = Math.hypot(pointer.x - screen.x, pointer.y - screen.y);
      if (distance > maxDistance) continue;
      retainNearest(candidates, {
        kind: 'vertex', elementId: item.elementId, object: item.object,
        worldPoint, screenPoint: { x: screen.x, y: screen.y }, screenDistance: distance
      });
    }
  } else {
    for (let index = 0; index < count; index++) {
      const item = source[index];
      const pointA = finitePoint(item?.a?.worldPoint);
      const pointB = finitePoint(item?.b?.worldPoint);
      const screenA = screenPoint(item?.a?.screen);
      const screenB = screenPoint(item?.b?.screen);
      if (!pointA || !pointB || !screenA || !screenB) continue;
      const closest = closestPointOnSegment(pointer, screenA, screenB);
      if (closest.distance > maxDistance) continue;

      // Screen-linear interpolation is not world-linear under perspective.
      // Convert through clip W; orthographic candidates use the same t exactly.
      const wa = Number.isFinite(screenA.w) ? screenA.w : 1;
      const wb = Number.isFinite(screenB.w) ? screenB.w : 1;
      const denominator = (1 - closest.t) * wa + closest.t * wb;
      if (!Number.isFinite(denominator) || denominator <= 1e-8) continue;
      const worldT = (closest.t * wb) / denominator;
      const worldPoint = pointA.map((value, axis) => value + (pointB[axis] - value) * worldT);
      retainNearest(candidates, {
        kind: 'edge', elementId: item.elementId, object: item.object,
        worldPoint, screenPoint: { x: closest.x, y: closest.y }, screenDistance: closest.distance
      });
    }
  }

  for (const candidate of candidates) {
    if (typeof isVisible !== 'function' || isVisible(candidate)) return candidate;
  }
  return null;
}

/** Snap a Move delta to one or two orthonormal movement-plane basis vectors. */
export function snapTransformDeltaToGrid(delta, basisU, basisV, step) {
  const point = finitePoint(delta);
  const u = finitePoint(basisU);
  const v = finitePoint(basisV);
  const increment = Number(step);
  if (!point || !u || !v || !Number.isFinite(increment) || increment <= 0) return point;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const quantize = value => {
    const amount = Math.sign(value) * Math.round(Math.abs(value) / increment) * increment;
    return Number(amount.toPrecision(12));
  };
  const amountU = quantize(dot(point, u));
  const amountV = quantize(dot(point, v));
  return [
    u[0] * amountU + v[0] * amountV,
    u[1] * amountU + v[1] * amountV,
    u[2] * amountU + v[2] * amountV
  ].map(value => Number(value.toPrecision(12)));
}
