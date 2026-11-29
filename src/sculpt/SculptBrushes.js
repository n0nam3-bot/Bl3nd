const EPSILON = 1e-10;
const MAX_DABS = 128;
const MAX_VERTICES = 50000;
const MAX_FACES = 100000;

export const DEFAULT_SCULPT_SETTINGS = Object.freeze({
  brush: 'draw',
  radius: 1.5,
  strength: 0.35,
  symmetry: Object.freeze({ x: false, y: false, z: false })
});

const SUPPORTED_BRUSHES = new Set(['draw', 'smooth', 'inflate', 'flatten', 'pinch', 'grab']);

export function normalizeSculptSettings(input = {}, base = DEFAULT_SCULPT_SETTINGS) {
  const source = { ...base, ...input };
  const radius = Number(source.radius);
  const strength = Number(source.strength);
  const symmetryInput = source.symmetry && typeof source.symmetry === 'object' ? source.symmetry : {};
  const baseSymmetry = base.symmetry || DEFAULT_SCULPT_SETTINGS.symmetry;
  return {
    brush: SUPPORTED_BRUSHES.has(source.brush) ? source.brush : 'draw',
    radius: Number.isFinite(radius) ? Math.max(0.05, Math.min(1000, radius)) : DEFAULT_SCULPT_SETTINGS.radius,
    strength: Number.isFinite(strength) ? Math.max(0.01, Math.min(1, strength)) : DEFAULT_SCULPT_SETTINGS.strength,
    symmetry: {
      x: Boolean(symmetryInput.x ?? baseSymmetry.x),
      y: Boolean(symmetryInput.y ?? baseSymmetry.y),
      z: Boolean(symmetryInput.z ?? baseSymmetry.z)
    }
  };
}

function validVector(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite);
}

function vectorLength(value) {
  return Math.hypot(value[0], value[1], value[2]);
}

function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
}

function normalizeVector(value) {
  const length = vectorLength(value);
  return length > EPSILON ? value.map(component => component / length) : null;
}

function lerpVector(a, b, amount) {
  return a.map((value, axis) => value + (b[axis] - value) * amount);
}

function buildAdjacency(positions, faces) {
  if (!Array.isArray(positions) || !positions.length || positions.length > MAX_VERTICES ||
      !positions.every(validVector) || !Array.isArray(faces) || !faces.length || faces.length > MAX_FACES) return null;
  const adjacency = Array.from({ length: positions.length }, () => new Map());
  let usableFaces = 0;
  for (const face of faces) {
    if (!Array.isArray(face) || face.length < 3 || new Set(face).size !== face.length ||
        face.some(id => !Number.isInteger(id) || id < 0 || id >= positions.length)) return null;
    usableFaces++;
    for (let index = 0; index < face.length; index++) {
      const a = face[index], b = face[(index + 1) % face.length];
      if (a === b) return null;
      const length = distance(positions[a], positions[b]);
      if (!Number.isFinite(length) || length <= EPSILON) return null;
      const existingAB = adjacency[a].get(b);
      const existingBA = adjacency[b].get(a);
      if (existingAB === undefined || length < existingAB) adjacency[a].set(b, length);
      if (existingBA === undefined || length < existingBA) adjacency[b].set(a, length);
    }
  }
  return usableFaces ? adjacency : null;
}

class MinHeap {
  constructor() { this.items = []; }
  push(item) {
    const items = this.items;
    items.push(item);
    let index = items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (items[parent].distance <= item.distance) break;
      items[index] = items[parent];
      index = parent;
    }
    items[index] = item;
  }
  pop() {
    const items = this.items;
    if (!items.length) return null;
    const first = items[0];
    const last = items.pop();
    if (items.length && last) {
      let index = 0;
      while (true) {
        const left = index * 2 + 1, right = left + 1;
        if (left >= items.length) break;
        const child = right < items.length && items[right].distance < items[left].distance ? right : left;
        if (items[child].distance >= last.distance) break;
        items[index] = items[child];
        index = child;
      }
      items[index] = last;
    }
    return first;
  }
  get size() { return this.items.length; }
}

