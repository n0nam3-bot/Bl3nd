const finiteArray = value => value && typeof value.length === 'number';

/** Stable fingerprint for per-corner UV values; detects edits even when geometry is reused. */
export function uvCornerLayoutSignature(cornerUVs) {
  if (!finiteArray(cornerUVs) || cornerUVs.length % 2 !== 0) return null;
  const floats = cornerUVs instanceof Float32Array ? cornerUVs : Float32Array.from(cornerUVs, Number);
  if (!floats.every(Number.isFinite)) return null;
  const words = new Uint32Array(floats.buffer, floats.byteOffset, floats.length);
  let hash = 0x811c9dc5;
  for (let index = 0; index < words.length; index++) {
    hash = Math.imul(hash ^ words[index], 0x01000193) >>> 0;
  }
  hash = Math.imul(hash ^ words.length, 0x01000193) >>> 0;
  return `${words.length}:${hash.toString(16).padStart(8, '0')}`;
}

function readTriangleMetric(positions, indices, cornerUVs, triangle) {
  const point = corner => {
    const vertex = Number(indices[triangle * 3 + corner]);
    if (!Number.isInteger(vertex) || vertex < 0 || vertex * 3 + 2 >= positions.length) return null;
    const result = [Number(positions[vertex * 3]), Number(positions[vertex * 3 + 1]), Number(positions[vertex * 3 + 2])];
    return result.every(Number.isFinite) ? result : null;
  };
  const uv = corner => {
    const offset = (triangle * 3 + corner) * 2;
    const result = [Number(cornerUVs[offset]), Number(cornerUVs[offset + 1])];
    return result.every(Number.isFinite) ? result : null;
  };
  const p0 = point(0), p1 = point(1), p2 = point(2);
  const uv0 = uv(0), uv1 = uv(1), uv2 = uv(2);
  if (![p0, p1, p2, uv0, uv1, uv2].every(Boolean)) return null;
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  const x1 = Math.hypot(...e1);
  if (!Number.isFinite(x1) || x1 < 1e-10) return null;
  const cross = [e1[1] * e2[2] - e1[2] * e2[1], e1[2] * e2[0] - e1[0] * e2[2], e1[0] * e2[1] - e1[1] * e2[0]];
  const y2 = Math.hypot(...cross) / x1;
  if (!Number.isFinite(y2) || y2 < 1e-12) return null;
  const x2 = (e2[0] * e1[0] + e2[1] * e1[1] + e2[2] * e1[2]) / x1;
  const meshArea = x1 * y2 * 0.5;
  const du1 = uv1[0] - uv0[0], dv1 = uv1[1] - uv0[1];
  const du2 = uv2[0] - uv0[0], dv2 = uv2[1] - uv0[1];
  const a = du1 / x1, c = dv1 / x1;
  const b = (du2 - a * x2) / y2, d = (dv2 - c * x2) / y2;
  const determinant = a * d - b * c;
  const uvArea = Math.abs(determinant) * meshArea;
  if (![meshArea, uvArea, determinant, a, b, c, d].every(Number.isFinite)
    || meshArea < 1e-13 || uvArea < 1e-14 || Math.abs(determinant) < 1e-14) return null;
  const trace = a * a + b * b + c * c + d * d;
  const determinantSquared = determinant * determinant;
  const discriminant = Math.max(0, trace * trace - 4 * determinantSquared);
  const root = Math.sqrt(discriminant);
  const largestEigenvalue = (trace + root) * 0.5;
  const smallestEigenvalue = (trace - root) * 0.5;
  if (![largestEigenvalue, smallestEigenvalue].every(Number.isFinite) || smallestEigenvalue <= 1e-18) return null;
  return {
    triangle,
    meshArea,
    uvArea,
    orientation: Math.sign(determinant),
    largestEigenvalue,
    smallestEigenvalue
  };
}

function gradeForStretch(value) {
  if (!Number.isFinite(value)) return 'Invalid';
  if (value <= 1.15) return 'Good';
  if (value <= 1.5) return 'Moderate';
  if (value <= 2.5) return 'High';
  return 'Severe';
}

/**
 * Read-only UV quality analysis for a bounded sample of the current atlas.
 * Distortion is normalized by the atlas-wide average texel density, so one
 * chart cannot hide a scale mismatch simply by being uniformly enlarged.
 */
