const TEXTURE_SIZE = 128;
const TEXTURE_PATTERNS = new Set([
  'soil', 'grass', 'sand', 'concrete', 'asphalt', 'snow', 'water',
  'masonry', 'wood', 'stone', 'bark', 'foliage'
]);
const textureCache = new WeakMap();


export function normalizeEnvironmentTextureScale(value, fallback = 1) {
  const candidate = Number(value);
  const defaultValue = Number.isFinite(Number(fallback)) ? Number(fallback) : 1;
  const normalized = Number.isFinite(candidate) ? candidate : defaultValue;
  return Math.round(Math.min(8, Math.max(0.25, normalized)) * 100) / 100;
}

export function normalizeEnvironmentPattern(value, fallback = 'soil') {
  const key = String(value || '').trim().toLowerCase();
  if (key === 'neutral') return 'soil';
  if (TEXTURE_PATTERNS.has(key)) return key;
  return TEXTURE_PATTERNS.has(fallback) ? fallback : 'soil';
}

function hash(x, y, salt = 0) {
  let value = (Math.imul((x | 0) ^ (salt * 374761393), 668265263)
    + Math.imul((y | 0) ^ (salt * 1274126177), 2246822519)) | 0;
  value = Math.imul(value ^ (value >>> 13), 1274126177);
  return ((value ^ (value >>> 16)) >>> 0) / 4294967295;
}

function tileNoise(u, v, cells, salt) {
  const gx = u * cells, gy = v * cells;
  const x0 = Math.floor(gx), y0 = Math.floor(gy);
  const tx = gx - x0, ty = gy - y0;
  const smooth = value => value * value * (3 - 2 * value);
  const sx = smooth(tx), sy = smooth(ty);
  const wrap = value => ((value % cells) + cells) % cells;
  const a = hash(wrap(x0), wrap(y0), salt);
  const b = hash(wrap(x0 + 1), wrap(y0), salt);
  const c = hash(wrap(x0), wrap(y0 + 1), salt);
  const d = hash(wrap(x0 + 1), wrap(y0 + 1), salt);
  const top = a + (b - a) * sx;
  const bottom = c + (d - c) * sx;
  return top + (bottom - top) * sy;
}

