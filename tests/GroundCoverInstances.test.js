import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GROUND_COVER_DEFAULTS,
  GROUND_COVER_LIMITS,
  GROUND_COVER_STYLES,
  normalizeGroundCoverSettings,
  generateGroundCoverLayout,
  createGroundCoverPatchCandidates,
  createGroundCoverGeometry
} from '../src/core/GroundCoverInstances.js';
import { buildGroundHeightField } from '../src/core/WaterShorelineFoam.js';
import { GROUND_COVER_WIND_LIMITS, computeGroundCoverWindAngle, normalizeGroundCoverWindStrength } from '../src/core/GroundCoverWind.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, viewportSource, mainSource, htmlSource, workerSource, modelIOSource, handoffSource, regressionSource, windSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/ui/Viewport.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../src/io/ModelIO.js'),
  read('../HANDOFF.md'),
  read('./BROWSER_REGRESSION.md'),
  read('../src/core/GroundCoverWind.js')
]);

function makeGrid({ size = 4, segments = 4, height = (x, y) => 0 } = {}) {
  const positions = [];
  for (let row = 0; row <= segments; row++) {
    for (let column = 0; column <= segments; column++) {
      const x = -size / 2 + size * column / segments;
      const y = -size / 2 + size * row / segments;
      positions.push([x, y, height(x, y)]);
    }
  }
  return { positions, field: buildGroundHeightField(positions) };
}

test('Ground cover settings default safely and clamp invalid styles, density and seeds', () => {
  assert.deepEqual(normalizeGroundCoverSettings(), { ...GROUND_COVER_DEFAULTS });
  assert.equal(normalizeGroundCoverSettings({ enabled: true, density: -20 }).density, GROUND_COVER_LIMITS.minDensity);
  assert.equal(normalizeGroundCoverSettings({ enabled: true, density: 20 }).density, GROUND_COVER_LIMITS.maxDensity);
  assert.equal(normalizeGroundCoverSettings({ style: 'unknown' }).style, 'meadow');
  assert.equal(normalizeGroundCoverSettings({ style: ' ALPINE ' }).style, 'alpine');
  assert.equal(normalizeGroundCoverSettings({ seed: -1 }).seed, 0xffffffff);
  assert.equal(normalizeGroundCoverSettings({ windStrength: -4 }).windStrength, 0);
  assert.equal(normalizeGroundCoverSettings({ windStrength: 5 }).windStrength, 1);
  assert.equal(GROUND_COVER_LIMITS.maxGrounds, 4);
  assert.equal(GROUND_COVER_LIMITS.maxTotalInstances, 2048);
  assert.equal(normalizeGroundCoverSettings({ density: NaN, seed: Infinity }).density, GROUND_COVER_DEFAULTS.density);
});

test('Ground cover layout is deterministic, unique by patch candidate cell and constrained to terrain bounds', () => {
  const { field } = makeGrid();
  const settings = { enabled: true, density: 0.8, style: 'meadow', seed: 0x1234abcd };
  const first = generateGroundCoverLayout(field, settings);
  assert.deepEqual(first, generateGroundCoverLayout(field, settings));
  assert.equal(first.length, 10);
  assert.ok(first.every(item => item.x >= field.minX && item.x <= field.maxX));
  assert.ok(first.every(item => item.y >= field.minY && item.y <= field.maxY));
  assert.ok(first.every(item => Number.isFinite(item.z) && item.nz > 0.58));
  const patchGrid = createGroundCoverPatchCandidates(first.length, 1, settings.seed);
  const occupied = new Set(first.map(item => {
    const column = Math.min(patchGrid.columns - 1, Math.floor((item.x - field.minX) / (field.maxX - field.minX) * patchGrid.columns));
    const row = Math.min(patchGrid.rows - 1, Math.floor((item.y - field.minY) / (field.maxY - field.minY) * patchGrid.rows));
    return `${column}:${row}`;
  }));
  assert.equal(occupied.size, first.length);
  assert.equal(new Set(patchGrid.candidates.map(item => item.index)).size, patchGrid.candidates.length);
  assert.notDeepEqual(first, generateGroundCoverLayout(field, { ...settings, seed: settings.seed + 1 }));
});

