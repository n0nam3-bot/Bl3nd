import { optimizeUVAtlasStretch, optimizeUVAtlasJointStretch, measureUVAtlasStretch } from './UVStretchOptimizer.js';
import { getPinnedUVIslandIds, packUVIslandsWithPins } from './UVIslandPins.js';

export const UV_ATLAS_STRETCH_EDIT_LIMITS = Object.freeze({
  maxCharts: 8,
  maxTriangles: 512,
  maxVertices: 4096,
  maxTriangleEvaluations: 180000,
  iterations: 36,
  maxCandidateCharts: Infinity,
  padding: 0.018,
  coordinateLimit: 16,
  improvementEpsilon: 1e-5
});

export const UV_ATLAS_STRETCH_LARGE_LIMITS = Object.freeze({
  maxCharts: 16,
  maxTriangles: 1200,
  maxVertices: 6000,
  maxTriangleEvaluations: 540000,
  iterations: 8,
  maxCandidateCharts: 3,
  padding: 0.018,
  coordinateLimit: 16,
  improvementEpsilon: 1e-5
});

export const UV_ATLAS_STRETCH_JOINT_LIMITS = Object.freeze({
  maxCharts: 16,
  maxTriangles: 1200,
  maxVertices: 6000,
  maxTriangleEvaluations: 96000,
  iterations: 4,
  lineSearchSteps: 10,
  joint: true,
  padding: 0.018,
  coordinateLimit: 16,
  improvementEpsilon: 1e-5
});

const finite = value => Number.isFinite(Number(value));
const samePoint = (a, b, epsilon = 1e-7) => Math.abs(a[0] - b[0]) <= epsilon && Math.abs(a[1] - b[1]) <= epsilon;

function readGeometryData(geometry) {
  const position = geometry?.getAttribute?.('position') || geometry?.attributes?.position;
  const uv = geometry?.getAttribute?.('uv') || geometry?.attributes?.uv;
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array || position;
  const indices = index?.array || index;
  if (!positions || positions.length < 9 || positions.length % 3 !== 0
    || !indices || indices.length < 3 || indices.length % 3 !== 0
    || !uv || (uv.itemSize !== undefined && uv.itemSize !== 2)) return null;
  return { positions, indices, vertexCount: positions.length / 3 };
}

function buildChart(island, indices, corners) {
  const triangles = [];
  const seenCorners = new Set();
  const vertexUVs = new Map();
  let vertexConsistent = true;
  for (const triangleIndex of island.triangleIndices) {
    const ids = [0, 1, 2].map(corner => Number(indices[triangleIndex * 3 + corner]));
    if (ids.some(vertex => !Number.isInteger(vertex) || vertex < 0)) return null;
    triangles.push({ index: triangleIndex, ids });
    for (let corner = 0; corner < 3; corner++) {
      const cornerIndex = triangleIndex * 3 + corner;
      const offset = cornerIndex * 2;
      const point = [Number(corners[offset]), Number(corners[offset + 1])];
      if (!point.every(Number.isFinite)) return null;
      const vertex = ids[corner];
      const previous = vertexUVs.get(vertex);
      if (previous && !samePoint(previous, point)) vertexConsistent = false;
      else if (!previous) vertexUVs.set(vertex, point);
      seenCorners.add(cornerIndex);
    }
  }
  const uvByVertex = new Map();
  if (vertexConsistent) {
    for (const [vertex, point] of vertexUVs) uvByVertex.set(vertex, point);
  } else {
    for (const triangle of triangles) for (let corner = 0; corner < 3; corner++) {
      const cornerIndex = triangle.index * 3 + corner;
      uvByVertex.set(`${triangle.index}:${corner}`, [Number(corners[cornerIndex * 2]), Number(corners[cornerIndex * 2 + 1])]);
    }
  }
  return { triangles, uvByVertex, eligible: vertexConsistent, vertexConsistent, seenCorners };
}

