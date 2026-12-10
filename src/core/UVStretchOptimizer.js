const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = value => Math.hypot(value[0], value[1], value[2]);

function pointAt(positions, vertex) {
  const point = [Number(positions[vertex * 3]), Number(positions[vertex * 3 + 1]), Number(positions[vertex * 3 + 2])];
  return point.every(Number.isFinite) ? point : null;
}

/** Area-normalized symmetric-Dirichlet stretch score; lower is better. */
export function measureUVChartStretch(chartTriangles, positions, uvByVertex) {
  const safePositions = positions?.array || positions;
  let totalArea = 0, totalUVArea = 0;
  const jacobians = [];
  for (const triangle of chartTriangles || []) {
    const ids = triangle.ids;
    const p0 = pointAt(safePositions, ids[0]), p1 = pointAt(safePositions, ids[1]), p2 = pointAt(safePositions, ids[2]);
    const uv0 = uvByVertex?.get(ids[0]), uv1 = uvByVertex?.get(ids[1]), uv2 = uvByVertex?.get(ids[2]);
    if (!p0 || !p1 || !p2 || ![uv0, uv1, uv2].every(point => point?.length >= 2 && point.every(Number.isFinite))) return null;
    const e1 = subtract(p1, p0), e2 = subtract(p2, p0);
    const x1 = length(e1), y2 = length(cross(e1, e2)) / Math.max(x1, 1e-20);
    const x2 = dot(e2, e1) / Math.max(x1, 1e-20);
    const area = x1 * y2 * 0.5;
    if (!Number.isFinite(area) || area < 1e-13 || y2 < 1e-12) return null;
    const du1 = uv1[0] - uv0[0], dv1 = uv1[1] - uv0[1];
    const du2 = uv2[0] - uv0[0], dv2 = uv2[1] - uv0[1];
    const a = du1 / x1, c = dv1 / x1;
    const b = (du2 - a * x2) / y2, d = (dv2 - c * x2) / y2;
    const determinant = a * d - b * c;
    const uvArea = Math.abs(determinant) * area;
    if (![a, b, c, d, uvArea].every(Number.isFinite) || uvArea < 1e-14) return null;
    totalArea += area;
    totalUVArea += uvArea;
    jacobians.push({ area, a, b, c, d });
  }
  const globalScaleSquared = totalUVArea / totalArea;
  if (!Number.isFinite(globalScaleSquared) || globalScaleSquared < 1e-15) return null;
  let weightedEnergy = 0;
  for (const item of jacobians) {
    const trace = item.a * item.a + item.b * item.b + item.c * item.c + item.d * item.d;
    const determinantSquared = (item.a * item.d - item.b * item.c) ** 2;
    const discriminant = Math.max(0, trace * trace - 4 * determinantSquared);
    const largest = (trace + Math.sqrt(discriminant)) * 0.5 / globalScaleSquared;
    const smallest = (trace - Math.sqrt(discriminant)) * 0.5 / globalScaleSquared;
    if (!Number.isFinite(largest) || !Number.isFinite(smallest) || smallest < 1e-12) return null;
    const energy = largest + smallest + 1 / largest + 1 / smallest;
    if (!Number.isFinite(energy)) return null;
    weightedEnergy += item.area * energy;
  }
  const score = weightedEnergy / totalArea;
  return Number.isFinite(score) ? { score, area: totalArea, triangleCount: jacobians.length } : null;
}

function uvPointForTriangle(uvByVertex, triangle, corner) {
  const vertex = triangle.ids[corner];
  const byVertex = uvByVertex?.get(vertex);
  if (byVertex?.length >= 2) return byVertex;
  return uvByVertex?.get(`${triangle.index}:${corner}`) || null;
}

/**
 * Area-weighted symmetric-Dirichlet score normalized against one shared
 * surface-to-UV density for every chart in the atlas.
 */
