import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TREE_DEFAULTS, TREE_CROWN_LAYOUTS, TREE_BRANCH_LAYOUTS, TREE_GEOMETRY_BUDGET, TREE_DETAIL_PROFILE, TREE_FOLIAGE_DETAIL, normalizeTreeKind, isTreeObject, createTreeGeometry, createTreeFoliageDetailGeometry, applyTreeTrunkRootFlare, applyTreeCrownVariation, applyTreeMaterialGroups, createTreeMaterials, readTreeMaterialColors
} from '../src/core/TreeObject.js';
import { captureVegetationWindBaseline, applyVegetationWind } from '../src/core/VegetationWind.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, historySource, searchSource, radialSource, workerSource, htmlSource, handoffSource] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../src/core/HistoryLabel.js'),
  read('../src/ui/CommandSearch.js'), read('../src/ui/RadialPieMenu.js'),
  read('../sw.js'), read('../index.html'), read('../HANDOFF.md')
]);

function mockThree() {
  const disposed = [];
  const cylinders = [];
  class Attribute {
    constructor(array, itemSize = 3) { this.array = Float32Array.from(array); this.itemSize = itemSize; this.count = this.array.length / itemSize; }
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
    rotateY() { return this; }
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
    getAttribute(name) { return this[name] || null; }
    setIndex(value) { this.index = value; }
    getIndex() { return this.index ? { array: this.index, count: this.index.length, getX: index => this.index[index] } : null; }
    dispose() { this.isDisposed = true; disposed.push(this); }
    addGroup(start, count, materialIndex) { (this.groups ||= []).push({ start, count, materialIndex }); }
    clearGroups() { this.groups = []; }
    computeVertexNormals() { this.normalsComputed = true; }
    computeBoundingSphere() { this.boundsComputed = true; }
  }
  return {
    disposed,
    cylinders,
    THREE: {
      CylinderGeometry: class extends PartGeometry { constructor(...args) { super(); this.args = args; cylinders.push(this); } },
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
  assert.ok(TREE_GEOMETRY_BUDGET.maxComponents <= 5);
  assert.ok(TREE_GEOMETRY_BUDGET.maxRadialSegments <= 6);
  assert.ok(TREE_GEOMETRY_BUDGET.maxVertices <= 320);
  assert.ok(TREE_GEOMETRY_BUDGET.maxTriangles <= 160);
  assert.equal(TREE_FOLIAGE_DETAIL.sprigsPerCrown, 8);
  assert.equal(TREE_CROWN_LAYOUTS.cluster.length, 3);
});

test('tree trunk root flare is tapered, deterministic and leaves the trunk height unchanged', () => {
  const positions = new Float32Array([
    0.2, 0, 0,
    0, 0.2, 0,
    0.14, 0, TREE_DEFAULTS.oak.trunkHeight
  ]);
  const attribute = { array: positions, needsUpdate: false };
  const geometry = { getAttribute(name) { return name === 'position' ? attribute : null; } };
  const result = applyTreeTrunkRootFlare(geometry, TREE_DEFAULTS.oak.trunkHeight);
  assert.deepEqual(result, { vertexCount: 3 });
  assert.equal(attribute.needsUpdate, true);
  assert.ok(Math.hypot(positions[0], positions[1]) > 0.25, 'the root flare must visibly broaden the lower trunk');
  assert.ok(Math.abs(positions[8] - TREE_DEFAULTS.oak.trunkHeight) < 1e-6, 'root shaping must not move the trunk top');
  assert.equal(TREE_DETAIL_PROFILE.rootFlare, 0.32);
});

test('tree geometry shaping validates complete position arrays before changing any vertex', () => {
  const invalid = new Float32Array([0.2, 0, 0, 0, 0.2, 0, NaN, 0, 1]);
  const original = Array.from(invalid);
  const attribute = { array: invalid, needsUpdate: false };
  const geometry = { getAttribute() { return attribute; } };
  assert.equal(applyTreeTrunkRootFlare(geometry, 2), false);
  assert.equal(applyTreeCrownVariation(geometry, { center: [0, 0, 0], radius: 1, height: 2 }), false);
  assert.deepEqual(Array.from(invalid), original);
  assert.equal(attribute.needsUpdate, false);
});

test('crown variation breaks radial symmetry within its deterministic bounded profile', () => {
  const positions = new Float32Array([
    1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0, 0, 0, 1
  ]);
  const attribute = { array: positions, needsUpdate: false };
  const geometry = { getAttribute() { return attribute; } };
  const first = applyTreeCrownVariation(geometry, { center: [0, 0, 0], radius: 1, height: 2, seed: 0.7, amplitude: 0.08 });
  const firstPositions = Array.from(positions);
  const sourcePositions = [1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0, 0, 0, 1];
  assert.deepEqual(first, { vertexCount: 5, maximumRadialFactor: 1.08 });
  assert.equal(attribute.needsUpdate, true);
  assert.notDeepEqual(firstPositions.slice(0, 12), [1, 0, 0, 0, 1, 0, -1, 0, 0, 0, -1, 0]);
  const secondAttribute = { array: Float32Array.from(sourcePositions), needsUpdate: false };
  const secondGeometry = { getAttribute() { return secondAttribute; } };
  const again = applyTreeCrownVariation(secondGeometry, { center: [0, 0, 0], radius: 1, height: 2, seed: 0.7, amplitude: 0.08 });
  assert.deepEqual(again, first);
  assert.deepEqual(Array.from(secondAttribute.array), firstPositions, 'identical source coordinates must produce identical crown shaping');
  assert.ok(firstPositions.every(Number.isFinite));
  assert.ok(firstPositions.every(value => Math.abs(value) <= 1.1));
});

test('tree identity only accepts known tree kinds', () => {
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'oak' } }), true);
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'fir' } }), false);
  assert.equal(isTreeObject({ userData: { bl3ndEnvironmentType: 'structure', bl3ndTreeKind: 'oak' } }), false);
  assert.equal(isTreeObject(null), false);
});