test('Ground cover forms repeatable natural growth patches within the existing instance cap', () => {
  const { field } = makeGrid({ size: 100, segments: 2 });
  const settings = { enabled: true, density: 1.5, style: 'meadow', seed: 99 };
  const layout = generateGroundCoverLayout(field, settings);
  assert.equal(layout.length, GROUND_COVER_LIMITS.maxInstancesPerGround);
  assert.deepEqual(layout, generateGroundCoverLayout(field, settings));
  assert.notDeepEqual(layout, generateGroundCoverLayout(field, { ...settings, seed: 100 }));
  const bins = new Array(64).fill(0);
  for (const item of layout) {
    const column = Math.min(7, Math.floor((item.x - field.minX) / (field.maxX - field.minX) * 8));
    const row = Math.min(7, Math.floor((item.y - field.minY) / (field.maxY - field.minY) * 8));
    bins[row * 8 + column]++;
  }
  const mean = layout.length / bins.length;
  const deviation = Math.sqrt(bins.reduce((sum, count) => sum + (count - mean) ** 2, 0) / bins.length);
  assert.ok(deviation / mean > 0.45, 'seeded growth patches should be measurably less uniform than a regular scatter');
  const candidates = createGroundCoverPatchCandidates(512, 1, settings.seed);
  assert.ok(candidates.candidates.length >= 512 * 2);
  assert.ok(candidates.candidates.length <= 1224);
  for (const aspect of [1 / 16, 1, 16]) {
    const bounded = createGroundCoverPatchCandidates(512, aspect, settings.seed);
    assert.ok(bounded.candidates.length <= 1224);
    assert.equal(new Set(bounded.candidates.map(item => item.index)).size, bounded.candidates.length);
  }
  assert.ok(candidates.candidates.every(item => Number.isFinite(item.score) && item.offsetX >= 0.16 && item.offsetX <= 0.84 && item.offsetY >= 0.16 && item.offsetY <= 0.84));
});

test('Ground cover respects steep-slope rejection, disabled state, malformed fields and the 512-instance hard cap', () => {
  const flat = makeGrid({ size: 100, segments: 2 });
  assert.deepEqual(generateGroundCoverLayout(flat.field, { enabled: false }), []);
  assert.deepEqual(generateGroundCoverLayout(null, { enabled: true }), []);
  const steep = makeGrid({ size: 4, segments: 4, height: x => x * 10 });
  assert.deepEqual(generateGroundCoverLayout(steep.field, { enabled: true, style: 'meadow', density: 1.5 }), []);
  const dense = generateGroundCoverLayout(flat.field, { enabled: true, density: 1.5, seed: 99 });
  assert.equal(dense.length, GROUND_COVER_LIMITS.maxInstancesPerGround);
  assert.ok(dense.every(item => item.nz >= GROUND_COVER_STYLES.meadow.minNormalZ));
  assert.deepEqual(generateGroundCoverLayout(flat.field, { enabled: true, density: 1.5 }, { maxInstances: 0 }), []);
});

test('Alpine and Dry styles use distinct terrain acceptance and deterministic foliage palettes', () => {
  assert.notDeepEqual(GROUND_COVER_STYLES.alpine.colors, GROUND_COVER_STYLES.meadow.colors);
  assert.notDeepEqual(GROUND_COVER_STYLES.dry.colors, GROUND_COVER_STYLES.meadow.colors);
  const gentle = makeGrid({ size: 4, segments: 4, height: (x, y) => x * 0.8 + y * 0.5 });
  const meadow = generateGroundCoverLayout(gentle.field, { enabled: true, style: 'meadow', density: 1, seed: 7 });
  const dry = generateGroundCoverLayout(gentle.field, { enabled: true, style: 'dry', density: 1, seed: 7 });
  assert.ok(meadow.length <= dry.length);
});