export function measureUVAtlasStretch(charts, positions) {
  const safePositions = positions?.array || positions;
  if (!Array.isArray(charts) || !charts.length) return null;
  const jacobians = [];
  let totalArea = 0, totalUVArea = 0;
  const mixedOrientationCharts = [];
  for (let chartIndex = 0; chartIndex < charts.length; chartIndex++) {
    const chart = charts[chartIndex];
    if (!Array.isArray(chart?.triangles) || !chart.triangles.length || !(chart.uvByVertex instanceof Map)) return null;
    let orientation = 0, mixedOrientation = false;
    for (const triangle of chart.triangles) {
      if (!Array.isArray(triangle?.ids) || triangle.ids.length !== 3) return null;
      const points = triangle.ids.map(vertex => pointAt(safePositions, vertex));
      const uv = [0, 1, 2].map(corner => uvPointForTriangle(chart.uvByVertex, triangle, corner));
      if (points.some(point => !point) || uv.some(point => !point || point.length < 2 || !point.every(Number.isFinite))) return null;
      const e1 = subtract(points[1], points[0]), e2 = subtract(points[2], points[0]);
      const x1 = length(e1), y2 = length(cross(e1, e2)) / Math.max(x1, 1e-20);
      const x2 = dot(e2, e1) / Math.max(x1, 1e-20);
      const area = x1 * y2 * 0.5;
      if (!Number.isFinite(area) || area < 1e-13 || x1 < 1e-10 || y2 < 1e-12) return null;
      const du1 = uv[1][0] - uv[0][0], dv1 = uv[1][1] - uv[0][1];
      const du2 = uv[2][0] - uv[0][0], dv2 = uv[2][1] - uv[0][1];
      const a = du1 / x1, c = dv1 / x1;
      const b = (du2 - a * x2) / y2, d = (dv2 - c * x2) / y2;
      const determinant = a * d - b * c;
      const uvArea = Math.abs(determinant) * area;
      if (![a, b, c, d, determinant, uvArea].every(Number.isFinite) || uvArea < 1e-14 || Math.abs(determinant) < 1e-12) return null;
      const sign = Math.sign(determinant);
      if (orientation && sign !== orientation) mixedOrientation = true;
      if (!orientation) orientation = sign;
      totalArea += area;
      totalUVArea += uvArea;
      jacobians.push({ area, a, b, c, d, chartIndex });
    }
    if (mixedOrientation) mixedOrientationCharts.push(chartIndex);
  }
  const globalScaleSquared = totalUVArea / totalArea;
  if (!Number.isFinite(globalScaleSquared) || globalScaleSquared < 1e-15) return null;
  let weightedEnergy = 0;
  const chartEnergy = charts.map(() => ({ area: 0, weightedEnergy: 0 }));
  for (const item of jacobians) {
    const trace = item.a * item.a + item.b * item.b + item.c * item.c + item.d * item.d;
    const determinantSquared = (item.a * item.d - item.b * item.c) ** 2;
    const discriminant = Math.max(0, trace * trace - 4 * determinantSquared);
    const largest = (trace + Math.sqrt(discriminant)) * 0.5 / globalScaleSquared;
    const smallest = (trace - Math.sqrt(discriminant)) * 0.5 / globalScaleSquared;
    if (!Number.isFinite(largest) || !Number.isFinite(smallest) || smallest < 1e-12) return null;
    const energy = largest + smallest + 1 / largest + 1 / smallest;
    if (!Number.isFinite(energy)) return null;
    const contribution = item.area * energy;
    weightedEnergy += contribution;
    const chart = chartEnergy[item.chartIndex];
    chart.area += item.area;
    chart.weightedEnergy += contribution;
  }
  const score = weightedEnergy / totalArea;
  const chartScores = chartEnergy.map((chart, index) => ({
    index,
    area: chart.area,
    score: chart.area > 0 ? chart.weightedEnergy / chart.area : null,
    weightedExcess: chart.area > 0 ? Math.max(0, chart.weightedEnergy - chart.area * 4) : 0
  }));
  return Number.isFinite(score)
    ? { score, meshArea: totalArea, uvArea: totalUVArea, globalTexelDensity: Math.sqrt(globalScaleSquared), triangleCount: jacobians.length, mixedOrientationCharts, chartScores }
    : null;
}

/**
 * Bounded coordinate-descent refinement using one atlas-wide density reference.
 * Fixed/pinned charts contribute to the objective but are never candidates.
 */
