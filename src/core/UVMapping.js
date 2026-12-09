export const UV_TRANSFORM_DEFAULTS = Object.freeze({
  scaleU: 1,
  scaleV: 1,
  offsetU: 0,
  offsetV: 0,
  rotation: 0
});

export const UV_TRANSFORM_LIMITS = Object.freeze({
  scaleMin: 0.1,
  scaleMax: 10,
  offsetMin: -2,
  offsetMax: 2,
  rotationMin: -180,
  rotationMax: 180
});

export const UV_MAPPING_TYPES = Object.freeze(['generated', 'planar', 'box', 'cylinder', 'sphere', 'smart']);

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = (value, fallback) => Number.isFinite(Number(value)) ? Number(value) : fallback;
const round = (value, digits = 2) => Number(value.toFixed(digits));

export function normalizeUVTransform(value = {}, fallback = UV_TRANSFORM_DEFAULTS) {
  const source = value && typeof value === 'object' ? value : {};
  const base = fallback && typeof fallback === 'object' ? fallback : UV_TRANSFORM_DEFAULTS;
  return {
    scaleU: round(clamp(finite(source.scaleU, finite(base.scaleU, 1)), UV_TRANSFORM_LIMITS.scaleMin, UV_TRANSFORM_LIMITS.scaleMax)),
    scaleV: round(clamp(finite(source.scaleV, finite(base.scaleV, 1)), UV_TRANSFORM_LIMITS.scaleMin, UV_TRANSFORM_LIMITS.scaleMax)),
    offsetU: round(clamp(finite(source.offsetU, finite(base.offsetU, 0)), UV_TRANSFORM_LIMITS.offsetMin, UV_TRANSFORM_LIMITS.offsetMax)),
    offsetV: round(clamp(finite(source.offsetV, finite(base.offsetV, 0)), UV_TRANSFORM_LIMITS.offsetMin, UV_TRANSFORM_LIMITS.offsetMax)),
    rotation: round(clamp(finite(source.rotation, finite(base.rotation, 0)), UV_TRANSFORM_LIMITS.rotationMin, UV_TRANSFORM_LIMITS.rotationMax), 1)
  };
}

export function normalizeUVMapping(value) {
  return UV_MAPPING_TYPES.includes(value) ? value : 'generated';
}

export function isDefaultUVTransform(value) {
  const normalized = normalizeUVTransform(value);
  return Object.keys(UV_TRANSFORM_DEFAULTS).every(key => normalized[key] === UV_TRANSFORM_DEFAULTS[key]);
}

/** Choose one stable pair of local axes for a simple planar projection. */
export function calculatePlanarUVBounds(positions) {
  const values = positions?.array || positions;
  if (!values || values.length < 9 || values.length % 3 !== 0) return null;
  const count = values.length / 3;
  const bounds = Array.from({ length: 3 }, (_, axis) => {
    let min = Infinity, max = -Infinity;
    for (let index = 0; index < count; index++) {
      const value = Number(values[index * 3 + axis]);
      if (!Number.isFinite(value)) return null;
      min = Math.min(min, value);
      max = Math.max(max, value);
    }
    return { axis, min, max, extent: max - min };
  });
  if (bounds.some(bound => !bound)) return null;
  const axes = [...bounds].sort((a, b) => b.extent - a.extent || a.axis - b.axis).slice(0, 2);
  const [u, v] = axes;
  return { uAxis: u.axis, vAxis: v.axis, uMin: u.min, uMax: u.max, vMin: v.min, vMax: v.max };
}

export function normalizePlanarUVBounds(value, fallback = null) {
  const candidate = value && typeof value === 'object' ? value : fallback;
  if (!candidate || ![candidate.uAxis, candidate.vAxis].every(axis => Number.isInteger(axis) && axis >= 0 && axis <= 2) || candidate.uAxis === candidate.vAxis) return null;
  const values = ['uMin', 'uMax', 'vMin', 'vMax'].map(key => Number(candidate[key]));
  if (values.some(number => !Number.isFinite(number)) || values[1] - values[0] < 1e-8 || values[3] - values[2] < 1e-8) return null;
  return { uAxis: candidate.uAxis, vAxis: candidate.vAxis, uMin: values[0], uMax: values[1], vMin: values[2], vMax: values[3] };
}

/** Generate a simple dominant-plane projection. It is intended for flat/simple assets, not seam-aware box unwraps. */
export function applyPlanarUVs(THREE, geometry, positions, boundsValue = null) {
  const values = positions?.array || positions;
  if (!THREE?.Float32BufferAttribute || !geometry?.setAttribute || !values || values.length < 9 || values.length % 3 !== 0) return false;
  const bounds = normalizePlanarUVBounds(boundsValue, calculatePlanarUVBounds(values));
  if (!bounds) return false;
  const count = values.length / 3;
  const uExtent = bounds.uMax - bounds.uMin;
  const vExtent = bounds.vMax - bounds.vMin;
  const uvs = new Float32Array(count * 2);
  for (let index = 0; index < count; index++) {
    uvs[index * 2] = (Number(values[index * 3 + bounds.uAxis]) - bounds.uMin) / uExtent;
    uvs[index * 2 + 1] = (Number(values[index * 3 + bounds.vAxis]) - bounds.vMin) / vExtent;
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return true;
}

/** Stable local-space extents retained when a box-mapped mesh is duplicated or separated. */
export function calculateBoxUVBounds(positions) {
  const values = positions?.array || positions;
  if (!values || values.length < 9 || values.length % 3 !== 0) return null;
  const bounds = { xMin: Infinity, xMax: -Infinity, yMin: Infinity, yMax: -Infinity, zMin: Infinity, zMax: -Infinity };
  for (let index = 0; index < values.length; index += 3) {
    for (let axis = 0; axis < 3; axis++) {
      const value = Number(values[index + axis]);
      if (!Number.isFinite(value)) return null;
      const key = axis === 0 ? 'x' : axis === 1 ? 'y' : 'z';
      bounds[`${key}Min`] = Math.min(bounds[`${key}Min`], value);
      bounds[`${key}Max`] = Math.max(bounds[`${key}Max`], value);
    }
  }
  if (['x', 'y', 'z'].filter(axis => bounds[`${axis}Max`] - bounds[`${axis}Min`] >= 1e-8).length < 2) return null;
  return bounds;
}

export function normalizeBoxUVBounds(value, fallback = null) {
  const candidate = value && typeof value === 'object' ? value : fallback;
  if (!candidate) return null;
  const keys = ['xMin', 'xMax', 'yMin', 'yMax', 'zMin', 'zMax'];
  const values = keys.map(key => Number(candidate[key]));
  if (values.some(number => !Number.isFinite(number))) return null;
  const bounds = Object.fromEntries(keys.map((key, index) => [key, values[index]]));
  if (['x', 'y', 'z'].some(axis => bounds[`${axis}Max`] < bounds[`${axis}Min`] - 1e-8)) return null;
  if (['x', 'y', 'z'].filter(axis => bounds[`${axis}Max`] - bounds[`${axis}Min`] >= 1e-8).length < 2) return null;
  return bounds;
}

/** Cylinder bounds retain the local-space axial choice across rebuilds and separation. */
export function calculateCylinderUVBounds(positions) {
  const bounds = calculateBoxUVBounds(positions);
  if (!bounds) return null;
  const extents = ['z', 'y', 'x'].map(axis => ({ axis, extent: bounds[`${axis}Max`] - bounds[`${axis}Min`] }));
  extents.sort((a, b) => b.extent - a.extent || ['z', 'y', 'x'].indexOf(a.axis) - ['z', 'y', 'x'].indexOf(b.axis));
  return { ...bounds, axis: extents[0].axis };
}

export function normalizeCylinderUVBounds(value, fallback = null) {
  const candidate = value && typeof value === 'object' ? value : fallback;
  const bounds = normalizeBoxUVBounds(candidate);
  if (!bounds) return null;
  const axis = ['x', 'y', 'z'].includes(candidate.axis) ? candidate.axis : calculateCylinderUVBoundsFromBounds(bounds).axis;
  return { ...bounds, axis };
}

function calculateCylinderUVBoundsFromBounds(bounds) {
  const extents = ['z', 'y', 'x'].map(axis => ({ axis, extent: bounds[`${axis}Max`] - bounds[`${axis}Min`] }));
  extents.sort((a, b) => b.extent - a.extent || ['z', 'y', 'x'].indexOf(a.axis) - ['z', 'y', 'x'].indexOf(b.axis));
  return { axis: extents[0].axis };
}

/** Spherical projection uses a retained local-space bounding box to keep its center stable. */
export function calculateSphereUVBounds(positions) {
  return calculateBoxUVBounds(positions);
}

export function normalizeSphereUVBounds(value, fallback = null) {
  return normalizeBoxUVBounds(value, fallback);
}

/**
 * Build a cube-net layout with one UV island per dominant face direction.
 * UVs are emitted per triangle corner because adjacent faces need distinct seam coordinates.
 */
export function calculateBoxUVs(positions, indices, boundsValue = null, padding = 0.0125) {
  const values = positions?.array || positions;
  const indexValues = indices?.array || indices;
  if (!values || values.length < 9 || values.length % 3 !== 0 || !indexValues || indexValues.length < 3 || indexValues.length % 3 !== 0) return null;
  const bounds = normalizeBoxUVBounds(boundsValue, calculateBoxUVBounds(values));
  if (!bounds) return null;
  const axes = [
    { u: 'y', v: 'z', uAxis: 1, vAxis: 2,
      negative: { column: 0, row: 1, flipU: false, flipV: false },
      positive: { column: 2, row: 1, flipU: true, flipV: false } },
    { u: 'x', v: 'z', uAxis: 0, vAxis: 2,
      positive: { column: 1, row: 1, flipU: false, flipV: false },
      negative: { column: 3, row: 1, flipU: true, flipV: false } },
    { u: 'y', v: 'x', uAxis: 1, vAxis: 0,
      positive: { column: 2, row: 0, flipU: true, flipV: true },
      negative: { column: 2, row: 2, flipU: true, flipV: false } }
  ];
  const safePadding = clamp(finite(padding, 0.0125), 0, 0.08);
  const tile = 0.25;
  const inner = tile * (1 - safePadding * 2);
  const output = new Float32Array(indexValues.length * 2);
  const extent = axis => Math.max(1e-8, bounds[`${axis}Max`] - bounds[`${axis}Min`]);
  for (let triangle = 0; triangle < indexValues.length / 3; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indexValues[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id * 3 + 2 >= values.length)) return null;
    const a = ids[0] * 3, b = ids[1] * 3, c = ids[2] * 3;
    const abx = values[b] - values[a], aby = values[b + 1] - values[a + 1], abz = values[b + 2] - values[a + 2];
    const acx = values[c] - values[a], acy = values[c + 1] - values[a + 1], acz = values[c + 2] - values[a + 2];
    const normal = [aby * acz - abz * acy, abz * acx - abx * acz, abx * acy - aby * acx];
    const absolute = normal.map(Math.abs);
    let axis = absolute.indexOf(Math.max(...absolute));
    if (absolute[axis] < 1e-10) axis = 2;
    const positive = normal[axis] >= 0;
    const projection = axes[axis];
    const face = positive ? projection.positive : projection.negative;
    const uMin = bounds[`${projection.u}Min`], uExtent = extent(projection.u);
    const vMin = bounds[`${projection.v}Min`], vExtent = extent(projection.v);
    const tileU = face.column * tile;
    const tileV = 1 - (face.row + 1) * tile;
    for (let corner = 0; corner < 3; corner++) {
      const offset = ids[corner] * 3;
      let localU = clamp((values[offset + projection.uAxis] - uMin) / uExtent, 0, 1);
      let localV = clamp((values[offset + projection.vAxis] - vMin) / vExtent, 0, 1);
      // Orient each face toward its neighboring squares in the unfolded cube net.
      if (face.flipU) localU = 1 - localU;
      if (face.flipV) localV = 1 - localV;
      const out = (triangle * 3 + corner) * 2;
      output[out] = tileU + safePadding * tile + localU * inner;
      output[out + 1] = tileV + safePadding * tile + localV * inner;
    }
  }
  return output;
}