function validateIslandPartition(islands, triangleCount, cornerCount, positions, indices, limits) {
  if (!Array.isArray(islands) || islands.length < 1 || islands.length > limits.maxCharts) {
    return `Existing-layout stretch refinement is limited to 1–${limits.maxCharts} UV charts.`;
  }
  const owner = new Int16Array(triangleCount).fill(-1);
  const ids = new Set();
  let assigned = 0;
  const usedVertices = new Set();
  for (let chartIndex = 0; chartIndex < islands.length; chartIndex++) {
    const island = islands[chartIndex];
    if (!island || !Number.isInteger(Number(island.id)) || ids.has(Number(island.id))
      || !Array.isArray(island.triangleIndices) || !island.triangleIndices.length
      || !Array.isArray(island.cornerIndices) || island.cornerIndices.length !== island.triangleIndices.length * 3) {
      return 'The UV chart map is incomplete or malformed.';
    }
    ids.add(Number(island.id));
    const expectedCorners = new Set();
    for (const triangle of island.triangleIndices) {
      if (!Number.isInteger(triangle) || triangle < 0 || triangle >= triangleCount || owner[triangle] !== -1) {
        return 'The UV charts do not form a complete, non-overlapping triangle partition.';
      }
      owner[triangle] = chartIndex;
      assigned++;
      for (let corner = 0; corner < 3; corner++) {
        const vertex = Number(indices[triangle * 3 + corner]);
        if (!Number.isInteger(vertex) || vertex < 0 || vertex * 3 + 2 >= positions.length) return 'The mesh contains an invalid source vertex index.';
        usedVertices.add(vertex);
        expectedCorners.add(triangle * 3 + corner);
      }
    }
    const suppliedCorners = new Set(island.cornerIndices);
    if (suppliedCorners.size !== island.cornerIndices.length || suppliedCorners.size !== expectedCorners.size
      || [...expectedCorners].some(corner => !suppliedCorners.has(corner))) {
      return 'A UV chart contains corner references that do not match its source triangles.';
    }
  }
  if (assigned !== triangleCount || owner.some(value => value < 0) || cornerCount !== triangleCount * 3) {
    return 'The UV chart map must cover every triangle and UV corner exactly once.';
  }
  if (usedVertices.size > limits.maxVertices) return `The atlas exceeds the ${limits.maxVertices.toLocaleString()} source-vertex work limit.`;
  return null;
}

function cornersFromCharts(charts, cornerCount) {
  const result = new Float32Array(cornerCount * 2);
  for (const chart of charts) {
    for (const triangle of chart.triangles) for (let corner = 0; corner < 3; corner++) {
      const point = chart.uvByVertex.get(triangle.ids[corner]) || chart.uvByVertex.get(`${triangle.index}:${corner}`);
      if (!point || point.length < 2 || !point.every(Number.isFinite)) return null;
      const offset = (triangle.index * 3 + corner) * 2;
      result[offset] = point[0];
      result[offset + 1] = point[1];
    }
  }
  return result.every(Number.isFinite) ? result : null;
}

function updatedIslandBounds(island, corners) {
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  for (const corner of island.cornerIndices) {
    const u = Number(corners[corner * 2]), v = Number(corners[corner * 2 + 1]);
    if (![u, v].every(Number.isFinite)) return null;
    minU = Math.min(minU, u); minV = Math.min(minV, v);
    maxU = Math.max(maxU, u); maxV = Math.max(maxV, v);
  }
  return { ...island, minU, minV, maxU, maxV };
}

function chartMapsFromCorners(islands, indices, corners) {
  return islands.map(island => {
    const chart = buildChart(island, indices, corners);
    return chart ? { triangles: chart.triangles, uvByVertex: chart.uvByVertex } : null;
  });
}

/**
 * Refine the UV coordinates that already exist on a mesh. Unlike Smart UV
 * Unwrap, this never creates new seams or chart topology. Pinned, ambiguous,
 * mixed-winding and non-improving charts remain exact fixed packing obstacles.
 */
