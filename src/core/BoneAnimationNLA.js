import { evaluateBoneAnimationKeyframes, normalizeBoneAnimationKeyframes, normalizeBoneAnimationPose } from './BoneAnimation.js';
import { evaluateAnimationInterpolation, normalizeAnimationInterpolation } from './AnimationCurves.js';

export const BONE_ANIMATION_NLA_LIMITS = Object.freeze({
  actionsPerArmature: 32,
  tracksPerAction: 64,
  stripsPerArmature: 64,
  stripsPerScene: 512,
  nameLength: 64,
  minFrame: 1,
  maxFrame: 1000,
  minScale: 0.1,
  maxScale: 10,
  minRepeat: 1,
  maxRepeat: 16,
  maxBlendFrames: 240,
  maxEnvelopeCurvesPerStrip: 128,
  maxEnvelopeKeysPerCurve: 64,
  maxEnvelopeKeysPerStrip: 1024
});

export const BONE_NLA_ENVELOPE_CHANNELS = Object.freeze([
  'location.x', 'location.y', 'location.z',
  'rotation.x', 'rotation.y', 'rotation.z',
  'scale.x', 'scale.y', 'scale.z'
]);
const BONE_NLA_ENVELOPE_CHANNEL_SET = new Set(BONE_NLA_ENVELOPE_CHANNELS);
const NORMALIZED_ARMATURE_NLA_CACHE = new WeakMap();

const ACTION_ID = /^bone-action-[a-zA-Z0-9_-]{1,48}$/;
const STRIP_ID = /^bone-strip-[a-zA-Z0-9_-]{1,48}$/;
const finite = (value, fallback, min = -1e7, max = 1e7) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};
const cleanName = (value, fallback = 'Bone Action') => {
  const result = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, BONE_ANIMATION_NLA_LIMITS.nameLength);
  return result || fallback;
};

