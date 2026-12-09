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

function makeLShapeSilhouetteFixture() {
  const triangles = [
    [[0, 0], [0.6, 0], [0.6, 0.2]],
    [[0, 0], [0.6, 0.2], [0, 0.2]],
    [[0, 0.2], [0.2, 0.2], [0.2, 0.6]],
    [[0, 0.2], [0.2, 0.6], [0, 0.6]],
    [[1.1, 0], [1.44, 0], [1.44, 0.34]],
    [[1.1, 0], [1.44, 0.34], [1.1, 0.34]]
  ];
  const corners = triangles.flatMap(triangle => triangle.flat());
  return {
    corners: new Float32Array(corners),
    islands: [
      { id: 0, triangleIndices: [0, 1, 2, 3], cornerIndices: Array.from({ length: 12 }, (_, index) => index), minU: 0, maxU: 0.6, minV: 0, maxV: 0.6, width: 0.6, height: 0.6 },
      { id: 1, triangleIndices: [4, 5], cornerIndices: Array.from({ length: 6 }, (_, index) => index + 12), minU: 1.1, maxU: 1.44, minV: 0, maxV: 0.34, width: 0.34, height: 0.34 }
    ]
  };
}

function triangleDistanceSquared(first, second) {
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const pointSegment = (p, a, b) => {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const length = dx * dx + dy * dy;
    const t = length ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / length)) : 0;
    return (p[0] - a[0] - dx * t) ** 2 + (p[1] - a[1] - dy * t) ** 2;
  };
  const inside = (p, tri) => {
    const values = [cross(tri[0], tri[1], p), cross(tri[1], tri[2], p), cross(tri[2], tri[0], p)];
    return values.every(value => value >= -1e-10) || values.every(value => value <= 1e-10);
  };
  const intersect = (a, b, c, d) => {
    const o1 = cross(a, b, c), o2 = cross(a, b, d), o3 = cross(c, d, a), o4 = cross(c, d, b);
    return ((o1 > 1e-10 && o2 < -1e-10) || (o1 < -1e-10 && o2 > 1e-10))
      && ((o3 > 1e-10 && o4 < -1e-10) || (o3 < -1e-10 && o4 > 1e-10));
  };
  if (inside(first[0], second) || inside(second[0], first)) return 0;
  let result = Infinity;
  for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) {
    const p = first[a], q = first[(a + 1) % 3], r = second[b], s = second[(b + 1) % 3];
    if (intersect(p, q, r, s)) return 0;
    result = Math.min(result, pointSegment(p, r, s), pointSegment(q, r, s), pointSegment(r, p, q), pointSegment(s, p, q));
  }
  return result;
}

