import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_NLA_LIMITS,
  ANIMATION_NLA_CHANNELS,
  appendAnimationNLAStrip,
  countAnimationNLAStrips,
  createAnimationNLAMetaStrip,
  createAnimationNLATransition,
  getAnimationNLAMetaStripSceneFrame,
  getAnimationNLAMetaStripSourceFrame,
  getAnimationNLAMetaStripTimelineEndFrame,
  getAnimationNLAStripActionFrame,
  getAnimationNLAStripChannelCurveValue,
  getAnimationNLAStripChannelInfluence,
  getAnimationNLAStripInfluence,
  getAnimationNLAStripInfluenceCurveSegmentHandles,
  getAnimationNLAStripTimelineEndFrame,
  getAnimationNLATransitionProgress,
  mixAnimationNLATransform,
  mixAnimationNLAMaterial,
  normalizeAnimationNLATracks,
  removeAnimationNLAStrip,
  removeAnimationNLAStripInfluenceKey,
  removeAnimationNLATransition,
  ungroupAnimationNLAMetaStrip,
  updateAnimationNLAMetaStrip,
  updateAnimationNLAStrip,
  setAnimationNLAStripInfluenceKey,
  setAnimationNLAStripInfluenceHandle,
  setAnimationNLAStripInfluenceHandleMode,
  blendAnimationNLATransform,
  blendAnimationNLAMaterial,
  updateAnimationNLATransition
} from '../src/core/AnimationNLA.js';

const transformAction = (id = 'action-1', name = 'Move') => ({
  id, name, kind: 'transform',
  keyframes: [
    { frame: 5, position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] },
    { frame: 15, position: [10, 0, 0], quaternion: [0, 0, 0, 1], scale: [2, 2, 2] }
  ]
});
const materialAction = { id: 'action-2', name: 'Tint', kind: 'material', keyframes: [
  { frame: 1, color: 0x000000, roughness: 0.2, metalness: 0, detailStrength: 1 },
  { frame: 11, color: 0xffffff, roughness: 0.8, metalness: 1, detailStrength: 2 }
] };
const baseTransform = { position: [1, 2, 3], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
const baseMaterial = { color: 0x808080, roughness: 0.5, metalness: 0.1, detailStrength: 1 };

test('NLA strip creation builds an independent lane and references the Action without copying keyframes', () => {
  const action = transformAction();
  const result = appendAnimationNLAStrip([], action, { startFrame: 20 }, baseTransform);
  assert.equal(result.changed, true);
  assert.equal(result.track.kind, 'transform');
  assert.equal(result.track.strips[0].actionId, action.id);
  assert.deepEqual(result.track.baseTransform, baseTransform);
  assert.equal('keyframes' in result.track, false);
  assert.equal(result.strip.name, action.name);
});

test('NLA append preserves unrelated strips that reference other library Actions', () => {
  const first = transformAction();
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 40 }, baseTransform, 0, [first, second]);
  assert.equal(two.changed, true);
  assert.equal(countAnimationNLAStrips(two.tracks), 2);
  assert.deepEqual(two.track.strips.map(item => item.actionId), ['action-1', 'action-3']);
});

test('NLA Material lanes are slot-specific and normalize their own base PBR settings', () => {
  const result = appendAnimationNLAStrip([], materialAction, { slotIndex: 2 }, baseMaterial, 3, [materialAction]);
  assert.equal(result.changed, true);
  assert.equal(result.track.kind, 'material');
  assert.equal(result.track.slotIndex, 2);
  assert.deepEqual(result.track.baseMaterial, baseMaterial);
  assert.equal(appendAnimationNLAStrip([], materialAction, { slotIndex: 3 }, baseMaterial, 3, [materialAction]).changed, false);
});


test('NLA blend envelopes keep zero-width legacy influence and fade across the full repeated scene strip', () => {
  const legacy = { startFrame: 20, actionStartFrame: 5, actionEndFrame: 15, scale: 2, repeat: 2, influence: 0.8 };
  assert.equal(getAnimationNLAStripInfluence(20, legacy), 0.8);
  assert.equal(getAnimationNLAStripInfluence(40, legacy), 0.8);
  assert.equal(getAnimationNLAStripInfluence(60, legacy), 0.8);
  assert.equal(getAnimationNLAStripInfluence(61, legacy), 0);

  const strip = { ...legacy, blendInFrames: 10, blendOutFrames: 10, blendCurve: 'linear' };
  assert.equal(getAnimationNLAStripTimelineEndFrame(strip), 60);
  assert.equal(getAnimationNLAStripInfluence(20, strip), 0);
  assert.equal(getAnimationNLAStripInfluence(25, strip), 0.4);
  assert.equal(getAnimationNLAStripInfluence(30, strip), 0.8);
  assert.equal(getAnimationNLAStripInfluence(50, strip), 0.8);
  assert.equal(getAnimationNLAStripInfluence(55, strip), 0.4);
  assert.equal(getAnimationNLAStripInfluence(60, strip), 0);
});

