import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONE_IK_LIMITS,
  createTwoBoneIKConstraintRecord,
  normalizeBoneIKConstraintRecords,
  removeTwoBoneIKConstraintRecord,
  solveTwoBoneIK,
  updateTwoBoneIKConstraintRecord
} from '../src/core/BoneIK.js';

const bones = [
  { id: 'root', name: 'Upper', parentId: null, head: [0, 0, 0], tail: [0, 1, 0] },
  { id: 'end', name: 'Lower', parentId: 'root', head: [0, 1, 0], tail: [0, 2, 0] },
  { id: 'other', name: 'Other', parentId: null, head: [2, 0, 0], tail: [2, 1, 0] }
];

const distance = (a, b) => Math.hypot(...a.map((value, index) => value - b[index]));

test('two-bone IK records are bounded and require a direct parent/child pair', () => {
  const armature = { id: 'rig', bones, ikConstraints: [] };
  const created = createTwoBoneIKConstraintRecord(armature, 'end');
  assert.equal(created.ok, true);
  assert.equal(created.constraint.rootBoneId, 'root');
  assert.equal(created.constraint.endBoneId, 'end');
  assert.deepEqual(created.constraint.target, [0, 2, 0]);
  assert.equal(normalizeBoneIKConstraintRecords(created.constraints, bones).length, 1);
  assert.equal(createTwoBoneIKConstraintRecord(armature, 'root').ok, false);
  assert.equal(createTwoBoneIKConstraintRecord(armature, 'missing').ok, false);
});

test('IK record normalization rejects missing links, overlap, duplicate IDs and unsafe coordinates', () => {
  const records = normalizeBoneIKConstraintRecords([
    { id: 'first', rootBoneId: 'root', endBoneId: 'end', target: [0, 2, 0], pole: [0, 0, 1] },
    { id: 'second', rootBoneId: 'root', endBoneId: 'end', target: [0, 2, 0], pole: [0, 0, 1] },
    { id: 'bad-chain', rootBoneId: 'other', endBoneId: 'end', target: [0, 2, 0], pole: [0, 0, 1] },
    { id: 'bad-coordinate', rootBoneId: 'root', endBoneId: 'end', target: [Infinity, 0, 0], pole: [0, 0, 1] }
  ], bones);
  assert.equal(records.length, 1);
  assert.equal(BONE_IK_LIMITS.constraintsPerArmature, 16);
});

test('a two-segment solution reaches a reachable target with the requested pole bend', () => {
  const result = solveTwoBoneIK({ root: [0, 0, 0], joint: [0, 1, 0], end: [0, 2, 0], target: [0, 1.5, 0], pole: [0, 0, 1] });
  assert.equal(result.ok, true);
  assert.equal(result.reachable, true);
  assert.ok(Math.abs(distance([0, 0, 0], result.jointTarget) - 1) < 1e-6);
  assert.ok(Math.abs(distance(result.jointTarget, result.endTarget) - 1) < 1e-6);
  assert.ok(Math.abs(result.endTarget[1] - 1.5) < 1e-6);
  assert.ok(result.jointTarget[2] > 0.6, 'pole should bend the joint toward +Z');
});

test('unreachable targets clamp to maximum reach without stretching either segment', () => {
  const result = solveTwoBoneIK({ root: [0, 0, 0], joint: [0, 1, 0], end: [0, 2, 0], target: [4, 0, 0], pole: [0, 0, 1] });
  assert.equal(result.ok, true);
  assert.equal(result.reachable, false);
  assert.ok(Math.abs(result.solvedDistance - (2 - 1e-7)) < 1e-6);
  assert.ok(Math.abs(distance([0, 0, 0], result.jointTarget) - 1) < 1e-6);
  assert.ok(Math.abs(distance(result.jointTarget, result.endTarget) - 1) < 1e-6);
});

