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
