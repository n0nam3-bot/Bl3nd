import test from 'node:test';
import assert from 'node:assert/strict';
import {
  UV_TRANSFORM_DEFAULTS,
  UV_TRANSFORM_LIMITS,
  normalizeUVTransform,
  isDefaultUVTransform,
  calculatePlanarUVBounds,
  normalizePlanarUVBounds,
  applyPlanarUVs,
  calculateBoxUVBounds,
  normalizeBoxUVBounds,
  calculateBoxUVs,
  applyBoxUVs,
  calculateCylinderUVBounds,
  normalizeCylinderUVBounds,
  calculateCylinderUVs,
  applyCylinderUVs,
  calculateSphereUVBounds,
  normalizeSphereUVBounds,
  calculateSphereUVs,
  applySphereUVs,
  applyUVCornerOverrides,
  normalizeUVCornerOverrides,
  buildUVIslands,
  findUVIslandAtPoint,
  readUVCornerCoordinates,
  translateUVIslandCorners,
  transformUVIslandCorners,
  analyzeUVOverlaps,
  packUVIslands,
  retargetUVCornerTransform,
  applyUVTransform,
  buildUVPreviewSegments
} from '../src/core/UVMapping.js';

class Attribute {
  constructor(array, itemSize = 2, normalized = false) { this.array = array; this.itemSize = itemSize; this.count = array.length / itemSize; this.normalized = normalized; this.needsUpdate = false; }
}
class Geometry {
  constructor() { this.attributes = {}; this.index = null; this.groups = []; this.drawRange = { start: 0, count: Infinity }; this.userData = {}; this.name = ''; this.morphAttributes = {}; this.disposed = false; }
  setAttribute(name, value) { this.attributes[name] = value; }
  getAttribute(name) { return this.attributes[name] || null; }
  getIndex() { return this.index; }
  setIndex(value) { this.index = value; }
  computeVertexNormals() {
    const positions = this.getAttribute('position');
    if (!positions) return;
    this.setAttribute('normal', new Attribute(new Float32Array(positions.count * 3), 3));
  }
  dispose() { this.disposed = true; }
}
const THREE = { BufferGeometry: Geometry, BufferAttribute: Attribute, Float32BufferAttribute: Attribute };

const cubePositions = new Float32Array([
  -1,-1,-1,  1,-1,-1,  1,1,-1, -1,1,-1,
  -1,-1, 1,  1,-1, 1,  1,1, 1, -1,1, 1
]);
const cubeIndices = new Uint32Array([
  0,2,1, 0,3,2,       // -Z
  4,5,6, 4,6,7,       // +Z
  0,1,5, 0,5,4,       // -Y
  3,7,6, 3,6,2,       // +Y
  1,2,6, 1,6,5,       // +X
  0,4,7, 0,7,3        // -X
]);

test('UV transforms normalize bounded scale, offset and rotation while retaining safe defaults', () => {
  assert.deepEqual(normalizeUVTransform(), { ...UV_TRANSFORM_DEFAULTS });
  assert.deepEqual(normalizeUVTransform({ scaleU: 99, scaleV: -2, offsetU: 9, offsetV: -9, rotation: 999 }), {
    scaleU: UV_TRANSFORM_LIMITS.scaleMax,
    scaleV: UV_TRANSFORM_LIMITS.scaleMin,
    offsetU: UV_TRANSFORM_LIMITS.offsetMax,
    offsetV: UV_TRANSFORM_LIMITS.offsetMin,
    rotation: UV_TRANSFORM_LIMITS.rotationMax
  });
  assert.equal(isDefaultUVTransform({ scaleU: 1, scaleV: 1, offsetU: 0, offsetV: 0, rotation: 0 }), true);
  assert.equal(isDefaultUVTransform({ scaleU: 2 }), false);
});

