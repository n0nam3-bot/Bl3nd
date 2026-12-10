import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  buildGroundHeightField,
  sampleGroundHeightField,
  buildWaterShorelineFoamSamples,
  buildWaterShorelineAppearanceSamples
} from '../src/core/WaterShorelineFoam.js';
import { applyAnimatedWaterFoamColors } from '../src/core/WaterObject.js';

const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const htmlSource = await readFile(new URL('../index.html', import.meta.url), 'utf8');

function groundGrid({ size = 2, segments = 4, height = () => -0.07 } = {}) {
  const result = [];
  for (let y = 0; y <= segments; y++) {
    for (let x = 0; x <= segments; x++) {
      const px = -size / 2 + size * x / segments;
      const py = -size / 2 + size * y / segments;
      result.push([px, py, height(px, py)]);
    }
  }
  return result;
}

function identityEntry(field) {
  return {
    field,
    matrixElements: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
    verticalScale: 1,
    horizontalScaleX: 1,
    horizontalScaleY: 1
  };
}

test('Ground shoreline field accepts a complete regular editable XY grid and samples bilinearly', () => {
  const field = buildGroundHeightField(groundGrid({ height: (x, y) => x * 0.1 + y * 0.2 }));
  assert.ok(field);
  assert.equal(field.width, 5);
  assert.equal(field.height, 5);
  assert.ok(Math.abs(sampleGroundHeightField(field, 0, 0) - 0) < 1e-6);
  assert.ok(Math.abs(sampleGroundHeightField(field, 0.5, -0.5) - (-0.05)) < 1e-6);
  assert.equal(sampleGroundHeightField(field, 1.01, 0), null);
});

test('Ground shoreline field rejects incomplete, irregular and over-budget grids safely', () => {
  const regular = groundGrid();
  assert.equal(buildGroundHeightField(regular.slice(0, -1)), null);
  const irregular = groundGrid();
  irregular[6][0] += 0.13;
  assert.equal(buildGroundHeightField(irregular), null);
  assert.equal(buildGroundHeightField(groundGrid({ segments: 50 })), null);
  assert.equal(buildGroundHeightField(null), null);
});

test('flat shallow overlap produces foam only near a real Water or Ground boundary', () => {
  const field = buildGroundHeightField(groundGrid());
  const water = new Float32Array([
    -1, 0, 0,
    -0.5, 0, 0,
    0, 0, 0,
    0.5, 0, 0,
    1, 0, 0
  ]);
  const samples = buildWaterShorelineFoamSamples(water, [identityEntry(field)], { waterSize: 2, timeSeconds: 0.8 });
  assert.ok(samples);
  assert.ok(samples[0] > 0);
  assert.ok(samples[4] <= samples[1]);
  assert.ok(samples[2] < samples[0]);
  assert.equal(buildWaterShorelineFoamSamples(water, [], { waterSize: 2 }), null);
});

test('terrain contours create a broken near-water foam ribbon away from mesh edges', () => {
  const field = buildGroundHeightField(groundGrid({ size: 4, segments: 8, height: x => -0.08 + x * 0.12 }));
  const water = new Float32Array([
    0, 0, 0,
    0, 0.5, 0,
    0, -0.5, 0
  ]);
  const samples = buildWaterShorelineFoamSamples(water, [identityEntry(field)], { waterSize: 20, timeSeconds: 1.7 });
  assert.ok(samples);
  assert.ok(samples[0] > 0);
  assert.ok(samples[1] >= 0);
  assert.ok(samples[2] >= 0);
});