/** Split only vertices whose UV coordinates diverge at seams; preserve indexed triangles and groups. */
function applyCornerUVs(THREE, geometry, positions, indices, uvs) {
  if (!THREE?.BufferGeometry || !THREE?.BufferAttribute || !geometry?.setAttribute || !geometry?.setIndex) return null;
  const indexValues = indices?.array || indices;
  const positionAttribute = geometry.getAttribute?.('position');
  const positionValues = positions?.array || positions;
  const geometryIndex = geometry.getIndex?.() || geometry.index;
  const geometryIndexValues = geometryIndex?.array || geometryIndex;
  if (!uvs || !positionAttribute?.array || positionAttribute.itemSize !== 3 || positionAttribute.count * 3 !== positionValues?.length) return null;
  if (!indexValues || !geometryIndexValues || geometryIndexValues.length !== indexValues.length || uvs.length !== indexValues.length * 2) return null;
  if (indexValues.some((index, offset) => !Number.isInteger(Number(index)) || Number(index) < 0 || Number(index) >= positionAttribute.count || Number(geometryIndexValues[offset]) !== Number(index))) return null;
  if (Object.values(geometry.morphAttributes || {}).some(attributes => attributes?.length)) return null;
  geometry.computeVertexNormals?.();
  const sourceAttributes = Object.entries(geometry.attributes || {});
  if (!sourceAttributes.length || sourceAttributes.some(([, attribute]) => !attribute?.array || !Number.isInteger(attribute.itemSize) || attribute.count !== positionAttribute.count)) return null;

  const vertexByCorner = new Map();
  const sourceVertices = [];
  const splitIndices = new Uint32Array(indexValues.length);
  const splitUVs = [];
  for (let corner = 0; corner < indexValues.length; corner++) {
    const sourceVertex = Number(indexValues[corner]);
    const u = Number(uvs[corner * 2]), v = Number(uvs[corner * 2 + 1]);
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    const key = `${sourceVertex}:${u}:${v}`;
    let targetVertex = vertexByCorner.get(key);
    if (targetVertex === undefined) {
      targetVertex = sourceVertices.length;
      vertexByCorner.set(key, targetVertex);
      sourceVertices.push(sourceVertex);
      splitUVs.push(u, v);
    }
    splitIndices[corner] = targetVertex;
  }

  const split = new THREE.BufferGeometry();
  for (const [name, attribute] of sourceAttributes) {
    const { array, itemSize, normalized } = attribute;
    const output = new array.constructor(sourceVertices.length * itemSize);
    for (let vertex = 0; vertex < sourceVertices.length; vertex++) {
      const sourceOffset = sourceVertices[vertex] * itemSize;
      const targetOffset = vertex * itemSize;
      for (let component = 0; component < itemSize; component++) output[targetOffset + component] = array[sourceOffset + component];
    }
    split.setAttribute(name, new THREE.BufferAttribute(output, itemSize, normalized));
  }
  split.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(splitUVs), 2));
  split.setIndex(new THREE.BufferAttribute(splitIndices, 1));
  split.groups = (geometry.groups || []).map(group => ({ ...group }));
  split.drawRange = { ...(geometry.drawRange || { start: 0, count: Infinity }) };
  split.name = geometry.name || '';
  split.userData = { ...(geometry.userData || {}) };
  const inheritedSourceVertices = geometry.userData?.bl3ndUVSourceVertices;
  split.userData.bl3ndUVSourceVertices = new Uint32Array(sourceVertices.map(vertex => {
    const source = inheritedSourceVertices?.[vertex];
    return Number.isInteger(Number(source)) && Number(source) >= 0 ? Number(source) : vertex;
  }));
  return split;
}

export function applyBoxUVs(THREE, geometry, positions, indices, boundsValue = null) {
  return applyCornerUVs(THREE, geometry, positions, indices, calculateBoxUVs(positions, indices, boundsValue));
}

/**
 * Cylindrical unwrap: one rectangular side strip plus two small circular cap islands.
 * The angular seam is split per triangle, without flattening all mesh attributes.
 */
export function calculateCylinderUVs(positions, indices, boundsValue = null, padding = 0.0125) {
  const values = positions?.array || positions;
  const indexValues = indices?.array || indices;
  if (!values || values.length < 9 || values.length % 3 !== 0 || !indexValues || indexValues.length < 3 || indexValues.length % 3 !== 0) return null;
  const bounds = normalizeCylinderUVBounds(boundsValue, calculateCylinderUVBounds(values));
  if (!bounds) return null;
  const axis = bounds.axis;
  const axes = axis === 'x' ? ['y', 'z'] : axis === 'y' ? ['x', 'z'] : ['x', 'y'];
  const axisIndex = axis === 'x' ? 0 : axis === 'y' ? 1 : 2;
  const radialIndices = axes.map(item => item === 'x' ? 0 : item === 'y' ? 1 : 2);
  const center = key => (bounds[`${key}Min`] + bounds[`${key}Max`]) * 0.5;
  const extent = key => Math.max(1e-8, bounds[`${key}Max`] - bounds[`${key}Min`]);
  const centerA = center(axes[0]), centerB = center(axes[1]);
  const extentA = extent(axes[0]), extentB = extent(axes[1]);
  const axialMin = bounds[`${axis}Min`], axialExtent = extent(axis);
  const safePadding = clamp(finite(padding, 0.0125), 0, 0.08);
  const output = new Float32Array(indexValues.length * 2);
  const centerForCap = sign => sign > 0 ? [0.25, 0.82] : [0.75, 0.18];
  for (let triangle = 0; triangle < indexValues.length / 3; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indexValues[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id * 3 + 2 >= values.length)) return null;
    const offsets = ids.map(id => id * 3);
    const a = offsets[0], b = offsets[1], c = offsets[2];
    const ab = [values[b]-values[a], values[b+1]-values[a+1], values[b+2]-values[a+2]];
    const ac = [values[c]-values[a], values[c+1]-values[a+1], values[c+2]-values[a+2]];
    const normal = [ab[1]*ac[2]-ab[2]*ac[1], ab[2]*ac[0]-ab[0]*ac[2], ab[0]*ac[1]-ab[1]*ac[0]];
    const normalLength = Math.hypot(...normal);
    const isCap = normalLength > 1e-10 && Math.abs(normal[axisIndex]) / normalLength >= 0.72;
    if (isCap) {
      const [capU, capV] = centerForCap(normal[axisIndex] >= 0 ? 1 : -1);
      const radiusU = 0.145 * (1 - safePadding * 2);
      const radiusV = 0.145 * (1 - safePadding * 2);
      for (let corner = 0; corner < 3; corner++) {
        const offset = offsets[corner];
        const u = (values[offset + radialIndices[0]] - centerA) / extentA;
        const v = (values[offset + radialIndices[1]] - centerB) / extentB;
        const out = (triangle * 3 + corner) * 2;
        output[out] = capU + u * 2 * radiusU;
        output[out + 1] = capV - v * 2 * radiusV;
      }
      continue;
    }
    const angles = offsets.map(offset => Math.atan2(
      (values[offset + radialIndices[1]] - centerB) / extentB,
      (values[offset + radialIndices[0]] - centerA) / extentA
    ) / (Math.PI * 2) + 0.5);
    const minU = Math.min(...angles), maxU = Math.max(...angles);
    if (maxU - minU > 0.5) {
      for (let corner = 0; corner < 3; corner++) if (angles[corner] < 0.5) angles[corner] += 1;
    }
    for (let corner = 0; corner < 3; corner++) {
      const offset = offsets[corner];
      const out = (triangle * 3 + corner) * 2;
      output[out] = safePadding + angles[corner] * (1 - safePadding * 2);
      const axial = clamp((values[offset + axisIndex] - axialMin) / axialExtent, 0, 1);
      output[out + 1] = 0.28 + safePadding + axial * (0.44 - safePadding * 2);
    }
  }
  return output;
}