function closestVertex(point, positions) {
  let closest = -1, closestDistance = Infinity;
  for (let id = 0; id < positions.length; id++) {
    const candidateDistance = distance(point, positions[id]);
    if (candidateDistance < closestDistance) {
      closest = id;
      closestDistance = candidateDistance;
    }
  }
  return { id: closest, distance: closestDistance };
}

function distancesWithinRadius(point, positions, adjacency, radius) {
  const nearest = closestVertex(point, positions);
  if (nearest.id < 0 || nearest.distance > radius) return [];
  const distances = new Float64Array(positions.length);
  distances.fill(Infinity);
  distances[nearest.id] = nearest.distance;
  const heap = new MinHeap();
  heap.push({ id: nearest.id, distance: nearest.distance });
  const affected = [];
  while (heap.size) {
    const current = heap.pop();
    if (!current || current.distance !== distances[current.id]) continue;
    if (current.distance > radius) break;
    affected.push([current.id, current.distance]);
    for (const [neighborId, edgeLength] of adjacency[current.id]) {
      const nextDistance = current.distance + edgeLength;
      if (nextDistance + EPSILON >= distances[neighborId] || nextDistance > radius) continue;
      distances[neighborId] = nextDistance;
      heap.push({ id: neighborId, distance: nextDistance });
    }
  }
  return affected;
}

function sculptFalloff(distanceValue, radius) {
  const t = Math.max(0, Math.min(1, distanceValue / radius));
  const remaining = 1 - t;
  return remaining * remaining * (3 - 2 * remaining);
}

function buildVertexNormals(positions, faces) {
  const accumulated = positions.map(() => [0, 0, 0]);
  for (const face of faces) {
    const origin = positions[face[0]];
    const faceNormal = [0, 0, 0];
    for (let index = 1; index < face.length - 1; index++) {
      const a = positions[face[index]].map((value, axis) => value - origin[axis]);
      const b = positions[face[index + 1]].map((value, axis) => value - origin[axis]);
      faceNormal[0] += a[1] * b[2] - a[2] * b[1];
      faceNormal[1] += a[2] * b[0] - a[0] * b[2];
      faceNormal[2] += a[0] * b[1] - a[1] * b[0];
    }
    if (vectorLength(faceNormal) <= EPSILON) continue;
    for (const vertexId of face) {
      for (let axis = 0; axis < 3; axis++) accumulated[vertexId][axis] += faceNormal[axis];
    }
  }
  return accumulated.map(normalizeVector);
}

function makeDabs(samples, radius, dabLimit = MAX_DABS) {
  const validSamples = samples.filter(sample => validVector(sample?.point) && validVector(sample?.normal))
    .map(sample => ({ point: sample.point.slice(0, 3), normal: normalizeVector(sample.normal.slice(0, 3)) }))
    .filter(sample => sample.normal);
  if (!validSamples.length) return [];
  const dabs = [{ ...validSamples[0], stepDistance: radius * 0.16 }];
  for (let index = 1; index < validSamples.length; index++) {
    const previous = validSamples[index - 1], current = validSamples[index];
    const segmentLength = distance(previous.point, current.point);
    if (segmentLength <= EPSILON) continue;
    const steps = Math.max(1, Math.ceil(segmentLength / Math.max(radius * 0.3, 0.01)));
    const stepDistance = segmentLength / steps;
    for (let step = 1; step <= steps; step++) {
      const amount = step / steps;
      const normal = normalizeVector(lerpVector(previous.normal, current.normal, amount)) || current.normal;
      dabs.push({
        point: lerpVector(previous.point, current.point, amount),
        normal,
        stepDistance
      });
    }
  }
  const limit = Math.max(2, Math.min(MAX_DABS, Math.floor(dabLimit) || MAX_DABS));
  if (dabs.length <= limit) return dabs;
  const stride = (dabs.length - 1) / (limit - 1);
  const reduced = Array.from({ length: limit }, (_, index) => dabs[Math.round(index * stride)]);
  // Preserve stroke travel for Draw after bounded resampling instead of
  // under-displacing long paths by retaining each tiny pre-resample step.
  for (let index = 1; index < reduced.length; index++) {
    reduced[index].stepDistance = distance(reduced[index - 1].point, reduced[index].point);
  }
  return reduced;
}