export function optimizeUVAtlasStretch(charts, positions, {
  maxCharts = 8,
  maxTriangles = 512,
  maxVertices = 4096,
  maxTriangleEvaluations = 180000,
  iterations = 36,
  maxCandidateCharts = Infinity
} = {}) {
  if (!Array.isArray(charts) || !charts.length || charts.length > maxCharts) {
    return { ok: false, reason: 'Atlas stretch refinement is limited to small chart sets.', improvedCharts: 0 };
  }
  let triangleCount = 0, vertexCount = 0;
  const normalized = [];
  for (const chart of charts) {
    if (!Array.isArray(chart?.triangles) || !chart.triangles.length || !(chart.uvByVertex instanceof Map)) {
      return { ok: false, reason: 'The chart data is incomplete for atlas stretch refinement.', improvedCharts: 0 };
    }
    triangleCount += chart.triangles.length;
    const vertices = new Set(chart.triangles.flatMap(triangle => triangle.ids || []));
    vertexCount += vertices.size;
    normalized.push({ ...chart, triangles: chart.triangles, uvByVertex: chart.uvByVertex });
  }
  if (triangleCount > maxTriangles || vertexCount > maxVertices) {
    return { ok: false, reason: 'The atlas exceeds the bounded global stretch work limits.', improvedCharts: 0, triangleCount, vertexCount };
  }
  const before = measureUVAtlasStretch(normalized, positions);
  if (!before) return { ok: false, reason: 'The atlas contains invalid UV triangles.', improvedCharts: 0, triangleCount, vertexCount };
  const mixedOrientation = new Set(before.mixedOrientationCharts || []);
  let candidateIndexes = normalized.flatMap((chart, index) => {
    if (chart.pinned || mixedOrientation.has(index) || chart.eligible === false || chart.triangles.length < 2
      || chart.triangles.some(triangle => triangle.ids.some(vertex => !chart.uvByVertex.has(vertex)))) return [];
    return [index];
  });
  const availableCandidateCharts = candidateIndexes.length;
  const candidateLimit = Number.isFinite(Number(maxCandidateCharts))
    ? Math.max(0, Math.floor(Number(maxCandidateCharts))) : Infinity;
  if (candidateIndexes.length > candidateLimit) {
    const rank = new Map((before.chartScores || []).map(chart => [chart.index, chart]));
    candidateIndexes = candidateIndexes
      .slice()
      .sort((a, b) => {
        const left = rank.get(a) || { weightedExcess: 0, score: 0 };
        const right = rank.get(b) || { weightedExcess: 0, score: 0 };
        return right.weightedExcess - left.weightedExcess
          || (right.score || 0) - (left.score || 0)
          || a - b;
      })
      .slice(0, candidateLimit)
      .sort((a, b) => a - b);
  }
  // Reserve for the initial score, each candidate's chart/global measurements,
  // each post-density global measurement and conservative fixed overhead.
  const fixedMeasurementReserve = triangleCount * (normalized.length * 3 + 4);
  const evaluationBudget = Math.max(0, Math.floor(Number(maxTriangleEvaluations) || 180000) - fixedMeasurementReserve);
  const candidateCharts = candidateIndexes.length;
  const fullPassPerIteration = Math.max(1, triangleCount * 13 * Math.max(1, candidateCharts));
  const iterationLimit = candidateCharts
    ? Math.min(36, Math.max(0, Math.floor(Number(iterations) || 36)), Math.floor(evaluationBudget / fullPassPerIteration))
    : 0;
  if (!candidateCharts || iterationLimit < 1 || evaluationBudget < fullPassPerIteration) {
    return {
      ok: true, charts: normalized, improvedCharts: 0, candidateCharts, availableCandidateCharts, candidateChartIndexes: candidateIndexes.slice(),
      deferredCandidateCharts: Math.max(0, availableCandidateCharts - candidateCharts), before: before.score, after: before.score,
      reductionPercent: 0, triangleCount, vertexCount, iterationsPerChart: 0,
      triangleEvaluationBudget: fixedMeasurementReserve,
      skippedPinnedCharts: normalized.filter(chart => chart.pinned).length
    };
  }
  let working = normalized.slice();
  let currentMetric = before;
  let improvedCharts = 0;
  const skippedPinnedCharts = normalized.filter(chart => chart.pinned).length;
  for (const index of candidateIndexes) {
    const chart = working[index];
    const local = optimizeUVChartStretch(chart.triangles, positions, chart.uvByVertex, { iterations: iterationLimit });
    const shapeChart = { ...chart, uvByVertex: local.improved ? local.uvByVertex : chart.uvByVertex };
    const shapeCandidate = working.slice();
    shapeCandidate[index] = shapeChart;
    const shapeMetric = measureUVAtlasStretch(shapeCandidate, positions);
    const threshold = Math.max(1e-7, currentMetric.score * 1e-5);
    let bestCandidate = shapeMetric && shapeMetric.score < currentMetric.score - threshold ? shapeCandidate : null;
    let bestMetric = bestCandidate ? shapeMetric : currentMetric;

    // Align this movable chart's mean texel density to the remaining atlas.
    // Scaling is uniform around the chart centroid, so it cannot change shape
    // or winding; the full atlas objective still decides whether it is kept.
    const chartMetric = measureUVAtlasStretch([shapeChart], positions);
    if (chartMetric && chartMetric.meshArea > 1e-12) {
      const otherMeshArea = shapeMetric?.meshArea - chartMetric.meshArea;
      const otherUVArea = shapeMetric?.uvArea - chartMetric.uvArea;
      if (otherMeshArea > 1e-12 && otherUVArea > 1e-14) {
        const chartDensitySquared = chartMetric.uvArea / chartMetric.meshArea;
        const otherDensitySquared = otherUVArea / otherMeshArea;
        const scaleFactor = Math.sqrt(otherDensitySquared / chartDensitySquared);
        if (Number.isFinite(scaleFactor) && scaleFactor >= 0.25 && scaleFactor <= 4
          && Math.abs(scaleFactor - 1) > 1e-5) {
          const entries = [...shapeChart.uvByVertex.entries()];
          const center = entries.reduce((sum, [, uv]) => [sum[0] + uv[0] / entries.length, sum[1] + uv[1] / entries.length], [0, 0]);
          const scaledMap = new Map(entries.map(([vertex, uv]) => [
            vertex,
            [center[0] + (uv[0] - center[0]) * scaleFactor, center[1] + (uv[1] - center[1]) * scaleFactor]
          ]));
          const scaledCandidate = working.slice();
          scaledCandidate[index] = { ...shapeChart, uvByVertex: scaledMap };
          const scaledMetric = measureUVAtlasStretch(scaledCandidate, positions);
          const comparisonScore = bestMetric === currentMetric ? currentMetric.score : bestMetric.score;
          if (scaledMetric && scaledMetric.score < comparisonScore - threshold) {
            bestCandidate = scaledCandidate;
            bestMetric = scaledMetric;
          }
        }
      }
    }
    if (bestCandidate) {
      working = bestCandidate;
      currentMetric = bestMetric;
      improvedCharts++;
    }
  }
  const reductionPercent = before.score > 1e-10
    ? Math.max(0, (before.score - currentMetric.score) / before.score * 100) : 0;
  return {
    ok: true,
    charts: working,
    improvedCharts,
    candidateCharts,
    availableCandidateCharts,
    candidateChartIndexes: candidateIndexes.slice(),
    deferredCandidateCharts: Math.max(0, availableCandidateCharts - candidateCharts),
    before: before.score,
    after: currentMetric.score,
    reductionPercent,
    triangleCount,
    vertexCount,
    iterationsPerChart: iterationLimit,
    triangleEvaluationBudget: Math.max(0, Math.min(Number(maxTriangleEvaluations) || 180000, fixedMeasurementReserve + triangleCount * iterationLimit * 13 * candidateCharts)),
    skippedPinnedCharts
  };
}


