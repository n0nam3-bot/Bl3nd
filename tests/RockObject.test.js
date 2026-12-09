import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  ROCK_DEFAULTS,
  ROCK_GEOMETRY_BUDGET,
  ROCK_SCATTER_LIMITS,
  ROCK_SCATTER_DEFAULTS,
  ROCK_PALETTE,
  normalizeRockKind,
  normalizeRockScatterOptions,
  generateRockScatterLayout,
  createRockGeometry,
  rockMaterialColor,
  isRockObject
} from '../src/core/RockObject.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, htmlSource, workerSource, handoffSource, materialSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../HANDOFF.md'),
  read('../src/core/EnvironmentMaterials.js')
]);

class Attribute {
  constructor(array, itemSize = 3) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; }
}
class Geometry {
  constructor() { this.attributes = {}; this.userData = {}; }
  setAttribute(name, value) { this.attributes[name] = value; }
  setIndex(value) { this.index = value; }
  computeVertexNormals() { this.normalsComputed = true; }
  getAttribute(name) { return this.attributes[name] || null; }
}
const THREE = { BufferGeometry: Geometry, Float32BufferAttribute: Attribute };

test('rock catalogue exposes bounded Boulder, Slab and Pebble profiles', () => {
  assert.deepEqual(Object.keys(ROCK_DEFAULTS), ['boulder', 'slab', 'pebble']);
  assert.equal(normalizeRockKind('SLAB'), 'slab');
  assert.equal(normalizeRockKind('unknown'), 'boulder');
  assert.equal(normalizeRockKind('unknown', 'pebble'), 'pebble');
  assert.equal(ROCK_GEOMETRY_BUDGET.vertices, 42);
  assert.equal(ROCK_GEOMETRY_BUDGET.triangles, 80);
  assert.equal(ROCK_SCATTER_LIMITS.maxCount, 24);
  assert.equal(ROCK_PALETTE.length, 5);
});

test('rock scatter options clamp count/radius, normalize shape and preserve a uint32 seed', () => {
  assert.deepEqual(normalizeRockScatterOptions({}), ROCK_SCATTER_DEFAULTS);
  assert.deepEqual(normalizeRockScatterOptions({ count: 0, radius: 0, kind: 'bad', seed: -1 }), {
    count: ROCK_SCATTER_LIMITS.minCount,
    radius: ROCK_SCATTER_LIMITS.minRadius,
    kind: 'mixed',
    seed: 0xffffffff
  });
  assert.deepEqual(normalizeRockScatterOptions({ count: 500, radius: 999, kind: 'slab', seed: Infinity }), {
    count: ROCK_SCATTER_LIMITS.maxCount,
    radius: ROCK_SCATTER_LIMITS.maxRadius,
    kind: 'slab',
    seed: ROCK_SCATTER_DEFAULTS.seed
  });
});

test('rock scatter layout is deterministic, seeded, shape-aware and remains inside its radius', () => {
  const options = { count: 24, radius: 48, kind: 'mixed', seed: 0x1234abcd };
  const first = generateRockScatterLayout(options);
  assert.deepEqual(first, generateRockScatterLayout(options));
  assert.equal(first.length, 24);
  assert.ok(first.every(item => Math.hypot(item.x, item.y) <= options.radius + 1e-9));
  assert.ok(first.every(item => Object.hasOwn(ROCK_DEFAULTS, item.kind)));
  assert.ok(first.every(item => item.rotation >= 0 && item.rotation < Math.PI * 2));
  assert.ok(first.every(item => item.scale >= ROCK_SCATTER_LIMITS.minScale && item.scale <= ROCK_SCATTER_LIMITS.maxScale));
  assert.ok(first.every(item => Number.isInteger(item.seed) && item.seed >= 0));
  assert.notDeepEqual(first, generateRockScatterLayout({ ...options, seed: options.seed + 1 }));
  assert.ok(new Set(first.map(item => item.kind)).size > 1);
  assert.ok(generateRockScatterLayout({ ...options, kind: 'pebble' }).every(item => item.kind === 'pebble'));
});

