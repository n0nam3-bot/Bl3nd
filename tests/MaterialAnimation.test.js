import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_ANIMATION_MAX_KEYFRAMES,
  MATERIAL_ANIMATION_MAX_SLOTS,
  evaluateMaterialKeyframes,
  getMaterialKeyframeAt,
  insertMaterialKeyframe,
  moveMaterialKeyframe,
  normalizeMaterialAnimationTracks,
  normalizeMaterialKeyframes,
  removeMaterialKeyframe,
  setMaterialKeyframeInterpolation
} from '../src/core/MaterialAnimation.js';

const key = (frame, color, roughness, metalness, detailStrength = 1, interpolation = 'LINEAR') => ({
  frame, color, roughness, metalness, detailStrength, interpolation
});

test('material tracks normalize, sort, deduplicate and reject unsupported slot/frame values', () => {
  const tracks = normalizeMaterialAnimationTracks([
    { slotIndex: 1, keyframes: [key(24, 0xffffff, 1, 1), key(1, 0x000000, 0, 0), key(24, 0x123456, 0.4, 0.2)] },
    { slotIndex: 0, keyframes: [key(0, 0xffffff, 1, 1)] },
    { slotIndex: 3, keyframes: [key(2, 0xffffff, 0.5, 0.2)] }
  ], 2);
  assert.deepEqual(tracks.map(track => track.slotIndex), [1]);
  assert.deepEqual(tracks[0].keyframes.map(item => item.frame), [1, 24]);
  assert.equal(tracks[0].keyframes[1].color, 0x123456);
  assert.equal(MATERIAL_ANIMATION_MAX_SLOTS, 128);
  assert.deepEqual(normalizeMaterialKeyframes([{ ...key(1, 0xffffff, 0.3, 0.4), roughness: 5 }, key(1, 0x000000, 0.5, 0.5)]), [key(1, 0x000000, 0.5, 0.5)]);
});

test('material key insert updates a frame or creates a sorted per-slot track', () => {
  const one = insertMaterialKeyframe([], 2, 24, key(24, 0xffffff, 1, 1));
  assert.equal(one.ok, true);
  assert.equal(one.updated, false);
  const two = insertMaterialKeyframe(one.tracks, 2, 1, key(1, 0x000000, 0, 0));
  assert.deepEqual(two.tracks[0].keyframes.map(item => item.frame), [1, 24]);
  const replacement = insertMaterialKeyframe(two.tracks, 2, 24, key(24, 0xabcdef, 0.3, 0.8, 1.5));
  assert.equal(replacement.updated, true);
  assert.equal(replacement.tracks[0].keyframes[1].color, 0xabcdef);
});

test('material keyframe count is bounded per slot but same-frame updates remain valid', () => {
  const keys = Array.from({ length: MATERIAL_ANIMATION_MAX_KEYFRAMES }, (_, index) => key(index + 1, 0xabcdef, index / 120, 0.5));
  const track = [{ slotIndex: 0, keyframes: keys }];
  assert.equal(insertMaterialKeyframe(track, 0, 500, key(500, 0xffffff, 0.2, 0.3)).ok, false);
  assert.equal(insertMaterialKeyframe(track, 0, 12, key(12, 0xffffff, 0.2, 0.3)).ok, true);
});

test('material interpolation blends Base Color and PBR values and holds both endpoints', () => {
  const keys = [key(1, 0x000000, 0, 0, 0), key(11, 0xffffff, 1, 1, 2)];
  assert.deepEqual(evaluateMaterialKeyframes(keys, -4), key(1, 0x000000, 0, 0, 0));
  assert.deepEqual(evaluateMaterialKeyframes(keys, 20), key(11, 0xffffff, 1, 1, 2));
  const middle = evaluateMaterialKeyframes(keys, 6);
  assert.equal(middle.color, 0x808080);
  assert.equal(middle.roughness, 0.5);
  assert.equal(middle.metalness, 0.5);
  assert.equal(middle.detailStrength, 1);
});

test('material key deletion removes an empty slot track and preserves other slots', () => {
  const a = insertMaterialKeyframe([], 0, 1, key(1, 0xffffff, 0.4, 0.1)).tracks;
  const b = insertMaterialKeyframe(a, 1, 12, key(12, 0x123456, 0.5, 0.2)).tracks;
  assert.equal(getMaterialKeyframeAt(b, 1, 12)?.color, 0x123456);
  const removed = removeMaterialKeyframe(b, 1, 12);
  assert.equal(removed.changed, true);
  assert.deepEqual(removed.tracks.map(track => track.slotIndex), [0]);
  assert.equal(removeMaterialKeyframe(removed.tracks, 1, 12).changed, false);
});