test('shoreline width contracts and expands only the shallow/boundary foam band', () => {
  const field = buildGroundHeightField(groundGrid({ size: 4, segments: 8, height: () => -0.25 }));
  const water = new Float32Array([1.5, 0, 0, 1.8, 0, 0, 1.6, 0.4, 0]);
  const entries = [identityEntry(field)];
  const narrow = buildWaterShorelineFoamSamples(water, entries, { waterSize: 20, timeSeconds: 0.8, foamWidth: 0.5 });
  const normal = buildWaterShorelineFoamSamples(water, entries, { waterSize: 20, timeSeconds: 0.8, foamWidth: 1 });
  const wide = buildWaterShorelineFoamSamples(water, entries, { waterSize: 20, timeSeconds: 0.8, foamWidth: 2 });
  assert.ok(narrow && normal && wide);
  assert.equal(narrow[0], 0, 'half width excludes the selected depth band');
  assert.ok(wide[0] > normal[0], 'double width reaches farther into the shallow-water band');
  const defaultWidth = buildWaterShorelineFoamSamples(water, entries, { waterSize: 20, timeSeconds: 0.8 });
  assert.deepEqual([...normal], [...defaultWidth], 'omitting the option preserves the existing default appearance');
});

test('shallow depth, higher land and deep overlap remain distinct', () => {
  const field = buildGroundHeightField(groundGrid({ size: 2, height: () => -0.5 }));
  const water = new Float32Array([0, 0, 0, 0.9, 0.9, 0, -0.9, -0.9, 0]);
  const samples = buildWaterShorelineFoamSamples(water, [identityEntry(field)], { waterSize: 2 });
  assert.ok(samples);
  assert.equal(samples[0], 0);
  assert.equal(samples[1], 0);
  const raised = buildGroundHeightField(groundGrid({ size: 2, height: () => 0.1 }));
  const noSubmerged = buildWaterShorelineFoamSamples(water, [identityEntry(raised)], { waterSize: 2 });
  assert.ok(noSubmerged);
  assert.equal(noSubmerged[0], 0);
});

test('multiple Grounds keep the strongest valid shore sample and reject malformed transforms', () => {
  const field = buildGroundHeightField(groundGrid());
  const malformed = { ...identityEntry(field), matrixElements: [NaN] };
  const water = new Float32Array([-1, 0, 0, 0, 0, 0, 0.8, 0.8, 0]);
  const one = buildWaterShorelineFoamSamples(water, [identityEntry(field)], { waterSize: 2, timeSeconds: 0.5 });
  const many = buildWaterShorelineFoamSamples(water, [malformed, identityEntry(field), identityEntry(field)], { waterSize: 2, timeSeconds: 0.5 });
  assert.deepEqual([...many], [...one]);
});

test('shoreline samples blend through the existing non-destructive foam color path', () => {
  const positions = new Float32Array([-1, 0, 0, 0, 0, 0, 1, 0, 0]);
  const colors = new Float32Array([0.4, 0.5, 0.6, 0.4, 0.5, 0.6, 0.4, 0.5, 0.6]);
  const base = new Float32Array(colors);
  const result = applyAnimatedWaterFoamColors(positions, colors, 2, 0, 1, base, [1, 1, 1], 1, new Float32Array([0.46, 0, 0]));
  assert.ok(result);
  assert.ok(colors[0] > base[0]);
  assert.ok(colors[1] > base[1]);
  assert.ok(colors[2] > base[2]);
  const untouched = new Float32Array(base);
  assert.equal(applyAnimatedWaterFoamColors(positions, untouched, 2, 0, 1, base, [1, 1, 1], 1, new Float32Array([NaN, 0, 0])), false);
  assert.deepEqual([...untouched], [...base]);
});

