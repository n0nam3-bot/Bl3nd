import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GRASS_GEOMETRY_BUDGET,
  GRASS_SCATTER_LIMITS,
  GRASS_SCATTER_DEFAULTS,
  normalizeGrassScatterOptions,
  generateGrassScatterLayout,
  createGrassGeometry,
  isGrassObject
} from '../src/core/GrassObject.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, htmlSource, workerSource, handoffSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../HANDOFF.md')
]);

class Attribute {
  constructor(array, itemSize = 3) {
    this.array = Float32Array.from(array);
    this.itemSize = itemSize;
    this.count = this.array.length / itemSize;
  }
}

class Geometry {
  constructor() { this.userData = {}; }
  setAttribute(name, attribute) { this.attributes ||= {}; this.attributes[name] = attribute; }
  setIndex(index) { this.index = index; }
  computeVertexNormals() { this.normalsComputed = true; }
}

const THREE = { BufferGeometry: Geometry, Float32BufferAttribute: Attribute };

test('grass scatter options clamp count/radius and normalize the seed', () => {
  assert.deepEqual(normalizeGrassScatterOptions({}), GRASS_SCATTER_DEFAULTS);
  assert.deepEqual(normalizeGrassScatterOptions({ count: 1, radius: 0, seed: -1 }), {
    count: GRASS_SCATTER_LIMITS.minCount,
    radius: GRASS_SCATTER_LIMITS.minRadius,
    seed: 0xffffffff
  });
  assert.deepEqual(normalizeGrassScatterOptions({ count: 999, radius: 999, seed: Infinity }), {
    count: GRASS_SCATTER_LIMITS.maxCount,
    radius: GRASS_SCATTER_LIMITS.maxRadius,
    seed: GRASS_SCATTER_DEFAULTS.seed
  });
  assert.equal(normalizeGrassScatterOptions({ count: 8.6, radius: 12.5, seed: 42 }).count, 9);
});

test('grass scatter layout is deterministic, bounded and assigns a unique per-tuft seed', () => {
  const settings = { count: 32, radius: 48, seed: 0xdecafbad };
  const first = generateGrassScatterLayout(settings);
  assert.deepEqual(first, generateGrassScatterLayout(settings));
  assert.equal(first.length, 32);
  assert.ok(first.every(item => Math.hypot(item.x, item.y) <= settings.radius + 1e-9));
  assert.ok(first.every(item => item.rotation >= 0 && item.rotation < Math.PI * 2));
  assert.ok(first.every(item => item.scale >= GRASS_SCATTER_LIMITS.minScale && item.scale <= GRASS_SCATTER_LIMITS.maxScale));
  assert.ok(first.every(item => Number.isInteger(item.seed) && item.seed >= 0));
  assert.ok(new Set(first.map(item => item.seed)).size > 24);
  assert.notDeepEqual(first, generateGrassScatterLayout({ ...settings, seed: settings.seed + 1 }));
});

test('grass geometry creates ten tapered blades within the fixed vertex and triangle budget', () => {
  const geometry = createGrassGeometry(THREE, { seed: 17 });
  const positions = geometry.attributes.position.array;
  assert.equal(geometry.attributes.position.count, GRASS_GEOMETRY_BUDGET.vertices);
  assert.equal(geometry.index.length / 3, GRASS_GEOMETRY_BUDGET.triangles);
  assert.equal(GRASS_GEOMETRY_BUDGET.blades, 10);
  assert.ok([...positions].every(Number.isFinite));
  assert.ok(geometry.index.every(index => index >= 0 && index < GRASS_GEOMETRY_BUDGET.vertices));
  assert.equal(geometry.userData.bl3ndSurfacePattern, 'foliage');
  assert.equal(geometry.userData.bl3ndGrassSeed, 17);
  assert.equal(geometry.normalsComputed, true);
  assert.notDeepEqual(
    createGrassGeometry(THREE, { seed: 17 }).attributes.position.array,
    createGrassGeometry(THREE, { seed: 18 }).attributes.position.array
  );
});

