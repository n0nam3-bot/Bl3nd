import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_GRAPH_CHANNELS,
  evaluateAnimationGraphChannel,
  fitAnimationGraphView,
  moveAnimationGraphKeyframes,
  duplicateAnimationGraphKeyframes,
  copyAnimationGraphKeyframes,
  pasteAnimationGraphKeyframes,
  deleteAnimationGraphKeyframes,
  moveAnimationGraphKeyGroups,
  deleteAnimationGraphKeyGroups,
  duplicateAnimationGraphKeyGroups,
  transformAnimationGraphKeyValueGroups,
  transformAnimationGraphKeyframeValues,
  selectAnimationGraphKeysInBox,
  normalizeAnimationGraphView,
  panAnimationGraphView,
  zoomAnimationGraphView,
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


test('Graph view normalization bounds time to the animation range and values to finite graph limits', () => {
  assert.deepEqual(normalizeAnimationGraphView({
    frameMin: -50, frameMax: 5000, valueMin: Number.NaN, valueMax: Infinity
  }, { startFrame: 10, endFrame: 90 }), {
    frameMin: 10, frameMax: 90, valueMin: 0, valueMax: 1
  });
  const normalized = normalizeAnimationGraphView({
    frameMin: 40, frameMax: 40.001, valueMin: 5, valueMax: 5
  }, { startFrame: 1, endFrame: 100 });
  assert.ok(normalized.frameMax - normalized.frameMin >= 0.25 - 1e-9);
  assert.ok(normalized.valueMax > normalized.valueMin);
});

test('Graph view panning moves both axes and clamps time at project boundaries', () => {
  const view = { frameMin: 20, frameMax: 60, valueMin: -5, valueMax: 15 };
  assert.deepEqual(panAnimationGraphView(view, { frames: 10, values: 4 }, { startFrame: 1, endFrame: 100 }), {
    frameMin: 30, frameMax: 70, valueMin: -1, valueMax: 19
  });
  assert.deepEqual(panAnimationGraphView(view, { frames: 1000 }, { startFrame: 1, endFrame: 100 }), {
    frameMin: 60, frameMax: 100, valueMin: -5, valueMax: 15
  });
});

test('Graph view zoom preserves the frame/value beneath its pointer anchor', () => {
  const source = { frameMin: 0, frameMax: 100, valueMin: 0, valueMax: 100 };
  const zoomed = zoomAnimationGraphView(source, { frame: 25, value: 75 }, {
    timeFactor: 0.5, valueFactor: 0.25
  }, { startFrame: 0, endFrame: 100 });
  assert.equal(zoomed.frameMax - zoomed.frameMin, 50);
  assert.equal((25 - zoomed.frameMin) / (zoomed.frameMax - zoomed.frameMin), 0.25);
  assert.equal(zoomed.valueMax - zoomed.valueMin, 25);
  assert.equal((75 - zoomed.valueMin) / (zoomed.valueMax - zoomed.valueMin), 0.75);
  const atBoundary = zoomAnimationGraphView(source, { frame: 100, value: 0 }, {
    timeFactor: 0.01, valueFactor: 100
  }, { startFrame: 0, endFrame: 100 });
  assert.ok(atBoundary.frameMin >= 0 && atBoundary.frameMax <= 100);
  assert.ok(atBoundary.valueMax - atBoundary.valueMin > 0);
});

test('Graph Fit frames only visible channels and includes authored handle positions', () => {
  const keys = transformKeys();
  keys[0].curveHandles = { 'location.x': { out: { time: 0.5, value: 30 } } };
  keys[1].curveHandles = { 'location.x': { in: { time: 0.5, value: -10 } } };
  const fit = fitAnimationGraphView(keys, ['location.x'], { startFrame: 1, endFrame: 250 });
  assert.equal(fit.frameMin, 1);
  assert.equal(fit.frameMax, 14);
  assert.ok(fit.valueMin < -10);
  assert.ok(fit.valueMax > 30);
  const narrowFit = fitAnimationGraphView(transformKeys().map(key => ({ ...key, position: [0.001, 0.001, 0.001] })), ['location.x'], { startFrame: 1, endFrame: 250 });
  assert.ok(narrowFit.valueMax - narrowFit.valueMin < 0.01);
  const empty = fitAnimationGraphView(keys, ['not-a-channel'], { startFrame: 10, endFrame: 40 });
  assert.deepEqual(empty, { frameMin: 10, frameMax: 40, valueMin: 0, valueMax: 1 });
});