export function applyCylinderUVs(THREE, geometry, positions, indices, boundsValue = null) {
  return applyCornerUVs(THREE, geometry, positions, indices, calculateCylinderUVs(positions, indices, boundsValue));
}

/**
 * Spherical longitude/latitude projection with a per-triangle longitude seam and stable pole UVs.
 * The sphere is oriented around local Z, matching the application's Z-up modeling convention.
 */
export function calculateSphereUVs(positions, indices, boundsValue = null, padding = 0.0125) {
  const values = positions?.array || positions;
  const indexValues = indices?.array || indices;
  if (!values || values.length < 9 || values.length % 3 !== 0 || !indexValues || indexValues.length < 3 || indexValues.length % 3 !== 0) return null;
  const bounds = normalizeSphereUVBounds(boundsValue, calculateSphereUVBounds(values));
  if (!bounds) return null;
  const center = ['x','y','z'].map(axis => (bounds[`${axis}Min`] + bounds[`${axis}Max`]) * 0.5);
  const radius = Math.max(...['x','y','z'].map(axis => bounds[`${axis}Max`] - bounds[`${axis}Min`])) * 0.5;
  if (!Number.isFinite(radius) || radius < 1e-8) return null;
  const safePadding = clamp(finite(padding, 0.0125), 0, 0.08);
  const output = new Float32Array(indexValues.length * 2);
  for (let triangle = 0; triangle < indexValues.length / 3; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indexValues[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id * 3 + 2 >= values.length)) return null;
    const offsets = ids.map(id => id * 3);
    const radial = offsets.map(offset => Math.hypot(values[offset] - center[0], values[offset + 1] - center[1]));
    const longitude = offsets.map((offset, corner) => {
      if (radial[corner] <= radius * 1e-7) return null;
      return Math.atan2(values[offset + 1] - center[1], values[offset] - center[0]) / (Math.PI * 2) + 0.5;
    });
    const validLongitude = longitude.filter(value => value !== null);
    if (!validLongitude.length) return null;
    if (Math.max(...validLongitude) - Math.min(...validLongitude) > 0.5) {
      for (let corner = 0; corner < 3; corner++) if (longitude[corner] !== null && longitude[corner] < 0.5) longitude[corner] += 1;
    }
    const adjustedLongitudes = longitude.filter(value => value !== null);
    const poleU = adjustedLongitudes.reduce((sum, value) => sum + value, 0) / adjustedLongitudes.length;
    for (let corner = 0; corner < 3; corner++) {
      const offset = offsets[corner];
      const z = clamp((values[offset + 2] - center[2]) / radius, -1, 1);
      const out = (triangle * 3 + corner) * 2;
      const u = longitude[corner] ?? poleU;
      output[out] = safePadding + u * (1 - safePadding * 2);
      output[out + 1] = safePadding + (Math.acos(z) / Math.PI) * (1 - safePadding * 2);
    }
  }
  return output;
}

export function applySphereUVs(THREE, geometry, positions, indices, boundsValue = null) {
  return applyCornerUVs(THREE, geometry, positions, indices, calculateSphereUVs(positions, indices, boundsValue));
}

/** Apply a reversible object-level UV transform around the center of the 0–1 tile. */
export function applyUVTransform(geometry, value = UV_TRANSFORM_DEFAULTS) {
  const attribute = geometry?.getAttribute?.('uv');
  if (!attribute?.array || attribute.itemSize !== 2) return false;
  const settings = normalizeUVTransform(value);
  const radians = settings.rotation * Math.PI / 180;
  const cosine = Math.cos(radians), sine = Math.sin(radians);
  const values = attribute.array;
  for (let index = 0; index < attribute.count; index++) {
    const u = (values[index * 2] - 0.5) * settings.scaleU;
    const v = (values[index * 2 + 1] - 0.5) * settings.scaleV;
    values[index * 2] = cosine * u - sine * v + 0.5 + settings.offsetU;
    values[index * 2 + 1] = sine * u + cosine * v + 0.5 + settings.offsetV;
  }
  attribute.needsUpdate = true;
  return true;
}

/** Return bounded UV triangle-edge pairs for the lightweight Scene-panel preview. */
export function buildUVPreviewSegments(geometry, maxTriangles = 5000) {
  const uv = geometry?.getAttribute?.('uv');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indexArray = index?.array || index;
  if (!uv?.array || uv.itemSize !== 2 || !Number.isInteger(uv.count) || uv.count < 3) {
    return { segments: new Float32Array(), triangles: 0, sampledTriangles: 0 };
  }
  const count = indexArray?.length ? Math.floor(indexArray.length / 3) : Math.floor(uv.count / 3);
  if (!count) return { segments: new Float32Array(), triangles: 0, sampledTriangles: 0 };
  const limit = Math.max(1, Math.floor(finite(maxTriangles, 5000)));
  const step = Math.max(1, Math.ceil(count / limit));
  const sampledTriangles = Math.ceil(count / step);
  const segments = new Float32Array(sampledTriangles * 12);
  let offset = 0;
  const vertexAt = (triangle, corner) => indexArray?.length
    ? Number(indexArray[triangle * 3 + corner])
    : triangle * 3 + corner;
  for (let triangle = 0; triangle < count; triangle += step) {
    const ids = [vertexAt(triangle, 0), vertexAt(triangle, 1), vertexAt(triangle, 2)];
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= uv.count)) continue;
    for (let edge = 0; edge < 3; edge++) {
      const a = ids[edge], b = ids[(edge + 1) % 3];
      segments[offset++] = uv.array[a * 2];
      segments[offset++] = uv.array[a * 2 + 1];
      segments[offset++] = uv.array[b * 2];
      segments[offset++] = uv.array[b * 2 + 1];
    }
  }
  return { segments: segments.slice(0, offset), triangles: count, sampledTriangles: offset / 12 };
}

const UV_CORNER_OVERRIDE_MAX_VALUES = 150000;

/** Validate the per-triangle-corner UV payload used by editable island layouts. */
export function normalizeUVCornerOverrides(value, expectedLength, maxValues = UV_CORNER_OVERRIDE_MAX_VALUES) {
  if ((!Array.isArray(value) && !ArrayBuffer.isView(value)) || !Number.isInteger(expectedLength) || expectedLength < 6 || expectedLength > maxValues || value.length !== expectedLength) return null;
  const output = new Float32Array(expectedLength);
  for (let index = 0; index < expectedLength; index++) {
    const number = Number(value[index]);
    if (!Number.isFinite(number) || Math.abs(number) > 16) return null;
    output[index] = number;
  }
  return output;
}

/** Apply a persisted per-corner UV layout, splitting only vertices at edited seams. */
export function applyUVCornerOverrides(THREE, geometry, cornerUVs) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  const positions = position?.array;
  const normalized = normalizeUVCornerOverrides(cornerUVs, indices?.length * 2);
  if (!normalized || !positions || !indices) return null;
  return applyCornerUVs(THREE, geometry, positions, indices, normalized);
}

/** Read UVs in render-triangle order so seam-split meshes remain editable. */
export function readUVCornerCoordinates(geometry) {
  const uv = geometry?.getAttribute?.('uv');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  if (!uv?.array || uv.itemSize !== 2 || !indices?.length || indices.length % 3 !== 0) return null;
  const output = new Float32Array(indices.length * 2);
  for (let corner = 0; corner < indices.length; corner++) {
    const vertex = Number(indices[corner]);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= uv.count) return null;
    output[corner * 2] = uv.array[vertex * 2];
    output[corner * 2 + 1] = uv.array[vertex * 2 + 1];
  }
  return output;
}

/**
 * Detect UV islands by shared mesh edges whose endpoint UVs also match.
 * A geometric edge with different endpoint UVs is therefore a cut seam.
 */
function positionKeyAt(position, vertex) {
  const values = position?.array;
  const itemSize = position?.itemSize;
  if (!values || itemSize !== 3 || !Number.isInteger(vertex) || vertex < 0 || vertex * 3 + 2 >= values.length) return null;
  const coordinates = [values[vertex * 3], values[vertex * 3 + 1], values[vertex * 3 + 2]].map(Number);
  if (!coordinates.every(Number.isFinite)) return null;
  return coordinates.map(value => Math.round(value * 100000)).join(',');
}

function seamPositionEdgeKey(first, second) {
  if (!first || !second) return null;
  return first < second ? `${first}~${second}` : `${second}~${first}`;
}

/**
 * Detect UV islands by shared geometric edges whose endpoint UVs match.
 * Explicit seam edges break connectivity even before their UV corners are separated.
 * seamEdges contains pairs of local-space XYZ endpoint arrays from the source HalfEdge mesh.
 */