/**
 * Jointly optimize every supported chart against one shared atlas-density
 * objective. Unlike coordinate descent, each gradient step updates all free
 * UV vertices together; every movable chart receives its own two gauge anchors.
 * Fixed charts remain in the shared objective but contribute no free variables.
 */
export function optimizeUVAtlasJointStretch(charts, positions, {
  maxCharts = 16,
  maxTriangles = 1200,
  maxVertices = 6000,
  maxTriangleEvaluations = 96000,
  iterations = 4,
  lineSearchSteps = 10
} = {}) {
  if (!Array.isArray(charts) || !charts.length || charts.length > maxCharts) {
    return { ok: false, reason: `Joint atlas refinement is limited to 1–${maxCharts} charts.`, improvedCharts: 0 };
  }
  const sourcePositions = positions?.array || positions;
  if (!sourcePositions || sourcePositions.length < 9 || sourcePositions.length % 3 !== 0) {
    return { ok: false, reason: 'The source mesh positions are incomplete for joint atlas refinement.', improvedCharts: 0 };
  }

  let triangleCount = 0;
  const vertexCount = charts.reduce((sum, chart) => {
    const keys = new Set();
    for (const triangle of chart?.triangles || []) for (let corner = 0; corner < 3; corner++) {
      const vertex = triangle?.ids?.[corner];
      if (Number.isInteger(vertex)) keys.add(chart.eligible === false ? `${triangle.index}:${corner}` : vertex);
    }
    return sum + keys.size;
  }, 0);
  for (const chart of charts) {
    if (!Array.isArray(chart?.triangles) || !chart.triangles.length || !(chart.uvByVertex instanceof Map)) {
      return { ok: false, reason: 'The chart data is incomplete for joint atlas refinement.', improvedCharts: 0 };
    }
    triangleCount += chart.triangles.length;
  }
  if (triangleCount > maxTriangles || vertexCount > maxVertices) {
    return { ok: false, reason: `Joint atlas refinement is limited to ${maxTriangles} triangles and ${maxVertices.toLocaleString()} used vertices.`, improvedCharts: 0, triangleCount, vertexCount };
  }

  const beforeMetric = measureUVAtlasStretch(charts, sourcePositions);
  if (!beforeMetric) return { ok: false, reason: 'The atlas contains degenerate or invalid UV triangles.', improvedCharts: 0, triangleCount, vertexCount };
  const mixedOrientation = new Set(beforeMetric.mixedOrientationCharts || []);
  const syntheticPositions = [];
  const initialUV = [];
  const chartVertexMaps = [];
  const jointCharts = [];
  const fixedIds = new Set();
  const candidateChartIndexes = [];
  const triangleInfo = [];
  const expectedSigns = [];
  const makeSyntheticVertex = (chartIndex, sourceKey, sourceVertex, uv) => {
    if (!Number.isInteger(sourceVertex) || sourceVertex < 0 || sourceVertex * 3 + 2 >= sourcePositions.length
      || !uv || uv.length < 2 || !Number.isFinite(Number(uv[0])) || !Number.isFinite(Number(uv[1]))) return null;
    const id = syntheticPositions.length / 3;
    syntheticPositions.push(Number(sourcePositions[sourceVertex * 3]), Number(sourcePositions[sourceVertex * 3 + 1]), Number(sourcePositions[sourceVertex * 3 + 2]));
    initialUV.push(Number(uv[0]), Number(uv[1]));
    chartVertexMaps[chartIndex].set(sourceKey, id);
    return id;
  };

  for (let chartIndex = 0; chartIndex < charts.length; chartIndex++) {
    const chart = charts[chartIndex];
    const keyMap = new Map();
    chartVertexMaps.push(keyMap);
    const syntheticTriangles = [];
    for (const triangle of chart.triangles) {
      if (!Array.isArray(triangle?.ids) || triangle.ids.length !== 3) {
        return { ok: false, reason: 'A chart contains an invalid triangle reference.', improvedCharts: 0, triangleCount, vertexCount };
      }
      const ids = [];
      for (let corner = 0; corner < 3; corner++) {
        const sourceVertex = triangle.ids[corner];
        const sourceKey = chart.eligible === false ? `${triangle.index}:${corner}` : sourceVertex;
        const uv = uvPointForTriangle(chart.uvByVertex, triangle, corner);
        let synthetic = keyMap.get(sourceKey);
        if (!Number.isInteger(synthetic)) {
          synthetic = makeSyntheticVertex(chartIndex, sourceKey, sourceVertex, uv);
          if (synthetic === null) return { ok: false, reason: 'The atlas contains a missing or malformed UV vertex.', improvedCharts: 0, triangleCount, vertexCount };
        } else if (!uv || !sameUVPoint(uv, [initialUV[synthetic * 2], initialUV[synthetic * 2 + 1]])) {
          return { ok: false, reason: 'A joint chart contains inconsistent UV vertex references.', improvedCharts: 0, triangleCount, vertexCount };
        }
        ids.push(synthetic);
      }
      syntheticTriangles.push({ index: triangle.index, ids });
    }
    const movable = !chart.pinned && chart.eligible !== false && !mixedOrientation.has(chartIndex) && chart.triangles.length >= 2;
    if (!movable) for (const id of keyMap.values()) fixedIds.add(id);
    else {
      const anchors = farthestPair([...keyMap.values()], syntheticPositions);
      if (!anchors) for (const id of keyMap.values()) fixedIds.add(id);
      else {
        fixedIds.add(anchors[0]);
        fixedIds.add(anchors[1]);
        candidateChartIndexes.push(chartIndex);
      }
    }
    jointCharts.push({ ...chart, triangles: syntheticTriangles, uvByVertex: new Map() });
    for (const id of keyMap.values()) jointCharts[chartIndex].uvByVertex.set(id, [initialUV[id * 2], initialUV[id * 2 + 1]]);
  }

  if (syntheticPositions.length / 3 !== vertexCount) {
    return { ok: false, reason: 'The joint atlas vertex map failed its complete-coverage check.', improvedCharts: 0, triangleCount, vertexCount };
  }
  const preparedPositions = new Float64Array(syntheticPositions);
  const preparedCharts = jointCharts;
  let totalMeshArea = 0;
  for (const chart of preparedCharts) for (const triangle of chart.triangles) {
    const [p0, p1, p2] = triangle.ids.map(id => pointAt(preparedPositions, id));
    if (!p0 || !p1 || !p2) return { ok: false, reason: 'The source mesh contains a non-finite position.', improvedCharts: 0 };
    const e1 = subtract(p1, p0), e2 = subtract(p2, p0);
    const x1 = length(e1), y2 = length(cross(e1, e2)) / Math.max(x1, 1e-20);
    const x2 = dot(e2, e1) / Math.max(x1, 1e-20);
    const area = x1 * y2 * 0.5;
    if (![x1, y2, x2, area].every(Number.isFinite) || x1 < 1e-10 || y2 < 1e-12 || area < 1e-13) {
      return { ok: false, reason: 'A source triangle is degenerate and cannot be jointly optimized.', improvedCharts: 0 };
    }
    triangleInfo.push({ ids: triangle.ids, x1, x2, y2, area });
    totalMeshArea += area;
  }
  if (triangleInfo.length !== triangleCount || !(totalMeshArea > 0)) {
    return { ok: false, reason: 'The joint atlas triangle map is incomplete.', improvedCharts: 0 };
  }
  for (const chart of preparedCharts) for (const triangle of chart.triangles) {
    const points = triangle.ids.map(id => chart.uvByVertex.get(id));
    const determinant = ((points[1][0] - points[0][0]) / triangleInfo[expectedSigns.length].x1)
      * ((points[2][1] - points[0][1] - (points[1][1] - points[0][1]) / triangleInfo[expectedSigns.length].x1 * triangleInfo[expectedSigns.length].x2) / triangleInfo[expectedSigns.length].y2)
      - ((points[2][0] - points[0][0] - (points[1][0] - points[0][0]) / triangleInfo[expectedSigns.length].x1 * triangleInfo[expectedSigns.length].x2) / triangleInfo[expectedSigns.length].y2)
      * ((points[1][1] - points[0][1]) / triangleInfo[expectedSigns.length].x1);
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) {
      return { ok: false, reason: 'The atlas contains a collapsed UV triangle.', improvedCharts: 0 };
    }
    expectedSigns.push(Math.sign(determinant));
  }

  const initial = new Float64Array(initialUV);
  const evaluate = (coordinates, withGradient) => {
    const records = [];
    let uvArea = 0;
    for (let index = 0; index < triangleInfo.length; index++) {
      const info = triangleInfo[index], [i0, i1, i2] = info.ids;
      const u0 = coordinates[i0 * 2], v0 = coordinates[i0 * 2 + 1];
      const du1 = coordinates[i1 * 2] - u0, dv1 = coordinates[i1 * 2 + 1] - v0;
      const du2 = coordinates[i2 * 2] - u0, dv2 = coordinates[i2 * 2 + 1] - v0;
      const a = du1 / info.x1, c = dv1 / info.x1;
      const b = (du2 - a * info.x2) / info.y2, d = (dv2 - c * info.x2) / info.y2;
      const determinant = a * d - b * c;
      if (![a, b, c, d, determinant].every(Number.isFinite)
        || Math.abs(determinant) < 1e-12 || Math.sign(determinant) !== expectedSigns[index]) return null;
      const trace = a * a + b * b + c * c + d * d;
      const detSquared = determinant * determinant;
      const uvTriangleArea = Math.abs(determinant) * info.area;
      if (![trace, uvTriangleArea].every(Number.isFinite) || uvTriangleArea < 1e-14) return null;
      uvArea += uvTriangleArea;
      records.push({ ...info, a, b, c, d, determinant, trace, detSquared });
    }
    const q = uvArea / totalMeshArea;
    if (!Number.isFinite(q) || q < 1e-15) return null;
    let energy = 0, dEnergyDScale = 0;
    for (const item of records) {
      const inverseDetSquared = 1 / item.detSquared;
      energy += item.area * (item.trace / q + q * item.trace * inverseDetSquared);
      dEnergyDScale += item.area * (-item.trace / (q * q) + item.trace * inverseDetSquared);
    }
    if (!Number.isFinite(energy)) return null;
    let gradient = null;
    if (withGradient) {
      gradient = new Float64Array(coordinates.length);
      for (const item of records) {
        const { a, b, c, d, determinant, trace, detSquared, area, x1, x2, y2, ids } = item;
        const inverseDetSquared = 1 / detSquared;
        const inverseDetCubed = inverseDetSquared / determinant;
        const scaleDerivative = dEnergyDScale * area / totalMeshArea * Math.sign(determinant);
        const ga = 2 * a / q + q * (2 * a * inverseDetSquared - 2 * trace * d * inverseDetCubed) + scaleDerivative * d;
        const gb = 2 * b / q + q * (2 * b * inverseDetSquared + 2 * trace * c * inverseDetCubed) - scaleDerivative * c;
        const gc = 2 * c / q + q * (2 * c * inverseDetSquared + 2 * trace * b * inverseDetCubed) - scaleDerivative * b;
        const gd = 2 * d / q + q * (2 * d * inverseDetSquared - 2 * trace * a * inverseDetCubed) + scaleDerivative * a;
        const gu1 = ga / x1 - gb * x2 / (x1 * y2), gu2 = gb / y2;
        const gv1 = gc / x1 - gd * x2 / (x1 * y2), gv2 = gd / y2;
        const contributions = [
          [ids[0], -(gu1 + gu2), -(gv1 + gv2)],
          [ids[1], gu1, gv1],
          [ids[2], gu2, gv2]
        ];
        for (const [id, gu, gv] of contributions) {
          if (fixedIds.has(id)) continue;
          gradient[id * 2] += area * gu;
          gradient[id * 2 + 1] += area * gv;
        }
      }
      for (let id = 0; id < coordinates.length / 2; id++) {
        if (fixedIds.has(id)) continue;
        if (!Number.isFinite(gradient[id * 2]) || !Number.isFinite(gradient[id * 2 + 1])) return null;
      }
    }
    return { energy, score: energy / totalMeshArea, q, gradient };
  };

  let evaluationCount = 0;
  const consumeEvaluation = (coordinates, withGradient) => {
    if (evaluationCount + triangleCount > maxTriangleEvaluations) return null;
    evaluationCount += triangleCount;
    return evaluate(coordinates, withGradient);
  };
  let current = initial;
  let evaluated = consumeEvaluation(current, true);
  if (!evaluated) return { ok: false, reason: 'The joint atlas exceeded its evaluation budget before starting.', improvedCharts: 0, triangleCount, vertexCount, triangleEvaluationBudget: evaluationCount };
  const before = evaluated.score;
  const requestedIterations = Math.max(1, Math.min(8, Math.floor(Number(iterations) || 4)));
  const requestedLineSearch = Math.max(1, Math.min(12, Math.floor(Number(lineSearchSteps) || 10)));
  let completedIterations = 0;
  for (let iteration = 0; iteration < requestedIterations; iteration++) {
    let maximumGradient = 0, gradientSquared = 0;
    for (let id = 0; id < current.length / 2; id++) {
      if (fixedIds.has(id)) continue;
      const gu = evaluated.gradient[id * 2], gv = evaluated.gradient[id * 2 + 1];
      maximumGradient = Math.max(maximumGradient, Math.abs(gu), Math.abs(gv));
      gradientSquared += gu * gu + gv * gv;
    }
    if (!Number.isFinite(maximumGradient) || maximumGradient < 1e-8 || !Number.isFinite(gradientSquared)) break;
    let step = 0.02 / maximumGradient;
    let accepted = null;
    for (let attempt = 0; attempt < requestedLineSearch; attempt++) {
      const candidate = new Float64Array(current);
      for (let id = 0; id < candidate.length / 2; id++) {
        if (fixedIds.has(id)) continue;
        candidate[id * 2] -= step * evaluated.gradient[id * 2];
        candidate[id * 2 + 1] -= step * evaluated.gradient[id * 2 + 1];
        if (!Number.isFinite(candidate[id * 2]) || !Number.isFinite(candidate[id * 2 + 1])
          || Math.abs(candidate[id * 2]) > 16 || Math.abs(candidate[id * 2 + 1]) > 16) return { ok: false, reason: 'The joint optimizer reached an unsafe UV coordinate. No layout was changed.', improvedCharts: 0, triangleCount, vertexCount, triangleEvaluationBudget: evaluationCount };
      }
      const next = consumeEvaluation(candidate, false);
      if (!next) break;
      const armijoBound = evaluated.energy - 1e-4 * step * gradientSquared;
      if (next.energy < evaluated.energy && next.energy <= armijoBound + Math.max(1e-12, evaluated.energy * 1e-10)) {
        accepted = candidate;
        break;
      }
      step *= 0.5;
    }
    if (!accepted) break;
    current = accepted;
    evaluated = consumeEvaluation(current, true);
    if (!evaluated) break;
    completedIterations++;
  }

  let improvedCharts = 0;
  const outputCharts = charts.map((chart, chartIndex) => {
    const resultMap = new Map();
    for (const [sourceKey, syntheticId] of chartVertexMaps[chartIndex]) {
      resultMap.set(sourceKey, [current[syntheticId * 2], current[syntheticId * 2 + 1]]);
      if (current[syntheticId * 2] !== initial[syntheticId * 2] || current[syntheticId * 2 + 1] !== initial[syntheticId * 2 + 1]) {
        // Count each chart once below.
      }
    }
    const changed = [...chartVertexMaps[chartIndex].values()].some(id =>
      current[id * 2] !== initial[id * 2] || current[id * 2 + 1] !== initial[id * 2 + 1]);
    if (changed) improvedCharts++;
    return { ...chart, uvByVertex: resultMap };
  });
  const reductionPercent = before > 1e-10 ? Math.max(0, (before - evaluated.score) / before * 100) : 0;
  return {
    ok: true,
    charts: outputCharts,
    improvedCharts,
    candidateCharts: candidateChartIndexes.length,
    availableCandidateCharts: candidateChartIndexes.length,
    candidateChartIndexes: candidateChartIndexes.slice(),
    deferredCandidateCharts: 0,
    before,
    after: evaluated.score,
    reductionPercent,
    triangleCount,
    vertexCount,
    iterationsPerChart: completedIterations,
    triangleEvaluationBudget: evaluationCount,
    fixedCharts: charts.length - candidateChartIndexes.length
  };
}

