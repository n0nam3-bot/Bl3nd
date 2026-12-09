import test from 'node:test';
import assert from 'node:assert/strict';
import { hasSelectedAncestor, resolveSurfaceNormalAlignment } from '../src/core/SurfaceNormalAlignment.js';

const rotate = (vector, [x, y, z, w]) => {
  const [vx, vy, vz] = vector;
  const tx = 2 * (y * vz - z * vy);
  const ty = 2 * (z * vx - x * vz);
  const tz = 2 * (x * vy - y * vx);
  return [
    vx + w * tx + (y * tz - z * ty),
    vy + w * ty + (z * tx - x * tz),
    vz + w * tz + (x * ty - y * tx)
  ];
};
const multiply = (a, b) => {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return [
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ];
};
const nearVector = (actual, expected, epsilon = 1e-8) => {
  assert.equal(actual.length, 3);
  for (let index = 0; index < 3; index++) assert.ok(Math.abs(actual[index] - expected[index]) < epsilon);
};

test('default local Z aligns to a normalized visible surface normal', () => {
  const result = resolveSurfaceNormalAlignment({ normal: [0, 4, 0] });
  assert.ok(result);
  assert.equal(result.localAxis, 'z');
  nearVector(result.targetNormal, [0, 1, 0]);
  nearVector(rotate([0, 0, 1], result.deltaQuaternion), [0, 1, 0]);
});

test('local X and Y can independently align to the picked normal', () => {
  const xResult = resolveSurfaceNormalAlignment({ localAxis: 'x', normal: [0, 0, -3] });
  const yResult = resolveSurfaceNormalAlignment({ localAxis: 'y', normal: [1, 0, 0] });
  nearVector(rotate([1, 0, 0], xResult.deltaQuaternion), [0, 0, -1]);
  nearVector(rotate([0, 1, 0], yResult.deltaQuaternion), [1, 0, 0]);
});

test('alignment accounts for the active object world rotation', () => {
  const halfTurnZ = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  const result = resolveSurfaceNormalAlignment({ worldQuaternion: halfTurnZ, localAxis: 'x', normal: [0, -2, 0] });
  assert.ok(result);
  nearVector(result.sourceAxis, [0, 1, 0]);
  nearVector(rotate(result.sourceAxis, result.deltaQuaternion), [0, -1, 0]);
});

test('the returned delta preserves the active orientation twist through a shortest swing', () => {
  const current = [0, 0, Math.SQRT1_2, Math.SQRT1_2];
  const result = resolveSurfaceNormalAlignment({ worldQuaternion: current, localAxis: 'z', normal: [1, 0, 0] });
  const aligned = multiply(result.deltaQuaternion, current);
  nearVector(rotate([0, 0, 1], aligned), [1, 0, 0]);
  nearVector(rotate([1, 0, 0], aligned), [0, 1, 0]);
});

test('an antiparallel axis/normal pair returns a deterministic finite half-turn', () => {
  const first = resolveSurfaceNormalAlignment({ normal: [0, 0, -1] });
  const second = resolveSurfaceNormalAlignment({ normal: [0, 0, -1] });
  assert.deepEqual(first, second);
  assert.ok(first.deltaQuaternion.every(Number.isFinite));
  nearVector(rotate([0, 0, 1], first.deltaQuaternion), [0, 0, -1]);
});

test('invalid axis, quaternion and surface normals fail closed', () => {
  assert.equal(resolveSurfaceNormalAlignment({ normal: [0, 0, 1], localAxis: 'w' }), null);
  assert.equal(resolveSurfaceNormalAlignment({ normal: [0, 0, 0] }), null);
  assert.equal(resolveSurfaceNormalAlignment({ normal: [0, Infinity, 1] }), null);
  assert.equal(resolveSurfaceNormalAlignment({ normal: [0, 0, 1], worldQuaternion: [0, 0, 0, 0] }), null);
  assert.equal(resolveSurfaceNormalAlignment({ normal: [0, 0, 1], worldQuaternion: [0, 0, NaN, 1] }), null);
});

test('selected hierarchy validation rejects direct and transitive ancestor/descendant pairs', () => {
  const root = { parent: null };
  const child = { parent: root };
  const grandchild = { parent: child };
  const separate = { parent: null };
  assert.equal(hasSelectedAncestor([root, child]), true);
  assert.equal(hasSelectedAncestor([root, grandchild]), true);
  assert.equal(hasSelectedAncestor([child, grandchild]), true);
  assert.equal(hasSelectedAncestor([root, separate]), false);
  assert.equal(hasSelectedAncestor([grandchild, separate]), false);
  assert.equal(hasSelectedAncestor([]), false);
});