test('NLA envelopes support Linear, Smooth, Ease In and Ease Out curves', () => {
  const base = { startFrame: 20, actionStartFrame: 5, actionEndFrame: 15, scale: 1, repeat: 1, blendInFrames: 10, influence: 1 };
  assert.equal(getAnimationNLAStripInfluence(25, { ...base, blendCurve: 'linear' }), 0.5);
  assert.equal(getAnimationNLAStripInfluence(25, { ...base, blendCurve: 'smooth' }), 0.5);
  assert.equal(getAnimationNLAStripInfluence(25, { ...base, blendCurve: 'ease-in' }), 0.25);
  assert.equal(getAnimationNLAStripInfluence(25, { ...base, blendCurve: 'ease-out' }), 0.75);
});

test('NLA envelope widths and curve normalize safely and persist through strip updates', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, {
    startFrame: 20, blendInFrames: 999, blendOutFrames: -9, blendCurve: 'invalid'
  }, baseTransform);
  assert.equal(created.changed, true);
  assert.equal(created.strip.blendInFrames, 10);
  assert.equal(created.strip.blendOutFrames, 0);
  assert.equal(created.strip.blendCurve, 'smooth');
  const updated = updateAnimationNLAStrip(created.tracks, [action], created.track.id, created.strip.id, {
    blendInFrames: 3, blendOutFrames: 4, blendCurve: 'ease-out'
  }, 0);
  assert.equal(updated.changed, true);
  assert.equal(updated.strip.blendInFrames, 3);
  assert.equal(updated.strip.blendOutFrames, 4);
  assert.equal(updated.strip.blendCurve, 'ease-out');
});

test('NLA envelope clamps fade widths to the effective strip duration', () => {
  const strip = { startFrame: 998, actionStartFrame: 5, actionEndFrame: 15, scale: 1, repeat: 1, blendInFrames: 240, blendOutFrames: 0, influence: 1, blendCurve: 'linear' };
  assert.equal(getAnimationNLAStripTimelineEndFrame(strip), 1000);
  assert.equal(getAnimationNLAStripInfluence(998, strip), 0);
  assert.equal(getAnimationNLAStripInfluence(999, strip), 0.5);
  assert.equal(getAnimationNLAStripInfluence(1000, strip), 1);
});

test('NLA source time maps through start, scale, repeat and reverse with an inclusive end hold', () => {
  const strip = { startFrame: 20, actionStartFrame: 5, actionEndFrame: 15, scale: 2, repeat: 2, reverse: false };
  assert.equal(getAnimationNLAStripActionFrame(19, strip), null);
  assert.equal(getAnimationNLAStripActionFrame(20, strip), 5);
  assert.equal(getAnimationNLAStripActionFrame(30, strip), 10);
  assert.equal(getAnimationNLAStripActionFrame(40, strip), 5);
  assert.equal(getAnimationNLAStripActionFrame(60, strip), 15);
  assert.equal(getAnimationNLAStripActionFrame(61, strip), null);
  assert.equal(getAnimationNLAStripTimelineEndFrame(strip), 60);
  assert.equal(getAnimationNLAStripActionFrame(20, { ...strip, reverse: true }), 15);
});

test('NLA timing and blend settings remain bounded and non-finite input falls back safely', () => {
  const action = transformAction();
  const result = appendAnimationNLAStrip([], action, {
    startFrame: 5000, scale: 1000, repeat: 99, influence: Infinity, blendMode: 'invalid'
  }, baseTransform);
  assert.equal(result.changed, true);
  assert.equal(result.strip.startFrame, ANIMATION_NLA_LIMITS.maxFrame);
  assert.equal(result.strip.scale, ANIMATION_NLA_LIMITS.maxScale);
  assert.equal(result.strip.repeat, ANIMATION_NLA_LIMITS.maxRepeat);
  assert.equal(result.strip.influence, 1);
  assert.equal(result.strip.blendMode, 'replace');
  assert.equal(getAnimationNLAStripActionFrame(999, { ...result.strip, muted: true }), null);
});

test('NLA normalization rejects missing Actions, mismatched families, bad IDs and out-of-range slots', () => {
  const source = [{
    id: 'nla-track-1', name: 'Lane', kind: 'transform', slotIndex: null,
    strips: [
      { id: 'nla-strip-1', actionId: 'missing', startFrame: 1 },
      { id: 'nla-strip-2', actionId: 'action-2', startFrame: 1 },
      { id: 'bad-id', actionId: 'action-1', startFrame: 1 }
    ]
  }];
  assert.deepEqual(normalizeAnimationNLATracks(source, [transformAction(), materialAction], 0), []);
  const valid = appendAnimationNLAStrip([], transformAction(), {}, baseTransform);
  const normalized = normalizeAnimationNLATracks(valid.tracks, [transformAction()], 0);
  assert.equal(normalized.length, 1);
});

test('NLA strips can be edited and removed; empty tracks are removed automatically', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 10 }, baseTransform);
  const trackId = created.track.id;
  const stripId = created.strip.id;
  const updated = updateAnimationNLAStrip(created.tracks, [action], trackId, stripId, { startFrame: 30, muted: true }, 0);
  assert.equal(updated.changed, true);
  assert.equal(updated.strip.startFrame, 30);
  assert.equal(updated.strip.muted, true);
  const removed = removeAnimationNLAStrip(updated.tracks, [action], trackId, stripId, 0);
  assert.equal(removed.changed, true);
  assert.equal(removed.removedTrack, true);
  assert.deepEqual(removed.tracks, []);
});