test('Water shoreline appearance samples add a smooth shallow tint only around supported shallow banks', () => {
  const field = buildGroundHeightField(groundGrid({ size: 2, height: () => -0.07 }));
  const water = new Float32Array([-1, 0, 0, -0.5, 0, 0, 0, 0, 0, 0.5, 0, 0, 1, 0, 0]);
  const appearance = buildWaterShorelineAppearanceSamples(water, [identityEntry(field)], { waterSize: 2, timeSeconds: 0.8 });
  assert.ok(appearance?.foam && appearance?.shallowTint);
  assert.equal(appearance.foam.length, 5);
  assert.equal(appearance.shallowTint.length, 5);
  assert.ok(appearance.shallowTint[0] > 0.9, 'the shallow water edge receives the strongest tint');
  assert.ok(appearance.shallowTint[1] > appearance.shallowTint[2], 'the depth tint fades smoothly toward the interior');
  assert.equal(appearance.shallowTint[2], 0, 'flat shallow water far from a mesh edge is not tinted');
  assert.deepEqual([...buildWaterShorelineFoamSamples(water, [identityEntry(field)], { waterSize: 2, timeSeconds: 0.8 })], [...appearance.foam]);
  const deepField = buildGroundHeightField(groundGrid({ size: 2, height: () => -0.5 }));
  const deep = buildWaterShorelineAppearanceSamples(water, [identityEntry(deepField)], { waterSize: 2 });
  assert.ok(deep);
  assert.ok(deep.shallowTint.every(value => value === 0), 'deep overlap must retain its existing water color');
  assert.equal(buildWaterShorelineAppearanceSamples(water, [], { waterSize: 2 }), null);
});

test('shallow tint samples use immutable Water source heights while foam keeps following the live wave pose', () => {
  const field = buildGroundHeightField(groundGrid({ size: 2, height: () => -0.07 }));
  const basePositions = new Float32Array([-1, 0, 0, -0.5, 0, 0, 0, 0, 0]);
  const animatedPositions = new Float32Array([-1, 0, 0.04, -0.5, 0, 0.04, 0, 0, 0.04]);
  const baselineHeights = new Float32Array([0, 0, 0]);
  const baseline = buildWaterShorelineAppearanceSamples(basePositions, [identityEntry(field)], { waterSize: 2, referenceHeights: baselineHeights });
  const animated = buildWaterShorelineAppearanceSamples(animatedPositions, [identityEntry(field)], { waterSize: 2, timeSeconds: 0.8, referenceHeights: baselineHeights });
  assert.ok(baseline && animated);
  assert.deepEqual([...animated.shallowTint], [...baseline.shallowTint], 'shallow coloration does not pulse with the animated wave height');
  assert.notDeepEqual([...animated.foam], [...baseline.foam], 'foam remains evaluated from the live wave surface');
  assert.equal(buildWaterShorelineAppearanceSamples(animatedPositions, [identityEntry(field)], { waterSize: 2, referenceHeights: [0] }), null);
});

test('shallow tint blends a subtle cyan shift from immutable source colors and rejects malformed masks atomically', () => {
  const positions = new Float32Array([-1, 0, 0, 0, 0, 0, 1, 0, 0]);
  const baseline = new Float32Array([0.4, 0.5, 0.6, 0.4, 0.5, 0.6, 0.4, 0.5, 0.6]);
  const colors = { array: new Float32Array(baseline), needsUpdate: false };
  const result = applyAnimatedWaterFoamColors(positions, colors, 2, 0, 1, baseline, [1, 1, 1], 0, null, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, new Float32Array([1, 0.5, 0]));
  assert.equal(result.maximumShallowTint, 1);
  assert.ok(colors.array[0] < baseline[0], 'shallow red is restrained');
  assert.ok(colors.array[1] > baseline[1], 'shallow green is raised');
  assert.ok(colors.array[2] > baseline[2], 'shallow blue is raised');
  assert.deepEqual([...colors.array.slice(6)], [...baseline.slice(6)], 'untinted vertices preserve exact source colors');
  const untouched = new Float32Array(baseline);
  assert.equal(applyAnimatedWaterFoamColors(positions, untouched, 2, 0, 1, baseline, [1, 1, 1], 0, null, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, new Float32Array([0, NaN, 0])), false);
  assert.deepEqual([...untouched], [...baseline], 'malformed tint masks cannot partially modify colors');
  const compatibility = new Float32Array(baseline);
  applyAnimatedWaterFoamColors(positions, compatibility, 2, 0, 1, baseline, [1, 1, 1], 0);
  assert.deepEqual([...compatibility], [...baseline], 'omitting tint preserves the previous appearance exactly');
});