test('Graph box selection collects unique key frames across visible compatible channel overlays', () => {
  const keys = transformKeys();
  assert.deepEqual(selectAnimationGraphKeysInBox(keys, ['location.x', 'location.y'], {
    frameMin: 1, frameMax: 13, valueMin: 1, valueMax: 5
  }), [1, 13]);
  assert.deepEqual(selectAnimationGraphKeysInBox(keys, ['location.x'], {
    frameMin: 2, frameMax: 12, valueMin: -1, valueMax: 20
  }), []);
  assert.deepEqual(selectAnimationGraphKeysInBox(keys, ['rotation.x', 'unknown'], {
    frameMin: 1, frameMax: 20, valueMin: -1, valueMax: 20
  }), []);
});

test('multi-key graph move preserves complete transform key data and custom Bezier metadata', () => {
  const keys = transformKeys();
  keys[0].interpolation = 'BEZIER';
  keys[0].curveHandles = { 'location.x': { out: { time: 0.3, value: 4 } } };
  keys[0].handleModes = { 'location.x': { out: 'FREE' } };
  const moved = moveAnimationGraphKeyframes(keys, [1, 13], 5);
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.sourceFrames, [1, 13]);
  assert.deepEqual(moved.destinationFrames, [6, 18]);
  assert.deepEqual(moved.keyframes.map(key => key.frame), [6, 18]);
  assert.deepEqual(moved.keyframes[0].position, [0, 2, 3]);
  assert.deepEqual(moved.keyframes[0].curveHandles, keys[0].curveHandles);
  assert.deepEqual(moved.keyframes[0].handleModes, keys[0].handleModes);
  assert.equal(keys[0].frame, 1);
});

