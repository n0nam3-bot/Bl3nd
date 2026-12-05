import { packUVIslands } from './UVMapping.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const finite = value => Number.isFinite(Number(value));
const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const subtract = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const length = value => Math.hypot(value[0], value[1], value[2]);

function readPoint(values, vertex) {
  const point = [Number(values[vertex * 3]), Number(values[vertex * 3 + 1]), Number(values[vertex * 3 + 2])];
  return point.every(Number.isFinite) ? point : null;
}

function buildBoundaryLoops(chartTriangles, edgeUses) {
  const chartSet = new Set(chartTriangles);
  const adjacency = new Map();
  const boundaryKeys = [];
  for (const [key, uses] of edgeUses) {
    const localUses = uses.filter(use => chartSet.has(use.triangle));
    if (localUses.length !== 1) continue;
    const use = localUses[0];
    const [a, b] = use.edge;
    if (!adjacency.has(a)) adjacency.set(a, []);
    if (!adjacency.has(b)) adjacency.set(b, []);
    adjacency.get(a).push(b);
    adjacency.get(b).push(a);
    boundaryKeys.push(key);
  }
  if (!boundaryKeys.length || [...adjacency.values()].some(neighbors => neighbors.length !== 2)) return [];
  const remaining = new Set(boundaryKeys);
  const loops = [];
  while (remaining.size) {
    const firstKey = remaining.values().next().value;
    const firstUse = edgeUses.get(firstKey)?.find(use => chartSet.has(use.triangle));
    if (!firstUse) return [];
    const start = firstUse.edge[0];
    let previous = -1, current = start;
    const loop = [start];
    let guard = boundaryKeys.length + 2;
    while (guard-- > 0) {
      const neighbors = adjacency.get(current) || [];
      const next = neighbors[0] === previous ? neighbors[1] : neighbors[0];
      if (!Number.isInteger(next)) return [];
      const key = edgeKey(current, next);
      if (!remaining.has(key)) {
        if (next !== start) return [];
        break;
      }
      remaining.delete(key);
      if (next === start) break;
      loop.push(next);
      previous = current;
      current = next;
    }
    if (loop.length < 3) return [];
    loops.push(loop);
  }
  return loops;
}

