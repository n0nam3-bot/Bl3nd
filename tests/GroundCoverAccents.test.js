import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { buildGroundHeightField } from '../src/core/WaterShorelineFoam.js';
import { normalizeGroundCoverSettings, GROUND_COVER_DEFAULTS, GROUND_COVER_LIMITS } from '../src/core/GroundCoverInstances.js';
import {
  GROUND_COVER_ACCENT_LIMITS,
  GROUND_COVER_ACCENT_PALETTES,
  generateGroundCoverAccentLayout,
  createGroundCoverAccentGeometry
} from '../src/core/GroundCoverAccents.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const accentSource = await read('../src/core/GroundCoverAccents.js');
const [viewportSource, sceneSource, mainSource, htmlSource, workerSource, handoffSource, browserSource] = await Promise.all([
  read('../src/ui/Viewport.js'), read('../src/core/SceneDocument.js'), read('../src/main.js'),
  read('../index.html'), read('../sw.js'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md')
]);

function makeField({ size = 20, segments = 16, height = () => 0 } = {}) {
  const positions = [];
  for (let row = 0; row <= segments; row++) {
    for (let column = 0; column <= segments; column++) {
      const x = -size / 2 + size * column / segments;
      const y = -size / 2 + size * row / segments;
      positions.push([x, y, height(x, y)]);
    }
  }
  return buildGroundHeightField(positions);
}

function mockThree() {
  class Float32BufferAttribute {
    constructor(array, itemSize) { this.array = Float32Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
  }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.userData = {}; }
    setAttribute(name, value) { this.attributes[name] = value; }
    setIndex(value) { this.index = Array.isArray(value) ? Uint32Array.from(value) : value; }
    computeVertexNormals() { this.normals = true; }
    computeBoundingSphere() { this.bounds = true; }
    scale(x, y, z) { this.scaled = [x, y, z]; }
  }
  class IcosahedronGeometry extends BufferGeometry {}
  class MeshStandardMaterial { constructor(options) { this.options = options; } }
  class Color {
    constructor(hex = 0xffffff) { this.r = ((hex >> 16) & 255) / 255; this.g = ((hex >> 8) & 255) / 255; this.b = (hex & 255) / 255; }
  }
  return { BufferGeometry, Float32BufferAttribute, IcosahedronGeometry, MeshStandardMaterial, Color };
}

test('ground-cover accent settings default on with legacy-safe validation', () => {
  assert.equal(GROUND_COVER_DEFAULTS.accentsEnabled, true);
  assert.equal(normalizeGroundCoverSettings({}).accentsEnabled, true);
  assert.equal(normalizeGroundCoverSettings({ accentsEnabled: false }).accentsEnabled, false);
  assert.equal(normalizeGroundCoverSettings({ accentsEnabled: 'false' }).accentsEnabled, true);
  assert.equal(normalizeGroundCoverSettings({ enabled: true, accentsEnabled: false }).enabled, true);
});

test('flower and stone accents use deterministic, distinct seeded placement and terrain bounds', () => {
  const field = makeField();
  const settings = { enabled: true, accentsEnabled: true, density: 0.8, style: 'meadow', seed: 77 };
  const layout = generateGroundCoverAccentLayout(field, settings);
  assert.ok(layout.length > 0);
  assert.deepEqual(layout, generateGroundCoverAccentLayout(field, settings));
  assert.notDeepEqual(layout, generateGroundCoverAccentLayout(field, { ...settings, seed: 78 }));
  assert.ok(layout.every(item => ['flower', 'stone'].includes(item.kind)));
  assert.ok(layout.every(item => item.x >= field.minX && item.x <= field.maxX && item.y >= field.minY && item.y <= field.maxY));
  assert.ok(layout.every(item => [item.x, item.y, item.z, item.nx, item.ny, item.nz, item.yaw, item.scale].every(Number.isFinite)));
  assert.ok(layout.some(item => item.kind === 'flower'));
  assert.ok(layout.some(item => item.kind === 'stone'));
  assert.ok(layout.every(item => item.nz >= (item.kind === 'flower' ? GROUND_COVER_ACCENT_LIMITS.flowerMinimumNormalZ : GROUND_COVER_ACCENT_LIMITS.stoneMinimumNormalZ)));
});

test('accents respect the shared per-Ground instance reserve and global total limits', () => {
  const field = makeField({ size: 250, segments: 16 });
  const accents = generateGroundCoverAccentLayout(field, { enabled: true, density: 1.5, style: 'meadow' });
  assert.equal(accents.length, GROUND_COVER_ACCENT_LIMITS.maxPerGround);
  const reserved = generateGroundCoverAccentLayout(field, { enabled: true, density: 1.5 }, { maxInstances: 8 });
  assert.equal(reserved.length, 8);
  assert.deepEqual(generateGroundCoverAccentLayout(field, { enabled: false }), []);
  assert.deepEqual(generateGroundCoverAccentLayout(field, { enabled: true, accentsEnabled: false }), []);
  assert.deepEqual(generateGroundCoverAccentLayout(field, { enabled: true }, { maxInstances: 0 }), []);
  assert.equal(GROUND_COVER_LIMITS.maxTotalInstances, 2048);
});