test('multi-key graph move rejects collisions, frame overflow, missing keys and invalid deltas atomically', () => {
  const keys = [...transformKeys(), { frame: 30, position: [4, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR' }];
  assert.match(moveAnimationGraphKeyframes(keys, [1, 13], 17).reason, /overlap an unselected key/);
  assert.match(moveAnimationGraphKeyframes(keys, [1, 13], -1).reason, /within frames/);
  assert.match(moveAnimationGraphKeyframes(keys, [1, 99], 1).reason, /no longer exist/);
  assert.match(moveAnimationGraphKeyframes(keys, [1], 0).reason, /non-zero whole number/);
  assert.match(moveAnimationGraphKeyframes(keys, [], 1).reason, /between one and 120/);
  assert.equal(keys[0].frame, 1);
  assert.equal(keys[1].frame, 13);
});

test('multi-key graph move supports material key records without changing PBR values', () => {
  const keys = materialKeys();
  keys[0].curveHandles = { roughness: { out: { time: 0.2, value: 0.1 } } };
  const moved = moveAnimationGraphKeyframes(keys, [1, 13], 2);
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.keyframes.map(key => key.frame), [3, 15]);
  assert.equal(moved.keyframes[0].color, 0x000000);
  assert.equal(moved.keyframes[0].roughness, 0);
  assert.deepEqual(moved.keyframes[0].curveHandles, keys[0].curveHandles);
});


test('multi-key graph moves preserve the 120-key cap and enforce valid storage-frame bounds', () => {
  const keys = Array.from({ length: 120 }, (_, index) => ({
    frame: index + 1, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR'
  }));
  const moved = moveAnimationGraphKeyframes(keys, keys.map(key => key.frame), 1);
  assert.equal(moved.ok, true);
  assert.equal(moved.keyframes.length, 120);
  assert.equal(moved.destinationFrames[0], 2);
  assert.equal(moved.destinationFrames.at(-1), 121);
  assert.match(moveAnimationGraphKeyframes([...keys, { ...keys[0], frame: 121 }], Array.from({ length: 121 }, (_, index) => index + 1), 1).reason, /one and 120/);
  assert.match(moveAnimationGraphKeyframes(keys, [1], 1, { minFrame: 0, maxFrame: 1000 }).reason, /valid graph frame range/);
  assert.equal(keys[0].frame, 1);
  assert.equal(keys.at(-1).frame, 120);
});

test('multi-key graph duplicate preserves complete transform records and Bezier metadata', () => {
  const keys = transformKeys();
  keys[0].interpolation = 'BEZIER';
  keys[0].curveHandles = { 'location.x': { out: { time: 0.31, value: 4 } } };
  keys[0].handleModes = { 'location.x': { out: 'ALIGNED' } };
  const duplicated = duplicateAnimationGraphKeyframes(keys, [1, 13]);
  assert.equal(duplicated.ok, true);
  assert.equal(duplicated.frameDelta, 13);
  assert.deepEqual(duplicated.sourceFrames, [1, 13]);
  assert.deepEqual(duplicated.destinationFrames, [14, 26]);
  assert.deepEqual(duplicated.keyframes.map(key => key.frame), [1, 13, 14, 26]);
  const original = duplicated.keyframes.find(key => key.frame === 1);
  const copy = duplicated.keyframes.find(key => key.frame === 14);
  assert.deepEqual(copy.position, original.position);
  assert.deepEqual(copy.quaternion, original.quaternion);
  assert.deepEqual(copy.scale, original.scale);
  assert.deepEqual(copy.curveHandles, original.curveHandles);
  assert.deepEqual(copy.handleModes, original.handleModes);
  assert.notEqual(copy.position, original.position);
  assert.notEqual(copy.curveHandles, original.curveHandles);
  assert.notEqual(copy.curveHandles['location.x'], original.curveHandles['location.x']);
  assert.equal(keys.length, 2);
  assert.equal(keys[0].frame, 1);
});

test('multi-key graph duplicate finds the next collision-free shift and wraps before end-of-range keys', () => {
  const blocked = [...transformKeys(), { frame: 14, position: [14, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR' }];
  const afterBlocked = duplicateAnimationGraphKeyframes(blocked, [1, 13]);
  assert.equal(afterBlocked.ok, true);
  assert.equal(afterBlocked.frameDelta, 14);
  assert.deepEqual(afterBlocked.destinationFrames, [15, 27]);
  const atEnd = [
    { frame: 990, position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR' },
    { frame: 1000, position: [10, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'BEZIER' }
  ];
  const before = duplicateAnimationGraphKeyframes(atEnd, [990, 1000]);
  assert.equal(before.ok, true);
  assert.equal(before.frameDelta, -11);
  assert.deepEqual(before.destinationFrames, [979, 989]);
});

test('multi-key graph duplicate supports material records and protects frame and track limits', () => {
  const materials = materialKeys();
  materials[0].curveHandles = { roughness: { out: { time: 0.2, value: 0.1 } } };
  materials[0].handleModes = { roughness: { out: 'VECTOR' } };
  const duplicated = duplicateAnimationGraphKeyframes(materials, [1, 13]);
  assert.equal(duplicated.ok, true);
  assert.equal(duplicated.keyframes.length, 4);
  assert.equal(duplicated.keyframes[2].color, 0x000000);
  assert.equal(duplicated.keyframes[2].roughness, 0);
  assert.equal(duplicated.keyframes[2].metalness, 0);
  assert.equal(duplicated.keyframes[2].detailStrength, 0);
  assert.deepEqual(duplicated.keyframes[2].curveHandles, materials[0].curveHandles);
  assert.deepEqual(duplicated.keyframes[2].handleModes, materials[0].handleModes);
  const full = Array.from({ length: 120 }, (_, index) => ({
    frame: index + 1, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR'
  }));
  assert.match(duplicateAnimationGraphKeyframes(full, [1]).reason, /120-key limit/);
  assert.match(duplicateAnimationGraphKeyframes(materials, [1, 999]).reason, /no longer exist/);
  assert.match(duplicateAnimationGraphKeyframes(materials, []).reason, /between one and 120/);
  assert.match(duplicateAnimationGraphKeyframes(materials, [1], { minFrame: 0, maxFrame: 1000 }).reason, /valid graph frame range/);
});



test('multi-key graph delete removes only selected complete transform records and preserves survivors', () => {
  const keys = transformKeys();
  keys[0].interpolation = 'BEZIER';
  keys[0].curveHandles = { 'location.x': { out: { time: 0.31, value: 4 } } };
  keys[0].handleModes = { 'location.x': { out: 'ALIGNED' } };
  keys.push({ frame: 28, position: [27, 8, 9], quaternion: [0, 0, 0, 1], scale: [2, 2, 2], interpolation: 'LINEAR' });
  const original = structuredClone(keys);
  const deleted = deleteAnimationGraphKeyframes(keys, [13, 1]);
  assert.equal(deleted.ok, true);
  assert.deepEqual(deleted.deletedFrames, [1, 13]);
  assert.deepEqual(deleted.remainingFrames, [28]);
  assert.equal(deleted.deletedCount, 2);
  assert.equal(deleted.remainingCount, 1);
  assert.deepEqual(deleted.keyframes, [original[2]]);
  assert.deepEqual(keys, original);
});

test('multi-key graph delete supports material keys and safe deletion of the entire track', () => {
  const materials = materialKeys();
  materials[0].curveHandles = { roughness: { out: { time: 0.2, value: 0.1 } } };
  materials[0].handleModes = { roughness: { out: 'VECTOR' } };
  const subset = deleteAnimationGraphKeyframes(materials, [13]);
  assert.equal(subset.ok, true);
  assert.deepEqual(subset.remainingFrames, [1]);
  assert.equal(subset.keyframes[0].color, materials[0].color);
  assert.equal(subset.keyframes[0].roughness, materials[0].roughness);
  assert.deepEqual(subset.keyframes[0].curveHandles, materials[0].curveHandles);
  assert.deepEqual(subset.keyframes[0].handleModes, materials[0].handleModes);
  const all = deleteAnimationGraphKeyframes(materials, [1, 13]);
  assert.equal(all.ok, true);
  assert.deepEqual(all.keyframes, []);
  assert.deepEqual(all.remainingFrames, []);
  assert.equal(all.deletedCount, 2);
  assert.equal(all.remainingCount, 0);
  assert.equal(materials.length, 2);
});

test('multi-key graph delete validates selection, stale keys, malformed tracks and the 120-key cap atomically', () => {
  const keys = transformKeys();
  assert.match(deleteAnimationGraphKeyframes(keys, []).reason, /between one and 120/);
  assert.match(deleteAnimationGraphKeyframes(keys, [1, 99]).reason, /no longer exist/);
  assert.match(deleteAnimationGraphKeyframes(keys, [1.5]).reason, /valid graph keys/);
  assert.match(deleteAnimationGraphKeyframes(keys, Array.from({ length: 121 }, (_, index) => index + 1)).reason, /between one and 120/);
  const duplicateFrames = [...keys, { ...keys[0], frame: 13 }];
  assert.match(deleteAnimationGraphKeyframes(duplicateFrames, [1]).reason, /duplicate or invalid frame records/);
  assert.deepEqual(keys.map(key => key.frame), [1, 13]);
});

test('multi-key graph value transform applies one shared delta to visible compatible transform channels', () => {
  const keys = transformKeys();
  keys[0].curveHandles = {
    'location.x': { out: { time: 0.2, value: 1.5 } },
    'location.y': { in: { time: 0.3, value: 1.25 } }
  };
  keys[0].handleModes = { 'location.x': { out: 'FREE' }, 'location.y': { in: 'ALIGNED' } };
  const original = structuredClone(keys);
  const shifted = transformAnimationGraphKeyframeValues(keys, [13, 1], ['location.x', 'location.y'], 2.5);
  assert.equal(shifted.ok, true);
  assert.equal(shifted.valueDelta, 2.5);
  assert.deepEqual(shifted.sourceFrames, [1, 13]);
  assert.deepEqual(shifted.channels, ['location.x', 'location.y']);
  assert.deepEqual(shifted.keyframes.map(key => key.position), [[2.5, 4.5, 3], [14.5, 6.5, 6]]);
  assert.deepEqual(shifted.keyframes[0].scale, original[0].scale);
  assert.deepEqual(shifted.keyframes[0].quaternion, original[0].quaternion);
  assert.deepEqual(shifted.keyframes[0].curveHandles, {
    'location.x': { out: { time: 0.2, value: 4 } },
    'location.y': { in: { time: 0.3, value: 3.75 } }
  });
  assert.deepEqual(shifted.keyframes[0].handleModes, original[0].handleModes);
  assert.deepEqual(keys, original, 'candidate generation must not mutate the source track');
});

test('multi-key graph value transform preserves packed RGB channels and supports PBR overlays', () => {
  const colors = materialKeys();
  colors[0].color = 0x102030;
  colors[1].color = 0x506070;
  colors[0].curveHandles = { 'color.r': { out: { time: 0.2, value: 20 } } };
  const shiftedColor = transformAnimationGraphKeyframeValues(colors, [1, 13], ['color.r', 'color.g', 'color.b'], 5);
  assert.equal(shiftedColor.ok, true);
  assert.equal(shiftedColor.valueDelta, 5);
  assert.deepEqual(shiftedColor.keyframes.map(key => key.color), [0x152535, 0x556575]);
  assert.deepEqual(shiftedColor.keyframes[0].curveHandles['color.r'].out, { time: 0.2, value: 25 });
  const pbr = materialKeys();
  pbr[1].roughness = 0.75;
  pbr[1].metalness = 0.5;
  pbr[1].detailStrength = 1.75;
  const shiftedPbr = transformAnimationGraphKeyframeValues(pbr, [1, 13], ['roughness', 'metalness', 'detailStrength'], 0.25);
  assert.equal(shiftedPbr.ok, true);
  assert.equal(shiftedPbr.valueDelta, 0.25);
  assert.deepEqual(shiftedPbr.keyframes.map(key => [key.roughness, key.metalness, key.detailStrength]), [
    [0.25, 0.25, 0.25], [1, 0.75, 2]
  ]);
});

test('multi-key graph value transform clamps one shared delta against every key and handle domain', () => {
  const colors = materialKeys();
  colors[0].color = 0xfdfcfa;
  colors[1].color = 0xfbf9f8;
  colors[0].curveHandles = { 'color.r': { out: { time: 0.2, value: 254 } } };
  const shifted = transformAnimationGraphKeyframeValues(colors, [1, 13], ['color.r', 'color.g', 'color.b'], 10);
  assert.equal(shifted.ok, true);
  assert.equal(shifted.valueDelta, 1);
  assert.deepEqual(shifted.keyframes.map(key => key.color), [0xfefdfb, 0xfcfaf9]);
  assert.equal(shifted.keyframes[0].curveHandles['color.r'].out.value, 255);

  const pbr = materialKeys();
  pbr[1].roughness = 0.95;
  pbr[1].detailStrength = 1.95;
  const bounded = transformAnimationGraphKeyframeValues(pbr, [1, 13], ['roughness', 'metalness', 'detailStrength'], 0.5);
  assert.equal(bounded.ok, true);
  assert.ok(Math.abs(bounded.valueDelta - 0.05) < 1e-12);
  assert.ok(Math.abs(bounded.keyframes[0].roughness - 0.05) < 1e-12);
  assert.equal(bounded.keyframes[1].roughness, 1);
});

test('multi-key graph value transform rejects stale, invalid, cross-family and malformed selections atomically', () => {
  const keys = transformKeys();
  assert.match(transformAnimationGraphKeyframeValues(keys, [], ['location.x'], 1).reason, /between one and 120/);
  assert.match(transformAnimationGraphKeyframeValues(keys, [1, 99], ['location.x'], 1).reason, /no longer exist/);
  assert.match(transformAnimationGraphKeyframeValues(keys, [1], ['location.x', 'scale.x'], 1).reason, /compatible unit family/);
  assert.match(transformAnimationGraphKeyframeValues(keys, [1], ['rotation.x'], 1).reason, /supported graph channels/);
  assert.match(transformAnimationGraphKeyframeValues(keys, [1], ['location.x'], Infinity).reason, /finite/);
  assert.match(transformAnimationGraphKeyframeValues(keys, [1.5], ['location.x'], 1).reason, /valid graph keys/);
  assert.match(transformAnimationGraphKeyframeValues(keys, Array.from({ length: 121 }, (_, index) => index + 1), ['location.x'], 1).reason, /between one and 120/);
  const duplicateFrames = [...keys, { ...keys[0], frame: 13 }];
  assert.match(transformAnimationGraphKeyframeValues(duplicateFrames, [1], ['location.x'], 1).reason, /duplicate or invalid frame records/);
  const malformedColor = materialKeys();
  malformedColor[0].color = Number.NaN;
  assert.match(transformAnimationGraphKeyframeValues(malformedColor, [1], ['color.r'], 1).reason, /invalid packed Base Color/);
  assert.deepEqual(keys.map(key => key.position), [[0, 2, 3], [12, 4, 6]]);
});

test('multi-key graph copy captures complete transform records without sharing nested Bezier metadata', () => {
  const keys = transformKeys();
  keys[0].interpolation = 'BEZIER';
  keys[0].curveHandles = { 'location.x': { out: { time: 0.31, value: 4 } } };
  keys[0].handleModes = { 'location.x': { out: 'ALIGNED' } };
  const original = structuredClone(keys);
  const copied = copyAnimationGraphKeyframes(keys, [13, 1]);
  assert.equal(copied.ok, true);
  assert.deepEqual(copied.sourceFrames, [1, 13]);
  assert.equal(copied.firstSourceFrame, 1);
  assert.equal(copied.copiedCount, 2);
  assert.deepEqual(copied.keyframes[0], original[0]);
  assert.notEqual(copied.keyframes[0].position, keys[0].position);
  assert.notEqual(copied.keyframes[0].curveHandles, keys[0].curveHandles);
  assert.notEqual(copied.keyframes[0].curveHandles['location.x'], keys[0].curveHandles['location.x']);
  assert.deepEqual(keys, original);
});

test('multi-key graph copy supports complete material records and rejects stale or malformed selections', () => {
  const materials = materialKeys();
  materials[0].curveHandles = { roughness: { out: { time: 0.2, value: 0.1 } } };
  materials[0].handleModes = { roughness: { out: 'VECTOR' } };
  const copied = copyAnimationGraphKeyframes(materials, [1]);
  assert.equal(copied.ok, true);
  assert.equal(copied.keyframes[0].color, 0x000000);
  assert.equal(copied.keyframes[0].roughness, 0);
  assert.deepEqual(copied.keyframes[0].curveHandles, materials[0].curveHandles);
  assert.deepEqual(copied.keyframes[0].handleModes, materials[0].handleModes);
  assert.match(copyAnimationGraphKeyframes(materials, []).reason, /between one and 120/);
  assert.match(copyAnimationGraphKeyframes(materials, [1, 99]).reason, /no longer exist/);
  assert.match(copyAnimationGraphKeyframes(materials, [1.5]).reason, /valid graph keys/);
  assert.match(copyAnimationGraphKeyframes([...materials, { ...materials[0], frame: 1 }], [1]).reason, /duplicate or invalid/);
  assert.deepEqual(materials.map(key => key.frame), [1, 13]);
});

test('multi-key graph paste anchors the copied range and preserves full records and relative spacing', () => {
  const source = transformKeys();
  source[0].interpolation = 'BEZIER';
  source[0].curveHandles = { 'location.x': { in: { time: 0.22, value: -1 }, out: { time: 0.37, value: 2 } } };
  source[0].handleModes = { 'location.x': { in: 'FREE', out: 'ALIGNED' } };
  const copied = copyAnimationGraphKeyframes(source, [1, 13]);
  const destination = [{ frame: 40, position: [40, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'CONSTANT' }];
  const pasted = pasteAnimationGraphKeyframes(destination, copied.keyframes, 100);
  assert.equal(pasted.ok, true);
  assert.equal(pasted.frameDelta, 99);
  assert.deepEqual(pasted.destinationFrames, [100, 112]);
  assert.deepEqual(pasted.keyframes.map(key => key.frame), [40, 100, 112]);
  assert.deepEqual(pasted.keyframes[1].position, source[0].position);
  assert.deepEqual(pasted.keyframes[1].quaternion, source[0].quaternion);
  assert.deepEqual(pasted.keyframes[1].scale, source[0].scale);
  assert.deepEqual(pasted.keyframes[1].curveHandles, source[0].curveHandles);
  assert.deepEqual(pasted.keyframes[1].handleModes, source[0].handleModes);
  assert.notEqual(pasted.keyframes[1].curveHandles, source[0].curveHandles);
  assert.deepEqual(destination.map(key => key.frame), [40]);
  assert.deepEqual(source.map(key => key.frame), [1, 13]);
});

test('multi-key graph paste supports material records and rejects frame collisions and overflow atomically', () => {
  const source = materialKeys();
  source[0].curveHandles = { roughness: { out: { time: 0.2, value: 0.1 } } };
  const clipboard = copyAnimationGraphKeyframes(source, [1, 13]).keyframes;
  const destination = [{ frame: 60, color: 0x123456, roughness: 0.3, metalness: 0.2, detailStrength: 1, interpolation: 'LINEAR' }];
  const pasted = pasteAnimationGraphKeyframes(destination, clipboard, 100);
  assert.equal(pasted.ok, true);
  assert.deepEqual(pasted.destinationFrames, [100, 112]);
  assert.equal(pasted.keyframes[1].color, source[0].color);
  assert.equal(pasted.keyframes[1].roughness, source[0].roughness);
  assert.deepEqual(pasted.keyframes[1].curveHandles, source[0].curveHandles);
  assert.match(pasteAnimationGraphKeyframes(destination, clipboard, 60).reason, /overwrite an existing destination key/);
  assert.match(pasteAnimationGraphKeyframes(destination, clipboard, 995).reason, /fit within frames/);
  const full = Array.from({ length: 119 }, (_, index) => ({
    frame: index + 100, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1], interpolation: 'LINEAR'
  }));
  assert.match(pasteAnimationGraphKeyframes(full, transformKeys(), 1).reason, /120-key limit/);
  assert.match(pasteAnimationGraphKeyframes(destination, [], 100).reason, /clipboard is empty/);
  assert.match(pasteAnimationGraphKeyframes(destination, clipboard, 0).reason, /paste anchor/);
  assert.deepEqual(destination.map(key => key.frame), [60]);
});



test('cross-track graph retime moves complete keys across compatible transform targets atomically', () => {
  const first = transformKeys();
  first[0].curveHandles = { 'location.x': { out: { time: 0.3, value: 2.5 } } };
  first[0].handleModes = { 'location.x': { out: 'FREE' } };
  const second = transformKeys().map(key => ({ ...key, position: [...key.position], quaternion: [...key.quaternion], scale: [...key.scale] }));
  const input = [
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1, 13] },
    { trackId: 'camera:b:transform', family: 'transform', keyframes: second, frames: [13] }
  ];
  const result = moveAnimationGraphKeyGroups(input, 2);
  assert.equal(result.ok, true);
  assert.equal(result.selectedCount, 3);
  assert.deepEqual(result.groups.map(group => group.destinationFrames), [[3, 15], [15]]);
  assert.deepEqual(result.groups[0].keyframes[0].curveHandles, first[0].curveHandles);
  assert.deepEqual(result.groups[0].keyframes[0].handleModes, first[0].handleModes);
  assert.equal(first[0].frame, 1);
  assert.equal(second[1].frame, 13);
});

test('cross-track graph retime supports multiple compatible material slots without mixing channel families', () => {
  const first = materialKeys();
  const second = materialKeys().map(key => ({ ...key }));
  const result = moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:material:0', family: 'material', keyframes: first, frames: [13] },
    { trackId: 'mesh:b:material:2', family: 'material', keyframes: second, frames: [13] }
  ], -1);
  assert.equal(result.ok, true);
  assert.deepEqual(result.groups.map(group => group.destinationFrames), [[12], [12]]);
});

test('cross-track graph retime rejects mixed families, duplicate tracks and stale selections', () => {
  const keys = transformKeys();
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [1] },
    { trackId: 'mesh:b:material:0', family: 'material', keyframes: materialKeys(), frames: [1] }
  ], 1).ok, false);
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [1] },
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [13] }
  ], 1).ok, false);
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [8] }
  ], 1).ok, false);
});