export function buildUVIslands(geometry, maxTriangles = 25000, seamEdges = []) {
  const uv = geometry?.getAttribute?.('uv');
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  if (!uv?.array || uv.itemSize !== 2 || !indices?.length || indices.length % 3 !== 0) {
    return { islands: [], triangleCount: 0, truncated: false };
  }
  const triangleCount = indices.length / 3;
  const limit = Math.max(1, Math.floor(finite(maxTriangles, 25000)));
  if (triangleCount > limit) return { islands: [], triangleCount, truncated: true };
  const positions = position?.array;
  const seamKeys = new Set();
  if (Array.isArray(seamEdges)) {
    for (const pair of seamEdges) {
      if (!Array.isArray(pair) || pair.length !== 2) continue;
      const endpointKey = point => Array.isArray(point) && point.length >= 3 && point.slice(0, 3).every(value => Number.isFinite(Number(value)))
        ? point.slice(0, 3).map(value => Math.round(Number(value) * 100000)).join(',') : null;
      const key = seamPositionEdgeKey(endpointKey(pair[0]), endpointKey(pair[1]));
      if (key) seamKeys.add(key);
    }
  }
  const vertexKey = vertex => {
    const px = positions && position.itemSize === 3 ? positions[vertex * 3] : 0;
    const py = positions && position.itemSize === 3 ? positions[vertex * 3 + 1] : 0;
    const pz = positions && position.itemSize === 3 ? positions[vertex * 3 + 2] : 0;
    const u = uv.array[vertex * 2], v = uv.array[vertex * 2 + 1];
    if (![px, py, pz, u, v].every(Number.isFinite)) return null;
    const quantize = value => Math.round(value * 100000);
    return `${quantize(px)},${quantize(py)},${quantize(pz)}|${quantize(u)},${quantize(v)}`;
  };
  const parent = new Int32Array(triangleCount);
  const rank = new Uint8Array(triangleCount);
  for (let triangle = 0; triangle < triangleCount; triangle++) parent[triangle] = triangle;
  const find = value => {
    let root = value;
    while (parent[root] !== root) root = parent[root];
    while (parent[value] !== value) { const next = parent[value]; parent[value] = root; value = next; }
    return root;
  };
  const union = (a, b) => {
    let rootA = find(a), rootB = find(b);
    if (rootA === rootB) return;
    if (rank[rootA] < rank[rootB]) [rootA, rootB] = [rootB, rootA];
    parent[rootB] = rootA;
    if (rank[rootA] === rank[rootB]) rank[rootA]++;
  };
  const edges = new Map();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indices[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= uv.count)) continue;
    const keys = ids.map(vertexKey);
    if (keys.some(key => key === null)) continue;
    for (let edge = 0; edge < 3; edge++) {
      const firstVertex = ids[edge], secondVertex = ids[(edge + 1) % 3];
      const geometricKey = seamPositionEdgeKey(positionKeyAt(position, firstVertex), positionKeyAt(position, secondVertex));
      if (geometricKey && seamKeys.has(geometricKey)) continue;
      const a = keys[edge], b = keys[(edge + 1) % 3];
      const key = a < b ? `${a}~${b}` : `${b}~${a}`;
      const adjacent = edges.get(key);
      if (adjacent === undefined) edges.set(key, triangle);
      else union(triangle, adjacent);
    }
  }
  const byRoot = new Map();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const root = find(triangle);
    let island = byRoot.get(root);
    if (!island) {
      island = { id: -1, triangleIndices: [], cornerIndices: [], minU: Infinity, minV: Infinity, maxU: -Infinity, maxV: -Infinity, area: 0 };
      byRoot.set(root, island);
    }
    island.triangleIndices.push(triangle);
    for (let corner = 0; corner < 3; corner++) {
      const cornerIndex = triangle * 3 + corner;
      const vertex = Number(indices[cornerIndex]);
      const u = uv.array[vertex * 2], v = uv.array[vertex * 2 + 1];
      island.cornerIndices.push(cornerIndex);
      island.minU = Math.min(island.minU, u); island.maxU = Math.max(island.maxU, u);
      island.minV = Math.min(island.minV, v); island.maxV = Math.max(island.maxV, v);
    }
    const a = Number(indices[triangle * 3]), b = Number(indices[triangle * 3 + 1]), c = Number(indices[triangle * 3 + 2]);
    const au = uv.array[a * 2], av = uv.array[a * 2 + 1];
    const bu = uv.array[b * 2], bv = uv.array[b * 2 + 1];
    const cu = uv.array[c * 2], cv = uv.array[c * 2 + 1];
    island.area += Math.abs((bu - au) * (cv - av) - (bv - av) * (cu - au)) * 0.5;
  }
  const islands = [...byRoot.values()].sort((a, b) => a.triangleIndices[0] - b.triangleIndices[0]);
  islands.forEach((island, id) => {
    island.id = id;
    island.width = Math.max(0, island.maxU - island.minU);
    island.height = Math.max(0, island.maxV - island.minV);
  });
  return { islands, triangleCount, truncated: false };
}

/** Hit-test a UV coordinate against island triangles; later islands win on overlaps. */
export function findUVIslandAtPoint(geometry, islands, u, v) {
  const uv = geometry?.getAttribute?.('uv');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  if (!uv?.array || !indices || !Number.isFinite(u) || !Number.isFinite(v)) return -1;
  for (let islandIndex = (islands?.length || 0) - 1; islandIndex >= 0; islandIndex--) {
    const island = islands[islandIndex];
    for (const triangle of island.triangleIndices) {
      const ids = [0, 1, 2].map(corner => Number(indices[triangle * 3 + corner]));
      const [a, b, c] = ids.map(id => [uv.array[id * 2], uv.array[id * 2 + 1]]);
      const denominator = (b[1] - c[1]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[1] - c[1]);
      if (Math.abs(denominator) < 1e-12) continue;
      const first = ((b[1] - c[1]) * (u - c[0]) + (c[0] - b[0]) * (v - c[1])) / denominator;
      const second = ((c[1] - a[1]) * (u - c[0]) + (a[0] - c[0]) * (v - c[1])) / denominator;
      const third = 1 - first - second;
      if (first >= -1e-5 && second >= -1e-5 && third >= -1e-5) return islandIndex;
    }
  }
  return -1;
}

export function translateUVIslandCorners(cornerUVs, island, deltaU, deltaV) {
  if (!cornerUVs || !island?.cornerIndices || !Number.isFinite(deltaU) || !Number.isFinite(deltaV)) return null;
  const output = new Float32Array(cornerUVs);
  for (const corner of island.cornerIndices) {
    if (!Number.isInteger(corner) || corner < 0 || corner * 2 + 1 >= output.length) return null;
    output[corner * 2] = clamp(output[corner * 2] + deltaU, -15.99, 15.99);
    output[corner * 2 + 1] = clamp(output[corner * 2 + 1] + deltaV, -15.99, 15.99);
  }
  return output.every(Number.isFinite) ? output : null;
}

/** Rotate and uniformly scale one selected UV island around its own bounds center. */
export function transformUVIslandCorners(cornerUVs, island, { scale = 1, rotation = 0 } = {}) {
  if (!cornerUVs || !island?.cornerIndices?.length || !Number.isFinite(Number(scale)) || !Number.isFinite(Number(rotation))) return null;
  const safeScale = clamp(Number(scale), 0.1, 4);
  const safeRotation = clamp(Number(rotation), -180, 180) * Math.PI / 180;
  const centerU = (Number(island.minU) + Number(island.maxU)) * 0.5;
  const centerV = (Number(island.minV) + Number(island.maxV)) * 0.5;
  if (!Number.isFinite(centerU) || !Number.isFinite(centerV)) return null;
  const cosine = Math.cos(safeRotation), sine = Math.sin(safeRotation);
  const output = new Float32Array(cornerUVs);
  for (const corner of island.cornerIndices) {
    if (!Number.isInteger(corner) || corner < 0 || corner * 2 + 1 >= output.length) return null;
    const u = (Number(cornerUVs[corner * 2]) - centerU) * safeScale;
    const v = (Number(cornerUVs[corner * 2 + 1]) - centerV) * safeScale;
    const nextU = centerU + cosine * u - sine * v;
    const nextV = centerV + sine * u + cosine * v;
    if (!Number.isFinite(nextU) || !Number.isFinite(nextV)) return null;
    output[corner * 2] = clamp(nextU, -15.99, 15.99);
    output[corner * 2 + 1] = clamp(nextV, -15.99, 15.99);
  }
  return output;
}

function uvTriangleIntersectionArea(first, second) {
  const cross = (a, b, point) => (b[0] - a[0]) * (point[1] - a[1]) - (b[1] - a[1]) * (point[0] - a[0]);
  const signedArea = second.reduce((sum, point, index) => {
    const next = second[(index + 1) % second.length];
    return sum + point[0] * next[1] - next[0] * point[1];
  }, 0);
  if (Math.abs(signedArea) < 1e-12) return 0;
  const orientation = signedArea > 0 ? 1 : -1;
  let polygon = first.map(point => [...point]);
  for (let edge = 0; edge < 3 && polygon.length; edge++) {
    const a = second[edge], b = second[(edge + 1) % 3];
    const clipped = [];
    for (let index = 0; index < polygon.length; index++) {
      const current = polygon[index], previous = polygon[(index + polygon.length - 1) % polygon.length];
      const currentSide = orientation * cross(a, b, current);
      const previousSide = orientation * cross(a, b, previous);
      const currentInside = currentSide >= -1e-10;
      const previousInside = previousSide >= -1e-10;
      if (currentInside !== previousInside) {
        const denominator = previousSide - currentSide;
        const t = Math.abs(denominator) < 1e-14 ? 0 : previousSide / denominator;
        clipped.push([
          previous[0] + (current[0] - previous[0]) * t,
          previous[1] + (current[1] - previous[1]) * t
        ]);
      }
      if (currentInside) clipped.push(current);
    }
    polygon = clipped;
  }
  if (polygon.length < 3) return 0;
  let area = 0;
  for (let index = 0; index < polygon.length; index++) {
    const a = polygon[index], b = polygon[(index + 1) % polygon.length];
    area += a[0] * b[1] - b[0] * a[1];
  }
  return Math.abs(area) * 0.5;
}