test('Ground cover geometry is bounded crossed ribbon foliage with finite indexed triangles', () => {
  class Float32BufferAttribute {
    constructor(array, itemSize) { this.array = Float32Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
  }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.userData = {}; }
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
    setIndex(index) { this.index = Array.isArray(index) ? Uint32Array.from(index) : index; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundsComputed = true; }
  }
  const geometry = createGroundCoverGeometry({ BufferGeometry, Float32BufferAttribute }, 'alpine');
  const positions = geometry.attributes.position.array;
  assert.equal(geometry.attributes.position.count, 64);
  assert.equal(geometry.index.length, 144);
  assert.ok([...positions].every(Number.isFinite));
  assert.equal(geometry.attributes.color.count, geometry.attributes.position.count);
  assert.ok([...geometry.attributes.color.array].every(value => Number.isFinite(value) && value >= 0.6 && value <= 1.06));
  assert.ok([...geometry.index].every(index => index >= 0 && index < geometry.attributes.position.count));
  assert.equal(geometry.userData.bl3ndRenderOnlyGroundCover, true);
  assert.equal(geometry.userData.bl3ndGroundCoverStyle, 'alpine');
  assert.equal(geometry.userData.bl3ndGroundCoverBladeCount, 8);
  assert.equal(geometry.userData.bl3ndGroundCoverColorRamp, 'root-to-tip');
  assert.deepEqual(geometry.userData.bl3ndGroundCoverBudget, { vertices: 64, triangles: 48, maxVertices: 64, maxTriangles: 48 });
  assert.equal(geometry.normalsComputed, true);
  assert.equal(geometry.boundsComputed, true);
});