export function analyzeUVChartQuality(geometry, islands, cornerUVs = null, {
  maxTriangles = 6000,
  maxCharts = 4096
} = {}) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array || position;
  const indices = index?.array || index;
  if (!finiteArray(positions) || position?.itemSize !== 3 || !finiteArray(indices) || !indices.length || indices.length % 3 !== 0) {
    return { ok: false, reason: 'A valid indexed triangle mesh is required.' };
  }
  if (!Array.isArray(islands) || !islands.length || islands.length > maxCharts) {
    return { ok: false, reason: `Chart analysis is limited to ${maxCharts.toLocaleString()} islands.` };
  }
  const triangleCount = indices.length / 3;
  const limit = Math.max(1, Math.floor(Number(maxTriangles) || 6000));
  const step = Math.max(1, Math.ceil(triangleCount / limit));
  let corners = cornerUVs;
  if (!finiteArray(corners) || corners.length !== indices.length * 2) {
    const uv = geometry?.getAttribute?.('uv');
    if (!uv?.array || uv.itemSize !== 2) return { ok: false, reason: 'The mesh does not have a usable UV layer.' };
    corners = new Float32Array(indices.length * 2);
    for (let corner = 0; corner < indices.length; corner++) {
      const vertex = Number(indices[corner]);
      if (!Number.isInteger(vertex) || vertex < 0 || vertex >= uv.count) return { ok: false, reason: 'The mesh index contains an invalid UV vertex.' };
      corners[corner * 2] = uv.array[vertex * 2];
      corners[corner * 2 + 1] = uv.array[vertex * 2 + 1];
    }
  }

  const islandByTriangle = new Int32Array(triangleCount).fill(-1);
  const stats = islands.map(island => ({
    id: Number(island.id), triangleCount: 0, validTriangles: 0, invalidTriangles: 0,
    meshArea: 0, uvArea: 0, weightedStretch: 0, weightedScore: 0,
    distortionValues: [], orientationPositive: 0, orientationNegative: 0
  }));
  for (let islandIndex = 0; islandIndex < islands.length; islandIndex++) {
    for (const triangle of islands[islandIndex].triangleIndices || []) {
      if (Number.isInteger(triangle) && triangle >= 0 && triangle < triangleCount) islandByTriangle[triangle] = islandIndex;
    }
  }

  const raw = [];
  let totalMeshArea = 0, totalUVArea = 0, validTriangles = 0, sampledTriangleCount = 0;
  for (let triangle = 0; triangle < triangleCount; triangle += step) {
    const islandIndex = islandByTriangle[triangle];
    if (islandIndex < 0) continue;
    const item = readTriangleMetric(positions, indices, corners, triangle);
    const chart = stats[islandIndex];
    chart.triangleCount++;
    sampledTriangleCount++;
    if (!item) { chart.invalidTriangles++; continue; }
    item.islandIndex = islandIndex;
    raw.push(item);
    chart.validTriangles++;
    chart.meshArea += item.meshArea;
    chart.uvArea += item.uvArea;
    chart.orientationPositive += item.orientation > 0 ? 1 : 0;
    chart.orientationNegative += item.orientation < 0 ? 1 : 0;
    totalMeshArea += item.meshArea;
    totalUVArea += item.uvArea;
    validTriangles++;
  }
  if (!validTriangles || totalMeshArea <= 0 || totalUVArea <= 0) return { ok: false, reason: 'No valid UV-mapped triangles were available for analysis.' };
  const globalScaleSquared = totalUVArea / totalMeshArea;
  const globalScale = Math.sqrt(globalScaleSquared);
  if (!Number.isFinite(globalScale) || globalScale < 1e-12) return { ok: false, reason: 'The atlas has an unusable overall texel density.' };

  const triangleMetrics = [];
  let totalWeightedStretch = 0, totalWeightedScore = 0;
  for (const item of raw) {
    const largest = Math.sqrt(item.largestEigenvalue / globalScaleSquared);
    const smallest = Math.sqrt(item.smallestEigenvalue / globalScaleSquared);
    const stretchFactor = Math.max(largest, 1 / smallest);
    const anisotropy = Math.sqrt(item.largestEigenvalue / item.smallestEigenvalue);
    const dirichletScore = largest * largest + smallest * smallest + 1 / (largest * largest) + 1 / (smallest * smallest);
    const densityFactor = Math.sqrt((item.uvArea / item.meshArea) / globalScaleSquared);
    if (![stretchFactor, anisotropy, dirichletScore, densityFactor].every(Number.isFinite)) continue;
    const chart = stats[item.islandIndex];
    chart.weightedStretch += stretchFactor * item.meshArea;
    chart.weightedScore += dirichletScore * item.meshArea;
    chart.distortionValues.push({ value: stretchFactor, area: item.meshArea });
    totalWeightedStretch += stretchFactor * item.meshArea;
    totalWeightedScore += dirichletScore * item.meshArea;
    triangleMetrics.push({ triangle: item.triangle, islandId: chart.id, stretchFactor, anisotropy, densityFactor, dirichletScore });
  }

  const charts = stats.map(chart => {
    const values = chart.distortionValues.map(item => item.value).sort((a, b) => a - b);
    const percentile = values.length ? values[Math.min(values.length - 1, Math.floor((values.length - 1) * 0.95))] : Infinity;
    const sampled = chart.triangleCount > 0;
    const meanStretchFactor = chart.meshArea > 0 ? chart.weightedStretch / chart.meshArea : null;
    const meanDirichletScore = chart.meshArea > 0 ? chart.weightedScore / chart.meshArea : null;
    const densityFactor = chart.meshArea > 0 && totalMeshArea > 0
      ? Math.sqrt((chart.uvArea / chart.meshArea) / globalScaleSquared) : 0;
    const mixedOrientation = chart.orientationPositive > 0 && chart.orientationNegative > 0;
    const grade = !sampled ? 'Not sampled' : chart.invalidTriangles || mixedOrientation ? 'Invalid' : gradeForStretch(meanStretchFactor);
    return {
      id: chart.id,
      triangleCount: chart.triangleCount,
      sampled,
      validTriangles: chart.validTriangles,
      invalidTriangles: chart.invalidTriangles,
      mixedOrientation,
      meshArea: chart.meshArea,
      uvArea: chart.uvArea,
      densityFactor,
      meanStretchFactor,
      p95StretchFactor: percentile,
      meanDirichletScore,
      grade
    };
  }).sort((a, b) => {
    const aScore = Number.isFinite(a.meanStretchFactor) ? a.meanStretchFactor : -Infinity;
    const bScore = Number.isFinite(b.meanStretchFactor) ? b.meanStretchFactor : -Infinity;
    return bScore - aScore || a.id - b.id;
  });

  const gradeCounts = { Good: 0, Moderate: 0, High: 0, Severe: 0, Invalid: 0, 'Not sampled': 0 };
  for (const chart of charts) gradeCounts[chart.grade]++;
  return {
    ok: true,
    triangleCount,
    sampledTriangles: sampledTriangleCount,
    partial: step > 1,
    chartCount: charts.length,
    validTriangles,
    invalidTriangles: sampledTriangleCount - validTriangles,
    globalTexelDensity: globalScale,
    meanStretchFactor: totalMeshArea > 0 ? totalWeightedStretch / totalMeshArea : Infinity,
    meanDirichletScore: totalMeshArea > 0 ? totalWeightedScore / totalMeshArea : Infinity,
    gradeCounts,
    charts,
    worstCharts: charts.filter(chart => Number.isFinite(chart.meanStretchFactor)).slice(0, 5),
    triangles: triangleMetrics
  };
}

/** Convert a normalized stretch factor into a readable UV heatmap color. */
export function uvStretchHeatColor(value) {
  const stretch = Number(value);
  if (!Number.isFinite(stretch)) return '#697582';
  const stops = [
    { at: 1, rgb: [62, 190, 126] },
    { at: 1.15, rgb: [130, 196, 104] },
    { at: 1.5, rgb: [226, 192, 76] },
    { at: 2.5, rgb: [231, 126, 80] },
    { at: 4, rgb: [220, 83, 91] }
  ];
  const bounded = Math.max(1, Math.min(4, stretch));
  let upper = stops.findIndex(stop => stop.at >= bounded);
  if (upper <= 0) upper = 1;
  const low = stops[upper - 1], high = stops[upper];
  const t = (bounded - low.at) / (high.at - low.at);
  const rgb = low.rgb.map((value, index) => Math.round(value + (high.rgb[index] - value) * t));
  return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
}
