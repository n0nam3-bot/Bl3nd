import { createEnvironmentMaterial } from './EnvironmentMaterials.js';

export const FLOWER_DEFAULTS = Object.freeze({
  daisy: Object.freeze({ label: 'Daisy', petals: 9, petalColor: 0xf0e8d3, centerColor: 0xe2ad38, stemColor: 0x548143, petalLength: 0.48, petalWidth: 0.12, petalLift: 0.035 }),
  tulip: Object.freeze({ label: 'Tulip', petals: 6, petalColor: 0xc95b79, centerColor: 0xe6bd54, stemColor: 0x4d7e3d, petalLength: 0.46, petalWidth: 0.16, petalLift: 0.25 }),
  poppy: Object.freeze({ label: 'Poppy', petals: 6, petalColor: 0xc74735, centerColor: 0x38302a, stemColor: 0x527b3c, petalLength: 0.5, petalWidth: 0.18, petalLift: 0.11 })
});

export const FLOWER_GEOMETRY_BUDGET = Object.freeze({
  maxVertices: 116,
  maxTriangles: 142,
  stemSegments: 6,
  leaves: 2
});

export const FLOWER_SCATTER_LIMITS = Object.freeze({
  minCount: 4,
  maxCount: 36,
  minRadius: 3,
  maxRadius: 48,
  minScale: 0.72,
  maxScale: 1.28
});

export const FLOWER_SCATTER_DEFAULTS = Object.freeze({ count: 16, radius: 18, kind: 'mixed', seed: 1 });

function createFlowerRandom(seed) {
  let state = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeFlowerKind(value, fallback = 'daisy') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, key)) return key;
  return Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, fallback) ? fallback : 'daisy';
}

export function normalizeFlowerScatterOptions(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const count = Number(source.count), radius = Number(source.radius), seed = Number(source.seed);
  const kind = String(source.kind || '').trim().toLowerCase();
  return {
    count: Number.isFinite(count)
      ? Math.min(FLOWER_SCATTER_LIMITS.maxCount, Math.max(FLOWER_SCATTER_LIMITS.minCount, Math.round(count)))
      : FLOWER_SCATTER_DEFAULTS.count,
    radius: Number.isFinite(radius)
      ? Math.min(FLOWER_SCATTER_LIMITS.maxRadius, Math.max(FLOWER_SCATTER_LIMITS.minRadius, radius))
      : FLOWER_SCATTER_DEFAULTS.radius,
    kind: kind === 'mixed' || Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, kind) ? kind : FLOWER_SCATTER_DEFAULTS.kind,
    seed: Number.isFinite(seed) ? (Math.trunc(seed) >>> 0) : FLOWER_SCATTER_DEFAULTS.seed
  };
}

export function generateFlowerScatterLayout(options = {}) {
  const settings = normalizeFlowerScatterOptions(options);
  const random = createFlowerRandom(settings.seed);
  const kinds = Object.keys(FLOWER_DEFAULTS);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const result = [];
  for (let index = 0; index < settings.count; index++) {
    const distance = settings.radius * Math.sqrt((index + 0.5) / settings.count) * (0.9 + random() * 0.1);
    const angle = index * goldenAngle + (random() - 0.5) * 0.4;
    const kind = settings.kind === 'mixed' ? kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))] : settings.kind;
    result.push({
      index,
      kind,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: random() * Math.PI * 2,
      scale: FLOWER_SCATTER_LIMITS.minScale + random() * (FLOWER_SCATTER_LIMITS.maxScale - FLOWER_SCATTER_LIMITS.minScale),
      seed: Math.floor(random() * 0xffffffff) >>> 0
    });
  }
  return result;
}

function triangle(indices, a, b, c) {
  indices.push(a, b, c);
}

