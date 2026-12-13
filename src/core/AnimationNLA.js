/**
 * Bounded non-destructive Animation NLA model.
 * NLA lanes and strips reference reusable one-track Actions; they never copy or
 * rewrite the target's ordinary Dope Sheet keyframes.
 */
export const ANIMATION_NLA_LIMITS = Object.freeze({
  tracksPerTarget: 16,
  stripsPerTarget: 64,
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

const TRACK_ID = /^nla-track-[a-zA-Z0-9_-]{1,48}$/;
const STRIP_ID = /^nla-strip-[a-zA-Z0-9_-]{1,48}$/;
const META_STRIP_ID = /^nla-meta-[a-zA-Z0-9_-]{1,48}$/;
const finite = (value, fallback, min = -1e7, max = 1e7) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : fallback;
};
const clamp = (value, min, max, fallback) => Math.max(min, Math.min(max, Number.isFinite(Number(value)) ? Number(value) : fallback));

function cleanName(value, fallback = 'NLA Track') {
  const name = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, ANIMATION_NLA_LIMITS.nameLength);
  return name || fallback;
}

function normalizeTransformBase(input) {
  if (!input || typeof input !== 'object') return null;
  const position = Array.isArray(input.position) && input.position.length === 3 ? input.position.map(Number) : null;
  const quaternion = Array.isArray(input.quaternion) && input.quaternion.length === 4 ? input.quaternion.map(Number) : null;
  const scale = Array.isArray(input.scale) && input.scale.length === 3 ? input.scale.map(Number) : null;
  if (!position?.every(Number.isFinite) || !quaternion?.every(Number.isFinite) || !scale?.every(Number.isFinite)) return null;
  const length = Math.hypot(...quaternion);
  if (length < 1e-12) return null;
  return {
    position: position.map(value => finite(value, 0)),
    quaternion: quaternion.map(value => value / length),
    scale: scale.map(value => finite(value, 1))
  };
}

function normalizeMaterialBase(input) {
  if (!input || typeof input !== 'object') return null;
  const color = Number(input.color);
  if (!Number.isFinite(color)) return null;
  return {
    color: Math.round(clamp(color, 0, 0xffffff, 0xc8cbd0)),
    roughness: finite(input.roughness, 0.64, 0, 1),
    metalness: finite(input.metalness, 0.08, 0, 1),
    detailStrength: finite(input.detailStrength, 1, 0, 2)
  };
}

function actionIndex(actions) {
  return new Map((Array.isArray(actions) ? actions : []).filter(item => item && typeof item.id === 'string').map(item => [item.id, item]));
}

function normalizeStrip(input, action) {
  if (!input || typeof input !== 'object' || !action) return null;
  const id = String(input.id ?? '').trim();
  if (!STRIP_ID.test(id)) return null;
  const first = Number(action.keyframes?.[0]?.frame);
  const last = Number(action.keyframes?.at?.(-1)?.frame);
  if (!Number.isFinite(first) || !Number.isFinite(last) || last < first) return null;
  const actionStartFrame = Math.round(clamp(input.actionStartFrame, first, last, first));
  const actionEndFrame = Math.round(clamp(input.actionEndFrame, actionStartFrame, last, last));
  const scale = Math.round(clamp(input.scale, ANIMATION_NLA_LIMITS.minScale, ANIMATION_NLA_LIMITS.maxScale, 1) * 1000) / 1000;
  const repeat = Math.round(clamp(input.repeat, ANIMATION_NLA_LIMITS.minRepeat, ANIMATION_NLA_LIMITS.maxRepeat, 1));
  const blendMode = String(input.blendMode || 'replace').toLowerCase();
  const startFrame = Math.round(clamp(input.startFrame, ANIMATION_NLA_LIMITS.minFrame, ANIMATION_NLA_LIMITS.maxFrame, 1));
  const timelineEnd = Math.min(ANIMATION_NLA_LIMITS.maxFrame, Math.round(startFrame + Math.max(1, actionEndFrame - actionStartFrame) * scale * repeat));
  const stripDuration = Math.max(0, timelineEnd - startFrame);
  const blendCurve = String(input.blendCurve || 'smooth').toLowerCase();
  return {
    id,
    actionId: action.id,
    name: cleanName(input.name, action.name || 'NLA Strip'),
    startFrame,
    actionStartFrame,
    actionEndFrame,
    scale,
    repeat,
    reverse: input.reverse === true,
    influence: Math.round(clamp(input.influence, 0, 1, 1) * 1000) / 1000,
    blendInFrames: Math.round(clamp(input.blendInFrames, 0, Math.min(ANIMATION_NLA_LIMITS.maxBlendFrames, stripDuration), 0)),
    blendOutFrames: Math.round(clamp(input.blendOutFrames, 0, Math.min(ANIMATION_NLA_LIMITS.maxBlendFrames, stripDuration), 0)),
    blendCurve: ['linear', 'smooth', 'ease-in', 'ease-out'].includes(blendCurve) ? blendCurve : 'smooth',
    blendMode: blendMode === 'add' ? 'add' : 'replace',
    muted: input.muted === true
  };
}

