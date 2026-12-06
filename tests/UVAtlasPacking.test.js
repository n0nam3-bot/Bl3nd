import test from 'node:test';
import assert from 'node:assert/strict';
import { packUVIslands } from '../src/core/UVMapping.js';

const RECTANGLES = [
  [0.403, 0.218],
  [0.183, 0.655],
  [0.643, 0.563],
  [0.199, 0.673],
  [0.102, 0.497],
  [0.104, 0.09]
];

function makeFixture(rectangles = RECTANGLES) {
  const corners = [];
  const islands = [];
  rectangles.forEach(([width, height], id) => {
    const offset = corners.length / 2;
    const baseU = 0.08 + (id % 3) * 0.04;
    const baseV = 0.06 + (id % 2) * 0.03;
    corners.push(baseU, baseV, baseU + width, baseV, baseU, baseV + height);
    islands.push({
      id,
      cornerIndices: [offset, offset + 1, offset + 2],
      minU: baseU,
      maxU: baseU + width,
      minV: baseV,
      maxV: baseV + height,
      width,
      height
    });
  });
  return { corners: new Float32Array(corners), islands };
}

function bounds(values, island) {
  const us = island.cornerIndices.map(corner => values[corner * 2]);
  const vs = island.cornerIndices.map(corner => values[corner * 2 + 1]);
  return { minU: Math.min(...us), maxU: Math.max(...us), minV: Math.min(...vs), maxV: Math.max(...vs) };
}

function packedScale(source, output, island) {
  const originalArea = (island.maxU - island.minU) * (island.maxV - island.minV);
  const next = bounds(output, island);
  const packedArea = (next.maxU - next.minU) * (next.maxV - next.minV);
  return Math.sqrt(packedArea / originalArea);
}

function legacySingleShelfScale(rectangles, padding = 0.01) {
  const items = rectangles.map(([width, height], id) => ({ width, height, id }))
    .sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height)
      || b.width * b.height - a.width * a.height || a.id - b.id);
  const gap = padding * 2;
  const attempt = scale => {
    let x = padding, y = padding, rowHeight = 0;
    for (const item of items) {
      const options = [
        { width: item.width * scale, height: item.height * scale },
        { width: item.height * scale, height: item.width * scale }
      ];
      let candidates = options.filter(option => x + option.width + padding <= 1 + 1e-9
        && y + option.height + padding <= 1 + 1e-9);
      if (!candidates.length) {
        y += rowHeight + gap;
        x = padding;
        rowHeight = 0;
        candidates = options.filter(option => x + option.width + padding <= 1 + 1e-9
          && y + option.height + padding <= 1 + 1e-9);
      }
      if (!candidates.length) return false;
      candidates.sort((a, b) => Math.max(rowHeight, a.height) - Math.max(rowHeight, b.height)
        || a.width - b.width);
      const chosen = candidates[0];
      x += chosen.width + gap;
      rowHeight = Math.max(rowHeight, chosen.height);
    }
    return true;
  };
  let low = 0, high = 4;
  for (let iteration = 0; iteration < 28; iteration++) {
    const middle = (low + high) * 0.5;
    if (attempt(middle)) low = middle;
    else high = middle;
  }
  return low;
}

test('multi-heuristic atlas packer beats the legacy single shelf ordering on a mixed chart set', () => {
  const data = makeFixture();
  const original = Array.from(data.corners);
  const packed = packUVIslands(data.corners, data.islands, { padding: 0.01 });
  assert.ok(packed instanceof Float32Array);
  const scale = packedScale(data.corners, packed, data.islands[0]);
  const legacy = legacySingleShelfScale(RECTANGLES);
  assert.ok(scale > legacy * 1.08, `expected ${scale.toFixed(4)} to exceed legacy ${legacy.toFixed(4)}`);
  assert.deepEqual(Array.from(data.corners), original, 'packing must not mutate source UV coordinates');
});

