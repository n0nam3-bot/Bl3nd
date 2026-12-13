import test from 'node:test';
import assert from 'node:assert/strict';
import {
  appendBoneAnimationNLAStrip,
  createBoneAnimationActionRecord,
  getBoneAnimationNLAEnvelopeValue,
  moveBoneAnimationNLAEnvelopeKey,
  setBoneAnimationNLAEnvelopeKey
} from '../src/core/BoneAnimationNLA.js';

const pose = x => ({ location: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });
const rig = { id: 'graph-rig', bones: [{ id: 'root', name: 'Root', keyframes: [
  { frame: 1, pose: pose(0) }, { frame: 20, pose: pose(5) }
] }] };
function setup() {
  const action = createBoneAnimationActionRecord(rig, [], 'Graph Clip').action;
  const strip = appendBoneAnimationNLAStrip([], [action], action.id, { startFrame: 100, scale: 1 }).strip;
  const keyed = setBoneAnimationNLAEnvelopeKey([strip], [action], strip.id, 'root', 'location.x', 105, 0.25, 'BEZIER');
  return { action, strips: keyed.strips, strip: keyed.strip };
}

test('Bone NLA graph key move changes scene frame and influence atomically while retaining interpolation', () => {
  const { action, strips, strip } = setup();
  const moved = moveBoneAnimationNLAEnvelopeKey(strips, [action], strip.id, 'root', 'location.x', 105, 111, 0.8);
  assert.equal(moved.changed, true);
  assert.deepEqual(moved.strip.channelEnvelopes.root['location.x'], [
    { frame: 111, value: 0.8, interpolation: 'BEZIER' }
  ]);
  assert.equal(getBoneAnimationNLAEnvelopeValue(moved.strip, 'root', 'location.x', 111), 0.8);
});

test('Bone NLA graph key move rejects occupied, out-of-strip and invalid value destinations without mutation', () => {
  const { action, strips, strip } = setup();
  const second = setBoneAnimationNLAEnvelopeKey(strips, [action], strip.id, 'root', 'location.x', 112, 0.6);
  const blockedCollision = moveBoneAnimationNLAEnvelopeKey(second.strips, [action], strip.id, 'root', 'location.x', 105, 112, 0.4);
  assert.equal(blockedCollision.changed, false);
  assert.match(blockedCollision.reason, /already exists/);
  const blockedRange = moveBoneAnimationNLAEnvelopeKey(strips, [action], strip.id, 'root', 'location.x', 105, 99, 0.4);
  assert.equal(blockedRange.changed, false);
  const blockedValue = moveBoneAnimationNLAEnvelopeKey(strips, [action], strip.id, 'root', 'location.x', 105, 111, 1.1);
  assert.equal(blockedValue.changed, false);
  assert.equal(strips[0].channelEnvelopes.root['location.x'][0].frame, 105);
  assert.equal(strips[0].channelEnvelopes.root['location.x'][0].value, 0.25);
});

test('Bone NLA graph key can update value without changing frame and preserves neighboring keys', () => {
  const { action, strips, strip } = setup();
  const second = setBoneAnimationNLAEnvelopeKey(strips, [action], strip.id, 'root', 'location.x', 112, 0.6);
  const moved = moveBoneAnimationNLAEnvelopeKey(second.strips, [action], strip.id, 'root', 'location.x', 105, 105, 0.9);
  assert.equal(moved.changed, true);
  assert.deepEqual(moved.strip.channelEnvelopes.root['location.x'].map(key => [key.frame, key.value]), [[105, 0.9], [112, 0.6]]);
});