function uniqueName(records, requested, exceptId = null) {
  const base = cleanName(requested);
  const used = new Set(records.filter(item => item.id !== exceptId).map(item => item.name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let suffix = 2; suffix < 10000; suffix++) {
    const tail = ` ${suffix}`;
    const candidate = `${base.slice(0, BONE_ANIMATION_NLA_LIMITS.nameLength - tail.length)}${tail}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${base.slice(0, 54)} Copy`;
}

function normalizeAction(input, validBoneIds) {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id ?? '').trim();
  if (!ACTION_ID.test(id)) return null;
  const tracks = [];
  const usedBones = new Set();
  for (const rawTrack of (Array.isArray(input.tracks) ? input.tracks : []).slice(0, BONE_ANIMATION_NLA_LIMITS.tracksPerAction)) {
    const boneId = String(rawTrack?.boneId ?? '').trim();
    if (!validBoneIds.has(boneId) || usedBones.has(boneId)) continue;
    const keyframes = normalizeBoneAnimationKeyframes(rawTrack?.keyframes);
    if (!keyframes.length) continue;
    usedBones.add(boneId);
    tracks.push({ boneId, keyframes });
  }
  if (!tracks.length) return null;
  const firstFrame = Math.min(...tracks.map(track => track.keyframes[0].frame));
  const lastFrame = Math.max(...tracks.map(track => track.keyframes.at(-1).frame));
  return { id, name: cleanName(input.name), frameStart: firstFrame, frameEnd: lastFrame, tracks };
}

export function normalizeBoneAnimationActions(input, bones = []) {
  if (!Array.isArray(input)) return [];
  const validBoneIds = new Set((Array.isArray(bones) ? bones : []).map(bone => String(bone?.id ?? '')).filter(Boolean));
  const result = [];
  const ids = new Set();
  for (const source of input) {
    if (result.length >= BONE_ANIMATION_NLA_LIMITS.actionsPerArmature) break;
    const action = normalizeAction(source, validBoneIds);
    if (!action || ids.has(action.id)) continue;
    action.name = uniqueName(result, action.name);
    ids.add(action.id);
    result.push(action);
  }
  return result;
}

export function createBoneAnimationActionRecord(armature, inputActions = [], name = 'Bone Action', id = null) {
  const bones = Array.isArray(armature?.bones) ? armature.bones : [];
  const actions = normalizeBoneAnimationActions(inputActions, bones);
  if (actions.length >= BONE_ANIMATION_NLA_LIMITS.actionsPerArmature) {
    return { ok: false, reason: `An armature can store at most ${BONE_ANIMATION_NLA_LIMITS.actionsPerArmature} Bone Actions.` };
  }
  const tracks = bones.filter(bone => Array.isArray(bone.keyframes) && bone.keyframes.length).map(bone => ({
    boneId: bone.id,
    keyframes: normalizeBoneAnimationKeyframes(bone.keyframes)
  }));
  if (!tracks.length) return { ok: false, reason: 'Add pose keys to at least one bone before creating a Bone Action.' };
  if (tracks.length > BONE_ANIMATION_NLA_LIMITS.tracksPerAction) return { ok: false, reason: `A Bone Action supports at most ${BONE_ANIMATION_NLA_LIMITS.tracksPerAction} bone tracks.` };
  const usedIds = new Set(actions.map(action => action.id));
  let actionId = String(id || '').trim();
  if (!ACTION_ID.test(actionId) || usedIds.has(actionId)) {
    let suffix = actions.length + 1;
    do { actionId = `bone-action-${suffix++}`; } while (usedIds.has(actionId) && suffix < 1000000);
  }
  const action = normalizeAction({ id: actionId, name, tracks }, new Set(bones.map(bone => bone.id)));
  if (!action) return { ok: false, reason: 'The keyed bone tracks could not be copied into a reusable Action.' };
  action.name = uniqueName(actions, action.name);
  return { ok: true, actions: [...actions, action], action };
}

export function renameBoneAnimationActionRecord(inputActions, bones, actionId, name) {
  const actions = normalizeBoneAnimationActions(inputActions, bones);
  const index = actions.findIndex(action => action.id === String(actionId));
  if (index < 0) return { changed: false, reason: 'Select an existing Bone Action to rename.' };
  const nextName = uniqueName(actions, name, actions[index].id);
  if (nextName === actions[index].name) return { changed: false, reason: 'The Bone Action already has that name.' };
  const next = actions.map((action, actionIndex) => actionIndex === index ? { ...action, name: nextName } : action);
  return { changed: true, actions: next, action: next[index] };
}

export function deleteBoneAnimationActionRecord(inputActions, bones, inputStrips, actionId) {
  const actions = normalizeBoneAnimationActions(inputActions, bones);
  const id = String(actionId || '');
  const action = actions.find(item => item.id === id);
  if (!action) return { changed: false, reason: 'Select an existing Bone Action to remove.' };
  if ((Array.isArray(inputStrips) ? inputStrips : []).some(strip => strip?.actionId === id)) {
    return { changed: false, reason: 'This Bone Action is still referenced by an NLA strip. Remove its strips first.' };
  }
  return { changed: true, actions: actions.filter(item => item.id !== id), removedActionId: id };
}

function normalizeBoneNLAChannelEnvelopes(input, action, startFrame, endFrame) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const validBones = new Set((action?.tracks || []).map(track => String(track.boneId)));
  const output = Object.create(null);
  let curveCount = 0;
  let totalKeys = 0;
  for (const [boneId, channels] of Object.entries(input)) {
    if (!validBones.has(boneId) || !channels || typeof channels !== 'object' || Array.isArray(channels)) continue;
    const cleanChannels = Object.create(null);
    for (const [channel, rawKeys] of Object.entries(channels)) {
      if (!BONE_NLA_ENVELOPE_CHANNEL_SET.has(channel) || !Array.isArray(rawKeys) ||
          curveCount >= BONE_ANIMATION_NLA_LIMITS.maxEnvelopeCurvesPerStrip ||
          totalKeys >= BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerStrip) continue;
      const byFrame = new Map();
      for (const raw of rawKeys.slice(0, BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerCurve * 2)) {
        const frame = Number(raw?.frame);
        const value = Number(raw?.value);
        if (!Number.isInteger(frame) || frame < startFrame || frame > endFrame ||
            !Number.isFinite(value) || value < 0 || value > 1) continue;
        byFrame.set(frame, {
          frame,
          value: Math.round(value * 10000) / 10000,
          interpolation: normalizeAnimationInterpolation(raw?.interpolation, 'LINEAR')
        });
      }
      const keys = [...byFrame.values()].sort((a, b) => a.frame - b.frame)
        .slice(0, Math.min(BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerCurve, BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerStrip - totalKeys));
      if (!keys.length) continue;
      cleanChannels[channel] = keys;
      curveCount++;
      totalKeys += keys.length;
    }
    if (Object.keys(cleanChannels).length) output[boneId] = cleanChannels;
  }
  return output;
}

