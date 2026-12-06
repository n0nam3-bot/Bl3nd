const finite = value => Number.isFinite(Number(value));
const quantize = value => Math.round(Number(value) * 1e6);

function endpointKey(position, uv) {
  if (!position || !uv || !position.every(finite) || !uv.every(finite)) return null;
  return `${position.map(quantize).join(',')}|${uv.map(quantize).join(',')}`;
}

function edgeKey(first, second) {
  return first < second ? `${first}~${second}` : `${second}~${first}`;
}

/**
 * Validate a UV chart and return only its true boundary edges. A chart-local
 * edge incidence of two is an internal triangle edge; one is a boundary edge.
 * Position plus UV identity keeps split UV seams separate and welded internal
 * triangulation edges joined. The input arrays are never mutated.
 */
export function getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles = 25000 } = {}) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array;
  const indices = index?.array || index;
  const maximum = Number(maxTriangles);
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 2 !== 0 || !positions || position.itemSize !== 3
    || positions.length % 3 !== 0 || !indices || indices.length % 3 !== 0
    || cornerUVs.length !== indices.length * 2
    || !Array.isArray(island?.triangleIndices) || !island.triangleIndices.length
    || !Number.isInteger(maximum) || maximum < 1 || island.triangleIndices.length > maximum
    || !Array.isArray(island?.cornerIndices) || !island.cornerIndices.length) return null;

  const cornerCount = indices.length;
  const triangleSet = new Set(island.triangleIndices);
  if (triangleSet.size !== island.triangleIndices.length
    || island.triangleIndices.some(triangle => !Number.isInteger(triangle) || triangle < 0 || triangle >= cornerCount / 3)) return null;
  const expectedCorners = new Set(island.triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]));
  const suppliedCorners = new Set(island.cornerIndices);
  if (suppliedCorners.size !== island.cornerIndices.length || suppliedCorners.size !== expectedCorners.size
    || [...expectedCorners].some(corner => !suppliedCorners.has(corner))) return null;
  const bounds = [island.minU, island.maxU, island.minV, island.maxV].map(Number);
  if (bounds.some(value => !Number.isFinite(value)) || bounds[1] < bounds[0] || bounds[3] < bounds[2]) return null;

  const edges = new Map();
  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const vertices = [0, 1, 2].map(offset => Number(indices[base + offset]));
    if (vertices.some(vertex => !Number.isInteger(vertex) || vertex < 0 || vertex >= positions.length / 3)) return null;
    const keys = vertices.map((vertex, corner) => {
      const p = [positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]];
      const uv = [Number(cornerUVs[(base + corner) * 2]), Number(cornerUVs[(base + corner) * 2 + 1])];
      if (uv.some(value => !Number.isFinite(value) || Math.abs(value) > 16)) return null;
      return endpointKey(p, uv);
    });
    if (keys.some(key => key === null)) return null;
    for (let edge = 0; edge < 3; edge++) {
      const next = (edge + 1) % 3;
      const key = edgeKey(keys[edge], keys[next]);
      const record = edges.get(key);
      if (record) record.count++;
      else {
        const firstCorner = base + edge, secondCorner = base + next;
        const firstU = Number(cornerUVs[firstCorner * 2]);
        const firstV = Number(cornerUVs[firstCorner * 2 + 1]);
        const secondU = Number(cornerUVs[secondCorner * 2]);
        const secondV = Number(cornerUVs[secondCorner * 2 + 1]);
        const du = secondU - firstU, dv = secondV - firstV;
        edges.set(key, {
          count: 1,
          firstCorner,
          secondCorner,
          firstU,
          firstV,
          secondU,
          secondV,
          du,
          dv,
          lengthSquared: du * du + dv * dv
        });
      }
    }
  }

  const boundary = [];
  for (const edge of edges.values()) {
    if (edge.count > 2) return null;
    if (edge.count !== 1) continue;
    if (!Number.isFinite(edge.lengthSquared) || edge.lengthSquared <= 1e-14) continue;
    boundary.push(edge);
  }
  return boundary.length ? boundary : null;
}

