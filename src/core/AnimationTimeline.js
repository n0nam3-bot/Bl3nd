import { DEFAULT_ANIMATION_INTERPOLATION, evaluateAnimationInterpolation, normalizeAnimationInterpolation } from './AnimationCurves.js';
import { evaluateAnimationGraphChannel, normalizeAnimationGraphCurveHandles, normalizeAnimationGraphHandleModes } from './AnimationGraphEditor.js';

export const ANIMATION_FRAME_MIN = 1;
export const ANIMATION_FRAME_MAX = 1000;
export const ANIMATION_MAX_KEYFRAMES_PER_OBJECT = 120;
export const ANIMATION_MAX_TRACKS = 256;
export const DEFAULT_ANIMATION_SETTINGS = Object.freeze({ startFrame: 1, endFrame: 120, fps: 24, autoKey: false });

const MAX_TRANSFORM_VALUE = 1e7;
const EPSILON = 1e-12;

function finiteArray(value, length, fallback) {
  if (!Array.isArray(value) || value.length !== length) return Array.isArray(fallback) ? fallback.slice() : null;
  const result = value.map(Number);
  if (!result.every(number => Number.isFinite(number) && Math.abs(number) <= MAX_TRANSFORM_VALUE)) return Array.isArray(fallback) ? fallback.slice() : null;
  return result;
}

export function normalizeAnimationSettings(input = {}, fallback = DEFAULT_ANIMATION_SETTINGS) {
  const source = input && typeof input === 'object' ? input : {};
  const base = fallback && typeof fallback === 'object' ? fallback : DEFAULT_ANIMATION_SETTINGS;
  const startCandidate = Number(source.startFrame ?? base.startFrame);
  const startFrame = Number.isFinite(startCandidate)
    ? Math.max(ANIMATION_FRAME_MIN, Math.min(ANIMATION_FRAME_MAX - 1, Math.round(startCandidate)))
    : DEFAULT_ANIMATION_SETTINGS.startFrame;
  const endCandidate = Number(source.endFrame ?? base.endFrame);
  const endFrame = Number.isFinite(endCandidate)
    ? Math.max(startFrame + 1, Math.min(ANIMATION_FRAME_MAX, Math.round(endCandidate)))
    : Math.max(startFrame + 1, DEFAULT_ANIMATION_SETTINGS.endFrame);
  const fpsCandidate = Number(source.fps ?? base.fps);
  const fps = Number.isFinite(fpsCandidate)
    ? Math.max(1, Math.min(60, Math.round(fpsCandidate)))
    : DEFAULT_ANIMATION_SETTINGS.fps;
  return { startFrame, endFrame, fps, autoKey: source.autoKey === undefined ? base.autoKey === true : source.autoKey === true };
}

function normalizeQuaternion(value) {
  const quaternion = finiteArray(value, 4, [0, 0, 0, 1]);
  const length = Math.hypot(...quaternion);
  if (!Number.isFinite(length) || length < EPSILON) return [0, 0, 0, 1];
  return quaternion.map(component => component / length);
}

function normalizeKeyframe(input) {
  if (!input || typeof input !== 'object') return null;
  const frameValue = Number(input.frame);
  if (!Number.isFinite(frameValue)) return null;
  const frame = Math.round(frameValue);
  if (frame < ANIMATION_FRAME_MIN || frame > ANIMATION_FRAME_MAX) return null;
  const position = finiteArray(input.position, 3, null);
  const scale = finiteArray(input.scale, 3, null);
  if (!position || !scale) return null;
  const keyframe = { frame, position, quaternion: normalizeQuaternion(input.quaternion), scale, interpolation: normalizeAnimationInterpolation(input.interpolation) };
  const curveHandles = normalizeAnimationGraphCurveHandles(input.curveHandles);
  if (Object.keys(curveHandles).length) keyframe.curveHandles = curveHandles;
  const handleModes = normalizeAnimationGraphHandleModes(input.handleModes);
  if (Object.keys(handleModes).length) keyframe.handleModes = handleModes;
  return keyframe;
}

