export const ROCK_DEFAULTS = Object.freeze({
  boulder: Object.freeze({ label: 'Boulder', color: 0x85898a, width: 1.05, depth: 0.88, halfHeight: 0.56, center: 0.54 }),
  slab: Object.freeze({ label: 'Stone Slab', color: 0x777e82, width: 1.16, depth: 0.9, halfHeight: 0.34, center: 0.33 }),
  pebble: Object.freeze({ label: 'Pebble', color: 0x928b80, width: 0.62, depth: 0.54, halfHeight: 0.27, center: 0.26 })
});

export const ROCK_GEOMETRY_BUDGET = Object.freeze({ vertices: 42, triangles: 80, sourceVertices: 12, sourceTriangles: 20, subdivisions: 1 });
export const ROCK_PALETTE = Object.freeze([0x85898a, 0x777e82, 0x928b80, 0x687176, 0x9a9182]);
export const ROCK_SCATTER_LIMITS = Object.freeze({
  minCount: 2, maxCount: 24, minRadius: 4, maxRadius: 48, minScale: 0.62, maxScale: 1.34
});
export const ROCK_SCATTER_DEFAULTS = Object.freeze({ count: 10, radius: 18, kind: 'mixed', seed: 1 });

function createRockRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeRockKind(value, fallback = 'boulder') {
  const kind = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(ROCK_DEFAULTS, kind)) return kind;
  return Object.prototype.hasOwnProperty.call(ROCK_DEFAULTS, fallback) ? fallback : 'boulder';
}

export function normalizeRockScatterOptions(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const count = Number(source.count), radius = Number(source.radius), seed = Number(source.seed);
  const kind = String(source.kind || '').trim().toLowerCase();
  return {
    count: Number.isFinite(count)
      ? Math.min(ROCK_SCATTER_LIMITS.maxCount, Math.max(ROCK_SCATTER_LIMITS.minCount, Math.round(count)))
      : ROCK_SCATTER_DEFAULTS.count,
    radius: Number.isFinite(radius)
      ? Math.min(ROCK_SCATTER_LIMITS.maxRadius, Math.max(ROCK_SCATTER_LIMITS.minRadius, radius))
      : ROCK_SCATTER_DEFAULTS.radius,
    kind: kind === 'mixed' || Object.prototype.hasOwnProperty.call(ROCK_DEFAULTS, kind) ? kind : ROCK_SCATTER_DEFAULTS.kind,
    seed: Number.isFinite(seed) ? (Math.trunc(seed) >>> 0) : ROCK_SCATTER_DEFAULTS.seed
  };
}

export function generateRockScatterLayout(options = {}) {
  const settings = normalizeRockScatterOptions(options);
  const random = createRockRandom(settings.seed);
  const kinds = Object.keys(ROCK_DEFAULTS);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const result = [];
  for (let index = 0; index < settings.count; index++) {
    const distance = settings.radius * Math.sqrt((index + 0.5) / settings.count) * (0.9 + random() * 0.1);
    const angle = index * goldenAngle + (random() - 0.5) * 0.38;
    const kind = settings.kind === 'mixed' ? kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))] : settings.kind;
    result.push({
      index, kind,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: random() * Math.PI * 2,
      scale: ROCK_SCATTER_LIMITS.minScale + random() * (ROCK_SCATTER_LIMITS.maxScale - ROCK_SCATTER_LIMITS.minScale),
      seed: Math.floor(random() * 0xffffffff) >>> 0
    });
  }
  return result;
}

export function rockMaterialColor(seed = 1, kind = 'boulder') {
  const safeSeed = Number.isFinite(Number(seed)) ? Math.trunc(Number(seed)) >>> 0 : 1;
  const kindOffset = Object.keys(ROCK_DEFAULTS).indexOf(normalizeRockKind(kind));
  return ROCK_PALETTE[(safeSeed + Math.max(0, kindOffset)) % ROCK_PALETTE.length];
}

export function isRockObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'rock'
    && Object.prototype.hasOwnProperty.call(ROCK_DEFAULTS, object?.userData?.bl3ndRockKind);
}