export function normalizeAnimationNLATracks(input, actions, materialSlotCount = 0) {
  if (!Array.isArray(input)) return [];
  const lookup = actionIndex(actions);
  const result = [];
  const trackIds = new Set();
  const stripIds = new Set();
  let stripCount = 0;
  for (const source of input) {
    if (result.length >= ANIMATION_NLA_LIMITS.tracksPerTarget) break;
    if (!source || typeof source !== 'object') continue;
    const id = String(source.id ?? '').trim();
    const kind = source.kind === 'material' ? 'material' : source.kind === 'transform' ? 'transform' : null;
    const slotIndex = kind === 'material' ? Number(source.slotIndex) : null;
    if (!TRACK_ID.test(id) || trackIds.has(id) || !kind) continue;
    if (kind === 'material' && (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= materialSlotCount)) continue;
    const strips = [];
    for (const item of Array.isArray(source.strips) ? source.strips : []) {
      if (stripCount >= ANIMATION_NLA_LIMITS.stripsPerTarget) break;
      const action = lookup.get(String(item?.actionId ?? ''));
      if (!action || action.kind !== kind || stripIds.has(String(item?.id ?? ''))) continue;
      const strip = normalizeStrip(item, action);
      if (!strip) continue;
      stripIds.add(strip.id);
      strips.push(strip);
      stripCount++;
    }
    if (!strips.length) continue;
    trackIds.add(id);
    const track = {
      id,
      name: cleanName(source.name),
      kind,
      slotIndex,
      muted: source.muted === true,
      strips
    };
    const metaStrip = normalizeAnimationNLAMetaStrip(source.metaStrip, strips);
    if (metaStrip) track.metaStrip = metaStrip;
    if (kind === 'transform') {
      const baseTransform = normalizeTransformBase(source.baseTransform);
      if (baseTransform) track.baseTransform = baseTransform;
    } else {
      const baseMaterial = normalizeMaterialBase(source.baseMaterial);
      if (baseMaterial) track.baseMaterial = baseMaterial;
    }
    result.push(track);
  }
  return result;
}

function nextId(prefix, used) {
  let index = 1;
  while (used.has(`${prefix}-${index}`) && index < 1000000) index++;
  return `${prefix}-${index}`;
}