/** Normalize and sort transform keyframes, keeping the last valid key at each frame. */
export function normalizeTransformKeyframes(input) {
  if (!Array.isArray(input)) return [];
  const byFrame = new Map();
  for (const item of input) {
    const keyframe = normalizeKeyframe(item);
    if (keyframe) byFrame.set(keyframe.frame, keyframe);
  }
  return [...byFrame.values()]
    .sort((a, b) => a.frame - b.frame)
    .slice(0, ANIMATION_MAX_KEYFRAMES_PER_OBJECT);
}

/** Insert or replace the full local transform at one frame. */
export function insertTransformKeyframe(input, frame, transform = {}) {
  const current = normalizeTransformKeyframes(input);
  const next = normalizeKeyframe({ frame, ...transform });
  if (!next) return { ok: false, reason: 'The keyframe requires a valid frame and finite position, rotation and scale.' };
  const existingIndex = current.findIndex(keyframe => keyframe.frame === next.frame);
  next.interpolation = existingIndex >= 0 ? current[existingIndex].interpolation : DEFAULT_ANIMATION_INTERPOLATION;
  if (existingIndex >= 0) {
    if (current[existingIndex].curveHandles) next.curveHandles = current[existingIndex].curveHandles;
    if (current[existingIndex].handleModes) next.handleModes = current[existingIndex].handleModes;
  }
  if (existingIndex < 0 && current.length >= ANIMATION_MAX_KEYFRAMES_PER_OBJECT) {
    return { ok: false, reason: `An object can have at most ${ANIMATION_MAX_KEYFRAMES_PER_OBJECT} transform keyframes.` };
  }
  const keyframes = current.slice();
  if (existingIndex >= 0) keyframes[existingIndex] = next;
  else keyframes.push(next);
  keyframes.sort((a, b) => a.frame - b.frame);
  return { ok: true, keyframes, updated: existingIndex >= 0, keyframe: next };
}

export function removeTransformKeyframe(input, frame) {
  const targetFrame = Math.round(Number(frame));
  const current = normalizeTransformKeyframes(input);
  if (!Number.isInteger(targetFrame)) return { changed: false, keyframes: current };
  const keyframes = current.filter(keyframe => keyframe.frame !== targetFrame);
  return { changed: keyframes.length !== current.length, keyframes };
}

export function setTransformKeyframeInterpolation(input, frame, interpolation) {
  const targetFrame = Math.round(Number(frame));
  const mode = normalizeAnimationInterpolation(interpolation, null);
  const keyframes = normalizeTransformKeyframes(input);
  if (!Number.isInteger(targetFrame) || !mode) return { changed: false, keyframes };
  const index = keyframes.findIndex(keyframe => keyframe.frame === targetFrame);
  if (index < 0 || keyframes[index].interpolation === mode) return { changed: false, keyframes };
  const next = keyframes.slice();
  next[index] = { ...next[index], interpolation: mode };
  return { changed: true, keyframes: next, frame: targetFrame, interpolation: mode };
}

export function getTransformKeyframeAt(input, frame, tolerance = 0.001) {
  const value = Number(frame);
  if (!Number.isFinite(value)) return null;
  return normalizeTransformKeyframes(input).find(keyframe => Math.abs(keyframe.frame - value) <= tolerance) || null;
}

function interpolateVector(a, b, t) {
  return a.map((value, index) => value + (b[index] - value) * t);
}

function slerpQuaternion(aInput, bInput, t) {
  const a = normalizeQuaternion(aInput);
  let b = normalizeQuaternion(bInput);
  let dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
  if (dot < 0) {
    b = b.map(value => -value);
    dot = -dot;
  }
  dot = Math.max(-1, Math.min(1, dot));
  if (dot > 0.9995) return normalizeQuaternion(interpolateVector(a, b, t));
  const theta = Math.acos(dot);
  const sinTheta = Math.sin(theta);
  if (Math.abs(sinTheta) < EPSILON) return a;
  const weightA = Math.sin((1 - t) * theta) / sinTheta;
  const weightB = Math.sin(t * theta) / sinTheta;
  return normalizeQuaternion(a.map((value, index) => value * weightA + b[index] * weightB));
}

