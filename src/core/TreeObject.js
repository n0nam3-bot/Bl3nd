import { createEnvironmentMaterial } from './EnvironmentMaterials.js';

export const TREE_GEOMETRY_BUDGET = Object.freeze({
  maxComponents: 5,
  maxRadialSegments: 6,
  maxVertices: 320,
  maxTriangles: 160
});

export const TREE_DETAIL_PROFILE = Object.freeze({
  rootFlare: 0.32,
  trunkIrregularity: 0.025,
  crownIrregularity: 0.075,
  crownVerticalRelief: 0.012
});

export const TREE_FOLIAGE_DETAIL = Object.freeze({
  sprigsPerCrown: 8,
  pineNeedleLength: 0.42,
  pineNeedleWidth: 0.028,
  broadLeafLength: 0.36,
  broadLeafWidth: 0.105,
  baseInset: 0.86
});

export const TREE_DEFAULTS = Object.freeze({
  pine: Object.freeze({ label: 'Pine', barkColor: 0x70462d, foliageColor: 0x355f35, trunkHeight: 2.2 }),
  oak: Object.freeze({ label: 'Oak', barkColor: 0x765039, foliageColor: 0x477b3d, trunkHeight: 2.25 }),
  cluster: Object.freeze({ label: 'Cluster', barkColor: 0x69442d, foliageColor: 0x568344, trunkHeight: 2.25 })
});

// Crown positions are kept as data so their contact/overlap can be regression-tested.
export const TREE_CROWN_LAYOUTS = Object.freeze({
  pine: Object.freeze([
    Object.freeze({ radius: 1.12, height: 2.25, z: 1.78 }),
    Object.freeze({ radius: 0.88, height: 1.88, z: 2.7 }),
    Object.freeze({ radius: 0.64, height: 1.5, z: 3.55 })
  ]),
  oak: Object.freeze([
    Object.freeze({ radius: 1.28, x: 0, y: 0, z: 3.05 }),
    Object.freeze({ radius: 0.78, x: -0.78, y: 0.08, z: 2.72 }),
    Object.freeze({ radius: 0.82, x: 0.76, y: -0.06, z: 2.78 })
  ]),
  cluster: Object.freeze([
    // A broad central leader gives the trunk a clear foliage junction instead
    // of leaving three spherical crowns perched above a bare stick.
    Object.freeze({ shape: 'cone', radius: 0.9, height: 1.55, z: 2.925 }),
    Object.freeze({ shape: 'icosahedron', radius: 0.88, x: -0.65, y: 0, z: 2.85 }),
    Object.freeze({ shape: 'icosahedron', radius: 0.88, x: 0.65, y: 0, z: 2.85 })
  ])
});

// Low-poly wood arms visibly fork from the trunk and enter the lower inside
// edge of each side crown. They are built into the same editable mesh.
export const TREE_BRANCH_LAYOUTS = Object.freeze({
  oak: Object.freeze([
    Object.freeze({ start: Object.freeze([0.015, 0, 1.46]), end: Object.freeze([-0.74, 0.02, 2.48]), startRadius: 0.105, endRadius: 0.052, radialSegments: 3 }),
    Object.freeze({ start: Object.freeze([-0.015, 0, 1.46]), end: Object.freeze([0.72, -0.015, 2.49]), startRadius: 0.105, endRadius: 0.052, radialSegments: 3 })
  ]),
  cluster: Object.freeze([
    Object.freeze({ start: Object.freeze([0.02, 0, 1.48]), end: Object.freeze([-0.72, 0, 2.26]), startRadius: 0.13, endRadius: 0.065 }),
    Object.freeze({ start: Object.freeze([-0.02, 0, 1.48]), end: Object.freeze([0.72, 0, 2.26]), startRadius: 0.13, endRadius: 0.065 })
  ])
});

export function normalizeTreeKind(value, fallback = 'pine') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, key)) return key;
  return Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, fallback) ? fallback : 'pine';
}

export const TREE_SCATTER_LIMITS = Object.freeze({
  minCount: 2,
  maxCount: 24,
  minRadius: 6,
  maxRadius: 48,
  minScale: 0.82,
  maxScale: 1.18
});

export const TREE_SCATTER_DEFAULTS = Object.freeze({ count: 12, radius: 18, kind: 'mixed', seed: 1 });