function evaluateEnvelopeCurve(keys, frame) {
  if (!Array.isArray(keys) || !keys.length) return 1;
  const value = Number(frame);
  if (!Number.isFinite(value)) return 1;
  if (value <= keys[0].frame) return keys[0].value;
  const last = keys.at(-1);
  if (value >= last.frame) return last.value;
  const upperIndex = keys.findIndex(key => key.frame >= value);
  if (upperIndex <= 0) return keys[0].value;
  const lower = keys[upperIndex - 1];
  const upper = keys[upperIndex];
  const span = upper.frame - lower.frame;
  const progress = span > 0 ? (value - lower.frame) / span : 0;
  const eased = evaluateAnimationInterpolation(lower.interpolation, progress);
  return lower.value + (upper.value - lower.value) * eased;
}

export function getBoneAnimationNLAEnvelopeValue(strip, boneId, channel, frame) {
  const keys = strip?.channelEnvelopes?.[String(boneId)]?.[String(channel)];
  return evaluateEnvelopeCurve(keys, frame);
}

function normalizeStrip(input, action) {
  if (!input || typeof input !== 'object' || !action) return null;
  const id = String(input.id ?? '').trim();
  if (!STRIP_ID.test(id)) return null;
  const actionStart = finite(input.actionStartFrame, action.frameStart, action.frameStart, action.frameEnd);
  const actionEnd = finite(input.actionEndFrame, action.frameEnd, actionStart, action.frameEnd);
  const startFrame = Math.round(finite(input.startFrame, 1, BONE_ANIMATION_NLA_LIMITS.minFrame, BONE_ANIMATION_NLA_LIMITS.maxFrame));
  const scale = Math.round(finite(input.scale, 1, BONE_ANIMATION_NLA_LIMITS.minScale, BONE_ANIMATION_NLA_LIMITS.maxScale) * 1000) / 1000;
  const repeat = Math.round(finite(input.repeat, 1, BONE_ANIMATION_NLA_LIMITS.minRepeat, BONE_ANIMATION_NLA_LIMITS.maxRepeat));
  const duration = Math.max(1, (actionEnd - actionStart) * scale * repeat);
  const timelineEnd = Math.min(BONE_ANIMATION_NLA_LIMITS.maxFrame, startFrame + duration);
  const blendInFrames = Math.round(finite(input.blendInFrames, 0, 0, Math.min(BONE_ANIMATION_NLA_LIMITS.maxBlendFrames, duration)));
  const blendOutFrames = Math.round(finite(input.blendOutFrames, 0, 0, Math.min(BONE_ANIMATION_NLA_LIMITS.maxBlendFrames, duration)));
  return {
    id,
    actionId: action.id,
    name: cleanName(input.name, action.name),
    startFrame,
    actionStartFrame: Math.round(actionStart),
    actionEndFrame: Math.round(actionEnd),
    scale,
    repeat,
    reverse: input.reverse === true,
    influence: Math.round(finite(input.influence, 1, 0, 1) * 1000) / 1000,
    blendInFrames,
    blendOutFrames,
    blendMode: String(input.blendMode).toLowerCase() === 'add' ? 'add' : 'replace',
    muted: input.muted === true,
    channelEnvelopes: normalizeBoneNLAChannelEnvelopes(input.channelEnvelopes, action, startFrame, Math.round(timelineEnd)),
    timelineEndFrame: Math.round(timelineEnd)
  };
}

