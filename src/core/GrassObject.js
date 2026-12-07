export const GRASS_GEOMETRY_BUDGET = Object.freeze({
  blades: 10,
  vertices: 60,
  triangles: 40
});

export const GRASS_SCATTER_LIMITS = Object.freeze({
  minCount: 4,
  maxCount: 32,
  minRadius: 3,
  maxRadius: 48,
  minScale: 0.72,
  maxScale: 1.28
});

export const GRASS_SCATTER_DEFAULTS = Object.freeze({ count: 16, radius: 18, seed: 1 });

function createGrassRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function normalizeGrassScatterOptions(options = {}) {
  const source = options && typeof options === 'object' ? options : {};
  const count = Number(source.count);
  const radius = Number(source.radius);
  const seed = Number(source.seed);
  return {
    count: Number.isFinite(count)
      ? Math.min(GRASS_SCATTER_LIMITS.maxCount, Math.max(GRASS_SCATTER_LIMITS.minCount, Math.round(count)))
      : GRASS_SCATTER_DEFAULTS.count,
    radius: Number.isFinite(radius)
      ? Math.min(GRASS_SCATTER_LIMITS.maxRadius, Math.max(GRASS_SCATTER_LIMITS.minRadius, radius))
      : GRASS_SCATTER_DEFAULTS.radius,
    seed: Number.isFinite(seed) ? (Math.trunc(seed) >>> 0) : GRASS_SCATTER_DEFAULTS.seed
  };
}

/** Build a deterministic, evenly distributed layout of independently editable grass clumps. */
export function generateGrassScatterLayout(options = {}) {
  const settings = normalizeGrassScatterOptions(options);
  const random = createGrassRandom(settings.seed);
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));
  const result = [];
  for (let index = 0; index < settings.count; index++) {
    const fraction = (index + 0.5) / settings.count;
    const distance = settings.radius * Math.sqrt(fraction) * (0.92 + random() * 0.08);
    const angle = index * goldenAngle + (random() - 0.5) * 0.34;
    result.push({
      index,
      x: Math.cos(angle) * distance,
      y: Math.sin(angle) * distance,
      rotation: random() * Math.PI * 2,
      scale: GRASS_SCATTER_LIMITS.minScale + random() * (GRASS_SCATTER_LIMITS.maxScale - GRASS_SCATTER_LIMITS.minScale),
      seed: Math.floor(random() * 0xffffffff) >>> 0
    });
  }
  return result;
}

/**
 * Create a compact tuft from ten curved, tapered ribbon blades.
 * The result is regular indexed triangle geometry and stays within the
 * 60-vertex / 40-triangle per-object budget before Half-Edge conversion.
 */
export function createGrassGeometry(THREE, { seed = 1 } = {}) {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) {
    throw new TypeError('A Three.js BufferGeometry implementation is required.');
  }
  const random = createGrassRandom(Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1);
  const positions = [];
  const indices = [];
  const sections = [0, 0.58, 1];
  const widthFactors = [1, 0.52, 0.025];

  for (let blade = 0; blade < GRASS_GEOMETRY_BUDGET.blades; blade++) {
    const angle = (blade / GRASS_GEOMETRY_BUDGET.blades) * Math.PI * 2 + (random() - 0.5) * 0.28;
    const directionX = Math.cos(angle);
    const directionY = Math.sin(angle);
    const sideX = -directionY;
    const sideY = directionX;
    const height = 0.62 + random() * 0.43;
    const width = 0.075 + random() * 0.035;
    const rootRadius = 0.025 + random() * 0.12;
    const lean = 0.1 + random() * 0.24;
    const rootAngle = random() * Math.PI * 2;
    const rootX = Math.cos(rootAngle) * rootRadius;
    const rootY = Math.sin(rootAngle) * rootRadius;
    const firstVertex = positions.length / 3;

    for (let section = 0; section < sections.length; section++) {
      const t = sections[section];
      const bend = t ** 1.35;
      const centerX = rootX + directionX * lean * bend;
      const centerY = rootY + directionY * lean * bend;
      const centerZ = height * t;
      const halfWidth = width * widthFactors[section];
      positions.push(
        centerX + sideX * halfWidth, centerY + sideY * halfWidth, centerZ,
        centerX - sideX * halfWidth, centerY - sideY * halfWidth, centerZ
      );
    }

    for (let band = 0; band < 2; band++) {
      const lowerLeft = firstVertex + band * 2;
      const lowerRight = lowerLeft + 1;
      const upperLeft = lowerLeft + 2;
      const upperRight = lowerLeft + 3;
      indices.push(lowerLeft, lowerRight, upperRight, lowerLeft, upperRight, upperLeft);
    }
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals?.();
  geometry.userData.bl3ndSurfacePattern = 'foliage';
  geometry.userData.bl3ndGrassSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
  return geometry;
}

export function isGrassObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'grass';
}