test('each tree form merges its trunk and crown into one budget-checked indexed geometry', () => {
  for (const [kind, expectedComponents, expectedDisposed] of [
    ['pine', 5, 5], ['oak', 5, 8], ['cluster', 5, 8]
  ]) {
    const mock = mockThree();
    const geometry = createTreeGeometry(mock.THREE, kind);
    assert.ok(geometry instanceof mock.THREE.BufferGeometry);
    if (kind === 'oak') {
      assert.equal(mock.cylinders.length, 3);
      assert.deepEqual(mock.cylinders.slice(1).map(part => part.args.slice(3)), [[3, 1, true], [3, 1, true]]);
    }
    assert.ok(geometry.position.count <= TREE_GEOMETRY_BUDGET.maxVertices);
    assert.ok(geometry.index.length % 3 === 0);
    assert.ok(geometry.index.length / 3 <= TREE_GEOMETRY_BUDGET.maxTriangles);
    assert.equal(geometry.normalsComputed, true);
    assert.equal(geometry.boundsComputed, true);
    assert.equal(geometry.userData.bl3ndTreeKind, kind);
    assert.equal(geometry.userData.bl3ndTreeFoliageLeafCount, 24);
    assert.equal(expectedComponents, TREE_GEOMETRY_BUDGET.maxComponents);
    assert.equal(mock.disposed.length, expectedDisposed);
    assert.ok(mock.disposed.every(part => part.isDisposed));
    assert.ok(geometry.index.length > 0);
  }
});

test('Oak now has two low-poly wood supports that enter its side crowns', () => {
  const crowns = TREE_CROWN_LAYOUTS.oak;
  const branches = TREE_BRANCH_LAYOUTS.oak;
  assert.equal(branches.length, 2);
  assert.equal(branches[0].radialSegments, 3);
  assert.equal(branches[1].radialSegments, 3);
  assert.equal(branches[0].radialSegments * 2 * branches.length, 12, 'the two open-ended supports add only 12 triangles');
  for (let index = 0; index < branches.length; index++) {
    const branch = branches[index];
    const crown = crowns[index + 1];
    const endDistance = Math.hypot(...branch.end.map((value, axis) => value - [crown.x, crown.y, crown.z][axis]));
    assert.ok(branch.start[2] < TREE_DEFAULTS.oak.trunkHeight);
    assert.ok(Math.hypot(branch.start[0], branch.start[1]) < 0.1, 'support must begin inside the central trunk');
    assert.ok(endDistance < crown.radius * 0.7946544722917661, 'support must enter the corresponding foliage crown');
  }
});

