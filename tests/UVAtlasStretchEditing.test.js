import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, resolve } from 'node:path';
import { optimizeExistingUVLayout, UV_ATLAS_STRETCH_EDIT_LIMITS } from '../src/core/UVAtlasStretchEditing.js';

class Attribute {
  constructor(array, itemSize) {
    this.array = new Float32Array(array);
    this.itemSize = itemSize;
    this.count = this.array.length / itemSize;
  }
}

class Geometry {
  constructor(positions, indices, uvs) {
    this.attributes = {
      position: new Attribute(positions, 3),
      uv: new Attribute(uvs, 2)
    };
    this.index = { array: new Uint32Array(indices), count: indices.length };
  }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
}

function makeGrid(columns = 8, rows = 6, {
  offsetX = 0,
  uvOriginU = 0.1,
  uvOriginV = 0.1,
  uvScale = 0.38,
  curved = true
} = {}) {
  const positions = [], uvs = [], indices = [];
  for (let y = 0; y < rows; y++) for (let x = 0; x < columns; x++) {
    const u = x / (columns - 1), v = y / (rows - 1);
    positions.push(offsetX + u * 3, v * 2, curved ? Math.sin(u * 8) * Math.cos(v * 5) * 0.7 : 0);
    uvs.push(uvOriginU + u * uvScale, uvOriginV + v * uvScale);
  }
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < columns - 1; x++) {
    const a = y * columns + x, b = a + 1, c = a + columns + 1, d = a + columns;
    indices.push(a, b, c, a, c, d);
  }
  return { positions, uvs, indices };
}

function makeChart(id, triangleIndices, cornerUVs) {
  const cornerIndices = triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]);
  const values = cornerIndices.map(corner => [cornerUVs[corner * 2], cornerUVs[corner * 2 + 1]]);
  return {
    id,
    triangleIndices,
    cornerIndices,
    minU: Math.min(...values.map(point => point[0])),
    minV: Math.min(...values.map(point => point[1])),
    maxU: Math.max(...values.map(point => point[0])),
    maxV: Math.max(...values.map(point => point[1]))
  };
}

function assemble(charts) {
  const positions = [], indices = [], uvs = [], cornerUVs = [], islands = [];
  let vertexOffset = 0, triangleOffset = 0;
  for (const chart of charts) {
    positions.push(...chart.positions);
    uvs.push(...chart.uvs);
    indices.push(...chart.indices.map(vertex => vertex + vertexOffset));
    for (const vertex of chart.indices) cornerUVs.push(...chart.uvs.slice(vertex * 2, vertex * 2 + 2));
    const triangleIndices = Array.from({ length: chart.indices.length / 3 }, (_, index) => triangleOffset + index);
    islands.push(makeChart(islands.length, triangleIndices, cornerUVs));
    vertexOffset += chart.positions.length / 3;
    triangleOffset += chart.indices.length / 3;
  }
  return {
    geometry: new Geometry(positions, indices, uvs),
    islands,
    corners: new Float32Array(cornerUVs),
    indices: new Uint32Array(indices),
    positions: new Float32Array(positions)
  };
}

function curvedAtlas() {
  return assemble([makeGrid()]);
}

function pinnedAndMovableAtlas() {
  const flat = {
    positions: [0,0,0, 1,0,0, 1,1,0, 0,1,0],
    uvs: [0.06,0.06, 0.26,0.06, 0.26,0.26, 0.06,0.26],
    indices: [0,1,2, 0,2,3]
  };
  const curved = makeGrid(7, 5, { offsetX: 4, uvOriginU: 0.5, uvOriginV: 0.08, uvScale: 0.35 });
  return assemble([flat, curved]);
}

function cornersForIsland(corners, island) {
  return island.cornerIndices.flatMap(corner => [corners[corner * 2], corners[corner * 2 + 1]]);
}