/**
 * Find positive-area overlaps between UV triangles. A bounded U-sweep plus
 * triangle clipping avoids the quadratic cost of a naive all-pairs scan.
 */
export function analyzeUVOverlaps(geometry, islands, {
  cornerUVs = null,
  maxTriangles = 6000,
  maxComparisons = 120000,
  areaEpsilon = 1e-7
} = {}) {
  const uv = geometry?.getAttribute?.('uv');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  if (!uv?.array || uv.itemSize !== 2 || !indices?.length || indices.length % 3 !== 0 || !Array.isArray(islands) || !islands.length) {
    return { islandIds: [], pairs: [], triangleCount: 0, checkedTriangles: 0, testedPairs: 0, overlappingTrianglePairs: 0, truncated: false };
  }
  const triangleCount = indices.length / 3;
  const corners = cornerUVs?.length === indices.length * 2 ? cornerUVs : null;
  const limit = Math.max(1, Math.floor(finite(maxTriangles, 6000)));
  const step = Math.max(1, Math.ceil(triangleCount / limit));
  const islandByTriangle = new Int32Array(triangleCount).fill(-1);
  for (const island of islands) for (const triangle of island.triangleIndices || []) {
    if (Number.isInteger(triangle) && triangle >= 0 && triangle < triangleCount) islandByTriangle[triangle] = island.id;
  }
  const triangles = [];
  const readCorner = (triangle, corner) => {
    const cornerIndex = triangle * 3 + corner;
    if (corners) return [Number(corners[cornerIndex * 2]), Number(corners[cornerIndex * 2 + 1])];
    const vertex = Number(indices[cornerIndex]);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex >= uv.count) return null;
    return [Number(uv.array[vertex * 2]), Number(uv.array[vertex * 2 + 1])];
  };
  for (let triangle = 0; triangle < triangleCount; triangle += step) {
    const points = [0, 1, 2].map(corner => readCorner(triangle, corner));
    if (points.some(point => !point || !point.every(Number.isFinite))) continue;
    const minU = Math.min(...points.map(point => point[0]));
    const maxU = Math.max(...points.map(point => point[0]));
    const minV = Math.min(...points.map(point => point[1]));
    const maxV = Math.max(...points.map(point => point[1]));
    if ((maxU - minU) * (maxV - minV) <= areaEpsilon) continue;
    triangles.push({ triangle, island: islandByTriangle[triangle], points, minU, maxU, minV, maxV });
  }
  triangles.sort((a, b) => a.minU - b.minU || a.minV - b.minV || a.triangle - b.triangle);
  const pairs = new Map();
  const islandIds = new Set();
  let testedPairs = 0, overlappingTrianglePairs = 0, truncated = step > 1;
  outer: for (let firstIndex = 0; firstIndex < triangles.length; firstIndex++) {
    const first = triangles[firstIndex];
    for (let secondIndex = firstIndex + 1; secondIndex < triangles.length; secondIndex++) {
      const second = triangles[secondIndex];
      if (second.minU >= first.maxU - 1e-10) break;
      if (second.maxV <= first.minV + 1e-10 || second.minV >= first.maxV - 1e-10) continue;
      if (first.island < 0 || second.island < 0) continue;
      testedPairs++;
      if (testedPairs > Math.max(1, Math.floor(finite(maxComparisons, 120000)))) {
        truncated = true;
        break outer;
      }
      const area = uvTriangleIntersectionArea(first.points, second.points);
      if (area <= areaEpsilon) continue;
      const islandA = Math.min(first.island, second.island);
      const islandB = Math.max(first.island, second.island);
      const key = `${islandA}:${islandB}`;
      let pair = pairs.get(key);
      if (!pair) {
        pair = { islandA, islandB, trianglePairs: 0, totalArea: 0, maxArea: 0 };
        pairs.set(key, pair);
      }
      pair.trianglePairs++;
      pair.totalArea += area;
      pair.maxArea = Math.max(pair.maxArea, area);
      islandIds.add(first.island); islandIds.add(second.island);
      overlappingTrianglePairs++;
    }
  }
  const orderedPairs = [...pairs.values()].sort((a, b) => b.trianglePairs - a.trianglePairs || b.totalArea - a.totalArea || a.islandA - b.islandA || a.islandB - b.islandB);
  return {
    islandIds: [...islandIds].sort((a, b) => a - b),
    pairs: orderedPairs,
    triangleCount,
    checkedTriangles: triangles.length,
    testedPairs,
    overlappingTrianglePairs,
    truncated
  };
}


function polygonPackShape(item, cornerUVs, triangleLimit) {
  const island = item.island;
  if (!Array.isArray(island.triangleIndices) || !island.triangleIndices.length
    || island.triangleIndices.length > triangleLimit) return null;
  const expected = new Set();
  const triangles = [];
  const pointMap = new Map();
  const minU = Number(island.minU), minV = Number(island.minV);
  for (const triangle of island.triangleIndices) {
    if (!Number.isInteger(triangle) || triangle < 0 || triangle * 6 + 5 >= cornerUVs.length) return null;
    const ids = [triangle * 3, triangle * 3 + 1, triangle * 3 + 2];
    for (const corner of ids) {
      if (expected.has(corner)) return null;
      expected.add(corner);
      const x = Number(cornerUVs[corner * 2]) - minU;
      const y = Number(cornerUVs[corner * 2 + 1]) - minV;
      if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
      const key = `${Math.round(x * 1e6)},${Math.round(y * 1e6)}`;
      if (!pointMap.has(key)) pointMap.set(key, { x, y });
    }
    const points = ids.map(corner => ({
      x: Number(cornerUVs[corner * 2]) - minU,
      y: Number(cornerUVs[corner * 2 + 1]) - minV
    }));
    const area = (points[1].x - points[0].x) * (points[2].y - points[0].y)
      - (points[1].y - points[0].y) * (points[2].x - points[0].x);
    if (!Number.isFinite(area) || Math.abs(area) <= 1e-12) return null;
    triangles.push(points);
  }
  if (expected.size !== island.cornerIndices.length
    || island.cornerIndices.some(corner => !expected.has(corner))) return null;
  const allPoints = [...pointMap.values()].sort((a, b) => a.y - b.y || a.x - b.x);
  const sampled = [];
  const sampleLimit = 24;
  if (allPoints.length <= sampleLimit) sampled.push(...allPoints);
  else {
    for (let index = 0; index < sampleLimit; index++) {
      const point = allPoints[Math.floor(index * (allPoints.length - 1) / (sampleLimit - 1))];
      if (!sampled.length || point !== sampled[sampled.length - 1]) sampled.push(point);
    }
  }
  return { triangles, points: sampled };
}

function polygonPointSegmentDistanceSquared(point, first, second) {
  const dx = second.x - first.x, dy = second.y - first.y;
  const lengthSquared = dx * dx + dy * dy;
  const t = lengthSquared > 1e-16
    ? Math.max(0, Math.min(1, ((point.x - first.x) * dx + (point.y - first.y) * dy) / lengthSquared)) : 0;
  const x = first.x + dx * t, y = first.y + dy * t;
  return (point.x - x) ** 2 + (point.y - y) ** 2;
}

function polygonOrientation(a, b, c) {
  return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
}

function polygonSegmentsIntersect(a, b, c, d) {
  const abC = polygonOrientation(a, b, c), abD = polygonOrientation(a, b, d);
  const cdA = polygonOrientation(c, d, a), cdB = polygonOrientation(c, d, b);
  const epsilon = 1e-11;
  if (((abC > epsilon && abD < -epsilon) || (abC < -epsilon && abD > epsilon))
    && ((cdA > epsilon && cdB < -epsilon) || (cdA < -epsilon && cdB > epsilon))) return true;
  const onSegment = (p, q, r) => Math.abs(polygonOrientation(p, q, r)) <= epsilon
    && r.x >= Math.min(p.x, q.x) - epsilon && r.x <= Math.max(p.x, q.x) + epsilon
    && r.y >= Math.min(p.y, q.y) - epsilon && r.y <= Math.max(p.y, q.y) + epsilon;
  return onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

function polygonPointInTriangle(point, triangle) {
  const [a, b, c] = triangle;
  const first = polygonOrientation(a, b, point);
  const second = polygonOrientation(b, c, point);
  const third = polygonOrientation(c, a, point);
  const epsilon = 1e-11;
  return (first >= -epsilon && second >= -epsilon && third >= -epsilon)
    || (first <= epsilon && second <= epsilon && third <= epsilon);
}

function polygonTriangleDistanceSquared(first, second) {
  if (polygonPointInTriangle(first[0], second) || polygonPointInTriangle(second[0], first)) return 0;
  let minimum = Infinity;
  for (let a = 0; a < 3; a++) {
    const firstA = first[a], firstB = first[(a + 1) % 3];
    for (let b = 0; b < 3; b++) {
      const secondA = second[b], secondB = second[(b + 1) % 3];
      if (polygonSegmentsIntersect(firstA, firstB, secondA, secondB)) return 0;
      minimum = Math.min(minimum,
        polygonPointSegmentDistanceSquared(firstA, secondA, secondB),
        polygonPointSegmentDistanceSquared(firstB, secondA, secondB),
        polygonPointSegmentDistanceSquared(secondA, firstA, firstB),
        polygonPointSegmentDistanceSquared(secondB, firstA, firstB));
    }
  }
  return minimum;
}

function transformPolygonShape(shape, rotationDegrees, scale) {
  const radians = rotationDegrees * Math.PI / 180;
  const cosineValue = Math.cos(radians), sineValue = Math.sin(radians);
  // Snap cardinal values so the legacy 0°/90° paths keep exact bounds and do
  // not accumulate tiny trigonometric errors in the saved per-corner UVs.
  const cosine = Math.abs(cosineValue) < 1e-12 ? 0 : Math.abs(cosineValue - 1) < 1e-12 ? 1 : Math.abs(cosineValue + 1) < 1e-12 ? -1 : cosineValue;
  const sine = Math.abs(sineValue) < 1e-12 ? 0 : Math.abs(sineValue - 1) < 1e-12 ? 1 : Math.abs(sineValue + 1) < 1e-12 ? -1 : sineValue;
  const rotate = point => ({
    x: cosine * point.x - sine * point.y,
    y: sine * point.x + cosine * point.y
  });
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const rotatedTriangles = shape.triangles.map(triangle => triangle.map(point => {
    const result = rotate(point);
    minX = Math.min(minX, result.x);
    minY = Math.min(minY, result.y);
    maxX = Math.max(maxX, result.x);
    maxY = Math.max(maxY, result.y);
    return result;
  }));
  if (![minX, minY, maxX, maxY].every(Number.isFinite)) return null;
  const transform = point => {
    const result = rotate(point);
    return { x: (result.x - minX) * scale, y: (result.y - minY) * scale };
  };
  const triangles = rotatedTriangles.map(points => {
    const scaled = points.map(point => ({ x: (point.x - minX) * scale, y: (point.y - minY) * scale }));
    return {
      points: scaled,
      minX: Math.min(...scaled.map(point => point.x)),
      maxX: Math.max(...scaled.map(point => point.x)),
      minY: Math.min(...scaled.map(point => point.y)),
      maxY: Math.max(...scaled.map(point => point.y))
    };
  });
  return {
    triangles,
    points: shape.points.map(transform),
    width: (maxX - minX) * scale,
    height: (maxY - minY) * scale,
    offsetX: minX,
    offsetY: minY,
    rotationDegrees
  };
}

function lowerBoundTriangleMinX(triangles, value) {
  let low = 0, high = triangles.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (triangles[middle].minX < value) low = middle + 1;
    else high = middle;
  }
  return low;
}

