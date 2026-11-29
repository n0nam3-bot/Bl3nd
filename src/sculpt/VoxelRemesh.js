const EPSILON = 1e-10;
const MAX_SOURCE_VERTICES = 50000;
const MAX_SOURCE_TRIANGLES = 100000;
const MAX_GRID_NODES = 600000;
const MAX_RASTER_TESTS = 18000000;
const MAX_OUTPUT_FACES = 180000;
const SQRT2 = Math.SQRT2;
const SQRT3 = Math.sqrt(3);

export const DEFAULT_VOXEL_REMESH_SETTINGS = Object.freeze({ resolution: 32, smoothing: 1 });

export function normalizeVoxelRemeshSettings(input = {}) {
  const resolution = Number(input.resolution);
  const smoothing = Number(input.smoothing);
  return {
    resolution: Number.isFinite(resolution) ? Math.ceil(Math.max(16, Math.min(64, resolution)) / 4) * 4 : DEFAULT_VOXEL_REMESH_SETTINGS.resolution,
    smoothing: Number.isFinite(smoothing) ? Math.round(Math.max(0, Math.min(2, smoothing))) : DEFAULT_VOXEL_REMESH_SETTINGS.smoothing
  };
}

function vectorValid(value) {
  return Array.isArray(value) && value.length >= 3 && value.slice(0, 3).every(Number.isFinite);
}
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function length(a) { return Math.hypot(a[0], a[1], a[2]); }
function normalized(a) { const m = length(a); return m > EPSILON ? a.map(v => v / m) : null; }

function pointSegmentDistanceSq(p, a, b) {
  const ab = sub(b, a), ap = sub(p, a);
  const denominator = dot(ab, ab);
  const t = denominator > EPSILON ? Math.max(0, Math.min(1, dot(ap, ab) / denominator)) : 0;
  const delta = sub(p, a.map((v, i) => v + ab[i] * t));
  return dot(delta, delta);
}

// Closest-point distance following the Voronoi regions of a triangle.
function pointTriangleDistanceSq(p, a, b, c) {
  const ab = sub(b, a), ac = sub(c, a), ap = sub(p, a);
  const d1 = dot(ab, ap), d2 = dot(ac, ap);
  if (d1 <= 0 && d2 <= 0) return dot(ap, ap);
  const bp = sub(p, b), d3 = dot(ab, bp), d4 = dot(ac, bp);
  if (d3 >= 0 && d4 <= d3) return dot(bp, bp);
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) {
    const v = d1 / (d1 - d3);
    return pointSegmentDistanceSq(p, a, a.map((value, i) => value + ab[i] * v));
  }
  const cp = sub(p, c), d5 = dot(ab, cp), d6 = dot(ac, cp);
  if (d6 >= 0 && d5 <= d6) return dot(cp, cp);
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) {
    const w = d2 / (d2 - d6);
    return pointSegmentDistanceSq(p, a, a.map((value, i) => value + ac[i] * w));
  }
  const va = d3 * d6 - d5 * d4;
  if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) {
    const w = (d4 - d3) / ((d4 - d3) + (d5 - d6));
    return pointSegmentDistanceSq(p, b, b.map((value, i) => value + (c[i] - value) * w));
  }
  const denominator = 1 / (va + vb + vc);
  const v = vb * denominator, w = vc * denominator;
  const closest = a.map((value, i) => value + ab[i] * v + ac[i] * w);
  const delta = sub(p, closest);
  return dot(delta, delta);
}