test('cross-track graph retime rejects any destination collision or frame overflow before returning candidates', () => {
  const first = transformKeys();
  const second = transformKeys();
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1] },
    { trackId: 'camera:b:transform', family: 'transform', keyframes: second, frames: [13] }
  ], 12).ok, false);
  const edge = [{ frame: 1000, position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] }];
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:edge:transform', family: 'transform', keyframes: edge, frames: [1000] }
  ], 1).ok, false);
  assert.equal(first[0].frame, 1);
  assert.equal(second[1].frame, 13);
});

test('cross-track graph operations enforce a 120-key aggregate selection cap', () => {
  const frames = [...Array.from({ length: 60 }, (_, index) => 100 + index * 2), ...Array.from({ length: 60 }, (_, index) => 500 + index)];
  const keys = frames.map((frame, index) => ({ frame, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] }));
  const selected = frames.slice(0, 60);
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: selected },
    { trackId: 'mesh:b:transform', family: 'transform', keyframes: keys, frames: selected }
  ], 1).ok, true);
  const tooManyA = frames.slice(0, 61);
  const tooManyB = frames.slice(0, 60);
  assert.equal(moveAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: tooManyA },
    { trackId: 'mesh:b:transform', family: 'transform', keyframes: keys, frames: tooManyB }
  ], 1).ok, false);
});

