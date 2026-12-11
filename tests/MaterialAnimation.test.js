import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MATERIAL_ANIMATION_MAX_KEYFRAMES,
  MATERIAL_ANIMATION_MAX_SLOTS,
  evaluateMaterialKeyframes,
  getMaterialKeyframeAt,
  insertMaterialKeyframe,
  normalizeMaterialAnimationTracks,
  normalizeMaterialKeyframes,
  removeMaterialKeyframe
} from '../src/core/MaterialAnimation.js';

const key = (frame, color, roughness, metalness, detailStrength = 1) => ({
  frame, color, roughness, metalness, detailStrength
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