test('Oak branch triangles are assigned to bark rather than foliage', () => {
  const branch = TREE_BRANCH_LAYOUTS.oak[0];
  const midpoint = branch.start.map((value, axis) => (value + branch.end[axis]) * 0.5);
  const positions = new Float32Array([
    midpoint[0] - 0.01, midpoint[1], midpoint[2],
    midpoint[0] + 0.01, midpoint[1], midpoint[2],
    midpoint[0], midpoint[1] + 0.01, midpoint[2]
  ]);
  const geometry = { groups: [], setIndex(value) { this.index = value; }, clearGroups() { this.groups = []; }, addGroup(start, count, materialIndex) { this.groups.push({ start, count, materialIndex }); } };
  const result = applyTreeMaterialGroups(geometry, positions, [0, 1, 2], 'oak');
  assert.equal(result.barkTriangles, 1);
  assert.equal(result.foliageTriangles, 0);
  assert.deepEqual(geometry.groups, [{ start: 0, count: 3, materialIndex: 0 }]);
});

test('Cluster uses one tapered foliage leader and two side crowns, with forked supports entering the leaves', () => {
  const [leader, ...sideCrowns] = TREE_CROWN_LAYOUTS.cluster;
  const branches = TREE_BRANCH_LAYOUTS.cluster;
  const trunkHeight = TREE_DEFAULTS.cluster.trunkHeight;
  const inradiusRatio = 0.7946544722917661;
  assert.equal(leader.shape, 'cone');
  assert.equal(sideCrowns.length, 2);
  assert.ok(leader.z - leader.height / 2 < trunkHeight, 'the foliage leader must overlap the top of the trunk');
  const leaderRadiusAt = z => leader.radius * Math.max(0, 1 - (z - (leader.z - leader.height / 2)) / leader.height);
  for (const crown of sideCrowns) {
    assert.ok(Math.hypot(crown.x, crown.y) < leaderRadiusAt(crown.z) + crown.radius * inradiusRatio, 'each side crown must overlap the central foliage leader');
  }
  assert.ok(Math.hypot(sideCrowns[0].x - sideCrowns[1].x, sideCrowns[0].y - sideCrowns[1].y, sideCrowns[0].z - sideCrowns[1].z) < (sideCrowns[0].radius + sideCrowns[1].radius) * inradiusRatio, 'side crowns must overlap one another');
  for (let index = 0; index < branches.length; index++) {
    const branch = branches[index];
    const crown = sideCrowns[index];
    const distance = Math.hypot(...branch.end.map((value, axis) => value - [crown.x, crown.y, crown.z][axis]));
    assert.ok(branch.start[2] < trunkHeight && Math.hypot(branch.start[0], branch.start[1]) < 0.1, 'each branch must originate inside the trunk');
    assert.ok(distance < crown.radius * inradiusRatio, 'each branch must enter its side foliage crown');
  }
});

test('each crown receives deterministic leaf/needle blades that extend beyond the crown surface', () => {
  for (const kind of ['pine', 'oak', 'cluster']) {
    const mock = mockThree();
    const detail = createTreeFoliageDetailGeometry(mock.THREE, kind);
    const crownCount = TREE_CROWN_LAYOUTS[kind].length;
    const leafCount = crownCount * TREE_FOLIAGE_DETAIL.sprigsPerCrown;
    assert.equal(detail.position.count, leafCount * 4);
    assert.equal(detail.index.length / 3, leafCount * 2);
    assert.deepEqual(detail.userData.bl3ndTreeFoliageDetail, {
      kind, leafCount, sprigsPerCrown: 8, conifer: kind === 'pine'
    });
    assert.ok(Array.from(detail.position.array).every(Number.isFinite));
    assert.ok(detail.index.every(index => Number.isInteger(index) && index >= 0 && index < detail.position.count));
    const firstLeaf = Array.from({ length: 4 }, (_, vertex) => [
      detail.position.getX(vertex), detail.position.getY(vertex), detail.position.getZ(vertex)
    ]);
    assert.ok(Math.hypot(...firstLeaf[2].map((value, axis) => value - firstLeaf[0][axis])) > 0.1,
      'the blade tip must extend beyond its embedded crown base');
    assert.ok(mock.disposed.length === 0, 'the detail geometry remains owned by the assembled tree');
  }
});