test('NLA per-target track and strip limits reject further appends without changing the input', () => {
  const action = transformAction();
  let tracks = [];
  for (let index = 0; index < ANIMATION_NLA_LIMITS.stripsPerTarget; index++) {
    const added = appendAnimationNLAStrip(tracks, action, { startFrame: Math.min(1000, index + 1) }, baseTransform);
    assert.equal(added.changed, true);
    tracks = added.tracks;
  }
  const blocked = appendAnimationNLAStrip(tracks, action, {}, baseTransform);
  assert.equal(blocked.changed, false);
  assert.equal(countAnimationNLAStrips(tracks), ANIMATION_NLA_LIMITS.stripsPerTarget);
});

test('NLA Replace blend mixes a sampled transform by influence without rewriting its source values', async () => {
  const { blendAnimationNLATransform } = await import('../src/core/AnimationNLA.js');
  const base = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
  const sample = { position: [10, 4, 2], quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [3, 3, 3] };
  const reference = base;
  const blended = blendAnimationNLATransform(base, sample, reference, 0.5, 'replace');
  assert.deepEqual(blended.position, [5, 2, 1]);
  assert.equal(blended.scale[0], 2);
  assert.ok(Math.abs(blended.quaternion[2] - Math.sin(Math.PI / 8)) < 1e-6);
  assert.deepEqual(base.position, [0, 0, 0]);
});

test('NLA Add blend applies relative transform deltas and composes rotation/scale', async () => {
  const { blendAnimationNLATransform } = await import('../src/core/AnimationNLA.js');
  const base = { position: [100, 0, 0], quaternion: [0, 0, 0, 1], scale: [2, 2, 2] };
  const reference = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
  const sample = { position: [10, 0, 0], quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [3, 3, 3] };
  const blended = blendAnimationNLATransform(base, sample, reference, 0.5, 'add');
  assert.deepEqual(blended.position, [105, 0, 0]);
  assert.equal(blended.scale[0], 4);
  assert.ok(Math.abs(blended.quaternion[2] - Math.sin(Math.PI / 8)) < 1e-6);
});

test('NLA Material Replace and Add blend PBR/color channels by influence with clamping', async () => {
  const { blendAnimationNLAMaterial } = await import('../src/core/AnimationNLA.js');
  const replace = blendAnimationNLAMaterial(
    { color: 0x000000, roughness: 0.2, metalness: 0, detailStrength: 0 },
    { color: 0xffffff, roughness: 1, metalness: 1, detailStrength: 2 },
    { color: 0x000000, roughness: 0.2, metalness: 0, detailStrength: 0 }, 0.5, 'replace'
  );
  assert.deepEqual(replace, { color: 0x808080, roughness: 0.6, metalness: 0.5, detailStrength: 1 });
  const add = blendAnimationNLAMaterial(
    { color: 0x808080, roughness: 0.5, metalness: 0.5, detailStrength: 1 },
    { color: 0xffffff, roughness: 1, metalness: 1, detailStrength: 2 },
    { color: 0x808080, roughness: 0.5, metalness: 0.5, detailStrength: 1 }, 1, 'add'
  );
  assert.deepEqual(add, { color: 0xffffff, roughness: 1, metalness: 1, detailStrength: 2 });
});


test('NLA Meta Strip groups existing strip IDs and remaps the shared timeline without copying Actions', () => {
  const first = transformAction('action-1', 'Move');
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 30, scale: 0.5 }, baseTransform, 0, [first, second]);
  const childSnapshots = two.tracks[0].strips.map(strip => structuredClone(strip));
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id, { name: 'Walk Cycle', startFrame: 100, scale: 2 }, [first, second]);
  assert.equal(grouped.changed, true);
  assert.deepEqual(grouped.metaStrip.stripIds, childSnapshots.map(strip => strip.id));
  assert.equal(grouped.metaStrip.name, 'Walk Cycle');
  assert.deepEqual(grouped.tracks[0].strips, childSnapshots);
  assert.equal('keyframes' in grouped.metaStrip, false);
  assert.equal(getAnimationNLAMetaStripTimelineEndFrame(grouped.tracks[0]), 150);
  assert.equal(getAnimationNLAMetaStripSourceFrame(100, grouped.tracks[0]), 10);
  assert.equal(getAnimationNLAMetaStripSourceFrame(110, grouped.tracks[0]), 15);
  assert.equal(getAnimationNLAMetaStripSourceFrame(150, grouped.tracks[0]), 35);
  assert.equal(getAnimationNLAMetaStripSceneFrame(25, grouped.tracks[0]), 130);
});