function samplePattern(pattern, x, y, size) {
  const u = x / size, v = y / size;
  const n = tileNoise(u, v, 32, 13);
  const coarse = tileNoise(u, v, 8, 29);
  const fine = tileNoise(u, v, 24, 47);
  const tau = Math.PI * 2;
  let height = 0.45, tone = 0.82, rough = 0.88;
  switch (pattern) {
    case 'grass': {
      const blade = Math.pow(Math.max(0, Math.sin(tau * (u * 13 + Math.sin(v * tau * 3) * 0.11))), 12);
      const clump = Math.max(0, Math.sin(tau * (u * 5 + v * 3.25))) * 0.5 + 0.5;
      height = 0.32 + coarse * 0.17 + blade * 0.24 + clump * 0.1;
      tone = 0.68 + coarse * 0.17 + blade * 0.34 + (fine - 0.5) * 0.12;
      rough = 0.88 + fine * 0.12;
      break;
    }
    case 'sand': {
      const ripple = Math.sin(tau * (v * 7 + Math.sin(u * tau * 2) * 0.035));
      height = 0.36 + ripple * 0.09 + fine * 0.18;
      tone = 0.79 + ripple * 0.06 + n * 0.2;
      rough = 0.86 + fine * 0.12;
      break;
    }
    case 'concrete': {
      const mottling = Math.sin(tau * u * 5) * Math.sin(tau * v * 4);
      const crack = Math.abs(Math.sin(tau * (u * 3.1 + v * 1.7) + coarse * 0.55)) < 0.018 ? 0.22 : 0;
      height = 0.43 + coarse * 0.22 + mottling * 0.035 - crack;
      tone = 0.82 + (coarse - 0.5) * 0.19 + (fine - 0.5) * 0.12 - crack * 0.6;
      rough = 0.78 + fine * 0.18;
      break;
    }
    case 'asphalt': {
      const aggregate = fine > 0.78 ? (fine - 0.78) * 1.3 : 0;
      height = 0.25 + coarse * 0.22 + aggregate * 0.75;
      tone = 0.63 + coarse * 0.1 + aggregate * 0.28;
      rough = 0.88 + fine * 0.1;
      break;
    }
    case 'snow': {
      const crystal = fine > 0.92 ? (fine - 0.92) * 3.2 : 0;
      height = 0.43 + coarse * 0.08 + crystal * 0.2;
      tone = 0.88 + coarse * 0.06 + crystal * 0.08;
      rough = 0.68 + fine * 0.18;
      break;
    }
    case 'water': {
      const waveA = Math.sin(tau * (v * 5 + Math.sin(u * tau * 2) * 0.055));
      const waveB = Math.sin(tau * (u * 3 - v * 2.2));
      height = 0.5 + waveA * 0.16 + waveB * 0.045 + fine * 0.025;
      tone = 0.92 + waveA * 0.045 + waveB * 0.018;
      rough = 0.44 + waveA * 0.08 + fine * 0.035;
      break;
    }
    case 'masonry': {
      const rows = 8, columns = 6;
      const row = Math.floor(v * rows);
      const offset = row % 2 ? 0.5 / columns : 0;
      const brickU = ((u + offset) * columns) % 1;
      const brickV = (v * rows) % 1;
      const mortar = brickU < 0.035 || brickU > 0.965 || brickV < 0.045 || brickV > 0.955;
      height = (mortar ? 0.2 : 0.48) + coarse * 0.12;
      tone = (mortar ? 0.59 : 0.84) + (coarse - 0.5) * 0.12;
      rough = 0.85 + fine * 0.12;
      break;
    }
    case 'wood': {
      const grain = Math.sin(tau * (v * 18 + Math.sin(u * tau * 2) * 0.035 + coarse * 0.02));
      const knot = Math.max(0, 1 - Math.abs(Math.sin(tau * (u * 2.2 + 0.08 * Math.sin(v * tau)))) * 16);
      height = 0.4 + grain * 0.065 + knot * 0.15 + fine * 0.045;
      tone = 0.82 + grain * 0.11 + (coarse - 0.5) * 0.09 - knot * 0.08;
      rough = 0.74 + fine * 0.18;
      break;
    }
    case 'stone': {
      const strata = Math.sin(tau * (v * 9 + Math.sin(u * tau * 3) * 0.025));
      height = 0.4 + strata * 0.065 + coarse * 0.16;
      tone = 0.8 + strata * 0.05 + (coarse - 0.5) * 0.18;
      rough = 0.82 + fine * 0.15;
      break;
    }
    case 'bark': {
      const groove = Math.pow(Math.max(0, Math.cos(tau * (u * 9 + Math.sin(v * tau * 2) * 0.025))), 9);
      const knots = Math.max(0, 1 - Math.abs(Math.sin(tau * (u * 2.7 + v * 0.42))) * 20);
      height = 0.34 + groove * 0.2 + knots * 0.12 + coarse * 0.08;
      tone = 0.79 + groove * 0.1 + (coarse - 0.5) * 0.18 - knots * 0.08;
      rough = 0.88 + fine * 0.1;
      break;
    }
    case 'foliage': {
      const cell = tileNoise(u, v, 12, 83);
      const leaf = Math.pow(Math.max(0, Math.sin(tau * (u * 8 + v * 5 + cell * 0.3))), 6);
      height = 0.36 + cell * 0.2 + leaf * 0.13 + fine * 0.06;
      tone = 0.78 + cell * 0.15 + leaf * 0.12 + (fine - 0.5) * 0.08;
      rough = 0.8 + fine * 0.18;
      break;
    }
    default: {
      const soil = Math.sin(tau * (u * 4 + v * 3)) * 0.04;
      height = 0.35 + coarse * 0.2 + fine * 0.08;
      tone = 0.77 + soil + (coarse - 0.5) * 0.18;
      rough = 0.88 + fine * 0.1;
    }
  }
  return {
    height: Math.max(0, Math.min(1, height)),
    tone: Math.max(0.48, Math.min(1, tone)),
    roughness: Math.max(0, Math.min(1, rough))
  };
}

export function buildEnvironmentTexturePixels(patternValue, size = TEXTURE_SIZE) {
  const pattern = normalizeEnvironmentPattern(patternValue);
  const side = Math.max(16, Math.min(256, Math.floor(Number(size) || TEXTURE_SIZE)));
  const color = new Uint8Array(side * side * 4);
  const height = new Float32Array(side * side);
  const roughness = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const index = y * side + x;
      const sample = samplePattern(pattern, x, y, side);
      const tone = Math.round(sample.tone * 255);
      const rough = Math.round(sample.roughness * 255);
      color.set([tone, tone, tone, 255], index * 4);
      roughness.set([rough, rough, rough, 255], index * 4);
      height[index] = sample.height;
    }
  }
  const normal = new Uint8Array(side * side * 4);
  for (let y = 0; y < side; y++) {
    for (let x = 0; x < side; x++) {
      const index = y * side + x;
      const left = height[y * side + ((x - 1 + side) % side)];
      const right = height[y * side + ((x + 1) % side)];
      const down = height[((y - 1 + side) % side) * side + x];
      const up = height[((y + 1) % side) * side + x];
      const nx = -(right - left) * 1.6;
      const ny = -(up - down) * 1.6;
      const length = Math.hypot(nx, ny, 1) || 1;
      normal.set([
        Math.round((nx / length * 0.5 + 0.5) * 255),
        Math.round((ny / length * 0.5 + 0.5) * 255),
        Math.round((1 / length * 0.5 + 0.5) * 255), 255
      ], index * 4);
    }
  }
  return { pattern, size: side, color, normal, roughness };
}

