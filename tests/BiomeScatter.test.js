import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  BIOME_SCATTER_DEFAULTS,
  BIOME_SCATTER_LIMITS,
  BIOME_SCATTER_PRESETS,
  normalizeBiomeScatterOptions,
  generateBiomeScatterLayout
} from '../src/core/BiomeScatter.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, htmlSource, workerSource, handoffSource, releaseSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js'),
  read('../HANDOFF.md'),
  read('../version.json')
]);

test('biome options clamp preset, density and radius and normalize the seed', () => {
  assert.deepEqual(normalizeBiomeScatterOptions({}), {
    ...BIOME_SCATTER_DEFAULTS,
    counts: { trees: 2, grass: 14, flowers: 12, rocks: 4 }
  });
  const low = normalizeBiomeScatterOptions({ biome: 'unknown', density: -3, radius: 0, seed: -1 });
  assert.equal(low.biome, 'meadow');
  assert.equal(low.density, BIOME_SCATTER_LIMITS.minDensity);
  assert.equal(low.radius, BIOME_SCATTER_LIMITS.minRadius);
  assert.equal(low.seed, 0xffffffff);
  const high = normalizeBiomeScatterOptions({ biome: 'alpine', density: 8, radius: 999, seed: Infinity });
  assert.equal(high.biome, 'alpine');
  assert.equal(high.density, BIOME_SCATTER_LIMITS.maxDensity);
  assert.equal(high.radius, BIOME_SCATTER_LIMITS.maxRadius);
  assert.equal(high.seed, BIOME_SCATTER_DEFAULTS.seed);
});

test('all biome presets remain below the shared 48-object cap at every density', () => {
  for (const biome of Object.keys(BIOME_SCATTER_PRESETS)) {
    for (let density = 0.5; density <= 1.5001; density += 0.1) {
      const settings = normalizeBiomeScatterOptions({ biome, density });
      const total = Object.values(settings.counts).reduce((sum, count) => sum + count, 0);
      assert.ok(total >= BIOME_SCATTER_LIMITS.minObjects, `${biome} at ${density} density`);
      assert.ok(total <= BIOME_SCATTER_LIMITS.maxObjects, `${biome} at ${density} density`);
      assert.ok(Object.values(settings.counts).every(count => Number.isInteger(count) && count >= 1));
    }
  }
});

test('biome layout is deterministic, interleaves four editable species and stays inside its radius', () => {
  const settings = { biome: 'meadow', density: 1, radius: 26, seed: 0x1234abcd };
  const first = generateBiomeScatterLayout(settings);
  assert.deepEqual(first, generateBiomeScatterLayout(settings));
  assert.equal(first.length, 32);
  assert.deepEqual(
    first.reduce((counts, item) => ({ ...counts, [item.type]: counts[item.type] + 1 }),
      { tree: 0, grass: 0, flower: 0, rock: 0 }),
    { tree: 2, grass: 14, flower: 12, rock: 4 }
  );
  assert.ok(first.every(item => Math.hypot(item.x, item.y) <= settings.radius + 1e-9));
  assert.ok(first.every(item => Number.isInteger(item.seed) && item.seed >= 0 && item.seed <= 0xffffffff));
  assert.ok(first.every(item => item.rotation >= 0 && item.rotation < Math.PI * 2));
  assert.ok(first.every(item => item.scale > 0 && Number.isFinite(item.scale)));
  assert.notDeepEqual(first, generateBiomeScatterLayout({ ...settings, seed: settings.seed + 1 }));
});

test('weighted interleaving prevents long single-species runs across all presets', () => {
  for (const biome of Object.keys(BIOME_SCATTER_PRESETS)) {
    for (const density of [0.5, 1, 1.5]) {
      for (const seed of [1, 42, 0xdecafbad]) {
        const layout = generateBiomeScatterLayout({ biome, density, radius: 48, seed });
        let longestRun = 0;
        let currentRun = 0;
        let previous = null;
        for (const item of layout) {
          currentRun = item.type === previous ? currentRun + 1 : 1;
          previous = item.type;
          longestRun = Math.max(longestRun, currentRun);
        }
        assert.ok(longestRun <= 2, `${biome} at ${density} density / seed ${seed} has a run of ${longestRun}`);
      }
    }
  }
});