/** Find the closest true chart-boundary edge to a 0–1 UV point. */
export function findUVIslandBoundaryEdgeAtPoint(cornerUVs, geometry, island, point, {
  tileSize = 176,
  radius = 12,
  maxTriangles = 25000
} = {}) {
  const u = Number(point?.u), v = Number(point?.v);
  const size = Number(tileSize), limit = Number(radius);
  if (![u, v, size, limit].every(Number.isFinite) || size <= 0 || limit < 0) return null;
  const edges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  if (!edges) return null;
  const limitSquared = limit * limit;
  let best = null;
  for (const edge of edges) {
    const ax = edge.firstU * size, ay = edge.firstV * size;
    const bx = edge.secondU * size, by = edge.secondV * size;
    const px = u * size, py = v * size;
    const dx = bx - ax, dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared > 1e-12
      ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
      : 0;
    const closestX = ax + dx * t, closestY = ay + dy * t;
    const offsetX = px - closestX, offsetY = py - closestY;
    const distanceSquared = offsetX * offsetX + offsetY * offsetY;
    if (distanceSquared > limitSquared || (best && distanceSquared >= best.distanceSquared)) continue;
    best = {
      firstCorner: edge.firstCorner,
      secondCorner: edge.secondCorner,
      distancePixels: Math.sqrt(distanceSquared),
      distanceSquared
    };
  }
  return best;
}

/**
 * Rotate one UV chart so a selected true boundary edge is horizontal. When no
 * edge is supplied, use the longest actual boundary edge for the legacy action.
 * The chart rotates rigidly around its bounds center; scale and shape are fixed.
 */
export function alignUVIslandToBoundaryEdge(cornerUVs, geometry, island, boundaryEdgeCorners = null, { maxTriangles = 25000 } = {}) {
  const edges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  if (!edges) return null;
  let selected = null;
  if (boundaryEdgeCorners === null) {
    for (const edge of edges) {
      if (!selected || edge.lengthSquared > selected.lengthSquared + 1e-12) selected = edge;
    }
  } else {
    if (!Array.isArray(boundaryEdgeCorners) || boundaryEdgeCorners.length !== 2
      || !boundaryEdgeCorners.every(Number.isInteger) || boundaryEdgeCorners[0] === boundaryEdgeCorners[1]) return null;
    selected = edges.find(edge =>
      (edge.firstCorner === boundaryEdgeCorners[0] && edge.secondCorner === boundaryEdgeCorners[1])
      || (edge.firstCorner === boundaryEdgeCorners[1] && edge.secondCorner === boundaryEdgeCorners[0])
    ) || null;
  }
  if (!selected) return null;

  const centerU = (Number(island.minU) + Number(island.maxU)) * 0.5;
  const centerV = (Number(island.minV) + Number(island.maxV)) * 0.5;
  if (!Number.isFinite(centerU) || !Number.isFinite(centerV)) return null;
  const angle = -Math.atan2(selected.dv, selected.du);
  if (!Number.isFinite(angle)) return null;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const output = new Float32Array(cornerUVs);
  for (const corner of island.cornerIndices) {
    const u = Number(cornerUVs[corner * 2]) - centerU;
    const v = Number(cornerUVs[corner * 2 + 1]) - centerV;
    const nextU = centerU + cosine * u - sine * v;
    const nextV = centerV + sine * u + cosine * v;
    if (!Number.isFinite(nextU) || !Number.isFinite(nextV) || Math.abs(nextU) > 16 || Math.abs(nextV) > 16) return null;
    output[corner * 2] = nextU;
    output[corner * 2 + 1] = nextV;
  }
  return {
    cornerUVs: output,
    rotationDegrees: angle * 180 / Math.PI,
    edgeLength: Math.sqrt(selected.lengthSquared),
    boundaryEdgeCorners: [selected.firstCorner, selected.secondCorner]
  };
}

export function alignUVIslandToLongestBoundary(cornerUVs, geometry, island, options = {}) {
  return alignUVIslandToBoundaryEdge(cornerUVs, geometry, island, null, options);
}