test('material interpolation can be changed per key and same-frame updates preserve its outgoing mode', () => {
  const inserted = insertMaterialKeyframe([], 0, 1, key(1, 0x000000, 0, 0)).tracks;
  const changed = setMaterialKeyframeInterpolation(inserted, 0, 1, 'BEZIER');
  assert.equal(changed.changed, true);
  assert.equal(changed.tracks[0].keyframes[0].interpolation, 'BEZIER');
  const updated = insertMaterialKeyframe(changed.tracks, 0, 1, key(1, 0xffffff, 1, 1));
  assert.equal(updated.tracks[0].keyframes[0].interpolation, 'BEZIER');
  assert.equal(setMaterialKeyframeInterpolation(updated.tracks, 0, 24, 'CONSTANT').changed, false);
});

test('material Constant and Bezier segments apply to every PBR channel and Base Color', () => {
  const constant = [key(1, 0x000000, 0, 0, 0, 'CONSTANT'), key(11, 0xffffff, 1, 1, 2)];
  assert.equal(evaluateMaterialKeyframes(constant, 9).roughness, 0);
  assert.equal(evaluateMaterialKeyframes(constant, 10).color, 0x000000);
  assert.deepEqual(evaluateMaterialKeyframes(constant, 11), key(11, 0xffffff, 1, 1, 2));
  const bezier = [key(1, 0x000000, 0, 0, 0, 'BEZIER'), key(11, 0xffffff, 1, 1, 2)];
  const quarter = evaluateMaterialKeyframes(bezier, 3.5);
  assert.equal(quarter.roughness, 0.15625);
  assert.equal(quarter.metalness, 0.15625);
  assert.equal(quarter.detailStrength, 0.3125);
  assert.equal(quarter.color, 0x282828);
});


test('Dope Sheet material retiming preserves slot, PBR values and interpolation', () => {
  const keys = [key(1, 0x000000, 0.1, 0.2, 0.3, 'BEZIER'), key(12, 0xffffff, 0.9, 0.8, 1.7, 'CONSTANT')];
  const tracks = [{ slotIndex: 2, keyframes: keys }];
  const moved = moveMaterialKeyframe(tracks, 2, 12, 18);
  assert.equal(moved.ok, true);
  assert.deepEqual(moved.tracks[0].keyframes.map(item => item.frame), [1, 18]);
  assert.equal(moved.tracks[0].keyframes[1].color, 0xffffff);
  assert.equal(moved.tracks[0].keyframes[1].roughness, 0.9);
  assert.equal(moved.tracks[0].keyframes[1].metalness, 0.8);
  assert.equal(moved.tracks[0].keyframes[1].detailStrength, 1.7);
  assert.equal(moved.tracks[0].keyframes[1].interpolation, 'CONSTANT');
  assert.equal(tracks[0].keyframes[1].frame, 12);
});

test('Dope Sheet refuses material key collisions and invalid destinations without changing the track', () => {
  const tracks = [{ slotIndex: 0, keyframes: [key(1, 0, 0.2, 0.2), key(10, 0xffffff, 0.8, 0.8)] }];
  assert.match(moveMaterialKeyframe(tracks, 0, 1, 10).reason, /already exists/);
  assert.match(moveMaterialKeyframe(tracks, 0, 1, 0).reason, /frames 1–1000/);
  assert.match(moveMaterialKeyframe(tracks, 0, 3, 4).reason, /No material key/);
  assert.equal(tracks[0].keyframes[0].frame, 1);
});

test('custom Graph Editor handles survive material normalization, same-frame updates and retiming', () => {
  const source = [{
    ...key(1, 0x112233, 0.2, 0.1, 0.5, 'BEZIER'),
    curveHandles: { roughness: { out: { time: 0.2, value: 0.05 } }, 'color.r': { out: { time: 0.3, value: 12 } } }
  }, key(12, 0xabcdef, 0.8, 0.7, 1.5)];
  const normalized = normalizeMaterialKeyframes(source);
  assert.deepEqual(normalized[0].curveHandles.roughness.out, { time: 0.2, value: 0.05 });
  const updated = insertMaterialKeyframe([{ slotIndex: 0, keyframes: normalized }], 0, 1, key(1, 0x445566, 0.4, 0.3, 1));
  assert.deepEqual(updated.tracks[0].keyframes[0].curveHandles['color.r'].out, { time: 0.3, value: 12 });
  const moved = moveMaterialKeyframe(updated.tracks, 0, 1, 3);
  assert.deepEqual(moved.tracks[0].keyframes.find(item => item.frame === 3).curveHandles.roughness.out, { time: 0.2, value: 0.05 });
});
