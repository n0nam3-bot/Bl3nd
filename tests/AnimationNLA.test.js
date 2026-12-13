import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_NLA_LIMITS,
  appendAnimationNLAStrip,
  countAnimationNLAStrips,
  getAnimationNLAStripActionFrame,
  getAnimationNLAStripInfluence,
  getAnimationNLAStripTimelineEndFrame,
  normalizeAnimationNLATracks,
  removeAnimationNLAStrip,
  updateAnimationNLAStrip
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