/** Normalize a small, deterministic grove request before any scene mutation. */
export function normalizeTreeScatterOptions(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const countValue = Number(source.count);
  const radiusValue = Number(source.radius);
  const seedValue = Number(source.seed);
  const kind = String(source.kind || '').trim().toLowerCase();
  return {
    count: Number.isFinite(countValue)
      ? Math.min(TREE_SCATTER_LIMITS.maxCount, Math.max(TREE_SCATTER_LIMITS.minCount, Math.round(countValue)))
      : TREE_SCATTER_DEFAULTS.count,
    radius: Number.isFinite(radiusValue)
      ? Math.min(TREE_SCATTER_LIMITS.maxRadius, Math.max(TREE_SCATTER_LIMITS.minRadius, radiusValue))
      : TREE_SCATTER_DEFAULTS.radius,
    kind: kind === 'mixed' || Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, kind) ? kind : TREE_SCATTER_DEFAULTS.kind,
    seed: Number.isFinite(seedValue) ? (Math.trunc(seedValue) >>> 0) : TREE_SCATTER_DEFAULTS.seed
  };
}

/** Seeded PRNG keeps a given scatter seed reproducible across refreshes and tests. */
function createScatterRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

/** Build a bounded, evenly distributed radial grove of individually editable trees. */
export function generateTreeScatterLayout(options = {}) {
  const settings = normalizeTreeScatterOptions(options);
  const random = createScatterRandom(settings.seed);
  const kinds = Object.keys(TREE_DEFAULTS);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const result = [];
  for (let index = 0; index < settings.count; index++) {
    const fraction = (index + 0.5) / settings.count;
    const radiusJitter = 0.94 + random() * 0.06;
    const distance = settings.radius * Math.sqrt(fraction) * radiusJitter;
    const angle = index * goldenAngle + (random() - 0.5) * 0.42;
    const kind = settings.kind === 'mixed' ? kinds[Math.min(kinds.length - 1, Math.floor(random() * kinds.length))] : settings.kind;
    const scale = TREE_SCATTER_LIMITS.minScale + random() * (TREE_SCATTER_LIMITS.maxScale - TREE_SCATTER_LIMITS.minScale);
    result.push({
      index,
      kind,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: random() * Math.PI * 2,
      scale
    });
  }
  return result;
}

export function isTreeObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'tree'
    && Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, object?.userData?.bl3ndTreeKind);
}

function normalizeHex(value, fallback) {
  if (typeof value === 'string') {
    const match = value.trim().match(/^#?([0-9a-f]{6})$/i);
    if (match) return Number.parseInt(match[1], 16);
  }
  return Number.isSafeInteger(value) && value >= 0 && value <= 0xffffff ? value : fallback;
}

function lightenHex(value, amount = 0.16) {
  const channels = [16, 8, 0].map(shift => (value >> shift) & 255);
  return channels.reduce((hex, channel, index) => {
    const next = Math.min(255, Math.round(channel + (255 - channel) * amount));
    return hex | (next << [16, 8, 0][index]);
  }, 0);
}

export function readTreeMaterialColors(object) {
  if (!isTreeObject(object)) return null;
  const materials = Array.isArray(object.material) ? object.material : [];
  const defaults = TREE_DEFAULTS[object.userData.bl3ndTreeKind];
  return {
    bark: normalizeHex(materials[0]?.color?.getHex?.('srgb'), defaults.barkColor),
    foliage: normalizeHex(materials[1]?.color?.getHex?.('srgb'), defaults.foliageColor)
  };
}

export function createTreeMaterials(THREE, value = 'pine', colors = {}, pbr = {}) {
  const kind = normalizeTreeKind(value);
  const defaults = TREE_DEFAULTS[kind];
  const bark = normalizeHex(colors.bark, defaults.barkColor);
  const foliage = normalizeHex(colors.foliage, defaults.foliageColor);
  const roughness = Number.isFinite(Number(pbr.roughness)) ? Math.min(1, Math.max(0, Number(pbr.roughness))) : 0.88;
  const metalness = Number.isFinite(Number(pbr.metalness)) ? Math.min(1, Math.max(0, Number(pbr.metalness))) : 0;
  return [
    createEnvironmentMaterial(THREE, 'bark', { color: bark, roughness, metalness, detailStrength: pbr.detailStrength }),
    createEnvironmentMaterial(THREE, 'foliage', { color: foliage, roughness, metalness, detailStrength: pbr.detailStrength, flatShading: true }),
    createEnvironmentMaterial(THREE, 'foliage', { color: lightenHex(foliage, 0.2), roughness: Math.max(0.5, roughness - 0.08), metalness, detailStrength: pbr.detailStrength, flatShading: true })
  ];
}

function distanceToSegment(point, start, end) {
  const direction = end.map((value, axis) => value - start[axis]);
  const lengthSquared = direction.reduce((sum, value) => sum + value * value, 0) || 1;
  const relative = point.map((value, axis) => value - start[axis]);
  const t = Math.max(0, Math.min(1, relative.reduce((sum, value, axis) => sum + value * direction[axis], 0) / lengthSquared));
  return Math.hypot(...point.map((value, axis) => value - (start[axis] + direction[axis] * t)));
}

/** Add a bounded, tapered root flare without adding vertices or triangles. */
export function applyTreeTrunkRootFlare(geometry, height) {
  const attribute = geometry?.getAttribute?.('position');
  const positions = attribute?.array;
  const trunkHeight = Number(height);
  if (!positions || !Number.isInteger(positions.length) || positions.length < 9 || positions.length % 3 !== 0
    || !Number.isFinite(trunkHeight) || trunkHeight <= 0) return false;
  for (let index = 0; index < positions.length; index++) {
    if (!Number.isFinite(positions[index])) return false;
  }

  const candidate = new Float32Array(positions.length);
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index], y = positions[index + 1], z = positions[index + 2];
    const angle = Math.atan2(y, x);
    const t = Math.min(1, Math.max(0, z / trunkHeight));
    const rootBlend = (1 - t) ** 3;
    const flare = 1 + TREE_DETAIL_PROFILE.rootFlare * rootBlend;
    const angular = 1 + TREE_DETAIL_PROFILE.trunkIrregularity * Math.sin(3 * angle + 0.45) * (0.25 + 0.75 * rootBlend);
    const scale = flare * angular;
    candidate[index] = x * scale;
    candidate[index + 1] = y * scale;
    candidate[index + 2] = z;
  }
  positions.set(candidate);
  attribute.needsUpdate = true;
  return { vertexCount: positions.length / 3 };
}