test('rock geometry is deterministic, faceted, ground-contacting and inside the 42-vertex/80-triangle budget', () => {
  const first = createRockGeometry(THREE, { seed: 43, kind: 'boulder' });
  const second = createRockGeometry(THREE, { seed: 43, kind: 'boulder' });
  const other = createRockGeometry(THREE, { seed: 44, kind: 'boulder' });
  const positions = first.getAttribute('position').array;
  assert.equal(positions.length / 3, ROCK_GEOMETRY_BUDGET.vertices);
  assert.equal(first.index.length / 3, ROCK_GEOMETRY_BUDGET.triangles);
  assert.ok([...positions].every(Number.isFinite));
  assert.ok([...positions].filter((_, index) => index % 3 === 2).every(value => value > 0));
  assert.ok(first.index.every(index => index >= 0 && index < ROCK_GEOMETRY_BUDGET.vertices));
  assert.deepEqual([...positions], [...second.getAttribute('position').array]);
  assert.notDeepEqual([...positions], [...other.getAttribute('position').array]);
  assert.equal(first.userData.bl3ndSurfacePattern, 'stone');
  assert.equal(first.userData.bl3ndRockKind, 'boulder');
  assert.equal(first.userData.bl3ndRockSeed, 43);
  assert.equal(first.normalsComputed, true);
  assert.notDeepEqual(
    [...createRockGeometry(THREE, { seed: 43, kind: 'slab' }).getAttribute('position').array],
    [...createRockGeometry(THREE, { seed: 43, kind: 'pebble' }).getAttribute('position').array]
  );
});

test('every generated rock triangle has outward winding and non-degenerate area', () => {
  for (const kind of Object.keys(ROCK_DEFAULTS)) {
    const geometry = createRockGeometry(THREE, { seed: 91, kind });
    const positions = geometry.getAttribute('position').array;
    for (let index = 0; index < geometry.index.length; index += 3) {
      const a = geometry.index[index] * 3;
      const b = geometry.index[index + 1] * 3;
      const c = geometry.index[index + 2] * 3;
      const ab = [positions[b] - positions[a], positions[b + 1] - positions[a + 1], positions[b + 2] - positions[a + 2]];
      const ac = [positions[c] - positions[a], positions[c + 1] - positions[a + 1], positions[c + 2] - positions[a + 2]];
      const normal = [
        ab[1] * ac[2] - ab[2] * ac[1],
        ab[2] * ac[0] - ab[0] * ac[2],
        ab[0] * ac[1] - ab[1] * ac[0]
      ];
      const center = [
        (positions[a] + positions[b] + positions[c]) / 3,
        (positions[a + 1] + positions[b + 1] + positions[c + 1]) / 3,
        (positions[a + 2] + positions[b + 2] + positions[c + 2]) / 3 - ROCK_DEFAULTS[kind].center
      ];
      const areaTwice = Math.hypot(...normal);
      const outward = normal[0] * center[0] + normal[1] * center[1] + normal[2] * center[2];
      assert.ok(areaTwice > 1e-7, `${kind} triangle ${index / 3} is degenerate`);
      assert.ok(outward > 1e-7, `${kind} triangle ${index / 3} faces inward`);
    }
  }
});

test('rock identity and palette values are stable and type-safe', () => {
  assert.equal(isRockObject({ userData: { bl3ndEnvironmentType: 'rock', bl3ndRockKind: 'slab' } }), true);
  assert.equal(isRockObject({ userData: { bl3ndEnvironmentType: 'rock', bl3ndRockKind: 'unknown' } }), false);
  assert.equal(isRockObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndRockKind: 'slab' } }), false);
  assert.equal(isRockObject(null), false);
  assert.ok(ROCK_PALETTE.includes(rockMaterialColor(123, 'pebble')));
  assert.equal(rockMaterialColor(123, 'slab'), rockMaterialColor(123, 'slab'));
});

