const AXES = new Set(['x', 'y', 'z']);

/** Convert SVG data attributes into a safe transform-gizmo action. */
export function resolveTransformGizmoHandle(target) {
  const kind = String(target?.dataset?.gizmoHandle || '');
  if (kind === 'free') return { kind: 'free' };
  if (kind === 'axis') {
    const axis = String(target?.dataset?.axis || '').toLowerCase();
    return AXES.has(axis) ? { kind: 'axis', axis } : null;
  }
  if (kind === 'plane') {
    const plane = String(target?.dataset?.plane || '').toLowerCase();
    const normal = ({ xy: 'z', yz: 'x', xz: 'y' })[plane];
    return normal ? { kind: 'plane', plane, axis: normal } : null;
  }
  return null;
}

/** Stable visual group key shared by all of a handle's visible SVG parts. */
export function resolveTransformGizmoVisualKey(handle) {
  if (handle?.kind === 'free') return 'free';
  if (handle?.kind === 'axis' && AXES.has(handle.axis)) return `axis-${handle.axis}`;
  if (handle?.kind === 'plane' && ['xy', 'yz', 'xz'].includes(handle.plane)) return `plane-${handle.plane}`;
  return null;
}

/** Hover is intentionally limited to unpressed mouse/pen input; touch uses press feedback. */
export function isTransformGizmoHoverPointer(event) {
  const pointerType = String(event?.pointerType || '');
  return (pointerType === 'mouse' || pointerType === 'pen') && Number(event?.buttons ?? 0) === 0;
}

/**
 * Keep the full-size SVG overlay transparent to ordinary viewport gestures.
 * Only explicit gizmo handles may receive pointer input.
 */
export function resolveTransformGuidePointerEvents(target) {
  const handle = resolveTransformGizmoHandle(target);
  if (!handle) return 'none';
  return handle.kind === 'axis' ? 'stroke' : 'all';
}

/** Ignore pointer jitter; only a real drag should auto-apply a gizmo transform. */
/** Match a viewport-originated modal drag even if the browser retargets moves. */
/** Claim a fresh primary pointer for a blank-area modal transform drag. */
export function canStartModalTransformPointer(event, activePointerId = null) {
  const pointerId = event?.pointerId;
  if (activePointerId !== null) return false;
  if (!Number.isInteger(pointerId) || pointerId < 0) return false;
  if (event?.button !== 0 || event?.isPrimary === false) return false;
  return true;
}

/**
 * Arbitrate the two modal transform entry paths (blank viewport and SVG gizmo).
 * A second contact must never re-anchor or change the constraint of a live drag.
 */
export function canStartTransformGesture(event, {
  modalPointerId = null,
  gizmoPointerId = null
} = {}) {
  if (modalPointerId !== null || gizmoPointerId !== null) return false;
  return canStartModalTransformPointer(event);
}

export function isTransformPointerOwner(pointerId, event) {
  return Number.isInteger(pointerId) && pointerId >= 0 && Number.isInteger(event?.pointerId) && event.pointerId === pointerId;
}

export function isTransformGizmoDrag(start, current, threshold = 3) {
  const sx = Number(start?.x), sy = Number(start?.y);
  const cx = Number(current?.x), cy = Number(current?.y);
  const limit = Number(threshold);
  if (![sx, sy, cx, cy, limit].every(Number.isFinite) || limit < 0) return false;
  return Math.hypot(cx - sx, cy - sy) >= limit;
}

/**
 * Size invisible SVG hit regions for the active input hardware. Touch-capable
 * devices get larger targets while the visible guide geometry stays identical.
 */
export function resolveTransformGizmoHitTargets({ coarsePointer = false, maxTouchPoints = 0 } = {}) {
  const touchPoints = Number(maxTouchPoints);
  const touchCapable = coarsePointer === true || (Number.isFinite(touchPoints) && touchPoints > 0);
  return touchCapable
    ? { axisStroke: 40, ringStroke: 40, planeStroke: 28, freeRadius: 20 }
    : { axisStroke: 24, ringStroke: 24, planeStroke: 16, freeRadius: 15 };
}


/**
 * Resolve browser events that invalidate an in-progress modal transform drag.
 * Pointer events must match the active owner; lifecycle events interrupt only
 * while a pointer is actually owned, leaving idle modal/numeric workflows alone.
 */
export function resolveTransformGestureInterruption(event, {
  modalPointerId = null,
  gizmoPointerId = null,
  visibilityState = 'visible'
} = {}) {
  const type = String(event?.type || '');
  const activeIds = [...new Set([modalPointerId, gizmoPointerId]
    .filter(pointerId => Number.isInteger(pointerId) && pointerId >= 0))];

  if (type === 'blur' || (type === 'visibilitychange' && visibilityState === 'hidden')) {
    return activeIds.length ? { pointerIds: activeIds, reason: type } : null;
  }

  if (type !== 'pointercancel' && type !== 'lostpointercapture') return null;
  const pointerId = event?.pointerId;
  if (!Number.isInteger(pointerId) || pointerId < 0 || !activeIds.includes(pointerId)) return null;
  return { pointerIds: [pointerId], reason: type };
}
