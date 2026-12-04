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