export function normalizeBoneAnimationNLAStrips(input, actions = []) {
  if (!Array.isArray(input)) return [];
  const actionMap = new Map();
  for (const action of Array.isArray(actions) ? actions : []) {
    if (!action || !ACTION_ID.test(String(action.id || '')) || !Array.isArray(action.tracks) || !action.tracks.length) continue;
    const tracks = action.tracks.slice(0, BONE_ANIMATION_NLA_LIMITS.tracksPerAction)
      .filter(track => typeof track?.boneId === 'string' && normalizeBoneAnimationKeyframes(track.keyframes).length)
      .map(track => ({ boneId: track.boneId, keyframes: normalizeBoneAnimationKeyframes(track.keyframes) }));
    if (!tracks.length) continue;
    const frameStart = Math.min(...tracks.map(track => track.keyframes[0].frame));
    const frameEnd = Math.max(...tracks.map(track => track.keyframes.at(-1).frame));
    actionMap.set(action.id, { ...action, tracks, frameStart, frameEnd });
  }
  const result = [];
  const ids = new Set();
  for (const source of input) {
    if (result.length >= BONE_ANIMATION_NLA_LIMITS.stripsPerArmature) break;
    const action = actionMap.get(String(source?.actionId ?? ''));
    const strip = normalizeStrip(source, action);
    if (!strip || ids.has(strip.id)) continue;
    ids.add(strip.id);
    result.push(strip);
  }
  return result;
}

export function appendBoneAnimationNLAStrip(inputStrips, actions, actionId, settings = {}) {
  const action = (Array.isArray(actions) ? actions : []).find(item => item?.id === String(actionId || ''));
  if (!action) return { changed: false, reason: 'Choose a valid Bone Action before creating an NLA strip.' };
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  if (strips.length >= BONE_ANIMATION_NLA_LIMITS.stripsPerArmature) return { changed: false, reason: `An armature supports at most ${BONE_ANIMATION_NLA_LIMITS.stripsPerArmature} Bone NLA strips.` };
  const used = new Set(strips.map(strip => strip.id));
  let id = String(settings.id || '').trim();
  if (!STRIP_ID.test(id) || used.has(id)) {
    let suffix = strips.length + 1;
    do { id = `bone-strip-${suffix++}`; } while (used.has(id) && suffix < 1000000);
  }
  const strip = normalizeStrip({ ...settings, id, actionId: action.id, name: settings.name || action.name }, action);
  if (!strip) return { changed: false, reason: 'The Bone NLA strip timing or blend settings are invalid.' };
  return { changed: true, strips: [...strips, strip], strip };
}

export function updateBoneAnimationNLAStrip(inputStrips, actions, stripId, settings = {}) {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const current = strips.find(strip => strip.id === String(stripId || ''));
  if (!current) return { changed: false, reason: 'Select an existing Bone NLA strip.' };
  const action = (Array.isArray(actions) ? actions : []).find(item => item?.id === current.actionId);
  const updated = normalizeStrip({ ...current, ...settings, id: current.id, actionId: current.actionId }, action);
  if (!updated) return { changed: false, reason: 'The updated Bone NLA strip settings are invalid.' };
  if (JSON.stringify(updated) === JSON.stringify(current)) return { changed: false, reason: 'The Bone NLA strip already has those settings.' };
  return { changed: true, strips: strips.map(strip => strip.id === current.id ? updated : strip), strip: updated };
}