export function appendAnimationNLAStrip(inputTracks, action, options = {}, baseValue = null, materialSlotCount = 0, actions = []) {
  if (!action || !['transform', 'material'].includes(action.kind) || !Array.isArray(action.keyframes) || !action.keyframes.length) {
    return { changed: false, reason: 'Choose a valid reusable Action with at least one keyframe.' };
  }
  if (action.kind === 'material' && (!Number.isInteger(Number(options.slotIndex)) || Number(options.slotIndex) < 0 || Number(options.slotIndex) >= materialSlotCount)) {
    return { changed: false, reason: 'A Material NLA lane requires a valid target material slot.' };
  }
  const tracks = normalizeAnimationNLATracks(inputTracks, Array.isArray(actions) && actions.length ? actions : [action], materialSlotCount);
  const existingStrips = tracks.reduce((sum, track) => sum + track.strips.length, 0);
  if (existingStrips >= ANIMATION_NLA_LIMITS.stripsPerTarget) {
    return { changed: false, reason: `A target can contain at most ${ANIMATION_NLA_LIMITS.stripsPerTarget} NLA strips.` };
  }
  let track = tracks.find(item => item.kind === action.kind && item.slotIndex === (action.kind === 'material' ? Number(options.slotIndex) : null));
  if (!track && tracks.length >= ANIMATION_NLA_LIMITS.tracksPerTarget) {
    return { changed: false, reason: `A target can contain at most ${ANIMATION_NLA_LIMITS.tracksPerTarget} NLA tracks.` };
  }
  if (!track) {
    const used = new Set(tracks.map(item => item.id));
    const id = String(options.trackId || nextId('nla-track', used));
    if (!TRACK_ID.test(id) || used.has(id)) return { changed: false, reason: 'Could not allocate a unique NLA track ID.' };
    track = {
      id,
      name: cleanName(options.trackName, `${action.kind === 'material' ? 'Material' : 'Transform'} NLA`),
      kind: action.kind,
      slotIndex: action.kind === 'material' ? Number(options.slotIndex) : null,
      muted: false,
      strips: []
    };
    if (action.kind === 'transform') {
      const baseTransform = normalizeTransformBase(baseValue);
      if (baseTransform) track.baseTransform = baseTransform;
    } else {
      const baseMaterial = normalizeMaterialBase(baseValue);
      if (baseMaterial) track.baseMaterial = baseMaterial;
    }
    tracks.push(track);
  }
  const usedStripIds = new Set(tracks.flatMap(item => item.strips.map(strip => strip.id)));
  const stripId = String(options.id || nextId('nla-strip', usedStripIds));
  if (!STRIP_ID.test(stripId) || usedStripIds.has(stripId)) return { changed: false, reason: 'Could not allocate a unique NLA strip ID.' };
  const strip = normalizeStrip({
    id: stripId,
    actionId: action.id,
    name: options.name || action.name,
    startFrame: options.startFrame,
    actionStartFrame: options.actionStartFrame,
    actionEndFrame: options.actionEndFrame,
    scale: options.scale,
    repeat: options.repeat,
    reverse: options.reverse,
    influence: options.influence,
    blendInFrames: options.blendInFrames,
    blendOutFrames: options.blendOutFrames,
    blendCurve: options.blendCurve,
    blendMode: options.blendMode,
    muted: options.muted
  }, action);
  if (!strip) return { changed: false, reason: 'The NLA strip timing or blend settings are invalid.' };
  track.strips.push(strip);
  const next = tracks.map(item => item.id === track.id ? track : item);
  return { changed: true, tracks: next, track: { ...track, strips: track.strips.map(item => ({ ...item })) }, strip: { ...strip } };
}

export function updateAnimationNLAStrip(inputTracks, actions, trackId, stripId, settings = {}, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track) return { changed: false, reason: 'Select an existing NLA track.' };
  const strip = track.strips.find(item => item.id === String(stripId));
  if (!strip) return { changed: false, reason: 'Select an existing NLA strip.' };
  const action = actionIndex(actions).get(strip.actionId);
  const updated = normalizeStrip({ ...strip, ...settings, id: strip.id, actionId: strip.actionId }, action);
  if (!updated) return { changed: false, reason: 'The updated NLA strip settings are invalid.' };
  const next = tracks.map(item => item.id === track.id
    ? { ...item, strips: item.strips.map(entry => entry.id === strip.id ? updated : entry) }
    : item);
  return { changed: true, tracks: next, trackId: track.id, strip: { ...updated } };
}

