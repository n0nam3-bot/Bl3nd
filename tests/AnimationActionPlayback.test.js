import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_ACTION_PLAYBACK_LIMITS,
  getAnimationActionPlaybackFrame,
  normalizeAnimationActionPlayback,
  normalizeMaterialActionPlaybacks
} from '../src/core/AnimationActionPlayback.js';

const keys = [{ frame: 10 }, { frame: 20 }, { frame: 30 }];

 test('assigned Action playback normalizes IDs, anchor, enable, speed, offset and loop defaults', () => {
  assert.deepEqual(normalizeAnimationActionPlayback({ actionId: 'action-7' }), {
    actionId: 'action-7', anchorFrame: 1, enabled: true, speed: 1, offsetFrames: 0, loop: false
  });
  assert.equal(normalizeAnimationActionPlayback({ actionId: 'not-an-action' }), null);
  assert.equal(normalizeAnimationActionPlayback(null), null);
});

test('assigned Action playback clamps bounded per-target controls and rejects non-finite input', () => {
  const result = normalizeAnimationActionPlayback({
    actionId: 'action-2', anchorFrame: 5000, speed: 100, offsetFrames: -5000, enabled: false, loop: true
  });
  assert.equal(result.anchorFrame, ANIMATION_ACTION_PLAYBACK_LIMITS.maxFrame);
  assert.equal(result.speed, ANIMATION_ACTION_PLAYBACK_LIMITS.maxSpeed);
  assert.equal(result.offsetFrames, ANIMATION_ACTION_PLAYBACK_LIMITS.minOffsetFrames);
  assert.equal(result.enabled, false);
  assert.equal(result.loop, true);
  const invalidNumbers = normalizeAnimationActionPlayback({ actionId: 'action-2', speed: Infinity, offsetFrames: NaN });
  assert.equal(invalidNumbers.speed, 1);
  assert.equal(invalidNumbers.offsetFrames, 0);
});

test('independent playback maps the shared timeline to each assigned track local frame', () => {
  const normal = { actionId: 'action-1', anchorFrame: 10, speed: 1, offsetFrames: 0, enabled: true };
  const fast = { ...normal, speed: 2, offsetFrames: 3 };
  const slow = { ...normal, speed: 0.5, offsetFrames: -2 };
  assert.equal(getAnimationActionPlaybackFrame(10, normal, keys), 10);
  assert.equal(getAnimationActionPlaybackFrame(14, normal, keys), 14);
  assert.equal(getAnimationActionPlaybackFrame(14, fast, keys), 21);
  assert.equal(getAnimationActionPlaybackFrame(14, slow, keys), 10);
  assert.equal(getAnimationActionPlaybackFrame(14, { ...normal, enabled: false }, keys), null);
});

test('looping is bounded to the Action’s own key range and wraps negative offsets safely', () => {
  const playback = { actionId: 'action-1', anchorFrame: 10, speed: 1, offsetFrames: 0, enabled: true, loop: true };
  assert.equal(getAnimationActionPlaybackFrame(30, playback, keys), 30);
  assert.equal(getAnimationActionPlaybackFrame(31, playback, keys), 10);
  assert.equal(getAnimationActionPlaybackFrame(9, { ...playback, offsetFrames: -1 }, keys), 29);
});

test('invalid timeline values, empty keys and malformed track bounds return no local frame', () => {
  const playback = { actionId: 'action-1' };
  assert.equal(getAnimationActionPlaybackFrame(NaN, playback, keys), null);
  assert.equal(getAnimationActionPlaybackFrame(12, playback, []), null);
  assert.equal(getAnimationActionPlaybackFrame(12, playback, [{ frame: 20 }, { frame: 10 }]), null);
});

test('material Action playback records are deduplicated, slot-bounded and limited to live tracks', () => {
  const records = normalizeMaterialActionPlaybacks([
    { slotIndex: 2, playback: { actionId: 'action-3', speed: 2 } },
    { slotIndex: 1, playback: { actionId: 'action-4', loop: true } },
    { slotIndex: 2, playback: { actionId: 'action-5', offsetFrames: 4 } },
    { slotIndex: 8, playback: { actionId: 'action-6' } },
    { slotIndex: 0, playback: { actionId: 'bad id' } }
  ], 4, [1, 2]);
  assert.deepEqual(records.map(item => item.slotIndex), [1, 2]);
  assert.equal(records[0].playback.loop, true);
  assert.equal(records[1].playback.actionId, 'action-5');
  assert.equal(normalizeMaterialActionPlaybacks(records, 4, []).length, 0);
});