export function setBoneAnimationNLAEnvelopeKey(inputStrips, actions, stripId, boneId, channel, frameInput, valueInput, interpolationInput = 'LINEAR') {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const strip = strips.find(item => item.id === String(stripId || ''));
  if (!strip) return { changed: false, reason: 'Select an existing Bone NLA strip before editing an envelope.' };
  if (!BONE_NLA_ENVELOPE_CHANNEL_SET.has(String(channel))) return { changed: false, reason: 'Choose a supported bone transform channel.' };
  const action = (Array.isArray(actions) ? actions : []).find(item => item?.id === strip.actionId);
  if (!(action?.tracks || []).some(track => track.boneId === String(boneId))) return { changed: false, reason: 'The selected Bone Action does not contain that bone.' };
  const frame = Number(frameInput);
  const value = Number(valueInput);
  if (!Number.isInteger(frame) || frame < strip.startFrame || frame > strip.timelineEndFrame) return { changed: false, reason: `Envelope keys must stay inside strip frames ${strip.startFrame}–${strip.timelineEndFrame}.` };
  if (!Number.isFinite(value) || value < 0 || value > 1) return { changed: false, reason: 'Envelope influence must be between 0 and 1.' };
  const channelEnvelopes = Object.assign(Object.create(null), JSON.parse(JSON.stringify(strip.channelEnvelopes || {})));
  const targetBoneId = String(boneId);
  const boneCurves = Object.hasOwn(channelEnvelopes, targetBoneId) ? channelEnvelopes[targetBoneId] : (channelEnvelopes[targetBoneId] = Object.create(null));
  const current = Array.isArray(boneCurves[channel]) ? boneCurves[channel].slice() : [];
  const index = current.findIndex(key => key.frame === frame);
  const key = { frame, value: Math.round(value * 10000) / 10000, interpolation: normalizeAnimationInterpolation(interpolationInput, 'LINEAR') };
  if (index >= 0 && current[index].value === key.value && current[index].interpolation === key.interpolation) return { changed: false, reason: 'The envelope key already has those settings.' };
  if (index < 0 && current.length >= BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerCurve) return { changed: false, reason: `A channel envelope supports at most ${BONE_ANIMATION_NLA_LIMITS.maxEnvelopeKeysPerCurve} keys.` };
  if (index >= 0) current[index] = key; else current.push(key);
  current.sort((a, b) => a.frame - b.frame);
  boneCurves[channel] = current;
  const updated = normalizeBoneAnimationNLAStrips(strips.map(item => item.id === strip.id ? { ...item, channelEnvelopes } : item), actions);
  const nextStrip = updated.find(item => item.id === strip.id);
  if (!nextStrip?.channelEnvelopes?.[String(boneId)]?.[channel]?.some(item => item.frame === frame)) return { changed: false, reason: 'The envelope curve exceeded the strip storage limits.' };
  return { changed: true, strips: updated, strip: nextStrip, key };
}

/** Move an envelope key in time and/or value as one atomic strip update. */
export function moveBoneAnimationNLAEnvelopeKey(inputStrips, actions, stripId, boneId, channel, sourceFrameInput, destinationFrameInput, valueInput) {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const strip = strips.find(item => item.id === String(stripId || ''));
  if (!strip) return { changed: false, reason: 'Select an existing Bone NLA strip before moving an envelope key.' };
  if (!BONE_NLA_ENVELOPE_CHANNEL_SET.has(String(channel))) return { changed: false, reason: 'Choose a supported bone transform channel.' };
  const action = (Array.isArray(actions) ? actions : []).find(item => item?.id === strip.actionId);
  if (!(action?.tracks || []).some(track => track.boneId === String(boneId))) return { changed: false, reason: 'The selected Bone Action does not contain that bone.' };
  const sourceFrame = Math.round(Number(sourceFrameInput));
  const destinationFrame = Math.round(Number(destinationFrameInput));
  const value = Number(valueInput);
  if (!Number.isInteger(sourceFrame) || sourceFrame < strip.startFrame || sourceFrame > strip.timelineEndFrame ||
      !Number.isInteger(destinationFrame) || destinationFrame < strip.startFrame || destinationFrame > strip.timelineEndFrame) {
    return { changed: false, reason: `Envelope keys must stay inside strip frames ${strip.startFrame}–${strip.timelineEndFrame}.` };
  }
  if (!Number.isFinite(value) || value < 0 || value > 1) return { changed: false, reason: 'Envelope influence must be between 0 and 1.' };
  const targetBoneId = String(boneId);
  const current = strip.channelEnvelopes?.[targetBoneId]?.[channel];
  if (!Array.isArray(current)) return { changed: false, reason: 'There is no envelope curve for that bone channel.' };
  const source = current.find(key => key.frame === sourceFrame);
  if (!source) return { changed: false, reason: `No envelope key exists at frame ${sourceFrame}.` };
  if (destinationFrame !== sourceFrame && current.some(key => key.frame === destinationFrame)) {
    return { changed: false, reason: `An envelope key already exists at frame ${destinationFrame}.` };
  }
  const nextKeys = current.filter(key => key.frame !== sourceFrame);
  const key = { ...source, frame: destinationFrame, value: Math.round(value * 10000) / 10000 };
  nextKeys.push(key);
  nextKeys.sort((a, b) => a.frame - b.frame);
  const channelEnvelopes = Object.assign(Object.create(null), JSON.parse(JSON.stringify(strip.channelEnvelopes || {})));
  const boneCurves = Object.assign(Object.create(null), channelEnvelopes[targetBoneId] || {});
  boneCurves[channel] = nextKeys;
  channelEnvelopes[targetBoneId] = boneCurves;
  const updated = normalizeBoneAnimationNLAStrips(strips.map(item => item.id === strip.id ? { ...item, channelEnvelopes } : item), actions);
  const nextStrip = updated.find(item => item.id === strip.id);
  if (!nextStrip?.channelEnvelopes?.[targetBoneId]?.[channel]?.some(item => item.frame === destinationFrame && item.value === key.value)) {
    return { changed: false, reason: 'The moved envelope key exceeded the strip storage limits.' };
  }
  return { changed: true, strips: updated, strip: nextStrip, key, sourceFrame };
}