test('planar UV bounds choose the two largest local axes and preserve a stable source frame', () => {
  const positions = new Float32Array([0,0,0, 0,3,0, 0,0,2, 0,3,2]);
  const bounds = calculatePlanarUVBounds(positions);
  assert.deepEqual(bounds, { uAxis: 1, vAxis: 2, uMin: 0, uMax: 3, vMin: 0, vMax: 2 });
  assert.deepEqual(normalizePlanarUVBounds(bounds), bounds);
  assert.equal(normalizePlanarUVBounds({ uAxis: 0, vAxis: 0, uMin: 0, uMax: 1, vMin: 0, vMax: 1 }), null);
});

test('planar UV generation maps simple geometry into the 0–1 tile and accepts a retained projection frame', () => {
  const geometry = new Geometry();
  const positions = new Float32Array([0,0,0, 2,0,0, 0,1,0, 2,1,0]);
  assert.equal(applyPlanarUVs(THREE, geometry, positions), true);
  assert.deepEqual([...geometry.getAttribute('uv').array], [0,0, 1,0, 0,1, 1,1]);
  const retained = calculatePlanarUVBounds(positions);
  const second = new Geometry();
  assert.equal(applyPlanarUVs(THREE, second, new Float32Array([0,0,0, 1,0,0, 0,1,0]), retained), true);
  assert.deepEqual([...second.getAttribute('uv').array], [0,0, 0.5,0, 0,1]);
});

test('box UV bounds retain a stable frame for full 3D meshes and flat surfaces', () => {
  assert.deepEqual(calculateBoxUVBounds(cubePositions), {
    xMin: -1, xMax: 1, yMin: -1, yMax: 1, zMin: -1, zMax: 1
  });
  const plane = new Float32Array([-2,-1,0, 2,-1,0, 2,1,0, -2,1,0]);
  const planeBounds = calculateBoxUVBounds(plane);
  assert.deepEqual(planeBounds, { xMin: -2, xMax: 2, yMin: -1, yMax: 1, zMin: 0, zMax: 0 });
  assert.deepEqual(normalizeBoxUVBounds(planeBounds), planeBounds);
  assert.equal(normalizeBoxUVBounds({ xMin: 0, xMax: 1, yMin: 0, yMax: 0, zMin: 0, zMax: 0 }), null);
  assert.equal(normalizeBoxUVBounds({ xMin: 1, xMax: 0, yMin: 0, yMax: 1, zMin: 0, zMax: 1 }), null);
  assert.equal(calculateBoxUVBounds(new Float32Array([0,0,0, 1,1,1])), null);
});

test('box UV projection places each dominant face in its own square of the cross-shaped net', () => {
  const bounds = calculateBoxUVBounds(cubePositions);
  const uvs = calculateBoxUVs(cubePositions, cubeIndices, bounds);
  assert.ok(uvs instanceof Float32Array);
  assert.equal(uvs.length, cubeIndices.length * 2);
  const tiles = new Set();
  for (let triangle = 0; triangle < cubeIndices.length / 3; triangle++) {
    const tileCorners = [];
    for (let corner = 0; corner < 3; corner++) {
      const u = uvs[(triangle * 3 + corner) * 2];
      const v = uvs[(triangle * 3 + corner) * 2 + 1];
      assert.ok(Number.isFinite(u) && Number.isFinite(v));
      assert.ok(u >= 0 && u <= 1 && v >= 0 && v <= 1);
      tileCorners.push(`${Math.floor(u * 4)}:${Math.floor(v * 4)}`);
    }
    assert.equal(new Set(tileCorners).size, 1, `triangle ${triangle} must stay within one net tile`);
    tiles.add(tileCorners[0]);
  }
  assert.equal(tiles.size, 6);
});

test('box UV projection gives shared mesh vertices distinct corner UVs at hard seams', () => {
  const uvs = calculateBoxUVs(cubePositions, cubeIndices);
  const vertexZeroUVs = [];
  for (let corner = 0; corner < cubeIndices.length; corner++) {
    if (cubeIndices[corner] !== 0) continue;
    vertexZeroUVs.push(`${uvs[corner * 2].toFixed(4)}:${uvs[corner * 2 + 1].toFixed(4)}`);
  }
  assert.ok(vertexZeroUVs.length >= 3);
  assert.ok(new Set(vertexZeroUVs).size >= 3);

  // The +Y and +X faces meet at vertex 2. Their net edges should face one
  // another and retain the same vertical coordinate along the shared edge.
  const plusY = (7 * 3 + 2) * 2;
  const plusX = (8 * 3 + 1) * 2;
  assert.ok(uvs[plusY] < uvs[plusX]);
  assert.ok(Math.abs(uvs[plusY + 1] - uvs[plusX + 1]) < 1e-6);
});