export function removeAnimationNLAStrip(inputTracks, actions, trackId, stripId, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track || !track.strips.some(item => item.id === String(stripId))) {
    return { changed: false, reason: 'Select an existing NLA strip to remove.' };
  }
  const remaining = track.strips.filter(item => item.id !== String(stripId));
  const next = remaining.length
    ? tracks.map(item => {
      if (item.id !== track.id) return item;
      const metaStrip = item.metaStrip ? normalizeAnimationNLAMetaStrip(item.metaStrip, remaining) : null;
      return { ...item, strips: remaining, ...(metaStrip ? { metaStrip } : {}) };
    })
    : tracks.filter(item => item.id !== track.id);
  return { changed: true, tracks: next, removedTrack: remaining.length === 0 };
}

export function getAnimationNLAStripTimelineEndFrame(stripInput) {
  if (!stripInput || typeof stripInput !== 'object') return null;
  const start = Number(stripInput.startFrame);
  const sourceSpan = Math.max(1, Number(stripInput.actionEndFrame) - Number(stripInput.actionStartFrame));
  const scale = clamp(stripInput.scale, ANIMATION_NLA_LIMITS.minScale, ANIMATION_NLA_LIMITS.maxScale, 1);
  const repeat = Math.round(clamp(stripInput.repeat, ANIMATION_NLA_LIMITS.minRepeat, ANIMATION_NLA_LIMITS.maxRepeat, 1));
  if (!Number.isFinite(start)) return null;
  return Math.min(ANIMATION_NLA_LIMITS.maxFrame, Math.round(start + sourceSpan * scale * repeat));
}

/** Return the original scene-time span covered by the child strips in a meta strip. */
export function getAnimationNLAMetaStripSourceRange(trackInput) {
  const meta = trackInput?.metaStrip;
  if (!meta || !Array.isArray(meta.stripIds) || !Array.isArray(trackInput?.strips)) return null;
  const memberIds = new Set(meta.stripIds);
  const members = trackInput.strips.filter(strip => memberIds.has(strip.id));
  if (members.length < 1) return null;
  const starts = members.map(strip => Number(strip.startFrame)).filter(Number.isFinite);
  const ends = members.map(getAnimationNLAStripTimelineEndFrame).filter(Number.isFinite);
  if (!starts.length || !ends.length) return null;
  const startFrame = Math.min(...starts);
  const endFrame = Math.max(...ends);
  return { startFrame, endFrame, duration: Math.max(0, endFrame - startFrame), stripIds: members.map(strip => strip.id) };
}

export function getAnimationNLAMetaStripTimelineEndFrame(trackInput) {
  const range = getAnimationNLAMetaStripSourceRange(trackInput);
  const meta = trackInput?.metaStrip;
  if (!range || !meta) return null;
  return Math.min(ANIMATION_NLA_LIMITS.maxFrame,
    Math.round(Number(meta.startFrame) + range.duration * Number(meta.scale)));
}

/** Map the scene playhead into a meta strip's original child-track timeline. */
export function getAnimationNLAMetaStripSourceFrame(sceneFrame, trackInput) {
  const frame = Number(sceneFrame);
  const meta = trackInput?.metaStrip;
  const range = getAnimationNLAMetaStripSourceRange(trackInput);
  if (!Number.isFinite(frame) || !meta || meta.muted === true || !range) return null;
  const start = Number(meta.startFrame);
  const scale = Number(meta.scale);
  const end = getAnimationNLAMetaStripTimelineEndFrame(trackInput);
  if (!Number.isFinite(start) || !Number.isFinite(scale) || scale <= 0 || !Number.isFinite(end) || frame < start || frame > end) return null;
  const elapsed = Math.min(range.duration, Math.max(0, frame - start) / scale);
  const sourceFrame = meta.reverse === true ? range.endFrame - elapsed : range.startFrame + elapsed;
  return Math.max(range.startFrame, Math.min(range.endFrame, sourceFrame));
}

/** Map one original child-strip event into the meta strip's scene-time timeline. */
export function getAnimationNLAMetaStripSceneFrame(sourceFrame, trackInput) {
  const source = Number(sourceFrame);
  const meta = trackInput?.metaStrip;
  const range = getAnimationNLAMetaStripSourceRange(trackInput);
  if (!Number.isFinite(source) || !meta || !range || source < range.startFrame - 1e-9 || source > range.endFrame + 1e-9) return null;
  const elapsed = meta.reverse === true ? range.endFrame - source : source - range.startFrame;
  return Number(meta.startFrame) + elapsed * Number(meta.scale);
}