test('species kinds are valid for every biome preset', () => {
  for (const biome of Object.keys(BIOME_SCATTER_PRESETS)) {
    const layout = generateBiomeScatterLayout({ biome, density: 1.5, radius: 48, seed: 72 });
    assert.ok(layout.every(item => item.type !== 'tree' || ['pine', 'oak', 'cluster'].includes(item.kind)));
    assert.ok(layout.every(item => item.type !== 'flower' || ['daisy', 'tulip', 'poppy'].includes(item.kind)));
    assert.ok(layout.every(item => item.type !== 'rock' || ['boulder', 'slab', 'pebble'].includes(item.kind)));
    assert.ok(layout.every(item => ['tree', 'grass', 'flower', 'rock'].includes(item.type)));
  }
});

test('SceneDocument creates one rollback-safe mixed batch on the existing terrain/object systems', () => {
  assert.match(sceneSource, /addBiomeScatter\(options = \{\}, \{ at = this\.cursor \} = \{\}\)/);
  assert.match(sceneSource, /generateBiomeScatterLayout\(settings\)/);
  assert.match(sceneSource, /sampleGroundSurfaceAt\(THREE, this\.objects, x, y/);
  assert.match(sceneSource, /this\.addTree\(item\.kind/);
  assert.match(sceneSource, /this\.addGrass\(\{ seed: item\.seed/);
  assert.match(sceneSource, /this\.addFlower\(item\.kind/);
  assert.match(sceneSource, /this\.addRock\(item\.kind/);
  assert.match(sceneSource, /this\.setActive\(created\[0\]\)/);
  assert.match(sceneSource, /for \(const object of created\.slice\(1\)\) this\.setActive\(object, \{ additive: true \}\)/);
  assert.match(sceneSource, /const added = this\.objects\.filter\(mesh => !originalObjects\.has\(mesh\)\)/);
  assert.match(sceneSource, /this\.nameCounter = originalNameCounter/);
  assert.match(sceneSource, /requestedCount: layout\.length/);
  assert.match(sceneSource, /skippedOutsideGround/);
});

test('Scene UI exposes biome presets, density, radius and a direct button through one command', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.biome\.scatter'/);
  assert.match(mainSource, /sceneDocument\.addBiomeScatter\(settings\)/);
  assert.match(mainSource, /viewport\.frameObjects\(biome\.objects\)/);
  assert.match(mainSource, /run\('scene\.biome\.scatter', readBiomeScatterOptions\(\)\)/);
  assert.match(htmlSource, /id="biome-scatter-kind"/);
  assert.match(htmlSource, /value="meadow"/);
  assert.match(htmlSource, /value="forest-edge"/);
  assert.match(htmlSource, /value="rocky-field"/);
  assert.match(htmlSource, /value="alpine"/);
  assert.match(htmlSource, /id="biome-scatter-density"[^>]+min="0\.5"[^>]+max="1\.5"/);
  assert.match(htmlSource, /id="biome-scatter-radius"[^>]+min="6"[^>]+max="48"/);
  assert.match(htmlSource, /id="biome-scatter-create"/);
});

test('biome uses one readable History record and is included in the offline app shell/release', () => {
  assert.equal(describeHistoryAction('scene.biome.scatter', { biome: 'rocky-field', count: 41 }), 'Create Rocky Field Biome · 41 Objects');
  assert.match(workerSource, /\.\/src\/core\/BiomeScatter\.js/);
  assert.match(workerSource, /0\.1\.287/);
  assert.match(htmlSource, /APP_RELEASE = '0\.1\.287'/);
  assert.equal(JSON.parse(releaseSource).version, '0.1.287');
  assert.match(handoffSource, /v0\.1\.210 adds deterministic mixed-species.*biome composition/i);
});