test('box projection accepts a flat plane and rejects malformed or out-of-range indices', () => {
  const plane = new Float32Array([-2,-1,0, 2,-1,0, 2,1,0, -2,1,0]);
  const planeUVs = calculateBoxUVs(plane, new Uint16Array([0,1,2, 0,2,3]));
  assert.ok(planeUVs instanceof Float32Array);
  assert.equal(planeUVs.length, 12);
  assert.equal(calculateBoxUVs(cubePositions, new Uint16Array([0,1,999])), null);
  assert.equal(calculateBoxUVs(new Float32Array([0,0,0, NaN,1,0, 0,1,0]), new Uint16Array([0,1,2])), null);
});

test('applyBoxUVs splits only seam vertices while preserving indexed triangle order, normals and groups', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(cubePositions, 3));
  geometry.setIndex(new Attribute(cubeIndices, 1));
  geometry.groups = [{ start: 0, count: 6, materialIndex: 0 }, { start: 6, count: 30, materialIndex: 1 }];
  geometry.name = 'Cube';
  geometry.userData = { marker: 'retained' };
  const expanded = applyBoxUVs(THREE, geometry, cubePositions, cubeIndices);
  assert.ok(expanded);
  assert.notEqual(expanded, geometry);
  assert.equal(expanded.getIndex().count, cubeIndices.length);
  assert.equal(expanded.getAttribute('position').count, 24);
  assert.equal(expanded.getAttribute('uv').count, 24);
  assert.equal(expanded.getAttribute('normal').count, 24);
  assert.equal(buildUVPreviewSegments(expanded).triangles, cubeIndices.length / 3);
  assert.deepEqual(expanded.groups, geometry.groups);
  const splitIndices = expanded.getIndex().array;
  const splitPositions = expanded.getAttribute('position').array;
  assert.equal(expanded.userData.marker, 'retained');
  assert.ok(expanded.userData.bl3ndUVSourceVertices instanceof Uint32Array);
  assert.equal(expanded.userData.bl3ndUVSourceVertices.length, expanded.getAttribute('position').count);
  for (let vertex = 0; vertex < expanded.userData.bl3ndUVSourceVertices.length; vertex++) {
    const source = expanded.userData.bl3ndUVSourceVertices[vertex];
    assert.ok(Number.isInteger(source) && source >= 0 && source < cubePositions.length / 3);
    assert.deepEqual(
      [...splitPositions.slice(vertex * 3, vertex * 3 + 3)],
      [...cubePositions.slice(source * 3, source * 3 + 3)]
    );
  }
  assert.equal(expanded.name, 'Cube');
  for (let corner = 0; corner < cubeIndices.length; corner++) {
    const source = cubeIndices[corner] * 3;
    const target = splitIndices[corner] * 3;
    assert.deepEqual([...splitPositions.slice(target, target + 3)], [...cubePositions.slice(source, source + 3)]);
  }
});

const cylinderAngles = [-Math.PI + 0.08, -Math.PI / 2, 0, Math.PI / 2, Math.PI - 0.08];
const cylinderPositions = new Float32Array([
  ...cylinderAngles.flatMap(angle => [Math.cos(angle), Math.sin(angle), -1]),
  ...cylinderAngles.flatMap(angle => [Math.cos(angle), Math.sin(angle), 1]),
  0,0,1, 0,0,-1
]);
const cylinderIndices = new Uint32Array([
  0,5,9,       // side triangle crossing the longitude seam
  10,9,5,      // +Z cap
  11,0,4       // -Z cap
]);