export function removeBoneAnimationNLAEnvelopeKey(inputStrips, actions, stripId, boneId, channel, frameInput) {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const strip = strips.find(item => item.id === String(stripId || ''));
  if (!strip) return { changed: false, reason: 'Select an existing Bone NLA strip before removing an envelope key.' };
  if (!BONE_NLA_ENVELOPE_CHANNEL_SET.has(String(channel))) return { changed: false, reason: 'Choose a supported bone transform channel.' };
  const frame = Math.round(Number(frameInput));
  if (!Number.isInteger(frame)) return { changed: false, reason: 'Choose a valid integer scene frame.' };
  const channelEnvelopes = Object.assign(Object.create(null), JSON.parse(JSON.stringify(strip.channelEnvelopes || {})));
  const targetBoneId = String(boneId);
  const boneCurves = Object.hasOwn(channelEnvelopes, targetBoneId) ? channelEnvelopes[targetBoneId] : null;
  const current = boneCurves?.[channel];
  if (!Array.isArray(current)) return { changed: false, reason: 'There is no envelope curve for that bone channel.' };
  const nextKeys = current.filter(key => key.frame !== frame);
  if (nextKeys.length === current.length) return { changed: false, reason: `No envelope key exists at frame ${frame}.` };
  if (nextKeys.length) boneCurves[channel] = nextKeys; else delete boneCurves[channel];
  if (!Object.keys(boneCurves).length) delete channelEnvelopes[targetBoneId];
  const updated = normalizeBoneAnimationNLAStrips(strips.map(item => item.id === strip.id ? { ...item, channelEnvelopes } : item), actions);
  return { changed: true, strips: updated, strip: updated.find(item => item.id === strip.id), frame };
}

export function removeBoneAnimationNLAStrip(inputStrips, actions, stripId) {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const id = String(stripId || '');
  if (!strips.some(strip => strip.id === id)) return { changed: false, reason: 'Select an existing Bone NLA strip.' };
  return { changed: true, strips: strips.filter(strip => strip.id !== id), removedStripId: id };
}

function lerpArray(from, to, amount) {
  return from.map((value, index) => value + (to[index] - value) * amount);
}

function addPose(base, sample, reference, influences) {
  return normalizeBoneAnimationPose({
    location: base.location.map((value, index) => value + (sample.location[index] - reference.location[index]) * influences.location[index]),
    rotation: base.rotation.map((value, index) => value + (sample.rotation[index] - reference.rotation[index]) * influences.rotation[index]),
    scale: base.scale.map((value, index) => value * (1 + ((sample.scale[index] / Math.max(1e-6, reference.scale[index])) - 1) * influences.scale[index]))
  });
}