function solveLinearConformalChart(chartTriangles, positions, boundaryLoop) {
  const vertexSet = new Set();
  for (const triangle of chartTriangles) for (const vertex of triangle.ids) vertexSet.add(vertex);
  if (vertexSet.size < 4 || boundaryLoop.length < 3) return null;
  const vertices = [...vertexSet].sort((a, b) => a - b);
  const firstPoint = readPoint(positions, vertices[0]);
  if (!firstPoint) return null;
  const farthest = origin => vertices.reduce((best, vertex) => {
    const point = readPoint(positions, vertex);
    if (!point) return best;
    const distance = dot(subtract(point, origin), subtract(point, origin));
    return distance > best.distance ? { vertex, distance, point } : best;
  }, { vertex: vertices[0], distance: -1, point: firstPoint });
  const firstAnchor = farthest(firstPoint);
  const secondAnchor = farthest(firstAnchor.point);
  if (firstAnchor.vertex === secondAnchor.vertex || secondAnchor.distance < 1e-12) return null;
  const ordered = [firstAnchor.vertex, secondAnchor.vertex, ...vertices.filter(vertex => vertex !== firstAnchor.vertex && vertex !== secondAnchor.vertex)];
  const localIndex = new Map(ordered.map((vertex, index) => [vertex, index]));
  const variableCount = (ordered.length - 2) * 2;
  const rows = [];
  const diagonal = new Float64Array(variableCount);
  const rhs = new Float64Array(variableCount);

  const addEquation = (ids, coefficients) => {
    const rowIds = new Int32Array(6);
    const rowValues = new Float64Array(6);
    let count = 0, constant = 0;
    for (let index = 0; index < 6; index++) {
      const corner = index >> 1;
      const component = index & 1;
      const local = localIndex.get(ids[corner]);
      const coefficient = coefficients[index];
      if (Math.abs(coefficient) < 1e-14) continue;
      if (local === 0 || local === 1) {
        const fixed = local === 0 || component === 1 ? 0 : 1;
        constant += coefficient * fixed;
      } else {
        const variable = (local - 2) * 2 + component;
        rowIds[count] = variable;
        rowValues[count] = coefficient;
        diagonal[variable] += coefficient * coefficient;
        count++;
      }
    }
    if (!count) return;
    const row = { ids: rowIds.slice(0, count), values: rowValues.slice(0, count), rhs: -constant };
    rows.push(row);
    for (let index = 0; index < count; index++) rhs[row.ids[index]] += row.values[index] * row.rhs;
  };

  for (const triangle of chartTriangles) {
    const [id0, id1, id2] = triangle.ids;
    const p0 = readPoint(positions, id0), p1 = readPoint(positions, id1), p2 = readPoint(positions, id2);
    if (!p0 || !p1 || !p2) return null;
    const e1 = subtract(p1, p0), e2 = subtract(p2, p0);
    const x1 = length(e1);
    if (x1 < 1e-10) return null;
    const x2 = dot(e2, e1) / x1;
    const y2 = length(cross(e1, e2)) / x1;
    const doubledArea = x1 * y2;
    if (!Number.isFinite(doubledArea) || doubledArea < 1e-12) return null;
    const weight = 1 / Math.sqrt(doubledArea * 0.5);
    const a = [x1 - x2, x2, -x1].map(value => value * weight);
    const b = [-y2, y2, 0].map(value => value * weight);
    // Two Cauchy–Riemann rows: sum(a*u - b*v) = 0 and sum(b*u + a*v) = 0.
    addEquation([id0, id1, id2], [a[0], -b[0], a[1], -b[1], a[2], -b[2]]);
    addEquation([id0, id1, id2], [b[0], a[0], b[1], a[1], b[2], a[2]]);
  }
  if (!rows.length || !variableCount) return null;

  const multiplyNormal = vector => {
    const output = new Float64Array(variableCount);
    for (const row of rows) {
      let value = 0;
      for (let index = 0; index < row.ids.length; index++) value += row.values[index] * vector[row.ids[index]];
      for (let index = 0; index < row.ids.length; index++) output[row.ids[index]] += row.values[index] * value;
    }
    return output;
  };
  const solution = new Float64Array(variableCount);
  let residual = new Float64Array(rhs);
  const preconditioned = new Float64Array(variableCount);
  const direction = new Float64Array(variableCount);
  let rz = 0, rhsNorm = 0;
  for (let index = 0; index < variableCount; index++) {
    rhsNorm += rhs[index] * rhs[index];
    preconditioned[index] = rhs[index] / Math.max(diagonal[index], 1e-12);
    direction[index] = preconditioned[index];
    rz += residual[index] * preconditioned[index];
  }
  if (!Number.isFinite(rz) || rhsNorm < 1e-18) return null;
  const target = Math.sqrt(rhsNorm) * 1e-7;
  let converged = false;
  for (let iteration = 0; iteration < 180; iteration++) {
    const product = multiplyNormal(direction);
    let denominator = 0;
    for (let index = 0; index < variableCount; index++) denominator += direction[index] * product[index];
    if (!Number.isFinite(denominator) || denominator <= 1e-20) break;
    const alpha = rz / denominator;
    let residualNorm = 0;
    for (let index = 0; index < variableCount; index++) {
      solution[index] += alpha * direction[index];
      residual[index] -= alpha * product[index];
      residualNorm += residual[index] * residual[index];
    }
    if (Math.sqrt(residualNorm) <= target) { converged = true; break; }
    let nextRz = 0;
    for (let index = 0; index < variableCount; index++) {
      preconditioned[index] = residual[index] / Math.max(diagonal[index], 1e-12);
      nextRz += residual[index] * preconditioned[index];
    }
    if (!Number.isFinite(nextRz) || rz <= 1e-20) break;
    const beta = nextRz / rz;
    for (let index = 0; index < variableCount; index++) direction[index] = preconditioned[index] + beta * direction[index];
    rz = nextRz;
  }
  if (!converged) return null;

  const uvByVertex = new Map([[ordered[0], [0, 0]], [ordered[1], [1, 0]]]);
  for (let local = 2; local < ordered.length; local++) {
    uvByVertex.set(ordered[local], [solution[(local - 2) * 2], solution[(local - 2) * 2 + 1]]);
  }
  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
  let positive = 0, negative = 0;
  for (const triangle of chartTriangles) {
    const [a, b, c] = triangle.ids.map(id => uvByVertex.get(id));
    if (![a, b, c].every(point => point?.every(Number.isFinite))) return null;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-10) return null;
    if (area > 0) positive++; else negative++;
  }
  if (positive && negative) return null;
  if (negative) for (const point of uvByVertex.values()) point[1] = -point[1];
  for (const point of uvByVertex.values()) {
    minU = Math.min(minU, point[0]); maxU = Math.max(maxU, point[0]);
    minV = Math.min(minV, point[1]); maxV = Math.max(maxV, point[1]);
  }
  const width = maxU - minU, height = maxV - minV;
  if (width < 1e-8 || height < 1e-8) return null;
  const scale = 1 / Math.max(width, height);
  for (const point of uvByVertex.values()) {
    point[0] = (point[0] - minU) * scale;
    point[1] = (point[1] - minV) * scale;
  }
  return uvByVertex;
}

