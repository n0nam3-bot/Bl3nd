import { getWaterCurrentOffset } from './WaterObject.js';

const DEFAULT_MAX_GROUND_VERTICES = 2500;
const DEFAULT_MAX_GROUND_AXIS = 65;
const GRID_KEY_SCALE = 100000;
const MAX_SHORELINE_FOAM = 0.46;

const smoothStep = (minimum, maximum, value) => {
  const span = maximum - minimum;
  const t = span > 0 ? Math.max(0, Math.min(1, (value - minimum) / span)) : 0;
  return t * t * (3 - 2 * t);
};

function readPosition(position) {
  if (!position || typeof position.length !== 'number' || position.length < 3) return null;
  const x = Number(position[0]), y = Number(position[1]), z = Number(position[2]);
  return [x, y, z].every(Number.isFinite) ? { x, y, z } : null;
}

function sortedUnique(values, tolerance = 1e-5) {
  const sorted = [...values].sort((a, b) => a - b);
  const result = [];
  for (const value of sorted) {
    if (!result.length || Math.abs(value - result[result.length - 1]) > tolerance) result.push(value);
  }
  return result;
}

function uniformStep(values) {
  if (!Array.isArray(values) || values.length < 3) return 0;
  const steps = [];
  for (let index = 1; index < values.length; index++) {
    const step = values[index] - values[index - 1];
    if (!Number.isFinite(step) || step <= 1e-6) return 0;
    steps.push(step);
  }
  const average = steps.reduce((sum, step) => sum + step, 0) / steps.length;
  return steps.every(step => Math.abs(step - average) <= Math.max(1e-5, average * 1e-3)) ? average : 0;
}

/**
 * Build a compact local-Z field only for the regular XY grid used by editable
 * Ground. Sculpted, split, malformed or unusually large meshes safely opt out.
 */
export function buildGroundHeightField(positions, {
  maxVertices = DEFAULT_MAX_GROUND_VERTICES,
  maxAxis = DEFAULT_MAX_GROUND_AXIS
} = {}) {
  if (!Array.isArray(positions) || positions.length < 9 || positions.length > maxVertices) return null;
  const points = [];
  const xValues = [], yValues = [];
  for (const source of positions) {
    const point = readPosition(source);
    if (!point) return null;
    points.push(point);
    xValues.push(point.x);
    yValues.push(point.y);
  }
  const xs = sortedUnique(xValues), ys = sortedUnique(yValues);
  if (xs.length < 3 || ys.length < 3 || xs.length > maxAxis || ys.length > maxAxis
      || xs.length * ys.length !== points.length) return null;
  const stepX = uniformStep(xs), stepY = uniformStep(ys);
  if (!stepX || !stepY) return null;
  const xIndex = new Map(xs.map((value, index) => [Math.round(value * GRID_KEY_SCALE), index]));
  const yIndex = new Map(ys.map((value, index) => [Math.round(value * GRID_KEY_SCALE), index]));
  const heights = new Float32Array(points.length);
  const occupied = new Uint8Array(points.length);
  for (const point of points) {
    const ix = xIndex.get(Math.round(point.x * GRID_KEY_SCALE));
    const iy = yIndex.get(Math.round(point.y * GRID_KEY_SCALE));
    if (ix === undefined || iy === undefined) return null;
    const index = iy * xs.length + ix;
    if (occupied[index]) return null;
    occupied[index] = 1;
    heights[index] = point.z;
  }
  for (let index = 0; index < occupied.length; index++) if (!occupied[index]) return null;
  return {
    width: xs.length,
    height: ys.length,
    minX: xs[0], maxX: xs.at(-1), minY: ys[0], maxY: ys.at(-1),
    stepX, stepY, heights
  };
}

/** Bilinear local-height sampling; points outside the real Ground footprint miss. */
export function sampleGroundHeightField(field, x, y) {
  const px = Number(x), py = Number(y);
  if (!field || !Number.isFinite(px) || !Number.isFinite(py) || !field.heights
      || field.width < 2 || field.height < 2) return null;
  const epsilon = 1e-5;
  if (px < field.minX - epsilon || px > field.maxX + epsilon
      || py < field.minY - epsilon || py > field.maxY + epsilon) return null;
  const gx = Math.max(0, Math.min(field.width - 1, (px - field.minX) / field.stepX));
  const gy = Math.max(0, Math.min(field.height - 1, (py - field.minY) / field.stepY));
  const x0 = Math.min(field.width - 2, Math.floor(gx));
  const y0 = Math.min(field.height - 2, Math.floor(gy));
  const tx = gx - x0, ty = gy - y0;
  const a = field.heights[y0 * field.width + x0];
  const b = field.heights[y0 * field.width + x0 + 1];
  const c = field.heights[(y0 + 1) * field.width + x0];
  const d = field.heights[(y0 + 1) * field.width + x0 + 1];
  if (![a, b, c, d].every(Number.isFinite)) return null;
  const top = a + (b - a) * tx;
  const bottom = c + (d - c) * tx;
  return top + (bottom - top) * ty;
}

