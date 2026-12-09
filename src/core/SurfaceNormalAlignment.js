const AXIS_VECTORS = Object.freeze({
  x: Object.freeze([1, 0, 0]),
  y: Object.freeze([0, 1, 0]),
  z: Object.freeze([0, 0, 1])
});

/** Return true when a selected mesh is nested under another selected mesh. */
export function hasSelectedAncestor(objects = []) {
  if (!Array.isArray(objects) || objects.length < 2) return false;
  const selected = new Set(objects);
  for (const object of objects) {
    for (let parent = object?.parent; parent; parent = parent.parent) {
      if (selected.has(parent)) return true;
    }
  }
  return false;
}

function finiteVector3(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite)
    ? value.slice(0, 3).map(Number)
    : null;
}

function normalizeVector(value) {
  const point = finiteVector3(value);
  if (!point) return null;
  const length = Math.hypot(...point);
  if (!Number.isFinite(length) || length <= 1e-10) return null;
  return point.map(component => component / length);
}

function normalizeQuaternion(value) {
  if (!Array.isArray(value) || value.length < 4 || !value.slice(0, 4).every(Number.isFinite)) return null;
  const quaternion = value.slice(0, 4).map(Number);
  const length = Math.hypot(...quaternion);
  if (!Number.isFinite(length) || length <= 1e-10) return null;
  return quaternion.map(component => component / length);
}

function rotateVector(vector, quaternion) {
  const [x, y, z, w] = quaternion;
  const [vx, vy, vz] = vector;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx)
  ];
}

function quaternionBetween(from, to) {
  const dot = Math.max(-1, Math.min(1,
    from[0] * to[0] + from[1] * to[1] + from[2] * to[2]
  ));
  if (dot < -0.999999) {
    // A deterministic perpendicular half-turn axis avoids the zero quaternion
    // when the selected local axis points exactly away from the surface normal.
    const perpendicular = Math.abs(from[0]) > Math.abs(from[2])
      ? [-from[1], from[0], 0]
      : [0, -from[2], from[1]];
    const length = Math.hypot(...perpendicular);
    if (length <= 1e-10) return null;
    return perpendicular.map(component => component / length).concat(0);
  }
  const cross = [
    from[1] * to[2] - from[2] * to[1],
    from[2] * to[0] - from[0] * to[2],
    from[0] * to[1] - from[1] * to[0]
  ];
  const quaternion = [...cross, 1 + dot];
  const length = Math.hypot(...quaternion);
  if (!Number.isFinite(length) || length <= 1e-10) return null;
  return quaternion.map(component => component / length);
}

/**
 * Return the shortest world-space rotation that aligns one local object axis
 * with a picked world-space surface normal. Applying the same delta to a
 * selection preserves its relative orientations and keeps heading as stable
 * as possible; callers retain the object origins and scales unchanged.
 */
export function resolveSurfaceNormalAlignment({
  worldQuaternion = [0, 0, 0, 1],
  normal = null,
  localAxis = 'z'
} = {}) {
  const axis = AXIS_VECTORS[localAxis] ? localAxis : null;
  const currentQuaternion = normalizeQuaternion(worldQuaternion);
  const targetNormal = normalizeVector(normal);
  if (!axis || !currentQuaternion || !targetNormal) return null;
  const currentAxis = normalizeVector(rotateVector(AXIS_VECTORS[axis], currentQuaternion));
  if (!currentAxis) return null;
  const deltaQuaternion = quaternionBetween(currentAxis, targetNormal);
  if (!deltaQuaternion || !deltaQuaternion.every(Number.isFinite)) return null;
  return {
    localAxis: axis,
    sourceAxis: currentAxis,
    targetNormal,
    deltaQuaternion
  };
}