function projectChartFallback(chartTriangles, positions) {
  if (chartTriangles.length === 1) {
    const triangle = chartTriangles[0];
    const points = triangle.ids.map(id => readPoint(positions, id));
    if (points.some(point => !point)) return null;
    const edge = subtract(points[1], points[0]);
    const lengthEdge = length(edge);
    const relative = subtract(points[2], points[0]);
    const x2 = lengthEdge > 1e-10 ? dot(relative, edge) / lengthEdge : 0;
    const y2 = lengthEdge > 1e-10 ? length(cross(edge, relative)) / lengthEdge : 0;
    const width = Math.max(lengthEdge, x2, 1e-9);
    const height = Math.max(y2, 1e-9);
    const scale = 1 / Math.max(width, height);
    return new Map([
      [`${triangle.index}:0`, [0, 0]],
      [`${triangle.index}:1`, [lengthEdge * scale, 0]],
      [`${triangle.index}:2`, [x2 * scale, y2 * scale]]
    ]);
  }
  const vertices = [...new Set(chartTriangles.flatMap(triangle => triangle.ids))];
  const points = vertices.map(vertex => [vertex, readPoint(positions, vertex)]);
  if (points.some(([, point]) => !point)) return null;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const [, point] of points) for (let axis = 0; axis < 3; axis++) { min[axis] = Math.min(min[axis], point[axis]); max[axis] = Math.max(max[axis], point[axis]); }
  const extents = max.map((value, axis) => value - min[axis]);
  const axis = extents.indexOf(Math.max(...extents));
  const radial = [0, 1, 2].filter(value => value !== axis);
  const center = radial.map(value => (min[value] + max[value]) * 0.5);
  const radialRadius = Math.max(1e-9, Math.hypot(...radial.map(value => extents[value] * 0.5)));
  const axialExtent = Math.max(extents[axis], 1e-9);
  const raw = new Map();
  const pointByVertex = new Map(points);
  for (const [vertex, point] of points) {
    const angle = Math.atan2(point[radial[1]] - center[1], point[radial[0]] - center[0]) / (Math.PI * 2) + 0.5;
    raw.set(vertex, [angle, (point[axis] - min[axis]) / axialExtent]);
  }
  const result = new Map();
  for (const triangle of chartTriangles) {
    const values = triangle.ids.map(id => [...raw.get(id)]);
    const minU = Math.min(...values.map(value => value[0])), maxU = Math.max(...values.map(value => value[0]));
    if (maxU - minU > 0.5) for (const value of values) if (value[0] < 0.5) value[0] += 1;
    for (let corner = 0; corner < 3; corner++) {
      const id = triangle.ids[corner], value = values[corner];
      // At an axial pole, use the mean longitude of the other two corners.
      if (Math.hypot(pointByVertex.get(id)[radial[0]] - center[0], pointByVertex.get(id)[radial[1]] - center[1]) < radialRadius * 1e-5) {
        value[0] = (values[(corner + 1) % 3][0] + values[(corner + 2) % 3][0]) * 0.5;
      }
      result.set(`${triangle.index}:${corner}`, value);
    }
  }
  return result;
}

