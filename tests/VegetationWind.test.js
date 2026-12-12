import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  VEGETATION_WIND_DEFAULTS,
  VEGETATION_WIND_LIMITS,
  advanceVegetationWindClockState,
  applyVegetationWind,
  captureVegetationWindBaseline,
  deriveVegetationWindSeed,
  isVegetationWindObject,
  normalizeVegetationWindSettings,
  readVegetationWindSettings,
  restoreVegetationWindBaseline,
  selectVegetationWindMeshes,
  setVegetationWindSettings
} from '../src/core/VegetationWind.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, viewportSource, mainSource, htmlSource, workerSource, modelIOSource, handoffSource, versionSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/ui/Viewport.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../src/io/ModelIO.js'),
  read('../HANDOFF.md'),
  read('../version.json')
]);

function makeMesh(type, positions, { indices = null, groups = [], name = 'Vegetation' } = {}) {
  const array = Float32Array.from(positions);
  const attribute = { array, count: array.length / 3, itemSize: 3, needsUpdate: false };
  const geometry = {
    groups,
    getAttribute: key => key === 'position' ? attribute : null,
    getIndex: () => indices ? { array: Uint16Array.from(indices) } : null,
    boundingSphere: { radius: 2 },
    computeVertexNormals() { this.normalsComputed = true; }
  };
  return {
    name,
    visible: true,
    parent: {},
    geometry,
    userData: { bl3ndEnvironmentType: type, bl3ndTreeKind: type === 'tree' ? 'oak' : undefined, bl3ndGrassSeed: type === 'grass' ? 18 : undefined, bl3ndFlowerKind: type === 'flower' ? 'daisy' : undefined, bl3ndFlowerSeed: type === 'flower' ? 23 : undefined }
  };
}

test('wind settings clamp speed and strength while preserving a valid enabled flag', () => {
  assert.deepEqual(normalizeVegetationWindSettings({}), VEGETATION_WIND_DEFAULTS);
  assert.deepEqual(normalizeVegetationWindSettings({ enabled: false, speed: -2, strength: 8 }), {
    enabled: false, speed: VEGETATION_WIND_LIMITS.minSpeed, strength: VEGETATION_WIND_LIMITS.maxStrength
  });
  assert.equal(normalizeVegetationWindSettings({ enabled: 'false', speed: Infinity }).enabled, true);
  assert.equal(normalizeVegetationWindSettings({ speed: 0.9, strength: 0.13 }).speed, 0.9);
});

test('per-object wind settings are read, normalized and written only for Tree, Grass and Flowers', () => {
  const grass = makeMesh('grass', [0, 0, 0, 1, 0, 0, 0, 1, 1]);
  assert.equal(isVegetationWindObject(grass), true);
  assert.deepEqual(readVegetationWindSettings(grass), VEGETATION_WIND_DEFAULTS);
  assert.deepEqual(setVegetationWindSettings(grass, { enabled: false, speed: 1.25, strength: 0.31 }), {
    enabled: false, speed: 1.25, strength: 0.31
  });
  assert.equal(readVegetationWindSettings(grass).enabled, false);
  assert.equal(setVegetationWindSettings({ userData: { bl3ndEnvironmentType: 'ground' } }, { enabled: false }), false);
});

test('wind clock freezes while disabled and applies prior speed without phase jumps', () => {
  const first = advanceVegetationWindClockState(null, 1000, true, 0.5);
  assert.deepEqual(first, { phaseSeconds: 0, lastTimestamp: 1000, speed: 0.5 });
  const moving = advanceVegetationWindClockState(first, 3000, true, 0.9);
  assert.equal(moving.phaseSeconds, 1);
  assert.equal(moving.speed, 0.9);
  const paused = advanceVegetationWindClockState(moving, 5000, false, 0.9);
  assert.equal(paused.phaseSeconds, moving.phaseSeconds);
});

test('Grass wind pins every blade root and bends upper blade vertices without changing height', () => {
  const grass = makeMesh('grass', [0, 0, 0, 0.2, 0, 0.08, -0.1, 0.2, 0.58, 0.1, -0.2, 1]);
  const attribute = grass.geometry.getAttribute('position');
  const baseline = captureVegetationWindBaseline(grass);
  assert.equal(baseline.vertexCount, 4);
  assert.equal(baseline.influencedVertexCount, 3);
  const source = Array.from(attribute.array);
  const result = applyVegetationWind(attribute, baseline, { timeSeconds: 1.4, strength: 0.4, seed: 21, kind: 'grass' });
  assert.equal(result.vertexCount, 4);
  assert.notEqual(attribute.array[6], source[6]);
  assert.equal(attribute.array[0], source[0]);
  assert.equal(attribute.array[1], source[1]);
  assert.equal(attribute.array[2], source[2]);
  for (let index = 2; index < attribute.array.length; index += 3) assert.equal(attribute.array[index], source[index]);
  assert.equal(attribute.needsUpdate, true);
});

