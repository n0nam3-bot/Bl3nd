import { sampleGroundHeightField } from './WaterShorelineFoam.js';
import { GROUND_COVER_STYLES, normalizeGroundCoverSettings } from './GroundCoverInstances.js';

export const GROUND_COVER_ACCENT_LIMITS = Object.freeze({
  maxPerGround: 64,
  maxFraction: 0.125,
  densityFactor: 0.04,
  surfaceOffset: 0.018,
  flowerMinimumNormalZ: 0.56,
  stoneMinimumNormalZ: 0.34,
  flowerHeight: 0.44,
  flowerWidth: 0.22,
  stoneRadius: 0.115
});

export const GROUND_COVER_ACCENT_PALETTES = Object.freeze({
  meadow: Object.freeze({
    flowers: Object.freeze([0xffe3a1, 0xfff0d2, 0xe6a9bc, 0xf6d7e1]),
    stones: Object.freeze([0x8b887f, 0xaaa397, 0x77766f, 0xb3aa9a])
  }),
  alpine: Object.freeze({
    flowers: Object.freeze([0xf4e9db, 0xe4c2d6, 0xd7e6d2]),
    stones: Object.freeze([0x898d88, 0xa5aaa2, 0x777f83, 0xb6b2a8])
  }),
  dry: Object.freeze({
    flowers: Object.freeze([0xe6a94c, 0xe8c26a, 0xd98250]),
    stones: Object.freeze([0x9a886c, 0xb3a080, 0x80745f, 0xc0ad8e])
  })
});

function createRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6D2B79F5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function sampleNormal(field, x, y, centerHeight) {
  const left = sampleGroundHeightField(field, x - field.stepX, y);
  const right = sampleGroundHeightField(field, x + field.stepX, y);
  const down = sampleGroundHeightField(field, x, y - field.stepY);
  const up = sampleGroundHeightField(field, x, y + field.stepY);
  const dx = Number.isFinite(left) && Number.isFinite(right)
    ? (right - left) / (2 * field.stepX)
    : Number.isFinite(right) ? (right - centerHeight) / field.stepX
      : Number.isFinite(left) ? (centerHeight - left) / field.stepX : 0;
  const dy = Number.isFinite(down) && Number.isFinite(up)
    ? (up - down) / (2 * field.stepY)
    : Number.isFinite(up) ? (up - centerHeight) / field.stepY
      : Number.isFinite(down) ? (centerHeight - down) / field.stepY : 0;
  const nx = -dx, ny = -dy, nz = 1;
  const length = Math.hypot(nx, ny, nz);
  return { x: nx / length, y: ny / length, z: nz / length };
}

/** Deterministic, terrain-conforming flower and pebble accents sharing the grass instance budget. */
export function generateGroundCoverAccentLayout(field, options = {}, { maxInstances = GROUND_COVER_ACCENT_LIMITS.maxPerGround } = {}) {
  const settings = normalizeGroundCoverSettings(options);
  if (!settings.enabled || !settings.accentsEnabled || !field?.heights || field.width < 3 || field.height < 3
      || ![field.minX, field.maxX, field.minY, field.maxY, field.stepX, field.stepY].every(Number.isFinite)
      || field.maxX <= field.minX || field.maxY <= field.minY || field.stepX <= 0 || field.stepY <= 0) return [];
  const safeMaximum = Math.max(0, Math.min(GROUND_COVER_ACCENT_LIMITS.maxPerGround, Math.trunc(Number(maxInstances) || 0)));
  if (!safeMaximum) return [];
  const area = (field.maxX - field.minX) * (field.maxY - field.minY);
  const targetCount = Math.min(safeMaximum, Math.max(0, Math.round(area * settings.density * GROUND_COVER_ACCENT_LIMITS.densityFactor)));
  if (!targetCount) return [];
  const palette = GROUND_COVER_ACCENT_PALETTES[settings.style];
  const random = createRandom((settings.seed ^ 0x9e3779b9) >>> 0);
  const aspect = (field.maxX - field.minX) / Math.max(1e-6, field.maxY - field.minY);
  const columns = Math.max(1, Math.ceil(Math.sqrt(targetCount * aspect)));
  const rows = Math.max(1, Math.ceil(targetCount / columns));
  const cellWidth = (field.maxX - field.minX) / columns;
  const cellHeight = (field.maxY - field.minY) / rows;
  const cellOrder = Array.from({ length: columns * rows }, (_, index) => index);
  for (let index = cellOrder.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [cellOrder[index], cellOrder[swap]] = [cellOrder[swap], cellOrder[index]];
  }
  const flowerShare = settings.style === 'meadow' ? 0.78 : settings.style === 'alpine' ? 0.62 : 0.38;
  const result = [];
  for (const cell of cellOrder) {
    if (result.length >= targetCount) break;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    const x = field.minX + (column + 0.2 + random() * 0.6) * cellWidth;
    const y = field.minY + (row + 0.2 + random() * 0.6) * cellHeight;
    const z = sampleGroundHeightField(field, x, y);
    if (!Number.isFinite(z)) continue;
    const normal = sampleNormal(field, x, y, z);
    const kind = random() < flowerShare ? 'flower' : 'stone';
    if (normal.z < (kind === 'flower' ? GROUND_COVER_ACCENT_LIMITS.flowerMinimumNormalZ : GROUND_COVER_ACCENT_LIMITS.stoneMinimumNormalZ)) continue;
    const colors = kind === 'flower' ? palette.flowers : palette.stones;
    result.push({
      index: result.length,
      kind,
      x, y, z,
      nx: normal.x, ny: normal.y, nz: normal.z,
      yaw: random() * Math.PI * 2,
      scale: kind === 'flower' ? 0.68 + random() * 0.52 : 0.72 + random() * 0.58,
      color: colors[Math.floor(random() * colors.length)]
    });
  }
  return result;
}