function polygonPlacementCollides(candidate, x, y, placed, gap, budget) {
  const gapSquared = gap * gap;
  for (const other of placed) {
    const dx = Math.max(other.x - (x + candidate.width), x - (other.x + other.width), 0);
    const dy = Math.max(other.y - (y + candidate.height), y - (other.y + other.height), 0);
    if (dx * dx + dy * dy >= gapSquared - 1e-12) continue;
    const otherTriangles = other.trianglesByMinX;
    const widestTriangle = other.maxTriangleWidth;
    for (const first of candidate.triangles) {
      const firstMinX = first.minX + x, firstMaxX = first.maxX + x;
      const firstMinY = first.minY + y, firstMaxY = first.maxY + y;
      // Every triangle is sorted by minimum X. The maximum source triangle
      // width lets us skip earlier entries that cannot reach this candidate.
      const start = lowerBoundTriangleMinX(otherTriangles, firstMinX - gap - widestTriangle);
      const shifted = first.points.map(point => ({ x: point.x + x, y: point.y + y }));
      for (let index = start; index < otherTriangles.length; index++) {
        const second = otherTriangles[index];
        if (second.minX > firstMaxX + gap) break;
        if (--budget.broadphaseRemaining < 0) return true;
        const separationX = Math.max(second.minX - firstMaxX, firstMinX - second.maxX, 0);
        if (separationX * separationX >= gapSquared - 1e-12) continue;
        const separationY = Math.max(second.minY - firstMaxY, firstMinY - second.maxY, 0);
        if (separationX * separationX + separationY * separationY >= gapSquared - 1e-12) continue;
        if (--budget.remaining < 0) return true;
        if (polygonTriangleDistanceSquared(shifted, second.points) < gapSquared - 1e-12) return true;
      }
    }
  }
  return false;
}

function polygonPlacementCandidates(shape, placed, padding, limit = 900) {
  const candidates = new Map();
  const add = (x, y) => {
    if (!Number.isFinite(x) || !Number.isFinite(y) || x < padding - 1e-9 || y < padding - 1e-9) return;
    const key = `${Math.round(x * 1e5)},${Math.round(y * 1e5)}`;
    if (!candidates.has(key)) candidates.set(key, { x, y });
  };
  add(padding, padding);
  for (const other of placed) {
    add(other.x + other.width + padding * 2, other.y);
    add(other.x, other.y + other.height + padding * 2);
    for (const existingPoint of other.points) {
      for (const candidatePoint of shape.points) {
        const dx = existingPoint.x - candidatePoint.x;
        const dy = existingPoint.y - candidatePoint.y;
        add(dx + padding * 2, dy);
        add(dx, dy + padding * 2);
        add(dx + padding * 2, dy + padding * 2);
        add(dx - padding * 2, dy);
        add(dx, dy - padding * 2);
      }
    }
  }
  return [...candidates.values()].sort((a, b) => a.y - b.y || a.x - b.x).slice(0, limit);
}

function attemptPolygonPacking(ordered, shapes, scale, padding, pairCheckLimit, broadphaseCheckLimit, {
  rotationAngles = [0, 90],
  candidateLimit = 900,
  chooseBestFit = false,
  budget: sharedBudget = null
} = {}) {
  const placed = [];
  const placements = new Map();
  const budget = sharedBudget || { remaining: pairCheckLimit, broadphaseRemaining: broadphaseCheckLimit };
  for (const item of ordered) {
    const sourceShape = shapes.get(item.island.id);
    if (!sourceShape) return null;
    let chosen = null;
    let chosenScore = null;
    for (let angleIndex = 0; angleIndex < rotationAngles.length; angleIndex++) {
      const rotationDegrees = rotationAngles[angleIndex];
      const candidateShape = transformPolygonShape(sourceShape, rotationDegrees, scale);
      if (!candidateShape) return null;
      const candidates = polygonPlacementCandidates(candidateShape, placed, padding, candidateLimit);
      for (const point of candidates) {
        if (point.x + candidateShape.width > 1 - padding + 1e-9
          || point.y + candidateShape.height > 1 - padding + 1e-9) continue;
        if (polygonPlacementCollides(candidateShape, point.x, point.y, placed, padding * 2, budget)) {
          if (budget.remaining < 0 || budget.broadphaseRemaining < 0) return null;
          continue;
        }
        const candidateWidth = Math.max(point.x + candidateShape.width, ...placed.map(other => other.x + other.width));
        const candidateHeight = Math.max(point.y + candidateShape.height, ...placed.map(other => other.y + other.height));
        const score = chooseBestFit
          ? [candidateWidth * candidateHeight, Math.max(candidateWidth, candidateHeight), candidateWidth + candidateHeight, point.y, point.x, angleIndex]
          : [point.y, point.x, point.y + candidateShape.height, point.x + candidateShape.width, angleIndex];
        const better = !chosenScore || score.some((value, index) => value < chosenScore[index] - 1e-9
          && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - chosenScore[priorIndex]) <= 1e-9));
        if (!better) continue;
        chosen = {
          islandId: item.island.id,
          x: point.x,
          y: point.y,
          rotationDegrees,
          offsetX: candidateShape.offsetX,
          offsetY: candidateShape.offsetY,
          width: candidateShape.width,
          height: candidateShape.height,
          triangles: candidateShape.triangles.map(triangle => ({
            points: triangle.points.map(vertex => ({ x: vertex.x + point.x, y: vertex.y + point.y })),
            minX: triangle.minX + point.x,
            maxX: triangle.maxX + point.x,
            minY: triangle.minY + point.y,
            maxY: triangle.maxY + point.y
          })),
          points: candidateShape.points.map(vertex => ({ x: vertex.x + point.x, y: vertex.y + point.y }))
        };
        chosenScore = score;
        chosen.trianglesByMinX = [...chosen.triangles].sort((a, b) => a.minX - b.minX || a.minY - b.minY || a.maxX - b.maxX);
        chosen.maxTriangleWidth = chosen.triangles.reduce((maximum, triangle) => Math.max(maximum, triangle.maxX - triangle.minX), 0);
        break;
      }
      if (chosen && !chooseBestFit) break;
    }
    if (!chosen) return null;
    placed.push(chosen);
    placements.set(item.island.id, {
      x: chosen.x,
      y: chosen.y,
      rotationDegrees: chosen.rotationDegrees,
      offsetX: chosen.offsetX,
      offsetY: chosen.offsetY
    });
  }
  const usedWidth = Math.max(...placed.map(item => item.x + item.width));
  const usedHeight = Math.max(...placed.map(item => item.y + item.height));
  return { placements, usedWidth, usedHeight, usedArea: usedWidth * usedHeight };
}

/**
 * Pack UV islands into the 0–1 tile using deterministic shelf orderings, a
 * bounded MaxRects short-side-fit candidate and actual-triangle silhouettes.
 * Small unpinned atlases also compare three deterministic chart orders and 15°
 * in-plane rotations under cumulative work budgets; larger, pinned or unsupported
 * layouts keep the established fallbacks.
 */