function validateClosedTriangleMesh(positions, triangles) {
  if (!Array.isArray(positions) || positions.length < 4 || positions.length > MAX_SOURCE_VERTICES || !positions.every(vectorValid)) {
    return 'Voxel Remesh requires 4–50,000 finite source vertices.';
  }
  if (!Array.isArray(triangles) || triangles.length < 4 || triangles.length > MAX_SOURCE_TRIANGLES) {
    return 'Voxel Remesh requires 4–100,000 triangulated source faces.';
  }
  const edges = new Map();
  for (const tri of triangles) {
    if (!Array.isArray(tri) || tri.length !== 3 || new Set(tri).size !== 3 || tri.some(id => !Number.isInteger(id) || id < 0 || id >= positions.length)) {
      return 'Voxel Remesh found invalid source triangles. Validate or repair the mesh first.';
    }
    const [a, b, c] = tri.map(id => positions[id]);
    if (length(cross(sub(b, a), sub(c, a))) <= EPSILON) return 'Voxel Remesh cannot process degenerate source triangles.';
    for (let i = 0; i < 3; i++) {
      const from = tri[i], to = tri[(i + 1) % 3];
      const low = Math.min(from, to), high = Math.max(from, to), key = `${low}:${high}`;
      const entry = edges.get(key) || { count: 0, direction: 0 };
      entry.count++;
      entry.direction += from === low ? 1 : -1;
      edges.set(key, entry);
    }
  }
  for (const edge of edges.values()) {
    if (edge.count === 1) return 'Voxel Remesh needs a closed mesh. Boundary/open edges were found; close the holes first.';
    if (edge.count !== 2) return 'Voxel Remesh needs a manifold mesh. Non-manifold edges were found.';
    if (edge.direction !== 0) return 'Voxel Remesh needs consistent face winding. Repair the mesh orientation first.';
  }
  return '';
}

function addSurfaceNodes(surface, positions, triangle, grid, spacing, counters) {
  const points = triangle.map(id => positions[id]);
  const low = [0, 1, 2].map(axis => Math.min(...points.map(p => p[axis])));
  const high = [0, 1, 2].map(axis => Math.max(...points.map(p => p[axis])));
  const start = low.map((v, axis) => Math.max(0, Math.floor((v - grid.origin[axis]) / spacing) - 1));
  const end = high.map((v, axis) => Math.min(grid.dims[axis] - 1, Math.ceil((v - grid.origin[axis]) / spacing) + 1));
  const limitSq = spacing * spacing * 0.9 * 0.9;
  const [a, b, c] = points;
  for (let z = start[2]; z <= end[2]; z++) {
    const pz = grid.origin[2] + z * spacing;
    for (let y = start[1]; y <= end[1]; y++) {
      const py = grid.origin[1] + y * spacing;
      for (let x = start[0]; x <= end[0]; x++) {
        if (++counters.tests > MAX_RASTER_TESTS) return false;
        const px = grid.origin[0] + x * spacing;
        const point = [px, py, pz];
        if (pointTriangleDistanceSq(point, a, b, c) <= limitSq) {
          surface[x + grid.dims[0] * (y + grid.dims[1] * z)] = 1;
          counters.surface++;
        }
      }
    }
  }
  return true;
}

function fillExterior(state, dims) {
  const [nx, ny, nz] = dims;
  const total = nx * ny * nz;
  const queue = new Int32Array(total);
  let head = 0, tail = 0;
  const seed = id => { if (state[id] === 0) { state[id] = 2; queue[tail++] = id; } };
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) { seed(nx * (y + ny * z)); seed(nx - 1 + nx * (y + ny * z)); }
  for (let z = 0; z < nz; z++) for (let x = 0; x < nx; x++) { seed(x + nx * ny * z); seed(x + nx * (ny - 1 + ny * z)); }
  for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) { seed(x + nx * ny * (nz - 1)); seed(x + nx * ny * 0); }
  while (head < tail) {
    const id = queue[head++];
    const x = id % nx, yz = (id - x) / nx, y = yz % ny, z = (yz - y) / ny;
    if (x > 0) seed(id - 1);
    if (x + 1 < nx) seed(id + 1);
    if (y > 0) seed(id - nx);
    if (y + 1 < ny) seed(id + nx);
    if (z > 0) seed(id - nx * ny);
    if (z + 1 < nz) seed(id + nx * ny);
  }
  let inside = 0, outside = 0, boundary = 0;
  for (let id = 0; id < total; id++) {
    if (state[id] === 0) inside++;
    else if (state[id] === 2) outside++;
    else boundary++;
  }
  return { inside, outside, boundary };
}

