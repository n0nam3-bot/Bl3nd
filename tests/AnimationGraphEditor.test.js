import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_GRAPH_CHANNELS,
  evaluateAnimationGraphChannel,
  getAnimationGraphChannelDefinitions,
  getAnimationGraphChannelGroup,
  getAnimationGraphChannelsInGroup,
  getAnimationGraphOverlayValueRange,
  getAnimationGraphChannelKeys,
  getAnimationGraphSegmentHandles,
  normalizeAnimationGraphCurveHandles,
  resetAnimationGraphCurveHandles,
  setAnimationGraphCurveHandle
} from '../src/core/AnimationGraphEditor.js';

const transformKeys = () => [
  { frame: 1, position: [0, 2, 3], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR' },
  { frame: 13, position: [12, 4, 6], quaternion: [0, 0, 0, 1], scale: [3, 2, 1], interpolation: 'LINEAR' }
];
const materialKeys = () => [
  { frame: 1, color: 0x000000, roughness: 0, metalness: 0, detailStrength: 0, interpolation: 'LINEAR' },
  { frame: 13, color: 0xffffff, roughness: 1, metalness: 0.5, detailStrength: 2, interpolation: 'LINEAR' }
];

test('Graph Editor exposes independent transform and material channel definitions', () => {
  assert.deepEqual(getAnimationGraphChannelDefinitions('transform').map(item => item.id), [
    'location.x', 'location.y', 'location.z', 'scale.x', 'scale.y', 'scale.z'
  ]);
  assert.deepEqual(getAnimationGraphChannelDefinitions('material').map(item => item.id), [
    'color.r', 'color.g', 'color.b', 'roughness', 'metalness', 'detailStrength'
  ]);
  assert.equal(ANIMATION_GRAPH_CHANNELS.material.find(item => item.id === 'roughness').max, 1);
});

test('Graph Editor groups only channels that share compatible units', () => {
  assert.equal(getAnimationGraphChannelGroup('transform', 'location.y'), 'Location');
  assert.deepEqual(getAnimationGraphChannelsInGroup('transform', 'location.x').map(item => item.id), [
    'location.x', 'location.y', 'location.z'
  ]);
  assert.deepEqual(getAnimationGraphChannelsInGroup('transform', 'scale.z').map(item => item.id), [
    'scale.x', 'scale.y', 'scale.z'
  ]);
  assert.deepEqual(getAnimationGraphChannelsInGroup('material', 'color.g').map(item => item.id), [
    'color.r', 'color.g', 'color.b'
  ]);
  assert.deepEqual(getAnimationGraphChannelsInGroup('material', 'roughness').map(item => item.id), [
    'roughness', 'metalness', 'detailStrength'
  ]);
  assert.equal(getAnimationGraphChannelGroup('material', 'missing'), null);
  assert.deepEqual(getAnimationGraphChannelsInGroup('material', 'missing'), []);
});

test('Graph Editor computes one value range across visible channel keys and authored handles', () => {
  const transforms = transformKeys();
  transforms[0].curveHandles = { 'location.y': { out: { time: 0.3, value: 50 } } };
  const location = getAnimationGraphOverlayValueRange(transforms, ['location.x', 'location.y']);
  assert.equal(location.minValue, -6);
  assert.equal(location.maxValue, 56);
  assert.deepEqual(getAnimationGraphOverlayValueRange(materialKeys(), ['roughness', 'metalness', 'detailStrength']), {
    minValue: 0, maxValue: 2
  });
  assert.deepEqual(getAnimationGraphOverlayValueRange(materialKeys(), ['color.r', 'color.g', 'color.b']), {
    minValue: 0, maxValue: 255
  });
  assert.deepEqual(getAnimationGraphOverlayValueRange(transforms, []), { minValue: 0, maxValue: 1 });
});

test('Graph Editor reads channel samples and computes linear automatic handles', () => {
  const keys = transformKeys();
  assert.deepEqual(getAnimationGraphChannelKeys(keys, 'location.x').map(key => [key.frame, key.value]), [[1, 0], [13, 12]]);
  const handles = getAnimationGraphSegmentHandles(keys, 0, 'location.x');
  assert.deepEqual(handles.out, { time: 1 / 3, value: 4 });
  assert.deepEqual(handles.in, { time: 1 / 3, value: 8 });
  assert.equal(evaluateAnimationGraphChannel(keys, 7, 'location.x'), 6);
});

test('Graph Editor clamps custom Bezier handles and evaluates the edited location channel', () => {
  const keys = transformKeys();
  const result = setAnimationGraphCurveHandle(keys, 1, 'location.x', 'out', { time: 0.01, value: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.handle.time, 0.02);
  assert.equal(result.keyframes[0].interpolation, 'BEZIER');
  assert.equal(result.keyframes[0].curveHandles['location.x'].out.value, 0);
  const midpoint = evaluateAnimationGraphChannel(result.keyframes, 7, 'location.x');
  assert.ok(midpoint > 3 && midpoint < 9);
  assert.notEqual(midpoint, 6);
});

test('incoming handles are saved on the selected end key and alter the preceding segment', () => {
  const result = setAnimationGraphCurveHandle(transformKeys(), 13, 'scale.y', 'in', { time: 0.4, value: 2.8 });
  assert.equal(result.ok, true);
  assert.equal(result.keyframes[0].interpolation, 'BEZIER');
  assert.deepEqual(result.keyframes[1].curveHandles['scale.y'].in, { time: 0.4, value: 2.8 });
  assert.notEqual(evaluateAnimationGraphChannel(result.keyframes, 7, 'scale.y'), 1.5);
});

test('material RGB and PBR channels support independent editable curves', () => {
  const keys = materialKeys();
  assert.equal(evaluateAnimationGraphChannel(keys, 7, 'color.r'), 127.5);
  assert.equal(evaluateAnimationGraphChannel(keys, 7, 'roughness'), 0.5);
  const result = setAnimationGraphCurveHandle(keys, 1, 'roughness', 'out', { time: 0.45, value: 0 });
  assert.equal(result.ok, true);
  assert.equal(result.keyframes[0].interpolation, 'BEZIER');
  assert.notEqual(evaluateAnimationGraphChannel(result.keyframes, 7, 'roughness'), 0.5);
});

test('Graph Editor rejects invalid channels, sides, keys and unbounded coordinates', () => {
  const keys = transformKeys();
  assert.equal(setAnimationGraphCurveHandle(keys, 1, 'rotation.x', 'out', { time: 0.3, value: 0 }).ok, false);
  assert.equal(setAnimationGraphCurveHandle(keys, 1, 'location.x', 'middle', { time: 0.3, value: 0 }).ok, false);
  assert.equal(setAnimationGraphCurveHandle(keys, 99, 'location.x', 'out', { time: 0.3, value: 0 }).ok, false);
  assert.equal(setAnimationGraphCurveHandle(keys, 1, 'location.x', 'out', { time: 0.3, value: 1e99 }).ok, false);
});

test('material graph handles are clamped to their channel value ranges', () => {
  const result = setAnimationGraphCurveHandle(materialKeys(), 1, 'roughness', 'out', { time: 0.3, value: 9 });
  assert.equal(result.ok, true);
  assert.equal(result.handle.value, 1);
});

test('curve-handle normalization drops unknown fields and bounds handle-time fractions', () => {
  assert.deepEqual(normalizeAnimationGraphCurveHandles({
    'location.x': { out: { time: 5, value: 2 }, in: { time: 0.2, value: 3 }, extra: { time: 0.3, value: 4 } },
    'shader.node': { out: { time: 0.3, value: 4 } }
  }), {
    'location.x': { out: { time: 0.5, value: 2 }, in: { time: 0.2, value: 3 } }
  });
});

test('reset removes only requested channel handles and retains Bezier automatic interpolation', () => {
  const edited = setAnimationGraphCurveHandle(transformKeys(), 1, 'location.x', 'out', { time: 0.2, value: 1 });
  const reset = resetAnimationGraphCurveHandles(edited.keyframes, 1, 'location.x', 'out');
  assert.equal(reset.changed, true);
  assert.equal(reset.keyframes[0].interpolation, 'BEZIER');
  assert.equal(reset.keyframes[0].curveHandles?.['location.x'], undefined);
  assert.equal(evaluateAnimationGraphChannel(reset.keyframes, 7, 'location.x'), 6);
  assert.equal(resetAnimationGraphCurveHandles(reset.keyframes, 1, 'location.x').changed, false);
});

test('first and last keys have only their available adjacent handles', () => {
  const keys = transformKeys();
  assert.equal(getAnimationGraphSegmentHandles(keys, -1, 'location.x'), null);
  assert.equal(getAnimationGraphSegmentHandles(keys, 1, 'location.x'), null);
  assert.equal(setAnimationGraphCurveHandle(keys, 1, 'location.x', 'in', { time: 0.2, value: 0 }).ok, false);
  assert.equal(setAnimationGraphCurveHandle(keys, 13, 'location.x', 'out', { time: 0.2, value: 12 }).ok, false);
});
