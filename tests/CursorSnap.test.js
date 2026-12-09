import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { resolveCursorSnapTarget } from '../src/core/CursorSnap.js';

const square = () => new HalfEdgeMesh([
  [0, 0, 0], [10, 0, 0], [10, 10, 0], [0, 10, 0],
  [10.2, 0.1, 0]
], [[0, 1, 2, 3]]);
const project = point => ({ x: point[0], y: point[1], z: 0 });

test('vertex snap chooses the closest vertex on the visible hit face', () => {
  const hem = square();
  const result = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'vertex', hitPoint: [4, 4, 0],
    pointer: { x: 9.2, y: 0.2 }, project, maxDistance: 2
  });
  assert.equal(result.kind, 'vertex');
  assert.equal(result.elementId, 1);
  assert.deepEqual(result.localPoint, [10, 0, 0]);
});

test('vertex snap rejects candidates outside its screen-space radius', () => {
  const hem = square();
  const result = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'vertex', hitPoint: [4, 4, 0],
    pointer: { x: 4, y: 4 }, project, maxDistance: 1
  });
  assert.equal(result, null);
});

test('edge snap finds the closest boundary segment and interpolates along it', () => {
  const hem = square();
  const result = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'edge', hitPoint: [3, 0.4, 0],
    pointer: { x: 3, y: 0.4 }, project, maxDistance: 2
  });
  assert.equal(result.kind, 'edge');
  assert.deepEqual(result.localPoint, [3, 0, 0]);
  assert.ok(result.screenDistance < 0.5);
});

test('edge snap converts the closest screen parameter through perspective clip W', () => {
  const hem = square();
  const target = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'edge', pointer: { x: 50, y: 0 }, maxDistance: 2,
    project: point => ({ x: point[0] * 10, y: point[1] * 10, z: 0, w: point[0] === 0 ? 1 : 2 })
  });
  assert.equal(target.kind, 'edge');
  assert.ok(Math.abs(target.localPoint[0] - (20 / 3)) < 1e-8,
    'the visible midpoint of a perspective-projected edge is not its world-space midpoint');
});

test('edge snap handles zero-length projected edges without division errors', () => {
  const hem = new HalfEdgeMesh([[1, 1, 0], [1, 1, 0], [5, 5, 0]], [[0, 1, 2]]);
  const result = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'edge', hitPoint: [1, 1, 0],
    pointer: { x: 1, y: 1 }, project, maxDistance: 2
  });
  assert.ok(result === null || result.localPoint.every(Number.isFinite));
});

test('face snap uses the actual visible surface hit, not a polygon bounds center', () => {
  const hem = square();
  const hitPoint = [7.25, 4.5, 0];
  const result = resolveCursorSnapTarget({ hem, faceId: 0, selectionMode: 'face', hitPoint });
  assert.equal(result.kind, 'face');
  assert.deepEqual(result.localPoint, hitPoint);
});

test('snap resolver fails closed on invalid faces, points, projection and mode', () => {
  const hem = square();
  assert.equal(resolveCursorSnapTarget({ hem, faceId: 7, selectionMode: 'face', hitPoint: [0, 0, 0] }), null);
  assert.equal(resolveCursorSnapTarget({ hem, faceId: 0, selectionMode: 'face', hitPoint: [0, NaN, 0] }), null);
  assert.equal(resolveCursorSnapTarget({ hem, faceId: 0, selectionMode: 'vertex', pointer: { x: 0, y: 0 }, project: () => null }), null);
  assert.equal(resolveCursorSnapTarget({ hem, faceId: 0, selectionMode: 'body', hitPoint: [0, 0, 0] }), null);
});

test('elements behind the clip range are not candidates', () => {
  const hem = square();
  const result = resolveCursorSnapTarget({
    hem, faceId: 0, selectionMode: 'vertex', hitPoint: [0, 0, 0],
    pointer: { x: 0, y: 0 }, project: point => ({ x: point[0], y: point[1], z: 1.1 }), maxDistance: 30
  });
  assert.equal(result, null);
});