function normalizeAnimationNLAMetaStrip(input, strips) {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id ?? '').trim();
  if (!META_STRIP_ID.test(id) || !Array.isArray(input.stripIds)) return null;
  const byId = new Map(strips.map(strip => [strip.id, strip]));
  const stripIds = [...new Set(input.stripIds.map(value => String(value)))].filter(value => byId.has(value));
  if (stripIds.length < 1) return null;
  const members = stripIds.map(value => byId.get(value));
  const sourceStart = Math.min(...members.map(strip => Number(strip.startFrame)));
  const sourceEnd = Math.max(...members.map(strip => getAnimationNLAStripTimelineEndFrame(strip)));
  const duration = Math.max(0, sourceEnd - sourceStart);
  const startFrame = Math.round(clamp(input.startFrame, ANIMATION_NLA_LIMITS.minFrame, ANIMATION_NLA_LIMITS.maxFrame, sourceStart));
  const minScale = Math.max(ANIMATION_NLA_LIMITS.minScale, ...members.map(strip => ANIMATION_NLA_LIMITS.minScale / strip.scale));
  const maxStripScale = Math.min(ANIMATION_NLA_LIMITS.maxScale, ...members.map(strip => ANIMATION_NLA_LIMITS.maxScale / strip.scale));
  const maxTimelineScale = duration > 0 ? (ANIMATION_NLA_LIMITS.maxFrame - startFrame) / duration : ANIMATION_NLA_LIMITS.maxScale;
  const maxScale = Math.min(maxStripScale, maxTimelineScale);
  if (!Number.isFinite(maxScale) || maxScale < minScale) return null;
  const scale = Math.round(clamp(input.scale, minScale, maxScale, 1) * 1000) / 1000;
  return {
    id,
    name: cleanName(input.name, 'NLA Meta Strip'),
    stripIds,
    startFrame,
    scale,
    reverse: input.reverse === true,
    muted: input.muted === true
  };
}

export function createAnimationNLAMetaStrip(inputTracks, trackId, options = {}, actions = [], materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track) return { changed: false, reason: 'Select an existing NLA track before grouping its strips.' };
  if (track.metaStrip) return { changed: false, reason: 'This NLA track already has a Meta Strip. Ungroup it before creating another.' };
  if (track.strips.length < 2) return { changed: false, reason: 'A Meta Strip requires at least two child strips on the same NLA track.' };
  const usedIds = new Set(tracks.map(item => item.metaStrip?.id).filter(Boolean));
  const id = String(options.id || nextId('nla-meta', usedIds));
  if (!META_STRIP_ID.test(id) || usedIds.has(id)) return { changed: false, reason: 'Could not allocate a unique NLA Meta Strip ID.' };
  const firstStart = Math.min(...track.strips.map(strip => strip.startFrame));
  const metaStrip = normalizeAnimationNLAMetaStrip({
    id,
    name: options.name || `${track.name} Meta`,
    stripIds: options.stripIds || track.strips.map(strip => strip.id),
    startFrame: options.startFrame ?? firstStart,
    scale: options.scale ?? 1,
    reverse: options.reverse,
    muted: options.muted
  }, track.strips);
  if (!metaStrip) return { changed: false, reason: 'The Meta Strip timing or child-strip selection exceeds the safe timeline bounds.' };
  const nextTracks = tracks.map(item => item.id === track.id ? { ...item, metaStrip } : item);
  return { changed: true, tracks: nextTracks, trackId: track.id, metaStrip: { ...metaStrip } };
}