function normalizeSymmetryPlane(plane) {
  if (!plane || !validVector(plane.point) || !validVector(plane.normal)) return null;
  const normal = normalizeVector(plane.normal.slice(0, 3));
  if (!normal) return null;
  return { point: plane.point.slice(0, 3), normal };
}

function reflectPointAcrossPlane(point, plane) {
  const offset = point.map((value, axis) => value - plane.point[axis]);
  const signedDistance = offset[0] * plane.normal[0] + offset[1] * plane.normal[1] + offset[2] * plane.normal[2];
  return point.map((value, axis) => value - 2 * signedDistance * plane.normal[axis]);
}

function reflectVectorAcrossPlane(vector, plane) {
  const amount = vector[0] * plane.normal[0] + vector[1] * plane.normal[1] + vector[2] * plane.normal[2];
  return vector.map((value, axis) => value - 2 * amount * plane.normal[axis]);
}

function expandSymmetricSamplePaths(samples, settings, symmetryPlanes) {
  let paths = [samples];
  for (const axis of ['x', 'y', 'z']) {
    if (!settings.symmetry[axis]) continue;
    const plane = normalizeSymmetryPlane(symmetryPlanes?.[axis]);
    if (!plane) return null;
    const reflectedPaths = paths.map(path => path.map(sample => ({
      point: reflectPointAcrossPlane(sample.point, plane),
      normal: reflectVectorAcrossPlane(sample.normal, plane)
    })));
    paths = paths.concat(reflectedPaths);
  }
  return paths;
}

function mergeMirroredDabs(paths, radius) {
  const perPathLimit = Math.max(2, Math.floor(MAX_DABS / Math.max(1, paths.length)));
  const result = [];
  const byPoint = new Map();
  for (let pathIndex = 0; pathIndex < paths.length; pathIndex++) {
    const dabs = makeDabs(paths[pathIndex], radius, perPathLimit);
    for (const dab of dabs) {
      // Quantization collapses floating-point noise where a stroke lies exactly
      // on one or more symmetry planes, without merging nearby distinct dabs.
      const key = dab.point.map(value => Math.round(value * 1e8)).join(':');
      const matches = byPoint.get(key) || [];
      const duplicate = matches.find(item => !item.paths.has(pathIndex));
      if (duplicate) {
        duplicate.paths.add(pathIndex);
        for (let axis = 0; axis < 3; axis++) duplicate.normalSum[axis] += dab.normal[axis];
        duplicate.stepDistance = Math.max(duplicate.stepDistance, dab.stepDistance);
      } else {
        const item = { ...dab, normalSum: dab.normal.slice(), paths: new Set([pathIndex]) };
        matches.push(item);
        byPoint.set(key, matches);
        result.push(item);
      }
    }
  }
  return result.map(({ normalSum, paths: _paths, ...dab }) => ({
    ...dab,
    normal: normalizeVector(normalSum) || [0, 0, 0]
  }));
}

/**
 * Apply one immutable-source sculpt stroke in the supplied coordinate space.
 * Brush influence travels over existing mesh edges, so nearby surfaces that
 * are not connected through topology cannot be pulled together through space.
 * The input arrays are never mutated; callers can use the result for preview
 * and apply the same stroke again at commit time.
 */
