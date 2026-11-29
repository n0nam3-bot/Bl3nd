import { HalfEdgeMesh } from '../core/HalfEdgeMesh.js';

const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const subtract = (a, b) => a.map((value, index) => value - b[index]);
const addScaled = (point, direction, scale) => point.map((value, index) => value + direction[index] * scale);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0]
];
const length = vector => Math.hypot(...vector);

function newellNormal(points) {
  const normal = [0, 0, 0];
  for (let index = 0; index < points.length; index++) {
    const current = points[index];
    const next = points[(index + 1) % points.length];
    normal[0] += (current[1] - next[1]) * (current[2] + next[2]);
    normal[1] += (current[2] - next[2]) * (current[0] + next[0]);
    normal[2] += (current[0] - next[0]) * (current[1] + next[1]);
  }
  const magnitude = length(normal);
  return magnitude > 1e-12 ? normal.map(value => value / magnitude) : null;
}

function collectCapGroups(hem, boundaryIds) {
  const order = new Map([...hem.vertexSelection].map((vertexId, index) => [vertexId, index]));
  const groups = [];
  const fanGroups = new Map();
  const capFaceIds = new Set();
  const fail = reason => ({ groups: [], capFaceIds: new Set(), reason });

  for (let faceId = 0; faceId < hem.faces.length; faceId++) {
    const face = hem.faces[faceId];
    if (face.length !== 3) continue;
    const boundaryCount = face.reduce((count, vertexId) => count + Number(boundaryIds.has(vertexId)), 0);
    if (boundaryCount === 3) {
      const loop = [...face];
      const startIndex = loop.reduce((best, vertexId, index) =>
        order.get(vertexId) < order.get(loop[best]) ? index : best, 0);
      const rotated = [...loop.slice(startIndex), ...loop.slice(0, startIndex)];
      groups.push({ loop: rotated, apexId: null, order: Math.min(...loop.map(id => order.get(id))) });
      capFaceIds.add(faceId);
      continue;
    }
    if (boundaryCount !== 2) continue;

    const apexId = face.find(vertexId => !boundaryIds.has(vertexId));
    let directedPair = null;
    for (let index = 0; index < 3; index++) {
      const a = face[index], b = face[(index + 1) % 3];
      if (boundaryIds.has(a) && boundaryIds.has(b)) {
        directedPair = [a, b];
        break;
      }
    }
    if (apexId === undefined || !directedPair) return fail('Vertex Bevel could not identify a complete cap boundary.');
    let group = fanGroups.get(apexId);
    if (!group) {
      group = { apexId, pairs: [] };
      fanGroups.set(apexId, group);
    }
    group.pairs.push(directedPair);
    capFaceIds.add(faceId);
  }

  for (const group of fanGroups.values()) {
    const nextByStart = new Map();
    const incoming = new Set();
    const ids = new Set();
    for (const [start, end] of group.pairs) {
      if (nextByStart.has(start) || incoming.has(end)) {
        return fail('Vertex Bevel cap edges do not form one simple directed loop.');
      }
      nextByStart.set(start, end);
      incoming.add(end);
      ids.add(start);
      ids.add(end);
    }
    if (group.pairs.length < 4 || nextByStart.size !== ids.size || incoming.size !== ids.size) {
      return fail('Vertex Bevel cap fan is incomplete or ambiguous.');
    }
    const start = [...ids].sort((a, b) => order.get(a) - order.get(b))[0];
    const loop = [];
    const visited = new Set();
    let current = start;
    while (!visited.has(current)) {
      visited.add(current);
      loop.push(current);
      current = nextByStart.get(current);
      if (current === undefined) break;
    }
    if (current !== start || loop.length !== group.pairs.length || loop.some(id => !boundaryIds.has(id))) {
      return fail('Vertex Bevel cap boundary is open or self-ambiguous.');
    }
    groups.push({
      loop,
      apexId: group.apexId,
      order: Math.min(...loop.map(id => order.get(id)))
    });
  }

  groups.sort((a, b) => a.order - b.order);
  const covered = new Set(groups.flatMap(group => group.loop));
  if (covered.size !== boundaryIds.size ||
      [...boundaryIds].some(id => !covered.has(id))) {
    return fail('Vertex Bevel could not match every selected corner to one cap loop.');
  }
  if (groups.some(group => group.loop.length < 3 || group.loop.length > 8)) {
    return fail('Vertex Bevel only supports closed cap fans with valence three through eight.');
  }
  return { groups, capFaceIds, reason: '' };
}

