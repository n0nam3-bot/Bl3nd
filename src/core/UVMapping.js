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

export const UV_MAPPING_TYPES = Object.freeze(['generated', 'planar', 'box']);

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

/** Split only vertices whose UV coordinates diverge at a face seam; keep triangle indices intact. */
export function applyBoxUVs(THREE, geometry, positions, indices, boundsValue = null) {
  if (!THREE?.BufferGeometry || !THREE?.BufferAttribute || !geometry?.setAttribute || !geometry?.setIndex) return null;
  const uvs = calculateBoxUVs(positions, indices, boundsValue);
  if (!uvs) return null;

  const indexValues = indices?.array || indices;
  const positionAttribute = geometry.getAttribute?.('position');
  const positionValues = positions?.array || positions;
  const geometryIndex = geometry.getIndex?.() || geometry.index;
  const geometryIndexValues = geometryIndex?.array || geometryIndex;
  if (!positionAttribute?.array || positionAttribute.itemSize !== 3 || positionAttribute.count * 3 !== positionValues?.length) return null;
  if (!geometryIndexValues || geometryIndexValues.length !== indexValues.length) return null;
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
    const u = uvs[corner * 2], v = uvs[corner * 2 + 1];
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
      for (let component = 0; component < itemSize; component++) {
        output[targetOffset + component] = array[sourceOffset + component];
      }
    }
    split.setAttribute(name, new THREE.BufferAttribute(output, itemSize, normalized));
  }
  split.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(splitUVs), 2));
  split.setIndex(new THREE.BufferAttribute(splitIndices, 1));
  split.groups = (geometry.groups || []).map(group => ({ ...group }));
  split.drawRange = { ...(geometry.drawRange || { start: 0, count: Infinity }) };
  split.name = geometry.name || '';
  split.userData = { ...(geometry.userData || {}) };
  return split;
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