test('flower and stone accents follow deterministic growth patches without exceeding their reserve', () => {
  const field = makeField({ size: 250, segments: 16 });
  const settings = { enabled: true, density: 1.5, style: 'meadow', seed: 99 };
  const first = generateGroundCoverAccentLayout(field, settings);
  assert.equal(first.length, GROUND_COVER_ACCENT_LIMITS.maxPerGround);
  assert.deepEqual(first, generateGroundCoverAccentLayout(field, settings));
  const bins = new Array(64).fill(0);
  for (const item of first) {
    const column = Math.min(7, Math.floor((item.x - field.minX) / (field.maxX - field.minX) * 8));
    const row = Math.min(7, Math.floor((item.y - field.minY) / (field.maxY - field.minY) * 8));
    bins[row * 8 + column]++;
  }
  const mean = first.length / bins.length;
  const deviation = Math.sqrt(bins.reduce((sum, count) => sum + (count - mean) ** 2, 0) / bins.length);
  assert.ok(deviation / mean > 0.55, 'accent placement should show deterministic local patches and open gaps');
  assert.notDeepEqual(first, generateGroundCoverAccentLayout(field, { ...settings, seed: 100 }));
});

test('style-specific accents provide distinct flower and stone palettes', () => {
  for (const style of ['meadow', 'alpine', 'dry']) {
    assert.ok(GROUND_COVER_ACCENT_PALETTES[style].flowers.length >= 3);
    assert.ok(GROUND_COVER_ACCENT_PALETTES[style].stones.length >= 3);
  }
  assert.notDeepEqual(GROUND_COVER_ACCENT_PALETTES.meadow.flowers, GROUND_COVER_ACCENT_PALETTES.alpine.flowers);
  assert.notDeepEqual(GROUND_COVER_ACCENT_PALETTES.alpine.stones, GROUND_COVER_ACCENT_PALETTES.dry.stones);
});

test('steep terrain and malformed fields do not create flower or stone accents', () => {
  const steep = makeField({ height: x => x * 8 });
  assert.deepEqual(generateGroundCoverAccentLayout(steep, { enabled: true, density: 1.5 }), []);
  assert.deepEqual(generateGroundCoverAccentLayout(null, { enabled: true }), []);
  assert.deepEqual(generateGroundCoverAccentLayout({ width: 2, height: 2 }, { enabled: true }), []);
});

test('flower geometry contains finite colored triangles and stones use a bounded faceted mesh', () => {
  const THREE = mockThree();
  const flower = createGroundCoverAccentGeometry(THREE, 'flower', 'alpine');
  assert.ok(flower.attributes.position.count > 40);
  assert.equal(flower.attributes.color.count, flower.attributes.position.count);
  assert.equal(flower.index.length % 3, 0);
  assert.ok([...flower.attributes.position.array, ...flower.attributes.color.array].every(Number.isFinite));
  assert.equal(flower.userData.bl3ndRenderOnlyGroundCoverAccent, 'flower');
  const stone = createGroundCoverAccentGeometry(THREE, 'stone', 'dry');
  assert.deepEqual(stone.scaled, [1, 0.78, 0.42]);
  assert.equal(stone.userData.bl3ndRenderOnlyGroundCoverAccent, 'stone');
  assert.throws(() => createGroundCoverAccentGeometry(THREE, 'tree', 'meadow'), /Unsupported/);
});

test('accent controls persist per Ground and viewport accents remain non-pickable and render-only', () => {
  assert.match(sceneSource, /groundCoverSettings: mesh\.userData\.bl3ndEnvironmentType === 'ground' \? normalizeGroundCoverSettings/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndGroundCoverSettings = normalizeGroundCoverSettings\(source\.userData\.bl3ndGroundCoverSettings\)/);
  assert.match(sceneSource, /ground\.userData\.bl3ndGroundCoverSettings = next/);
  assert.match(mainSource, /ground-cover-accents-enabled/);
  assert.match(mainSource, /accentsEnabled: event\.target\.checked/);
  assert.match(htmlSource, /Wildflower &amp; Stone Accents/);
  assert.match(viewportSource, /generateGroundCoverAccentLayout/);
  assert.match(viewportSource, /getGroundCoverAccentResources/);
  assert.match(viewportSource, /accentMesh\.raycast = \(\) => \{\}/);
  assert.match(viewportSource, /accentMesh\.setColorAt\(accentPlaced, instanceColor\)/);
  assert.match(viewportSource, /record\.accentMeshes/);
  assert.match(viewportSource, /GROUND_COVER_ACCENT_LIMITS\.maxFraction/);
  assert.match(workerSource, /GroundCoverAccents\.js/);
  assert.match(accentSource, /createGroundCoverPatchCandidates/);
  assert.match(handoffSource, /v0\.1\.259 — Ground Cover Flowers and Stone Accents/);
  assert.match(browserSource, /v0\.1\.259 — Ground Cover Flowers and Stone Accents/);
  assert.match(handoffSource, /v0\.1\.262 — Natural Ground Cover Growth Patches/);
  assert.match(browserSource, /v0\.1\.262 — Natural Ground Cover Growth Patches/);
});