/** Assign repeatable UVs for environment surfaces and the low-poly tree maps. */
export function applyEnvironmentUVs(THREE, geometry, positions, { pattern = 'soil', kind = 'surface', scale = 1 } = {}) {
  const values = positions?.array || positions;
  if (!THREE?.Float32BufferAttribute || !geometry?.setAttribute || !values || values.length % 3 !== 0) return false;
  const uvs = new Float32Array(values.length / 3 * 2);
  const uvScale = normalizeEnvironmentTextureScale(scale);
  for (let index = 0; index < values.length / 3; index++) {
    const x = Number(values[index * 3]) || 0;
    const y = Number(values[index * 3 + 1]) || 0;
    const z = Number(values[index * 3 + 2]) || 0;
    let u, v;
    if (kind === 'tree') {
      const radius = Math.hypot(x, y);
      if (pattern === 'bark' && radius < 0.34) {
        u = Math.atan2(y, x) / (Math.PI * 2) + 0.5;
        v = z / 1.25;
      } else {
        const length = Math.hypot(x, y, z) || 1;
        u = Math.atan2(y, x) / (Math.PI * 2) + 0.5;
        v = 0.5 - Math.asin(Math.max(-1, Math.min(1, z / length))) / Math.PI;
      }
    } else if (['soil', 'grass', 'sand', 'concrete', 'asphalt', 'snow', 'water'].includes(pattern)) {
      u = x / 4;
      v = y / 4;
    } else {
      u = (x + y) / 2.2;
      v = z / 2.2;
    }
    uvs[index * 2] = u * uvScale;
    uvs[index * 2 + 1] = v * uvScale;
  }
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  return true;
}

function makeTexture(THREE, data, colorSpace = null) {
  const texture = new THREE.DataTexture(data, TEXTURE_SIZE, TEXTURE_SIZE, THREE.RGBAFormat);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter || THREE.LinearFilter;
  texture.generateMipmaps = true;
  if (colorSpace) texture.colorSpace = colorSpace;
  texture.needsUpdate = true;
  return texture;
}

export function getEnvironmentTextureSet(THREE, patternValue) {
  const pattern = normalizeEnvironmentPattern(patternValue);
  let cache = textureCache.get(THREE);
  if (!cache) { cache = new Map(); textureCache.set(THREE, cache); }
  if (cache.has(pattern)) return cache.get(pattern);
  const pixels = buildEnvironmentTexturePixels(pattern);
  const set = {
    map: makeTexture(THREE, pixels.color, THREE.SRGBColorSpace),
    normalMap: makeTexture(THREE, pixels.normal),
    roughnessMap: makeTexture(THREE, pixels.roughness)
  };
  cache.set(pattern, set);
  return set;
}

export function applyEnvironmentTextureSet(THREE, material, patternValue) {
  const set = getEnvironmentTextureSet(THREE, patternValue);
  const targets = Array.isArray(material) ? material : [material];
  for (const target of targets) {
    if (!target) continue;
    target.map = set.map;
    target.normalMap = set.normalMap;
    target.roughnessMap = set.roughnessMap;
    target.needsUpdate = true;
  }
  return set;
}

export function createEnvironmentMaterial(THREE, pattern, settings = {}) {
  const textures = getEnvironmentTextureSet(THREE, pattern);
  const material = new THREE.MeshStandardMaterial({
    color: settings.color ?? 0xffffff,
    roughness: settings.roughness ?? 0.88,
    metalness: settings.metalness ?? 0,
    map: textures.map,
    normalMap: textures.normalMap,
    roughnessMap: textures.roughnessMap,
    vertexColors: settings.vertexColors === true,
    flatShading: settings.flatShading ?? true,
    side: THREE.DoubleSide
  });
  const detailStrength = Math.min(2, Math.max(0, Number.isFinite(Number(settings.detailStrength)) ? Number(settings.detailStrength) : 1));
  material.normalScale?.set?.(detailStrength, detailStrength);
  return material;
}