test('NLA Meta Strip supports reverse, mute, update, and safe normalization bounds', () => {
  const first = transformAction('action-1', 'Move');
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 30 }, baseTransform, 0, [first, second]);
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id, { startFrame: 100 }, [first, second]);
  const reversed = updateAnimationNLAMetaStrip(grouped.tracks, [first, second], two.track.id,
    { reverse: true, muted: true, startFrame: 500, scale: 3 }, 0);
  assert.equal(reversed.changed, true);
  assert.equal(reversed.metaStrip.reverse, true);
  assert.equal(getAnimationNLAMetaStripSourceFrame(500, reversed.tracks[0]), null);
  const unmuted = updateAnimationNLAMetaStrip(reversed.tracks, [first, second], two.track.id, { muted: false }, 0);
  assert.equal(getAnimationNLAMetaStripSourceFrame(500, unmuted.tracks[0]), 40);
  assert.equal(getAnimationNLAMetaStripTimelineEndFrame(unmuted.tracks[0]), 590);
  const normalized = normalizeAnimationNLATracks(unmuted.tracks, [first, second], 0);
  assert.deepEqual(normalized[0].metaStrip, unmuted.metaStrip);
});

test('NLA Meta Strip ungroup bakes group placement, scale, reverse and fade direction back to child strips', () => {
  const first = transformAction('action-1', 'Move');
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10, blendInFrames: 2, blendOutFrames: 3 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 30, scale: 0.5, blendInFrames: 1, blendOutFrames: 2 }, baseTransform, 0, [first, second]);
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id,
    { name: 'Reversed Group', startFrame: 100, scale: 2, reverse: true }, [first, second]);
  assert.equal(grouped.changed, true);
  const groupTrack = grouped.tracks[0];
  const ungrouped = ungroupAnimationNLAMetaStrip(grouped.tracks, [first, second], two.track.id, 0);
  assert.equal(ungrouped.changed, true);
  assert.equal(ungrouped.stripCount, 2);
  assert.equal('metaStrip' in ungrouped.tracks[0], false);
  const restoredById = new Map(ungrouped.tracks[0].strips.map(strip => [strip.id, strip]));
  for (const original of groupTrack.strips) {
    const restored = restoredById.get(original.id);
    for (const frame of [101, 111, 121, 131, 141, 151, 159]) {
      const sourceFrame = getAnimationNLAMetaStripSourceFrame(frame, groupTrack);
      const originalActionFrame = sourceFrame === null ? null : getAnimationNLAStripActionFrame(sourceFrame, original);
      const restoredActionFrame = getAnimationNLAStripActionFrame(frame, restored);
      assert.equal(restoredActionFrame, originalActionFrame, `action frame mismatch for ${original.id} at scene frame ${frame}`);
      if (originalActionFrame !== null) {
        const originalInfluence = getAnimationNLAStripInfluence(sourceFrame, original);
        const restoredInfluence = getAnimationNLAStripInfluence(frame, restored);
        assert.equal(restoredInfluence, originalInfluence, `influence mismatch for ${original.id} at scene frame ${frame}`);
      }
    }
  }
});

test('NLA Meta Strip remains attached when one child is removed and disappears with its final child', () => {
  const first = transformAction('action-1', 'Move');
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 30 }, baseTransform, 0, [first, second]);
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id, { startFrame: 200, scale: 2 }, [first, second]);
  const removed = removeAnimationNLAStrip(grouped.tracks, [first, second], two.track.id, grouped.tracks[0].strips[0].id, 0);
  assert.equal(removed.changed, true);
  assert.equal(removed.tracks[0].metaStrip.stripIds.length, 1);
  assert.equal(getAnimationNLAMetaStripSourceFrame(200, removed.tracks[0]), 30);
  const final = removeAnimationNLAStrip(removed.tracks, [first, second], two.track.id, removed.tracks[0].strips[0].id, 0);
  assert.equal(final.removedTrack, true);
  assert.deepEqual(final.tracks, []);
});

test('NLA Meta Strip refuses lossy ungrouping when integer child starts or fade widths cannot preserve group timing', () => {
  const first = transformAction('action-1', 'Move');
  const second = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 13, blendInFrames: 1 }, baseTransform, 0, [first, second]);
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id, { startFrame: 100, scale: 0.5 }, [first, second]);
  assert.equal(grouped.changed, true);
  const ungrouped = ungroupAnimationNLAMetaStrip(grouped.tracks, [first, second], two.track.id, 0);
  assert.equal(ungrouped.changed, false);
  assert.match(ungrouped.reason, /fractional timing/);
});