test('Tree wind bends foliage groups but leaves bark geometry rigid', () => {
  const tree = makeMesh('tree', [
    0, 0, 0, 0.1, 0, 0.7, -0.1, 0, 1.2,
    0.8, 0, 2, -0.8, 0, 2.4, 0, 0.7, 3
  ], {
    indices: [0, 1, 2, 3, 4, 5],
    groups: [{ start: 0, count: 3, materialIndex: 0 }, { start: 3, count: 3, materialIndex: 1 }]
  });
  const attribute = tree.geometry.getAttribute('position');
  const baseline = captureVegetationWindBaseline(tree);
  assert.equal(baseline.influencedVertexCount, 3);
  const source = Array.from(attribute.array);
  applyVegetationWind(attribute, baseline, { timeSeconds: 2.1, strength: 0.5, seed: 7, kind: 'tree' });
  for (let index = 0; index < 9; index++) assert.equal(attribute.array[index], source[index]);
  assert.notEqual(attribute.array[9], source[9]);
  assert.equal(attribute.array[11], source[11]);
});


test('Flower wind bends only petal tips while keeping the stalk, petal roots and flower center fixed', () => {
  const flower = makeMesh('flower', [
    0, 0, 0, 0, 0, 1.13, 0.035, 0, 1.13,
    0.055, 0, 1.08, 0.22, 0.06, 1.12, 0.46, 0, 1.15,
    0.105, 0, 1.16, 0, 0.105, 1.16, 0, 0, 1.235
  ], {
    indices: [0, 1, 2, 3, 4, 5, 6, 7, 8],
    groups: [
      { start: 0, count: 3, materialIndex: 0 },
      { start: 3, count: 3, materialIndex: 1 },
      { start: 6, count: 3, materialIndex: 2 }
    ]
  });
  const attribute = flower.geometry.getAttribute('position');
  const baseline = captureVegetationWindBaseline(flower);
  assert.ok(baseline);
  assert.equal(baseline.weights[3], 0, 'petal root should remain anchored to the center');
  const source = Array.from(attribute.array);
  const result = applyVegetationWind(attribute, baseline, { timeSeconds: 1.4, strength: 0.5, seed: 21, kind: 'flower' });
  assert.equal(result.vertexCount, 9);
  assert.notEqual(attribute.array[12], source[12], 'petal middle should sway');
  assert.notEqual(attribute.array[15], source[15], 'petal tip should sway');
  for (const vertex of [0, 1, 2, 3, 6, 7, 8]) {
    const offset = vertex * 3;
    assert.equal(attribute.array[offset], source[offset], `vertex ${vertex} X should remain fixed`);
    assert.equal(attribute.array[offset + 1], source[offset + 1], `vertex ${vertex} Y should remain fixed`);
  }
  for (let index = 2; index < attribute.array.length; index += 3) assert.equal(attribute.array[index], source[index]);
  restoreVegetationWindBaseline(attribute, baseline);
  assert.deepEqual(Array.from(attribute.array), source);
});

test('flower wind seeds stay stable by identity and honor saved phase seeds', () => {
  const a = makeMesh('flower', [0, 0, 0, 0.2, 0, 1, 0.4, 0, 1.2], { name: 'Daisy.001' });
  const b = makeMesh('flower', [0, 0, 0, 0.2, 0, 1, 0.4, 0, 1.2], { name: 'Daisy.001' });
  const c = makeMesh('flower', [0, 0, 0, 0.2, 0, 1, 0.4, 0, 1.2], { name: 'Daisy.002' });
  assert.equal(deriveVegetationWindSeed(a), deriveVegetationWindSeed(b));
  assert.notEqual(deriveVegetationWindSeed(a), deriveVegetationWindSeed(c));
  a.userData.bl3ndVegetationWindSeed = 77;
  assert.equal(deriveVegetationWindSeed(a), 77);
});

test('wind restore returns render positions to the exact captured source and tolerates invalid buffers', () => {
  const grass = makeMesh('grass', [0, 0, 0, 0.1, 0.2, 0.2, 0.2, 0.1, 1]);
  const attribute = grass.geometry.getAttribute('position');
  const baseline = captureVegetationWindBaseline(grass);
  const source = Array.from(attribute.array);
  applyVegetationWind(attribute, baseline, { timeSeconds: 0.8, strength: 0.45, seed: 3 });
  assert.notDeepEqual(Array.from(attribute.array), source);
  assert.deepEqual(restoreVegetationWindBaseline(attribute, baseline), { vertexCount: 3 });
  assert.deepEqual(Array.from(attribute.array), source);
  assert.equal(restoreVegetationWindBaseline({ array: new Float32Array(9) }, null), false);
});

test('wind selection is bounded by visible object count and total vertex budget', () => {
  const tree = makeMesh('tree', [0, 0, 0, 0.1, 0, 1, 0, 0.1, 2], { indices: [0, 1, 2], groups: [{ start: 0, count: 3, materialIndex: 1 }] });
  const grass = makeMesh('grass', [0, 0, 0, 0.1, 0, 1, 0, 0.1, 2]);
  const hidden = makeMesh('grass', [0, 0, 0, 0.1, 0, 1, 0, 0.1, 2]); hidden.visible = false;
  const disabled = makeMesh('grass', [0, 0, 0, 0.1, 0, 1, 0, 0.1, 2]); disabled.userData.bl3ndVegetationWindEnabled = false;
  assert.deepEqual(selectVegetationWindMeshes([tree, grass, hidden, disabled], { maxObjects: 1, vertexBudget: 3 }), [tree]);
  assert.deepEqual(selectVegetationWindMeshes([tree, grass], { maxObjects: 8, vertexBudget: 5 }), [tree]);
});