/** Create a compact Z-up flower with separate stem, petal and center material regions. */
export function createFlowerGeometry(THREE, { kind = 'daisy', seed = 1 } = {}) {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) {
    throw new TypeError('A Three.js BufferGeometry implementation is required.');
  }
  const flowerKind = normalizeFlowerKind(kind);
  const profile = FLOWER_DEFAULTS[flowerKind];
  const random = createFlowerRandom(seed);
  const positions = [];
  const indices = [];
  const vertex = (x, y, z) => {
    const id = positions.length / 3;
    positions.push(x, y, z);
    return id;
  };

  // Slightly tapered six-sided stalk with a narrow contact cap.
  const bottom = [], top = [];
  for (let segment = 0; segment < FLOWER_GEOMETRY_BUDGET.stemSegments; segment++) {
    const angle = segment / FLOWER_GEOMETRY_BUDGET.stemSegments * Math.PI * 2;
    const jitter = (random() - 0.5) * 0.012;
    bottom.push(vertex(Math.cos(angle) * (0.035 + jitter), Math.sin(angle) * (0.035 + jitter), 0));
    top.push(vertex(Math.cos(angle) * (0.023 + jitter * 0.45), Math.sin(angle) * (0.023 + jitter * 0.45), 1.13));
  }
  const bottomCenter = vertex(0, 0, 0);
  const topCenter = vertex(0, 0, 1.13);
  for (let segment = 0; segment < FLOWER_GEOMETRY_BUDGET.stemSegments; segment++) {
    const next = (segment + 1) % FLOWER_GEOMETRY_BUDGET.stemSegments;
    triangle(indices, bottom[segment], bottom[next], top[next]);
    triangle(indices, bottom[segment], top[next], top[segment]);
    triangle(indices, bottomCenter, bottom[next], bottom[segment]);
    triangle(indices, topCenter, top[segment], top[next]);
  }

  // Two narrow, pointed leaves grow out from opposite sides of the stalk.
  for (let leaf = 0; leaf < FLOWER_GEOMETRY_BUDGET.leaves; leaf++) {
    const angle = leaf * Math.PI + (random() - 0.5) * 0.22;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const sx = -dy, sy = dx;
    const level = leaf === 0 ? 0.34 : 0.62;
    const length = 0.34 + random() * 0.08;
    const base = vertex(dx * 0.02, dy * 0.02, level);
    const left = vertex(dx * length * 0.46 + sx * 0.075, dy * length * 0.46 + sy * 0.075, level + 0.075);
    const tip = vertex(dx * length, dy * length, level + 0.14);
    const right = vertex(dx * length * 0.46 - sx * 0.075, dy * length * 0.46 - sy * 0.075, level + 0.075);
    triangle(indices, base, left, tip);
    triangle(indices, base, tip, right);
  }

  // Each petal is a shallow, faceted ribbon. Tulips rise into a cup; daisies stay flatter.
  const petalCount = profile.petals;
  for (let petal = 0; petal < petalCount; petal++) {
    const angle = petal / petalCount * Math.PI * 2 + (random() - 0.5) * 0.06;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const sx = -dy, sy = dx;
    const length = profile.petalLength * (0.92 + random() * 0.16);
    const width = profile.petalWidth * (0.9 + random() * 0.2);
    const lift = profile.petalLift * (0.82 + random() * 0.36);
    const root = vertex(dx * 0.055, dy * 0.055, 1.08);
    const nearLeft = vertex(dx * 0.22 + sx * width * 0.46, dy * 0.22 + sy * width * 0.46, 1.12 + lift * 0.28);
    const farLeft = vertex(dx * length * 0.82 + sx * width * 0.58, dy * length * 0.82 + sy * width * 0.58, 1.14 + lift * 0.82);
    const tip = vertex(dx * length, dy * length, 1.13 + lift);
    const farRight = vertex(dx * length * 0.82 - sx * width * 0.58, dy * length * 0.82 - sy * width * 0.58, 1.14 + lift * 0.82);
    const nearRight = vertex(dx * 0.22 - sx * width * 0.46, dy * 0.22 - sy * width * 0.46, 1.12 + lift * 0.28);
    triangle(indices, root, nearLeft, farLeft);
    triangle(indices, root, farLeft, tip);
    triangle(indices, root, tip, farRight);
    triangle(indices, root, farRight, nearRight);
  }

  // Small low-poly raised center disc.
  const centerRing = [];
  const centerSegments = 8;
  for (let segment = 0; segment < centerSegments; segment++) {
    const angle = segment / centerSegments * Math.PI * 2;
    const radius = 0.105 + (random() - 0.5) * 0.008;
    centerRing.push(vertex(Math.cos(angle) * radius, Math.sin(angle) * radius, 1.16));
  }
  const centerTop = vertex(0, 0, 1.235);
  const centerBottom = vertex(0, 0, 1.115);
  for (let segment = 0; segment < centerSegments; segment++) {
    const next = (segment + 1) % centerSegments;
    triangle(indices, centerRing[segment], centerRing[next], centerTop);
    triangle(indices, centerBottom, centerRing[next], centerRing[segment]);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals?.();
  geometry.userData ||= {};
  geometry.userData.bl3ndFlowerKind = flowerKind;
  geometry.userData.bl3ndFlowerSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
  return geometry;
}