test('generated foliage blades are assigned foliage material and participate in wind without moving the trunk', () => {
  const mock = mockThree();
  const geometry = createTreeGeometry(mock.THREE, 'oak');
  applyTreeMaterialGroups(geometry, geometry.position.array, geometry.index, 'oak');
  const mesh = { userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'oak' }, geometry };
  const baseline = captureVegetationWindBaseline(mesh);
  assert.ok(baseline);
  assert.ok(baseline.influencedVertexCount > 0, 'foliage detail must be included in the normal foliage wind region');
  const original = new Float32Array(geometry.position.array);
  const result = applyVegetationWind(geometry.position, baseline, { timeSeconds: 2.7, speed: 1.1, strength: 0.5, seed: 17, kind: 'tree' });
  assert.ok(result && result.maximumDisplacement > 0);
  const movedFoliage = baseline.weights.some((weight, vertex) => weight > 0
    && Math.hypot(...[0, 1].map(axis => geometry.position.array[vertex * 3 + axis] - original[vertex * 3 + axis])) > 0.00001);
  assert.equal(movedFoliage, true);
  const stationaryBark = baseline.weights.some((weight, vertex) => weight === 0
    && Math.abs(geometry.position.array[vertex * 3] - original[vertex * 3]) < 1e-7
    && Math.abs(geometry.position.array[vertex * 3 + 1] - original[vertex * 3 + 1]) < 1e-7);
  assert.equal(stationaryBark, true, 'the wood trunk/support region remains rigid');
});