export function packUVIslands(cornerUVs, islands, {
  padding = 0.018,
  maxIslands = 4096,
  maxStrategies = 6,
  maxIterations = 24,
  maxRectsIslands = 64,
  maxPolygonIslands = 16,
  maxPolygonTriangles = 2400,
  maxPolygonPairChecks = 180000,
  maxPolygonBroadphaseChecks = 350000,
  maxPolygonAngleIslands = 8,
  maxPolygonAngleTriangles = 512,
  maxPolygonAnglePairChecks = 180000,
  maxPolygonAngleBroadphaseChecks = 350000,
  maxPolygonAngleCandidates = 160
} = {}) {
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 2 !== 0 || !Array.isArray(islands) || !islands.length || islands.length > maxIslands) return null;
  const safePadding = clamp(finite(padding, 0.018), 0.002, 0.08);
  const seenIds = new Set();
  const seenCorners = new Set();
  const items = islands.map(island => {
    if (!island || !Number.isInteger(Number(island.id)) || seenIds.has(Number(island.id))
      || !Array.isArray(island.cornerIndices) || !island.cornerIndices.length) return null;
    seenIds.add(Number(island.id));
    const minU = Number(island.minU), maxU = Number(island.maxU);
    const minV = Number(island.minV), maxV = Number(island.maxV);
    if (![minU, maxU, minV, maxV].every(Number.isFinite) || maxU < minU || maxV < minV) return null;
    for (const corner of island.cornerIndices) {
      if (!Number.isInteger(corner) || corner < 0 || corner * 2 + 1 >= cornerUVs.length || seenCorners.has(corner)) return null;
      const u = Number(cornerUVs[corner * 2]), v = Number(cornerUVs[corner * 2 + 1]);
      if (!Number.isFinite(u) || !Number.isFinite(v) || u < minU - 1e-6 || u > maxU + 1e-6
        || v < minV - 1e-6 || v > maxV + 1e-6) return null;
      seenCorners.add(corner);
    }
    return {
      island,
      width: Math.max(0.0005, maxU - minU),
      height: Math.max(0.0005, maxV - minV)
    };
  });
  if (items.some(item => !item) || seenCorners.size !== cornerUVs.length / 2) return null;
  for (const value of cornerUVs) if (!Number.isFinite(Number(value)) || Math.abs(Number(value)) > 16) return null;

  const stableId = (a, b) => Number(a.island.id) - Number(b.island.id);
  const area = item => item.width * item.height;
  const longest = item => Math.max(item.width, item.height);
  const shortest = item => Math.min(item.width, item.height);
  const aspect = item => Math.abs(Math.log(longest(item) / Math.max(1e-8, shortest(item))));
  const strategies = [
    (a, b) => longest(b) - longest(a) || area(b) - area(a) || stableId(a, b),
    (a, b) => area(b) - area(a) || longest(b) - longest(a) || stableId(a, b),
    (a, b) => b.width - a.width || b.height - a.height || stableId(a, b),
    (a, b) => b.height - a.height || b.width - a.width || stableId(a, b),
    (a, b) => aspect(b) - aspect(a) || area(b) - area(a) || stableId(a, b),
    (a, b) => (b.width + b.height) - (a.width + a.height) || area(b) - area(a) || stableId(a, b)
  ].slice(0, clamp(Math.floor(Number(maxStrategies) || 6), 1, 6));
  const iterations = clamp(Math.floor(Number(maxIterations) || 24), 8, 32);
  const gap = safePadding * 2;

  const attempt = (ordered, scale) => {
    let cursorX = safePadding, cursorY = safePadding, rowHeight = 0, rows = 1;
    const placements = new Map();
    for (const item of ordered) {
      const options = [
        { rotated: false, width: item.width * scale, height: item.height * scale },
        { rotated: true, width: item.height * scale, height: item.width * scale }
      ];
      let candidates = options.filter(option => cursorX + option.width + safePadding <= 1 + 1e-9
        && cursorY + option.height + safePadding <= 1 + 1e-9);
      if (!candidates.length) {
        cursorY += rowHeight + gap;
        cursorX = safePadding;
        rowHeight = 0;
        rows++;
        candidates = options.filter(option => cursorX + option.width + safePadding <= 1 + 1e-9
          && cursorY + option.height + safePadding <= 1 + 1e-9);
      }
      if (!candidates.length) return null;
      candidates.sort((a, b) => Math.max(rowHeight, a.height) - Math.max(rowHeight, b.height)
        || a.width - b.width || Number(a.rotated) - Number(b.rotated));
      const chosen = candidates[0];
      placements.set(item.island.id, { x: cursorX, y: cursorY, rotated: chosen.rotated });
      cursorX += chosen.width + gap;
      rowHeight = Math.max(rowHeight, chosen.height);
    }
    return { placements, rows, usedHeight: cursorY + rowHeight + safePadding };
  };

  let best = null;
  for (let strategyIndex = 0; strategyIndex < strategies.length; strategyIndex++) {
    const ordered = [...items].sort(strategies[strategyIndex]);
    let low = 0, high = 4, candidate = null;
    for (let iteration = 0; iteration < iterations; iteration++) {
      const middle = (low + high) * 0.5;
      const result = attempt(ordered, middle);
      if (result) { low = middle; candidate = result; }
      else high = middle;
    }
    if (!candidate || low <= 1e-8) continue;
    const score = [low, -candidate.usedHeight, -candidate.rows, -strategyIndex];
    if (!best || score.some((value, index) => value > best.score[index] + 1e-9
      && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - best.score[priorIndex]) <= 1e-9))) {
      best = { scale: low, placements: candidate.placements, score };
    }
  }

  // MaxRects can use gaps between differently shaped chart bounds that a shelf
  // layout leaves empty. Keep it to a small deterministic chart budget so its
  // free-rectangle splitting/pruning stays responsive on touch devices. The
  // shelf search remains the baseline and is never replaced by a worse result.
  const maxRectsIslandLimit = clamp(Math.floor(finite(maxRectsIslands, 64)), 0, 64);
  if (items.length <= maxRectsIslandLimit) {
    const ordered = [...items].sort(strategies[0]);
    const intersects = (a, b) => a.x < b.x + b.w - 1e-9 && a.x + a.w > b.x + 1e-9
      && a.y < b.y + b.h - 1e-9 && a.y + a.h > b.y + 1e-9;
    const splitFreeRectangles = (freeRectangles, used) => {
      const split = [];
      for (const free of freeRectangles) {
        if (!intersects(free, used)) { split.push(free); continue; }
        if (used.x > free.x + 1e-9) split.push({ x: free.x, y: free.y, w: used.x - free.x, h: free.h });
        if (used.x + used.w < free.x + free.w - 1e-9) {
          split.push({ x: used.x + used.w, y: free.y, w: free.x + free.w - used.x - used.w, h: free.h });
        }
        if (used.y > free.y + 1e-9) split.push({ x: free.x, y: free.y, w: free.w, h: used.y - free.y });
        if (used.y + used.h < free.y + free.h - 1e-9) {
          split.push({ x: free.x, y: used.y + used.h, w: free.w, h: free.y + free.h - used.y - used.h });
        }
      }
      const nonEmpty = split.filter(rect => rect.w > 1e-8 && rect.h > 1e-8);
      const pruned = [];
      for (let index = 0; index < nonEmpty.length; index++) {
        const candidate = nonEmpty[index];
        let contained = false;
        for (let other = 0; other < nonEmpty.length; other++) {
          if (other === index) continue;
          const rect = nonEmpty[other];
          const inside = candidate.x >= rect.x - 1e-9 && candidate.y >= rect.y - 1e-9
            && candidate.x + candidate.w <= rect.x + rect.w + 1e-9
            && candidate.y + candidate.h <= rect.y + rect.h + 1e-9;
          if (!inside) continue;
          const same = Math.abs(candidate.x - rect.x) <= 1e-9 && Math.abs(candidate.y - rect.y) <= 1e-9
            && Math.abs(candidate.w - rect.w) <= 1e-9 && Math.abs(candidate.h - rect.h) <= 1e-9;
          if (!same || other < index) { contained = true; break; }
        }
        if (!contained) pruned.push(candidate);
      }
      return pruned;
    };
    const placeRect = (freeRectangles, width, height) => {
      let candidate = null;
      for (const free of freeRectangles) {
        for (const rotated of [false, true]) {
          const widthUsed = rotated ? height : width;
          const heightUsed = rotated ? width : height;
          if (widthUsed > free.w + 1e-9 || heightUsed > free.h + 1e-9) continue;
          const leftoverW = free.w - widthUsed, leftoverH = free.h - heightUsed;
          const score = [Math.min(leftoverW, leftoverH), Math.max(leftoverW, leftoverH), free.y, free.x, rotated ? 1 : 0];
          const better = !candidate || score.some((value, index) => value < candidate.score[index] - 1e-9
            && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - candidate.score[priorIndex]) <= 1e-9));
          if (better) candidate = { x: free.x, y: free.y, w: widthUsed, h: heightUsed, rotated, score };
        }
      }
      return candidate;
    };
    const attemptMaxRects = scale => {
      let free = [{ x: 0, y: 0, w: 1, h: 1 }];
      const placements = new Map();
      let maxX = 0, maxY = 0;
      for (const item of ordered) {
        const packedWidth = item.width * scale + gap;
        const packedHeight = item.height * scale + gap;
        const used = placeRect(free, packedWidth, packedHeight);
        if (!used) return null;
        placements.set(item.island.id, {
          x: used.x + safePadding,
          y: used.y + safePadding,
          rotated: used.rotated
        });
        maxX = Math.max(maxX, used.x + used.w);
        maxY = Math.max(maxY, used.y + used.h);
        free = splitFreeRectangles(free, used);
        if (!free.length) return null;
      }
      return { placements, usedWidth: maxX, usedHeight: maxY };
    };
    let low = 0, high = 4, candidate = null;
    for (let iteration = 0; iteration < iterations; iteration++) {
      const middle = (low + high) * 0.5;
      const result = attemptMaxRects(middle);
      if (result) { low = middle; candidate = result; }
      else high = middle;
    }
    if (candidate && low > 1e-8) {
      const score = [low, -candidate.usedHeight, -candidate.usedWidth, 1];
      if (!best || score.some((value, index) => value > best.score[index] + 1e-9
        && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - best.score[priorIndex]) <= 1e-9))) {
        best = { scale: low, placements: candidate.placements, score };
      }
    }
  }

  // For small triangle-backed atlases, evaluate a second candidate using the
  // actual UV triangle silhouettes. This can place one chart inside a concave
  // gap in another chart's bounds, unlike rectangle-only shelf/MaxRects. The
  // exact triangle-distance guard enforces the requested padding; strict chart
  // and triangle budgets keep the extra search bounded on mobile.
  const polygonIslandLimit = clamp(Math.floor(finite(maxPolygonIslands, 16)), 0, 16);
  const polygonTriangleLimit = clamp(Math.floor(finite(maxPolygonTriangles, 2400)), 0, 2400);
  const pairCheckLimit = clamp(Math.floor(finite(maxPolygonPairChecks, 180000)), 1000, 180000);
  const broadphaseCheckLimit = clamp(Math.floor(finite(maxPolygonBroadphaseChecks, 350000)), 10000, 350000);
  if (items.length <= polygonIslandLimit && polygonTriangleLimit > 0) {
    const shapes = new Map();
    let triangleTotal = 0;
    let validShapes = true;
    for (const item of items) {
      const shape = polygonPackShape(item, cornerUVs, polygonTriangleLimit);
      if (!shape) { validShapes = false; break; }
      triangleTotal += shape.triangles.length;
      if (triangleTotal > polygonTriangleLimit) { validShapes = false; break; }
      shapes.set(item.island.id, shape);
    }
    if (validShapes) {
      const ordered = [...items].sort(strategies[0]);
      let polygonLow = 0, polygonHigh = 4, polygonCandidate = null;
      const polygonIterations = Math.min(iterations, 14);
      for (let iteration = 0; iteration < polygonIterations; iteration++) {
        const middle = (polygonLow + polygonHigh) * 0.5;
        const result = attemptPolygonPacking(ordered, shapes, middle, safePadding, pairCheckLimit, broadphaseCheckLimit);
        if (result) { polygonLow = middle; polygonCandidate = result; }
        else polygonHigh = middle;
      }
      if (polygonCandidate && polygonLow > 1e-8) {
        const score = [polygonLow, -polygonCandidate.usedHeight, -polygonCandidate.usedWidth, 2];
        if (!best || score.some((value, index) => value > best.score[index] + 1e-9
          && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - best.score[priorIndex]) <= 1e-9))) {
          best = { scale: polygonLow, placements: polygonCandidate.placements, score, polygonal: true };
        }
      }

      // A second, bounded search explores arbitrary in-plane chart rotations.
      // It evaluates three deterministic chart orders and prefers a tighter
      // occupied atlas footprint when feasible scales are equal. A shared
      // cumulative budget keeps the expanded small-atlas envelope mobile-safe.
      const angleIslandLimit = clamp(Math.floor(finite(maxPolygonAngleIslands, 8)), 0, 8);
      const angleTriangleLimit = clamp(Math.floor(finite(maxPolygonAngleTriangles, 512)), 0, 512);
      const anglePairLimit = clamp(Math.floor(finite(maxPolygonAnglePairChecks, 180000)), 1000, 180000);
      const angleBroadphaseLimit = clamp(Math.floor(finite(maxPolygonAngleBroadphaseChecks, 350000)), 10000, 350000);
      const angleCandidateLimit = clamp(Math.floor(finite(maxPolygonAngleCandidates, 160)), 24, 160);
      if (items.length > 1 && items.length <= angleIslandLimit && triangleTotal <= angleTriangleLimit) {
        const rotationAngles = [0, 90, 180, 270];
        for (let angle = 15; angle < 360; angle += 15) rotationAngles.push(angle);
        // Three deterministic chart orders share one cumulative budget. Scale
        // remains primary; equal-scale layouts prefer the smallest occupied area.
        const angleOrderIndexes = [0, 1, 2];
        const angleBudget = { remaining: anglePairLimit, broadphaseRemaining: angleBroadphaseLimit };
        let angleBudgetExceeded = false;
        let angleBest = null;
        const angleIterations = Math.min(iterations, 10);
        for (const orderIndex of angleOrderIndexes) {
          const angleOrdered = [...items].sort(strategies[orderIndex]);
          let angleLow = 0, angleHigh = 4, angleCandidate = null;
          for (let iteration = 0; iteration < angleIterations; iteration++) {
            const middle = (angleLow + angleHigh) * 0.5;
            const result = attemptPolygonPacking(angleOrdered, shapes, middle, safePadding, anglePairLimit, angleBroadphaseLimit, {
              rotationAngles, candidateLimit: angleCandidateLimit, chooseBestFit: true, budget: angleBudget
            });
            if (angleBudget.remaining < 0 || angleBudget.broadphaseRemaining < 0) {
              angleBudgetExceeded = true;
              break;
            }
            if (result) { angleLow = middle; angleCandidate = result; }
            else angleHigh = middle;
          }
          if (angleBudgetExceeded) break;
          if (angleCandidate && angleLow > 1e-8) {
            const score = [angleLow, -angleCandidate.usedArea,
              -(angleCandidate.usedWidth + angleCandidate.usedHeight), -orderIndex];
            const better = !angleBest || score.some((value, index) => value > angleBest.score[index] + 1e-9
              && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - angleBest.score[priorIndex]) <= 1e-9));
            if (better) angleBest = { scale: angleLow, candidate: angleCandidate, score, orderIndex };
          }
        }
        // Exhaustion discards the entire angular candidate, including any
        // partially explored order; the previously validated candidates remain.
        if (!angleBudgetExceeded && angleBest && angleBest.scale > 1e-8) {
          const score = [angleBest.scale, -angleBest.candidate.usedHeight,
            -angleBest.candidate.usedWidth, 3];
          const improvesBest = !best || score.some((value, index) => value > best.score[index] + 1e-9
            && score.slice(0, index).every((prior, priorIndex) => Math.abs(prior - best.score[priorIndex]) <= 1e-9));
          if (improvesBest) {
            best = {
              scale: angleBest.scale,
              placements: angleBest.candidate.placements,
              score,
              polygonal: true,
              angled: true,
              compactnessArea: angleBest.candidate.usedArea,
              orderIndex: angleBest.orderIndex
            };
          }
        }
      }
    }
  }

  if (!best) return null;

  const output = new Float32Array(cornerUVs.length);
  for (const item of items) {
    const island = item.island;
    const placement = best.placements.get(island.id);
    if (!placement) return null;
    for (const corner of island.cornerIndices) {
      const u = Number(cornerUVs[corner * 2]), v = Number(cornerUVs[corner * 2 + 1]);
      let localU = u - Number(island.minU), localV = v - Number(island.minV);
      if (Number.isFinite(placement.rotationDegrees)) {
        const radians = placement.rotationDegrees * Math.PI / 180;
        const cosineValue = Math.cos(radians), sineValue = Math.sin(radians);
        const cosine = Math.abs(cosineValue) < 1e-12 ? 0 : Math.abs(cosineValue - 1) < 1e-12 ? 1 : Math.abs(cosineValue + 1) < 1e-12 ? -1 : cosineValue;
        const sine = Math.abs(sineValue) < 1e-12 ? 0 : Math.abs(sineValue - 1) < 1e-12 ? 1 : Math.abs(sineValue + 1) < 1e-12 ? -1 : sineValue;
        const rotatedU = cosine * localU - sine * localV;
        const rotatedV = sine * localU + cosine * localV;
        localU = rotatedU - placement.offsetX;
        localV = rotatedV - placement.offsetY;
      } else if (placement.rotated) [localU, localV] = [localV, item.width - localU];
      output[corner * 2] = placement.x + safePadding + localU * best.scale;
      output[corner * 2 + 1] = placement.y + safePadding + localV * best.scale;
    }
  }
  return output.every(Number.isFinite) ? output : null;
}

