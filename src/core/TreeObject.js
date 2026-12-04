import { createEnvironmentMaterial } from './EnvironmentMaterials.js';

export const TREE_GEOMETRY_BUDGET = Object.freeze({
  maxComponents: 4,
  maxRadialSegments: 6,
  maxVertices: 192,
  maxTriangles: 96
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
    Object.freeze({ radius: 0.92, x: -0.42, y: 0.02, z: 2.62 }),
    Object.freeze({ radius: 0.92, x: 0.42, y: 0.02, z: 2.62 }),
    Object.freeze({ radius: 1.04, x: 0, y: 0.22, z: 2.95 })
  ])
});

export function normalizeTreeKind(value, fallback = 'pine') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, key)) return key;
  return Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, fallback) ? fallback : 'pine';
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
    createEnvironmentMaterial(THREE, 'bark', { color: bark, roughness, metalness }),
    createEnvironmentMaterial(THREE, 'foliage', { color: foliage, roughness, metalness, flatShading: true }),
    createEnvironmentMaterial(THREE, 'foliage', { color: lightenHex(foliage, 0.2), roughness: Math.max(0.5, roughness - 0.08), metalness, flatShading: true })
  ];
}

export function applyTreeMaterialGroups(geometry, positions, indices, value = 'pine') {
  const kind = normalizeTreeKind(value);
  const trunkHeight = TREE_DEFAULTS[kind].trunkHeight;
  const buckets = [[], [], []];
  const read = (array, index, axis) => Number(array[index * 3 + axis]) || 0;
  for (let index = 0; index + 2 < indices.length; index += 3) {
    const a = indices[index], b = indices[index + 1], c = indices[index + 2];
    const centerX = (read(positions, a, 0) + read(positions, b, 0) + read(positions, c, 0)) / 3;
    const centerY = (read(positions, a, 1) + read(positions, b, 1) + read(positions, c, 1)) / 3;
    const centerZ = (read(positions, a, 2) + read(positions, b, 2) + read(positions, c, 2)) / 3;
    const centerRadius = Math.hypot(centerX, centerY);
    // Bark follows the narrow trunk envelope, not a global height cutoff.
    // This keeps low cone/sphere crown faces green while preserving the wood core.
    const isTrunk = centerZ <= trunkHeight + 0.025 && centerRadius <= 0.235;
    let materialIndex = 0;
    if (!isTrunk) {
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
  parts.push(trunk);

  if (kind === 'pine') {
    for (const crown of TREE_CROWN_LAYOUTS.pine) {
      const geometry = new THREE.ConeGeometry(crown.radius, crown.height, radial, 1, false);
      geometry.rotateX(Math.PI / 2);
      geometry.translate(0, 0, crown.z);
      parts.push(geometry);
    }
  } else {
    for (const crown of TREE_CROWN_LAYOUTS[kind]) {
      const geometry = new THREE.IcosahedronGeometry(crown.radius, 0);
      geometry.translate(crown.x, crown.y, crown.z);
      parts.push(geometry);
    }
  }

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
    geometry.userData = { ...(geometry.userData || {}), bl3ndTreeKind: kind };
    return geometry;
  } finally {
    for (const part of parts) part.dispose?.();
  }
}