test('cylinder bounds retain a Z-up axis and the unwrap keeps side seams continuous', () => {
  const bounds = calculateCylinderUVBounds(cylinderPositions);
  assert.equal(bounds.axis, 'z', 'equal dimensions prefer the app Z-up axis');
  assert.deepEqual(normalizeCylinderUVBounds(bounds), bounds);
  const uvs = calculateCylinderUVs(cylinderPositions, cylinderIndices, bounds);
  assert.ok(uvs instanceof Float32Array);
  assert.equal(uvs.length, cylinderIndices.length * 2);
  const seamU = [uvs[0], uvs[2], uvs[4]];
  assert.ok(Math.max(...seamU) - Math.min(...seamU) < 0.06, `seam triangle remains narrow: ${seamU}`);
  const sideV = [uvs[1], uvs[3], uvs[5]];
  assert.ok(Math.min(...sideV) >= 0.27 && Math.max(...sideV) <= 0.73);
  const topCenter = [uvs[6], uvs[7]];
  const bottomCenter = [uvs[12], uvs[13]];
  assert.ok(Math.abs(topCenter[0] - 0.25) < 0.001 && Math.abs(topCenter[1] - 0.82) < 1e-5);
  assert.ok(Math.abs(bottomCenter[0] - 0.75) < 0.001 && Math.abs(bottomCenter[1] - 0.18) < 1e-5);
  assert.equal(normalizeCylinderUVBounds({ ...bounds, axis: 'bad' }).axis, 'z');
});

test('applyCylinderUVs preserves indexed geometry, split attributes and material groups', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(cylinderPositions, 3));
  geometry.setIndex(new Attribute(cylinderIndices, 1));
  geometry.groups = [{ start: 0, count: 3, materialIndex: 1 }, { start: 3, count: 6, materialIndex: 0 }];
  const expanded = applyCylinderUVs(THREE, geometry, cylinderPositions, cylinderIndices);
  assert.ok(expanded);
  assert.equal(expanded.getIndex().count, cylinderIndices.length);
  assert.equal(expanded.getAttribute('uv').count, expanded.getAttribute('position').count);
  assert.deepEqual(expanded.groups, geometry.groups);
  assert.equal(buildUVPreviewSegments(expanded).triangles, 3);
});

const spherePositions = new Float32Array([
  -1,-0.04,0,  -1,0.04,0,  0,1,0,  1,0,0,  0,-1,0,  0,0,1,  0,0,-1
]);
const sphereIndices = new Uint32Array([0,1,5, 2,3,5, 0,5,6, 4,0,6]);

test('sphere longitude/latitude projection splits the seam and gives poles local triangle UVs', () => {
  const bounds = calculateSphereUVBounds(spherePositions);
  assert.deepEqual(normalizeSphereUVBounds(bounds), bounds);
  const uvs = calculateSphereUVs(spherePositions, sphereIndices, bounds);
  assert.ok(uvs instanceof Float32Array);
  assert.equal(uvs.length, sphereIndices.length * 2);
  const seamTriangleU = [uvs[0], uvs[2], uvs[4]];
  assert.ok(Math.max(...seamTriangleU) - Math.min(...seamTriangleU) < 0.03, `longitude seam stays continuous: ${seamTriangleU}`);
  assert.ok(uvs.every(Number.isFinite));
  for (let i = 1; i < uvs.length; i += 2) assert.ok(uvs[i] >= 0 && uvs[i] <= 1);
  assert.equal(calculateSphereUVs(spherePositions, new Uint32Array([0,1,999])), null);
  assert.equal(normalizeSphereUVBounds({ xMin: 1, xMax: -1, yMin: -1, yMax: 1, zMin: -1, zMax: 1 }), null);
});

test('applySphereUVs retains indexed triangles and material groups after seam duplication', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(spherePositions, 3));
  geometry.setIndex(new Attribute(sphereIndices, 1));
  geometry.groups = [{ start: 0, count: 6, materialIndex: 0 }, { start: 6, count: 6, materialIndex: 1 }];
  const expanded = applySphereUVs(THREE, geometry, spherePositions, sphereIndices);
  assert.ok(expanded);
  assert.equal(expanded.getIndex().count, sphereIndices.length);
  assert.ok(expanded.getAttribute('position').count >= spherePositions.length / 3);
  assert.equal(expanded.getAttribute('uv').count, expanded.getAttribute('position').count);
  assert.deepEqual(expanded.groups, geometry.groups);
  assert.equal(buildUVPreviewSegments(expanded).triangles, sphereIndices.length / 3);
});