export function updateAnimationNLAMetaStrip(inputTracks, actions, trackId, settings = {}, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track?.metaStrip) return { changed: false, reason: 'Select an existing NLA Meta Strip to update.' };
  const metaStrip = normalizeAnimationNLAMetaStrip({ ...track.metaStrip, ...settings, id: track.metaStrip.id, stripIds: track.metaStrip.stripIds }, track.strips);
  if (!metaStrip) return { changed: false, reason: 'The Meta Strip update would exceed the 1–1000 frame or child time-scale limits.' };
  const nextTracks = tracks.map(item => item.id === track.id ? { ...item, metaStrip } : item);
  return { changed: true, tracks: nextTracks, trackId: track.id, metaStrip: { ...metaStrip } };
}

export function ungroupAnimationNLAMetaStrip(inputTracks, actions, trackId, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track?.metaStrip) return { changed: false, reason: 'Select an existing NLA Meta Strip to ungroup.' };
  const range = getAnimationNLAMetaStripSourceRange(track);
  if (!range) return { changed: false, reason: 'The Meta Strip has no valid child strips to restore.' };
  const meta = track.metaStrip;
  const members = new Set(meta.stripIds);
  const byId = actionIndex(actions);
  const updatedStrips = [];
  for (const strip of track.strips) {
    if (!members.has(strip.id)) { updatedStrips.push(strip); continue; }
    const sourceEnd = getAnimationNLAStripTimelineEndFrame(strip);
    const exactStartFrame = meta.startFrame + (meta.reverse ? range.endFrame - sourceEnd : strip.startFrame - range.startFrame) * meta.scale;
    const startFrame = Math.round(exactStartFrame);
    const exactScale = strip.scale * meta.scale;
    const scale = Math.round(exactScale * 1000) / 1000;
    const exactBlendIn = (meta.reverse ? strip.blendOutFrames : strip.blendInFrames) * meta.scale;
    const exactBlendOut = (meta.reverse ? strip.blendInFrames : strip.blendOutFrames) * meta.scale;
    const blendInFrames = Math.round(exactBlendIn);
    const blendOutFrames = Math.round(exactBlendOut);
    const rawEnd = startFrame + Math.max(1, strip.actionEndFrame - strip.actionStartFrame) * scale * strip.repeat;
    const action = byId.get(strip.actionId);
    const losesTimingPrecision = Math.abs(exactStartFrame - startFrame) > 1e-8 ||
      Math.abs(exactScale - scale) > 1e-8 || Math.abs(exactBlendIn - blendInFrames) > 1e-8 ||
      Math.abs(exactBlendOut - blendOutFrames) > 1e-8;
    if (!action || losesTimingPrecision || startFrame < ANIMATION_NLA_LIMITS.minFrame || startFrame > ANIMATION_NLA_LIMITS.maxFrame ||
        scale < ANIMATION_NLA_LIMITS.minScale || scale > ANIMATION_NLA_LIMITS.maxScale || rawEnd > ANIMATION_NLA_LIMITS.maxFrame + 1e-9 ||
        blendInFrames > ANIMATION_NLA_LIMITS.maxBlendFrames || blendOutFrames > ANIMATION_NLA_LIMITS.maxBlendFrames) {
      return { changed: false, reason: 'Ungrouping would exceed a child-strip frame, time-scale or fade limit, or require fractional timing that child strips cannot store. Adjust the Meta Strip before ungrouping.' };
    }
    const updated = normalizeStrip({
      ...strip,
      startFrame,
      scale,
      reverse: strip.reverse !== (meta.reverse === true),
      blendInFrames,
      blendOutFrames
    }, action);
    if (!updated) return { changed: false, reason: 'A child strip could not be restored from the Meta Strip.' };
    updatedStrips.push(updated);
  }
  const nextTracks = tracks.map(item => {
    if (item.id !== track.id) return item;
    const next = { ...item, strips: updatedStrips };
    delete next.metaStrip;
    return next;
  });
  return { changed: true, tracks: nextTracks, trackId: track.id, stripCount: members.size };
}

