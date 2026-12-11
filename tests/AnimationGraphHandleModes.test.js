import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateAnimationGraphChannel,
  getAnimationGraphChannelKeys,
  getAnimationGraphSegmentHandles,
  normalizeAnimationGraphHandleMode,
  normalizeAnimationGraphHandleModes,
  setAnimationGraphCurveHandle,
  setAnimationGraphHandleMode
} from '../src/core/AnimationGraphEditor.js';
import { normalizeTransformKeyframes, insertTransformKeyframe, moveTransformKeyframe } from '../src/core/AnimationTimeline.js';
import { normalizeMaterialKeyframes, insertMaterialKeyframe, moveMaterialKeyframe } from '../src/core/MaterialAnimation.js';

function transformKeys(values = [0, 10, 20], frames = [1, 10, 30]) {
  return frames.map((frame, index) => ({
    frame, position: [values[index], 0, 0], scale: [1, 1, 1], quaternion: [0, 0, 0, 1], interpolation: 'BEZIER'
  }));
}

test('handle modes normalize known types and reject malformed values', () => {
  assert.equal(normalizeAnimationGraphHandleMode('aligned'), 'ALIGNED');
  assert.equal(normalizeAnimationGraphHandleMode('mystery', null), null);
  assert.deepEqual(normalizeAnimationGraphHandleModes({
    'location.x': { in: 'vector', out: 'unknown' }, 'material.fake': { in: 'AUTO' }, 'roughness': { out: 'auto_clamped' }
  }), {
    'location.x': { in: 'VECTOR' }, roughness: { out: 'AUTO_CLAMPED' }
  });
});

test('Vector handles point one third toward adjacent keys and produce a straight segment', () => {
  let keys = transformKeys([0, 10, 30], [1, 10, 30]);
  for (const frame of [1, 10, 30]) {
    const result = setAnimationGraphHandleMode(keys, frame, 'location.x', 'VECTOR');
    assert.equal(result.ok, true);
    keys = result.keyframes;
  }
  const middle = getAnimationGraphChannelKeys(keys, 'location.x')[1];
  assert.equal(middle.handleModes.in, 'VECTOR');
  assert.equal(middle.handleModes.out, 'VECTOR');
  const left = getAnimationGraphSegmentHandles(keys, 0, 'location.x');
  assert.equal(left.out.value, 10 / 3);
  assert.equal(left.in.value, 10 - 10 / 3);
  assert.ok(Math.abs(evaluateAnimationGraphChannel(keys, 5.5, 'location.x') - 5) < 1e-5);
});

test('Auto handles use a centered time-aware tangent at interior keys', () => {
  const keys = setAnimationGraphHandleMode(transformKeys(), 10, 'location.x', 'AUTO').keyframes;
  const segment = getAnimationGraphSegmentHandles(keys, 0, 'location.x');
  const rightSegment = getAnimationGraphSegmentHandles(keys, 1, 'location.x');
  const middle = getAnimationGraphChannelKeys(keys, 'location.x')[1];
  assert.equal(middle.handleModes.in, 'AUTO');
  assert.equal(middle.handleModes.out, 'AUTO');
  const slope = 20 / 29;
  assert.ok(Math.abs(segment.in.value - (10 - slope * 9 / 3)) < 1e-8);
  assert.ok(Math.abs(rightSegment.out.value - (10 + slope * 20 / 3)) < 1e-8);
});

test('Auto Clamped zeros the tangent at a local extremum and avoids local overshoot', () => {
  const keys = transformKeys([0, 10, 0], [1, 10, 30]);
  const result = setAnimationGraphHandleMode(keys, 10, 'location.x', 'AUTO_CLAMPED');
  const segmentLeft = getAnimationGraphSegmentHandles(result.keyframes, 0, 'location.x');
  const segmentRight = getAnimationGraphSegmentHandles(result.keyframes, 1, 'location.x');
  assert.equal(segmentLeft.in.value, 10);
  assert.equal(segmentRight.out.value, 10);
  for (let frame = 1; frame <= 30; frame += 0.25) {
    const value = evaluateAnimationGraphChannel(result.keyframes, frame, 'location.x');
    assert.ok(value >= -1e-5 && value <= 10.00001, `overshoot at ${frame}: ${value}`);
  }
});

