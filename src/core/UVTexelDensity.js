import { getPinnedUVIslandIds, packUVIslandsWithPins } from './UVIslandPins.js';

const finite = value => Number.isFinite(Number(value));
const DEFAULT_MIN_SCALE = 0.25;
const DEFAULT_MAX_SCALE = 4;
const MAX_CORNERS = 150000;
const MAX_ISLANDS = 4096;
const MAX_TRIANGLES = 25000;

function measureIslandCentroid(cornerUVs, island) {
  let weightedU = 0, weightedV = 0, totalArea = 0;
  for (const triangle of island.triangleIndices) {
    const offset = triangle * 6;
    const u0 = Number(cornerUVs[offset]), v0 = Number(cornerUVs[offset + 1]);
    const u1 = Number(cornerUVs[offset + 2]), v1 = Number(cornerUVs[offset + 3]);
    const u2 = Number(cornerUVs[offset + 4]), v2 = Number(cornerUVs[offset + 5]);
    const area = Math.abs((u1 - u0) * (v2 - v0) - (v1 - v0) * (u2 - u0)) * 0.5;
    if (![u0, v0, u1, v1, u2, v2, area].every(Number.isFinite) || area < 1e-14) return null;
    weightedU += ((u0 + u1 + u2) / 3) * area;
    weightedV += ((v0 + v1 + v2) / 3) * area;
    totalArea += area;
  }
  if (!Number.isFinite(totalArea) || totalArea < 1e-12) return null;
  return { u: weightedU / totalArea, v: weightedV / totalArea };
}

function updatedIslandBounds(cornerUVs, island) {
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  for (const corner of island.cornerIndices) {
    const u = Number(cornerUVs[corner * 2]), v = Number(cornerUVs[corner * 2 + 1]);
    if (![u, v].every(Number.isFinite)) return null;
    minU = Math.min(minU, u); minV = Math.min(minV, v);
    maxU = Math.max(maxU, u); maxV = Math.max(maxV, v);
  }
  return { ...island, minU, minV, maxU, maxV, width: maxU - minU, height: maxV - minV };
}

/**
 * Normalize movable UV charts toward one shared surface-to-UV area ratio, then
 * repack them into the 0–1 tile. Fixed island/vertex-pin charts never move.
 * The caller must provide a complete, non-partial quality analysis for the
 * exact current corner layout; unsupported density corrections reject safely.
 */