/** Evaluate a strip-wide scene-time fade envelope. Zero-width fades preserve legacy influence. */
function evaluateAnimationNLABlendCurve(progress, curve) {
  const t = clamp(progress, 0, 1, 0);
  if (curve === 'ease-in') return t * t;
  if (curve === 'ease-out') return 1 - (1 - t) * (1 - t);
  if (curve === 'smooth') return t * t * (3 - 2 * t);
  return t;
}

export function getAnimationNLAStripInfluence(sceneFrame, stripInput) {
  const frame = Number(sceneFrame);
  if (!Number.isFinite(frame) || !stripInput || typeof stripInput !== 'object' || stripInput.muted === true) return 0;
  const start = Number(stripInput.startFrame);
  const end = getAnimationNLAStripTimelineEndFrame(stripInput);
  const base = clamp(stripInput.influence, 0, 1, 1);
  if (!Number.isFinite(start) || !Number.isFinite(end) || frame < start || frame > end || base <= 0) return 0;
  const duration = Math.max(0, end - start);
  if (duration <= 0) return base;
  const fadeIn = Math.min(duration, ANIMATION_NLA_LIMITS.maxBlendFrames, Math.max(0, Math.round(Number(stripInput.blendInFrames) || 0)));
  const fadeOut = Math.min(duration, ANIMATION_NLA_LIMITS.maxBlendFrames, Math.max(0, Math.round(Number(stripInput.blendOutFrames) || 0)));
  if (fadeIn <= 0 && fadeOut <= 0) return base;
  const curve = ['linear', 'smooth', 'ease-in', 'ease-out'].includes(String(stripInput.blendCurve)) ? String(stripInput.blendCurve) : 'smooth';
  const elapsed = frame - start;
  let envelope = 1;
  if (fadeIn > 0 && elapsed < fadeIn) envelope *= evaluateAnimationNLABlendCurve(elapsed / fadeIn, curve);
  if (fadeOut > 0) {
    const fadeOutStart = duration - fadeOut;
    if (elapsed > fadeOutStart) envelope *= 1 - evaluateAnimationNLABlendCurve((elapsed - fadeOutStart) / fadeOut, curve);
  }
  return Math.round(clamp(base * envelope, 0, 1, 0) * 1e6) / 1e6;
}

/** Map the shared scene timeline into the Action's source-frame interval. */
export function getAnimationNLAStripActionFrame(sceneFrame, stripInput) {
  const frame = Number(sceneFrame);
  if (!Number.isFinite(frame) || !stripInput || stripInput.muted === true) return null;
  const start = Number(stripInput.startFrame);
  const actionStart = Number(stripInput.actionStartFrame);
  const actionEnd = Number(stripInput.actionEndFrame);
  if (![start, actionStart, actionEnd].every(Number.isFinite) || frame < start || actionEnd < actionStart) return null;
  const span = Math.max(1, actionEnd - actionStart);
  const scale = clamp(stripInput.scale, ANIMATION_NLA_LIMITS.minScale, ANIMATION_NLA_LIMITS.maxScale, 1);
  const repeat = Math.round(clamp(stripInput.repeat, ANIMATION_NLA_LIMITS.minRepeat, ANIMATION_NLA_LIMITS.maxRepeat, 1));
  const elapsed = frame - start;
  const duration = span * scale * repeat;
  if (elapsed > duration + 1e-9) return null;
  const traveled = Math.min(duration, elapsed) / scale;
  let local = traveled >= span * repeat ? span : traveled % span;
  if (Math.abs(local) < 1e-9 && elapsed > 0 && Math.abs(traveled - span * repeat) < 1e-9) local = span;
  const value = stripInput.reverse ? actionEnd - local : actionStart + local;
  return clamp(value, actionStart, actionEnd, actionStart);
}

export function countAnimationNLAStrips(inputTracks) {
  return (Array.isArray(inputTracks) ? inputTracks : []).reduce((sum, track) => sum + (Array.isArray(track?.strips) ? track.strips.length : 0), 0);
}

function normalizedQuaternion(value) {
  if (!Array.isArray(value) || value.length !== 4 || !value.every(Number.isFinite)) return [0, 0, 0, 1];
  const length = Math.hypot(...value);
  return length > 1e-12 ? value.map(item => item / length) : [0, 0, 0, 1];
}