test('refines the currently authored curved UV layout and keeps every output corner in the 0–1 tile', () => {
  const data = curvedAtlas();
  const source = Array.from(data.corners);
  const sourcePositions = Array.from(data.positions);
  const sourceIndices = Array.from(data.indices);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);

  assert.equal(result.ok, true, result.reason);
  assert.equal(result.improvedCharts, 1);
  assert.ok(result.after < result.before);
  assert.ok(result.reductionPercent >= 1);
  assert.ok(result.cornerUVs.every(value => Number.isFinite(value) && value >= -1e-6 && value <= 1 + 1e-6));
  assert.notDeepEqual(Array.from(result.cornerUVs), source);
  assert.deepEqual(Array.from(data.corners), source, 'input UV coordinates must remain immutable');
  assert.deepEqual(Array.from(data.positions), sourcePositions, 'source mesh positions must remain immutable');
  assert.deepEqual(Array.from(data.indices), sourceIndices, 'source mesh topology must remain immutable');
});

test('whole-island pins remain byte-exact while an eligible neighboring chart improves', () => {
  const data = pinnedAndMovableAtlas();
  const fixedBefore = cornersForIsland(data.corners, data.islands[0]);
  const movableBefore = cornersForIsland(data.corners, data.islands[1]);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners, [0]);

  assert.equal(result.ok, true, result.reason);
  assert.equal(result.fixedCharts, 1);
  assert.equal(result.improvedCharts, 1);
  assert.deepEqual(cornersForIsland(result.cornerUVs, data.islands[0]), fixedBefore);
  assert.notDeepEqual(cornersForIsland(result.cornerUVs, data.islands[1]), movableBefore);
  assert.ok(result.after < result.before);
});

test('vertex-pin triangle constraints use the same exact fixed-chart policy', () => {
  const data = pinnedAndMovableAtlas();
  const pinnedBefore = cornersForIsland(data.corners, data.islands[0]);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners, new Uint32Array([1]));
  assert.equal(result.ok, true, result.reason);
  assert.deepEqual(cornersForIsland(result.cornerUVs, data.islands[0]), pinnedBefore);
  assert.equal(result.fixedCharts, 1);
});

test('identical inputs produce deterministic UV output and metrics', () => {
  const data = curvedAtlas();
  const first = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);
  const second = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);
  assert.equal(first.ok, true, first.reason);
  assert.equal(second.ok, true, second.reason);
  assert.deepEqual(Array.from(first.cornerUVs), Array.from(second.cornerUVs));
  assert.equal(first.before, second.before);
  assert.equal(first.after, second.after);
  assert.equal(first.iterationsPerChart, second.iterationsPerChart);
});

test('rejects atlases larger than the eight-chart limit before optimization', () => {
  const data = curvedAtlas();
  const islands = Array.from({ length: UV_ATLAS_STRETCH_EDIT_LIMITS.maxCharts + 1 }, (_, id) => ({
    id,
    triangleIndices: data.islands[0].triangleIndices,
    cornerIndices: data.islands[0].cornerIndices,
    minU: 0, minV: 0, maxU: 1, maxV: 1
  }));
  const result = optimizeExistingUVLayout(data.geometry, islands, data.corners);
  assert.equal(result.ok, false);
  assert.match(result.reason, /1–8/);
});

test('rejects atlases above the 512-triangle limit', () => {
  const data = assemble([makeGrid(19, 16)]);
  assert.ok(data.indices.length / 3 > UV_ATLAS_STRETCH_EDIT_LIMITS.maxTriangles);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);
  assert.equal(result.ok, false);
  assert.match(result.reason, /512 triangles/);
});

test('rejects incomplete or duplicated triangle ownership', () => {
  const data = curvedAtlas();
  const broken = [{ ...data.islands[0], triangleIndices: [...data.islands[0].triangleIndices.slice(1)], cornerIndices: data.islands[0].cornerIndices.slice(3) }];
  const result = optimizeExistingUVLayout(data.geometry, broken, data.corners);
  assert.equal(result.ok, false);
  assert.match(result.reason, /complete|partition|every triangle/i);
});

test('rejects non-finite current UV coordinates without changing the source array', () => {
  const data = curvedAtlas();
  const source = new Float32Array(data.corners);
  source[3] = Number.NaN;
  const before = Array.from(source);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, source);
  assert.equal(result.ok, false);
  assert.match(result.reason, /non-finite/);
  assert.ok(Number.isNaN(source[3]));
  assert.equal(source.length, before.length);
});