test('SceneDocument creates terrain-aware editable rocks and an atomic one-step scatter batch', () => {
  assert.match(sceneSource, /addRock\(kind = 'boulder', \{ seed = Date\.now\(\), at = this\.cursor, groundSurface = null \} = \{\}\)/);
  assert.match(sceneSource, /createRockGeometry\(THREE, \{ seed: safeSeed, kind: rockKind \}\)/);
  assert.match(sceneSource, /sampleGroundSurfaceAt\(THREE, this\.objects, x, y/);
  assert.match(sceneSource, /rock\.userData\.bl3ndEnvironmentType = 'rock'/);
  assert.match(sceneSource, /rock\.userData\.bl3ndRockKind = rockKind/);
  assert.match(sceneSource, /rock\.userData\.bl3ndRockSeed = safeSeed/);
  assert.match(sceneSource, /rock\.userData\.bl3ndSurfacePattern = 'stone'/);
  assert.match(sceneSource, /addRockScatter\(options = \{\}, \{ at = this\.cursor \} = \{\}\)/);
  assert.match(sceneSource, /generateRockScatterLayout\(settings\)/);
  assert.match(sceneSource, /this\.addRock\(item\.kind/);
  assert.match(sceneSource, /this\.setActive\(created\[0\]\)/);
  assert.match(sceneSource, /skippedOutsideGround/);
  assert.match(sceneSource, /else if \(isRockObject\(source\)\)/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndRockKind = source\.userData\.bl3ndRockKind/);
  assert.match(sceneSource, /rockKind: isRockObject\(mesh\) \? mesh\.userData\.bl3ndRockKind : null/);
  assert.match(sceneSource, /rockSeed: isRockObject\(mesh\) \? Number\(mesh\.userData\.bl3ndRockSeed\) >>> 0 : null/);
  assert.match(sceneSource, /item\.environmentType === 'rock'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndRockKind = normalizeRockKind\(item\.rockKind\)/);
  assert.match(sceneSource, /createEnvironmentMaterial\(THREE, 'stone', \{ \.\.\.materialSettings, flatShading: true \}\)/);
});

test('Scene panel, Add radial menu and Help expose direct Rock creation and scatter controls', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.rock\.add'/);
  assert.match(mainSource, /commandBus\.register\('scene\.rock\.scatter'/);
  assert.match(mainSource, /sceneDocument\.addRockScatter\(\{ count, radius, kind, seed \}\)/);
  assert.match(mainSource, /viewport\.frameObjects\(scatter\.rocks\)/);
  assert.match(mainSource, /\['Rocks','add_rock_menu',3\]/);
  assert.match(mainSource, /\['Boulder','add_rock_boulder',0\]/);
  assert.match(mainSource, /\['Slab','add_rock_slab',2\]/);
  assert.match(mainSource, /\['Pebble','add_rock_pebble',4\]/);
  assert.match(mainSource, /\['Scatter','add_rock_scatter',6\]/);
  assert.match(htmlSource, /id="rock-scatter-count"[^>]+min="2"[^>]+max="24"/);
  assert.match(htmlSource, /id="rock-scatter-radius"[^>]+min="4"[^>]+max="48"/);
  assert.match(htmlSource, /id="rock-create"/);
  assert.match(htmlSource, /id="rock-scatter-create"/);
  assert.match(htmlSource, /Editable rocks and stone scatter/);
  assert.match(materialSource, /case 'stone'/);
  assert.match(workerSource, /\.\/src\/core\/RockObject\.js/);
  assert.match(workerSource, /0\.1\.238/);
  assert.match(handoffSource, /bl3nd-v0\.1\.208-editable-rocks-stone-scatter/i);
});

test('rock scatter History labels report created count and shape', () => {
  assert.equal(describeHistoryAction('scene.rock.add'), 'Add Boulder');
  assert.equal(describeHistoryAction('scene.rock.add', { kind: 'pebble' }), 'Add Pebble');
  assert.equal(describeHistoryAction('scene.rock.scatter', { count: 8, kind: 'mixed' }), 'Scatter 8 Mixed Rocks');
  assert.equal(describeHistoryAction('scene.rock.scatter', { count: 3, kind: 'slab' }), 'Scatter 3 Slab Rocks');
});