test('bounded polygon silhouette packing nests a chart inside a concave UV gap with exact padding', () => {
  const data = makeLShapeSilhouetteFixture();
  const rectangleOnly = packUVIslands(data.corners, data.islands, { padding: 0.015, maxPolygonIslands: 0 });
  const polygonal = packUVIslands(data.corners, data.islands, { padding: 0.015 });
  assert.ok(rectangleOnly instanceof Float32Array);
  assert.ok(polygonal instanceof Float32Array);
  const firstBounds = bounds(polygonal, data.islands[0]);
  const secondBounds = bounds(polygonal, data.islands[1]);
  const bboxOverlap = firstBounds.minU < secondBounds.maxU && firstBounds.maxU > secondBounds.minU
    && firstBounds.minV < secondBounds.maxV && firstBounds.maxV > secondBounds.minV;
  assert.ok(bboxOverlap, 'polygon-aware packing should use the empty upper-right concavity of the L chart');
  const baselineScale = packedScale(data.corners, rectangleOnly, data.islands[0]);
  const polygonScale = packedScale(data.corners, polygonal, data.islands[0]);
  assert.ok(polygonScale > baselineScale * 1.2,
    `expected silhouette scale ${polygonScale.toFixed(4)} to beat rectangle scale ${baselineScale.toFixed(4)}`);
  const triangles = data.islands.map(island => island.triangleIndices.map(triangle => {
    const base = triangle * 6;
    return [[polygonal[base], polygonal[base + 1]], [polygonal[base + 2], polygonal[base + 3]], [polygonal[base + 4], polygonal[base + 5]]];
  }));
  const minimumGap = 0.03 - 1e-4;
  for (const first of triangles[0]) for (const second of triangles[1]) {
    assert.ok(triangleDistanceSquared(first, second) >= minimumGap ** 2,
      'polygonal placements must retain the full inter-chart UV padding');
  }
  assert.ok(polygonal.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
});

test('polygon silhouette search skips charts without triangle ownership and stays bounded by the chart cap', () => {
  const data = makeLShapeSilhouetteFixture();
  const stripped = data.islands.map(({ triangleIndices, ...island }) => island);
  const fallback = packUVIslands(data.corners, stripped, { padding: 0.015 });
  assert.ok(fallback instanceof Float32Array);
  const polygonOff = packUVIslands(data.corners, data.islands, { padding: 0.015, maxPolygonIslands: 1 });
  assert.ok(polygonOff instanceof Float32Array);
  assert.deepEqual(Array.from(fallback), Array.from(polygonOff));
});


test('polygon silhouette packing is deterministic across repeated runs', () => {
  const data = makeLShapeSilhouetteFixture();
  const first = packUVIslands(data.corners, data.islands, { padding: 0.015 });
  const second = packUVIslands(data.corners, data.islands, { padding: 0.015 });
  assert.ok(first instanceof Float32Array);
  assert.deepEqual(Array.from(first), Array.from(second));
});

function makeDenseLShapeFixture() {
  const triangles = [];
  const appendGridRectangle = (x0, y0, x1, y1, columns, rows) => {
    for (let row = 0; row < rows; row++) {
      const lowY = y0 + (y1 - y0) * row / rows;
      const highY = y0 + (y1 - y0) * (row + 1) / rows;
      for (let column = 0; column < columns; column++) {
        const lowX = x0 + (x1 - x0) * column / columns;
        const highX = x0 + (x1 - x0) * (column + 1) / columns;
        const lowerLeft = [lowX, lowY], lowerRight = [highX, lowY];
        const upperRight = [highX, highY], upperLeft = [lowX, highY];
        triangles.push([lowerLeft, lowerRight, upperRight], [lowerLeft, upperRight, upperLeft]);
      }
    }
  };
  appendGridRectangle(0, 0, 0.6, 0.2, 30, 10);
  appendGridRectangle(0, 0.2, 0.2, 0.6, 10, 20);
  const firstCount = triangles.length;
  appendGridRectangle(1.1, 0, 1.44, 0.34, 20, 20);
  const corners = new Float32Array(triangles.flat(2));
  const makeIsland = (id, firstTriangle, triangleCount, minU, maxU, minV, maxV) => {
    const triangleIndices = Array.from({ length: triangleCount }, (_, index) => firstTriangle + index);
    const cornerIndices = triangleIndices.flatMap(index => [index * 3, index * 3 + 1, index * 3 + 2]);
    return { id, triangleIndices, cornerIndices, minU, maxU, minV, maxV, width: maxU - minU, height: maxV - minV };
  };
  return {
    corners,
    islands: [
      makeIsland(0, 0, firstCount, 0, 0.6, 0, 0.6),
      makeIsland(1, firstCount, triangles.length - firstCount, 1.1, 1.44, 0, 0.34)
    ],
    triangleTotal: triangles.length
  };
}

test('polygon silhouette broadphase expands the bounded triangle budget for dense concave charts', () => {
  const data = makeDenseLShapeFixture();
  assert.equal(data.triangleTotal, 1800);
  const rectangleOnly = packUVIslands(data.corners, data.islands, { padding: 0.015, maxPolygonIslands: 0 });
  const polygonal = packUVIslands(data.corners, data.islands, { padding: 0.015 });
  assert.ok(rectangleOnly instanceof Float32Array);
  assert.ok(polygonal instanceof Float32Array, '1,800 triangles must remain inside the expanded polygon budget');
  const firstBounds = bounds(polygonal, data.islands[0]);
  const secondBounds = bounds(polygonal, data.islands[1]);
  const boundsOverlap = firstBounds.minU < secondBounds.maxU && firstBounds.maxU > secondBounds.minU
    && firstBounds.minV < secondBounds.maxV && firstBounds.maxV > secondBounds.minV;
  assert.ok(boundsOverlap, 'dense chart should still use the L-shaped empty region');
  assert.ok(polygonal.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
  const fallbackAtOldLimit = packUVIslands(data.corners, data.islands, {
    padding: 0.015, maxPolygonTriangles: 1200
  });
  assert.ok(fallbackAtOldLimit instanceof Float32Array);
  assert.deepEqual(Array.from(fallbackAtOldLimit), Array.from(rectangleOnly),
    'explicitly lowering the triangle cap should preserve rectangle fallback behavior');
  const fallbackAtTightBroadphaseBudget = packUVIslands(data.corners, data.islands, {
    padding: 0.015, maxPolygonBroadphaseChecks: 10000
  });
  assert.ok(fallbackAtTightBroadphaseBudget instanceof Float32Array);
  assert.deepEqual(Array.from(fallbackAtTightBroadphaseBudget), Array.from(rectangleOnly),
    'broadphase budget exhaustion should abandon only polygon packing and keep the deterministic fallback');
});

function makeAngularSilhouetteFixture() {
  const rectangles = [
    [0.5422284381464124, 0.2643182840198278, 1],
    [0.22542266294360158, 0.49134882543236014, 2],
    [0.14949316587299108, 0.34523736745119094, 1],
    [0.4866491758078337, 0.4726741613075137, 2]
  ];
  const corners = [];
  const islands = [];
  rectangles.forEach(([width, height, kind], id) => {
    const x = 0.1 + id * 0.03, y = 0.1 + id * 0.02;
    const points = kind === 1
      ? [[x, y], [x + width, y + height * 0.2], [x + width * 0.7, y + height], [x + width * 0.2, y + height * 0.7]]
      : [[x, y], [x + width, y + height * 0.1], [x + width * 0.85, y + height], [x + width * 0.1, y + height * 0.8]];
    const firstCorner = corners.length / 2;
    corners.push(...[points[0], points[1], points[2], points[0], points[2], points[3]].flat());
    islands.push({
      id,
      triangleIndices: [id * 2, id * 2 + 1],
      cornerIndices: Array.from({ length: 6 }, (_, index) => firstCorner + index),
      minU: Math.min(...points.map(point => point[0])),
      maxU: Math.max(...points.map(point => point[0])),
      minV: Math.min(...points.map(point => point[1])),
      maxV: Math.max(...points.map(point => point[1]))
    });
  });
  return { corners: new Float32Array(corners), islands };
}

function islandRotationDegrees(source, output, island) {
  const [first, second] = island.cornerIndices;
  const angle = values => Math.atan2(
    values[second * 2 + 1] - values[first * 2 + 1],
    values[second * 2] - values[first * 2]
  ) * 180 / Math.PI;
  return ((angle(output) - angle(source) + 540) % 360) - 180;
}

function makeExpandedAngularSilhouetteFixture(chartCount = 12) {
  const base = makeAngularSilhouetteFixture();
  const corners = Array.from(base.corners);
  const islands = [...base.islands];
  for (let id = islands.length; id < chartCount; id++) {
    const width = 0.012 + (id % 4) * 0.003;
    const height = 0.011 + ((id + 1) % 5) * 0.0025;
    const x = 2.0 + id * 0.42, y = 1.0 + id * 0.17;
    const skew = 0.12 + (id % 3) * 0.07;
    const points = [
      [x, y],
      [x + width, y + height * skew],
      [x + width * (0.78 + (id % 3) * 0.04), y + height],
      [x + width * 0.08, y + height * 0.82]
    ];
    const firstCorner = corners.length / 2;
    corners.push(...[points[0], points[1], points[2], points[0], points[2], points[3]].flat());
    const triangleStart = corners.length / 6 - 2;
    islands.push({
      id,
      triangleIndices: [triangleStart, triangleStart + 1],
      cornerIndices: Array.from({ length: 6 }, (_, index) => firstCorner + index),
      minU: Math.min(...points.map(point => point[0])),
      maxU: Math.max(...points.map(point => point[0])),
      minV: Math.min(...points.map(point => point[1])),
      maxV: Math.max(...points.map(point => point[1]))
    });
  }
  return { corners: new Float32Array(corners), islands };
}

test('bounded angular silhouette packing uses non-orthogonal chart rotations without flipping or shrinking the source shape', () => {
  const data = makeAngularSilhouetteFixture();
  const original = Array.from(data.corners);
  const packed = packUVIslands(data.corners, data.islands, { padding: 0.01 });
  const repeated = packUVIslands(data.corners, data.islands, { padding: 0.01 });
  const orthogonal = packUVIslands(data.corners, data.islands, { padding: 0.01, maxPolygonAngleIslands: 0 });
  assert.ok(packed instanceof Float32Array);
  assert.ok(orthogonal instanceof Float32Array);
  assert.deepEqual(Array.from(packed), Array.from(repeated), 'arbitrary-angle placement must be deterministic');
  assert.deepEqual(Array.from(data.corners), original, 'candidate search must not mutate source UV coordinates');
  assert.ok(packed.every(value => Number.isFinite(value) && value >= 0 && value <= 1));

  const rotations = data.islands.map(island => islandRotationDegrees(data.corners, packed, island));
  assert.ok(rotations.some(angle => Math.min(Math.abs(angle), Math.abs(Math.abs(angle) - 90), Math.abs(Math.abs(angle) - 180)) > 1,
    `expected at least one non-orthogonal placement; got ${rotations.map(value => value.toFixed(2)).join(', ')}`));
  const firstIsland = data.islands[0];
  const packingScale = values => {
    const first = firstIsland.cornerIndices[0], second = firstIsland.cornerIndices[1];
    const sourceLength = Math.hypot(
      data.corners[second * 2] - data.corners[first * 2],
      data.corners[second * 2 + 1] - data.corners[first * 2 + 1]
    );
    const packedLength = Math.hypot(
      values[second * 2] - values[first * 2],
      values[second * 2 + 1] - values[first * 2 + 1]
    );
    return packedLength / sourceLength;
  };
  assert.ok(packingScale(packed) >= packingScale(orthogonal) - 1e-5,
    'compactness tie-breaks must never sacrifice the best established uniform scale');
  assert.ok(Math.abs(rotations[2] / 15 - Math.round(rotations[2] / 15)) < 0.002,
    `the non-orthogonal candidate must use the documented 15° angular search, got ${rotations[2]}`);

  for (const island of data.islands) {
    const anchor = island.cornerIndices[0];
    const sourceAnchor = [data.corners[anchor * 2], data.corners[anchor * 2 + 1]];
    const packedAnchor = [packed[anchor * 2], packed[anchor * 2 + 1]];
    let uniformScale = null;
    for (const corner of island.cornerIndices.slice(1)) {
      const sourceDistance = Math.hypot(
        data.corners[corner * 2] - sourceAnchor[0], data.corners[corner * 2 + 1] - sourceAnchor[1]
      );
      if (sourceDistance <= 1e-10) continue;
      const packedDistance = Math.hypot(
        packed[corner * 2] - packedAnchor[0], packed[corner * 2 + 1] - packedAnchor[1]
      );
      const ratio = packedDistance / sourceDistance;
      if (uniformScale === null) uniformScale = ratio;
      else assert.ok(Math.abs(ratio - uniformScale) < 1e-4,
        `island ${island.id} must preserve every corner distance under rigid rotation and uniform scale`);
    }
    for (const triangle of island.triangleIndices) {
      const offset = triangle * 6;
      const signedArea = values => {
        const ax = values[offset], ay = values[offset + 1];
        const bx = values[offset + 2], by = values[offset + 3];
        const cx = values[offset + 4], cy = values[offset + 5];
        return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
      };
      assert.equal(Math.sign(signedArea(packed)), Math.sign(signedArea(data.corners)),
        `island ${island.id} triangle ${triangle} must preserve winding`);
    }
  }

  const triangles = data.islands.map(island => island.triangleIndices.map(triangle => {
    const offset = triangle * 6;
    return [[packed[offset], packed[offset + 1]], [packed[offset + 2], packed[offset + 3]], [packed[offset + 4], packed[offset + 5]]];
  }));
  const requiredGap = 0.02 - 1e-4;
  for (let firstIsland = 0; firstIsland < triangles.length; firstIsland++) {
    for (let secondIsland = firstIsland + 1; secondIsland < triangles.length; secondIsland++) {
      for (const first of triangles[firstIsland]) for (const second of triangles[secondIsland]) {
        assert.ok(triangleDistanceSquared(first, second) >= requiredGap ** 2,
          'all independently packed silhouettes must preserve the exact configured triangle padding');
      }
    }
  }
});

test('angular atlas search obeys chart, triangle and candidate budgets and retains deterministic orthogonal fallbacks', () => {
  const data = makeAngularSilhouetteFixture();
  const expectedFallback = packUVIslands(data.corners, data.islands, { padding: 0.01, maxPolygonAngleIslands: 0 });
  const islandLimited = packUVIslands(data.corners, data.islands, { padding: 0.01, maxPolygonAngleIslands: 3 });
  const triangleLimited = packUVIslands(data.corners, data.islands, { padding: 0.01, maxPolygonAngleTriangles: 7 });
  const candidateBudgetFallback = packUVIslands(data.corners, data.islands, {
    padding: 0.01, maxPolygonAngleCandidates: 24
  });
  const pairBudgetFallback = packUVIslands(data.corners, data.islands, {
    padding: 0.01, maxPolygonAnglePairChecks: 1000
  });
  const broadphaseBudgetFallback = packUVIslands(data.corners, data.islands, {
    padding: 0.01, maxPolygonAngleBroadphaseChecks: 10000
  });
  assert.ok(expectedFallback instanceof Float32Array);
  assert.ok(islandLimited instanceof Float32Array);
  assert.ok(triangleLimited instanceof Float32Array);
  assert.ok(candidateBudgetFallback instanceof Float32Array);
  assert.ok(pairBudgetFallback instanceof Float32Array);
  assert.ok(broadphaseBudgetFallback instanceof Float32Array);
  assert.deepEqual(Array.from(islandLimited), Array.from(expectedFallback), 'more than the configured chart cap must use the orthogonal fallback');
  assert.deepEqual(Array.from(triangleLimited), Array.from(expectedFallback), 'over-budget triangle sets must use the orthogonal fallback');
  assert.deepEqual(Array.from(candidateBudgetFallback), Array.from(expectedFallback), 'the minimum candidate cap must retain the orthogonal fallback without mutating source UVs');
  assert.deepEqual(Array.from(pairBudgetFallback), Array.from(expectedFallback), 'the aggregate exact triangle-distance budget must retain the orthogonal fallback');
  assert.deepEqual(Array.from(broadphaseBudgetFallback), Array.from(expectedFallback), 'the aggregate broadphase budget must retain the orthogonal fallback');
});


test('angular atlas search keeps the 8-chart cap and safely falls back on larger charts', () => {
  const data = makeExpandedAngularSilhouetteFixture(9);
  assert.equal(data.islands.length, 9);
  assert.equal(data.corners.length / 6, 18);
  const standard = packUVIslands(data.corners, data.islands, { padding: 0.008 });
  const angularDisabled = packUVIslands(data.corners, data.islands, {
    padding: 0.008, maxPolygonAngleIslands: 0
  });
  const chartLimited = packUVIslands(data.corners, data.islands, {
    padding: 0.008, maxPolygonAngleIslands: 8
  });
  const triangleLimited = packUVIslands(data.corners, data.islands, {
    padding: 0.008, maxPolygonAngleTriangles: 17
  });
  assert.ok(standard instanceof Float32Array);
  assert.deepEqual(Array.from(standard), Array.from(angularDisabled));
  assert.deepEqual(Array.from(chartLimited), Array.from(angularDisabled));
  assert.deepEqual(Array.from(triangleLimited), Array.from(angularDisabled));
  assert.ok(standard.every(value => Number.isFinite(value) && value >= 0 && value <= 1));
});