const FORWARD_NEIGHBORS = [
  [-1, 0, 0, 1], [0, -1, 0, 1], [1, -1, 0, SQRT2], [-1, -1, 0, SQRT2],
  [0, 0, -1, 1], [-1, 0, -1, SQRT2], [1, 0, -1, SQRT2],
  [0, -1, -1, SQRT2], [0, 1, -1, SQRT2], [-1, -1, -1, SQRT3],
  [1, -1, -1, SQRT3], [-1, 1, -1, SQRT3], [1, 1, -1, SQRT3]
];
const BACKWARD_NEIGHBORS = FORWARD_NEIGHBORS.map(([x, y, z, cost]) => [-x, -y, -z, cost]).reverse();

function buildSignedDistance(state, dims, spacing, smoothing) {
  const [nx, ny, nz] = dims, total = state.length;
  const distance = new Float32Array(total);
  distance.fill(Infinity);
  for (let id = 0; id < total; id++) if (state[id] === 1) distance[id] = 0;
  const sweep = neighbors => {
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const id = x + nx * (y + ny * z);
      let best = distance[id];
      for (const [dx, dy, dz, cost] of neighbors) {
        const xx = x + dx, yy = y + dy, zz = z + dz;
        if (xx < 0 || yy < 0 || zz < 0 || xx >= nx || yy >= ny || zz >= nz) continue;
        const candidate = distance[xx + nx * (yy + ny * zz)] + cost;
        if (candidate < best) best = candidate;
      }
      distance[id] = best;
    }
  };
  sweep(FORWARD_NEIGHBORS);
  for (let z = nz - 1; z >= 0; z--) for (let y = ny - 1; y >= 0; y--) for (let x = nx - 1; x >= 0; x--) {
    const id = x + nx * (y + ny * z);
    let best = distance[id];
    for (const [dx, dy, dz, cost] of BACKWARD_NEIGHBORS) {
      const xx = x + dx, yy = y + dy, zz = z + dz;
      if (xx < 0 || yy < 0 || zz < 0 || xx >= nx || yy >= ny || zz >= nz) continue;
      const candidate = distance[xx + nx * (yy + ny * zz)] + cost;
      if (candidate < best) best = candidate;
    }
    distance[id] = best;
  }
  const field = new Float32Array(total);
  for (let id = 0; id < total; id++) field[id] = state[id] === 1 ? 0 : (state[id] === 0 ? -distance[id] : distance[id]) * spacing;
  // A small Jacobi pass softens the voxel distance field without changing
  // which lattice samples belong to the inside or outside of the source.
  for (let pass = 0; pass < smoothing; pass++) {
    const next = field.slice();
    for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
      const id = x + nx * (y + ny * z);
      if (state[id] === 1) continue;
      const average = (field[id - nx] + field[id + nx] + field[id - 1] + field[id + 1] + field[id - nx * ny] + field[id + nx * ny]) / 6;
      const value = field[id] * 0.55 + average * 0.45;
      next[id] = state[id] === 0 ? Math.min(-1e-7, value) : Math.max(1e-7, value);
    }
    field.set(next);
  }
  return field;
}