/**
 * Expand the flat cap created by HalfEdgeMesh.bevelSelectedVertices into a
 * segmented, profiled corner surface. The source bevel remains the authority
 * for fan/neighborhood validation; this pass replaces only its private cap
 * faces and validates the complete rebuilt candidate before accepting it.
 *
 * Segment 1 deliberately preserves the original flat chamfer. Segment 2–8
 * creates triangular transition bands that converge on the removed corner.
 */
export function bevelSelectedVerticesSegmented(hem, { amount = 0.25, segments = 1, profile = 0.5 } = {}) {
  const fail = reason => ({ changed: false, reason });
  if (!Number.isInteger(segments) || segments < 1 || segments > 8) {
    return fail('Vertex Bevel segments must be an integer from 1 to 8.');
  }
  if (!Number.isFinite(profile) || profile < 0 || profile > 1) {
    return fail('Vertex Bevel profile must be between 0 and 1.');
  }
  if (!Number.isFinite(amount) || amount < 0.01 || amount > 0.95) {
    return fail('Vertex Bevel amount must be between 0.01 and 0.95.');
  }

  const sourcePositions = hem.positions.map(point => [...point]);
  const sourceFaces = hem.faces.map(face => [...face]);
  const selectedCornerIds = [...hem.vertexSelection];
  const safeWarpedQuadSignatures = hem.getSafeWarpedQuadSignatures();
  // Even the initial flat Vertex Bevel runs on a private copy. A later cap
  // refinement failure must never leave the caller with a partially applied
  // flat chamfer.
  const working = new HalfEdgeMesh(sourcePositions, sourceFaces);
  working.setSelectionMode('vertex');
  working.vertexSelection = new Set(selectedCornerIds);
  const baseResult = working.bevelSelectedVertices({ amount });
  if (!baseResult.changed) return baseResult;
  if (segments === 1) {
    hem.positions = working.positions.map(point => [...point]);
    hem.faces = working.faces.map(face => [...face]);
    hem.setSelectionMode('vertex');
    hem.clearSelection();
    hem.rebuild();
    hem.vertexSelection = new Set(working.vertexSelection);
    return { ...baseResult, segments, profile, profileScale: baseResult.maxFanValence > 4 ? 0.25 : 1 };
  }

  const boundaryIds = new Set(working.vertexSelection);
  const collected = collectCapGroups(working, boundaryIds);
  if (collected.reason) return fail(collected.reason);
  if (collected.groups.length !== selectedCornerIds.length) {
    return fail('Vertex Bevel could not match every selected corner to one cap loop.');
  }

  const nextPositions = working.positions.map(point => [...point]);
  const nextFaces = working.faces.filter((face, faceId) => !collected.capFaceIds.has(faceId)).map(face => [...face]);
  const addedFaceIds = [];
  const profileScale = Math.max(...collected.groups.map(group => group.loop.length)) > 4 ? 0.25 : 1;
  // This matches the conservative high-valence profile reduction already used
  // by connected Edge Bevel; it prevents aggressive cap bulges at tight poles.
  const profileBulge = (0.14644660940672624 + (profile - 0.5) * 0.5) * profileScale;

  for (let groupIndex = 0; groupIndex < collected.groups.length; groupIndex++) {
    const group = collected.groups[groupIndex];
    const cornerId = selectedCornerIds[groupIndex];
    const corner = sourcePositions[cornerId];
    if (!corner) return fail('Vertex Bevel could not recover the original corner position.');

    const points = group.loop.map(vertexId => nextPositions[vertexId]);
    const normal = newellNormal(points);
    if (!normal) return fail('Vertex Bevel cap boundary has a degenerate normal.');
    const centroid = [0, 1, 2].map(axis => points.reduce((sum, point) => sum + point[axis], 0) / points.length);
    const cornerVector = subtract(corner, centroid);
    const depth = dot(cornerVector, normal);
    const edgeScale = Math.max(...points.map((point, index) => length(subtract(point, points[(index + 1) % points.length]))));
    if (!Number.isFinite(depth) || Math.abs(depth) <= Math.max(1e-9, edgeScale * 1e-7)) {
      return fail('Vertex Bevel cap has insufficient depth for a segmented corner surface.');
    }

    let apexId = group.apexId;
    if (apexId === null) {
      apexId = nextPositions.length;
      nextPositions.push([...corner]);
    } else {
      // The flat cap's temporary center is used as the shared apex instead of
      // retaining an orphan point inside the newly segmented patch.
      nextPositions[apexId] = [...corner];
    }

    const rings = [group.loop.slice()];
    for (let step = 1; step < segments; step++) {
      const t = step / segments;
      const bulge = profileBulge * Math.sin(Math.PI * t);
      const ring = [];
      for (const vertexId of group.loop) {
        const boundary = nextPositions[vertexId];
        const linear = boundary.map((value, axis) => value + (corner[axis] - value) * t);
        const curved = addScaled(linear, normal, depth * bulge);
        if (!curved.every(Number.isFinite)) return fail('Vertex Bevel produced a non-finite segmented cap point.');
        ring.push(nextPositions.length);
        nextPositions.push(curved);
      }
      rings.push(ring);
    }

    const faceStart = nextFaces.length;
    for (let ringIndex = 0; ringIndex < rings.length - 1; ringIndex++) {
      const outer = rings[ringIndex];
      const inner = rings[ringIndex + 1];
      for (let index = 0; index < group.loop.length; index++) {
        const next = (index + 1) % group.loop.length;
        nextFaces.push([outer[index], outer[next], inner[next]]);
        nextFaces.push([outer[index], inner[next], inner[index]]);
      }
    }
    const lastRing = rings[rings.length - 1];
    for (let index = 0; index < group.loop.length; index++) {
      const next = (index + 1) % group.loop.length;
      nextFaces.push([lastRing[index], lastRing[next], apexId]);
    }

    const areaEpsilon = Math.max(1e-14, edgeScale * edgeScale * 1e-10);
    for (let faceId = faceStart; faceId < nextFaces.length; faceId++) {
      const [aId, bId, cId] = nextFaces[faceId];
      const a = nextPositions[aId], b = nextPositions[bId], c = nextPositions[cId];
      const orientedArea = dot(cross(subtract(b, a), subtract(c, a)), normal);
      if (!Number.isFinite(orientedArea) || orientedArea <= areaEpsilon) {
        return fail('Vertex Bevel produced a folded or degenerate cap segment; the source mesh was not changed.');
      }
      addedFaceIds.push(faceId);
    }
  }

  const candidate = new HalfEdgeMesh(nextPositions, nextFaces);
  const compactMap = candidate.compact();
  const mappedBoundary = [...boundaryIds].map(vertexId => compactMap.get(vertexId));
  if (mappedBoundary.some(vertexId => !Number.isInteger(vertexId))) {
    return fail('Vertex Bevel lost a selected cap perimeter vertex during compaction.');
  }
  const topology = candidate.validateTopology({ allowedSafeWarpedQuadSignatures: safeWarpedQuadSignatures });
  if (!topology.valid) {
    return fail(`Segmented Vertex Bevel failed topology validation (${topology.issueCount} issue(s)); the source mesh was not changed.`);
  }
  for (let faceId = 0; faceId < candidate.faces.length; faceId++) {
    if (!candidate.triangulateFace(faceId).length) {
      return fail('Segmented Vertex Bevel contains a face that cannot be triangulated; the source mesh was not changed.');
    }
  }

  hem.positions = candidate.positions.map(point => [...point]);
  hem.faces = candidate.faces.map(face => [...face]);
  hem.setSelectionMode('vertex');
  hem.clearSelection();
  hem.rebuild();
  hem.vertexSelection = new Set(mappedBoundary);

  return {
    ...baseResult,
    changed: true,
    operation: 'vertex-bevel',
    segments,
    profile,
    profileScale,
    capBoundaryVertices: mappedBoundary.length,
    selectedCapVertices: mappedBoundary.length,
    insertedVertices: baseResult.insertedVertices + collected.groups.reduce((sum, group) =>
      sum + group.loop.length * (segments - 1) + Number(group.apexId === null), 0),
    createdFaces: addedFaceIds.length,
    topology
  };
}