test('cross-track graph deletion preserves survivors and deletes complete records on every compatible track', () => {
  const first = transformKeys();
  first[0].curveHandles = { 'location.x': { out: { time: 0.4, value: 7 } } };
  const second = materialKeys();
  const result = deleteAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1] },
    { trackId: 'mesh:b:transform', family: 'transform', keyframes: transformKeys(), frames: [13] }
  ]);
  assert.equal(result.ok, true);
  assert.deepEqual(result.groups.map(group => group.remainingFrames), [[13], [1]]);
  assert.deepEqual(result.groups.map(group => group.deletedFrames), [[1], [13]]);
  assert.equal(first[0].curveHandles['location.x'].out.value, 7);
  assert.equal(deleteAnimationGraphKeyGroups([
    { trackId: 'mesh:a:material:0', family: 'material', keyframes: second, frames: [1, 13] }
  ]).groups[0].remainingCount, 0);
});

test('cross-track graph deletion rejects mixed-family, missing and over-limit selections atomically', () => {
  const keys = transformKeys();
  assert.equal(deleteAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [1] },
    { trackId: 'mesh:b:material:0', family: 'material', keyframes: materialKeys(), frames: [1] }
  ]).ok, false);
  assert.equal(deleteAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: [99] }
  ]).ok, false);
  assert.equal(deleteAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: keys, frames: Array.from({ length: 121 }, (_, index) => index + 1) }
  ]).ok, false);
  assert.equal(keys[0].frame, 1);
});