function transformedPoint(elements, x, y, z) {
  if (!elements || elements.length !== 16) return null;
  const px = elements[0] * x + elements[4] * y + elements[8] * z + elements[12];
  const py = elements[1] * x + elements[5] * y + elements[9] * z + elements[13];
  const pz = elements[2] * x + elements[6] * y + elements[10] * z + elements[14];
  return [px, py, pz].every(Number.isFinite) ? { x: px, y: py, z: pz } : null;
}

function evaluateShorelineBand(depth, x, y, size, timeSeconds, foamWidth = 1, patchScale = 1, currentOffset = { x: 0, y: 0 }) {
  const width = Math.max(0.25, Math.min(2, Number.isFinite(Number(foamWidth)) ? Number(foamWidth) : 1));
  if (!Number.isFinite(depth) || depth <= 0 || depth >= 0.42 * width) return 0;
  const shallowBand = smoothStep(0.008 * width, 0.045 * width, depth) * (1 - smoothStep(0.15 * width, 0.38 * width, depth));
  if (shallowBand <= 0) return 0;
  const span = Math.max(4, Number(size) || 20);
  const scale = Math.max(0.5, Math.min(2, Number.isFinite(Number(patchScale)) ? Number(patchScale) : 1));
  const time = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) : 0;
  const flowU = (x - currentOffset.x) / span + 0.5, flowV = (y - currentOffset.y) / span + 0.5;
  const grainA = Math.sin(Math.PI * 2 * ((flowU * 7.1 + flowV * 3.4) / scale) - time * 0.62);
  const grainB = Math.cos(Math.PI * 2 * ((flowV * 5.2 - flowU * 2.7) / scale) + time * 0.47);
  const breakup = smoothStep(0.08, 0.92, 0.5 + (grainA + grainB) * 0.25);
  return Math.min(MAX_SHORELINE_FOAM, shallowBand * breakup * 0.46);
}

/**
 * Produce render-only shoreline foam samples for horizontal Water/Ground pairs.
 * Each entry contains a Ground field, Ground-local-from-Water matrix and positive
 * world scale factors. Unsupported transforms are filtered by Viewport before
 * calling this function. Foam is restricted to shallow depth plus a real mesh
 * boundary or a sloped near-water contour, so a uniformly shallow overlap does
 * not turn the whole Water surface white.
 */
/**
 * Build one bounded shoreline field containing both broken foam and a smooth
 * shallow-water tint. The tint follows actual Ground/Water depth and boundary
 * support, but intentionally has no animated noise so it reads as a stable
 * depth cue beneath the moving crest/shoreline foam.
 */