test('UV transforms apply scale, offset and rotation about the tile center', () => {
  const geometry = new Geometry();
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1])));
  assert.equal(applyUVTransform(geometry, { scaleU: 2, scaleV: 1, offsetU: 0.25, offsetV: -0.25, rotation: 0 }), true);
  const values = [...geometry.getAttribute('uv').array];
  assert.deepEqual(values.map(value => Number(value.toFixed(4))), [-0.25,-0.25, 1.75,-0.25, -0.25,0.75]);
  assert.equal(geometry.getAttribute('uv').needsUpdate, true);
  assert.equal(applyUVTransform(new Geometry(), {}), false);
});

test('explicit UV seams split islands by geometric edge without changing UV coordinates', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(new Float32Array([
    0,0,0, 1,0,0, 1,1,0, 0,1,0
  ]), 3));
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 1,1, 0,1])));
  geometry.setIndex({ array: new Uint32Array([0,1,2, 0,2,3]), count: 6 });
  const joined = buildUVIslands(geometry);
  assert.equal(joined.islands.length, 1);
  const split = buildUVIslands(geometry, 25000, [[[0,0,0], [1,1,0]]]);
  assert.equal(split.islands.length, 2);
  assert.deepEqual(split.islands.map(island => island.triangleIndices), [[0], [1]]);
  const reversePair = buildUVIslands(geometry, 25000, [[[1,1,0], [0,0,0]]]);
  assert.equal(reversePair.islands.length, 2, 'seam endpoint order must not matter');
  const boundaryOnly = buildUVIslands(geometry, 25000, [[[0,0,0], [1,0,0]]]);
  assert.equal(boundaryOnly.islands.length, 1, 'a marked boundary edge with no adjacent face must not create a phantom island');
  assert.deepEqual([...geometry.getAttribute('uv').array], [0,0, 1,0, 1,1, 0,1], 'island detection must remain read-only');
});

test('UV preview segments honor geometry indices and enforce a sample cap', () => {
  const geometry = new Geometry();
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1, 1,1])));
  geometry.setIndex(new Attribute(new Uint32Array([0,1,2, 1,3,2]), 1));
  const preview = buildUVPreviewSegments(geometry, 1);
  assert.equal(preview.triangles, 2);
  assert.equal(preview.sampledTriangles, 1);
  assert.equal(preview.segments.length, 12);
  assert.deepEqual(buildUVPreviewSegments(new Geometry()), { segments: new Float32Array(), triangles: 0, sampledTriangles: 0 });
});


test('UV island detection joins matching shared edges but keeps seam-separated edges independent', () => {
  const positions = new Float32Array([
    0,0,0, 1,0,0, 0,1,0,
    1,0,0, 1,1,0, 0,1,0
  ]);
  const uv = new Float32Array([0,0, 1,0, 0,1, 1,0, 1,1, 0,1]);
  const connected = new Geometry();
  connected.setAttribute('position', new Attribute(positions, 3));
  connected.setAttribute('uv', new Attribute(uv, 2));
  connected.setIndex(new Attribute(new Uint32Array([0,1,2, 3,4,5]), 1));
  assert.equal(buildUVIslands(connected).islands.length, 1);

  const seamUV = new Float32Array([0,0, 1,0, 0,1, 0.2,0, 0.2,1, 0.8,1]);
  connected.setAttribute('uv', new Attribute(seamUV, 2));
  const separated = buildUVIslands(connected);
  assert.equal(separated.islands.length, 2);
  assert.equal(separated.islands[0].triangleIndices.length, 1);
  assert.equal(separated.islands[1].triangleIndices.length, 1);
  assert.equal(buildUVIslands(connected, 1).truncated, true);
});