/** Rebuild stable three-slot material groups after HalfEdgeMesh conversion/restoration. */
export function applyFlowerMaterialGroups(geometry, positions, indices, kind = 'daisy') {
  if (!geometry?.setIndex || !Array.isArray(positions) && !ArrayBuffer.isView(positions)) return false;
  const buckets = [[], [], []];
  for (let offset = 0; offset + 2 < indices.length; offset += 3) {
    const a = Number(indices[offset]), b = Number(indices[offset + 1]), c = Number(indices[offset + 2]);
    if (![a, b, c].every(index => Number.isInteger(index) && index >= 0 && index * 3 + 2 < positions.length)) continue;
    const centerX = (positions[a * 3] + positions[b * 3] + positions[c * 3]) / 3;
    const centerY = (positions[a * 3 + 1] + positions[b * 3 + 1] + positions[c * 3 + 1]) / 3;
    const centerZ = (positions[a * 3 + 2] + positions[b * 3 + 2] + positions[c * 3 + 2]) / 3;
    const radial = Math.hypot(centerX, centerY);
    const slot = (radial <= 0.055 && centerZ < 1.19) || centerZ < 0.94 ? 0 : radial < 0.085 && centerZ > 1.17 ? 2 : 1;
    buckets[slot].push(a, b, c);
  }
  const ordered = [...buckets[0], ...buckets[1], ...buckets[2]];
  geometry.setIndex(ordered);
  geometry.clearGroups?.();
  let start = 0;
  for (let slot = 0; slot < buckets.length; slot++) {
    if (buckets[slot].length) geometry.addGroup(start, buckets[slot].length, slot);
    start += buckets[slot].length;
  }
  geometry.userData ||= {};
  geometry.userData.bl3ndFlowerKind = normalizeFlowerKind(kind);
  return { stemTriangles: buckets[0].length / 3, petalTriangles: buckets[1].length / 3, centerTriangles: buckets[2].length / 3 };
}

export function createFlowerMaterials(THREE, value = 'daisy', pbr = {}) {
  const kind = normalizeFlowerKind(value);
  const profile = FLOWER_DEFAULTS[kind];
  const roughness = Number.isFinite(Number(pbr.roughness)) ? Math.min(1, Math.max(0, Number(pbr.roughness))) : 0.82;
  const metalness = Number.isFinite(Number(pbr.metalness)) ? Math.min(1, Math.max(0, Number(pbr.metalness))) : 0;
  return [
    createEnvironmentMaterial(THREE, 'foliage', { color: profile.stemColor, roughness, metalness, flatShading: true }),
    createEnvironmentMaterial(THREE, 'foliage', { color: profile.petalColor, roughness: Math.max(0.3, roughness - 0.12), metalness, flatShading: true }),
    new THREE.MeshStandardMaterial({ color: profile.centerColor, roughness: 0.76, metalness, flatShading: true, side: THREE.DoubleSide })
  ];
}

export function isFlowerObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'flower'
    && Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, object?.userData?.bl3ndFlowerKind);
}