test('SceneDocument places trees on the Ground contact plane and stores their tree identity', () => {
  assert.match(sceneSource, /addTree\(kind = 'pine', \{ at = this\.cursor, groundSurface = null \} = \{\}\)/);
  assert.match(sceneSource, /sampleGroundSurfaceAt\(THREE, this\.objects, x, y/);
  assert.match(sceneSource, /createTreeGeometry\(THREE, treeKind\)/);
  assert.match(sceneSource, /cursorZ - GROUND_CONTACT_OFFSET/);
  assert.match(sceneSource, /tree\.userData\.bl3ndEnvironmentType = 'tree'/);
  assert.match(sceneSource, /tree\.userData\.bl3ndTreeKind = treeKind/);
  assert.match(sceneSource, /tree\.castShadow = true/);
  assert.match(sceneSource, /tree\.receiveShadow = true/);
  assert.match(sceneSource, /createTreeMaterials\(THREE, treeKind\)/);
  assert.match(sceneSource, /geometryFromHem\(hem, \{ treeKind, flowerKind, surfacePattern, inheritActive: false \}\)/);
  assert.match(sceneSource, /if \(inheritActive && !treeKind && isTreeObject\(this\.activeObject\)\)/);
  assert.match(sceneSource, /applyTreeMaterialGroups\(geometry, buffers\.positions, buffers\.indices, restoredTreeKind\)/);
  assert.match(sceneSource, /applyEnvironmentUVs\(THREE, geometry, texturePositions, \{ pattern: 'bark', kind: 'tree', scale: materialSettings\.textureScale \}\)/);
  assert.match(sceneSource, /createTreeMaterials\(THREE, treeKind\)/);
  assert.match(sceneSource, /geometryFromHem\(hem, \{ treeKind, flowerKind, surfacePattern, inheritActive: false \}\)/);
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
  assert.match(mainSource, /commandBus\.register\('scene\.tree\.scatter'/);
  assert.match(mainSource, /payload\.count = grove\.count/);
  assert.match(mainSource, /\['Trees','add_tree_menu',7\]/);
  assert.match(mainSource, /\['Pine','add_tree_pine',0\]/);
  assert.match(mainSource, /\['Oak','add_tree_oak',2\]/);
  assert.match(mainSource, /\['Cluster','add_tree_cluster',4\]/);
  assert.match(mainSource, /\['Scatter','add_tree_scatter',6\]/);
  assert.match(mainSource, /command\.startsWith\('add_tree_'\)/);
  for (const id of ['add-pine-tree', 'add-oak-tree', 'add-cluster-tree']) assert.ok(searchSource.includes(`id:'${id}'`));
  assert.match(radialSource, /kind === 'tree-types'/);
  assert.match(radialSource, /Back to Surface menu/);
});

test('trees have nested Scene help, readable History labels and service-worker precache coverage', () => {
  assert.match(htmlSource, /<summary>Low-poly trees and vegetation scatter<\/summary>/);
  assert.match(htmlSource, /eight geometry-attached detail blades per crown/);
  assert.match(htmlSource, /APP v0\.1\.283/);
  assert.match(htmlSource, /Tree Appearance/);
  assert.match(htmlSource, /id="material-slot"/);
  assert.match(sceneSource, /return \['Bark', 'Foliage', 'Foliage Accent'\]\.slice/);
  assert.match(htmlSource, /id="material-texture-scale"/);
  assert.match(htmlSource, /id="material-detail-strength"/);
  assert.match(htmlSource, /Add → Surface → Trees/);
  assert.match(historySource, /'scene\.tree\.add': 'Add Tree'/);
  assert.match(historySource, /Add \$\{kind\} Tree/);
  assert.match(historySource, /Set Tree/);
  assert.match(workerSource, /\.\/src\/core\/TreeObject\.js/);
  assert.match(workerSource, /0\.1\.283/);
  assert.match(handoffSource, /Improve environmental realism in staged increments/);
  assert.match(handoffSource, /owner confirms \(2026-12-03\) this removed the duplicate\/offset silhouette/);
});


test('tree material groups keep low crown faces foliage and reserve bark for the narrow trunk', () => {
  const geometry = { groups: [], setIndex(value) { this.index = value; }, clearGroups() { this.groups = []; }, addGroup(start, count, materialIndex) { this.groups.push({ start, count, materialIndex }); } };
  const positions = new Float32Array([
    0.14,0,1.1, 0.2,0,1.1, 0.14,0.06,1.1,
    0.7,0,1.1, 0.8,0,1.1, 0.7,0.1,1.2,
    0.1,0,2.34, 0.18,0,2.34, 0.1,0.08,2.34
  ]);
  const result = applyTreeMaterialGroups(geometry, positions, [0,1,2,3,4,5,6,7,8], 'oak');
  assert.equal(result.barkTriangles, 1);
  assert.equal(result.foliageTriangles, 2);
  assert.equal(geometry.groups.reduce((sum, group) => sum + group.count, 0), 9);
  const triangleSlots = new Map();
  for (const group of geometry.groups) {
    for (let index = group.start; index < group.start + group.count; index += 3) triangleSlots.set(index / 3, group.materialIndex);
  }
  assert.equal(triangleSlots.get(0), 0, 'the central low trunk should be bark');
  assert.ok([1, 2].includes(triangleSlots.get(1)), 'low crown foliage must stay green below trunk height');
  assert.ok([1, 2].includes(triangleSlots.get(2)), 'crown faces above the trunk must stay green near the center');
});

test('Cluster forked branch faces receive bark while nearby canopy faces remain foliage', () => {
  const geometry = { groups: [], setIndex(value) { this.index = value; }, clearGroups() { this.groups = []; }, addGroup(start, count, materialIndex) { this.groups.push({ start, count, materialIndex }); } };
  const positions = new Float32Array([
    -0.36,0,1.84, -0.30,0.05,1.84, -0.35,-0.05,1.90,
    -0.68,0,2.18, -0.62,0.06,2.18, -0.66,-0.06,2.24,
    0.65,0,3.2, 0.75,0,3.2, 0.65,0.1,3.2
  ]);
  const result = applyTreeMaterialGroups(geometry, positions, [0,1,2,3,4,5,6,7,8], 'cluster');
  const triangleSlots = new Map();
  for (const group of geometry.groups) {
    for (let index = group.start; index < group.start + group.count; index += 3) triangleSlots.set(index / 3, group.materialIndex);
  }
  assert.equal(triangleSlots.get(0), 0, 'a triangle along the left branch must use bark');
  assert.equal(triangleSlots.get(1), 0, 'a triangle near the branch end must still use bark');
  assert.ok([1, 2].includes(triangleSlots.get(2)), 'upper canopy remains foliage-colored');
  assert.equal(result.barkTriangles, 2);
  assert.equal(result.foliageTriangles, 1);
});

test('tree materials expose separate bark and foliage colors with distinct maps', () => {
  const mock = {
    RepeatWrapping: 1000, LinearFilter: 1001, LinearMipmapLinearFilter: 1002, RGBAFormat: 1023, SRGBColorSpace: 'srgb', DoubleSide: 2,
    DataTexture: class { constructor(data, width, height) { this.image = { data, width, height }; } },
    MeshStandardMaterial: class { constructor(settings) { Object.assign(this, settings); this.color = { value: settings.color, getHex() { return this.value; }, setHex(value) { this.value = value; } }; this.normalScale = { x: 1, y: 1, set(x, y) { this.x = x; this.y = y; } }; } }
  };
  const materials = createTreeMaterials(mock, 'oak', {}, { detailStrength: 1.6 });
  assert.equal(materials.length, 3);
  assert.notEqual(materials[0].color.value, materials[1].color.value);
  assert.notEqual(materials[0].map, materials[1].map);
  assert.ok(materials.every(material => material.normalScale.x === 1.6 && material.normalScale.y === 1.6));
  const colors = readTreeMaterialColors({ userData: { bl3ndEnvironmentType: 'tree', bl3ndTreeKind: 'oak' }, material: materials });
  assert.equal(colors.bark, TREE_DEFAULTS.oak.barkColor);
  assert.equal(colors.foliage, TREE_DEFAULTS.oak.foliageColor);
});
