import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import {
  FLOWER_DEFAULTS,
  FLOWER_GEOMETRY_BUDGET,
  FLOWER_SCATTER_LIMITS,
  FLOWER_SCATTER_DEFAULTS,
  normalizeFlowerKind,
  normalizeFlowerScatterOptions,
  generateFlowerScatterLayout,
  createFlowerGeometry,
  applyFlowerMaterialGroups,
  isFlowerObject
} from '../src/core/FlowerObject.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, htmlSource, workerSource, handoffSource, windSource, viewportSource, versionSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../HANDOFF.md'),
  read('../src/core/VegetationWind.js'),
  read('../src/ui/Viewport.js'),
  read('../version.json')
]);

class Attribute {
  constructor(array, itemSize = 3) {
    this.array = Float32Array.from(array);
    this.itemSize = itemSize;
    this.count = this.array.length / itemSize;
  }
  getX(index) { return this.array[index * 3]; }
  getY(index) { return this.array[index * 3 + 1]; }
  getZ(index) { return this.array[index * 3 + 2]; }
}
class Geometry {
  constructor() { this.userData = {}; this.groups = []; }
  setAttribute(name, attribute) { this.attributes ||= {}; this.attributes[name] = attribute; }
  getAttribute(name) { return this.attributes?.[name] || null; }
  setIndex(index) { this.index = { array: Uint32Array.from(index) }; }
  clearGroups() { this.groups = []; }
  addGroup(start, count, materialIndex) { this.groups.push({ start, count, materialIndex }); }
  computeVertexNormals() { this.normalsComputed = true; }
}
const THREE = { BufferGeometry: Geometry, Float32BufferAttribute: Attribute };

function triangleArea(positions, a, b, c) {
  const ab = [0, 1, 2].map(axis => positions[b * 3 + axis] - positions[a * 3 + axis]);
  const ac = [0, 1, 2].map(axis => positions[c * 3 + axis] - positions[a * 3 + axis]);
  const cross = [ab[1] * ac[2] - ab[2] * ac[1], ab[2] * ac[0] - ab[0] * ac[2], ab[0] * ac[1] - ab[1] * ac[0]];
  return Math.hypot(...cross) * 0.5;
}

test('flower kinds and scatter settings normalize to bounded Daisy, Tulip and Poppy choices', () => {
  assert.deepEqual(Object.keys(FLOWER_DEFAULTS), ['daisy', 'tulip', 'poppy']);
  assert.equal(normalizeFlowerKind(' TULIP '), 'tulip');
  assert.equal(normalizeFlowerKind('unknown'), 'daisy');
  assert.deepEqual(normalizeFlowerScatterOptions({}), FLOWER_SCATTER_DEFAULTS);
  assert.deepEqual(normalizeFlowerScatterOptions({ count: -1, radius: 0, kind: 'invalid', seed: -1 }), {
    count: FLOWER_SCATTER_LIMITS.minCount,
    radius: FLOWER_SCATTER_LIMITS.minRadius,
    kind: FLOWER_SCATTER_DEFAULTS.kind,
    seed: 0xffffffff
  });
  assert.deepEqual(normalizeFlowerScatterOptions({ count: 999, radius: 200, kind: 'poppy', seed: Infinity }), {
    count: FLOWER_SCATTER_LIMITS.maxCount,
    radius: FLOWER_SCATTER_LIMITS.maxRadius,
    kind: 'poppy',
    seed: FLOWER_SCATTER_DEFAULTS.seed
  });
});

test('flower scatter is deterministic, remains in radius and produces the requested fixed or mixed kinds', () => {
  const settings = { count: 36, radius: 48, kind: 'mixed', seed: 0x17c0ffee };
  const first = generateFlowerScatterLayout(settings);
  assert.deepEqual(first, generateFlowerScatterLayout(settings));
  assert.equal(first.length, 36);
  assert.ok(first.every(item => Math.hypot(item.x, item.y) <= settings.radius + 1e-9));
  assert.ok(first.every(item => Object.hasOwn(FLOWER_DEFAULTS, item.kind)));
  assert.ok(first.every(item => item.rotation >= 0 && item.rotation < Math.PI * 2));
  assert.ok(first.every(item => item.scale >= FLOWER_SCATTER_LIMITS.minScale && item.scale <= FLOWER_SCATTER_LIMITS.maxScale));
  assert.ok(new Set(first.map(item => item.seed)).size > 30);
  assert.notDeepEqual(first, generateFlowerScatterLayout({ ...settings, seed: settings.seed + 1 }));
  for (const kind of Object.keys(FLOWER_DEFAULTS)) {
    assert.ok(generateFlowerScatterLayout({ count: 12, radius: 18, kind, seed: 4 }).every(item => item.kind === kind));
  }
});