function sameUVPoint(a, b, epsilon = 1e-7) {
  return Boolean(a && b && Math.abs(Number(a[0]) - Number(b[0])) <= epsilon
    && Math.abs(Number(a[1]) - Number(b[1])) <= epsilon);
}

function farthestPair(vertices, positions) {
  const first = vertices[0], origin = pointAt(positions, first);
  if (!origin) return null;
  const farthest = source => {
    let best = null;
    for (const vertex of vertices) {
      if (vertex === source) continue;
      const point = pointAt(positions, vertex);
      if (!point) return null;
      const delta = subtract(point, source === first ? origin : pointAt(positions, source));
      const distance = dot(delta, delta);
      if (!best || distance > best.distance) best = { vertex, distance };
    }
    return best;
  };
  const second = farthest(first);
  if (!second || second.distance < 1e-12) return null;
  const third = farthest(second.vertex);
  if (!third || third.distance < 1e-12) return null;
  return [second.vertex, third.vertex];
}

function evaluateSymmetricDirichlet(chartTriangles, positions, uvByVertex, vertexIndex, fixedIds, withGradient = false) {
  const gradient = withGradient ? new Float64Array(vertexIndex.size * 2) : null;
  let energy = 0, totalArea = 0;
  let orientation = 0;
  for (const triangle of chartTriangles) {
    const ids = triangle.ids;
    const p0 = pointAt(positions, ids[0]), p1 = pointAt(positions, ids[1]), p2 = pointAt(positions, ids[2]);
    const uv0 = uvByVertex.get(ids[0]), uv1 = uvByVertex.get(ids[1]), uv2 = uvByVertex.get(ids[2]);
    if (!p0 || !p1 || !p2 || ![uv0, uv1, uv2].every(point => point?.length >= 2 && point.every(Number.isFinite))) return null;
    const e1 = subtract(p1, p0), e2 = subtract(p2, p0);
    const x1 = length(e1), y2 = length(cross(e1, e2)) / Math.max(x1, 1e-20);
    const x2 = dot(e2, e1) / Math.max(x1, 1e-20);
    const area = x1 * y2 * 0.5;
    if (!Number.isFinite(area) || area < 1e-13 || x1 < 1e-10 || y2 < 1e-12) return null;
    const du1 = uv1[0] - uv0[0], dv1 = uv1[1] - uv0[1];
    const du2 = uv2[0] - uv0[0], dv2 = uv2[1] - uv0[1];
    const a = du1 / x1, c = dv1 / x1;
    const b = (du2 - a * x2) / y2, d = (dv2 - c * x2) / y2;
    const determinant = a * d - b * c;
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-9) return null;
    const sign = Math.sign(determinant);
    if (orientation && sign !== orientation) return null;
    orientation = sign;
    const normSquared = a * a + b * b + c * c + d * d;
    const inverseDeterminantSquared = 1 / (determinant * determinant);
    const localEnergy = normSquared * (1 + inverseDeterminantSquared);
    if (!Number.isFinite(localEnergy) || localEnergy > 1e14) return null;
    energy += area * localEnergy;
    totalArea += area;
    if (withGradient) {
      const inverseDeterminantCubed = inverseDeterminantSquared / determinant;
      const factor = 2 * (1 + inverseDeterminantSquared);
      const ga = factor * a - 2 * normSquared * d * inverseDeterminantCubed;
      const gb = factor * b + 2 * normSquared * c * inverseDeterminantCubed;
      const gc = factor * c + 2 * normSquared * b * inverseDeterminantCubed;
      const gd = factor * d - 2 * normSquared * a * inverseDeterminantCubed;
      const gu1 = ga / x1 - gb * x2 / (x1 * y2);
      const gu2 = gb / y2;
      const gv1 = gc / x1 - gd * x2 / (x1 * y2);
      const gv2 = gd / y2;
      const contributions = [
        [ids[0], -(gu1 + gu2), -(gv1 + gv2)],
        [ids[1], gu1, gv1],
        [ids[2], gu2, gv2]
      ];
      for (const [vertex, gu, gv] of contributions) {
        if (fixedIds.has(vertex)) continue;
        const local = vertexIndex.get(vertex);
        if (!Number.isInteger(local)) return null;
        gradient[local * 2] += area * gu;
        gradient[local * 2 + 1] += area * gv;
      }
    }
  }
  return totalArea > 0 && Number.isFinite(energy)
    ? { energy, totalArea, score: measureUVChartStretch(chartTriangles, positions, uvByVertex)?.score ?? null, gradient }
    : null;
}

