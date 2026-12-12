export const ANIMATION_ACTION_PLAYBACK_LIMITS = Object.freeze({
  minSpeed: 0.1,
  maxSpeed: 4,
  minOffsetFrames: -999,
  maxOffsetFrames: 999,
  minFrame: 1,
  maxFrame: 1000
});

const ACTION_ID_PATTERN = /^action-[a-zA-Z0-9_-]{1,48}$/;

function clamp(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
}

export function normalizeAnimationActionPlayback(input, fallback = null) {
  if (!input || typeof input !== 'object') return null;
  const actionId = String(input.actionId ?? fallback?.actionId ?? '').trim();
  if (!ACTION_ID_PATTERN.test(actionId)) return null;
  const anchorCandidate = Number(input.anchorFrame ?? fallback?.anchorFrame ?? 1);
  const speedCandidate = Number(input.speed ?? fallback?.speed ?? 1);
  const offsetCandidate = Number(input.offsetFrames ?? fallback?.offsetFrames ?? 0);
  return {
    actionId,
    anchorFrame: Math.round(clamp(anchorCandidate, ANIMATION_ACTION_PLAYBACK_LIMITS.minFrame, ANIMATION_ACTION_PLAYBACK_LIMITS.maxFrame, 1)),
    enabled: input.enabled === undefined ? fallback?.enabled !== false : input.enabled !== false,
    speed: Math.round(clamp(speedCandidate, ANIMATION_ACTION_PLAYBACK_LIMITS.minSpeed, ANIMATION_ACTION_PLAYBACK_LIMITS.maxSpeed, 1) * 100) / 100,
    offsetFrames: Math.round(clamp(offsetCandidate, ANIMATION_ACTION_PLAYBACK_LIMITS.minOffsetFrames, ANIMATION_ACTION_PLAYBACK_LIMITS.maxOffsetFrames, 0)),
    loop: input.loop === undefined ? fallback?.loop === true : input.loop === true
  };
}

export function normalizeMaterialActionPlaybacks(input, slotCount = 0, validSlotIndexes = null) {
  if (!Array.isArray(input) || !Number.isInteger(slotCount) || slotCount < 1) return [];
  const validSlots = Array.isArray(validSlotIndexes) ? new Set(validSlotIndexes) : null;
  const records = new Map();
  for (const item of input) {
    const slotIndex = Number(item?.slotIndex);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= slotCount || (validSlots && !validSlots.has(slotIndex))) continue;
    const playback = normalizeAnimationActionPlayback(item?.playback ?? item);
    if (!playback) continue;
    records.set(slotIndex, { slotIndex, playback });
  }
  return [...records.values()].sort((a, b) => a.slotIndex - b.slotIndex);
}

/** Map the shared scene playhead into one target-owned Action track's local time. */
export function getAnimationActionPlaybackFrame(sceneFrame, playbackInput, keyframes) {
  const playback = normalizeAnimationActionPlayback(playbackInput);
  const frame = Number(sceneFrame);
  if (!playback || !playback.enabled || !Number.isFinite(frame) || !Array.isArray(keyframes) || !keyframes.length) return null;
  const first = Number(keyframes[0]?.frame);
  const last = Number(keyframes.at(-1)?.frame);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return null;
  let localFrame = first + (frame - playback.anchorFrame) * playback.speed + playback.offsetFrames;
  if (!Number.isFinite(localFrame)) return null;
  if (playback.loop && last > first) {
    const duration = last - first + 1;
    localFrame = first + (((localFrame - first) % duration) + duration) % duration;
  }
  return localFrame;
}