test('cross-track graph duplication uses one shared frame offset and preserves complete records', () => {
  const first = transformKeys();
  first[0].curveHandles = { 'location.x': { out: { time: 0.25, value: 2.5 } } };
  first[0].handleModes = { 'location.x': { out: 'FREE' } };
  const second = transformKeys().map(key => ({
    ...key, position: [...key.position], quaternion: [...key.quaternion], scale: [...key.scale]
  }));
  const result = duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1, 13] },
    { trackId: 'camera:b:transform', family: 'transform', keyframes: second, frames: [13] }
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.frameDelta, 13);
  assert.deepEqual(result.groups.map(group => group.destinationFrames), [[14, 26], [26]]);
  const firstDuplicate = result.groups[0].keyframes.find(key => key.frame === 14);
  assert.deepEqual(firstDuplicate.curveHandles, first[0].curveHandles);
  assert.deepEqual(firstDuplicate.handleModes, first[0].handleModes);
  assert.notEqual(firstDuplicate, first[0]);
  assert.deepEqual(first.map(key => key.frame), [1, 13]);
  assert.deepEqual(second.map(key => key.frame), [1, 13]);
});

test('cross-track Material duplication preserves a shared offset across slots and keeps channel metadata independent', () => {
  const first = materialKeys();
  first[0].curveHandles = { roughness: { out: { time: 0.3, value: 0.2 } } };
  const second = materialKeys().map(key => ({ ...key, color: key.color, handleModes: { ...(key.handleModes || {}) } }));
  const result = duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:a:material:0', family: 'material', keyframes: first, frames: [1] },
    { trackId: 'mesh:a:material:1', family: 'material', keyframes: second, frames: [13] }
  ]);
  assert.equal(result.ok, true);
  assert.equal(result.frameDelta, 13);
  assert.deepEqual(result.groups.map(group => group.destinationFrames), [[14], [26]]);
  assert.deepEqual(result.groups[0].keyframes.find(key => key.frame === 14).curveHandles, first[0].curveHandles);
  assert.deepEqual(first.map(key => key.frame), [1, 13]);
  assert.deepEqual(second.map(key => key.frame), [1, 13]);
});

