/** Bounded frame scheduling for converting evaluated animation into direct keys. */
export const ANIMATION_BAKE_LIMITS = Object.freeze({
  maxFramesPerTrack: 120,
  maxTargets: 8,
  minFrame: 1,
  maxFrame: 1000,
  sampleSteps: Object.freeze([1, 2, 4, 8, 12, 24])
});

function clampInteger(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}

/**
 * Build a deterministic integer-frame bake schedule. Authored key/strip event
 * frames are mandatory; regular samples are evenly thinned to stay within the
 * per-track key budget. The function never silently drops a source event.
 */
export function buildAnimationBakeFrames(settings = {}, sourceFrames = []) {
  const startFrame = clampInteger(settings.startFrame, ANIMATION_BAKE_LIMITS.minFrame, ANIMATION_BAKE_LIMITS.maxFrame - 1, 1);
  const endFrame = clampInteger(settings.endFrame, startFrame + 1, ANIMATION_BAKE_LIMITS.maxFrame, Math.max(startFrame + 1, 120));
  const stepValue = Number(settings.sampleStep ?? 4);
  const sampleStep = ANIMATION_BAKE_LIMITS.sampleSteps.includes(stepValue) ? stepValue : 4;

  const required = new Set([startFrame, endFrame]);
  for (const entry of Array.isArray(sourceFrames) ? sourceFrames : []) {
    const value = Number(entry);
    if (!Number.isFinite(value)) continue;
    const frame = Math.round(value);
    if (frame >= startFrame && frame <= endFrame) required.add(frame);
  }
  if (required.size > ANIMATION_BAKE_LIMITS.maxFramesPerTrack) {
    return {
      ok: false,
      reason: `This animation has ${required.size} authored key/strip boundary frames in range; baking is limited to ${ANIMATION_BAKE_LIMITS.maxFramesPerTrack} keys per track. Shorten the frame range or simplify the source animation first.`
    };
  }

  const regular = [];
  for (let frame = startFrame; frame <= endFrame; frame += sampleStep) regular.push(frame);
  if (regular.at(-1) !== endFrame) regular.push(endFrame);

  const available = ANIMATION_BAKE_LIMITS.maxFramesPerTrack - required.size;
  const optional = regular.filter(frame => !required.has(frame));
  const selected = [];
  if (optional.length <= available) selected.push(...optional);
  else if (available > 0) {
    // Evenly distribute remaining samples across the optional timeline positions.
    for (let index = 0; index < available; index++) {
      const sourceIndex = Math.round(index * (optional.length - 1) / Math.max(1, available - 1));
      selected.push(optional[sourceIndex]);
    }
  }
  const frames = [...new Set([...required, ...selected])].sort((a, b) => a - b);
  return { ok: true, frames, startFrame, endFrame, sampleStep, thinned: selected.length < optional.length };
}