function pushVertex(positions, colors, point, color) {
  positions.push(point[0], point[1], point[2]);
  colors.push(color[0], color[1], color[2]);
}

function addTriangle(positions, colors, indices, points, shades) {
  const first = positions.length / 3;
  for (let index = 0; index < 3; index++) pushVertex(positions, colors, points[index], shades[index]);
  indices.push(first, first + 1, first + 2);
}

function hexLinear(THREE, hex) {
  const color = new THREE.Color(hex);
  return [color.r, color.g, color.b];
}

function createFlowerGeometry(THREE, style) {
  const positions = [], colors = [], indices = [];
  const stemColor = hexLinear(THREE, 0x557c3b);
  const leafColor = hexLinear(THREE, 0x6f9146);
  const petalHex = style === 'dry' ? 0xf0bd64 : style === 'alpine' ? 0xe9d8e4 : 0xf3e4b9;
  const petalColor = hexLinear(THREE, petalHex);
  const centerColor = hexLinear(THREE, 0xe7b84d);
  const stemSegments = 6;
  for (let segment = 0; segment < stemSegments; segment++) {
    const first = (segment / stemSegments) * Math.PI * 2;
    const second = ((segment + 1) / stemSegments) * Math.PI * 2;
    const lowerA = [Math.cos(first) * 0.012, Math.sin(first) * 0.012, 0];
    const lowerB = [Math.cos(second) * 0.012, Math.sin(second) * 0.012, 0];
    const upperA = [lowerA[0] * 0.75, lowerA[1] * 0.75, 0.31];
    const upperB = [lowerB[0] * 0.75, lowerB[1] * 0.75, 0.31];
    addTriangle(positions, colors, indices, [lowerA, lowerB, upperB], [stemColor, stemColor, stemColor]);
    addTriangle(positions, colors, indices, [lowerA, upperB, upperA], [stemColor, stemColor, stemColor]);
  }
  // Two small leaves angle away from the stalk below the flower head.
  for (const side of [-1, 1]) {
    addTriangle(positions, colors, indices, [
      [0, 0, 0.13], [side * 0.105, 0.018, 0.19], [side * 0.025, -0.006, 0.17]
    ], [stemColor, leafColor, leafColor]);
  }
  const petalCount = 5;
  const headZ = 0.326;
  for (let petal = 0; petal < petalCount; petal++) {
    const angle = petal / petalCount * Math.PI * 2;
    const dx = Math.cos(angle), dy = Math.sin(angle);
    const sx = -dy, sy = dx;
    const center = [dx * 0.052, dy * 0.052, headZ];
    const half = 0.024;
    const inner = [dx * 0.018, dy * 0.018, headZ + 0.004];
    const outerA = [center[0] + sx * half, center[1] + sy * half, headZ - 0.006];
    const outerB = [center[0] - sx * half, center[1] - sy * half, headZ - 0.006];
    const tip = [dx * 0.105, dy * 0.105, headZ + 0.008];
    addTriangle(positions, colors, indices, [inner, outerA, tip], [petalColor, petalColor, petalColor]);
    addTriangle(positions, colors, indices, [inner, tip, outerB], [petalColor, petalColor, petalColor]);
  }
  const center = [0, 0, headZ + 0.015];
  const centerRadius = 0.025;
  for (let segment = 0; segment < 8; segment++) {
    const first = segment / 8 * Math.PI * 2;
    const second = (segment + 1) / 8 * Math.PI * 2;
    addTriangle(positions, colors, indices, [
      center,
      [Math.cos(first) * centerRadius, Math.sin(first) * centerRadius, headZ + 0.015],
      [Math.cos(second) * centerRadius, Math.sin(second) * centerRadius, headZ + 0.015]
    ], [centerColor, centerColor, centerColor]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals?.();
  geometry.computeBoundingSphere?.();
  geometry.userData ||= {};
  geometry.userData.bl3ndRenderOnlyGroundCoverAccent = 'flower';
  return geometry;
}

function createStoneGeometry(THREE) {
  const geometry = new THREE.IcosahedronGeometry(0.5, 0);
  geometry.scale(1, 0.78, 0.42);
  geometry.computeVertexNormals?.();
  geometry.computeBoundingSphere?.();
  geometry.userData ||= {};
  geometry.userData.bl3ndRenderOnlyGroundCoverAccent = 'stone';
  return geometry;
}

/** Build one shared low-poly geometry for a non-editable ground-cover accent type. */
export function createGroundCoverAccentGeometry(THREE, kind = 'flower', style = 'meadow') {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute || !THREE?.MeshStandardMaterial) {
    throw new TypeError('A compatible Three.js geometry/material implementation is required.');
  }
  if (kind === 'stone') return createStoneGeometry(THREE);
  if (kind !== 'flower') throw new RangeError('Unsupported ground-cover accent type.');
  const normalizedStyle = normalizeGroundCoverSettings({ style }).style;
  return createFlowerGeometry(THREE, GROUND_COVER_STYLES[normalizedStyle] ? normalizedStyle : 'meadow');
}