const TETRAHEDRA = [[0, 5, 1, 6], [0, 1, 2, 6], [0, 2, 3, 6], [0, 3, 7, 6], [0, 7, 4, 6], [0, 4, 5, 6]];
const CUBE_CORNERS = [[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
const TETRA_EDGES = [[0,1],[0,2],[0,3],[1,2],[1,3],[2,3]];

function extractSurface(field, grid, spacing) {
  const [nx, ny, nz] = grid.dims;
  const positions = [], faces = [], vertexCache = new Map();
  const nodePoint = id => {
    const z = Math.floor(id / (nx * ny)), rem = id - z * nx * ny;
    const y = Math.floor(rem / nx), x = rem - y * nx;
    return [grid.origin[0] + x * spacing, grid.origin[1] + y * spacing, grid.origin[2] + z * spacing];
  };
  const intersection = (idA, idB, va, vb) => {
    const key = Math.abs(va) < 1e-8 ? `n${idA}` : Math.abs(vb) < 1e-8 ? `n${idB}` : `e${Math.min(idA,idB)}:${Math.max(idA,idB)}`;
    if (vertexCache.has(key)) return vertexCache.get(key);
    const t = Math.abs(va) < 1e-8 ? 0 : Math.abs(vb) < 1e-8 ? 1 : Math.max(0, Math.min(1, va / (va - vb)));
    const a = nodePoint(idA), b = nodePoint(idB);
    const id = positions.length;
    positions.push(a.map((v, axis) => v + (b[axis] - v) * t));
    vertexCache.set(key, id);
    return id;
  };
  const appendTetra = (nodeIds, values) => {
    const inside = [], outside = [];
    for (let i = 0; i < 4; i++) (values[i] < 0 ? inside : outside).push(i);
    if (!inside.length || !outside.length) return true;
    const intersections = new Set();
    for (const [a, b] of TETRA_EDGES) {
      if ((values[a] < 0) === (values[b] < 0)) continue;
      intersections.add(intersection(nodeIds[a], nodeIds[b], values[a], values[b]));
    }
    const ids = [...intersections];
    if (ids.length < 3 || ids.length > 4) return true;
    const insideCenter = [0, 1, 2].map(axis => inside.reduce((sum, id) => sum + nodePoint(nodeIds[id])[axis], 0) / inside.length);
    const outsideCenter = [0, 1, 2].map(axis => outside.reduce((sum, id) => sum + nodePoint(nodeIds[id])[axis], 0) / outside.length);
    const normal = normalized(sub(outsideCenter, insideCenter));
    if (!normal) return true;
    const center = [0,1,2].map(axis => ids.reduce((sum, id) => sum + positions[id][axis], 0) / ids.length);
    const helper = Math.abs(normal[0]) < 0.8 ? [1,0,0] : [0,1,0];
    const u = normalized(cross(normal, helper));
    const v = cross(normal, u);
    ids.sort((a, b) => {
      const da = sub(positions[a], center), db = sub(positions[b], center);
      return Math.atan2(dot(da, v), dot(da, u)) - Math.atan2(dot(db, v), dot(db, u));
    });
    for (let i = 1; i + 1 < ids.length; i++) {
      let a = ids[0], b = ids[i], c = ids[i + 1];
      const faceNormal = cross(sub(positions[b], positions[a]), sub(positions[c], positions[a]));
      if (dot(faceNormal, normal) < 0) [b, c] = [c, b];
      if (length(faceNormal) <= spacing * spacing * 1e-8) continue;
      faces.push([a, b, c]);
      if (faces.length > MAX_OUTPUT_FACES) return false;
    }
    return true;
  };

  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    const base = x + nx * (y + ny * z);
    const nodeIds = CUBE_CORNERS.map(([dx, dy, dz]) => base + dx + nx * (dy + ny * dz));
    const values = nodeIds.map(id => field[id]);
    let hasInside = false, hasOutside = false;
    for (const value of values) { if (value < 0) hasInside = true; else hasOutside = true; }
    if (!hasInside || !hasOutside) continue;
    for (const tetra of TETRAHEDRA) {
      const tetIds = tetra.map(i => nodeIds[i]), tetValues = tetra.map(i => values[i]);
      if (!appendTetra(tetIds, tetValues)) return { error: 'Voxel Remesh exceeded its output face budget. Lower the voxel resolution.' };
    }
  }
  if (faces.length < 4) return { error: 'Voxel Remesh could not extract a closed surface at this resolution. Increase the voxel resolution or inspect the source mesh.' };
  return { positions, faces };
}

function compactSurface(positions, faces) {
  const remap = new Int32Array(positions.length);
  remap.fill(-1);
  const compactPositions = [];
  const compactFaces = [];
  for (const face of faces) {
    const mapped = face.map(id => {
      if (remap[id] < 0) {
        remap[id] = compactPositions.length;
        compactPositions.push(positions[id]);
      }
      return remap[id];
    });
    if (new Set(mapped).size === 3) compactFaces.push(mapped);
  }
  return { positions: compactPositions, faces: compactFaces };
}

function validateClosedOutput(positions, faces) {
  const edges = new Map();
  for (const tri of faces) for (let i = 0; i < 3; i++) {
    const a = tri[i], b = tri[(i + 1) % 3], low = Math.min(a, b), high = Math.max(a, b), key = `${low}:${high}`;
    const item = edges.get(key) || { count: 0, direction: 0 };
    item.count++; item.direction += a === low ? 1 : -1; edges.set(key, item);
  }
  for (const edge of edges.values()) if (edge.count !== 2 || edge.direction !== 0) return false;
  return true;
}

/**
 * Rebuild a closed, consistently wound triangle surface on a bounded voxel
 * grid. It is a destructive topology replacement when committed by the app,
 * so the caller must retain the ordinary scene Undo snapshot.
 */
export function voxelRemesh({ positions, triangles, settings = {} } = {}) {
  const normalizedSettings = normalizeVoxelRemeshSettings(settings);
  const invalid = validateClosedTriangleMesh(positions, triangles);
  if (invalid) return { changed: false, reason: invalid, positions: [], faces: [], settings: normalizedSettings };
  const boundsMin = [Infinity, Infinity, Infinity], boundsMax = [-Infinity, -Infinity, -Infinity];
  for (const point of positions) for (let axis = 0; axis < 3; axis++) {
    boundsMin[axis] = Math.min(boundsMin[axis], point[axis]);
    boundsMax[axis] = Math.max(boundsMax[axis], point[axis]);
  }
  const extent = Math.max(...boundsMax.map((v, axis) => v - boundsMin[axis]));
  if (!(extent > EPSILON)) return { changed: false, reason: 'Voxel Remesh needs a mesh with non-zero size.', positions: [], faces: [], settings: normalizedSettings };
  const spacing = extent / (normalizedSettings.resolution - 4);
  const dims = [0, 1, 2].map(axis => Math.ceil((boundsMax[axis] - boundsMin[axis]) / spacing) + 5);
  const total = dims[0] * dims[1] * dims[2];
  if (total > MAX_GRID_NODES) return { changed: false, reason: 'Voxel grid exceeds the safe memory budget. Lower the voxel resolution.', positions: [], faces: [], settings: normalizedSettings };
  const grid = { dims, origin: boundsMin.map(v => v - spacing * 2) };
  const state = new Uint8Array(total), counters = { tests: 0, surface: 0 };
  for (const triangle of triangles) {
    if (!addSurfaceNodes(state, positions, triangle, grid, spacing, counters)) {
      return { changed: false, reason: 'Voxelization reached its safe work budget. Lower the voxel resolution or use a lighter source mesh.', positions: [], faces: [], settings: normalizedSettings };
    }
  }
  if (!counters.surface) return { changed: false, reason: 'Voxelization did not find a surface on this grid. Increase the voxel resolution.', positions: [], faces: [], settings: normalizedSettings };
  const fill = fillExterior(state, dims);
  if (!fill.inside || !fill.outside) return { changed: false, reason: 'Voxel Remesh could not distinguish a closed interior from the exterior. Check for self-intersections or narrow openings.', positions: [], faces: [], settings: normalizedSettings };
  const field = buildSignedDistance(state, dims, spacing, normalizedSettings.smoothing);
  const extracted = extractSurface(field, grid, spacing);
  if (extracted.error) return { changed: false, reason: extracted.error, positions: [], faces: [], settings: normalizedSettings };
  const compacted = compactSurface(extracted.positions, extracted.faces);
  if (!validateClosedOutput(compacted.positions, compacted.faces)) {
    return { changed: false, reason: 'Voxel Remesh produced an ambiguous grid surface and safely rejected it. Try a different resolution.', positions: [], faces: [], settings: normalizedSettings };
  }
  return {
    changed: true,
    positions: compacted.positions,
    faces: compacted.faces,
    settings: normalizedSettings,
    voxelSize: spacing,
    sourceTriangles: triangles.length,
    outputVertices: compacted.positions.length,
    outputFaces: compacted.faces.length,
    gridNodes: total,
    rasterTests: counters.tests
  };
}