test('UV island hit-testing and drag translation operate on triangle-corner coordinates', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(new Float32Array([0,0,0, 1,0,0, 0,1,0]), 3));
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1]), 2));
  geometry.setIndex(new Attribute(new Uint32Array([0,1,2]), 1));
  const islands = buildUVIslands(geometry).islands;
  assert.equal(findUVIslandAtPoint(geometry, islands, 0.2, 0.2), 0);
  assert.equal(findUVIslandAtPoint(geometry, islands, 0.9, 0.9), -1);
  const corners = readUVCornerCoordinates(geometry);
  const moved = translateUVIslandCorners(corners, islands[0], 0.25, -0.1);
  assert.deepEqual([...moved].map(value => Number(value.toFixed(4))), [0.25,-0.1, 1.25,-0.1, 0.25,0.9]);
  assert.deepEqual([...corners], [0,0,1,0,0,1], 'source UV coordinates remain unchanged');
});

test('UV island packing fits all islands in the tile without changing their relative shape', () => {
  const corners = new Float32Array([
    0,0, 0.4,0, 0,0.3,
    0.6,0.6, 1,0.6, 0.6,1
  ]);
  const islands = [
    { id:0, cornerIndices:[0,1,2], minU:0, maxU:0.4, minV:0, maxV:0.3, width:0.4, height:0.3 },
    { id:1, cornerIndices:[3,4,5], minU:0.6, maxU:1, minV:0.6, maxV:1, width:0.4, height:0.4 }
  ];
  const packed = packUVIslands(corners, islands, { padding:0.02 });
  assert.ok(packed instanceof Float32Array);
  assert.ok(packed.every(value => value >= 0 && value <= 1));
  const firstWidth = Math.max(packed[0], packed[2], packed[4]) - Math.min(packed[0], packed[2], packed[4]);
  const firstHeight = Math.max(packed[1], packed[3], packed[5]) - Math.min(packed[1], packed[3], packed[5]);
  assert.ok(Math.abs(firstWidth / firstHeight - 0.4 / 0.3) < 1e-4 || Math.abs(firstWidth / firstHeight - 0.3 / 0.4) < 1e-4);
  const first = { minU: Math.min(packed[0], packed[2], packed[4]), maxU: Math.max(packed[0], packed[2], packed[4]), minV: Math.min(packed[1], packed[3], packed[5]), maxV: Math.max(packed[1], packed[3], packed[5]) };
  const second = { minU: Math.min(packed[6], packed[8], packed[10]), maxU: Math.max(packed[6], packed[8], packed[10]), minV: Math.min(packed[7], packed[9], packed[11]), maxV: Math.max(packed[7], packed[9], packed[11]) };
  assert.ok(first.maxU + 0.001 <= second.minU || second.maxU + 0.001 <= first.minU || first.maxV + 0.001 <= second.minV || second.maxV + 0.001 <= first.minV);
  assert.equal(packUVIslands(corners, []), null);
});

test('UV corner overrides split edited seams, validate their bounds and survive global UV transform changes', () => {
  const geometry = new Geometry();
  geometry.setAttribute('position', new Attribute(new Float32Array([0,0,0, 1,0,0, 0,1,0, 1,1,0]), 3));
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1, 1,1]), 2));
  geometry.setIndex(new Attribute(new Uint32Array([0,1,2, 2,1,3]), 1));
  const baseCorners = readUVCornerCoordinates(geometry);
  const changed = new Float32Array(baseCorners);
  changed[6] += 0.25;
  assert.equal(normalizeUVCornerOverrides(changed, changed.length).length, changed.length);
  assert.equal(normalizeUVCornerOverrides([...changed, 0], changed.length), null);
  const expanded = applyUVCornerOverrides(THREE, geometry, changed);
  assert.ok(expanded);
  assert.equal(expanded.getIndex().count, 6);
  assert.ok(expanded.getAttribute('position').count > 4);
  assert.deepEqual(expanded.groups, geometry.groups);

  const from = { scaleU:2, scaleV:0.8, offsetU:0.2, offsetV:-0.1, rotation:25 };
  const to = { scaleU:1.5, scaleV:1.2, offsetU:-0.15, offsetV:0.3, rotation:-40 };
  const source = new Float32Array([0.1,0.2, 0.8,0.9]);
  const transformed = retargetUVCornerTransform(source, from, to);
  const restored = retargetUVCornerTransform(transformed, to, from);
  assert.ok(restored);
  for (let i=0;i<source.length;i++) assert.ok(Math.abs(restored[i]-source[i]) < 1e-5);
});