test('NLA Meta Strip rejects one-child groups, duplicate grouping and unsafe ungroup bounds', () => {
  const shortFirst = transformAction('action-1', 'Move');
  const shortSecond = transformAction('action-3', 'Turn');
  const one = appendAnimationNLAStrip([], shortFirst, {}, baseTransform, 0, [shortFirst, shortSecond]);
  assert.equal(createAnimationNLAMetaStrip(one.tracks, one.track.id, {}, [shortFirst, shortSecond]).changed, false);
  const two = appendAnimationNLAStrip(one.tracks, shortSecond, { startFrame: 30 }, baseTransform, 0, [shortFirst, shortSecond]);
  const grouped = createAnimationNLAMetaStrip(two.tracks, two.track.id, {}, [shortFirst, shortSecond]);
  assert.equal(createAnimationNLAMetaStrip(grouped.tracks, two.track.id, {}, [shortFirst, shortSecond]).changed, false);

  const longAction = id => ({
    id, name: 'Long Fade', kind: 'transform',
    keyframes: [
      { frame: 1, position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] },
      { frame: 201, position: [10, 0, 0], quaternion: [0, 0, 0, 1], scale: [2, 2, 2] }
    ]
  });
  const fadeA = longAction('action-4');
  const fadeB = longAction('action-5');
  const fadeOne = appendAnimationNLAStrip([], fadeA, { startFrame: 10, blendInFrames: 200 }, baseTransform, 0, [fadeA, fadeB]);
  const fadeTwo = appendAnimationNLAStrip(fadeOne.tracks, fadeB, { startFrame: 10, blendInFrames: 200 }, baseTransform, 0, [fadeA, fadeB]);
  const fadeGroup = createAnimationNLAMetaStrip(fadeTwo.tracks, fadeTwo.track.id, { startFrame: 100, scale: 2 }, [fadeA, fadeB]);
  assert.equal(fadeGroup.changed, true);
  const ungrouped = ungroupAnimationNLAMetaStrip(fadeGroup.tracks, [fadeA, fadeB], fadeTwo.track.id, 0);
  assert.equal(ungrouped.changed, false);
});


test('NLA Transition creates a bounded crossfade between sequential overlapping strips without copying Actions', () => {
  const first = transformAction('action-1', 'Depart');
  const second = transformAction('action-3', 'Arrive');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 15 }, baseTransform, 0, [first, second]);
  const created = createAnimationNLATransition(two.tracks, [first, second], two.track.id, {
    fromStripId: one.strip.id, toStripId: two.strip.id, curve: 'linear'
  }, 0);
  assert.equal(created.changed, true);
  assert.deepEqual(created.transition, {
    id: 'nla-transition-1', fromStripId: one.strip.id, toStripId: two.strip.id,
    startFrame: 15, endFrame: 20, curve: 'linear', muted: false
  });
  assert.equal(created.tracks[0].strips.length, 2);
  assert.equal(created.tracks[0].transitions.length, 1);
  assert.equal(created.tracks[0].strips[0].actionId, first.id);
  assert.equal(created.tracks[0].strips[1].actionId, second.id);
  assert.equal(getAnimationNLATransitionProgress(15, created.transition), 0);
  assert.equal(getAnimationNLATransitionProgress(17.5, created.transition), 0.5);
  assert.equal(getAnimationNLATransitionProgress(20, created.transition), 1);
  assert.equal(getAnimationNLATransitionProgress(14, created.transition), null);
});

test('NLA Transition validates order, overlap, ownership and one-transition-per-child limits', () => {
  const first = transformAction('action-1', 'First');
  const second = transformAction('action-3', 'Second');
  const third = transformAction('action-4', 'Third');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second, third]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 15 }, baseTransform, 0, [first, second, third]);
  const three = appendAnimationNLAStrip(two.tracks, third, { startFrame: 40 }, baseTransform, 0, [first, second, third]);
  assert.equal(createAnimationNLATransition(three.tracks, [first, second, third], three.track.id, {
    fromStripId: two.strip.id, toStripId: one.strip.id
  }, 0).changed, false);
  assert.equal(createAnimationNLATransition(three.tracks, [first, second, third], three.track.id, {
    fromStripId: one.strip.id, toStripId: three.strip.id
  }, 0).changed, false);
  const valid = createAnimationNLATransition(three.tracks, [first, second, third], three.track.id, {
    fromStripId: one.strip.id, toStripId: two.strip.id
  }, 0);
  assert.equal(valid.changed, true);
  assert.equal(createAnimationNLATransition(valid.tracks, [first, second, third], three.track.id, {
    fromStripId: two.strip.id, toStripId: three.strip.id
  }, 0).changed, false);
});

test('NLA Transition curve edits and child timing edits are safe; removing a child removes its transition', () => {
  const first = transformAction('action-1', 'Depart');
  const second = transformAction('action-3', 'Arrive');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 15 }, baseTransform, 0, [first, second]);
  const created = createAnimationNLATransition(two.tracks, [first, second], two.track.id, {
    fromStripId: one.strip.id, toStripId: two.strip.id
  }, 0);
  const transitionId = created.transition.id;
  const updated = updateAnimationNLATransition(created.tracks, [first, second], two.track.id, transitionId, {
    curve: 'ease-in', muted: true, startFrame: 16
  }, 0);
  assert.equal(updated.changed, true);
  assert.equal(updated.transition.curve, 'ease-in');
  assert.equal(updated.transition.muted, true);
  assert.equal(getAnimationNLATransitionProgress(16, updated.transition), null);
  assert.equal(updateAnimationNLAStrip(updated.tracks, [first, second], two.track.id, one.strip.id, { startFrame: 16 }, 0).changed, false);
  const removed = removeAnimationNLAStrip(updated.tracks, [first, second], two.track.id, one.strip.id, 0);
  assert.equal(removed.changed, true);
  assert.equal(removed.tracks[0].transitions, undefined);
  const noOp = removeAnimationNLATransition(removed.tracks, [first, second], two.track.id, transitionId, 0);
  assert.equal(noOp.changed, false);
});

