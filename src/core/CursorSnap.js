function finitePoint(value) {
  return Array.isArray(value) && value.length >= 3 &&
    value.slice(0, 3).every(component => Number.isFinite(Number(component)))
    ? value.slice(0, 3).slice(0, 3).map(Number)
    : null;
}

function projectedPoint(project, localPoint) {
  if (typeof project !== 'function') return null;
  const point = project(localPoint);
  if (!point || !Number.isFinite(point.x) || !Number.isFinite(point.y) ||
      (point.z !== undefined && (!Number.isFinite(point.z) || point.z < -1 || point.z > 1)) ||
      (point.w !== undefined && (!Number.isFinite(point.w) || point.w <= 1e-8))) return null;
  return point;
}

function closestPointOnScreenSegment(pointer, a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared > 1e-12
    ? Math.max(0, Math.min(1, ((pointer.x - a.x) * dx + (pointer.y - a.y) * dy) / lengthSquared))
    : 0;
  const x = a.x + dx * t;
  const y = a.y + dy * t;
  return { t, distance: Math.hypot(pointer.x - x, pointer.y - y) };
}

function faceEdgeRecords(hem, faceId, face) {
  const record = hem.faceRecords?.[faceId];
  let current = record?.halfEdge || null;
  if (!current) return [];
  const result = [];
  for (let index = 0; index < face.length; index++) {
    const a = face[index];
    const b = face[(index + 1) % face.length];
    const edge = current?.edge;
    if (edge?.vertices?.includes(a) && edge.vertices.includes(b)) result.push({ edge, a, b });
    current = current?.next || null;
  }
  return result;
}

/**
 * Resolve the nearest editable element around a visible triangle hit.
 * Vertex/edge candidates are restricted to the hit polygon, so hidden rear
 * elements cannot win merely because they project close to the pointer.
 * Face mode deliberately uses the actual ray/surface point.
 */
export function resolveCursorSnapTarget({
  hem,
  faceId,
  selectionMode = 'face',
  hitPoint = null,
  pointer = null,
  project = null,
  maxDistance = 24
} = {}) {
  const localHit = finitePoint(hitPoint);
  if (!hem || !Array.isArray(hem.positions) || !Array.isArray(hem.faces) ||
      !Number.isInteger(faceId) || faceId < 0 || !Array.isArray(hem.faces[faceId])) return null;
  const face = hem.faces[faceId];
  if (face.length < 3 || face.some(id => !Number.isInteger(id) || !finitePoint(hem.positions[id]))) return null;
  if (selectionMode === 'face') {
    return localHit ? { kind: 'face', localPoint: localHit, screenDistance: 0 } : null;
  }
  if (!['vertex', 'edge'].includes(selectionMode) || !pointer ||
      !Number.isFinite(pointer.x) || !Number.isFinite(pointer.y) ||
      !Number.isFinite(maxDistance) || maxDistance < 0) return null;

  let best = null;
  if (selectionMode === 'vertex') {
    for (const vertexId of face) {
      const localPoint = finitePoint(hem.positions[vertexId]);
      const screen = projectedPoint(project, localPoint);
      if (!screen) continue;
      const distance = Math.hypot(pointer.x - screen.x, pointer.y - screen.y);
      if (distance <= maxDistance && (!best || distance < best.screenDistance - 1e-8 ||
          (Math.abs(distance - best.screenDistance) <= 1e-8 && vertexId < best.elementId))) {
        best = { kind: 'vertex', elementId: vertexId, localPoint, screenDistance: distance };
      }
    }
    return best;
  }

  for (const { edge, a, b } of faceEdgeRecords(hem, faceId, face)) {
    const pointA = finitePoint(hem.positions[a]);
    const pointB = finitePoint(hem.positions[b]);
    const screenA = projectedPoint(project, pointA);
    const screenB = projectedPoint(project, pointB);
    if (!pointA || !pointB || !screenA || !screenB) continue;
    const closest = closestPointOnScreenSegment(pointer, screenA, screenB);
    if (closest.distance > maxDistance || (best && closest.distance >= best.screenDistance - 1e-8)) continue;
    // Screen-linear interpolation is not world-linear under perspective.
    // Convert the closest screen parameter back through clip-space W when
    // available; orthographic/standalone projections retain the original t.
    const wa = screenA.w;
    const wb = screenB.w;
    const denominator = Number.isFinite(wa) && Number.isFinite(wb)
      ? (1 - closest.t) * wa + closest.t * wb
      : 0;
    const localT = denominator > 1e-8
      ? (closest.t * wb) / denominator
      : closest.t;
    const localPoint = pointA.map((value, axis) => value + (pointB[axis] - value) * localT);
    best = { kind: 'edge', elementId: edge.id, localPoint, screenDistance: closest.distance };
  }
  return best;
}
