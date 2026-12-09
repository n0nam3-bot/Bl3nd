function validPosition(position) {
  return Array.isArray(position) && position.length >= 3 &&
    position.slice(0, 3).every(value => Number.isFinite(Number(value)))
    ? position.slice(0, 3).slice(0, 3).map(Number)
    : null;
}

function mean(points) {
  if (!Array.isArray(points) || !points.length) return null;
  const sum = [0, 0, 0];
  for (const point of points) {
    const valid = validPosition(point);
    if (!valid) return null;
    for (let axis = 0; axis < 3; axis++) sum[axis] += valid[axis];
  }
  return sum.map(value => value / points.length);
}

function faceAreaCentroid(hem, faceId) {
  const face = hem.faces[faceId];
  if (!Array.isArray(face) || face.length < 3) return null;
  const triangles = hem.triangulateFace?.(faceId) || [];
  if (!triangles.length) return null;
  let totalArea = 0;
  const weighted = [0, 0, 0];
  for (const triangle of triangles) {
    if (!Array.isArray(triangle) || triangle.length !== 3) return null;
    const a = validPosition(hem.positions[triangle[0]]);
    const b = validPosition(hem.positions[triangle[1]]);
    const c = validPosition(hem.positions[triangle[2]]);
    if (!a || !b || !c) return null;
    const ab = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const ac = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [
      ab[1] * ac[2] - ab[2] * ac[1],
      ab[2] * ac[0] - ab[0] * ac[2],
      ab[0] * ac[1] - ab[1] * ac[0]
    ];
    const area = Math.hypot(...cross) * 0.5;
    if (!Number.isFinite(area)) return null;
    if (area <= 1e-14) continue;
    const center = [0, 1, 2].map(axis => (a[axis] + b[axis] + c[axis]) / 3);
    for (let axis = 0; axis < 3; axis++) weighted[axis] += center[axis] * area;
    totalArea += area;
  }
  return totalArea > 1e-14 ? weighted.map(value => value / totalArea) : null;
}

/**
 * Return one local-space center per selected Edit Mode element. Edge centers
 * are midpoints; face centers are area-weighted triangulated centroids, which
 * handles concave polygons more reliably than their vertex-average.
 */
export function getEditSelectionLocalCenters(hem) {
  if (!hem || !Array.isArray(hem.positions) || !Array.isArray(hem.faces)) return null;
  const mode = hem.selectionMode;
  const centers = [];
  if (mode === 'vertex') {
    const ids = [...(hem.vertexSelection || [])].sort((a, b) => a - b);
    if (!ids.length) return null;
    for (const id of ids) {
      const position = validPosition(hem.positions[id]);
      if (!Number.isInteger(id) || id < 0 || !position) return null;
      centers.push(position);
    }
    return centers;
  }
  if (mode === 'edge') {
    const ids = [...(hem.edgeSelection || [])].sort((a, b) => a - b);
    if (!ids.length) return null;
    for (const id of ids) {
      const edge = hem.edges?.[id];
      const a = validPosition(hem.positions[edge?.vertices?.[0]]);
      const b = validPosition(hem.positions[edge?.vertices?.[1]]);
      if (!Number.isInteger(id) || !edge || !a || !b) return null;
      centers.push(a.map((value, axis) => (value + b[axis]) * 0.5));
    }
    return centers;
  }
  if (mode === 'face') {
    const ids = [...(hem.faceSelection || [])].sort((a, b) => a - b);
    if (!ids.length) return null;
    for (const id of ids) {
      if (!Number.isInteger(id) || id < 0 || !hem.faces[id]) return null;
      const center = faceAreaCentroid(hem, id);
      if (!center) return null;
      centers.push(center);
    }
    return centers;
  }
  return null;
}

export function averageSelectionPoints(points) {
  return mean(points);
}