test('atlas packing is deterministic, bounded to the tile and preserves island shape/orientation', () => {
  const data = makeFixture();
  const first = packUVIslands(data.corners, data.islands, { padding: 0.012 });
  const second = packUVIslands(data.corners, data.islands, { padding: 0.012 });
  assert.deepEqual(Array.from(first), Array.from(second));
  assert.ok(first.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
  for (const island of data.islands) {
    const next = bounds(first, island);
    const originalAspect = island.width / island.height;
    const nextAspect = (next.maxU - next.minU) / (next.maxV - next.minV);
    assert.ok(Math.abs(nextAspect - originalAspect) < 1e-4
      || Math.abs(nextAspect - 1 / originalAspect) < 1e-4, `island ${island.id} changed aspect ratio`);
    const corners = island.cornerIndices;
    const area = values => {
      const a = corners[0] * 2, b = corners[1] * 2, c = corners[2] * 2;
      return (values[b] - values[a]) * (values[c + 1] - values[a + 1])
        - (values[b + 1] - values[a + 1]) * (values[c] - values[a]);
    };
    const oldArea = area(data.corners);
    const newArea = area(first);
    assert.ok(Math.sign(oldArea) === Math.sign(newArea), `island ${island.id} flipped orientation`);
  }
});

test('packer validates duplicate island IDs, malformed bounds and unsupported coordinates', () => {
  const data = makeFixture([[0.3, 0.2], [0.2, 0.3]]);
  const duplicate = data.islands.map(island => ({ ...island, id: 0 }));
  assert.equal(packUVIslands(data.corners, duplicate), null);
  const malformed = data.islands.map(island => ({ ...island }));
  malformed[1].maxU = Number.NaN;
  assert.equal(packUVIslands(data.corners, malformed), null);
  const invalidCorners = new Float32Array(data.corners);
  invalidCorners[0] = Number.POSITIVE_INFINITY;
  assert.equal(packUVIslands(invalidCorners, data.islands), null);
  assert.equal(packUVIslands(data.corners, [data.islands[0]]), null, 'every corner must belong to one chart');
  const staleBounds = data.islands.map(island => ({ ...island }));
  staleBounds[0].maxU -= 0.05;
  assert.equal(packUVIslands(data.corners, staleBounds), null, 'corner coordinates must fit their declared chart bounds');
});

test('strategy and iteration limits are clamped and single-strategy mode remains deterministic', () => {
  const data = makeFixture();
  const first = packUVIslands(data.corners, data.islands, { maxStrategies: -4, maxIterations: 1 });
  const second = packUVIslands(data.corners, data.islands, { maxStrategies: 1, maxIterations: 8 });
  assert.deepEqual(Array.from(first), Array.from(second));
  assert.equal(packUVIslands(data.corners, data.islands, { maxIslands: 2 }), null);
});


test('bounded MaxRects placement improves a mixed-size atlas beyond the six shelf orderings', () => {
  const data = makeFixture([
    [0.179, 0.152], [0.082, 0.300], [0.042, 0.191], [0.309, 0.064],
    [0.206, 0.225], [0.052, 0.154], [0.251, 0.176], [0.258, 0.087]
  ]);
  const shelf = packUVIslands(data.corners, data.islands, { padding: 0.018, maxRectsIslands: 0 });
  const improved = packUVIslands(data.corners, data.islands, { padding: 0.018 });
  assert.ok(shelf instanceof Float32Array);
  assert.ok(improved instanceof Float32Array);
  const shelfScale = packedScale(data.corners, shelf, data.islands[0]);
  const improvedScale = packedScale(data.corners, improved, data.islands[0]);
  assert.ok(improvedScale > shelfScale * 1.1,
    `expected MaxRects scale ${improvedScale.toFixed(4)} to beat shelf ${shelfScale.toFixed(4)} by at least 10%`);
  assert.ok(improved.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
});

test('MaxRects stays off for larger atlases and retains the bounded shelf fallback', () => {
  const rectangles = Array.from({ length: 65 }, (_, index) => [0.055 + (index % 3) * 0.002, 0.061 + (index % 4) * 0.001]);
  const data = makeFixture(rectangles);
  const standard = packUVIslands(data.corners, data.islands, { padding: 0.006 });
  const shelfOnly = packUVIslands(data.corners, data.islands, { padding: 0.006, maxRectsIslands: 64 });
  assert.ok(standard instanceof Float32Array);
  assert.deepEqual(Array.from(standard), Array.from(shelfOnly));
});
