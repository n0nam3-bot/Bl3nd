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

test('per-bone channel envelopes independently modulate strip influence in scene-frame space', async () => {
  const { setBoneAnimationNLAEnvelopeKey, getBoneAnimationNLAEnvelopeValue } = await import('../src/core/BoneAnimationNLA.js');
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100 });
  const stripId = added.strip.id;
  let strips = added.strips;
  const x0 = setBoneAnimationNLAEnvelopeKey(strips, [action], stripId, 'root', 'location.x', 100, 0, 'LINEAR');
  assert.equal(x0.changed, true);
  strips = x0.strips;
  const x1 = setBoneAnimationNLAEnvelopeKey(strips, [action], stripId, 'root', 'location.x', 110, 1, 'LINEAR');
  assert.equal(x1.changed, true);
  strips = x1.strips;
  const y0 = setBoneAnimationNLAEnvelopeKey(strips, [action], stripId, 'root', 'location.y', 100, 0, 'CONSTANT');
  strips = y0.strips;
  const currentStrip = strips[0];
  assert.equal(getBoneAnimationNLAEnvelopeValue(currentStrip, 'root', 'location.x', 105), 0.5);
  assert.equal(getBoneAnimationNLAEnvelopeValue(currentStrip, 'root', 'location.y', 105), 0);
  assert.equal(getBoneAnimationNLAEnvelopeValue(currentStrip, 'root', 'rotation.z', 105), 1, 'an unkeyed channel keeps full influence');
  const result = evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: strips }, 'root', 105, pose(0));
  assert.equal(result.location[0], 2.5, 'Location X uses its own 0.5 curve');
  const tipResult = evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: strips }, 'tip', 105, pose(0));
  assert.equal(tipResult.rotation[2], Math.PI / 4, 'Rotation Z remains fully influenced');
});

test('envelope keys clamp neither out-of-range data nor strip bounds and support shared interpolation modes', async () => {
  const { setBoneAnimationNLAEnvelopeKey, getBoneAnimationNLAEnvelopeValue } = await import('../src/core/BoneAnimationNLA.js');
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 50 });
  const blockedLow = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'location.x', 49, 0.5);
  assert.equal(blockedLow.changed, false);
  const blockedValue = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'location.x', 50, 1.1);
  assert.equal(blockedValue.changed, false);
  const blockedBone = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'missing', 'location.x', 50, 0.5);
  assert.equal(blockedBone.changed, false);
  const blockedChannel = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'quaternion.w', 50, 0.5);
  assert.equal(blockedChannel.changed, false);
  const first = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'location.x', 50, 0, 'CONSTANT');
  const last = setBoneAnimationNLAEnvelopeKey(first.strips, [action], added.strip.id, 'root', 'location.x', 60, 1, 'LINEAR');
  assert.equal(getBoneAnimationNLAEnvelopeValue(last.strip, 'root', 'location.x', 55), 0);
  const bezierStart = setBoneAnimationNLAEnvelopeKey(last.strips, [action], added.strip.id, 'root', 'location.x', 50, 0, 'BEZIER');
  assert.equal(bezierStart.changed, true);
  assert.ok(Math.abs(getBoneAnimationNLAEnvelopeValue(bezierStart.strip, 'root', 'location.x', 52.5) - 0.15625) < 1e-6);
});

test('envelope keys can be replaced and removed, returning the channel to full influence', async () => {
  const { setBoneAnimationNLAEnvelopeKey, removeBoneAnimationNLAEnvelopeKey, getBoneAnimationNLAEnvelopeValue } = await import('../src/core/BoneAnimationNLA.js');
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 20 });
  const first = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'location.x', 22, 0.25);
  const replaced = setBoneAnimationNLAEnvelopeKey(first.strips, [action], added.strip.id, 'root', 'location.x', 22, 0.75, 'CONSTANT');
  assert.equal(replaced.changed, true);
  assert.equal(replaced.strip.channelEnvelopes.root['location.x'].length, 1);
  assert.equal(replaced.strip.channelEnvelopes.root['location.x'][0].value, 0.75);
  assert.equal(replaced.strip.channelEnvelopes.root['location.x'][0].interpolation, 'CONSTANT');
  const removed = removeBoneAnimationNLAEnvelopeKey(replaced.strips, [action], added.strip.id, 'root', 'location.x', 22);
  assert.equal(removed.changed, true);
  assert.equal(getBoneAnimationNLAEnvelopeValue(removed.strip, 'root', 'location.x', 22), 1);
  assert.equal(removeBoneAnimationNLAEnvelopeKey(removed.strips, [action], added.strip.id, 'root', 'location.x', 22).changed, false);
});

test('Add NLA mode applies independent channel envelope weights to its pose delta', async () => {
  const { setBoneAnimationNLAEnvelopeKey } = await import('../src/core/BoneAnimationNLA.js');
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, blendMode: 'add' });
  const x = setBoneAnimationNLAEnvelopeKey(added.strips, [action], added.strip.id, 'root', 'location.x', 100, 0.25);
  const y = setBoneAnimationNLAEnvelopeKey(x.strips, [action], added.strip.id, 'root', 'location.y', 100, 0);
  const result = evaluateBoneAnimationNLA({ boneActions: [action], boneNlaStrips: y.strips }, 'root', 105, pose(10));
  assert.equal(result.location[0], 11.25);
  assert.equal(result.location[1], 0);
});

test('channel envelope curve caps are enforced before a 65th key can be stored', async () => {
  const { setBoneAnimationNLAEnvelopeKey } = await import('../src/core/BoneAnimationNLA.js');
  const action = createAction().action;
  const added = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 1, scale: 10 });
  let strips = added.strips;
  for (let frame = 1; frame <= 64; frame++) {
    const result = setBoneAnimationNLAEnvelopeKey(strips, [action], added.strip.id, 'root', 'location.x', frame, frame / 64, 'LINEAR');
    assert.equal(result.changed, true, `frame ${frame} should be accepted`);
    strips = result.strips;
  }
  const blocked = setBoneAnimationNLAEnvelopeKey(strips, [action], added.strip.id, 'root', 'location.x', 65, 0.5, 'LINEAR');
  assert.equal(blocked.changed, false);
  assert.match(blocked.reason, /at most 64 keys/);
  assert.equal(strips[0].channelEnvelopes.root['location.x'].length, 64);
});

test('envelope bone IDs cannot collide with object prototype properties', async () => {
  const { setBoneAnimationNLAEnvelopeKey, getBoneAnimationNLAEnvelopeValue } = await import('../src/core/BoneAnimationNLA.js');
  const rig = { id: 'rig-prototype', bones: [{ id: '__proto__', name: 'Prototype Bone', keyframes: [
    { frame: 1, pose: pose(0) }, { frame: 2, pose: pose(2) }
  ] }] };
  const created = createBoneAnimationActionRecord(rig, [], 'Prototype Clip');
  assert.equal(created.ok, true);
  const added = appendBoneAnimationNLAStrip([], created.actions, created.action.id, { startFrame: 10 });
  const keyed = setBoneAnimationNLAEnvelopeKey(added.strips, created.actions, added.strip.id, '__proto__', 'location.x', 10, 0.25);
  assert.equal(keyed.changed, true);
  assert.equal(getBoneAnimationNLAEnvelopeValue(keyed.strip, '__proto__', 'location.x', 10), 0.25);
  const result = evaluateBoneAnimationNLA({ boneActions: created.actions, boneNlaStrips: keyed.strips }, '__proto__', 11, pose(0));
  assert.equal(result.location[0], 0.5);
});
