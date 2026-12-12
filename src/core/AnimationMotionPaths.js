/** Renderer-independent sampling policy for transient animation motion paths. */
export const ANIMATION_MOTION_PATH_LIMITS = Object.freeze({
  minFrame: 1,
  maxFrame: 1000,
  minStep: 1,
  maxStep: 20,
  maxTargets: 8,
  maxSamplesPerTarget: 256,
  maxSamplesTotal: 2048
});

const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};

export function normalizeAnimationMotionPathSettings(input = {}) {
  const startFrame = Math.round(clamp(input.startFrame, ANIMATION_MOTION_PATH_LIMITS.minFrame, ANIMATION_MOTION_PATH_LIMITS.maxFrame, 1));
  const endFrame = Math.round(clamp(input.endFrame, startFrame, ANIMATION_MOTION_PATH_LIMITS.maxFrame, Math.max(startFrame + 1, 120)));
  return {
    startFrame,
    endFrame,
    sampleStep: Math.round(clamp(input.sampleStep, ANIMATION_MOTION_PATH_LIMITS.minStep, ANIMATION_MOTION_PATH_LIMITS.maxStep, 4))
  };
}

function uniqueSortedFrames(values, startFrame, endFrame) {
  return [...new Set((Array.isArray(values) ? values : []).map(Number)
    .filter(frame => Number.isFinite(frame) && frame >= startFrame && frame <= endFrame)
    .map(frame => Math.round(frame)))].sort((a, b) => a - b);
}

function pickEvenly(values, limit) {
  if (limit <= 0) return [];
  if (values.length <= limit) return values;
  if (limit === 1) return values.length ? [values[0]] : [];
  const picked = [];
  for (let index = 0; index < limit; index++) {
    const sourceIndex = Math.round(index * (values.length - 1) / (limit - 1));
    const value = values[sourceIndex];
    if (picked.at(-1) !== value) picked.push(value);
  }
  return picked;
}

export function buildAnimationMotionPathSamples(settingsInput, sampleAtFrame, keyframeFrames = []) {
  if (typeof sampleAtFrame !== 'function') return { ok: false, reason: 'A motion path needs a frame sampling function.' };
  const settings = normalizeAnimationMotionPathSettings(settingsInput);
  if (settings.endFrame <= settings.startFrame) return { ok: false, reason: 'Choose a frame range containing at least two frames.' };
  const { startFrame, endFrame, sampleStep } = settings;
  const allKeyframes = uniqueSortedFrames(keyframeFrames, startFrame, endFrame);
  const retainedKeyframes = pickEvenly(allKeyframes.filter(frame => frame !== startFrame && frame !== endFrame), ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget - 2);
  const requiredFrames = uniqueSortedFrames([startFrame, endFrame, ...retainedKeyframes], startFrame, endFrame);
  const gridFrames = [];
  for (let frame = startFrame; frame <= endFrame; frame += sampleStep) gridFrames.push(frame);
  if (gridFrames.at(-1) !== endFrame) gridFrames.push(endFrame);
  const roomForGrid = Math.max(0, ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget - requiredFrames.length);
  const sampledGrid = pickEvenly(gridFrames.filter(frame => !requiredFrames.includes(frame)), roomForGrid);
  const frames = [...new Set([...requiredFrames, ...sampledGrid])].sort((a, b) => a - b);
  if (frames.length < 2) return { ok: false, reason: 'The selected frame range produced fewer than two path samples.' };
  if (frames.length > ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget) {
    return { ok: false, reason: `A motion path is limited to ${ANIMATION_MOTION_PATH_LIMITS.maxSamplesPerTarget} samples.` };
  }
  const keySet = new Set([...retainedKeyframes, ...allKeyframes.filter(frame => frame === startFrame || frame === endFrame)]);
  const points = [];
  for (const frame of frames) {
    let position;
    try { position = sampleAtFrame(frame); } catch { position = null; }
    if (!Array.isArray(position) || position.length !== 3 || !position.every(value => Number.isFinite(Number(value)))) {
      return { ok: false, reason: `Could not evaluate a finite world-space position at frame ${frame}.` };
    }
    points.push({
      frame,
      position: position.map(value => Number(value)),
      keyframe: keySet.has(frame),
      endpoint: frame === startFrame || frame === endFrame
    });
  }
  return { ok: true, settings, points, sampleCount: points.length, keyframeCount: points.filter(point => point.keyframe).length };
}