test('wind seed is stable by object identity and honors stored seeds', () => {
  const a = makeMesh('tree', [0, 0, 0, 0, 0, 1, 0, 1, 2], { name: 'Oak.001' });
  const b = makeMesh('tree', [0, 0, 0, 0, 0, 1, 0, 1, 2], { name: 'Oak.001' });
  const c = makeMesh('tree', [0, 0, 0, 0, 0, 1, 0, 1, 2], { name: 'Oak.002' });
  assert.equal(deriveVegetationWindSeed(a), deriveVegetationWindSeed(b));
  assert.notEqual(deriveVegetationWindSeed(a), deriveVegetationWindSeed(c));
  a.userData.bl3ndVegetationWindSeed = 123;
  assert.equal(deriveVegetationWindSeed(a), 123);
});

test('SceneDocument persists wind settings and seed through add, duplicate, snapshot and restore', () => {
  assert.match(sceneSource, /setVegetationWind\(object = this\.activeObject, settings = \{\}\)/);
  assert.match(sceneSource, /setVegetationWindSettings\(tree, VEGETATION_WIND_DEFAULTS\)/);
  assert.match(sceneSource, /setVegetationWindSettings\(grass, VEGETATION_WIND_DEFAULTS\)/);
  assert.match(sceneSource, /setVegetationWindSettings\(flower, VEGETATION_WIND_DEFAULTS\)/);
  assert.match(sceneSource, /vegetationWind: isTreeObject\(mesh\) \|\| isGrassObject\(mesh\) \|\| isFlowerObject\(mesh\) \? readVegetationWindSettings\(mesh\) : null/);
  assert.match(sceneSource, /vegetationWindSeed: isTreeObject\(mesh\) \|\| isGrassObject\(mesh\) \|\| isFlowerObject\(mesh\) \? deriveVegetationWindSeed\(mesh\) : null/);
  assert.match(sceneSource, /else if \(isFlowerObject\(source\)\)[\s\S]*?duplicate\.userData\.bl3ndFlowerKind = source\.userData\.bl3ndFlowerKind[\s\S]*?setVegetationWindSettings\(duplicate, readVegetationWindSettings\(source\)\)/);
  assert.match(sceneSource, /setVegetationWindSettings\(mesh, item\.vegetationWind \|\| VEGETATION_WIND_DEFAULTS\)/);
  assert.match(sceneSource, /mesh\.userData\.bl3ndVegetationWindSeed = Number\.isSafeInteger/);
  assert.match(sceneSource, /setVegetationWindSettings\(duplicate, readVegetationWindSettings\(source\)\)/);
});

test('Viewport applies bounded wind and restores source geometry for Edit Mode/export', () => {
  assert.match(viewportSource, /VEGETATION_WIND_LIMITS/);
  assert.match(viewportSource, /selectVegetationWindMeshes\(candidates/);
  assert.match(viewportSource, /applyVegetationWind\(positions, baseline/);
  assert.match(viewportSource, /resetAllVegetationWindToSourcePose\(\)/);
  assert.match(viewportSource, /this\.resetAllVegetationWindToSourcePose\(\);/);
  assert.match(viewportSource, /resetVegetationWindClockTimestamps\(\);/);
  assert.match(viewportSource, /this\.updateAnimatedVegetationWind\((?:performance\.now\(\)|now)\)/);
  assert.match(modelIOSource, /pauseWaterAnimationsForExport/);
});

test('Scene controls expose per-object Animate Wind, Speed and Strength settings', () => {
  assert.match(mainSource, /commandBus\.register\('object\.set_vegetation_wind'/);
  assert.match(mainSource, /sceneDocument\.setVegetationWind\(object, \{ enabled, speed, strength \}\)/);
  assert.match(mainSource, /#vegetation-wind-enabled'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#vegetation-wind-speed'\)\.addEventListener\('change'/);
  assert.match(mainSource, /#vegetation-wind-strength'\)\.addEventListener\('change'/);
  assert.match(htmlSource, /id="vegetation-wind-enabled"/);
  assert.match(htmlSource, /id="vegetation-wind-speed"/);
  assert.match(htmlSource, /id="vegetation-wind-strength"/);
  assert.equal(describeHistoryAction('object.set_vegetation_wind'), 'Adjust Vegetation Wind');
});

test('wind module is in the offline app shell and the release/help markers agree', () => {
  assert.match(workerSource, /\.\/src\/core\/VegetationWind\.js/);
  assert.match(workerSource, /0\.1\.290/);
  assert.match(htmlSource, /APP_RELEASE = '0\.1\.290'/);
  assert.match(handoffSource, /bl3nd-v0\.1\.207-vegetation-wind-preview/i);
  assert.equal(JSON.parse(versionSource).version, '0.1.290');
});