function normalizeDirection(vector) {
  const length = Math.hypot(vector[0], vector[1], vector[2]) || 1;
  return vector.map(value => value / length);
}

function buildIcosphere() {
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
  ];
  const vertices = raw.map(normalizeDirection);
  let faces = [
    [0,11,5], [0,5,1], [0,1,7], [0,7,10], [0,10,11],
    [1,5,9], [5,11,4], [11,10,2], [10,7,6], [7,1,8],
    [3,9,4], [3,4,2], [3,2,6], [3,6,8], [3,8,9],
    [4,9,5], [2,4,11], [6,2,10], [8,6,7], [9,8,1]
  ];
  const midpointCache = new Map();
  const midpoint = (a, b) => {
    const low = Math.min(a, b), high = Math.max(a, b), key = `${low}:${high}`;
    if (midpointCache.has(key)) return midpointCache.get(key);
    const point = normalizeDirection(vertices[a].map((value, axis) => value + vertices[b][axis]));
    const index = vertices.push(point) - 1;
    midpointCache.set(key, index);
    return index;
  };
  const refined = [];
  for (const [a, b, c] of faces) {
    const ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
    refined.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
  }
  faces = refined;
  return { vertices, faces };
}

/**
 * Create a deterministic faceted boulder from one subdivided icosahedron.
 * The lower ring is gently flattened so the editable mesh rests on Ground.
 */
export function createRockGeometry(THREE, { seed = 1, kind = 'boulder' } = {}) {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) {
    throw new TypeError('A Three.js BufferGeometry implementation is required.');
  }
  const rockKind = normalizeRockKind(kind);
  const profile = ROCK_DEFAULTS[rockKind];
  const safeSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
  const random = createRockRandom(safeSeed ^ 0xA53C9E17);
  const { vertices, faces } = buildIcosphere();
  const positions = new Float32Array(vertices.length * 3);
  for (let index = 0; index < vertices.length; index++) {
    const [nx, ny, nz] = vertices[index];
    const noise = (random() - 0.5) * 0.2;
    const angular = 0.045 * Math.sin(nx * 5.1 + safeSeed * 0.00017)
      + 0.035 * Math.cos(ny * 6.3 - nz * 2.4 + safeSeed * 0.00011);
    const radial = 1 + noise + angular;
    const x = nx * profile.width * radial * (1 + 0.035 * Math.sin(nz * 8 + safeSeed));
    const y = ny * profile.depth * radial * (1 + 0.04 * Math.cos(nx * 7 - safeSeed));
    let z = profile.center + nz * profile.halfHeight * radial;
    if (z < 0.022) z = 0.022 + (random() - 0.5) * 0.006;
    positions[index * 3] = x;
    positions[index * 3 + 1] = y;
    positions[index * 3 + 2] = z;
  }
  const indices = new Uint32Array(faces.length * 3);
  for (let faceIndex = 0; faceIndex < faces.length; faceIndex++) {
    let [a, b, c] = faces[faceIndex];
    const ax = positions[a * 3], ay = positions[a * 3 + 1], az = positions[a * 3 + 2];
    const abx = positions[b * 3] - ax, aby = positions[b * 3 + 1] - ay, abz = positions[b * 3 + 2] - az;
    const acx = positions[c * 3] - ax, acy = positions[c * 3 + 1] - ay, acz = positions[c * 3 + 2] - az;
    const nx = aby * acz - abz * acy;
    const ny = abz * acx - abx * acz;
    const nz = abx * acy - aby * acx;
    const outwardX = (ax + positions[b * 3] + positions[c * 3]) / 3;
    const outwardY = (ay + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3;
    const outwardZ = (az + positions[b * 3 + 2] + positions[c * 3 + 2]) / 3 - profile.center;
    if (nx * outwardX + ny * outwardY + nz * outwardZ < 0) [b, c] = [c, b];
    indices.set([a, b, c], faceIndex * 3);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals?.();
  geometry.userData ||= {};
  geometry.userData.bl3ndSurfacePattern = 'stone';
  geometry.userData.bl3ndRockKind = rockKind;
  geometry.userData.bl3ndRockSeed = safeSeed;
  return geometry;
}
