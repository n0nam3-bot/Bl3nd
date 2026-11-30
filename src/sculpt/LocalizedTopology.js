const EPSILON = 1e-10;
const MAX_SOURCE_VERTICES = 20000;
const MAX_SOURCE_FACES = 40000;
const MAX_SOURCE_TRIANGLES = 80000;
const MAX_EDGE_PATH_TESTS = 6000000;
const MAX_OUTPUT_VERTICES = 50000;
const MAX_OUTPUT_FACES = 100000;
const MAX_PATH_POINTS = 16;
const MAX_EDGE_SEGMENTS = 4;
const MAX_COLLAPSE_EDGES = 128;
const MAX_COLLAPSE_CANDIDATES = 2048;

function validVector(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite);
}
function subtract(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function length(value) { return Math.hypot(value[0], value[1], value[2]); }
function clamp(value, low, high) { return Math.max(low, Math.min(high, value)); }
function edgeKey(a, b) { return a < b ? `${a}:${b}` : `${b}:${a}`; }

function segmentSegmentDistanceSquared(p1, q1, p2, q2) {
  const d1 = subtract(q1, p1), d2 = subtract(q2, p2), r = subtract(p1, p2);
  const a = dot(d1, d1), e = dot(d2, d2), f = dot(d2, r);
  let s = 0, t = 0;
  if (a <= EPSILON && e <= EPSILON) return dot(r, r);
  if (a <= EPSILON) {
    t = clamp(f / e, 0, 1);
  } else {
    const c = dot(d1, r);
    if (e <= EPSILON) {
      s = clamp(-c / a, 0, 1);
    } else {
      const b = dot(d1, d2), denominator = a * e - b * b;
      if (denominator > EPSILON) s = clamp((b * f - c * e) / denominator, 0, 1);
      t = (b * s + f) / e;
      if (t < 0) { t = 0; s = clamp(-c / a, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((b - c) / a, 0, 1); }
    }
  }
  const delta = subtract(
    [p1[0] + d1[0] * s, p1[1] + d1[1] * s, p1[2] + d1[2] * s],
    [p2[0] + d2[0] * t, p2[1] + d2[1] * t, p2[2] + d2[2] * t]
  );
  return dot(delta, delta);
}

function reflectPoint(point, plane) {
  const normal = plane.normal;
  const signed = (point[0] - plane.point[0]) * normal[0] +
    (point[1] - plane.point[1]) * normal[1] +
    (point[2] - plane.point[2]) * normal[2];
  return point.map((value, axis) => value - 2 * signed * normal[axis]);
}

function buildStrokeSegments(samples, symmetry, symmetryPlanes) {
  if (!Array.isArray(samples) || !samples.length || !samples.every(sample => validVector(sample?.point))) return null;
  let paths = [samples.map(sample => sample.point.slice(0, 3))];
  for (const axis of ['x', 'y', 'z']) {
    if (!symmetry?.[axis]) continue;
    const plane = symmetryPlanes?.[axis];
    if (!validVector(plane?.point) || !validVector(plane?.normal)) return null;
    const normalLength = length(plane.normal);
    if (normalLength <= EPSILON) return null;
    const normalizedPlane = {
      point: plane.point.slice(0, 3),
      normal: plane.normal.slice(0, 3).map(value => value / normalLength)
    };
    paths = paths.concat(paths.map(path => path.map(point => reflectPoint(point, normalizedPlane))));
  }
  const segments = [];
  for (const path of paths) {
    const stride = Math.max(1, Math.ceil((path.length - 1) / (MAX_PATH_POINTS - 1)));
    const reduced = path.filter((_, index) => index % stride === 0);
    if (reduced.at(-1) !== path.at(-1)) reduced.push(path.at(-1));
    if (reduced.length === 1) segments.push([reduced[0], reduced[0]]);
    else for (let index = 1; index < reduced.length; index++) segments.push([reduced[index - 1], reduced[index]]);
  }
  return segments;
}

function edgeNearStroke(a, b, strokeSegments, radiusSquared) {
  const low = [0, 1, 2].map(axis => Math.min(a[axis], b[axis]));
  const high = [0, 1, 2].map(axis => Math.max(a[axis], b[axis]));
  for (const [start, end] of strokeSegments) {
    let separated = false;
    for (let axis = 0; axis < 3; axis++) {
      const segmentLow = Math.min(start[axis], end[axis]);
      const segmentHigh = Math.max(start[axis], end[axis]);
      if (segmentLow - high[axis] > Math.sqrt(radiusSquared) || low[axis] - segmentHigh > Math.sqrt(radiusSquared)) {
        separated = true;
        break;
      }
    }
    if (separated) continue;
    if (segmentSegmentDistanceSquared(a, b, start, end) <= radiusSquared) return true;
  }
  return false;
}


function cross(a, b) {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
}

/**
 * Collapse only short interior edges between two source triangle faces. The
 * strict link check, boundary/duplicate-face checks and local orientation test
 * deliberately reject ambiguous polygon, boundary and non-manifold cases.
 */
function collapseShortInteriorEdges({ positions, faces, triangles, triangleFaceIds, strokeSegments, influenceRadius, targetEdgeLength }) {
  const faceEdges = new Map(), neighbors = Array.from({ length: positions.length }, () => new Set());
  const facesByVertex = Array.from({ length: positions.length }, () => new Set());
  const trianglesByFace = Array.from({ length: faces.length }, () => []);
  for (let faceId = 0; faceId < faces.length; faceId++) {
    const face = faces[faceId];
    for (const vertexId of face) facesByVertex[vertexId].add(faceId);
    for (let index = 0; index < face.length; index++) {
      const a = face[index], b = face[(index + 1) % face.length], key = edgeKey(a, b);
      neighbors[a].add(b); neighbors[b].add(a);
      if (!faceEdges.has(key)) faceEdges.set(key, { a: Math.min(a, b), b: Math.max(a, b), faceIds: [] });
      faceEdges.get(key).faceIds.push(faceId);
    }
  }
  for (let index = 0; index < triangles.length; index++) trianglesByFace[triangleFaceIds[index]].push(triangles[index]);

  const candidates = [];
  const minimumLength = targetEdgeLength * 0.35;
  const radiusSquared = influenceRadius * influenceRadius;
  for (const edge of faceEdges.values()) {
    if (edge.faceIds.length !== 2 || edge.faceIds[0] === edge.faceIds[1]) continue;
    const [faceA, faceB] = edge.faceIds;
    if (faces[faceA].length !== 3 || faces[faceB].length !== 3 ||
        trianglesByFace[faceA].length !== 1 || trianglesByFace[faceB].length !== 1) continue;
    const sourceA = faces[faceA], sourceB = faces[faceB];
    if (!sourceA.includes(edge.a) || !sourceA.includes(edge.b) || !sourceB.includes(edge.a) || !sourceB.includes(edge.b)) continue;

    const commonFaces = [...facesByVertex[edge.a]].filter(id => facesByVertex[edge.b].has(id));
    if (commonFaces.length !== 2 || !commonFaces.includes(faceA) || !commonFaces.includes(faceB)) continue;
    const commonNeighbors = [...neighbors[edge.a]].filter(id => neighbors[edge.b].has(id));
    const opposite = new Set([...sourceA, ...sourceB].filter(id => id !== edge.a && id !== edge.b));
    if (opposite.size !== 2 || commonNeighbors.length !== 2 || commonNeighbors.some(id => !opposite.has(id))) continue;

    const a = positions[edge.a], b = positions[edge.b];
    const edgeLength = length(subtract(b, a));
    if (edgeLength <= EPSILON || edgeLength >= minimumLength || !edgeNearStroke(a, b, strokeSegments, radiusSquared)) continue;
    candidates.push({ ...edge, edgeLength, faceIds: [faceA, faceB] });
    if (candidates.length >= MAX_COLLAPSE_CANDIDATES) break;
  }
  candidates.sort((a, b) => a.edgeLength - b.edgeLength || a.a - b.a || a.b - b.b);

  const selected = [], usedVertices = new Set(), usedFaces = new Set();
  for (const edge of candidates) {
    if (selected.length >= MAX_COLLAPSE_EDGES) break;
    if (usedVertices.has(edge.a) || usedVertices.has(edge.b)) continue;
    const affectedFaceIds = [...new Set([...facesByVertex[edge.a], ...facesByVertex[edge.b]])];
    if (affectedFaceIds.some(faceId => usedFaces.has(faceId))) continue;
    const midpoint = positions[edge.a].map((value, axis) => (value + positions[edge.b][axis]) * 0.5);
    const movingVertices = new Map([[edge.a, midpoint], [edge.b, midpoint]]);
    const removedFaces = new Set(edge.faceIds);
    let safe = true;

    // No other polygon may contain both endpoints, and no surviving source
    // triangle may invert or flatten under the midpoint placement.
    const affectedFaceSet = new Set(affectedFaceIds);
    for (const faceId of affectedFaceSet) {
      const mapped = faces[faceId].map(id => id === edge.b ? edge.a : id);
      if (new Set(mapped).size !== mapped.length && !removedFaces.has(faceId)) { safe = false; break; }
    }
    if (!safe) continue;
    for (const faceId of affectedFaceSet) {
      for (const triangle of trianglesByFace[faceId]) {
        if (!triangle.includes(edge.a) && !triangle.includes(edge.b)) continue;
        const mapped = triangle.map(id => id === edge.b ? edge.a : id);
        if (new Set(mapped).size !== 3) {
          if (!removedFaces.has(faceId)) { safe = false; break; }
          continue;
        }
        const oldPoints = triangle.map(id => positions[id]);
        const newPoints = triangle.map(id => movingVertices.get(id) || positions[id]);
        const oldNormal = cross(subtract(oldPoints[1], oldPoints[0]), subtract(oldPoints[2], oldPoints[0]));
        const newNormal = cross(subtract(newPoints[1], newPoints[0]), subtract(newPoints[2], newPoints[0]));
        const oldLength = length(oldNormal), newLength = length(newNormal);
        if (oldLength <= EPSILON || newLength <= EPSILON || dot(oldNormal, newNormal) <= oldLength * newLength * 0.05) { safe = false; break; }
      }
      if (!safe) break;
    }
    if (!safe) continue;

    // Only faces incident to either endpoint can become duplicates after the
    // collapse, so keep this check bounded to the local one-ring.
    const seen = new Set();
    for (const faceId of affectedFaceSet) {
      if (removedFaces.has(faceId)) continue;
      const mapped = faces[faceId].map(id => id === edge.b ? edge.a : id);
      const key = mapped.length === 3 ? mapped.slice().sort((x, y) => x - y).join(':') : null;
      if (key && seen.has(key)) { safe = false; break; }
      if (key) seen.add(key);
    }
    if (!safe) continue;
    selected.push({ ...edge, midpoint });
    usedVertices.add(edge.a); usedVertices.add(edge.b);
    for (const faceId of affectedFaceSet) usedFaces.add(faceId);
  }
  if (!selected.length) return { positions, faces, triangles, triangleFaceIds, collapsedEdges: 0, removedVertices: 0 };

  const collapseMap = new Map(), midpointBySurvivor = new Map(), removedFaceIds = new Set();
  for (const edge of selected) {
    collapseMap.set(edge.b, edge.a);
    midpointBySurvivor.set(edge.a, edge.midpoint);
    for (const faceId of edge.faceIds) removedFaceIds.add(faceId);
  }
  const remappedPositions = [], vertexIndex = new Map();
  for (let id = 0; id < positions.length; id++) {
    if (collapseMap.has(id)) continue;
    vertexIndex.set(id, remappedPositions.length);
    remappedPositions.push((midpointBySurvivor.get(id) || positions[id]).slice(0, 3));
  }
  const remapVertex = id => vertexIndex.get(collapseMap.get(id) ?? id);
  const remappedFaces = [], faceIndex = new Map();
  for (let faceId = 0; faceId < faces.length; faceId++) {
    if (removedFaceIds.has(faceId)) continue;
    const face = faces[faceId].map(remapVertex);
    if (face.some(id => !Number.isInteger(id)) || face.length < 3 || new Set(face).size !== face.length) {
      return { positions, faces, triangles, triangleFaceIds, collapsedEdges: 0, removedVertices: 0 };
    }
    faceIndex.set(faceId, remappedFaces.length);
    remappedFaces.push(face);
  }
  const remappedTriangles = [], remappedTriangleFaceIds = [];
  for (let index = 0; index < triangles.length; index++) {
    const oldFaceId = triangleFaceIds[index];
    if (!faceIndex.has(oldFaceId)) continue;
    const triangle = triangles[index].map(remapVertex);
    if (new Set(triangle).size !== 3) continue;
    remappedTriangles.push(triangle);
    remappedTriangleFaceIds.push(faceIndex.get(oldFaceId));
  }
  return {
    positions: remappedPositions,
    faces: remappedFaces,
    triangles: remappedTriangles,
    triangleFaceIds: remappedTriangleFaceIds,
    collapsedEdges: selected.length,
    removedVertices: selected.length
  };
}

/**
 * Add triangle-fan detail only to oversized edges close to one or more sculpt
 * paths. Original untouched polygons remain unchanged. A touched polygon is
 * replaced by its triangulation so that every split edge has matching vertices
 * on both sides. All output is private until the caller validates and commits it.
 */
export function refineLocalizedTopology({
  positions,
  faces,
  triangles,
  triangleFaceIds,
  samples,
  radius = 1.5,
  symmetry = {},
  symmetryPlanes = {},
  allowEdgeCollapse = true
} = {}) {
  const fail = reason => ({ changed: false, reason, positions: Array.isArray(positions) ? positions.map(point => point?.slice?.(0, 3) || []) : [], faces: Array.isArray(faces) ? faces.map(face => [...face]) : [], refinedEdges: 0, collapsedEdges: 0, removedVertices: 0, addedVertices: 0 });
  if (!Array.isArray(positions) || positions.length < 3 || positions.length > MAX_SOURCE_VERTICES || !positions.every(validVector)) {
    return fail(`Localized detail supports 3–${MAX_SOURCE_VERTICES.toLocaleString()} finite source vertices.`);
  }
  if (!Array.isArray(faces) || !faces.length || faces.length > MAX_SOURCE_FACES ||
      !faces.every(face => Array.isArray(face) && face.length >= 3 && new Set(face).size === face.length && face.every(id => Number.isInteger(id) && id >= 0 && id < positions.length))) {
    return fail(`Localized detail requires 1–${MAX_SOURCE_FACES.toLocaleString()} valid source faces.`);
  }
  if (!Array.isArray(triangles) || !triangles.length || triangles.length > MAX_SOURCE_TRIANGLES ||
      !Array.isArray(triangleFaceIds) || triangleFaceIds.length !== triangles.length) {
    return fail(`Localized detail requires 1–${MAX_SOURCE_TRIANGLES.toLocaleString()} valid triangulated faces.`);
  }
  for (let index = 0; index < triangles.length; index++) {
    const triangle = triangles[index];
    if (!Array.isArray(triangle) || triangle.length !== 3 || new Set(triangle).size !== 3 ||
        triangle.some(id => !Number.isInteger(id) || id < 0 || id >= positions.length) ||
        !Number.isInteger(triangleFaceIds[index]) || triangleFaceIds[index] < 0 || triangleFaceIds[index] >= faces.length) {
      return fail('Localized detail found invalid source triangulation. The brush stroke can still be applied without adding topology.');
    }
  }
  const brushRadius = Number(radius);
  if (!Number.isFinite(brushRadius) || brushRadius < 0.05 || brushRadius > 1000) return fail('Localized detail needs a valid brush radius.');
  const strokeSegments = buildStrokeSegments(samples, symmetry, symmetryPlanes);
  if (!strokeSegments?.length) return fail('Localized detail could not resolve the brush path or selected symmetry planes.');

  const edgeMap = new Map();
  for (const triangle of triangles) for (let index = 0; index < 3; index++) {
    const a = triangle[index], b = triangle[(index + 1) % 3], key = edgeKey(a, b);
    if (!edgeMap.has(key)) edgeMap.set(key, { a: Math.min(a, b), b: Math.max(a, b) });
  }
  if (edgeMap.size * strokeSegments.length > MAX_EDGE_PATH_TESTS) {
    return fail('Localized detail skipped: this mesh and stroke exceed the safe mobile refinement budget. The brush movement can still be applied without extra topology.');
  }

  const influenceRadius = brushRadius * 0.65;
  const targetEdgeLength = Math.max(0.02, brushRadius * 0.55);
  const collapsed = allowEdgeCollapse
    ? collapseShortInteriorEdges({ positions, faces, triangles, triangleFaceIds, strokeSegments, influenceRadius, targetEdgeLength })
    : { positions, faces, triangles, triangleFaceIds, collapsedEdges: 0, removedVertices: 0 };
  const workingPositions = collapsed.positions;
  const workingFaces = collapsed.faces;
  const workingTriangles = collapsed.triangles;
  const workingTriangleFaceIds = collapsed.triangleFaceIds;
  const splitPointsByEdge = new Map();
  let refinedEdges = 0;
  const outputPositions = workingPositions.map(point => point.slice(0, 3));
  const workingEdgeMap = new Map();
  for (const triangle of workingTriangles) for (let index = 0; index < 3; index++) {
    const a = triangle[index], b = triangle[(index + 1) % 3], key = edgeKey(a, b);
    if (!workingEdgeMap.has(key)) workingEdgeMap.set(key, { a: Math.min(a, b), b: Math.max(a, b) });
  }
  for (const [key, edge] of workingEdgeMap) {
    const a = workingPositions[edge.a], b = workingPositions[edge.b];
    const edgeLength = length([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    if (edgeLength < targetEdgeLength * 1.35 ||
        !edgeNearStroke(a, b, strokeSegments, influenceRadius * influenceRadius)) continue;
    const divisions = clamp(Math.ceil(edgeLength / targetEdgeLength), 2, MAX_EDGE_SEGMENTS);
    const ids = [];
    for (let step = 1; step < divisions; step++) {
      if (outputPositions.length >= MAX_OUTPUT_VERTICES) return fail(`Localized detail reached its ${MAX_OUTPUT_VERTICES.toLocaleString()}-vertex safety limit; the brush movement can still be applied without extra topology.`);
      const amount = step / divisions;
      const point = a.map((value, axis) => value + (b[axis] - value) * amount);
      ids.push(outputPositions.length);
      outputPositions.push(point);
    }
    splitPointsByEdge.set(key, ids);
    refinedEdges++;
  }
  if (!refinedEdges && !collapsed.collapsedEdges) {
    return { changed: false, reason: 'No nearby edges needed local density adjustment. Try a larger brush radius or Subdivide the mesh first.', positions: positions.map(point => point.slice(0, 3)), faces: faces.map(face => [...face]), refinedEdges: 0, collapsedEdges: 0, removedVertices: 0, addedVertices: 0 };
  }

  const trianglesByFace = Array.from({ length: workingFaces.length }, () => []);
  for (let index = 0; index < workingTriangles.length; index++) trianglesByFace[workingTriangleFaceIds[index]].push(workingTriangles[index]);
  const outputFaces = [];
  let addedFaceCenters = 0;
  for (let faceId = 0; faceId < workingFaces.length; faceId++) {
    const faceTriangles = trianglesByFace[faceId];
    let faceNeedsDetail = false;
    for (const triangle of faceTriangles) {
      if (triangle.some((id, index) => splitPointsByEdge.has(edgeKey(id, triangle[(index + 1) % 3])))) {
        faceNeedsDetail = true;
        break;
      }
    }
    if (!faceNeedsDetail) {
      outputFaces.push([...workingFaces[faceId]]);
      continue;
    }
    for (const triangle of faceTriangles) {
      const boundary = [];
      for (let index = 0; index < 3; index++) {
        const a = triangle[index], b = triangle[(index + 1) % 3];
        boundary.push(a);
        const splitIds = splitPointsByEdge.get(edgeKey(a, b)) || [];
        if (a < b) boundary.push(...splitIds);
        else boundary.push(...splitIds.slice().reverse());
      }
      const hasSplit = boundary.length > 3;
      if (!hasSplit) {
        outputFaces.push([...triangle]);
        continue;
      }
      if (outputPositions.length >= MAX_OUTPUT_VERTICES) return fail(`Localized detail reached its ${MAX_OUTPUT_VERTICES.toLocaleString()}-vertex safety limit; the brush movement can still be applied without extra topology.`);
      const center = [0, 1, 2].map(axis => (workingPositions[triangle[0]][axis] + workingPositions[triangle[1]][axis] + workingPositions[triangle[2]][axis]) / 3);
      const centerId = outputPositions.length;
      outputPositions.push(center);
      addedFaceCenters++;
      for (let index = 0; index < boundary.length; index++) {
        outputFaces.push([centerId, boundary[index], boundary[(index + 1) % boundary.length]]);
        if (outputFaces.length > MAX_OUTPUT_FACES) return fail(`Localized detail reached its ${MAX_OUTPUT_FACES.toLocaleString()}-face safety limit; the brush movement can still be applied without extra topology.`);
      }
    }
  }
  if (outputPositions.length > MAX_OUTPUT_VERTICES || outputFaces.length > MAX_OUTPUT_FACES) {
    return fail('Localized detail exceeded its output safety limit; the brush movement can still be applied without extra topology.');
  }
  return {
    changed: true,
    reason: '',
    positions: outputPositions,
    faces: outputFaces,
    refinedEdges,
    collapsedEdges: collapsed.collapsedEdges,
    removedVertices: collapsed.removedVertices,
    addedVertices: outputPositions.length - workingPositions.length,
    addedFaceCenters
  };
}