test('cross-track duplication rejects any track collision, frame overflow, mixed family and per-track key-cap overflow', () => {
  const normal = transformKeys();
  const collision = transformKeys();
  collision.push({ frame: 14, position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] });
  const blocked = Array.from({ length: 119 }, (_, index) => ({
    frame: index + 1, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1]
  }));
  assert.equal(duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: normal, frames: [1] },
    { trackId: 'camera:b:transform', family: 'transform', keyframes: collision, frames: [13] }
  ]).ok, true);
  assert.equal(duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: blocked, frames: [119] }
  ]).ok, true);
  assert.equal(duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: normal, frames: [1] },
    { trackId: 'mesh:b:material:0', family: 'material', keyframes: materialKeys(), frames: [1] }
  ]).ok, false);
  const lower = Array.from({ length: 119 }, (_, index) => ({
    frame: index + 1, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1]
  }));
  const upper = Array.from({ length: 119 }, (_, index) => ({
    frame: index + 882, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1]
  }));
  const full = Array.from({ length: 120 }, (_, index) => ({
    frame: index + 1, position: [index, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1]
  }));
  assert.equal(duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:lower:transform', family: 'transform', keyframes: lower, frames: [1] },
    { trackId: 'mesh:upper:transform', family: 'transform', keyframes: upper, frames: [1000] }
  ]).ok, false);
  assert.equal(duplicateAnimationGraphKeyGroups([
    { trackId: 'mesh:full:transform', family: 'transform', keyframes: full, frames: [1] }
  ]).ok, false);
  assert.deepEqual(normal.map(key => key.frame), [1, 13]);
});