test('NLA Transition model survives Meta Strip reverse and ungroup maps direction and timing', () => {
  const first = transformAction('action-1', 'Depart');
  const second = transformAction('action-3', 'Arrive');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 15 }, baseTransform, 0, [first, second]);
  const transition = createAnimationNLATransition(two.tracks, [first, second], two.track.id, {
    fromStripId: one.strip.id, toStripId: two.strip.id, curve: 'linear'
  }, 0);
  const grouped = createAnimationNLAMetaStrip(transition.tracks, two.track.id,
    { name: 'Group', startFrame: 100, scale: 1, reverse: true }, [first, second]);
  assert.equal(grouped.changed, true);
  const ungrouped = ungroupAnimationNLAMetaStrip(grouped.tracks, [first, second], two.track.id, 0);
  assert.equal(ungrouped.changed, true);
  const restored = ungrouped.tracks[0].transitions[0];
  assert.equal(restored.fromStripId, two.strip.id);
  assert.equal(restored.toStripId, one.strip.id);
  assert.equal(restored.startFrame, 105);
  assert.equal(restored.endFrame, 110);
  assert.equal(restored.curve, 'linear');
});

test('NLA Meta Strip refuses to round fractional transition frames while ungrouping', () => {
  const first = transformAction('action-1', 'Depart');
  const second = transformAction('action-3', 'Arrive');
  const one = appendAnimationNLAStrip([], first, { startFrame: 10 }, baseTransform, 0, [first, second]);
  const two = appendAnimationNLAStrip(one.tracks, second, { startFrame: 14 }, baseTransform, 0, [first, second]);
  const transition = createAnimationNLATransition(two.tracks, [first, second], two.track.id, {
    fromStripId: one.strip.id, toStripId: two.strip.id, startFrame: 17, endFrame: 19
  }, 0);
  assert.equal(transition.changed, true);
  const grouped = createAnimationNLAMetaStrip(transition.tracks, two.track.id,
    { startFrame: 100, scale: 1.5, reverse: true }, [first, second]);
  assert.equal(grouped.changed, true);
  const ungrouped = ungroupAnimationNLAMetaStrip(grouped.tracks, [first, second], two.track.id, 0);
  assert.equal(ungrouped.changed, false);
  assert.match(ungrouped.reason, /fractional transition frames/);
  assert.equal(grouped.tracks[0].transitions[0].startFrame, 17);
});

test('NLA Transition mixes evaluated Transform and Material poses with quaternion-safe interpolation', () => {
  const fromTransform = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
  const toTransform = { position: [10, 4, 2], quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [3, 3, 3] };
  const transform = mixAnimationNLATransform(fromTransform, toTransform, 0.5);
  assert.deepEqual(transform.position, [5, 2, 1]);
  assert.deepEqual(transform.scale, [2, 2, 2]);
  assert.ok(Math.abs(transform.quaternion[2] - Math.sin(Math.PI / 8)) < 1e-6);

  const fromMaterial = { color: 0x000000, roughness: 0.2, metalness: 0, detailStrength: 0 };
  const toMaterial = { color: 0xffffff, roughness: 1, metalness: 1, detailStrength: 2 };
  assert.deepEqual(mixAnimationNLAMaterial(fromMaterial, toMaterial, 0.5), {
    color: 0x808080, roughness: 0.6, metalness: 0.5, detailStrength: 1
  });
});


test('NLA per-channel influence curves normalize, clamp, sort and preserve only supported channels', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 20, channelInfluenceCurves: {
    'location.x': [
      { frame: 25, value: 2, interpolation: 'smooth' },
      { frame: 22, value: -1, interpolation: 'linear' },
      { frame: 22, value: 0.4, interpolation: 'linear' },
      { frame: 999, value: 0.2 },
      { frame: 24.5, value: 0.5 }
    ],
    roughness: [{ frame: 22, value: 0.4 }],
    'scale.x': [{ frame: 23, value: 0.75, interpolation: 'smooth' }]
  } }, baseTransform);
  assert.equal(created.changed, true);
  assert.deepEqual(created.strip.channelInfluenceCurves, {
    'location.x': [
      { frame: 22, value: 0.4, interpolation: 'linear' },
      { frame: 25, value: 1, interpolation: 'smooth' }
    ],
    'scale.x': [{ frame: 23, value: 0.75, interpolation: 'smooth' }]
  });
  assert.deepEqual(ANIMATION_NLA_CHANNELS.transform, ['location.x', 'location.y', 'location.z', 'rotation', 'scale.x', 'scale.y', 'scale.z']);
});

