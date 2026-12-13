import { DEFAULT_ANIMATION_INTERPOLATION, evaluateAnimationInterpolation, normalizeAnimationInterpolation } from './AnimationCurves.js';

export const BONE_ANIMATION_LIMITS = Object.freeze({
  minFrame: 1,
  maxFrame: 1000,
  maxKeyframesPerBone: 120,
  maxTracksPerScene: 256,
  coordinate: 1e4,
  maxRotation: Math.PI * 20,
  minScale: 1e-3,
  maxScale: 1e3
});

function finiteVector(value, fallback, min, max) {
  if (!Array.isArray(value) || value.length !== 3) return fallback.slice();
  const result = value.map(Number);
  return result.every(component => Number.isFinite(component) && component >= min && component <= max)
    ? result : fallback.slice();
}

export function normalizeBoneAnimationPose(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    location: finiteVector(source.location, [0, 0, 0], -BONE_ANIMATION_LIMITS.coordinate, BONE_ANIMATION_LIMITS.coordinate),
    rotation: finiteVector(source.rotation, [0, 0, 0], -BONE_ANIMATION_LIMITS.maxRotation, BONE_ANIMATION_LIMITS.maxRotation),
    scale: finiteVector(source.scale, [1, 1, 1], BONE_ANIMATION_LIMITS.minScale, BONE_ANIMATION_LIMITS.maxScale)
  };
}

function normalizeBoneKeyframe(input) {
  if (!input || typeof input !== 'object') return null;
  const frameValue = Number(input.frame);
  if (!Number.isFinite(frameValue)) return null;
  const frame = Math.round(frameValue);
  if (frame < BONE_ANIMATION_LIMITS.minFrame || frame > BONE_ANIMATION_LIMITS.maxFrame) return null;
  const sourcePose = input.pose && typeof input.pose === 'object' ? input.pose : input;
  const pose = normalizeBoneAnimationPose(sourcePose);
  return { frame, pose, interpolation: normalizeAnimationInterpolation(input.interpolation, DEFAULT_ANIMATION_INTERPOLATION) };
}

/** Normalize and deterministically sort one bone's bounded pose track. */
export function normalizeBoneAnimationKeyframes(input) {
  if (!Array.isArray(input)) return [];
  const byFrame = new Map();
  for (const source of input) {
    const keyframe = normalizeBoneKeyframe(source);
    if (keyframe) byFrame.set(keyframe.frame, keyframe);
  }
  return [...byFrame.values()]
    .sort((a, b) => a.frame - b.frame)
    .slice(0, BONE_ANIMATION_LIMITS.maxKeyframesPerBone);
}

function samePose(a, b) {
  return ['location', 'rotation', 'scale'].every(channel =>
    a[channel].every((value, index) => Math.abs(value - b[channel][index]) <= 1e-9)
  );
}

/** Insert/replace an absolute local bone pose at one integer frame. */
export function insertBoneAnimationKeyframe(input, frame, poseInput) {
  const current = normalizeBoneAnimationKeyframes(input);
  const next = normalizeBoneKeyframe({ frame, pose: poseInput });
  if (!next) return { ok: false, changed: false, reason: 'A bone key requires a frame from 1–1000 and finite local pose values.' };
  const existingIndex = current.findIndex(keyframe => keyframe.frame === next.frame);
  if (existingIndex >= 0 && samePose(current[existingIndex].pose, next.pose)) {
    return { ok: true, changed: false, keyframes: current, keyframe: current[existingIndex] };
  }
  if (existingIndex < 0 && current.length >= BONE_ANIMATION_LIMITS.maxKeyframesPerBone) {
    return { ok: false, changed: false, reason: `A bone can have at most ${BONE_ANIMATION_LIMITS.maxKeyframesPerBone} keyframes.` };
  }
  if (existingIndex >= 0) next.interpolation = current[existingIndex].interpolation;
  const keyframes = current.slice();
  if (existingIndex >= 0) keyframes[existingIndex] = next;
  else keyframes.push(next);
  keyframes.sort((a, b) => a.frame - b.frame);
  return { ok: true, changed: true, keyframes, keyframe: next, updated: existingIndex >= 0 };
}

export function removeBoneAnimationKeyframe(input, frame) {
  const target = Math.round(Number(frame));
  const current = normalizeBoneAnimationKeyframes(input);
  if (!Number.isInteger(target)) return { changed: false, keyframes: current };
  const keyframes = current.filter(keyframe => keyframe.frame !== target);
  return { changed: keyframes.length !== current.length, keyframes, frame: target };
}

export function getBoneAnimationKeyframeAt(input, frame, tolerance = 0.001) {
  const value = Number(frame);
  if (!Number.isFinite(value)) return null;
  return normalizeBoneAnimationKeyframes(input).find(keyframe => Math.abs(keyframe.frame - value) <= tolerance) || null;
}

function interpolatePose(a, b, t) {
  return {
    location: a.location.map((value, index) => value + (b.location[index] - value) * t),
    rotation: a.rotation.map((value, index) => value + (b.rotation[index] - value) * t),
    scale: a.scale.map((value, index) => value + (b.scale[index] - value) * t)
  };
}

/** Evaluate absolute local pose keys with constant/linear/smooth interpolation. */
export function evaluateBoneAnimationKeyframes(input, frame) {
  const keyframes = normalizeBoneAnimationKeyframes(input);
  const value = Number(frame);
  if (!keyframes.length || !Number.isFinite(value)) return null;
  if (value <= keyframes[0].frame) return normalizeBoneAnimationPose(keyframes[0].pose);
  const last = keyframes.at(-1);
  if (value >= last.frame) return normalizeBoneAnimationPose(last.pose);
  const upperIndex = keyframes.findIndex(keyframe => keyframe.frame >= value);
  if (upperIndex <= 0) return normalizeBoneAnimationPose(keyframes[0].pose);
  const lower = keyframes[upperIndex - 1];
  const upper = keyframes[upperIndex];
  const rawT = (value - lower.frame) / Math.max(1, upper.frame - lower.frame);
  const t = evaluateAnimationInterpolation(lower.interpolation, rawT);
  return interpolatePose(lower.pose, upper.pose, t);
}