test('Daisy, Tulip and Poppy geometry stays within budget with finite nondegenerate triangles', () => {
  for (const kind of Object.keys(FLOWER_DEFAULTS)) {
    const first = createFlowerGeometry(THREE, { kind, seed: 27 });
    const second = createFlowerGeometry(THREE, { kind, seed: 27 });
    const changed = createFlowerGeometry(THREE, { kind, seed: 28 });
    const positions = first.getAttribute('position').array;
    const indices = first.index.array;
    assert.ok(first.getAttribute('position').count <= FLOWER_GEOMETRY_BUDGET.maxVertices);
    assert.ok(indices.length / 3 <= FLOWER_GEOMETRY_BUDGET.maxTriangles);
    assert.ok([...positions].every(Number.isFinite));
    assert.ok([...indices].every(index => index >= 0 && index < positions.length / 3));
    assert.ok(Array.from({ length: indices.length / 3 }, (_, i) => triangleArea(positions, ...indices.slice(i * 3, i * 3 + 3))).every(area => area > 1e-8));
    assert.deepEqual(Array.from(positions), Array.from(second.getAttribute('position').array));
    assert.notDeepEqual(Array.from(positions), Array.from(changed.getAttribute('position').array));
    assert.equal(first.userData.bl3ndFlowerKind, kind);
    assert.equal(first.userData.bl3ndFlowerSeed, 27);
    assert.equal(first.normalsComputed, true);
  }
});

test('three flower material groups survive Half-Edge conversion and keep stalk leaves and center rigid', () => {
  for (const kind of Object.keys(FLOWER_DEFAULTS)) {
    const raw = createFlowerGeometry(THREE, { kind, seed: 11 });
    const hem = HalfEdgeMesh.fromBufferGeometry(raw);
    const data = hem.toBufferGeometry();
    const rendered = new Geometry();
    const groups = applyFlowerMaterialGroups(rendered, data.positions, data.indices, kind);
    assert.ok(groups.stemTriangles >= 24, `${kind} stem/leaves group should contain the full stalk`);
    assert.ok(groups.petalTriangles > 0);
    assert.ok(groups.centerTriangles > 0);
    assert.deepEqual(rendered.groups.map(group => group.materialIndex), [0, 1, 2]);
    assert.equal(rendered.groups.reduce((sum, group) => sum + group.count, 0), data.indices.length);
    assert.equal(rendered.index.array.length, data.indices.length);
    assert.equal(rendered.userData.bl3ndFlowerKind, kind);
  }
});

test('flower identity is guarded by both environment type and a known flower kind', () => {
  assert.equal(isFlowerObject({ userData: { bl3ndEnvironmentType: 'flower', bl3ndFlowerKind: 'daisy' } }), true);
  assert.equal(isFlowerObject({ userData: { bl3ndEnvironmentType: 'flower', bl3ndFlowerKind: 'unknown' } }), false);
  assert.equal(isFlowerObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndFlowerKind: 'daisy' } }), false);
  assert.equal(isFlowerObject(null), false);
});