test('Aligned handles keep a shared tangent after dragging either side', () => {
  let keys = transformKeys([0, 10, 30], [1, 10, 30]);
  keys = setAnimationGraphHandleMode(keys, 10, 'location.x', 'ALIGNED').keyframes;
  const aligned = setAnimationGraphCurveHandle(keys, 10, 'location.x', 'out', { time: 0.25, value: 17 });
  assert.equal(aligned.ok, true);
  const channelKeys = getAnimationGraphChannelKeys(aligned.keyframes, 'location.x');
  const middle = channelKeys[1];
  const incoming = middle.curveHandles.in;
  const outgoing = middle.curveHandles.out;
  const incomingSpan = middle.frame - channelKeys[0].frame;
  const outgoingSpan = channelKeys[2].frame - middle.frame;
  const incomingSlope = (middle.value - incoming.value) / (incoming.time * incomingSpan);
  const outgoingSlope = (outgoing.value - middle.value) / (outgoing.time * outgoingSpan);
  assert.ok(Math.abs(incomingSlope - outgoingSlope) < 1e-8);
  assert.equal(middle.handleModes.in, 'ALIGNED');
  assert.equal(middle.handleModes.out, 'ALIGNED');
});

test('Dragging an automatic handle converts that side to Free without changing the opposite mode', () => {
  let keys = setAnimationGraphHandleMode(transformKeys(), 10, 'location.x', 'AUTO').keyframes;
  const result = setAnimationGraphCurveHandle(keys, 10, 'location.x', 'out', { time: 0.4, value: 15 });
  const key = getAnimationGraphChannelKeys(result.keyframes, 'location.x')[1];
  assert.equal(key.handleModes.out, 'FREE');
  assert.equal(key.handleModes.in, 'AUTO');
  assert.deepEqual(key.curveHandles.out, { time: 0.4, value: 15 });
});

test('Free and Aligned retain editable handle coordinates when temporarily bypassed', () => {
  let keys = setAnimationGraphHandleMode(transformKeys(), 10, 'location.x', 'ALIGNED').keyframes;
  keys = setAnimationGraphCurveHandle(keys, 10, 'location.x', 'out', { time: 0.2, value: 16 }).keyframes;
  const before = getAnimationGraphChannelKeys(keys, 'location.x')[1].curveHandles;
  keys = setAnimationGraphHandleMode(keys, 10, 'location.x', 'VECTOR').keyframes;
  assert.deepEqual(getAnimationGraphChannelKeys(keys, 'location.x')[1].curveHandles, before);
  keys = setAnimationGraphHandleMode(keys, 10, 'location.x', 'FREE').keyframes;
  assert.deepEqual(getAnimationGraphChannelKeys(keys, 'location.x')[1].curveHandles, before);
});

test('Handle modes reject invalid keys, channels, modes and isolated endpoints safely', () => {
  const keys = transformKeys();
  assert.equal(setAnimationGraphHandleMode(keys, 999, 'location.x', 'AUTO').ok, false);
  assert.equal(setAnimationGraphHandleMode(keys, 10, 'unsupported', 'AUTO').ok, false);
  assert.equal(setAnimationGraphHandleMode(keys, 10, 'location.x', 'UNKNOWN').ok, false);
  assert.equal(setAnimationGraphHandleMode([keys[0]], 1, 'location.x', 'VECTOR').ok, false);
});

test('Transform key updates, retiming and normalization preserve handle types', () => {
  const authored = setAnimationGraphHandleMode(transformKeys(), 10, 'location.x', 'ALIGNED').keyframes;
  const normalized = normalizeTransformKeyframes(authored);
  const updated = insertTransformKeyframe(normalized, 10, {
    position: [12, 0, 0], scale: [1, 1, 1], quaternion: [0, 0, 0, 1]
  });
  assert.deepEqual(updated.keyframes[1].handleModes, normalized[1].handleModes);
  const moved = moveTransformKeyframe(updated.keyframes, 10, 11);
  assert.deepEqual(moved.keyframes.find(key => key.frame === 11).handleModes, normalized[1].handleModes);
});

test('Material key updates, retiming and normalization preserve handle types', () => {
  const input = [{
    frame: 1, color: 0x000000, roughness: 0.2, metalness: 0.1, detailStrength: 0.2, interpolation: 'BEZIER',
    handleModes: { roughness: { out: 'AUTO_CLAMPED' } }
  }, {
    frame: 20, color: 0xffffff, roughness: 0.8, metalness: 0.7, detailStrength: 1.2, interpolation: 'BEZIER'
  }];
  const normalized = normalizeMaterialKeyframes(input);
  assert.equal(normalized[0].handleModes.roughness.out, 'AUTO_CLAMPED');
  const updated = insertMaterialKeyframe([{ slotIndex: 0, keyframes: normalized }], 0, 1, {
    color: 0x101010, roughness: 0.3, metalness: 0.2, detailStrength: 0.4
  });
  assert.equal(updated.tracks[0].keyframes[0].handleModes.roughness.out, 'AUTO_CLAMPED');
  const moved = moveMaterialKeyframe(updated.tracks, 0, 1, 2);
  assert.equal(moved.tracks[0].keyframes.find(key => key.frame === 2).handleModes.roughness.out, 'AUTO_CLAMPED');
});
