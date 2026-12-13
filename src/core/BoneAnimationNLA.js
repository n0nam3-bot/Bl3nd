import { evaluateBoneAnimationKeyframes, normalizeBoneAnimationKeyframes, normalizeBoneAnimationPose } from './BoneAnimation.js';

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
  maxBlendFrames: 240
});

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

export function removeBoneAnimationNLAStrip(inputStrips, actions, stripId) {
  const strips = normalizeBoneAnimationNLAStrips(inputStrips, actions);
  const id = String(stripId || '');
  if (!strips.some(strip => strip.id === id)) return { changed: false, reason: 'Select an existing Bone NLA strip.' };
  return { changed: true, strips: strips.filter(strip => strip.id !== id), removedStripId: id };
}

function lerpArray(from, to, amount) {
  return from.map((value, index) => value + (to[index] - value) * amount);
}

function addPose(base, sample, reference, influence) {
  return normalizeBoneAnimationPose({
    location: base.location.map((value, index) => value + (sample.location[index] - reference.location[index]) * influence),
    rotation: base.rotation.map((value, index) => value + (sample.rotation[index] - reference.rotation[index]) * influence),
    scale: base.scale.map((value, index) => value * (1 + ((sample.scale[index] / Math.max(1e-6, reference.scale[index])) - 1) * influence))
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
export function evaluateBoneAnimationNLA(armature, boneId, frame, basePose) {
  const base = normalizeBoneAnimationPose(basePose);
  const value = Number(frame);
  if (!armature || !Number.isFinite(value)) return base;
  const actions = Array.isArray(armature.boneActions) ? armature.boneActions : [];
  const actionMap = new Map(actions.map(action => [action.id, action]));
  let result = base;
  const strips = normalizeBoneAnimationNLAStrips(armature.boneNlaStrips, actions);
  for (const strip of strips) {
    if (strip.muted) continue;
    const timing = stripFrame(value, strip);
    if (!timing || timing.influence <= 0) continue;
    const action = actionMap.get(strip.actionId);
    const track = action?.tracks?.find(item => item.boneId === String(boneId));
    if (!track?.keyframes?.length) continue;
    const sample = evaluateBoneAnimationKeyframes(track.keyframes, timing.frame);
    if (!sample) continue;
    if (strip.blendMode === 'add') {
      const reference = evaluateBoneAnimationKeyframes(track.keyframes, strip.actionStartFrame) || track.keyframes[0].pose;
      result = addPose(result, sample, reference, timing.influence);
    } else {
      result = normalizeBoneAnimationPose({
        location: lerpArray(result.location, sample.location, timing.influence),
        rotation: lerpArray(result.rotation, sample.rotation, timing.influence),
        scale: lerpArray(result.scale, sample.scale, timing.influence)
      });
    }
  }
  return result;
}
