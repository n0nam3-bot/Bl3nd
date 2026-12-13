import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BONE_ANIMATION_NLA_LIMITS,
  appendBoneAnimationNLAStrip,
  createBoneAnimationActionRecord,
  deleteBoneAnimationActionRecord,
  evaluateBoneAnimationNLA,
  normalizeBoneAnimationActions,
  normalizeBoneAnimationNLAStrips,
  renameBoneAnimationActionRecord,
  updateBoneAnimationNLAStrip,
  removeBoneAnimationNLAStrip
} from '../src/core/BoneAnimationNLA.js';

const pose = (x = 0, rz = 0, scale = 1) => ({ location: [x, 0, 0], rotation: [0, 0, rz], scale: [scale, scale, scale] });
const armature = {
  id: 'rig',
  bones: [
    { id: 'root', name: 'Root', keyframes: [
      { frame: 10, pose: pose(0) },
      { frame: 20, pose: pose(10), interpolation: 'LINEAR' }
    ] },
    { id: 'tip', name: 'Tip', keyframes: [
      { frame: 10, pose: pose(0, 0) },
      { frame: 20, pose: pose(0, Math.PI / 2) }
    ] },
    { id: 'static', name: 'Static', keyframes: [] }
  ]
};

function createAction() {
  const result = createBoneAnimationActionRecord(armature, [], 'Walk');
  assert.equal(result.ok, true);
  return result;
}

test('Bone Actions capture keyed bones as independent reusable tracks', () => {
  const result = createAction();
  assert.equal(result.action.tracks.length, 2);
  assert.deepEqual(result.action.tracks.map(track => track.boneId), ['root', 'tip']);
  assert.notEqual(result.action.tracks[0].keyframes, armature.bones[0].keyframes);
  assert.equal(armature.bones[0].keyframes[0].pose.location[0], 0);
});

test('Bone Action names and IDs normalize uniquely and invalid bone references are removed', () => {
  const created = createAction();
  const second = createBoneAnimationActionRecord(armature, created.actions, 'walk');
  assert.equal(second.action.name, 'walk 2');
  const invalid = normalizeBoneAnimationActions([
    { ...created.action, tracks: [...created.action.tracks, { boneId: 'missing', keyframes: [{ frame: 1, pose: pose(99) }] }] }
  ], armature.bones);
  assert.equal(invalid[0].tracks.length, 2);
  assert.equal(normalizeBoneAnimationActions([{ ...created.action, id: 'bad id' }], armature.bones).length, 0);
});

test('Bone Action CRUD prevents deleting a clip that still has NLA references', () => {
  const created = createAction();
  const renamed = renameBoneAnimationActionRecord(created.actions, armature.bones, created.action.id, 'Run');
  assert.equal(renamed.action.name, 'Run');
  assert.equal(deleteBoneAnimationActionRecord(renamed.actions, armature.bones, [{ actionId: created.action.id }], created.action.id).changed, false);
  const deleted = deleteBoneAnimationActionRecord(renamed.actions, armature.bones, [], created.action.id);
  assert.equal(deleted.changed, true);
});

test('NLA strips normalize bounded time, repeat, influence and blend fields', () => {
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 50, scale: 99, repeat: 99, influence: 4, blendInFrames: 999, blendOutFrames: -5, blendMode: 'add' });
  assert.equal(added.changed, true);
  assert.equal(added.strip.scale, BONE_ANIMATION_NLA_LIMITS.maxScale);
  assert.equal(added.strip.repeat, BONE_ANIMATION_NLA_LIMITS.maxRepeat);
  assert.equal(added.strip.influence, 1);
  assert.equal(added.strip.blendInFrames, BONE_ANIMATION_NLA_LIMITS.maxBlendFrames);
  assert.equal(added.strip.blendOutFrames, 0);
  assert.equal(added.strip.blendMode, 'add');
  assert.equal(normalizeBoneAnimationNLAStrips([{ ...added.strip, actionId: 'missing' }], [action]).length, 0);
});

test('Replace NLA composition samples scaled/repeated Actions without rewriting keyed source data', () => {
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, scale: 2, repeat: 2, influence: 0.5 });
  const current = { boneActions: [action], boneNlaStrips: added.strips };
  const middle = evaluateBoneAnimationNLA(current, 'root', 110, pose(0));
  assert.equal(middle.location[0], 2.5);
  const repeated = evaluateBoneAnimationNLA(current, 'root', 130, pose(0));
  assert.equal(repeated.location[0], 2.5);
  assert.equal(armature.bones[0].keyframes.length, 2);
  assert.equal(armature.bones[0].keyframes[1].pose.location[0], 10);
});

test('Reverse, blend-in/out, mute and Add modes evaluate deterministically', () => {
  const action = createAction().action;
  const reversed = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, reverse: true });
  assert.equal(evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: reversed.strips }, 'root', 100, pose(0)).location[0], 10);
  const faded = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, blendInFrames: 4, blendOutFrames: 4 });
  assert.equal(evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: faded.strips }, 'root', 102, pose(0)).location[0], 1);
  const muted = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, muted: true });
  assert.equal(evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: muted.strips }, 'root', 105, pose(2)).location[0], 2);
  const additive = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, blendMode: 'add', influence: 0.5 });
  assert.equal(evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: additive.strips }, 'root', 105, pose(10)).location[0], 12.5);
});

test('NLA strips can be updated and removed without touching Action data', () => {
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 25 });
  const updated = updateBoneAnimationNLAStrip(added.strips, [action], added.strip.id, { influence: 0.25, muted: true });
  assert.equal(updated.changed, true);
  assert.equal(updated.strip.influence, 0.25);
  assert.equal(updated.strip.muted, true);
  const removed = removeBoneAnimationNLAStrip(updated.strips, [action], added.strip.id);
  assert.equal(removed.changed, true);
  assert.equal(removed.strips.length, 0);
  assert.equal(action.tracks.length, 2);
});