/** Break up perfect procedural crown symmetry with a deterministic low-amplitude lobe profile. */
export function applyTreeCrownVariation(geometry, {
  center = [0, 0, 0], radius = 1, height = radius * 2, seed = 0, amplitude = TREE_DETAIL_PROFILE.crownIrregularity
} = {}) {
  const attribute = geometry?.getAttribute?.('position');
  const positions = attribute?.array;
  const cx = Number(center?.[0]), cy = Number(center?.[1]), cz = Number(center?.[2]);
  const crownRadius = Number(radius), crownHeight = Number(height), phase = Number(seed), strength = Number(amplitude);
  if (!positions || !Number.isInteger(positions.length) || positions.length < 9 || positions.length % 3 !== 0
    || ![cx, cy, cz, crownRadius, crownHeight, phase, strength].every(Number.isFinite)
    || crownRadius <= 0 || crownHeight <= 0 || strength < 0 || strength > 0.14) return false;
  for (let index = 0; index < positions.length; index++) {
    if (!Number.isFinite(positions[index])) return false;
  }

  const candidate = new Float32Array(positions.length);
  const halfHeight = crownHeight * 0.5;
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index] - cx, y = positions[index + 1] - cy, z = positions[index + 2] - cz;
    const angle = Math.atan2(y, x);
    const vertical = Math.min(1, Math.max(-1, z / halfHeight));
    const lobe = 1 + strength * (0.68 * Math.sin(3 * angle + phase) + 0.32 * Math.sin(5 * angle - phase * 0.73 + vertical * 1.6));
    const verticalEnvelope = Math.max(0, 1 - Math.abs(vertical));
    candidate[index] = cx + x * lobe;
    candidate[index + 1] = cy + y * lobe;
    candidate[index + 2] = cz + z + crownRadius * TREE_DETAIL_PROFILE.crownVerticalRelief * Math.sin(2 * angle + phase) * verticalEnvelope;
  }
  positions.set(candidate);
  attribute.needsUpdate = true;
  return { vertexCount: positions.length / 3, maximumRadialFactor: 1 + strength };
}