function stripFrame(frame, strip) {
  if (frame < strip.startFrame || frame > strip.timelineEndFrame) return null;
  const actionLength = Math.max(1, strip.actionEndFrame - strip.actionStartFrame);
  const elapsed = Math.max(0, frame - strip.startFrame) / strip.scale;
  const total = actionLength * strip.repeat;
  const progress = frame >= strip.timelineEndFrame ? total : Math.min(total, elapsed);
  const cycle = Math.min(strip.repeat - 1, Math.floor(progress / actionLength));
  const within = progress - cycle * actionLength;
  const sourceProgress = strip.reverse ? actionLength - within : within;
  const sampleFrame = strip.actionStartFrame + sourceProgress;
  let envelope = strip.influence;
  const sinceStart = frame - strip.startFrame;
  const untilEnd = strip.timelineEndFrame - frame;
  if (strip.blendInFrames > 0) envelope *= Math.max(0, Math.min(1, sinceStart / strip.blendInFrames));
  if (strip.blendOutFrames > 0) envelope *= Math.max(0, Math.min(1, untilEnd / strip.blendOutFrames));
  return { frame: Math.max(strip.actionStartFrame, Math.min(strip.actionEndFrame, sampleFrame)), influence: envelope };
}

/** Compose NLA strips over a base keyed/static pose without changing source keys. */
function getNormalizedArmatureNLA(armature) {
  const cached = NORMALIZED_ARMATURE_NLA_CACHE.get(armature);
  if (cached && cached.actionsSource === armature.boneActions && cached.stripsSource === armature.boneNlaStrips) return cached;
  const actions = Array.isArray(armature.boneActions) ? armature.boneActions : [];
  const normalized = {
    actionsSource: armature.boneActions,
    stripsSource: armature.boneNlaStrips,
    actionMap: new Map(actions.map(action => [action.id, action])),
    strips: normalizeBoneAnimationNLAStrips(armature.boneNlaStrips, actions)
  };
  NORMALIZED_ARMATURE_NLA_CACHE.set(armature, normalized);
  return normalized;
}

export function evaluateBoneAnimationNLA(armature, boneId, frame, basePose) {
  const base = normalizeBoneAnimationPose(basePose);
  const value = Number(frame);
  if (!armature || !Number.isFinite(value)) return base;
  const { actionMap, strips } = getNormalizedArmatureNLA(armature);
  let result = base;
  for (const strip of strips) {
    if (strip.muted) continue;
    const timing = stripFrame(value, strip);
    if (!timing || timing.influence <= 0) continue;
    const action = actionMap.get(strip.actionId);
    const track = action?.tracks?.find(item => item.boneId === String(boneId));
    if (!track?.keyframes?.length) continue;
    const sample = evaluateBoneAnimationKeyframes(track.keyframes, timing.frame);
    if (!sample) continue;
    const influences = {
      location: ['x', 'y', 'z'].map(axis => timing.influence * getBoneAnimationNLAEnvelopeValue(strip, boneId, `location.${axis}`, value)),
      rotation: ['x', 'y', 'z'].map(axis => timing.influence * getBoneAnimationNLAEnvelopeValue(strip, boneId, `rotation.${axis}`, value)),
      scale: ['x', 'y', 'z'].map(axis => timing.influence * getBoneAnimationNLAEnvelopeValue(strip, boneId, `scale.${axis}`, value))
    };
    if (strip.blendMode === 'add') {
      const reference = evaluateBoneAnimationKeyframes(track.keyframes, strip.actionStartFrame) || track.keyframes[0].pose;
      result = addPose(result, sample, reference, influences);
    } else {
      result = normalizeBoneAnimationPose({
        location: result.location.map((current, index) => current + (sample.location[index] - current) * influences.location[index]),
        rotation: result.rotation.map((current, index) => current + (sample.rotation[index] - current) * influences.rotation[index]),
        scale: result.scale.map((current, index) => current + (sample.scale[index] - current) * influences.scale[index])
      });
    }
  }
  return result;
}
