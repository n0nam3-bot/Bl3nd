import { DEFAULT_ANIMATION_INTERPOLATION, normalizeAnimationInterpolation } from './AnimationCurves.js';
import { evaluateAnimationGraphChannel, normalizeAnimationGraphCurveHandles, normalizeAnimationGraphHandleModes } from './AnimationGraphEditor.js';

export const MATERIAL_ANIMATION_MAX_KEYFRAMES = 120;
export const MATERIAL_ANIMATION_MAX_SLOTS = 128;
const FRAME_MIN = 1;
const FRAME_MAX = 1000;

function normalizeColor(value) {
  if (typeof value === 'string') {
    const match = value.trim().match(/^#?([\da-f]{6})$/i);
    return match ? Number.parseInt(match[1], 16) : null;
  }
  return Number.isSafeInteger(value) && value >= 0 && value <= 0xffffff ? value : null;
}

function finiteBounded(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
}

function normalizeMaterialKeyframe(input) {
  if (!input || typeof input !== 'object') return null;
  const frameValue = Number(input.frame);
  if (!Number.isFinite(frameValue)) return null;
  const frame = Math.round(frameValue);
  const color = normalizeColor(input.color);
  if (frame < FRAME_MIN || frame > FRAME_MAX || color === null) return null;
  const roughness = Number(input.roughness);
  const metalness = Number(input.metalness);
  const detailStrength = Number(input.detailStrength);
  if (![roughness, metalness, detailStrength].every(Number.isFinite)) return null;
  const keyframe = {
    frame, color, roughness: Math.min(1, Math.max(0, roughness)),
    metalness: Math.min(1, Math.max(0, metalness)), detailStrength: Math.min(2, Math.max(0, detailStrength)),
    interpolation: normalizeAnimationInterpolation(input.interpolation)
  };
  const curveHandles = normalizeAnimationGraphCurveHandles(input.curveHandles);
  if (Object.keys(curveHandles).length) keyframe.curveHandles = curveHandles;
  const handleModes = normalizeAnimationGraphHandleModes(input.handleModes);
  if (Object.keys(handleModes).length) keyframe.handleModes = handleModes;
  return keyframe;
}

/** Normalize one material-slot animation track, keeping the last valid key at each frame. */
export function normalizeMaterialKeyframes(input) {
  if (!Array.isArray(input)) return [];
  const byFrame = new Map();
  for (const item of input) {
    const keyframe = normalizeMaterialKeyframe(item);
    if (keyframe) byFrame.set(keyframe.frame, keyframe);
  }
  return [...byFrame.values()]
    .sort((a, b) => a.frame - b.frame)
    .slice(0, MATERIAL_ANIMATION_MAX_KEYFRAMES);
}

/** Normalize a mesh's independent material-slot tracks. */
export function normalizeMaterialAnimationTracks(input, slotCount = MATERIAL_ANIMATION_MAX_SLOTS) {
  if (!Array.isArray(input)) return [];
  const boundedSlotCount = Math.max(0, Math.min(MATERIAL_ANIMATION_MAX_SLOTS, Math.floor(Number(slotCount) || 0)));
  const bySlot = new Map();
  for (const item of input) {
    if (!item || typeof item !== 'object') continue;
    const slotIndex = Number(item.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= boundedSlotCount) continue;
    const keyframes = normalizeMaterialKeyframes(item.keyframes);
    if (keyframes.length) bySlot.set(slotIndex, { slotIndex, keyframes });
  }
  return [...bySlot.values()].sort((a, b) => a.slotIndex - b.slotIndex);
}

export function insertMaterialKeyframe(input, slotIndex, frame, settings = {}) {
  const slot = Number(slotIndex);
  if (!Number.isInteger(slot) || slot < 0 || slot >= MATERIAL_ANIMATION_MAX_SLOTS) {
    return { ok: false, reason: 'Choose a valid material slot before inserting a material keyframe.' };
  }
  const color = normalizeColor(settings.color);
  const keyframe = normalizeMaterialKeyframe({
    frame,
    color,
    roughness: finiteBounded(settings.roughness, 0, 1, Number.NaN),
    metalness: finiteBounded(settings.metalness, 0, 1, Number.NaN),
    detailStrength: finiteBounded(settings.detailStrength, 0, 2, Number.NaN)
  });
  if (!keyframe) {
    return { ok: false, reason: 'A material keyframe requires a frame, Base Color, Roughness, Metalness and Detail Strength.' };
  }
  const current = normalizeMaterialAnimationTracks(input);
  const trackIndex = current.findIndex(track => track.slotIndex === slot);
  const existing = trackIndex >= 0 ? current[trackIndex].keyframes : [];
  const existingKeyIndex = existing.findIndex(item => item.frame === keyframe.frame);
  keyframe.interpolation = existingKeyIndex >= 0 ? existing[existingKeyIndex].interpolation : DEFAULT_ANIMATION_INTERPOLATION;
  if (existingKeyIndex >= 0) {
    if (existing[existingKeyIndex].curveHandles) keyframe.curveHandles = existing[existingKeyIndex].curveHandles;
    if (existing[existingKeyIndex].handleModes) keyframe.handleModes = existing[existingKeyIndex].handleModes;
  }
  if (existingKeyIndex < 0 && existing.length >= MATERIAL_ANIMATION_MAX_KEYFRAMES) {
    return { ok: false, reason: `A material slot can have at most ${MATERIAL_ANIMATION_MAX_KEYFRAMES} material keyframes.` };
  }
  const keyframes = existing.slice();
  if (existingKeyIndex >= 0) keyframes[existingKeyIndex] = keyframe;
  else keyframes.push(keyframe);
  keyframes.sort((a, b) => a.frame - b.frame);
  const tracks = current.slice();
  const nextTrack = { slotIndex: slot, keyframes };
  if (trackIndex >= 0) tracks[trackIndex] = nextTrack;
  else tracks.push(nextTrack);
  tracks.sort((a, b) => a.slotIndex - b.slotIndex);
  return { ok: true, tracks, updated: existingKeyIndex >= 0, keyframe, slotIndex: slot };
}

export function removeMaterialKeyframe(input, slotIndex, frame) {
  const slot = Number(slotIndex);
  const targetFrame = Math.round(Number(frame));
  const current = normalizeMaterialAnimationTracks(input);
  if (!Number.isInteger(slot) || slot < 0 || !Number.isInteger(targetFrame)) return { changed: false, tracks: current };
  const track = current.find(item => item.slotIndex === slot);
  if (!track || !track.keyframes.some(item => item.frame === targetFrame)) return { changed: false, tracks: current };
  const keyframes = track.keyframes.filter(item => item.frame !== targetFrame);
  const tracks = keyframes.length
    ? current.map(item => item.slotIndex === slot ? { slotIndex: slot, keyframes } : item)
    : current.filter(item => item.slotIndex !== slot);
  return { changed: true, tracks, slotIndex: slot, frame: targetFrame };
}


/** Evaluate each PBR/color channel independently, retaining sRGB channel interpolation. */
export function evaluateMaterialKeyframes(input, frame) {
  const keyframes = normalizeMaterialKeyframes(input);
  const value = Number(frame);
  if (!keyframes.length || !Number.isFinite(value)) return null;
  const clone = key => ({ ...key });
  if (value <= keyframes[0].frame) return clone(keyframes[0]);
  const last = keyframes.at(-1);
  if (value >= last.frame) return clone(last);
  const upperIndex = keyframes.findIndex(key => key.frame >= value);
  if (upperIndex <= 0) return clone(keyframes[0]);
  const lower = keyframes[upperIndex - 1];
  const upper = keyframes[upperIndex];
  const red = Math.round(evaluateAnimationGraphChannel(keyframes, value, 'color.r'));
  const green = Math.round(evaluateAnimationGraphChannel(keyframes, value, 'color.g'));
  const blue = Math.round(evaluateAnimationGraphChannel(keyframes, value, 'color.b'));
  return {
    frame: value,
    color: (red << 16) | (green << 8) | blue,
    roughness: evaluateAnimationGraphChannel(keyframes, value, 'roughness'),
    metalness: evaluateAnimationGraphChannel(keyframes, value, 'metalness'),
    detailStrength: evaluateAnimationGraphChannel(keyframes, value, 'detailStrength')
  };
}

export function setMaterialKeyframeInterpolation(input, slotIndex, frame, interpolation) {
  const slot = Number(slotIndex);
  const targetFrame = Math.round(Number(frame));
  const mode = normalizeAnimationInterpolation(interpolation, null);
  const tracks = normalizeMaterialAnimationTracks(input);
  if (!Number.isInteger(slot) || slot < 0 || !Number.isInteger(targetFrame) || !mode) return { changed: false, tracks };
  const trackIndex = tracks.findIndex(item => item.slotIndex === slot);
  if (trackIndex < 0) return { changed: false, tracks };
  const keyframes = tracks[trackIndex].keyframes;
  const keyIndex = keyframes.findIndex(keyframe => keyframe.frame === targetFrame);
  if (keyIndex < 0 || keyframes[keyIndex].interpolation === mode) return { changed: false, tracks };
  const nextTracks = tracks.slice();
  const nextKeyframes = keyframes.slice();
  nextKeyframes[keyIndex] = { ...nextKeyframes[keyIndex], interpolation: mode };
  nextTracks[trackIndex] = { ...nextTracks[trackIndex], keyframes: nextKeyframes };
  return { changed: true, tracks: nextTracks, slotIndex: slot, frame: targetFrame, interpolation: mode };
}

export function getMaterialKeyframeAt(input, slotIndex, frame, tolerance = 0.001) {
  const value = Number(frame);
  const slot = Number(slotIndex);
  if (!Number.isFinite(value) || !Number.isInteger(slot)) return null;
  const track = normalizeMaterialAnimationTracks(input).find(item => item.slotIndex === slot);
  return track?.keyframes.find(key => Math.abs(key.frame - value) <= tolerance) || null;
}

/** Move one material-slot key without changing values or outgoing interpolation. */
export function moveMaterialKeyframe(input, slotIndex, sourceFrame, destinationFrame) {
  const slot = Number(slotIndex);
  const source = Math.round(Number(sourceFrame));
  const destination = Math.round(Number(destinationFrame));
  const current = normalizeMaterialAnimationTracks(input);
  if (!Number.isInteger(slot) || slot < 0 || slot >= MATERIAL_ANIMATION_MAX_SLOTS ||
      !Number.isInteger(source) || !Number.isInteger(destination) ||
      source < FRAME_MIN || source > FRAME_MAX || destination < FRAME_MIN || destination > FRAME_MAX) {
    return { ok: false, reason: `Choose a valid material slot and frames ${FRAME_MIN}–${FRAME_MAX}.` };
  }
  const trackIndex = current.findIndex(track => track.slotIndex === slot);
  if (trackIndex < 0) return { ok: false, reason: 'The selected material slot has no animation track.' };
  const keys = current[trackIndex].keyframes;
  const keyIndex = keys.findIndex(key => key.frame === source);
  if (keyIndex < 0) return { ok: false, reason: `No material key exists at frame ${source}.` };
  if (source === destination) return { ok: false, reason: 'The selected key is already at the playhead.' };
  if (keys.some(key => key.frame === destination)) {
    return { ok: false, reason: `A material key already exists at frame ${destination}; move it first to avoid overwriting animation.` };
  }
  const keyframes = keys.map((key, index) => index === keyIndex ? { ...key, frame: destination } : { ...key })
    .sort((a, b) => a.frame - b.frame);
  const tracks = current.map((track, index) => index === trackIndex ? { slotIndex: slot, keyframes } : track);
  return { ok: true, tracks, slotIndex: slot, sourceFrame: source, frame: destination, keyframe: keyframes.find(key => key.frame === destination) };
}