function refineSymmetricDirichlet(chartTriangles, positions, conformalUVs, { iterations = 36 } = {}) {
  const vertices = [...new Set(chartTriangles.flatMap(triangle => triangle.ids))].sort((a, b) => a - b);
  if (vertices.length < 4 || vertices.length > 12000) return null;
  const anchors = farthestPair(vertices, positions);
  if (!anchors) return null;
  const fixedIds = new Set(anchors);
  const free = vertices.filter(vertex => !fixedIds.has(vertex));
  const vertexIndex = new Map(free.map((vertex, index) => [vertex, index]));
  let current = new Map(vertices.map(vertex => [vertex, [...conformalUVs.get(vertex)]]));
  let evaluated = evaluateSymmetricDirichlet(chartTriangles, positions, current, vertexIndex, fixedIds, true);
  if (!evaluated || !evaluated.score || !evaluated.gradient) return null;
  let best = current, bestScore = evaluated.score;
  const requested = Math.max(1, Math.min(56, Math.floor(Number(iterations) || 56)));
  const workBudget = Math.max(6, Math.floor(240000 / Math.max(1, chartTriangles.length)));
  const limit = Math.max(1, Math.min(requested, workBudget));
  for (let iteration = 0; iteration < limit; iteration++) {
    let maximumGradient = 0, gradientSquared = 0;
    for (const value of evaluated.gradient) {
      maximumGradient = Math.max(maximumGradient, Math.abs(value));
      gradientSquared += value * value;
    }
    if (!Number.isFinite(maximumGradient) || maximumGradient < 1e-8 || !Number.isFinite(gradientSquared)) break;
    let step = 0.025 / maximumGradient;
    let accepted = null;
    for (let attempt = 0; attempt < 12; attempt++) {
      const candidate = new Map(current);
      for (let local = 0; local < free.length; local++) {
        const vertex = free[local];
        const prior = current.get(vertex);
        candidate.set(vertex, [
          prior[0] - step * evaluated.gradient[local * 2],
          prior[1] - step * evaluated.gradient[local * 2 + 1]
        ]);
      }
      const next = evaluateSymmetricDirichlet(chartTriangles, positions, candidate, vertexIndex, fixedIds, false);
      const armijoBound = evaluated.energy - 1e-4 * step * gradientSquared;
      if (next && next.energy < evaluated.energy && next.energy <= armijoBound + Math.max(1e-12, evaluated.energy * 1e-10)) {
        accepted = { candidate, next };
        break;
      }
      step *= 0.5;
    }
    if (!accepted) break;
    current = accepted.candidate;
    evaluated = evaluateSymmetricDirichlet(chartTriangles, positions, current, vertexIndex, fixedIds, true);
    if (!evaluated) break;
    if (evaluated.score != null && evaluated.score < bestScore) {
      best = current;
      bestScore = evaluated.score;
    }
  }
  return bestScore < (measureUVChartStretch(chartTriangles, positions, conformalUVs)?.score ?? Infinity) - 1e-7
    ? best : null;
}

/** Keep the best non-flipping chart from the bounded stretch refinement candidates. */
export function optimizeUVChartStretch(chartTriangles, positions, conformalUVs, options = {}) {
  const before = measureUVChartStretch(chartTriangles, positions, conformalUVs);
  if (!before) return { uvByVertex: conformalUVs, improved: false, before: null, after: null };
  let best = conformalUVs, bestScore = before.score;
  const refined = refineSymmetricDirichlet(chartTriangles, positions, conformalUVs, options);
  if (refined) {
    const score = measureUVChartStretch(chartTriangles, positions, refined);
    if (score && score.score < bestScore - Math.max(1e-7, bestScore * 1e-5)) {
      best = refined;
      bestScore = score.score;
    }
  }
  const improved = best !== conformalUVs;
  return { uvByVertex: best, improved, before: before.score, after: bestScore };
}