export function applyTreeMaterialGroups(geometry, positions, indices, value = 'pine') {
  const kind = normalizeTreeKind(value);
  const trunkHeight = TREE_DEFAULTS[kind].trunkHeight;
  const branches = TREE_BRANCH_LAYOUTS[kind] || [];
  const buckets = [[], [], []];
  const read = (array, index, axis) => Number(array[index * 3 + axis]) || 0;
  for (let index = 0; index + 2 < indices.length; index += 3) {
    const a = indices[index], b = indices[index + 1], c = indices[index + 2];
    const centerX = (read(positions, a, 0) + read(positions, b, 0) + read(positions, c, 0)) / 3;
    const centerY = (read(positions, a, 1) + read(positions, b, 1) + read(positions, c, 1)) / 3;
    const centerZ = (read(positions, a, 2) + read(positions, b, 2) + read(positions, c, 2)) / 3;
    const centerRadius = Math.hypot(centerX, centerY);
    // Keep the trunk brown and explicitly recognize the two narrow support
    // branches; crown triangles near a branch must not inherit bark by height.
    const isTrunk = centerZ <= trunkHeight + 0.025 && centerRadius <= 0.235;
    const point = [centerX, centerY, centerZ];
    const isBranch = !isTrunk && branches.some(branch => distanceToSegment(point, branch.start, branch.end) <= 0.17);
    const isWood = isTrunk || isBranch;
    let materialIndex = 0;
    if (!isWood) {
      const shade = Math.abs(Math.floor(centerX * 13 + centerY * 17 + centerZ * 11)) % 4;
      materialIndex = shade === 0 ? 2 : 1;
    }
    buckets[materialIndex].push(a, b, c);
  }
  const ordered = [...buckets[0], ...buckets[1], ...buckets[2]];
  geometry.setIndex(ordered);
  geometry.clearGroups?.();
  let start = 0;
  buckets.forEach((bucket, materialIndex) => {
    if (bucket.length) geometry.addGroup(start, bucket.length, materialIndex);
    start += bucket.length;
  });
  return { barkTriangles: buckets[0].length / 3, foliageTriangles: (buckets[1].length + buckets[2].length) / 3 };
}