function quaternionMultiply(a, b) {
  const [ax, ay, az, aw] = a;
  const [bx, by, bz, bw] = b;
  return normalizedQuaternion([
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ]);
}

function quaternionSlerp(aInput, bInput, amountInput) {
  const a = normalizedQuaternion(aInput);
  let b = normalizedQuaternion(bInput);
  const amount = clamp(amountInput, 0, 1, 0);
  let dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
  if (dot < 0) { b = b.map(value => -value); dot = -dot; }
  if (dot > 0.9995) return normalizedQuaternion(a.map((value, index) => value + (b[index] - value) * amount));
  const theta = Math.acos(Math.max(-1, Math.min(1, dot)));
  const sinTheta = Math.sin(theta);
  if (Math.abs(sinTheta) < 1e-9) return a;
  const wa = Math.sin((1 - amount) * theta) / sinTheta;
  const wb = Math.sin(amount * theta) / sinTheta;
  return normalizedQuaternion(a.map((value, index) => value * wa + b[index] * wb));
}

export function blendAnimationNLATransform(baseInput, sampleInput, referenceInput, influenceInput = 1, blendMode = 'replace') {
  const base = normalizeTransformBase(baseInput);
  const sample = normalizeTransformBase(sampleInput);
  const reference = normalizeTransformBase(referenceInput);
  if (!base || !sample || !reference) return baseInput ? { ...baseInput } : null;
  const amount = clamp(influenceInput, 0, 1, 1);
  const additive = String(blendMode).toLowerCase() === 'add';
  const position = base.position.map((value, index) => additive
    ? value + (sample.position[index] - reference.position[index]) * amount
    : value + (sample.position[index] - value) * amount);
  let quaternion;
  if (additive) {
    const inverseReference = [-reference.quaternion[0], -reference.quaternion[1], -reference.quaternion[2], reference.quaternion[3]];
    const delta = quaternionMultiply(inverseReference, sample.quaternion);
    const weightedDelta = quaternionSlerp([0, 0, 0, 1], delta, amount);
    quaternion = quaternionMultiply(base.quaternion, weightedDelta);
  } else quaternion = quaternionSlerp(base.quaternion, sample.quaternion, amount);
  const scale = base.scale.map((value, index) => {
    if (!additive) return value + (sample.scale[index] - value) * amount;
    const origin = reference.scale[index];
    const delta = Math.abs(origin) > 1e-9 ? sample.scale[index] / origin - 1 : sample.scale[index] - origin;
    return origin !== 0 ? value * (1 + delta * amount) : value + delta * amount;
  });
  return { position, quaternion, scale };
}

export function blendAnimationNLAMaterial(baseInput, sampleInput, referenceInput, influenceInput = 1, blendMode = 'replace') {
  const base = normalizeMaterialBase(baseInput);
  const sample = normalizeMaterialBase(sampleInput);
  const reference = normalizeMaterialBase(referenceInput);
  if (!base || !sample || !reference) return baseInput ? { ...baseInput } : null;
  const amount = clamp(influenceInput, 0, 1, 1);
  const additive = String(blendMode).toLowerCase() === 'add';
  const shifts = [16, 8, 0];
  const channels = shifts.map(shift => {
    const current = (base.color >> shift) & 255;
    const target = (sample.color >> shift) & 255;
    const origin = (reference.color >> shift) & 255;
    const next = additive ? current + (target - origin) * amount : current + (target - current) * amount;
    return Math.max(0, Math.min(255, Math.round(next)));
  });
  const result = { color: (channels[0] << 16) | (channels[1] << 8) | channels[2] };
  for (const channel of ['roughness', 'metalness', 'detailStrength']) {
    const next = additive
      ? base[channel] + (sample[channel] - reference[channel]) * amount
      : base[channel] + (sample[channel] - base[channel]) * amount;
    result[channel] = Number(Math.max(0, Math.min(channel === 'detailStrength' ? 2 : 1, next)).toFixed(6));
  }
  return result;
}
