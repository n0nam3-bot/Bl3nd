import { sampleGroundHeightField } from './WaterShorelineFoam.js';
import { GROUND_COVER_WIND_LIMITS, normalizeGroundCoverWindStrength } from './GroundCoverWind.js';

export const GROUND_COVER_LIMITS = Object.freeze({
  minDensity: 0.25,
  maxDensity: 1.5,
  defaultDensity: 0.8,
  maxInstancesPerGround: 512,
  maxGrounds: 4,
  maxTotalInstances: 2048,
  minNormalZ: 0.42,
  surfaceOffset: 0.025
});

export const GROUND_COVER_STYLES = Object.freeze({
  meadow: Object.freeze({
    label: 'Meadow', height: 0.88, width: 0.92, minNormalZ: 0.58,
    bladeCount: 6, bladeWidth: 0.07, bladeLean: 0.19, bendExponent: 1.35, rootSpread: 0.052, sideCurl: 0.012,
    sectionHeights: Object.freeze([0, 0.28, 0.66, 1]),
    sectionWidths: Object.freeze([1, 0.84, 0.42, 0.012]),
    colors: Object.freeze([0x668d3b, 0x789d48, 0x4f7934, 0x87a951])
  }),
  alpine: Object.freeze({
    label: 'Alpine', height: 0.66, width: 0.78, minNormalZ: 0.46,
    bladeCount: 8, bladeWidth: 0.044, bladeLean: 0.10, bendExponent: 1.72, rootSpread: 0.03, sideCurl: 0.006,
    sectionHeights: Object.freeze([0, 0.34, 0.72, 1]),
    sectionWidths: Object.freeze([0.92, 0.74, 0.32, 0.006]),
    colors: Object.freeze([0x9ba66c, 0x7f965c, 0xb2ad75, 0x718b59])
  }),
  dry: Object.freeze({
    label: 'Dry Grass', height: 0.82, width: 0.9, minNormalZ: 0.4,
    bladeCount: 4, bladeWidth: 0.052, bladeLean: 0.30, bendExponent: 1.06, rootSpread: 0.068, sideCurl: 0.036,
    sectionHeights: Object.freeze([0, 0.20, 0.58, 1]),
    sectionWidths: Object.freeze([1, 0.62, 0.23, 0.003]),
    colors: Object.freeze([0xb29a5c, 0x96834d, 0xc3ad6d, 0x85784b])
  })
});

export const GROUND_COVER_DEFAULTS = Object.freeze({
  enabled: false,
  density: GROUND_COVER_LIMITS.defaultDensity,
  style: 'meadow',
  seed: 1,
  windStrength: GROUND_COVER_WIND_LIMITS.defaultStrength,
  accentsEnabled: true
});

export function normalizeGroundCoverSettings(value = {}) {
  const source = value && typeof value === 'object' ? value : {};
  const densityValue = source.density === null || source.density === undefined || source.density === ''
    ? NaN : Number(source.density);
  const density = Number.isFinite(densityValue) ? densityValue : GROUND_COVER_DEFAULTS.density;
  const seedValue = source.seed === null || source.seed === undefined || source.seed === '' ? NaN : Number(source.seed);
  const styleKey = String(source.style || '').trim().toLowerCase();
  return {
    enabled: typeof source.enabled === 'boolean' ? source.enabled : GROUND_COVER_DEFAULTS.enabled,
    density: Math.round(Math.min(GROUND_COVER_LIMITS.maxDensity, Math.max(GROUND_COVER_LIMITS.minDensity, density)) * 100) / 100,
    style: Object.prototype.hasOwnProperty.call(GROUND_COVER_STYLES, styleKey) ? styleKey : GROUND_COVER_DEFAULTS.style,
    seed: Number.isFinite(seedValue) ? (Math.trunc(seedValue) >>> 0) : GROUND_COVER_DEFAULTS.seed,
    windStrength: normalizeGroundCoverWindStrength(source.windStrength),
    accentsEnabled: typeof source.accentsEnabled === 'boolean' ? source.accentsEnabled : GROUND_COVER_DEFAULTS.accentsEnabled
  };
}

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

