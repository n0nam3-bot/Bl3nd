import test from 'node:test';
import assert from 'node:assert/strict';
import { computePlanarPolygonCentroid, resolveTransformTargetSnap, snapTransformDeltaToGrid } from '../src/core/TransformTargetSnap.js';

const vertex = (elementId, worldPoint, x, y, object = { uuid: 'mesh-a' }) => ({
  elementId, worldPoint, screen: { x, y, z: 0, w: 1 }, object
});

test('vertex target chooses the nearest candidate inside the screen radius', () => {
  const result = resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 10, y: 10 }, maxDistance: 8,
    vertices: [vertex(1, [1, 0, 0], 17, 10), vertex(2, [2, 0, 0], 11, 10)]
  });
  assert.equal(result.kind, 'vertex');
  assert.equal(result.elementId, 2);
  assert.deepEqual(result.worldPoint, [2, 0, 0]);
  assert.equal(result.screenDistance, 1);
});

test('equal-distance vertex candidates resolve deterministically by object and element identity', () => {
  const result = resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 0, y: 0 }, maxDistance: 2,
    vertices: [
      vertex(7, [7, 0, 0], 1, 0, { uuid: 'b' }),
      vertex(4, [4, 0, 0], -1, 0, { uuid: 'a' }),
      vertex(2, [2, 0, 0], 1, 0, { uuid: 'a' })
    ]
  });
  assert.equal(result.object.uuid, 'a');
  assert.equal(result.elementId, 2);
});

test('occluded nearest vertex is skipped in favor of the next visible target', () => {
  const hidden = vertex(1, [1, 0, 0], 1, 0, { uuid: 'hidden' });
  const visible = vertex(2, [2, 0, 0], 2, 0, { uuid: 'visible' });
  const result = resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 0, y: 0 }, maxDistance: 4,
    vertices: [hidden, visible],
    isVisible: candidate => candidate.object.uuid === 'visible'
  });
  assert.equal(result.elementId, 2);
});

test('edge target interpolates to the nearest point along the true 3D edge', () => {
  const result = resolveTransformTargetSnap({
    mode: 'edge', pointer: { x: 3, y: 2 }, maxDistance: 3,
    edges: [{
      elementId: 8, object: { uuid: 'mesh-edge' },
      a: { worldPoint: [0, 0, 0], screen: { x: 0, y: 0, z: 0, w: 1 } },
      b: { worldPoint: [10, 0, 0], screen: { x: 10, y: 0, z: 0, w: 1 } }
    }]
  });
  assert.equal(result.kind, 'edge');
  assert.equal(result.elementId, 8);
  assert.deepEqual(result.worldPoint, [3, 0, 0]);
});

test('perspective edge interpolation converts the screen parameter through clip W', () => {
  const result = resolveTransformTargetSnap({
    mode: 'edge', pointer: { x: 5, y: 0 }, maxDistance: 1,
    edges: [{
      elementId: 3, object: { uuid: 'mesh-perspective' },
      a: { worldPoint: [0, 0, 0], screen: { x: 0, y: 0, z: 0, w: 1 } },
      b: { worldPoint: [10, 0, 0], screen: { x: 10, y: 0, z: 0, w: 2 } }
    }]
  });
  assert.ok(Math.abs(result.worldPoint[0] - (20 / 3)) < 1e-10);
});

test('screen distance, clip depth and invalid topology candidates fail closed', () => {
  assert.equal(resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 0, y: 0 }, maxDistance: 2,
    vertices: [vertex(1, [0, 0, 0], 3, 0)]
  }), null);
  assert.equal(resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 0, y: 0 }, maxDistance: 10,
    vertices: [{ elementId: 1, worldPoint: [0, 0, 0], screen: { x: 0, y: 0, z: 1.2, w: 1 } }]
  }), null);
  assert.equal(resolveTransformTargetSnap({ mode: 'face', pointer: { x: 0, y: 0 }, vertices: [] }), null);
  assert.equal(resolveTransformTargetSnap({ mode: 'edge', pointer: { x: 0, y: 0 }, edges: [{ a: {}, b: {} }] }), null);
});

test('candidate inspection is bounded and does not inspect candidates after its cap', () => {
  const vertices = Array.from({ length: 20 }, (_, index) => vertex(index, [index, 0, 0], index + 20, 0));
  vertices[10] = vertex(10, [10, 0, 0], 0, 0);
  const result = resolveTransformTargetSnap({
    mode: 'vertex', pointer: { x: 0, y: 0 }, maxDistance: 2,
    vertices, maxCandidateChecks: 5
  });
  assert.equal(result, null);
});