test('SceneDocument creates, scatters, duplicates and restores flowers through ordinary editable mesh paths', () => {
  assert.match(sceneSource, /addFlower\(kind = 'daisy', \{ seed = Date\.now\(\), at = this\.cursor, groundSurface = null \} = \{\}\)/);
  assert.match(sceneSource, /createFlowerGeometry\(THREE, \{ kind: flowerKind, seed: safeSeed \}\)/);
  assert.match(sceneSource, /createFlowerMaterials\(THREE, flowerKind\)/);
  assert.match(sceneSource, /flower\.userData\.bl3ndEnvironmentType = 'flower'/);
  assert.match(sceneSource, /flower\.userData\.bl3ndFlowerKind = flowerKind/);
  assert.match(sceneSource, /sampleGroundSurfaceAt\(THREE, this\.objects, x, y/);
  assert.match(sceneSource, /addFlowerScatter\(options = \{\}, \{ at = this\.cursor \} = \{\}\)/);
  assert.match(sceneSource, /generateFlowerScatterLayout\(settings\)/);
  assert.match(sceneSource, /this\.addFlower\(item\.kind, \{ seed: item\.seed/);
  assert.match(sceneSource, /flowerKind: isFlowerObject\(mesh\) \? mesh\.userData\.bl3ndFlowerKind : null/);
  assert.match(sceneSource, /flowerSeed: isFlowerObject\(mesh\) \? Number\(mesh\.userData\.bl3ndFlowerSeed\) >>> 0 : null/);
  assert.match(sceneSource, /item\.environmentType === 'flower'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndFlowerKind = restoredFlowerKind/);
  assert.match(sceneSource, /else if \(isFlowerObject\(source\)\)[\s\S]*?duplicate\.userData\.bl3ndFlowerKind = source\.userData\.bl3ndFlowerKind[\s\S]*?setVegetationWindSettings\(duplicate, readVegetationWindSettings\(source\)\)/);
  assert.match(sceneSource, /return \['Stem & Leaves', 'Petals', 'Flower Center'\]/);
  assert.match(sceneSource, /setVegetationWind\(object = this\.activeObject, settings = \{\}\)/);
});

test('Scene UI and Add radial menu expose direct single-flower and bounded scatter controls', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.flower\.add'/);
  assert.match(mainSource, /commandBus\.register\('scene\.flower\.scatter'/);
  assert.match(mainSource, /sceneDocument\.addFlowerScatter\(\{ count, radius, kind, seed \}\)/);
  assert.match(mainSource, /viewport\.frameObjects\(scatter\.flowers\)/);
  assert.match(mainSource, /\['Flowers','add_flower_menu',5\]/);
  assert.match(mainSource, /\['Daisy','add_flower_daisy',0\]/);
  assert.match(mainSource, /\['Tulip','add_flower_tulip',2\]/);
  assert.match(mainSource, /\['Poppy','add_flower_poppy',4\]/);
  assert.match(mainSource, /\['Scatter','add_flower_scatter',6\]/);
  assert.match(htmlSource, /id="flower-scatter-kind"/);
  assert.match(htmlSource, /id="flower-scatter-count"[^>]+min="4"[^>]+max="36"/);
  assert.match(htmlSource, /id="flower-scatter-radius"[^>]+min="3"[^>]+max="48"/);
  assert.match(htmlSource, /id="flower-create"/);
  assert.match(htmlSource, /id="flower-scatter-create"/);
  assert.match(htmlSource, /Editable wildflowers/);
  assert.match(mainSource, /#flower-scatter-create'\)\.addEventListener\('click'/);
});

test('flower wind is integrated with editable per-object settings, source-pose export and release markers', () => {
  assert.match(windSource, /type === 'tree' \|\| type === 'grass' \|\| type === 'flower'/);
  assert.match(windSource, /function flowerPetalWeights/);
  assert.match(windSource, /type === 'flower' \? flowerPetalWeights/);
  assert.match(viewportSource, /resetAllVegetationWindToSourcePose\(\)/);
  assert.match(htmlSource, /petals sway in the viewport wind preview/);
  assert.match(workerSource, /\.\/src\/core\/FlowerObject\.js/);
  assert.match(workerSource, /0\.1\.265/);
  assert.match(htmlSource, /APP_RELEASE = '0\.1\.265'/);
  assert.match(handoffSource, /v0\.1\.209.*wildflowers/i);
  assert.equal(JSON.parse(versionSource).version, '0.1.265');
  assert.equal(describeHistoryAction('scene.flower.add', { kind: 'poppy' }), 'Add Poppy');
  assert.equal(describeHistoryAction('scene.flower.scatter', { count: 21, kind: 'mixed' }), 'Scatter 21 Mixed Flowers');
});