test('cross-track value transform applies one shared bound-clamped delta and preserves selected Bezier offsets', () => {
  const first = materialKeys();
  first[0].color = 0xc80000;
  first[0].curveHandles = { 'color.r': { out: { time: 0.3, value: 230 } } };
  const second = materialKeys();
  second[0].color = 0xf00000;
  second[0].curveHandles = { 'color.r': { out: { time: 0.2, value: 245 } } };
  const result = transformAnimationGraphKeyValueGroups([
    { trackId: 'mesh:a:material:0', family: 'material', keyframes: first, frames: [1] },
    { trackId: 'mesh:b:material:1', family: 'material', keyframes: second, frames: [1] }
  ], ['color.r'], 100);
  assert.equal(result.ok, true);
  assert.equal(result.valueDelta, 10);
  assert.deepEqual(result.groups.map(group => group.valueDelta), [10, 10]);
  assert.equal((result.groups[0].keyframes[0].color >>> 16) & 255, 210);
  assert.equal((result.groups[1].keyframes[0].color >>> 16) & 255, 250);
  assert.equal(result.groups[0].keyframes[0].curveHandles['color.r'].out.value, 240);
  assert.equal(result.groups[1].keyframes[0].curveHandles['color.r'].out.value, 255);
  assert.equal((first[0].color >>> 16) & 255, 200);
  assert.equal((second[0].color >>> 16) & 255, 240);
});

test('cross-track value transform supports Transform overlays and rejects incompatible channels and clamped no-ops', () => {
  const first = transformKeys();
  const second = transformKeys().map(key => ({ ...key, position: [...key.position], scale: [...key.scale], quaternion: [...key.quaternion] }));
  const result = transformAnimationGraphKeyValueGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1, 13] },
    { trackId: 'camera:b:transform', family: 'transform', keyframes: second, frames: [13] }
  ], ['location.x', 'location.y'], 2);
  assert.equal(result.ok, true);
  assert.equal(result.valueDelta, 2);
  assert.deepEqual(result.groups.map(group => group.changedCount), [2, 1]);
  assert.equal(result.groups[0].keyframes[0].position[0], 2);
  assert.equal(result.groups[1].keyframes[1].position[0], 14);
  assert.equal(transformAnimationGraphKeyValueGroups([
    { trackId: 'mesh:a:transform', family: 'transform', keyframes: first, frames: [1] }
  ], ['location.x', 'scale.x'], 1).ok, false);
  const top = materialKeys();
  top[0].color = 0xffffff;
  assert.equal(transformAnimationGraphKeyValueGroups([
    { trackId: 'mesh:top:material:0', family: 'material', keyframes: top, frames: [1] }
  ], ['color.r'], 1).ok, false);
  assert.equal(first[0].position[0], 0);
});
