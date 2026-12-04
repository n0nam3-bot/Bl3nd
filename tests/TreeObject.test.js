import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TREE_DEFAULTS, TREE_GEOMETRY_BUDGET, normalizeTreeKind, isTreeObject, createTreeGeometry
} from '../src/core/TreeObject.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, historySource, searchSource, radialSource, workerSource, htmlSource, handoffSource] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../src/core/HistoryLabel.js'),
  read('../src/ui/CommandSearch.js'), read('../src/ui/RadialPieMenu.js'),
  read('../sw.js'), read('../index.html'), read('../HANDOFF.md')
]);

function mockThree() {
  const disposed = [];
  class Attribute {
    constructor(array, itemSize = 3) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; }
    getX(index) { return this.array[index * this.itemSize]; }
    getY(index) { return this.array[index * this.itemSize + 1]; }
    getZ(index) { return this.array[index * this.itemSize + 2]; }
  }
  class PartGeometry {
    constructor() {
      this.position = new Attribute([0,0,0, 1,0,0, 0,1,0, 0,0,1]);
      this.index = new Attribute([0,1,2, 0,2,3], 1);
      this.isDisposed = false;
    }
    rotateX() { return this; }
    translate() { return this; }
    getAttribute(name) { return name === 'position' ? this.position : null; }
    getIndex() { return this.index; }
    dispose() { this.isDisposed = true; disposed.push(this); }
  }
  class OutputGeometry {
    setAttribute(name, value) { this[name] = value; }
    setIndex(value) { this.index = value; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundsComputed = true; }
  }
  return {
    disposed,
    THREE: {
      CylinderGeometry: class extends PartGeometry {},
      ConeGeometry: class extends PartGeometry {},
      IcosahedronGeometry: class extends PartGeometry {},
      BufferGeometry: OutputGeometry,
      Float32BufferAttribute: Attribute
    }
  };
}

test('tree catalogue is limited to Pine, Oak and Cluster with a conservative geometry budget', () => {
  assert.deepEqual(Object.keys(TREE_DEFAULTS), ['pine', 'oak', 'cluster']);
  assert.equal(normalizeTreeKind('OAK'), 'oak');
  assert.equal(normalizeTreeKind('bad'), 'pine');
  assert.equal(normalizeTreeKind('bad', 'cluster'), 'cluster');
  assert.equal(normalizeTreeKind('bad', 'bad'), 'pine');
  assert.ok(TREE_GEOMETRY_BUDGET.maxComponents <= 4);
  assert.ok(TREE_GEOMETRY_BUDGET.maxRadialSegments <= 6);
  assert.ok(TREE_GEOMETRY_BUDGET.maxVertices <= 192);
  assert.ok(TREE_GEOMETRY_BUDGET.maxTriangles <= 96);
});

test('tree identity only accepts known tree kinds', () => {
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'oak' } }), true);
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'fir' } }), false);
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'structure', bl3ndTreeKind: 'oak' } }), false);
  assert.equal(isTreeObject(null), false);
});

test('each tree form merges its trunk and crown into one budget-checked indexed geometry', () => {
  for (const [kind, expectedComponents] of [['pine', 4], ['oak', 2], ['cluster', 4]]) {
    const mock = mockThree();
    const geometry = createTreeGeometry(mock.THREE, kind);
    assert.ok(geometry instanceof mock.THREE.BufferGeometry);
    assert.equal(geometry.position.count, expectedComponents * 4);
    assert.equal(geometry.index.length, expectedComponents * 6);
    assert.equal(geometry.normalsComputed, true);
    assert.equal(geometry.boundsComputed, true);
    assert.equal(mock.disposed.length, expectedComponents);
    assert.ok(mock.disposed.every(part => part.isDisposed));
  }
});

test('SceneDocument places trees on the Ground contact plane and stores their tree identity', () => {
  assert.match(sceneSource, /addTree\(kind = 'pine'/);
  assert.match(sceneSource, /createTreeGeometry\(THREE, treeKind\)/);
  assert.match(sceneSource, /cursorZ - GROUND_CONTACT_OFFSET/);
  assert.match(sceneSource, /tree\.userData\.bl3ndEnvironmentType = 'tree'/);
  assert.match(sceneSource, /tree\.userData\.bl3ndTreeKind = treeKind/);
  assert.match(sceneSource, /tree\.castShadow = true/);
  assert.match(sceneSource, /tree\.receiveShadow = true/);
});

test('tree kind survives duplication, snapshots and restore without changing older mesh records', () => {
  assert.match(sceneSource, /else if \(isTreeObject\(source\)\)/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndTreeKind = source\.userData\.bl3ndTreeKind/);
  assert.match(sceneSource, /treeKind: isTreeObject\(mesh\) \? mesh\.userData\.bl3ndTreeKind : null/);
  assert.match(sceneSource, /item\.environmentType === 'tree'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndTreeKind = normalizeTreeKind\(item\.treeKind\)/);
});

test('Add wheel and Command Search expose all tree forms as direct actions', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.tree\.add'/);
  assert.match(mainSource, /\['Trees','add_tree_menu',7\]/);
  assert.match(mainSource, /\['Pine','add_tree_pine',0\]/);
  assert.match(mainSource, /\['Oak','add_tree_oak',2\]/);
  assert.match(mainSource, /\['Cluster','add_tree_cluster',4\]/);
  assert.match(mainSource, /command\.startsWith\('add_tree_'\)/);
  for (const id of ['add-pine-tree', 'add-oak-tree', 'add-cluster-tree']) assert.ok(searchSource.includes(`id:'${id}'`));
  assert.match(radialSource, /kind === 'tree-types'/);
  assert.match(radialSource, /Back to Surface menu/);
});

test('trees have nested Scene help, readable History labels and service-worker precache coverage', () => {
  assert.match(htmlSource, /<summary>Low-poly trees<\/summary>/);
  assert.match(htmlSource, /Add → Surface → Trees/);
  assert.match(historySource, /'scene\.tree\.add': 'Add Tree'/);
  assert.match(historySource, /Add \$\{kind\} Tree/);
  assert.match(workerSource, /\.\/src\/core\/TreeObject\.js/);
  assert.match(workerSource, /0\.1\.160/);
  assert.match(handoffSource, /## Next Roadmap Step\nNext: return to the material system/);
  assert.match(handoffSource, /owner confirms \(2026-12-03\) this removed the duplicate\/offset silhouette/);
});