test('selected UV island rotation and scale preserve its bounds center and leave other corners unchanged', () => {
  const corners = new Float32Array([
    0,0, 1,0, 0,1,
    2,2, 3,2, 2,3
  ]);
  const island = { id: 0, cornerIndices: [0,1,2], minU: 0, maxU: 1, minV: 0, maxV: 1 };
  const transformed = transformUVIslandCorners(corners, island, { scale: 2, rotation: 90 });
  assert.ok(transformed instanceof Float32Array);
  assert.deepEqual([...transformed].map(value => Number(value.toFixed(4))), [1.5,-0.5, 1.5,1.5, -0.5,-0.5, 2,2, 3,2, 2,3]);
  assert.deepEqual([...corners], [0,0,1,0,0,1,2,2,3,2,2,3], 'source layout remains unchanged');
  assert.equal(transformUVIslandCorners(corners, island, { scale: NaN, rotation: 0 }), null);
});

test('UV overlap diagnostics report positive-area intersections but ignore edge-only contact', () => {
  const geometry = new Geometry();
  const positions = new Float32Array([
    0,0,0, 1,0,0, 0,1,0,
    2,0,0, 3,0,0, 2,1,0,
    4,0,0, 5,0,0, 4,1,0
  ]);
  const uv = new Float32Array([
    0,0, 1,0, 0,1,
    0.2,0.2, 0.8,0.2, 0.2,0.8,
    1,0, 2,0, 1,1
  ]);
  geometry.setAttribute('position', new Attribute(positions, 3));
  geometry.setAttribute('uv', new Attribute(uv, 2));
  geometry.setIndex(new Attribute(new Uint32Array([0,1,2, 3,4,5, 6,7,8]), 1));
  const islands = buildUVIslands(geometry).islands;
  const report = analyzeUVOverlaps(geometry, islands);
  assert.equal(report.triangleCount, 3);
  assert.equal(report.checkedTriangles, 3);
  assert.equal(report.overlappingTrianglePairs, 1);
  assert.deepEqual(report.islandIds, [0,1]);
  assert.equal(report.pairs.length, 1);
  assert.deepEqual([report.pairs[0].islandA, report.pairs[0].islandB], [0,1]);
  assert.ok(report.pairs[0].totalArea > 0);
});

test('UV overlap diagnostics enforce triangle and pair budgets and support edited corner coordinates', () => {
  const geometry = new Geometry();
  const positions = new Float32Array([
    0,0,0, 1,0,0, 0,1,0,
    2,0,0, 3,0,0, 2,1,0,
    4,0,0, 5,0,0, 4,1,0
  ]);
  geometry.setAttribute('position', new Attribute(positions, 3));
  geometry.setAttribute('uv', new Attribute(new Float32Array([0,0, 1,0, 0,1, 3,3, 4,3, 3,4, 6,6, 7,6, 6,7]), 2));
  geometry.setIndex(new Attribute(new Uint32Array([0,1,2, 3,4,5, 6,7,8]), 1));
  const islands = buildUVIslands(geometry).islands;
  const customCorners = new Float32Array([0,0, 1,0, 0,1, 0,0, 1,0, 0,1, 0,0, 1,0, 0,1]);
  const overlaps = analyzeUVOverlaps(geometry, islands, { cornerUVs: customCorners });
  assert.equal(overlaps.overlappingTrianglePairs, 3);
  assert.equal(analyzeUVOverlaps(geometry, islands, { maxTriangles: 1 }).truncated, true);
  assert.equal(analyzeUVOverlaps(geometry, islands, { cornerUVs: customCorners, maxComparisons: 1 }).truncated, true);
});