test('grass identity detection is limited to grass environment objects', () => {
  assert.equal(isGrassObject({ userData: { bl3ndEnvironmentType: 'grass' } }), true);
  assert.equal(isGrassObject({ userData: { bl3ndEnvironmentType: 'tree' } }), false);
  assert.equal(isGrassObject(null), false);
});

test('SceneDocument creates and batches ordinary editable grass meshes with rollback', () => {
  assert.match(sceneSource, /addGrass\(\{ seed = Date\.now\(\), at = this\.cursor, groundSurface = null \} = \{\}\)/);
  assert.match(sceneSource, /createGrassGeometry\(THREE, \{ seed: safeSeed \}\)/);
  assert.match(sceneSource, /grass\.userData\.bl3ndEnvironmentType = 'grass'/);
  assert.match(sceneSource, /grass\.userData\.bl3ndGrassSeed = safeSeed/);
  assert.match(sceneSource, /catch \(error\) \{\s*geometry\.dispose\?\.\(\);\s*material\.dispose\?\.\(\);\s*throw error;/);
  assert.match(sceneSource, /addGrassScatter\(options = \{\}, \{ at = this\.cursor \} = \{\}\)/);
  assert.match(sceneSource, /generateGrassScatterLayout\(settings\)/);
  assert.match(sceneSource, /sampleGroundSurfaceAt\(THREE, this\.objects, x, y/);
  assert.match(sceneSource, /skippedOutsideGround/);
  assert.match(sceneSource, /grass\.quaternion\.copy\(yaw\.multiply\(align\)\)/);
  assert.match(sceneSource, /this\.addGrass\(\{ seed: item\.seed/);
  assert.match(sceneSource, /this\.setActive\(grass, \{ additive: true \}\)/);
  assert.match(sceneSource, /const added = this\.objects\.filter\(mesh => !originalObjects\.has\(mesh\)\)/);
  assert.match(sceneSource, /grassSeed: isGrassObject\(mesh\)/);
  assert.match(sceneSource, /item\.environmentType === 'grass'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndGrassSeed = Number\(item\.grassSeed\)/);
});

test('Scene panel and Add radial menu expose single tuft and bounded scatter', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.grass\.add'/);
  assert.match(mainSource, /commandBus\.register\('scene\.grass\.scatter'/);
  assert.match(mainSource, /sceneDocument\.addGrassScatter\(\{ count, radius, seed \}\)/);
  assert.match(mainSource, /payload\.count = scatter\.count/);
  assert.match(mainSource, /viewport\.frameObjects\(scatter\.tufts\)/);
  assert.match(mainSource, /\['Grass','add_grass_menu',1\]/);
  assert.match(mainSource, /\['Tuft','add_grass_tuft',0\]/);
  assert.match(mainSource, /\['Scatter','add_grass_scatter',2\]/);
  assert.match(mainSource, /command==='add_grass_menu'/);
  assert.match(mainSource, /command==='add_grass_scatter'/);
  assert.match(mainSource, /#grass-scatter-create'\)\.addEventListener\('click'/);
  assert.match(mainSource, /#grass-tuft-create'\)\.addEventListener\('click'/);
  assert.match(htmlSource, /id="grass-scatter-count"[^>]+min="4"[^>]+max="32"/);
  assert.match(htmlSource, /id="grass-scatter-radius"[^>]+min="3"[^>]+max="48"/);
  assert.match(htmlSource, /id="grass-tuft-create"/);
  assert.match(htmlSource, /id="grass-scatter-create"/);
});

test('grass scatter creates one readable history entry and is included in the offline app shell', () => {
  assert.equal(describeHistoryAction('scene.grass.add'), 'Add Grass Tuft');
  assert.equal(describeHistoryAction('scene.grass.scatter', { count: 16 }), 'Scatter 16 Grass Tufts');
  assert.match(workerSource, /\.\/src\/core\/GrassObject\.js/);
  assert.match(workerSource, /0\.1\.271/);
  assert.match(htmlSource, /APP_RELEASE = '0\.1\.271'/);
  assert.match(handoffSource, /bl3nd-v0\.1\.207-vegetation-wind-preview/i);
});
