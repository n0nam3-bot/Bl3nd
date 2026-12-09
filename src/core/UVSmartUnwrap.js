import { packUVIslandsWithPins } from './UVIslandPins.js';
import { normalizeUVVertexPins, getUVVertexPinTriangleIndices } from './UVVertexPins.js';
import { optimizeUVAtlasStretch, optimizeUVChartStretch } from './UVStretchOptimizer.js';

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

function solveLinearConformalChart(chartTriangles, positions, boundaryLoop, {
  vertexPins = [],
  currentUVs = null
} = {}) {
  const vertexSet = new Set();
  for (const triangle of chartTriangles) for (const vertex of triangle.ids) vertexSet.add(vertex);
  if (vertexSet.size < 3 || boundaryLoop.length < 3) return null;
  const vertices = [...vertexSet].sort((a, b) => a - b);
  const firstPoint = readPoint(positions, vertices[0]);
  if (!firstPoint) return null;
  const farthest = origin => vertices.reduce((best, vertex) => {
    const point = readPoint(positions, vertex);
    if (!point) return best;
    const delta = subtract(point, origin);
    const distance = dot(delta, delta);
    return distance > best.distance ? { vertex, distance, point } : best;
  }, { vertex: vertices[0], distance: -1, point: firstPoint });

  const explicitPins = new Map();
  for (const pin of Array.isArray(vertexPins) ? vertexPins : []) {
    const vertex = Number(pin?.vertex), u = Number(pin?.u), v = Number(pin?.v);
    if (!Number.isInteger(vertex) || !vertexSet.has(vertex) || !Number.isFinite(u) || !Number.isFinite(v)) return null;
    const prior = explicitPins.get(vertex);
    if (prior && (Math.abs(prior[0] - u) > 1e-5 || Math.abs(prior[1] - v) > 1e-5)) return null;
    explicitPins.set(vertex, [u, v]);
  }

  const fixedUV = new Map(explicitPins);
  if (!fixedUV.size) {
    const firstAnchor = farthest(firstPoint);
    const secondAnchor = farthest(firstAnchor.point);
    if (firstAnchor.vertex === secondAnchor.vertex || secondAnchor.distance < 1e-12) return null;
    fixedUV.set(firstAnchor.vertex, [0, 0]);
    fixedUV.set(secondAnchor.vertex, [1, 0]);
  } else if (fixedUV.size === 1) {
    const [anchorVertex, anchorUV] = fixedUV.entries().next().value;
    const anchorPoint = readPoint(positions, anchorVertex);
    const secondAnchor = farthest(anchorPoint);
    if (secondAnchor.vertex === anchorVertex || secondAnchor.distance < 1e-12) return null;
    let secondUV = null;
    if (currentUVs && currentUVs.length >= 2) {
      for (const triangle of chartTriangles) {
        for (let corner = 0; corner < 3; corner++) {
          if (triangle.ids[corner] !== secondAnchor.vertex) continue;
          const cornerIndex = triangle.index * 3 + corner;
          const u = Number(currentUVs[cornerIndex * 2]), v = Number(currentUVs[cornerIndex * 2 + 1]);
          if (Number.isFinite(u) && Number.isFinite(v)) { secondUV = [u, v]; break; }
        }
        if (secondUV) break;
      }
    }
    if (!secondUV || Math.hypot(secondUV[0] - anchorUV[0], secondUV[1] - anchorUV[1]) < 1e-5) {
      secondUV = [anchorUV[0] + 1, anchorUV[1]];
    }
    fixedUV.set(secondAnchor.vertex, secondUV);
  } else {
    const anchors = [...fixedUV.values()];
    let separated = false;
    for (let first = 0; first < anchors.length && !separated; first++) {
      for (let second = first + 1; second < anchors.length; second++) {
        if (Math.hypot(anchors[first][0] - anchors[second][0], anchors[first][1] - anchors[second][1]) > 1e-5) {
          separated = true;
          break;
        }
      }
    }
    if (!separated) return null;
  }

  const freeVertices = vertices.filter(vertex => !fixedUV.has(vertex));
  const freeIndex = new Map(freeVertices.map((vertex, index) => [vertex, index]));
  const variableCount = freeVertices.length * 2;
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
      const vertex = ids[corner];
      const coefficient = coefficients[index];
      if (Math.abs(coefficient) < 1e-14) continue;
      if (fixedUV.has(vertex)) {
        constant += coefficient * fixedUV.get(vertex)[component];
      } else {
        const local = freeIndex.get(vertex);
        if (!Number.isInteger(local)) return false;
        const variable = local * 2 + component;
        rowIds[count] = variable;
        rowValues[count] = coefficient;
        diagonal[variable] += coefficient * coefficient;
        count++;
      }
    }
    if (!count) return true;
    const row = { ids: rowIds.slice(0, count), values: rowValues.slice(0, count), rhs: -constant };
    rows.push(row);
    for (let index = 0; index < count; index++) rhs[row.ids[index]] += row.values[index] * row.rhs;
    return true;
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
    if (!addEquation([id0, id1, id2], [a[0], -b[0], a[1], -b[1], a[2], -b[2]])) return null;
    if (!addEquation([id0, id1, id2], [b[0], a[0], b[1], a[1], b[2], a[2]])) return null;
  }

  const solution = new Float64Array(variableCount);
  if (variableCount) {
    if (!rows.length) return null;
    const multiplyNormal = vector => {
      const output = new Float64Array(variableCount);
      for (const row of rows) {
        let value = 0;
        for (let index = 0; index < row.ids.length; index++) value += row.values[index] * vector[row.ids[index]];
        for (let index = 0; index < row.ids.length; index++) output[row.ids[index]] += row.values[index] * value;
      }
      return output;
    };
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
  }

  const uvByVertex = new Map([...fixedUV.entries()].map(([vertex, uv]) => [vertex, [...uv]]));
  for (let local = 0; local < freeVertices.length; local++) {
    uvByVertex.set(freeVertices[local], [solution[local * 2], solution[local * 2 + 1]]);
  }
  let positive = 0, negative = 0;
  for (const triangle of chartTriangles) {
    const [a, b, c] = triangle.ids.map(id => uvByVertex.get(id));
    if (![a, b, c].every(point => point?.every(Number.isFinite))) return null;
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    if (Math.abs(area) < 1e-10) return null;
    if (area > 0) positive++; else negative++;
  }
  if (positive && negative) return null;
  if (negative && !explicitPins.size) for (const point of uvByVertex.values()) point[1] = -point[1];
  if (explicitPins.size) return uvByVertex;

  let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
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
  maxCharts = 2048,
  vertexPins = [],
  currentUVs = null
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
  let currentUVsValid = Boolean(currentUVs && currentUVs.length === indices.length * 2);
  if (currentUVsValid) for (let index = 0; index < currentUVs.length; index++) {
    if (!Number.isFinite(Number(currentUVs[index]))) { currentUVsValid = false; break; }
  }
  const safeCurrentUVs = currentUVsValid ? currentUVs : null;
  const safeVertexPins = normalizeUVVertexPins(vertexPins, indices.length, positions.length / 3);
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
  const existingUVSeams = new Set();
  if (Array.isArray(manualSeams)) for (const pair of manualSeams) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = Number(pair[0]), b = Number(pair[1]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a === b) continue;
    const key = edgeKey(a, b);
    if (edgeUses.has(key)) { cutKeys.add(key); manualKeys.add(key); }
  }
  // Existing UV discontinuities are seams too. Preserve them so a Box/Cylinder/Sphere
  // projection is not accidentally welded back together by a later Smart Unwrap.
  if (safeCurrentUVs) {
    for (const [key, uses] of edgeUses) {
      if (uses.length !== 2) continue;
      const [first, second] = uses;
      const firstTriangle = triangles[first.triangle];
      const secondTriangle = triangles[second.triangle];
      let split = false;
      for (const vertex of [first.from, first.to]) {
        const a = firstTriangle.ids.indexOf(vertex);
        const b = secondTriangle.ids.indexOf(vertex);
        if (a < 0 || b < 0) { split = true; break; }
        const firstCorner = (first.triangle * 3 + a) * 2;
        const secondCorner = (second.triangle * 3 + b) * 2;
        if (Math.abs(Number(safeCurrentUVs[firstCorner]) - Number(safeCurrentUVs[secondCorner])) > 1e-5
          || Math.abs(Number(safeCurrentUVs[firstCorner + 1]) - Number(safeCurrentUVs[secondCorner + 1])) > 1e-5) {
          split = true;
          break;
        }
      }
      if (split) { cutKeys.add(key); existingUVSeams.add(key); }
    }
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

  let cornerUVs = new Float32Array(indices.length * 2);
  const packedCharts = [];
  const atlasCharts = [];
  let fallbackCharts = 0, anchoredChartCount = 0, stretchOptimizedCharts = 0;
  let stretchBeforeWeighted = 0, stretchAfterWeighted = 0, stretchWeight = 0;
  let stretchBefore = null, stretchAfter = null, stretchOptimizationMode = 'per-chart';
  let stretchTriangleEvaluationBudget = 0, stretchIterationsPerChart = 0, stretchSkippedPinnedCharts = 0;
  for (let chartIndex = 0; chartIndex < charts.length; chartIndex++) {
    const chartTriangles = charts[chartIndex];
    const loops = buildBoundaryLoops(chartTriangles.map(triangle => triangle.index), edgeUses);
    const chartTriangleIds = new Set(chartTriangles.map(triangle => triangle.index));
    const chartPins = safeVertexPins.filter(pin => chartTriangleIds.has(Math.floor(pin.cornerIndex / 3)));
    const pinsByVertex = new Map();
    for (const pin of chartPins) {
      const triangle = Math.floor(pin.cornerIndex / 3);
      if (Number(indices[pin.cornerIndex]) !== pin.vertex || !chartTriangleIds.has(triangle)) {
        return { ok: false, reason: 'A UV vertex pin no longer matches its source mesh corner. Clear stale pins and try again.', triangleCount, chartCount: charts.length };
      }
      const prior = pinsByVertex.get(pin.vertex);
      if (prior && (Math.abs(prior[0] - pin.u) > 1e-5 || Math.abs(prior[1] - pin.v) > 1e-5)) {
        return { ok: false, reason: `Chart ${chartIndex + 1} has conflicting pins at the same welded vertex. Pin one UV side of a seam at a time.`, triangleCount, chartCount: charts.length };
      }
      pinsByVertex.set(pin.vertex, [pin.u, pin.v]);
    }
    if (chartPins.length && loops.length !== 1) {
      return { ok: false, reason: `Pinned chart ${chartIndex + 1} needs one clean boundary loop for conformal relaxation. Add seams to open it, or remove its vertex pins.`, triangleCount, chartCount: charts.length };
    }
    let uvByVertex = loops.length === 1
      ? solveLinearConformalChart(chartTriangles, positions, loops[0], { vertexPins: chartPins, currentUVs: safeCurrentUVs }) : null;
    if (!uvByVertex && chartPins.length) {
      return { ok: false, reason: `Pinned chart ${chartIndex + 1} could not be solved without moving its anchors. Adjust the pins or add a seam, then retry.`, triangleCount, chartCount: charts.length };
    }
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
    if (chartPins.length) anchoredChartCount++;
    atlasCharts.push({
      id: chartIndex,
      triangles: chartTriangles,
      uvByVertex,
      pinned: chartPins.length > 0,
      eligible: !chartPins.length && loops.length === 1
        && chartTriangles.every(triangle => triangle.ids.every(vertex => uvByVertex.has(vertex)))
    });
  }

  const useGlobalStretch = charts.length <= 8 && triangleCount <= 512;
  let globalStretch = null;
  if (useGlobalStretch) {
    globalStretch = optimizeUVAtlasStretch(atlasCharts, positions, {
      maxCharts: 8,
      maxTriangles: 512,
      maxVertices: 4096,
      maxTriangleEvaluations: 180000,
      iterations: 36
    });
  }
  if (globalStretch?.ok) {
    for (let index = 0; index < atlasCharts.length; index++) atlasCharts[index] = globalStretch.charts[index];
    stretchOptimizedCharts = globalStretch.improvedCharts;
    stretchBefore = globalStretch.before;
    stretchAfter = globalStretch.after;
    stretchOptimizationMode = 'atlas-global';
    stretchTriangleEvaluationBudget = globalStretch.triangleEvaluationBudget || 0;
    stretchIterationsPerChart = globalStretch.iterationsPerChart || 0;
    stretchSkippedPinnedCharts = globalStretch.skippedPinnedCharts || 0;
  } else {
    // Preserve the established per-chart optimizer for larger/unsupported jobs.
    for (const chart of atlasCharts) {
      if (!chart.eligible || chart.pinned) continue;
      const optimized = optimizeUVChartStretch(chart.triangles, positions, chart.uvByVertex);
      if (Number.isFinite(optimized.before) && Number.isFinite(optimized.after)) {
        const areaWeight = chart.triangles.reduce((sum, triangle) => sum + triangle.area, 0);
        stretchBeforeWeighted += optimized.before * areaWeight;
        stretchAfterWeighted += optimized.after * areaWeight;
        stretchWeight += areaWeight;
        if (optimized.improved) {
          chart.uvByVertex = optimized.uvByVertex;
          stretchOptimizedCharts++;
        }
      }
    }
    stretchBefore = stretchWeight > 0 ? stretchBeforeWeighted / stretchWeight : null;
    stretchAfter = stretchWeight > 0 ? stretchAfterWeighted / stretchWeight : null;
    stretchOptimizationMode = useGlobalStretch ? 'per-chart-fallback' : 'per-chart';
  }

  for (let chartIndex = 0; chartIndex < atlasCharts.length; chartIndex++) {
    const chartTriangles = atlasCharts[chartIndex].triangles;
    const uvByVertex = atlasCharts[chartIndex].uvByVertex;
    const cornerIndices = [];
    let minU = Infinity, minV = Infinity, maxU = -Infinity, maxV = -Infinity;
    for (const triangle of chartTriangles) for (let corner = 0; corner < 3; corner++) {
      const cornerIndex = triangle.index * 3 + corner;
      const point = uvByVertex.get(triangle.ids[corner]) || uvByVertex.get(`${triangle.index}:${corner}`);
      if (!point || !point.every(Number.isFinite)) return { ok: false, reason: `Chart ${chartIndex + 1} produced invalid UV coordinates.`, triangleCount, chartCount: charts.length };
      cornerUVs[cornerIndex * 2] = point[0];
      cornerUVs[cornerIndex * 2 + 1] = point[1];
      cornerIndices.push(cornerIndex);
      minU = Math.min(minU, point[0]); maxU = Math.max(maxU, point[0]);
      minV = Math.min(minV, point[1]); maxV = Math.max(maxV, point[1]);
    }
    packedCharts.push({ id: chartIndex, triangleIndices: chartTriangles.map(triangle => triangle.index), cornerIndices, minU, maxU, minV, maxV, width: maxU - minU, height: maxV - minV });
  }
  const pinnedChartTriangles = getUVVertexPinTriangleIndices(safeVertexPins);
  const packed = packUVIslandsWithPins(cornerUVs, packedCharts, pinnedChartTriangles, { padding, maxIslands: maxCharts, maxTriangles: triangleLimit });
  if (!packed) return {
    ok: false,
    reason: anchoredChartCount
      ? 'Pinned UV charts must fit inside the 0–1 tile with enough room for the remaining charts. Move anchors or unpin vertices, then retry.'
      : 'The generated UV charts could not fit inside the 0–1 tile. Reduce the seam angle or geometry detail.',
    triangleCount,
    chartCount: charts.length
  };
  return {
    ok: true,
    cornerUVs: packed,
    triangleCount,
    chartCount: charts.length,
    fallbackCharts,
    vertexPinCount: safeVertexPins.length,
    anchoredChartCount,
    stretchOptimizedCharts,
    stretchBefore,
    stretchAfter,
    stretchOptimizationMode,
    stretchTriangleEvaluationBudget,
    stretchIterationsPerChart,
    stretchSkippedPinnedCharts,
    stretchReductionPercent: Number.isFinite(stretchBefore) && stretchBefore > 1e-10 && Number.isFinite(stretchAfter)
      ? Math.max(0, (stretchBefore - stretchAfter) / stretchBefore * 100) : 0,
    manualSeamCount: manualKeys.size,
    existingUVSeamCount: existingUVSeams.size,
    angleSeamCount: angleSeams.size,
    nonManifoldEdges,
    angleThreshold: threshold,
    truncated: false
  };
}