test('rejects a chart that is already optimal rather than committing a no-op', () => {
  const flat = {
    positions: [0,0,0, 1,0,0, 1,1,0, 0,1,0],
    uvs: [0.1,0.1, 0.5,0.1, 0.5,0.5, 0.1,0.5],
    indices: [0,1,2, 0,2,3]
  };
  const data = assemble([flat]);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);
  assert.equal(result.ok, false);
  assert.match(result.reason, /no eligible|measurable improvement/i);
});

test('mixed-winding charts are measured but remain exact fixed obstacles', () => {
  const curved = makeGrid(7, 5);
  const flat = {
    positions: [0,0,0, 1,0,0, 1,1,0, 0,1,0],
    uvs: [0.65,0.65, 0.85,0.65, 0.85,0.85, 0.65,0.85],
    indices: [0,1,2, 0,2,3]
  };
  const data = assemble([curved, flat]);
  const secondIsland = data.islands[1];
  const flippedCorner = (secondIsland.triangleIndices[1] * 3 + 2) * 2;
  data.corners[flippedCorner] = 0.95;
  data.corners[flippedCorner + 1] = 0.70;
  const fixedBefore = cornersForIsland(data.corners, secondIsland);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);

  assert.equal(result.ok, true, result.reason);
  assert.equal(result.fixedCharts, 1);
  assert.deepEqual(cornersForIsland(result.cornerUVs, secondIsland), fixedBefore);
  assert.notDeepEqual(cornersForIsland(result.cornerUVs, data.islands[0]), cornersForIsland(data.corners, data.islands[0]));
});

test('charts with ambiguous per-vertex UV seams remain byte-exact fixed obstacles', () => {
  const curved = makeGrid(7, 5);
  const flat = {
    positions: [0,0,0, 1,0,0, 1,1,0, 0,1,0],
    uvs: [0.65,0.65, 0.85,0.65, 0.85,0.85, 0.65,0.85],
    indices: [0,1,2, 0,2,3]
  };
  const data = assemble([curved, flat]);
  const seamCorner = (data.islands[1].triangleIndices[1] * 3 + 2) * 2;
  data.corners[seamCorner] += 0.015;
  data.corners[seamCorner + 1] += 0.01;
  const fixedBefore = cornersForIsland(data.corners, data.islands[1]);
  const result = optimizeExistingUVLayout(data.geometry, data.islands, data.corners);

  assert.equal(result.ok, true, result.reason);
  assert.equal(result.fixedCharts, 1);
  assert.deepEqual(cornersForIsland(result.cornerUVs, data.islands[1]), fixedBefore);
  assert.notDeepEqual(cornersForIsland(result.cornerUVs, data.islands[0]), cornersForIsland(data.corners, data.islands[0]));
});


test('Scene UI, Help, CommandBus commit and offline release expose existing-layout refinement', () => {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const main = readFileSync(resolve(root, 'src/main.js'), 'utf8');
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const worker = readFileSync(resolve(root, 'sw.js'), 'utf8');
  const release = JSON.parse(readFileSync(resolve(root, 'version.json'), 'utf8')).version;

  assert.match(main, /import \{ optimizeExistingUVLayout \} from '\.\/core\/UVAtlasStretchEditing\.js'/);
  assert.match(main, /#uv-optimize-stretch'\)\.addEventListener\('click'/);
  assert.match(main, /run\('object\.set_uv_corner_overrides', \{ cornerUVs: Array\.from\(result\.cornerUVs\), object \}\)/);
  assert.match(html, /id="uv-optimize-stretch"[^>]*>Optimize Existing UV Stretch<\/button>/);
  assert.match(html, /The separate Optimize Existing UV Stretch action refines the currently authored chart shapes/);
  assert.match(worker, /'\.\/src\/core\/UVAtlasStretchEditing\.js'/);
  assert.equal(release, '0.1.290');
  assert.match(html, /APP_RELEASE = '0\.1\.290'/);
  assert.match(worker, /\|\| '0\.1\.290'/);
});