/** Per-channel Location/Scale curves and shortest-path quaternion SLERP. */
export function evaluateTransformKeyframes(input, frame) {
  const keyframes = normalizeTransformKeyframes(input);
  const value = Number(frame);
  if (!keyframes.length || !Number.isFinite(value)) return null;
  if (value <= keyframes[0].frame) return cloneTransform(keyframes[0]);
  const last = keyframes.at(-1);
  if (value >= last.frame) return cloneTransform(last);
  let upperIndex = keyframes.findIndex(keyframe => keyframe.frame >= value);
  if (upperIndex <= 0) return cloneTransform(keyframes[0]);
  const lower = keyframes[upperIndex - 1];
  const upper = keyframes[upperIndex];
  const span = upper.frame - lower.frame;
  const rawT = span > 0 ? (value - lower.frame) / span : 0;
  const t = evaluateAnimationInterpolation(lower.interpolation, rawT);
  return {
    frame: value,
    position: ['x', 'y', 'z'].map(axis => evaluateAnimationGraphChannel(keyframes, value, `location.${axis}`)),
    quaternion: slerpQuaternion(lower.quaternion, upper.quaternion, t),
    scale: ['x', 'y', 'z'].map(axis => evaluateAnimationGraphChannel(keyframes, value, `scale.${axis}`))
  };
}

function cloneTransform(transform) {
  return {
    frame: transform.frame,
    position: transform.position.slice(),
    quaternion: transform.quaternion.slice(),
    scale: transform.scale.slice(),
    interpolation: normalizeAnimationInterpolation(transform.interpolation),
    ...(Object.keys(normalizeAnimationGraphCurveHandles(transform.curveHandles)).length
      ? { curveHandles: normalizeAnimationGraphCurveHandles(transform.curveHandles) } : {}),
    ...(Object.keys(normalizeAnimationGraphHandleModes(transform.handleModes)).length
      ? { handleModes: normalizeAnimationGraphHandleModes(transform.handleModes) } : {})
  };
}

export function hasTransformKeyframe(input, frame) {
  return Boolean(getTransformKeyframeAt(input, frame));
}

/** Move one transform key without changing its value or outgoing interpolation. */
export function moveTransformKeyframe(input, sourceFrame, destinationFrame) {
  const source = Math.round(Number(sourceFrame));
  const destination = Math.round(Number(destinationFrame));
  const current = normalizeTransformKeyframes(input);
  if (!Number.isInteger(source) || !Number.isInteger(destination) ||
      source < ANIMATION_FRAME_MIN || source > ANIMATION_FRAME_MAX ||
      destination < ANIMATION_FRAME_MIN || destination > ANIMATION_FRAME_MAX) {
    return { ok: false, reason: `Keyframes must stay within frames ${ANIMATION_FRAME_MIN}–${ANIMATION_FRAME_MAX}.` };
  }
  const index = current.findIndex(keyframe => keyframe.frame === source);
  if (index < 0) return { ok: false, reason: `No transform key exists at frame ${source}.` };
  if (source === destination) return { ok: false, reason: 'The selected key is already at the playhead.' };
  if (current.some(keyframe => keyframe.frame === destination)) {
    return { ok: false, reason: `A transform key already exists at frame ${destination}; move it first to avoid overwriting animation.` };
  }
  const keyframes = current.map((keyframe, keyIndex) => keyIndex === index
    ? { ...cloneTransform(keyframe), frame: destination } : cloneTransform(keyframe))
    .sort((a, b) => a.frame - b.frame);
  return { ok: true, keyframes, sourceFrame: source, frame: destination, keyframe: keyframes.find(key => key.frame === destination) };
}