function combineTreeGeometries(THREE, sources) {
  const positions = [];
  const indices = [];
  let offset = 0;
  for (const source of sources) {
    const attribute = source.getAttribute('position');
    if (!attribute) throw new Error('A tree wood component has no position attribute.');
    for (let index = 0; index < attribute.count; index++) {
      positions.push(attribute.getX(index), attribute.getY(index), attribute.getZ(index));
    }
    const sourceIndex = source.getIndex();
    if (sourceIndex) {
      for (let index = 0; index < sourceIndex.count; index++) indices.push(offset + sourceIndex.getX(index));
    } else {
      for (let index = 0; index < attribute.count; index++) indices.push(offset + index);
    }
    offset += attribute.count;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  for (const source of sources) source.dispose?.();
  return geometry;
}

function createTreeBranchGeometry(THREE, branch) {
  const [sx, sy, sz] = branch.start;
  const [ex, ey, ez] = branch.end;
  const dx = ex - sx, dy = ey - sy, dz = ez - sz;
  const length = Math.hypot(dx, dy, dz);
  const geometry = new THREE.CylinderGeometry(branch.endRadius, branch.startRadius, length, branch.radialSegments || 4, 1, true);
  // CylinderGeometry starts on the Y axis; rotate that axis onto the branch.
  geometry.rotateX(Math.PI / 2);
  geometry.rotateY(Math.atan2(dx, dz));
  geometry.translate((sx + ex) / 2, (sy + ey) / 2, (sz + ez) / 2);
  return geometry;
}

/** Build a single bounded mesh of outward-facing foliage blades for every crown.
 * The material is double-sided, so each blade needs only one two-triangle quad.
 * Bases begin inside the crown and tips break the silhouette; no helper objects
 * or per-frame geometry are created. */
export function createTreeFoliageDetailGeometry(THREE, value = 'pine') {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) {
    throw new TypeError('Tree foliage detail requires Three.js buffer geometry support.');
  }
  const kind = normalizeTreeKind(value);
  const crowns = TREE_CROWN_LAYOUTS[kind];
  const positions = [];
  const indices = [];
  const sprigsPerCrown = TREE_FOLIAGE_DETAIL.sprigsPerCrown;
  const conifer = kind === 'pine';

  for (let crownIndex = 0; crownIndex < crowns.length; crownIndex++) {
    const crown = crowns[crownIndex];
    const cx = Number(crown.x) || 0;
    const cy = Number(crown.y) || 0;
    const cz = Number(crown.z) || 0;
    const radius = Number(crown.radius);
    const isCone = crown.shape === 'cone' || conifer;

    for (let leafIndex = 0; leafIndex < sprigsPerCrown; leafIndex++) {
      const phase = crownIndex * 0.37 + (leafIndex / sprigsPerCrown) * Math.PI * 2;
      const angle = phase + 0.11 * Math.sin(leafIndex * 2.17 + crownIndex);
      const radialX = Math.cos(angle);
      const radialY = Math.sin(angle);
      let baseRadius;
      let baseZ;
      let normalZ;

      if (isCone) {
        const heightFraction = 0.29 + (leafIndex % 4) * 0.145;
        const coneRadius = radius * (1 - heightFraction);
        baseRadius = coneRadius * TREE_FOLIAGE_DETAIL.baseInset;
        baseZ = cz - Number(crown.height) * 0.5 + Number(crown.height) * heightFraction;
        normalZ = 0.12;
      } else {
        const elevations = [-0.22, 0.12, 0.28, -0.06];
        const elevation = elevations[leafIndex % elevations.length];
        const horizontal = Math.sqrt(Math.max(0, 1 - elevation * elevation));
        baseRadius = radius * horizontal * TREE_FOLIAGE_DETAIL.baseInset;
        baseZ = cz + elevation * radius;
        normalZ = elevation;
      }

      const base = [cx + radialX * baseRadius, cy + radialY * baseRadius, baseZ];
      const radialLift = conifer ? 0.63 : 0.78;
      const verticalLift = conifer ? 0.78 : 0.63;
      const directionLength = Math.hypot(radialLift, verticalLift) || 1;
      const direction = [radialX * radialLift / directionLength, radialY * radialLift / directionLength, verticalLift / directionLength];
      const sizeVariation = 0.88 + 0.12 * (0.5 + 0.5 * Math.sin(leafIndex * 3.71 + crownIndex * 1.9));
      const bladeLength = radius * (conifer ? TREE_FOLIAGE_DETAIL.pineNeedleLength : TREE_FOLIAGE_DETAIL.broadLeafLength) * sizeVariation;
      const bladeWidth = radius * (conifer ? TREE_FOLIAGE_DETAIL.pineNeedleWidth : TREE_FOLIAGE_DETAIL.broadLeafWidth) * (0.92 + 0.08 * Math.cos(leafIndex * 2.3 + crownIndex));
      const middle = base.map((component, axis) => component + direction[axis] * bladeLength * 0.52);
      const side = [-radialY, radialX, 0.08 * normalZ];
      const sideLength = Math.hypot(...side) || 1;
      for (let axis = 0; axis < 3; axis++) side[axis] /= sideLength;
      const left = middle.map((component, axis) => component + side[axis] * bladeWidth);
      const right = middle.map((component, axis) => component - side[axis] * bladeWidth);
      const tip = base.map((component, axis) => component + direction[axis] * bladeLength);
      const start = positions.length / 3;
      positions.push(...base, ...left, ...tip, ...right);
      indices.push(start, start + 1, start + 2, start, start + 2, start + 3);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.userData = { ...(geometry.userData || {}), bl3ndTreeFoliageDetail: { kind, leafCount: crowns.length * sprigsPerCrown, sprigsPerCrown, conifer } };
  return geometry;
}

/** Build a bounded Z-up silhouette. Per-part vertex welding is important because Three's flat IcosahedronGeometry is non-indexed. */
export function createTreeGeometry(THREE, value = 'pine') {
  if (!THREE?.BufferGeometry || !THREE?.CylinderGeometry || !THREE?.ConeGeometry || !THREE?.IcosahedronGeometry) {
    throw new TypeError('Tree geometry requires the Three.js geometry constructors.');
  }
  const kind = normalizeTreeKind(value);
  const definition = TREE_DEFAULTS[kind];
  const parts = [];
  const radial = TREE_GEOMETRY_BUDGET.maxRadialSegments;
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, definition.trunkHeight, radial, 1, false);
  trunk.rotateX(Math.PI / 2);
  trunk.translate(0, 0, definition.trunkHeight / 2);
  if (!applyTreeTrunkRootFlare(trunk, definition.trunkHeight)) {
    trunk.dispose?.();
    throw new Error('Tree trunk root shaping rejected invalid vertex data.');
  }

  if (kind === 'cluster') {
    const woodParts = [trunk, ...TREE_BRANCH_LAYOUTS.cluster.map(branch => createTreeBranchGeometry(THREE, branch))];
    // One combined wood component keeps both forked supports attached to the
    // central trunk while leaving room for the crown and foliage-detail meshes.
    parts.push(combineTreeGeometries(THREE, woodParts));
    const leader = TREE_CROWN_LAYOUTS.cluster[0];
    const leaderGeometry = new THREE.ConeGeometry(leader.radius, leader.height, radial, 1, false);
    leaderGeometry.rotateX(Math.PI / 2);
    leaderGeometry.translate(0, 0, leader.z);
    applyTreeCrownVariation(leaderGeometry, { center: [0, 0, leader.z], radius: leader.radius, height: leader.height, seed: 0.8, amplitude: 0.045 });
    parts.push(leaderGeometry);
    for (const crown of TREE_CROWN_LAYOUTS.cluster.slice(1)) {
      const geometry = new THREE.IcosahedronGeometry(crown.radius, 0);
      geometry.translate(crown.x, crown.y, crown.z);
      applyTreeCrownVariation(geometry, { center: [crown.x, crown.y, crown.z], radius: crown.radius, height: crown.radius * 2, seed: 1.1 + parts.length * 0.9, amplitude: 0.082 });
      parts.push(geometry);
    }
  } else if (kind === 'oak') {
    const woodParts = [trunk, ...TREE_BRANCH_LAYOUTS.oak.map(branch => createTreeBranchGeometry(THREE, branch))];
    // The two thin, three-sided branches add only 12 wood triangles; the
    // foliage cards are accounted for by the expanded total geometry budget.
    parts.push(combineTreeGeometries(THREE, woodParts));
    for (const crown of TREE_CROWN_LAYOUTS.oak) {
      const geometry = new THREE.IcosahedronGeometry(crown.radius, 0);
      geometry.translate(crown.x, crown.y, crown.z);
      applyTreeCrownVariation(geometry, { center: [crown.x, crown.y, crown.z], radius: crown.radius, height: crown.radius * 2, seed: 0.55 + parts.length * 0.93, amplitude: 0.082 });
      parts.push(geometry);
    }
  } else {
    parts.push(trunk);
    for (const crown of TREE_CROWN_LAYOUTS.pine) {
      const geometry = new THREE.ConeGeometry(crown.radius, crown.height, radial, 1, false);
      geometry.rotateX(Math.PI / 2);
      geometry.translate(0, 0, crown.z);
      applyTreeCrownVariation(geometry, { center: [0, 0, crown.z], radius: crown.radius, height: crown.height, seed: 0.65 + parts.length * 0.82, amplitude: 0.065 });
      parts.push(geometry);
    }
  }

  // One merged foliage-detail component keeps all needles/leaves part of the
  // editable tree mesh and inside the same scene, selection and wind budgets.
  parts.push(createTreeFoliageDetailGeometry(THREE, kind));

  const positions = [];
  const indices = [];
  let vertexOffset = 0;
  try {
    for (const part of parts) {
      const position = part.getAttribute('position');
      if (!position) throw new Error('A tree component has no position attribute.');
      const sourceIndex = part.getIndex();
      const sourceCount = sourceIndex ? sourceIndex.count : position.count;
      const welded = new Map();
      const localIndices = [];
      for (let index = 0; index < sourceCount; index++) {
        const sourceVertex = sourceIndex ? sourceIndex.getX(index) : index;
        const x = position.getX(sourceVertex), y = position.getY(sourceVertex), z = position.getZ(sourceVertex);
        const key = `${Math.round(x * 100000)},${Math.round(y * 100000)},${Math.round(z * 100000)}`;
        let localIndex = welded.get(key);
        if (localIndex === undefined) {
          localIndex = welded.size;
          welded.set(key, localIndex);
          positions.push(x, y, z);
        }
        localIndices.push(vertexOffset + localIndex);
      }
      indices.push(...localIndices);
      vertexOffset += welded.size;
    }
    const triangleCount = indices.length / 3;
    if (parts.length > TREE_GEOMETRY_BUDGET.maxComponents
      || vertexOffset > TREE_GEOMETRY_BUDGET.maxVertices
      || !Number.isInteger(triangleCount)
      || triangleCount > TREE_GEOMETRY_BUDGET.maxTriangles) {
      throw new Error(`Tree geometry exceeded its conservative budget (${vertexOffset} vertices, ${triangleCount} triangles).`);
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    geometry.userData = { ...(geometry.userData || {}), bl3ndTreeKind: kind, bl3ndTreeFoliageLeafCount: TREE_CROWN_LAYOUTS[kind].length * TREE_FOLIAGE_DETAIL.sprigsPerCrown };
    return geometry;
  } finally {
    for (const part of parts) part.dispose?.();
  }
}