test('Meadow, Alpine and Dry Ground Cover use distinct bounded tuft silhouettes', () => {
  class Float32BufferAttribute {
    constructor(array, itemSize) { this.array = Float32Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
  }
  class BufferGeometry {
    constructor() { this.attributes = {}; this.userData = {}; }
    setAttribute(name, attribute) { this.attributes[name] = attribute; }
    setIndex(index) { this.index = Array.isArray(index) ? Uint32Array.from(index) : index; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundsComputed = true; }
  }
  const THREE = { BufferGeometry, Float32BufferAttribute };
  const geometries = Object.fromEntries(['meadow', 'alpine', 'dry'].map(style => [style, createGroundCoverGeometry(THREE, style)]));
  assert.deepEqual(Object.fromEntries(Object.entries(geometries).map(([style, geometry]) => [style, geometry.userData.bl3ndGroundCoverBladeCount])), {
    meadow: 6, alpine: 8, dry: 4
  });
  assert.deepEqual(Object.fromEntries(Object.entries(geometries).map(([style, geometry]) => [style, geometry.attributes.position.count])), {
    meadow: 48, alpine: 64, dry: 32
  });
  assert.deepEqual(Object.fromEntries(Object.entries(geometries).map(([style, geometry]) => [style, geometry.index.length])), {
    meadow: 108, alpine: 144, dry: 72
  });
  for (const [style, geometry] of Object.entries(geometries)) {
    assert.equal(geometry.userData.bl3ndGroundCoverStyle, style);
    assert.ok(geometry.attributes.position.count <= 64);
    assert.ok(geometry.index.length / 3 <= 48);
    assert.ok([...geometry.attributes.position.array].every(Number.isFinite));
    assert.equal(geometry.attributes.color.count, geometry.attributes.position.count);
    assert.ok([...geometry.attributes.color.array].every(value => Number.isFinite(value) && value >= 0.6 && value <= 1.06));
    assert.equal(geometry.userData.bl3ndGroundCoverColorRamp, 'root-to-tip');
    assert.ok(geometry.attributes.color.array[0] < geometry.attributes.color.array[18], 'blade tip should be brighter than its root');
    assert.ok([...geometry.index].every(index => index >= 0 && index < geometry.attributes.position.count));
    assert.equal(geometry.normalsComputed, true);
    assert.equal(geometry.boundsComputed, true);
  }
  assert.notDeepEqual([...geometries.meadow.attributes.position.array], [...geometries.alpine.attributes.position.array]);
  assert.notDeepEqual([...geometries.alpine.attributes.position.array], [...geometries.dry.attributes.position.array]);
  assert.notDeepEqual([...geometries.meadow.attributes.position.array], [...geometries.dry.attributes.position.array]);
});

test('Ground cover is per-Ground persisted, duplicated, undoable, viewport-only and directly configurable', () => {
  assert.match(sceneSource, /setGroundCoverSettings\(settings = \{\}, ground = this\.activeObject\)/);
  assert.match(sceneSource, /groundCoverSettings: mesh\.userData\.bl3ndEnvironmentType === 'ground' \? normalizeGroundCoverSettings/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndGroundCoverSettings = normalizeGroundCoverSettings\(item\.groundCoverSettings\)/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndGroundCoverSettings = normalizeGroundCoverSettings\(source\.userData\.bl3ndGroundCoverSettings\)/);
  assert.match(mainSource, /commandBus\.register\('object\.set_ground_cover'/);
  assert.match(mainSource, /viewport\.invalidateGroundCoverRegistry\(\)/);
  assert.match(mainSource, /run\('object\.set_ground_cover'/);
  assert.match(htmlSource, /id="ground-cover-enabled"/);
  assert.match(htmlSource, /id="ground-cover-style"/);
  assert.match(htmlSource, /id="ground-cover-density"/);
  assert.match(htmlSource, /<summary>Instanced Ground Cover<\/summary>/);
  assert.match(viewportSource, /new THREE\.InstancedMesh/);
  const groundCoverResourcesSource = viewportSource.slice(
    viewportSource.indexOf('getGroundCoverResources(style)'),
    viewportSource.indexOf('getGroundCoverAccentResources(style, kind)')
  );
  assert.match(groundCoverResourcesSource, /vertexColors: true/);
  assert.match(viewportSource, /instances\.raycast = \(\) => \{\}/);
  assert.match(viewportSource, /refreshGroundCoverRegistry\((?:performance\.now\(\)|now)\)/);
  assert.match(viewportSource, /terrainHash/);
  assert.match(viewportSource, /maxTotalInstances - totalInstances/);
  assert.match(viewportSource, /record\.mesh\.dispose\?\.\(\)/);
  assert.match(viewportSource, /this\.scene\.add\(instances\)/);
  assert.match(viewportSource, /Float32Array\.from\(instances\.instanceMatrix\.array\)/);
  assert.match(viewportSource, /updateAnimatedGroundCoverWind\((?:performance\.now\(\)|now)\)/);
  assert.match(viewportSource, /mesh\.instanceMatrix\.array\.set\(record\.baseMatrices\)/);
  assert.match(mainSource, /ground-cover-wind/);
  assert.match(htmlSource, /id="ground-cover-wind"/);
  assert.match(htmlSource, /Breeze Strength/);
  assert.match(workerSource, /GroundCoverWind\.js/);
  assert.match(windSource, /GROUND_COVER_WIND_LIMITS/);
  assert.match(modelIOSource, /const group=this\.document\.content/);
  assert.match(workerSource, /GroundCoverInstances\.js/);
  assert.match(handoffSource, /v0\.1\.258 — Animated GPU-Instanced Ground Cover/);
  assert.match(regressionSource, /v0\.1\.257 — GPU-Instanced Ground Cover/);
  assert.match(handoffSource, /v0\.1\.260 — Distinct Ground Cover Tuft Silhouettes/);
  assert.match(regressionSource, /v0\.1\.260 — Distinct Ground Cover Tuft Silhouettes/);
  assert.match(handoffSource, /v0\.1\.261 — Ground Cover Blade Color Variation/);
  assert.match(regressionSource, /v0\.1\.261 — Ground Cover Blade Color Variation/);
  assert.match(handoffSource, /v0\.1\.262 — Natural Ground Cover Growth Patches/);
  assert.match(regressionSource, /v0\.1\.262 — Natural Ground Cover Growth Patches/);
  assert.match(htmlSource, /APP_RELEASE = '0\.1\.282'/);
  assert.match(workerSource, /0\.1\.282/);
});