test('NLA per-channel influence curve evaluates linearly or smoothly and multiplies the strip envelope', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 20, influence: 0.8, blendInFrames: 10, blendCurve: 'linear' }, baseTransform);
  const keyed = setAnimationNLAStripInfluenceKey(created.tracks, [action], created.track.id, created.strip.id,
    'location.x', 20, 0, 'linear', 0);
  const middle = setAnimationNLAStripInfluenceKey(keyed.tracks, [action], created.track.id, created.strip.id,
    'location.x', 30, 1, 'smooth', 0);
  assert.equal(middle.changed, true);
  assert.equal(getAnimationNLAStripChannelCurveValue(25, middle.strip, 'location.x'), 0.5);
  assert.equal(getAnimationNLAStripChannelInfluence(25, middle.strip, 'location.x'), 0.2);
  assert.equal(getAnimationNLAStripChannelInfluence(25, middle.strip, 'location.y'), 0.4);
  assert.ok(Math.abs(getAnimationNLAStripChannelCurveValue(25, middle.strip, 'location.x') - 0.5) < 1e-9);
});

test('NLA per-channel influence keys insert, update and remove atomically with frame and key-count guards', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 20 }, baseTransform);
  const trackId = created.track.id;
  const stripId = created.strip.id;
  const inserted = setAnimationNLAStripInfluenceKey(created.tracks, [action], trackId, stripId, 'location.y', 24, 0.25, 'smooth', 0);
  assert.equal(inserted.changed, true);
  assert.equal(inserted.updatedKey, false);
  const updated = setAnimationNLAStripInfluenceKey(inserted.tracks, [action], trackId, stripId, 'location.y', 24, 0.75, 'linear', 0);
  assert.equal(updated.changed, true);
  assert.equal(updated.updatedKey, true);
  assert.deepEqual(updated.strip.channelInfluenceCurves['location.y'], [{ frame: 24, value: 0.75, interpolation: 'linear' }]);
  assert.equal(setAnimationNLAStripInfluenceKey(updated.tracks, [action], trackId, stripId, 'roughness', 24, 0.5, 'linear', 0).changed, false);
  assert.equal(setAnimationNLAStripInfluenceKey(updated.tracks, [action], trackId, stripId, 'location.y', 19, 0.5, 'linear', 0).changed, false);
  const removed = removeAnimationNLAStripInfluenceKey(updated.tracks, [action], trackId, stripId, 'location.y', 24, 0);
  assert.equal(removed.changed, true);
  assert.equal(removed.strip.channelInfluenceCurves, undefined);
});

test('NLA Transform per-channel blending isolates Location, Rotation and Scale weights', () => {
  const base = { position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [1, 1, 1] };
  const sample = { position: [10, 20, 30], quaternion: [0, 0, Math.SQRT1_2, Math.SQRT1_2], scale: [3, 4, 5] };
  const blended = blendAnimationNLATransform(base, sample, base, {
    'location.x': 0.5, 'location.y': 0, 'location.z': 1,
    rotation: 0, 'scale.x': 1, 'scale.y': 0.5, 'scale.z': 0
  }, 'replace');
  assert.deepEqual(blended.position, [5, 0, 30]);
  assert.deepEqual(blended.scale, [3, 2.5, 1]);
  assert.deepEqual(blended.quaternion, base.quaternion);
});

test('NLA Material per-channel blending isolates RGB and PBR weights for Replace and Add', () => {
  const base = { color: 0x000000, roughness: 0.2, metalness: 0.3, detailStrength: 0.5 };
  const sample = { color: 0xffffff, roughness: 0.8, metalness: 0.9, detailStrength: 1.5 };
  const blended = blendAnimationNLAMaterial(base, sample, base, {
    'color.r': 1, 'color.g': 0.5, 'color.b': 0,
    roughness: 0, metalness: 1, detailStrength: 0.5
  }, 'replace');
  assert.deepEqual(blended, { color: 0xff8000, roughness: 0.2, metalness: 0.9, detailStrength: 1 });
  const added = blendAnimationNLAMaterial(base, sample, base, {
    'color.r': 0, 'color.g': 1, 'color.b': 0,
    roughness: 0.5, metalness: 0, detailStrength: 1
  }, 'add');
  assert.deepEqual(added, { color: 0x00ff00, roughness: 0.5, metalness: 0.3, detailStrength: 1.5 });
});

test('NLA Meta Strip ungroup maps influence curve keyframes through reverse and scale without rounding', () => {
  const action = transformAction();
  const secondAction = transformAction('action-3', 'Turn');
  const created = appendAnimationNLAStrip([], action, { startFrame: 10 }, baseTransform, 0, [action, secondAction]);
  const appended = appendAnimationNLAStrip(created.tracks, secondAction, { startFrame: 20 }, baseTransform, 0, [action, secondAction]);
  const first = setAnimationNLAStripInfluenceKey(appended.tracks, [action, secondAction], created.track.id, created.strip.id, 'location.x', 13, 0.2, 'linear', 0);
  const second = setAnimationNLAStripInfluenceKey(first.tracks, [action, secondAction], created.track.id, created.strip.id, 'location.x', 17, 0.9, 'smooth', 0);
  const grouped = createAnimationNLAMetaStrip(second.tracks, created.track.id, { startFrame: 100, scale: 1, reverse: true }, [action, secondAction]);
  const ungrouped = ungroupAnimationNLAMetaStrip(grouped.tracks, [action, secondAction], created.track.id, 0);
  assert.equal(ungrouped.changed, true);
  assert.deepEqual(ungrouped.tracks[0].strips[0].channelInfluenceCurves['location.x'].map(key => key.frame), [113, 117]);
  const scaled = updateAnimationNLAMetaStrip(grouped.tracks, [action, secondAction], created.track.id, { scale: 1.5 }, 0);
  assert.equal(scaled.changed, true);
  const rejected = ungroupAnimationNLAMetaStrip(scaled.tracks, [action, secondAction], created.track.id, 0);
  assert.equal(rejected.changed, false);
  assert.match(rejected.reason, /fractional per-channel influence key frames/);
});