export function buildWaterShorelineAppearanceSamples(positionAttribute, groundEntries = [], {
  waterSize = 20,
  timeSeconds = 0,
  waterScaleX = 1,
  waterScaleY = 1,
  foamWidth = 1,
  foamPatchScale = 1,
  currentDirection = 0,
  currentStrength = 0,
  referenceHeights = null
} = {}) {
  const positions = positionAttribute?.array || positionAttribute;
  if (!positions || typeof positions.length !== 'number' || positions.length < 9 || positions.length % 3 !== 0
      || !Array.isArray(groundEntries) || !groundEntries.length) return null;
  if (referenceHeights && (typeof referenceHeights.length !== 'number' || referenceHeights.length !== positions.length / 3)) return null;
  for (let index = 0; index < positions.length; index++) if (!Number.isFinite(Number(positions[index]))) return null;
  if (referenceHeights) for (let index = 0; index < referenceHeights.length; index++) {
    if (!Number.isFinite(Number(referenceHeights[index]))) return null;
  }
  const entries = groundEntries.filter(entry => entry?.field?.heights && entry.matrixElements?.length === 16
    && Number.isFinite(entry.verticalScale) && entry.verticalScale > 1e-5
    && Number.isFinite(entry.horizontalScaleX) && entry.horizontalScaleX > 1e-5
    && Number.isFinite(entry.horizontalScaleY) && entry.horizontalScaleY > 1e-5
    && [...entry.matrixElements].every(Number.isFinite));
  if (!entries.length) return null;
  const foam = new Float32Array(positions.length / 3);
  const shallowTint = new Float32Array(positions.length / 3);
  const halfWater = Math.max(2, Number(waterSize) || 20) * 0.5;
  const safeFoamWidth = Math.max(0.25, Math.min(2, Number.isFinite(Number(foamWidth)) ? Number(foamWidth) : 1));
  const currentTime = Number.isFinite(Number(timeSeconds)) ? Number(timeSeconds) : 0;
  const currentOffset = getWaterCurrentOffset(currentTime, currentDirection, currentStrength);
  const waterScale = Math.max(1e-5, Math.min(Math.abs(Number(waterScaleX)) || 1, Math.abs(Number(waterScaleY)) || 1));
  for (let vertex = 0; vertex < foam.length; vertex++) {
    const offset = vertex * 3;
    const x = Number(positions[offset]), y = Number(positions[offset + 1]), z = Number(positions[offset + 2]);
    let strongestFoam = 0;
    let strongestTint = 0;
    const waterEdgeDistance = Math.max(0, halfWater - Math.max(Math.abs(x), Math.abs(y))) * waterScale;
    for (const entry of entries) {
      const point = transformedPoint(entry.matrixElements, x, y, z);
      if (!point) continue;
      const groundHeight = sampleGroundHeightField(entry.field, point.x, point.y);
      if (!Number.isFinite(groundHeight)) continue;
      const depth = (point.z - groundHeight) * entry.verticalScale;
      const referenceZ = referenceHeights ? Number(referenceHeights[vertex]) : z;
      const referencePoint = referenceZ === z ? point : transformedPoint(entry.matrixElements, x, y, referenceZ);
      const tintDepth = referencePoint ? (referencePoint.z - groundHeight) * entry.verticalScale : Infinity;
      const hasFoamDepth = depth > 0.008 && depth < 0.42;
      const hasTintDepth = tintDepth > 0.008 && tintDepth < 0.42;
      if (!hasFoamDepth && !hasTintDepth) continue;
      const groundEdgeDistance = Math.max(0, Math.min(
        point.x - entry.field.minX, entry.field.maxX - point.x,
        point.y - entry.field.minY, entry.field.maxY - point.y
      )) * Math.min(entry.horizontalScaleX, entry.horizontalScaleY);
      const edgeDistance = Math.min(waterEdgeDistance, groundEdgeDistance);
      const edgeBand = 1 - smoothStep(0.04 * safeFoamWidth, 0.72 * safeFoamWidth, edgeDistance);
      const left = sampleGroundHeightField(entry.field, point.x - entry.field.stepX, point.y);
      const right = sampleGroundHeightField(entry.field, point.x + entry.field.stepX, point.y);
      const down = sampleGroundHeightField(entry.field, point.x, point.y - entry.field.stepY);
      const up = sampleGroundHeightField(entry.field, point.x, point.y + entry.field.stepY);
      const gx = Number.isFinite(left) && Number.isFinite(right)
        ? (right - left) / (2 * entry.field.stepX * entry.horizontalScaleX) : 0;
      const gy = Number.isFinite(down) && Number.isFinite(up)
        ? (up - down) / (2 * entry.field.stepY * entry.horizontalScaleY) : 0;
      const slopeBand = smoothStep(0.035, 0.22, Math.hypot(gx, gy));
      const shorelineWeight = Math.max(edgeBand, slopeBand * 0.72);
      if (shorelineWeight <= 0) continue;
      if (hasTintDepth) {
        const tintDepthWeight = 1 - smoothStep(0.02, 0.42, tintDepth);
        strongestTint = Math.max(strongestTint, tintDepthWeight * shorelineWeight);
      }
      if (hasFoamDepth) {
        const band = evaluateShorelineBand(depth, x, y, waterSize, currentTime, safeFoamWidth, foamPatchScale, currentOffset);
        strongestFoam = Math.max(strongestFoam, band * shorelineWeight);
      }
      if (strongestFoam >= MAX_SHORELINE_FOAM && strongestTint >= 0.999) break;
    }
    foam[vertex] = strongestFoam;
    shallowTint[vertex] = strongestTint;
  }
  return { foam, shallowTint };
}

/** Backwards-compatible foam-only sampler; its return type and values are unchanged. */
export function buildWaterShorelineFoamSamples(positionAttribute, groundEntries = [], options = {}) {
  return buildWaterShorelineAppearanceSamples(positionAttribute, groundEntries, options)?.foam ?? null;
}
