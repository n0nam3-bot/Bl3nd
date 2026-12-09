const OFFSET_LIMIT = 1e8;
const EPSILON = 1e-12;

export function normalizeTextureSpaceOffset(value) {
  if (!Array.isArray(value) && !ArrayBuffer.isView(value)) return [0, 0, 0];
  return [0, 1, 2].map(axis => {
    const number = Number(value[axis]);
    return Number.isFinite(number) ? Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, number)) : 0;
  });
}

/** Validate HalfEdgeMesh's local [x,y,z] position rows before any origin edit. */
export function hasValidOriginPositions(positions) {
  if (!Array.isArray(positions) || positions.length < 1) return false;
  return positions.every(point => {
    if ((!Array.isArray(point) && !ArrayBuffer.isView(point)) || point.length < 3) return false;
    return [0, 1, 2].every(axis => {
      const value = Number(point[axis]);
      return Number.isFinite(value) && Math.abs(value) <= OFFSET_LIMIT;
    });
  });
}

/** Add the accumulated pre-origin local coordinates back for regenerated UVs. */
export function addTextureSpaceOffset(positions, value) {
  if (!positions || typeof positions.length !== 'number' || positions.length % 3 !== 0) return positions;
  const offset = normalizeTextureSpaceOffset(value);
  if (offset.every(component => Math.abs(component) <= EPSILON)) return positions;
  const result = positions.slice();
  for (let index = 0; index < result.length; index += 3) {
    result[index] += offset[0];
    result[index + 1] += offset[1];
    result[index + 2] += offset[2];
  }
  return result;
}

export function getGeometryBoundsCenter(positions) {
  if (!hasValidOriginPositions(positions)) return null;
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const point of positions) {
    for (let axis = 0; axis < 3; axis++) {
      const value = Number(point[axis]);
      min[axis] = Math.min(min[axis], value);
      max[axis] = Math.max(max[axis], value);
    }
  }
  const center = min.map((value, axis) => value * 0.5 + max[axis] * 0.5);
  return center.every(value => Number.isFinite(value) && Math.abs(value) <= OFFSET_LIMIT) ? center : null;
}

export function getObjectOriginOffset(positions, mode, cursorLocal = null) {
  if (!hasValidOriginPositions(positions)) return null;
  if (mode === 'geometry') return getGeometryBoundsCenter(positions);
  if (mode === 'cursor' && (Array.isArray(cursorLocal) || ArrayBuffer.isView(cursorLocal)) && cursorLocal.length >= 3) {
    const result = [0, 1, 2].map(axis => Number(cursorLocal[axis]));
    return result.every(value => Number.isFinite(value) && Math.abs(value) <= OFFSET_LIMIT) ? result : null;
  }
  return null;
}

export function addOriginOffsets(first, second) {
  const a = normalizeTextureSpaceOffset(first);
  const b = normalizeTextureSpaceOffset(second);
  return a.map((value, axis) => Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, value + b[axis])));
}