export function optimizeExistingUVLayout(geometry, islands, cornerUVs, pinnedTriangles = [], options = {}) {
  const limits = { ...UV_ATLAS_STRETCH_EDIT_LIMITS, ...options };
  const data = readGeometryData(geometry);
  if (!data || (!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs))
    || cornerUVs.length < 6 || cornerUVs.length % 6 !== 0
    || cornerUVs.length / 2 !== data.indices.length * 1) {
    return { ok: false, reason: 'The active mesh has incomplete indexed UV data.' };
  }
  const triangleCount = data.indices.length / 3;
  if (triangleCount > limits.maxTriangles) return { ok: false, reason: `Existing-layout refinement is limited to ${limits.maxTriangles.toLocaleString()} triangles.` };
  const partitionError = validateIslandPartition(islands, triangleCount, cornerUVs.length / 2, data.positions, data.indices, limits);
  if (partitionError) return { ok: false, reason: partitionError };
  if (cornerUVs.length !== data.indices.length * 2) return { ok: false, reason: 'The active mesh UV corner buffer does not match its triangle index buffer.' };

  const source = new Float32Array(cornerUVs.length);
  for (let index = 0; index < cornerUVs.length; index++) {
    const value = Number(cornerUVs[index]);
    if (!Number.isFinite(value) || Math.abs(value) > limits.coordinateLimit) return { ok: false, reason: 'The current UV layout contains a non-finite or out-of-range coordinate.' };
    source[index] = value;
  }
  for (let index = 0; index < data.positions.length; index++) {
    if (!Number.isFinite(Number(data.positions[index]))) return { ok: false, reason: 'The source mesh contains a non-finite position.' };
  }

  const safePinnedTriangles = Array.isArray(pinnedTriangles) || ArrayBuffer.isView(pinnedTriangles)
    ? [...new Set(Array.from(pinnedTriangles, Number).filter(value => Number.isInteger(value) && value >= 0 && value < triangleCount))]
    : [];
  const wholeIslandPins = getPinnedUVIslandIds(islands, safePinnedTriangles);
  const charts = islands.map(island => {
    const chart = buildChart(island, data.indices, source);
    return chart ? {
      id: Number(island.id),
      triangles: chart.triangles,
      uvByVertex: chart.uvByVertex,
      eligible: chart.eligible,
      pinned: wholeIslandPins.has(Number(island.id))
    } : null;
  });
  if (charts.some(chart => !chart)) return { ok: false, reason: 'The UV chart corners could not be mapped to their source mesh vertices.' };
  const beforeMetric = measureUVAtlasStretch(charts, data.positions);
  if (!beforeMetric) return { ok: false, reason: 'The current UV atlas contains degenerate or invalid triangles.' };
  const mixedOrientation = new Set(beforeMetric.mixedOrientationCharts || []);
  for (const index of mixedOrientation) charts[index].pinned = true;

  const optimizerOptions = {
    maxCharts: limits.maxCharts,
    maxTriangles: limits.maxTriangles,
    maxVertices: limits.maxVertices,
    maxTriangleEvaluations: limits.maxTriangleEvaluations,
    iterations: limits.iterations,
    maxCandidateCharts: limits.maxCandidateCharts,
    lineSearchSteps: limits.lineSearchSteps
  };
  const optimized = limits.joint === true
    ? optimizeUVAtlasJointStretch(charts, data.positions, optimizerOptions)
    : optimizeUVAtlasStretch(charts, data.positions, optimizerOptions);
  if (!optimized.ok) return { ok: false, reason: optimized.reason || 'The UV atlas could not be refined safely.' };
  if (optimized.improvedCharts < 1) return { ok: false, reason: 'The current atlas has no eligible chart with a measurable stretch improvement.' };

  const optimizedCorners = cornersFromCharts(optimized.charts, triangleCount * 3);
  if (!optimizedCorners) return { ok: false, reason: 'The stretch optimizer returned incomplete UV coordinates.' };
  const changedChartIds = new Set();
  const unchangedChartTriangles = [];
  for (let index = 0; index < optimized.charts.length; index++) {
    const original = charts[index], candidate = optimized.charts[index];
    let changed = false;
    for (const triangle of original.triangles) for (let corner = 0; corner < 3; corner++) {
      const before = original.uvByVertex.get(triangle.ids[corner]) || original.uvByVertex.get(`${triangle.index}:${corner}`);
      const after = candidate.uvByVertex.get(triangle.ids[corner]) || candidate.uvByVertex.get(`${triangle.index}:${corner}`);
      if (!before || !after || before[0] !== after[0] || before[1] !== after[1]) changed = true;
    }
    if (changed && !original.pinned && !mixedOrientation.has(index) && original.eligible !== false) changedChartIds.add(original.id);
    else unchangedChartTriangles.push(...islands[index].triangleIndices);
  }
  if (!changedChartIds.size) return { ok: false, reason: 'The current atlas has no movable chart with a measurable improvement.' };

  const repackIslands = islands.map(island => updatedIslandBounds(island, optimizedCorners));
  if (repackIslands.some(island => !island)) return { ok: false, reason: 'The optimized chart bounds could not be validated.' };
  const fixedTriangles = [...new Set([...safePinnedTriangles, ...unchangedChartTriangles])];
  const packed = packUVIslandsWithPins(optimizedCorners, repackIslands, fixedTriangles, {
    padding: limits.padding,
    maxIslands: limits.maxCharts,
    maxTriangles: limits.maxTriangles
  });
  if (!packed) return { ok: false, reason: 'The refined charts cannot be packed inside the 0–1 tile around fixed charts. No UVs were changed.' };
  for (const value of packed) {
    if (!Number.isFinite(value) || value < -1e-6 || value > 1 + 1e-6) {
      return { ok: false, reason: 'The packed UV atlas would leave the 0–1 tile.' };
    }
  }

  const fixedIds = getPinnedUVIslandIds(islands, fixedTriangles);
  for (const island of islands) if (fixedIds.has(island.id)) {
    for (const corner of island.cornerIndices) {
      if (packed[corner * 2] !== source[corner * 2] || packed[corner * 2 + 1] !== source[corner * 2 + 1]) {
        return { ok: false, reason: 'A fixed UV chart moved during packing. No UVs were changed.' };
      }
    }
  }

  const finalCharts = chartMapsFromCorners(islands, data.indices, packed);
  if (finalCharts.some(chart => !chart)) return { ok: false, reason: 'The packed UV atlas could not be re-measured.' };
  const finalMetric = measureUVAtlasStretch(finalCharts, data.positions);
  const improvementThreshold = Math.max(1e-7, beforeMetric.score * limits.improvementEpsilon);
  if (!finalMetric || !(finalMetric.score < beforeMetric.score - improvementThreshold)) {
    return { ok: false, reason: 'Packing did not preserve a measurable reduction in complete-atlas stretch. No UVs were changed.' };
  }
  return {
    ok: true,
    cornerUVs: packed,
    before: beforeMetric.score,
    after: finalMetric.score,
    reductionPercent: Math.max(0, (beforeMetric.score - finalMetric.score) / beforeMetric.score * 100),
    improvedCharts: changedChartIds.size,
    fixedCharts: fixedIds.size,
    triangleCount,
    vertexCount: new Set(Array.from(data.indices, Number)).size,
    triangleEvaluationBudget: optimized.triangleEvaluationBudget,
    iterationsPerChart: optimized.iterationsPerChart,
    candidateCharts: optimized.candidateCharts,
    candidateChartIndexes: optimized.candidateChartIndexes,
    availableCandidateCharts: optimized.availableCandidateCharts,
    deferredCandidateCharts: optimized.deferredCandidateCharts,
    limits: {
      maxCharts: limits.maxCharts,
      maxTriangles: limits.maxTriangles,
      maxVertices: limits.maxVertices,
      maxTriangleEvaluations: limits.maxTriangleEvaluations,
      maxCandidateCharts: limits.maxCandidateCharts,
      joint: limits.joint === true,
      lineSearchSteps: limits.lineSearchSteps
    }
  };
}