export function applySculptStroke({ positions, faces, samples, settings = {}, symmetryPlanes = {} } = {}) {
  const normalized = normalizeSculptSettings(settings);
  const adjacency = buildAdjacency(positions, faces);
  if (!adjacency || !Array.isArray(samples) || !samples.length) {
    const overBudget = Array.isArray(positions) && positions.length > MAX_VERTICES;
    const tooManyFaces = Array.isArray(faces) && faces.length > MAX_FACES;
    const reason = overBudget
      ? `This sculpt pass supports up to ${MAX_VERTICES.toLocaleString()} vertices. Subdivide less or use a lighter mesh.`
      : tooManyFaces
        ? `This sculpt pass supports up to ${MAX_FACES.toLocaleString()} faces. Use a lighter mesh.`
        : 'The sculpt source mesh or stroke is invalid.';
    return { changed: false, reason, positions: Array.isArray(positions) ? positions.map(point => [...point]) : [], affectedVertices: 0, dabCount: 0 };
  }
  const samplePaths = expandSymmetricSamplePaths(samples, normalized, symmetryPlanes);
  if (!samplePaths) {
    return { changed: false, reason: 'A selected sculpt symmetry plane is invalid for this object transform.', positions: positions.map(point => [...point]), affectedVertices: 0, dabCount: 0 };
  }
  const dabs = mergeMirroredDabs(samplePaths, normalized.radius);
  if (!dabs.length) {
    return { changed: false, reason: 'The stroke does not contain a valid surface point and normal.', positions: positions.map(point => [...point]), affectedVertices: 0, dabCount: 0 };
  }

  const output = positions.map(point => point.slice(0, 3));
  const offsetBrush = normalized.brush === 'draw' || normalized.brush === 'inflate';
  const drawOffsets = offsetBrush ? Array.from({ length: positions.length }, () => [0, 0, 0]) : null;
  const smoothBlend = normalized.brush === 'smooth' ? new Float64Array(positions.length) : null;
  const flattenOffsets = normalized.brush === 'flatten' ? Array.from({ length: positions.length }, () => [0, 0, 0]) : null;
  const flattenWeights = normalized.brush === 'flatten' ? new Float64Array(positions.length) : null;
  const flattenBlend = normalized.brush === 'flatten' ? new Float64Array(positions.length) : null;
  const pinchOffsets = normalized.brush === 'pinch' ? Array.from({ length: positions.length }, () => [0, 0, 0]) : null;
  const pinchWeights = normalized.brush === 'pinch' ? new Float64Array(positions.length) : null;
  const pinchBlend = normalized.brush === 'pinch' ? new Float64Array(positions.length) : null;
  const grabOffsets = normalized.brush === 'grab' ? Array.from({ length: positions.length }, () => [0, 0, 0]) : null;
  const grabWeights = normalized.brush === 'grab' ? new Float64Array(positions.length) : null;
  const grabBlend = normalized.brush === 'grab' ? new Float64Array(positions.length) : null;
  const vertexNormals = normalized.brush === 'inflate' ? buildVertexNormals(positions, faces) : null;
  const averages = normalized.brush === 'smooth'
    ? positions.map((point, id) => {
      const neighbors = [...adjacency[id].keys()];
      if (!neighbors.length) return point.slice(0, 3);
      const total = [0, 0, 0];
      for (const neighborId of neighbors) {
        for (let axis = 0; axis < 3; axis++) total[axis] += positions[neighborId][axis];
      }
      return total.map(value => value / neighbors.length);
    })
    : null;

  if (grabOffsets) {
    // Grab uses one immutable-source influence region per original/reflected
    // path, then translates that region by the complete pointer displacement.
    for (const path of samplePaths) {
      const validPath = path.filter(sample => validVector(sample?.point) && validVector(sample?.normal));
      if (validPath.length < 2) continue;
      const start = validPath[0].point;
      const end = validPath.at(-1).point;
      const delta = end.map((value, axis) => value - start[axis]);
      if (vectorLength(delta) <= EPSILON) continue;
      for (const [vertexId, vertexDistance] of distancesWithinRadius(start, positions, adjacency, normalized.radius)) {
        const blend = normalized.strength * sculptFalloff(vertexDistance, normalized.radius);
        if (blend <= EPSILON) continue;
        for (let axis = 0; axis < 3; axis++) grabOffsets[vertexId][axis] += delta[axis] * blend;
        grabWeights[vertexId] += blend;
        grabBlend[vertexId] = 1 - (1 - grabBlend[vertexId]) * (1 - Math.min(1, blend));
      }
    }
  }

  for (const dab of dabs) {
    const affected = distancesWithinRadius(dab.point, positions, adjacency, normalized.radius);
    const dabRatio = Math.max(0.04, Math.min(1, dab.stepDistance / normalized.radius));
    for (const [vertexId, vertexDistance] of affected) {
      const weight = sculptFalloff(vertexDistance, normalized.radius);
      if (weight <= 0) continue;
      if (normalized.brush === 'draw') {
        const amount = normalized.strength * dab.stepDistance * weight;
        for (let axis = 0; axis < 3; axis++) drawOffsets[vertexId][axis] += dab.normal[axis] * amount;
      } else if (normalized.brush === 'inflate') {
        const normal = vertexNormals[vertexId] || dab.normal;
        const amount = normalized.strength * dab.stepDistance * weight;
        for (let axis = 0; axis < 3; axis++) drawOffsets[vertexId][axis] += normal[axis] * amount;
      } else if (smoothBlend) {
        const blend = Math.min(0.72, normalized.strength * 0.72 * weight * dabRatio);
        smoothBlend[vertexId] = 1 - (1 - smoothBlend[vertexId]) * (1 - blend);
      } else if (flattenOffsets) {
        const signedDistance = (positions[vertexId][0] - dab.point[0]) * dab.normal[0] +
          (positions[vertexId][1] - dab.point[1]) * dab.normal[1] +
          (positions[vertexId][2] - dab.point[2]) * dab.normal[2];
        const blend = Math.min(0.72, normalized.strength * 0.7 * weight * dabRatio);
        for (let axis = 0; axis < 3; axis++) flattenOffsets[vertexId][axis] += -dab.normal[axis] * signedDistance * blend;
        flattenWeights[vertexId] += blend;
        flattenBlend[vertexId] = 1 - (1 - flattenBlend[vertexId]) * (1 - blend);
      } else if (pinchOffsets) {
        const towardCenter = positions[vertexId].map((value, axis) => dab.point[axis] - value);
        const normalAmount = towardCenter[0] * dab.normal[0] + towardCenter[1] * dab.normal[1] + towardCenter[2] * dab.normal[2];
        const blend = Math.min(0.72, normalized.strength * 0.65 * weight * dabRatio);
        for (let axis = 0; axis < 3; axis++) pinchOffsets[vertexId][axis] += (towardCenter[axis] - dab.normal[axis] * normalAmount) * blend;
        pinchWeights[vertexId] += blend;
        pinchBlend[vertexId] = 1 - (1 - pinchBlend[vertexId]) * (1 - blend);
      }
    }
  }

  let affectedVertices = 0;
  for (let id = 0; id < output.length; id++) {
    if (drawOffsets) {
      const offset = drawOffsets[id];
      output[id] = output[id].map((value, axis) => value + offset[axis]);
      if (Math.hypot(...offset) > EPSILON) affectedVertices++;
    } else if (smoothBlend && smoothBlend[id] > EPSILON) {
      const blend = smoothBlend[id];
      output[id] = output[id].map((value, axis) => value + (averages[id][axis] - value) * blend);
      affectedVertices++;
    } else if (flattenOffsets && flattenWeights[id] > EPSILON) {
      const blend = flattenBlend[id];
      const offset = flattenOffsets[id].map(value => value / flattenWeights[id] * blend);
      output[id] = output[id].map((value, axis) => value + offset[axis]);
      if (vectorLength(offset) > EPSILON) affectedVertices++;
    } else if (pinchOffsets && pinchWeights[id] > EPSILON) {
      const blend = pinchBlend[id];
      const offset = pinchOffsets[id].map(value => value / pinchWeights[id] * blend);
      output[id] = output[id].map((value, axis) => value + offset[axis]);
      if (vectorLength(offset) > EPSILON) affectedVertices++;
    } else if (grabOffsets && grabWeights[id] > EPSILON) {
      const offset = grabOffsets[id].map(value => value / grabWeights[id] * grabBlend[id]);
      output[id] = output[id].map((value, axis) => value + offset[axis]);
      if (vectorLength(offset) > EPSILON) affectedVertices++;
    }
  }

  return {
    changed: affectedVertices > 0,
    reason: affectedVertices ? '' : 'The brush radius did not reach any mesh vertices. Subdivide the mesh or increase the brush radius.',
    positions: output,
    affectedVertices,
    dabCount: dabs.length,
    settings: normalized
  };
}