test('edge midpoint target uses the exact world midpoint rather than the closest point on an edge', () => {
  const result = resolveTransformTargetSnap({
    mode: 'edge-midpoint', pointer: { x: 5, y: 1 }, maxDistance: 2,
    edgeMidpoints: [vertex(9, [5, 0, 0], 5, 0)]
  });
  assert.equal(result.kind, 'edge-midpoint');
  assert.equal(result.elementId, 9);
  assert.deepEqual(result.worldPoint, [5, 0, 0]);
});

test('face center target chooses the nearest visible area-centroid candidate', () => {
  const hidden = vertex(1, [0, 0, 0], 1, 0, { uuid: 'hidden-face' });
  const visible = vertex(2, [2, 0, 0], 2, 0, { uuid: 'visible-face' });
  const result = resolveTransformTargetSnap({
    mode: 'face-center', pointer: { x: 0, y: 0 }, maxDistance: 3,
    faceCenters: [hidden, visible],
    isVisible: candidate => candidate.object.uuid === 'visible-face'
  });
  assert.equal(result.kind, 'face-center');
  assert.equal(result.elementId, 2);
  assert.deepEqual(result.worldPoint, [2, 0, 0]);
});

test('planar polygon centroid is area-weighted for concave n-gons only when it lies on the face', () => {
  const concaveWithOutsideCentroid = [[0, 0, 0], [4, 0, 0], [4, 1, 0], [1, 1, 0], [1, 4, 0], [0, 4, 0]];
  assert.equal(computePlanarPolygonCentroid(concaveWithOutsideCentroid), null);
  const concave = [[0, 0, 0], [4, 0, 0], [4, 4, 0], [3, 4, 0], [3, 3, 0], [2, 3, 0], [2, 4, 0], [0, 4, 0]];
  const center = computePlanarPolygonCentroid(concave);
  assert.ok(Math.abs(center[0] - (59 / 30)) < 1e-10);
  assert.ok(Math.abs(center[1] - 1.9) < 1e-10);
  assert.ok(Math.abs(center[2]) < 1e-10);
  const vertical = [[0, 2, 0], [0, 6, 0], [0, 6, 2], [0, 2, 2]];
  assert.deepEqual(computePlanarPolygonCentroid(vertical), [0, 4, 1]);
});

test('face center calculation rejects malformed, degenerate, oversized and non-planar polygons', () => {
  assert.equal(computePlanarPolygonCentroid([]), null);
  assert.equal(computePlanarPolygonCentroid([[0, 0, 0], [1, 0, 0]]), null);
  assert.equal(computePlanarPolygonCentroid([[0, 0, 0], [1, 0, 0], [2, 0, 0]]), null);
  assert.equal(computePlanarPolygonCentroid([[0, 0, 0], [1, 0, 0], [1, 1, 1e-2], [0, 1, 0]]), null);
  assert.equal(computePlanarPolygonCentroid(Array.from({ length: 257 }, (_, i) => [Math.cos(i), Math.sin(i), 0])), null);
});

test('grid snapping quantizes both movement-plane coordinates and preserves the plane normal', () => {
  assert.deepEqual(
    snapTransformDeltaToGrid([1.24, 0.76, 4.3], [1, 0, 0], [0, 1, 0], 0.5),
    [1, 1, 0]
  );
});

test('grid snapping handles signed values symmetrically and cleans decimal increments', () => {
  assert.deepEqual(
    snapTransformDeltaToGrid([-0.25, 0.25, 0], [1, 0, 0], [0, 1, 0], 0.1),
    [-0.3, 0.3, 0]
  );
  assert.deepEqual(
    snapTransformDeltaToGrid([0.3, -0.6, 0], [1, 0, 0], [0, 1, 0], 0.1),
    [0.3, -0.6, 0]
  );
});

test('grid snapping accepts a one-axis basis and fails safely for invalid steps', () => {
  assert.deepEqual(
    snapTransformDeltaToGrid([1.4, 2, 0], [1, 0, 0], [0, 0, 0], 1),
    [1, 0, 0]
  );
  assert.deepEqual(
    snapTransformDeltaToGrid([0.4, 0.6, 0], [1, 0, 0], [0, 1, 0], 0),
    [0.4, 0.6, 0]
  );
});