/** Rebase saved corner coordinates from one global UV transform to another. */
export function retargetUVCornerTransform(cornerUVs, fromValue, toValue) {
  if (!cornerUVs || cornerUVs.length % 2 !== 0) return null;
  const from = normalizeUVTransform(fromValue), to = normalizeUVTransform(toValue);
  const output = new Float32Array(cornerUVs.length);
  const fromRadians = from.rotation * Math.PI / 180;
  const fromCos = Math.cos(fromRadians), fromSin = Math.sin(fromRadians);
  const toRadians = to.rotation * Math.PI / 180;
  const toCos = Math.cos(toRadians), toSin = Math.sin(toRadians);
  for (let index = 0; index < cornerUVs.length; index += 2) {
    const u = Number(cornerUVs[index]), v = Number(cornerUVs[index + 1]);
    if (!Number.isFinite(u) || !Number.isFinite(v)) return null;
    const shiftedU = u - from.offsetU - 0.5, shiftedV = v - from.offsetV - 0.5;
    const unrotatedU = fromCos * shiftedU + fromSin * shiftedV;
    const unrotatedV = -fromSin * shiftedU + fromCos * shiftedV;
    const baseU = unrotatedU / from.scaleU + 0.5;
    const baseV = unrotatedV / from.scaleV + 0.5;
    const scaledU = (baseU - 0.5) * to.scaleU;
    const scaledV = (baseV - 0.5) * to.scaleV;
    output[index] = toCos * scaledU - toSin * scaledV + 0.5 + to.offsetU;
    output[index + 1] = toSin * scaledU + toCos * scaledV + 0.5 + to.offsetV;
  }
  return output.every(Number.isFinite) ? output : null;
}