/**
 * Surface-aware UV unwrap. Manual seam edges and edges above the dihedral-angle
 * threshold split face charts. Single-boundary charts use a bounded least-squares conformal solve (LSCM);
 * closed/multi-loop charts use a deterministic cylindrical fallback. The final
 * atlas is packed into the 0–1 tile and returned as per-triangle-corner UVs.
 */
export function generateSmartUVLayout(positionValues, indexValues, manualSeams = [], {
  angleThreshold = 45,
  padding = 0.018,
  maxTriangles = 12000,
  maxCharts = 2048
} = {}) {
  const positions = positionValues?.array || positionValues;
  const indices = indexValues?.array || indexValues;
  if (!positions || positions.length < 9 || positions.length % 3 !== 0 || !indices || indices.length < 3 || indices.length % 3 !== 0) {
    return { ok: false, reason: 'Smart UV Unwrap needs valid indexed triangle geometry.', triangleCount: 0 };
  }
  const triangleCount = indices.length / 3;
  const triangleLimit = Math.max(1, Math.floor(Number(maxTriangles) || 12000));
  if (triangleCount > triangleLimit) return { ok: false, reason: `Smart UV Unwrap is limited to ${triangleLimit.toLocaleString()} triangles on this device.`, triangleCount, truncated: true };
  const threshold = clamp(finite(angleThreshold) ? Number(angleThreshold) : 45, 15, 120);
  const triangles = [];
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indices[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= positions.length / 3) || new Set(ids).size !== 3) {
      return { ok: false, reason: `Triangle ${triangle + 1} has invalid or repeated vertex indices.`, triangleCount };
    }
    const [a, b, c] = ids.map(id => readPoint(positions, id));
    if (!a || !b || !c) return { ok: false, reason: `Triangle ${triangle + 1} contains a non-finite position.`, triangleCount };
    const normal = cross(subtract(b, a), subtract(c, a));
    const magnitude = length(normal);
    if (magnitude < 1e-12) return { ok: false, reason: `Triangle ${triangle + 1} is degenerate. Repair the mesh before unwrapping.`, triangleCount };
    triangles.push({ index: triangle, ids, normal: normal.map(value => value / magnitude), area: magnitude * 0.5 });
  }

  const edgeUses = new Map();
  for (const triangle of triangles) for (let edge = 0; edge < 3; edge++) {
    const from = triangle.ids[edge], to = triangle.ids[(edge + 1) % 3];
    const key = edgeKey(from, to);
    if (!edgeUses.has(key)) edgeUses.set(key, []);
    edgeUses.get(key).push({ triangle: triangle.index, edge: [Math.min(from, to), Math.max(from, to)], from, to });
  }
  const cutKeys = new Set();
  const manualKeys = new Set();
  if (Array.isArray(manualSeams)) for (const pair of manualSeams) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = Number(pair[0]), b = Number(pair[1]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) continue;
    const key = edgeKey(a, b);
    if (edgeUses.has(key)) { cutKeys.add(key); manualKeys.add(key); }
  }
  const cosineThreshold = Math.cos(threshold * Math.PI / 180);
  const angleSeams = new Set();
  let nonManifoldEdges = 0;
  for (const [key, uses] of edgeUses) {
    if (uses.length > 2) { cutKeys.add(key); angleSeams.add(key); nonManifoldEdges++; continue; }
    if (uses.length !== 2 || cutKeys.has(key)) continue;
    const first = triangles[uses[0].triangle].normal;
    const second = triangles[uses[1].triangle].normal;
    if (dot(first, second) < cosineThreshold) { cutKeys.add(key); angleSeams.add(key); }
  }

  const parent = new Int32Array(triangleCount);
  const rank = new Uint8Array(triangleCount);
  const find = value => {
    let root = value;
    while (parent[root] !== root) root = parent[root];
    while (parent[value] !== value) { const next = parent[value]; parent[value] = root; value = next; }
    return root;
  };
  const union = (first, second) => {
    let a = find(first), b = find(second);
    if (a === b) return;
    if (rank[a] < rank[b]) [a, b] = [b, a];
    parent[b] = a;
    if (rank[a] === rank[b]) rank[a]++;
  };
  for (let index = 0; index < triangleCount; index++) parent[index] = index;
  for (const [key, uses] of edgeUses) if (uses.length === 2 && !cutKeys.has(key)) union(uses[0].triangle, uses[1].triangle);
  const grouped = new Map();
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const root = find(triangle);
    if (!grouped.has(root)) grouped.set(root, []);
    grouped.get(root).push(triangles[triangle]);
  }
  const charts = [...grouped.values()].sort((a, b) => a[0].index - b[0].index);
  if (charts.length > maxCharts) return { ok: false, reason: `Smart UV Unwrap produced ${charts.length.toLocaleString()} charts; the safe limit is ${maxCharts.toLocaleString()}. Increase the seam angle or reduce geometry detail.`, triangleCount, chartCount: charts.length, truncated: true };

  const cornerUVs = new Float32Array(indices.length * 2);
  const packedCharts = [];
  let fallbackCharts = 0;
  for (let chartIndex = 0; chartIndex < charts.length; chartIndex++) {
    const chartTriangles = charts[chartIndex];
    const loops = buildBoundaryLoops(chartTriangles.map(triangle => triangle.index), edgeUses);
    let uvByVertex = loops.length === 1
      ? solveLinearConformalChart(chartTriangles, positions, loops[0]) : null;
    if (!uvByVertex) {
      fallbackCharts++;
      const fallback = projectChartFallback(chartTriangles, positions);
      if (!fallback) return { ok: false, reason: `Chart ${chartIndex + 1} could not be parameterized safely.`, triangleCount, chartCount: charts.length };
      uvByVertex = new Map();
      for (const triangle of chartTriangles) for (let corner = 0; corner < 3; corner++) {
        const value = fallback.get(`${triangle.index}:${corner}`);
        if (value) uvByVertex.set(`${triangle.index}:${corner}`, value);
      }
    }
    const cornerIndices = [];
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (const triangle of chartTriangles) for (let corner = 0; corner < 3; corner++) {
      const cornerIndex = triangle.index * 3 + corner;
      const point = uvByVertex instanceof Map && uvByVertex.has(triangle.ids[corner])
        ? uvByVertex.get(triangle.ids[corner]) : uvByVertex.get(`${triangle.index}:${corner}`);
      if (!point || !point.every(Number.isFinite)) return { ok: false, reason: `Chart ${chartIndex + 1} produced invalid UV coordinates.`, triangleCount, chartCount: charts.length };
      cornerUVs[cornerIndex * 2] = point[0];
      cornerUVs[cornerIndex * 2 + 1] = point[1];
      cornerIndices.push(cornerIndex);
      minU = Math.min(minU, point[0]); maxU = Math.max(maxU, point[0]);
      minV = Math.min(minV, point[1]); maxV = Math.max(maxV, point[1]);
    }
    packedCharts.push({ id: chartIndex, triangleIndices: chartTriangles.map(triangle => triangle.index), cornerIndices, minU, maxU, minV, maxV, width: maxU - minU, height: maxV - minV });
  }
  const packed = packUVIslands(cornerUVs, packedCharts, { padding, maxIslands: maxCharts });
  if (!packed) return { ok: false, reason: 'The generated UV charts could not fit inside the 0–1 tile. Reduce the seam angle or geometry detail.', triangleCount, chartCount: charts.length };
  return {
    ok: true,
    cornerUVs: packed,
    triangleCount,
    chartCount: charts.length,
    fallbackCharts,
    manualSeamCount: manualKeys.size,
    angleSeamCount: angleSeams.size,
    nonManifoldEdges,
    angleThreshold: threshold,
    truncated: false
  };
}