test('Viewport builds bounded horizontal-only Ground fields and composes shoreline appearance at the Water update', () => {
  assert.match(viewportSource, /buildGroundHeightField\(positions\)/);
  assert.match(viewportSource, /groundCandidates\.length >= 4/);
  assert.match(viewportSource, /groundVertexBudget \+ count > 10000/);
  assert.match(viewportSource, /waterUp\.z < 0\.995/);
  assert.match(viewportSource, /groundUp\.z < 0\.995/);
  assert.match(viewportSource, /buildWaterShorelineAppearanceSamples\(positions, shorelineEntries/);
  assert.match(viewportSource, /settings\.foamStrength, shorelineAppearance\?\.foam/);
  assert.match(viewportSource, /shorelineAppearance\?\.shallowTint/);
  assert.match(viewportSource, /referenceHeights: this\.waterAnimationBasePositions\.get\(geometry\)/);
  assert.match(workerSource, /\.\/src\/core\/WaterShorelineFoam\.js/);
  assert.match(htmlSource, /Shoreline foam/);
  assert.match(viewportSource, /foamWidth: settings\.shorelineFoamWidth/);
  assert.match(viewportSource, /currentDirection: settings\.currentDirection/);
  assert.match(viewportSource, /currentStrength: settings\.currentStrength/);
});

test('directional current advects shoreline breakup without changing the shallow-water boundary', () => {
  const field = buildGroundHeightField(groundGrid({ size: 4, segments: 16, height: () => -0.07 }));
  const water = [];
  for (let index = 0; index <= 16; index++) water.push(2, -2 + index * 0.25, 0);
  const positions = new Float32Array(water);
  const entries = [identityEntry(field)];
  const still = buildWaterShorelineFoamSamples(positions, entries, { waterSize: 4, timeSeconds: 0.8, foamWidth: 1 });
  const zeroCurrent = buildWaterShorelineFoamSamples(positions, entries, { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, currentDirection: 270, currentStrength: 0 });
  const east = buildWaterShorelineFoamSamples(positions, entries, { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, currentDirection: 0, currentStrength: 2 });
  const north = buildWaterShorelineFoamSamples(positions, entries, { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, currentDirection: 90, currentStrength: 2 });
  assert.deepEqual([...zeroCurrent], [...still], 'zero current preserves the previous shoreline pattern');
  assert.notDeepEqual([...east], [...still], 'eastward current advects foam breakup');
  assert.notDeepEqual([...north], [...still], 'northward current advects foam breakup');
});

test('shoreline foam patch size changes spatial breakup without changing the shallow band', () => {
  const field = buildGroundHeightField(groundGrid({ size: 4, segments: 16, height: () => -0.07 }));
  const water = [];
  for (let index = 0; index <= 16; index++) {
    const y = -2 + index * 0.25;
    water.push(2, y, 0);
  }
  const positions = new Float32Array(water);
  const normal = buildWaterShorelineFoamSamples(positions, [identityEntry(field)], { waterSize: 4, timeSeconds: 0.8, foamWidth: 1 });
  const explicitDefault = buildWaterShorelineFoamSamples(positions, [identityEntry(field)], { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, foamPatchScale: 1 });
  const compact = buildWaterShorelineFoamSamples(positions, [identityEntry(field)], { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, foamPatchScale: 0.5 });
  const broad = buildWaterShorelineFoamSamples(positions, [identityEntry(field)], { waterSize: 4, timeSeconds: 0.8, foamWidth: 1, foamPatchScale: 2 });
  assert.deepEqual([...explicitDefault], [...normal]);
  assert.ok(normal.some(value => value > 0));
  assert.notDeepEqual([...compact], [...normal]);
  assert.notDeepEqual([...broad], [...normal]);
});