export function normalizeAndPackUVTexelDensity(cornerUVs, islands, analysis, fixedTriangles = [], {
  minScale = DEFAULT_MIN_SCALE,
  maxScale = DEFAULT_MAX_SCALE,
  padding = 0.018,
  maxIslands = MAX_ISLANDS,
  maxTriangles = MAX_TRIANGLES,
  maxCorners = MAX_CORNERS
} = {}) {
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 6 !== 0 || cornerUVs.length > maxCorners || !Array.isArray(islands)
    || !islands.length || islands.length > maxIslands) {
    return { ok: false, reason: 'The UV atlas exceeds the supported texel-density normalization limits.' };
  }
  const safeMin = Number(minScale), safeMax = Number(maxScale);
  if (!Number.isFinite(safeMin) || !Number.isFinite(safeMax) || safeMin <= 0 || safeMax < safeMin) {
    return { ok: false, reason: 'The texel-density scale limits are invalid.' };
  }
  const triangleCount = cornerUVs.length / 6;
  if (!analysis?.ok || analysis.partial || analysis.triangleCount !== triangleCount
    || analysis.chartCount !== islands.length || analysis.invalidTriangles !== 0
    || analysis.validTriangles !== triangleCount || analysis.charts?.length !== islands.length) {
    return { ok: false, reason: 'Run a complete, valid UV quality analysis before normalizing texel density.' };
  }
  const chartById = new Map(analysis.charts.map(chart => [Number(chart.id), chart]));
  const triangleOwner = new Int32Array(triangleCount).fill(-1);
  const seenIds = new Set();
  let assignedTriangles = 0;
  for (const island of islands) {
    if (!island || !Number.isInteger(Number(island.id)) || seenIds.has(Number(island.id))
      || !Array.isArray(island.triangleIndices) || !island.triangleIndices.length
      || !Array.isArray(island.cornerIndices) || island.cornerIndices.length !== island.triangleIndices.length * 3) {
      return { ok: false, reason: 'The UV island map is incomplete or malformed.' };
    }
    const id = Number(island.id);
    seenIds.add(id);
    if (!chartById.has(id)) return { ok: false, reason: 'A UV island is missing its quality measurement.' };
    const expectedCorners = new Set();
    for (const triangle of island.triangleIndices) {
      if (!Number.isInteger(triangle) || triangle < 0 || triangle >= triangleCount || triangleOwner[triangle] !== -1) {
        return { ok: false, reason: 'The UV islands do not form a complete, non-overlapping triangle partition.' };
      }
      triangleOwner[triangle] = id;
      assignedTriangles++;
      expectedCorners.add(triangle * 3);
      expectedCorners.add(triangle * 3 + 1);
      expectedCorners.add(triangle * 3 + 2);
    }
    const suppliedCorners = new Set(island.cornerIndices);
    if (suppliedCorners.size !== island.cornerIndices.length || suppliedCorners.size !== expectedCorners.size
      || [...expectedCorners].some(corner => !suppliedCorners.has(corner))) {
      return { ok: false, reason: 'A UV island contains corner references that do not match its source triangles.' };
    }
  }
  if (assignedTriangles !== triangleCount || triangleOwner.some(owner => owner < 0)) {
    return { ok: false, reason: 'The UV island map does not include every source triangle.' };
  }

  const fixedIds = getPinnedUVIslandIds(islands, fixedTriangles);
  const movable = islands.filter(island => !fixedIds.has(island.id));
  if (!movable.length) return { ok: false, reason: 'Every UV chart is pinned; unpin at least one chart before normalizing.' };
  const normalized = new Float32Array(cornerUVs.length);
  for (let index = 0; index < cornerUVs.length; index++) {
    const value = Number(cornerUVs[index]);
    if (!Number.isFinite(value) || Math.abs(value) > 16) return { ok: false, reason: 'The UV layout contains non-finite or out-of-range coordinates.' };
    normalized[index] = value;
  }

  const scaleFactors = [];
  for (const island of movable) {
    const chart = chartById.get(Number(island.id));
    const density = Number(chart?.densityFactor);
    if (!Number.isFinite(density) || density <= 1e-8 || chart.grade === 'Invalid'
      || chart.triangleCount !== island.triangleIndices.length
      || chart.validTriangles !== chart.triangleCount || chart.mixedOrientation) {
      return { ok: false, reason: `UV chart ${Number(island.id) + 1} is invalid; fix its UVs before normalizing.` };
    }
    const scale = 1 / density;
    if (!Number.isFinite(scale) || scale < safeMin - 1e-8 || scale > safeMax + 1e-8) {
      return { ok: false, reason: `UV chart ${Number(island.id) + 1} needs a scale outside the safe ${safeMin.toFixed(2)}×–${safeMax.toFixed(2)}× correction range. Normalize it manually first.` };
    }
    const center = measureIslandCentroid(normalized, island);
    if (!center) return { ok: false, reason: `UV chart ${Number(island.id) + 1} has zero-area or invalid UV triangles.` };
    for (const corner of island.cornerIndices) {
      const offset = corner * 2;
      normalized[offset] = center.u + (normalized[offset] - center.u) * scale;
      normalized[offset + 1] = center.v + (normalized[offset + 1] - center.v) * scale;
      if (!Number.isFinite(normalized[offset]) || !Number.isFinite(normalized[offset + 1])
        || Math.abs(normalized[offset]) > 16 || Math.abs(normalized[offset + 1]) > 16) {
        return { ok: false, reason: `UV chart ${Number(island.id) + 1} exceeds the safe coordinate range.` };
      }
    }
    scaleFactors.push(scale);
  }

  const nextIslands = islands.map(island => updatedIslandBounds(normalized, island));
  if (nextIslands.some(island => !island)) return { ok: false, reason: 'The normalized UV bounds could not be calculated.' };
  const packed = packUVIslandsWithPins(normalized, nextIslands, fixedTriangles, {
    padding, maxIslands, maxTriangles
  });
  if (!packed) return { ok: false, reason: 'The normalized charts could not fit in the 0–1 tile around pinned charts. Unpin or move charts, then try again.' };

  const changedCharts = scaleFactors.filter(scale => Math.abs(scale - 1) > 1e-3).length;
  const minAppliedScale = Math.min(...scaleFactors);
  const maxAppliedScale = Math.max(...scaleFactors);
  return {
    ok: true,
    cornerUVs: packed,
    changedCharts,
    movableCharts: movable.length,
    fixedCharts: fixedIds.size,
    minAppliedScale,
    maxAppliedScale,
    normalizedDensity: true
  };
}