function sampleSlope(field, x, y, centerHeight) {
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

function tintHex(hex, amount) {
  const channels = [16, 8, 0].map(shift => (hex >> shift) & 255);
  return channels.reduce((result, channel, index) => {
    const factor = 1 + amount;
    const next = Math.max(0, Math.min(255, Math.round(channel * factor)));
    return result | (next << [16, 8, 0][index]);
  }, 0);
}

/**
 * Build a deterministic, terrain-conforming set of render-only instance poses.
 * The source Ground is sampled in local space; the viewport applies its world
 * transform and normal matrix. No mesh, Half-Edge data or scene object is added.
 */
export function generateGroundCoverLayout(field, options = {}, { maxInstances = GROUND_COVER_LIMITS.maxInstancesPerGround } = {}) {
  const settings = normalizeGroundCoverSettings(options);
  if (!settings.enabled || !field || !field.heights || field.width < 3 || field.height < 3
      || ![field.minX, field.maxX, field.minY, field.maxY, field.stepX, field.stepY].every(Number.isFinite)
      || field.maxX <= field.minX || field.maxY <= field.minY || field.stepX <= 0 || field.stepY <= 0) return [];
  const safeMaximum = Math.max(0, Math.min(GROUND_COVER_LIMITS.maxInstancesPerGround, Math.trunc(Number(maxInstances) || 0)));
  if (!safeMaximum) return [];
  const style = GROUND_COVER_STYLES[settings.style];
  const area = (field.maxX - field.minX) * (field.maxY - field.minY);
  const targetCount = Math.min(safeMaximum, Math.max(0, Math.round(area * settings.density * 0.8)));
  if (!targetCount) return [];
  const random = createRandom(settings.seed);
  const aspect = (field.maxX - field.minX) / Math.max(1e-6, field.maxY - field.minY);
  const columns = Math.max(1, Math.ceil(Math.sqrt(targetCount * aspect)));
  const rows = Math.max(1, Math.ceil(targetCount / columns));
  const cellWidth = (field.maxX - field.minX) / columns;
  const cellHeight = (field.maxY - field.minY) / rows;
  const minimumNormalZ = style.minNormalZ;
  const result = [];
  // Visit each grid cell at most once in a deterministic shuffled order. This
  // avoids accidental duplicate clumps when steep terrain rejects a sample.
  const cellOrder = Array.from({ length: columns * rows }, (_, index) => index);
  for (let index = cellOrder.length - 1; index > 0; index--) {
    const swap = Math.floor(random() * (index + 1));
    [cellOrder[index], cellOrder[swap]] = [cellOrder[swap], cellOrder[index]];
  }
  for (const cell of cellOrder) {
    if (result.length >= targetCount) break;
    const column = cell % columns;
    const row = Math.floor(cell / columns);
    const x = field.minX + (column + 0.18 + random() * 0.64) * cellWidth;
    const y = field.minY + (row + 0.18 + random() * 0.64) * cellHeight;
    const z = sampleGroundHeightField(field, x, y);
    if (!Number.isFinite(z)) continue;
    const normal = sampleSlope(field, x, y, z);
    if (!Number.isFinite(normal.z) || normal.z < minimumNormalZ) continue;
    const shade = (random() - 0.5) * 0.24;
    const color = style.colors[Math.floor(random() * style.colors.length)];
    result.push({
      index: result.length,
      x, y, z,
      nx: normal.x, ny: normal.y, nz: normal.z,
      yaw: random() * Math.PI * 2,
      widthScale: 0.74 + random() * 0.55,
      heightScale: style.height * (0.78 + random() * 0.48),
      color: tintHex(color, shade)
    });
  }
  return result;
}

/** Create the shared crossed-ribbon tuft used by the InstancedMesh renderer. */
export function createGroundCoverGeometry(THREE, styleValue = 'meadow') {
  if (!THREE?.BufferGeometry || !THREE?.Float32BufferAttribute) {
    throw new TypeError('A Three.js BufferGeometry implementation is required.');
  }
  const style = GROUND_COVER_STYLES[normalizeGroundCoverSettings({ style: styleValue }).style];
  const positions = [];
  const colors = [];
  const indices = [];
  const sections = style.sectionHeights;
  const widthFactors = style.sectionWidths;
  const bladeCount = style.bladeCount;
  for (let blade = 0; blade < bladeCount; blade++) {
    const angle = (blade / bladeCount) * Math.PI * 2;
    const directionX = Math.cos(angle), directionY = Math.sin(angle);
    const sideX = -directionY, sideY = directionX;
    const lean = style.bladeLean * (0.84 + 0.12 * (blade % 3));
    const height = 0.91 + 0.045 * (blade % 3);
    const width = style.bladeWidth * style.width * (0.88 + 0.07 * (blade % 3));
    const rootRadius = style.rootSpread * (0.78 + 0.16 * (blade % 3));
    const rootAngle = angle * 1.7 + 0.35;
    const rootX = Math.cos(rootAngle) * rootRadius;
    const rootY = Math.sin(rootAngle) * rootRadius;
    const first = positions.length / 3;
    for (let section = 0; section < sections.length; section++) {
      const t = sections[section];
      const bend = t ** style.bendExponent;
      const curl = Math.sin(t * Math.PI) * style.sideCurl * (0.82 + 0.08 * (blade % 3));
      const centerX = rootX + directionX * lean * bend + sideX * curl;
      const centerY = rootY + directionY * lean * bend + sideY * curl;
      const halfWidth = width * widthFactors[section] * 0.5;
      positions.push(
        centerX + sideX * halfWidth, centerY + sideY * halfWidth, height * t,
        centerX - sideX * halfWidth, centerY - sideY * halfWidth, height * t
      );
      // A subtle vertex-color ramp darkens the blade base and brightens the
      // tapered tip. Per-blade luminance variation keeps the shared tuft from
      // reading as a stack of identical flat ribbons without adding geometry.
      const bladeTone = 0.96 + (blade % 4) * 0.025;
      const heightTone = 0.66 + 0.34 * Math.pow(t, 0.78);
      const shade = heightTone * bladeTone;
      colors.push(
        shade * 1.015, shade * 1.015, shade * 1.015,
        shade * 0.975, shade * 0.975, shade * 0.975
      );
    }
    for (let band = 0; band < sections.length - 1; band++) {
      const lowerLeft = first + band * 2;
      const lowerRight = lowerLeft + 1;
      const upperLeft = lowerLeft + 2;
      const upperRight = upperLeft + 1;
      indices.push(lowerLeft, lowerRight, upperRight, lowerLeft, upperRight, upperLeft);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals?.();
  geometry.computeBoundingSphere?.();
  geometry.userData ||= {};
  geometry.userData.bl3ndRenderOnlyGroundCover = true;
  geometry.userData.bl3ndGroundCoverStyle = normalizeGroundCoverSettings({ style: styleValue }).style;
  geometry.userData.bl3ndGroundCoverColorRamp = 'root-to-tip';
  geometry.userData.bl3ndGroundCoverBladeCount = style.bladeCount;
  geometry.userData.bl3ndGroundCoverBudget = Object.freeze({
    vertices: positions.length / 3,
    triangles: indices.length / 3,
    maxVertices: 64,
    maxTriangles: 48
  });
  return geometry;
}