test('near-root targets clamp to the minimum reachable radius', () => {
  const result = solveTwoBoneIK({ root: [0, 0, 0], joint: [0, 2, 0], end: [0, 3, 0], target: [0, 0, 0.1], pole: [1, 0, 0] });
  assert.equal(result.ok, true);
  assert.equal(result.reachable, false);
  assert.ok(result.solvedDistance >= 1 + 1e-7);
  assert.ok(Math.abs(distance([0, 0, 0], result.jointTarget) - 2) < 1e-6);
  assert.ok(Math.abs(distance(result.jointTarget, result.endTarget) - 1) < 1e-6);
});

test('collinear pole vectors use a deterministic finite fallback bend plane', () => {
  const input = { root: [0, 0, 0], joint: [0, 1, 0], end: [0, 2, 0], target: [0, 1.5, 0], pole: [0, 0, 0] };
  const a = solveTwoBoneIK(input);
  const b = solveTwoBoneIK(input);
  assert.equal(a.ok, true);
  assert.deepEqual(a.jointTarget, b.jointTarget);
  assert.ok(a.jointTarget.every(Number.isFinite));
});

test('IK constraints can bind animated scene-object target and pole controllers', () => {
  const created = createTwoBoneIKConstraintRecord({ id: 'rig', bones, ikConstraints: [] }, 'end');
  assert.equal(created.ok, true);
  assert.equal(created.constraint.targetObjectId, null);
  assert.equal(created.constraint.poleObjectId, null);
  const updated = updateTwoBoneIKConstraintRecord(created.constraints, created.constraint.id, {
    targetObjectId: 'object-17', poleObjectId: 'object-controller_2'
  }, bones);
  assert.equal(updated.changed, true);
  assert.equal(updated.constraint.targetObjectId, 'object-17');
  assert.equal(updated.constraint.poleObjectId, 'object-controller_2');
  const normalized = normalizeBoneIKConstraintRecords(updated.constraints, bones);
  assert.equal(normalized[0].targetObjectId, 'object-17');
  assert.equal(normalized[0].poleObjectId, 'object-controller_2');
  const cleared = updateTwoBoneIKConstraintRecord(updated.constraints, updated.constraint.id, {
    targetObjectId: null, poleObjectId: ''
  }, bones);
  assert.equal(cleared.changed, true);
  assert.equal(cleared.constraint.targetObjectId, null);
  assert.equal(cleared.constraint.poleObjectId, null);
});

test('invalid or deleted controller IDs safely normalize to fixed-point fallbacks', () => {
  const normalized = normalizeBoneIKConstraintRecords([{
    id: 'ik-safe', rootBoneId: 'root', endBoneId: 'end', target: [1, 2, 3], pole: [0, 0, 2],
    targetObjectId: '../invalid', poleObjectId: 'not-an-object-id'
  }], bones);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].targetObjectId, null);
  assert.equal(normalized[0].poleObjectId, null);
  assert.deepEqual(normalized[0].target, [1, 2, 3]);
});

test('IK settings clamp influence, preserve enabled state and remove cleanly', () => {
  const created = createTwoBoneIKConstraintRecord({ id: 'rig', bones, ikConstraints: [] }, 'end');
  const updated = updateTwoBoneIKConstraintRecord(created.constraints, created.constraint.id, {
    target: [1, 2, 3], pole: [0, 0, 2], influence: 4, enabled: false
  }, bones);
  assert.equal(updated.changed, true);
  assert.equal(updated.constraint.influence, 1);
  assert.equal(updated.constraint.enabled, false);
  assert.deepEqual(updated.constraint.target, [1, 2, 3]);
  assert.equal(updateTwoBoneIKConstraintRecord(updated.constraints, updated.constraint.id, { target: [Infinity, 0, 0] }, bones).changed, false);
  const removed = removeTwoBoneIKConstraintRecord(updated.constraints, updated.constraint.id, bones);
  assert.equal(removed.changed, true);
  assert.equal(removed.constraints.length, 0);
});
