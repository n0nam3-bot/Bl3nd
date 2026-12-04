import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TREE_DEFAULTS, TREE_GEOMETRY_BUDGET, normalizeTreeKind, isTreeObject, createTreeGeometry, applyTreeMaterialGroups, createTreeMaterials, readTreeMaterialColors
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
      this.position = new Attribute([0,0,0, 1,0,0, 0,1,0, 0,0,1, 0,0,0, 1,0,0]);
      this.index = null;
      this.isDisposed = false;
    }
    rotateX() { return this; }
    translate() { return this; }
    getAttribute(name) { return name === 'position' ? this.position : null; }
    getIndex() { return this.index; }
    dispose() { this.isDisposed = true; disposed.push(this); }
  }
  class NonIndexedIcosahedronGeometry extends PartGeometry {
    constructor() {
      super();
      const phi = (1 + Math.sqrt(5)) / 2;
      const vertices = [
        [-1,phi,0],[1,phi,0],[-1,-phi,0],[1,-phi,0],
        [0,-1,phi],[0,1,phi],[0,-1,-phi],[0,1,-phi],
        [phi,0,-1],[phi,0,1],[-phi,0,-1],[-phi,0,1]
      ];
      const faces = [
        0,11,5, 0,5,1, 0,1,7, 0,7,10, 0,10,11,
        1,5,9, 5,11,4, 11,10,2, 10,7,6, 7,1,8,
        3,9,4, 3,4,2, 3,2,6, 3,6,8, 3,8,9,
        4,9,5, 2,4,11, 6,2,10, 8,6,7, 9,8,1
      ];
      const flat = [];
      for (const index of faces) flat.push(...vertices[index]);
      this.position = new Attribute(flat);
    }
  }
  class OutputGeometry {
    setAttribute(name, value) { this[name] = value; }
    setIndex(value) { this.index = value; }
    addGroup(start, count, materialIndex) { (this.groups ||= []).push({ start, count, materialIndex }); }
    clearGroups() { this.groups = []; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundsComputed = true; }
  }
  return {
    disposed,
    THREE: {
      CylinderGeometry: class extends PartGeometry {},
      ConeGeometry: class extends PartGeometry {},
      IcosahedronGeometry: NonIndexedIcosahedronGeometry,
      BufferGeometry: OutputGeometry,
      Float32BufferAttribute: Attribute,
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
  for (const [kind, expectedVertices, expectedIndices, expectedComponents] of [
    ['pine', 16, 24, 4], ['oak', 40, 186, 4], ['cluster', 40, 186, 4]
  ]) {
    const mock = mockThree();
    const geometry = createTreeGeometry(mock.THREE, kind);
    assert.ok(geometry instanceof mock.THREE.BufferGeometry);
    assert.equal(geometry.position.count, expectedVertices);
    assert.equal(geometry.index.length, expectedIndices);
    assert.ok(geometry.position.count <= TREE_GEOMETRY_BUDGET.maxVertices);
    assert.ok(geometry.index.length / 3 <= TREE_GEOMETRY_BUDGET.maxTriangles);
    assert.equal(geometry.normalsComputed, true);
    assert.equal(geometry.boundsComputed, true);
    assert.equal(geometry.userData.bl3ndTreeKind, kind);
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
  assert.match(sceneSource, /createTreeMaterials\(THREE, treeKind\)/);
  assert.match(sceneSource, /geometryFromHem\(hem, \{ treeKind, surfacePattern, inheritActive: false \}\)/);
  assert.match(sceneSource, /if \(inheritActive && !treeKind && isTreeObject\(this\.activeObject\)\)/);
  assert.match(sceneSource, /applyTreeMaterialGroups\(geometry, buffers\.positions, buffers\.indices, restoredTreeKind\)/);
  assert.match(sceneSource, /applyEnvironmentUVs\(THREE, geometry, buffers\.positions, \{ pattern: 'bark', kind: 'tree' \}\)/);
  assert.match(sceneSource, /createTreeMaterials\(THREE, treeKind\)/);
  assert.match(sceneSource, /geometryFromHem\(hem, \{ treeKind, surfacePattern, inheritActive: false \}\)/);
  assert.match(sceneSource, /if \(inheritActive && !treeKind && isTreeObject\(this\.activeObject\)\)/);
});

test('tree kind survives duplication, snapshots and restore without changing older mesh records', () => {
  assert.match(sceneSource, /else if \(isTreeObject\(source\)\)/);
  assert.match(sceneSource, /duplicate\.userData\.bl3ndTreeKind = source\.userData\.bl3ndTreeKind/);
  assert.match(sceneSource, /treeKind: isTreeObject\(mesh\) \? mesh\.userData\.bl3ndTreeKind : null/);
  assert.match(sceneSource, /item\.environmentType === 'tree'/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndTreeKind = normalizeTreeKind\(item\.treeKind\)/);
  assert.match(sceneSource, /treeMaterialColors: isTreeObject\(mesh\) \? readTreeMaterialColors\(mesh\) : null/);
  assert.match(sceneSource, /surfacePattern: mesh\.userData\.bl3ndSurfacePattern/);
  assert.match(sceneSource, /treeMaterialColors: isTreeObject\(mesh\) \? readTreeMaterialColors\(mesh\) : null/);
  assert.match(sceneSource, /surfacePattern: mesh\.userData\.bl3ndSurfacePattern/);
  assert.match(sceneSource, /createTreeMaterials\(THREE, restoredTreeKind, item\.treeMaterialColors \|\| \{\}/);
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
  assert.match(htmlSource, /Tree Appearance/);
  assert.match(htmlSource, /only Roughness and Metalness remain shared across their three slots/);
  assert.match(htmlSource, /Add → Surface → Trees/);
  assert.match(historySource, /'scene\.tree\.add': 'Add Tree'/);
  assert.match(historySource, /Add \$\{kind\} Tree/);
  assert.match(historySource, /Set Tree/);
  assert.match(workerSource, /\.\/src\/core\/TreeObject\.js/);
  assert.match(workerSource, /0\.1\.161/);
  assert.match(handoffSource, /## Next Roadmap Step\nNext: build a reusable environment material authoring layer/);
  assert.match(handoffSource, /owner confirms \(2026-12-03\) this removed the duplicate\/offset silhouette/);
});


test('tree material groups split bark from foliage and assign bounded UV attributes', () => {
  const geometry = { groups: [], setIndex(value) { this.index = value; }, clearGroups() { this.groups = []; }, addGroup(start, count, materialIndex) { this.groups.push({ start, count, materialIndex }); } };
  const positions = new Float32Array([0,0,0.2, 0.2,0,0.2, 0,0.2,0.2, 0.7,0,2.6, 0.8,0,2.6, 0.7,0.1,2.8]);
  const result = applyTreeMaterialGroups(geometry, positions, [0,1,2,3,4,5], 'oak');
  assert.equal(result.barkTriangles + result.foliageTriangles, 2);
  assert.equal(geometry.groups.reduce((sum, group) => sum + group.count, 0), 6);
  assert.ok(geometry.groups.some(group => group.materialIndex === 0));
  assert.ok(geometry.groups.some(group => group.materialIndex === 1 || group.materialIndex === 2));
});

test('tree materials expose separate bark and foliage colors with distinct maps', () => {
  const mock = {
    RepeatWrapping: 1000, LinearFilter: 1001, LinearMipmapLinearFilter: 1002, RGBAFormat: 1023, SRGBColorSpace: 'srgb', DoubleSide: 2,
    DataTexture: class { constructor(data, width, height) { this.image = { data, width, height }; } },
    MeshStandardMaterial: class { constructor(settings) { Object.assign(this, settings); this.color = { value: settings.color, getHex() { return this.value; }, setHex(value) { this.value = value; } }; } }
  };
  const materials = createTreeMaterials(mock, 'oak');
  assert.equal(materials.length, 3);
  assert.notEqual(materials[0].color.value, materials[1].color.value);
  assert.notEqual(materials[0].map, materials[1].map);
  const colors = readTreeMaterialColors({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'oak' }, material: materials });
  assert.equal(colors.bark, TREE_DEFAULTS.oak.barkColor);
  assert.equal(colors.foliage, TREE_DEFAULTS.oak.foliageColor);
});