test('NLA timing updates cannot silently discard existing per-channel influence keys', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 20 }, baseTransform);
  const keyed = setAnimationNLAStripInfluenceKey(created.tracks, [action], created.track.id, created.strip.id, 'scale.x', 29, 0.3, 'linear', 0);
  const changed = updateAnimationNLAStrip(keyed.tracks, [action], created.track.id, created.strip.id, { startFrame: 30 }, 0);
  assert.equal(changed.changed, false);
  assert.match(changed.reason, /per-channel influence keys outside the strip/);
});


test('NLA Graph Bezier handles are editable and an incoming handle activates the preceding segment', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 10 }, baseTransform);
  const first = setAnimationNLAStripInfluenceKey(created.tracks, [action], created.track.id, created.strip.id, 'location.x', 12, 0.2, 'linear', 0);
  const second = setAnimationNLAStripInfluenceKey(first.tracks, [action], created.track.id, created.strip.id, 'location.x', 18, 0.8, 'linear', 0);
  assert.equal(second.changed, true);
  const edited = setAnimationNLAStripInfluenceHandle(second.tracks, [action], created.track.id, created.strip.id, 'location.x', 18, 'in', { time: 0.42, value: 0.98 }, 0);
  assert.equal(edited.changed, true);
  const curve = edited.strip.channelInfluenceCurves['location.x'];
  assert.equal(curve[0].interpolation, 'bezier', 'editing the incoming side must enable the segment that owns it');
  assert.equal(curve[1].interpolation, 'linear', 'incoming handle editing must not change the selected key outgoing interpolation');
  assert.deepEqual(curve[1].curveHandles.in, { time: 0.42, value: 0.98 });
  const handles = getAnimationNLAStripInfluenceCurveSegmentHandles(edited.strip, 'location.x', 12);
  assert.equal(handles.inMode, 'FREE');
  assert.deepEqual(handles.in, { time: 0.42, value: 0.98 });
  assert.ok(getAnimationNLAStripChannelCurveValue(15, edited.strip, 'location.x') > 0.6);

  const outgoing = setAnimationNLAStripInfluenceHandle(second.tracks, [action], created.track.id, created.strip.id, 'location.x', 12, 'out', { time: 0.42, value: 0.02 }, 0);
  assert.equal(outgoing.changed, true);
  assert.equal(outgoing.strip.channelInfluenceCurves['location.x'][0].interpolation, 'bezier');
  assert.ok(getAnimationNLAStripChannelCurveValue(15, outgoing.strip, 'location.x') < 0.4);
});

test('NLA Graph Bezier handle modes round-trip and preserve independent incoming/outgoing ownership', () => {
  const action = transformAction();
  const created = appendAnimationNLAStrip([], action, { startFrame: 10 }, baseTransform);
  let result = setAnimationNLAStripInfluenceKey(created.tracks, [action], created.track.id, created.strip.id, 'location.y', 12, 0.15, 'bezier', 0);
  result = setAnimationNLAStripInfluenceKey(result.tracks, [action], created.track.id, created.strip.id, 'location.y', 16, 0.85, 'bezier', 0);
  result = setAnimationNLAStripInfluenceKey(result.tracks, [action], created.track.id, created.strip.id, 'location.y', 19, 0.4, 'linear', 0);
  const modeResult = setAnimationNLAStripInfluenceHandleMode(result.tracks, [action], created.track.id, created.strip.id, 'location.y', 16, 'AUTO_CLAMPED', 0);
  assert.equal(modeResult.changed, true);
  const keys = modeResult.strip.channelInfluenceCurves['location.y'];
  assert.equal(keys[0].interpolation, 'bezier');
  assert.equal(keys[1].interpolation, 'bezier');
  assert.equal(keys[1].handleModes.in, 'AUTO_CLAMPED');
  assert.equal(keys[1].handleModes.out, 'AUTO_CLAMPED');
  const normalized = normalizeAnimationNLATracks(modeResult.tracks, [action], 0);
  assert.deepEqual(normalized[0].strips[0].channelInfluenceCurves['location.y'], keys);
  assert.equal(setAnimationNLAStripInfluenceHandleMode(modeResult.tracks, [action], created.track.id, created.strip.id, 'location.y', 16, 'invalid', 0).changed, false);
  assert.equal(setAnimationNLAStripInfluenceHandle(modeResult.tracks, [action], created.track.id, created.strip.id, 'location.y', 19, 'out', { time: 0.2, value: 0.7 }, 0).changed, false);
});
