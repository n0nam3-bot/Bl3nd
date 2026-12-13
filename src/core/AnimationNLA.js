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
  maxBlendFrames: 240,
  maxTransitionsPerTrack: 32,
  maxInfluenceKeysPerChannel: 64
});

export const ANIMATION_NLA_CHANNELS = Object.freeze({
  transform: Object.freeze(['location.x', 'location.y', 'location.z', 'rotation', 'scale.x', 'scale.y', 'scale.z']),
  material: Object.freeze(['color.r', 'color.g', 'color.b', 'roughness', 'metalness', 'detailStrength'])
});

const TRACK_ID = /^nla-track-[a-zA-Z0-9_-]{1,48}$/;
const STRIP_ID = /^nla-strip-[a-zA-Z0-9_-]{1,48}$/;
const META_STRIP_ID = /^nla-meta-[a-zA-Z0-9_-]{1,48}$/;
const TRANSITION_ID = /^nla-transition-[a-zA-Z0-9_-]{1,48}$/;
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

function normalizeChannelInfluenceCurves(input, kind, startFrame, endFrame) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const allowed = new Set(ANIMATION_NLA_CHANNELS[kind] || []);
  const result = {};
  for (const [channel, rawKeys] of Object.entries(input)) {
    if (!allowed.has(channel) || !Array.isArray(rawKeys)) continue;
    const byFrame = new Map();
    for (const key of rawKeys.slice(0, ANIMATION_NLA_LIMITS.maxInfluenceKeysPerChannel * 2)) {
      const frame = Number(key?.frame);
      const value = Number(key?.value);
      if (!Number.isInteger(frame) || frame < startFrame || frame > endFrame || !Number.isFinite(value)) continue;
      const interpolation = String(key?.interpolation || 'linear').toLowerCase();
      const curveHandles = {};
      for (const side of ['in', 'out']) {
        const handle = key?.curveHandles?.[side];
        const time = Number(handle?.time);
        const handleValue = Number(handle?.value);
        if (Number.isFinite(time) && Number.isFinite(handleValue)) {
          curveHandles[side] = {
            time: Math.round(clamp(time, 0.02, 0.5, 1 / 3) * 1e6) / 1e6,
            value: Math.round(clamp(handleValue, 0, 1, value) * 1e6) / 1e6
          };
        }
      }
      const handleModes = {};
      for (const side of ['in', 'out']) {
        const mode = String(key?.handleModes?.[side] || '').toUpperCase();
        if (['FREE', 'ALIGNED', 'VECTOR', 'AUTO', 'AUTO_CLAMPED'].includes(mode)) handleModes[side] = mode;
      }
      const normalized = {
        frame,
        value: Math.round(clamp(value, 0, 1, 1) * 1e6) / 1e6,
        interpolation: ['smooth', 'bezier'].includes(interpolation) ? interpolation : 'linear'
      };
      if (Object.keys(curveHandles).length) normalized.curveHandles = curveHandles;
      if (Object.keys(handleModes).length) normalized.handleModes = handleModes;
      byFrame.set(frame, normalized);
    }
    const keys = [...byFrame.values()].sort((a, b) => a.frame - b.frame)
      .slice(0, ANIMATION_NLA_LIMITS.maxInfluenceKeysPerChannel);
    if (keys.length) result[channel] = keys;
  }
  return result;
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
    ...(Object.keys(normalizeChannelInfluenceCurves(input.channelInfluenceCurves, action.kind, startFrame, timelineEnd)).length
      ? { channelInfluenceCurves: normalizeChannelInfluenceCurves(input.channelInfluenceCurves, action.kind, startFrame, timelineEnd) }
      : {}),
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
    const transitions = normalizeAnimationNLATransitions(source.transitions, strips, metaStrip);
    if (transitions.length) track.transitions = transitions;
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
    channelInfluenceCurves: options.channelInfluenceCurves,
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
  if (settings.channelInfluenceCurves === undefined) {
    const beforeCount = Object.values(strip.channelInfluenceCurves || {}).reduce((sum, keys) => sum + keys.length, 0);
    const afterCount = Object.values(updated.channelInfluenceCurves || {}).reduce((sum, keys) => sum + keys.length, 0);
    if (afterCount !== beforeCount) return { changed: false, reason: 'This timing change would move existing per-channel influence keys outside the strip. Retiming the curve keys is required first.' };
  }
  const candidateStrips = track.strips.map(entry => entry.id === strip.id ? updated : entry);
  const validTransitions = normalizeAnimationNLATransitions(track.transitions, candidateStrips, track.metaStrip);
  if (validTransitions.length !== (track.transitions || []).length) {
    return { changed: false, reason: 'This strip is part of an NLA transition. Adjust or remove that transition before changing its overlap timing.' };
  }
  const next = tracks.map(item => item.id === track.id
    ? { ...item, strips: candidateStrips, ...(validTransitions.length ? { transitions: validTransitions } : {}) }
    : item);
  return { changed: true, tracks: next, trackId: track.id, strip: { ...updated } };
}

export function setAnimationNLAStripInfluenceKey(inputTracks, actions, trackId, stripId, channel, frameInput, valueInput, interpolationInput = 'linear', materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  const strip = track?.strips.find(item => item.id === String(stripId));
  if (!track || !strip) return { changed: false, reason: 'Select an existing NLA strip before keying channel influence.' };
  if (!(ANIMATION_NLA_CHANNELS[track.kind] || []).includes(String(channel))) {
    return { changed: false, reason: 'The selected influence channel does not belong to this NLA lane.' };
  }
  const frame = Number(frameInput);
  const value = Number(valueInput);
  const endFrame = getAnimationNLAStripTimelineEndFrame(strip);
  if (!Number.isInteger(frame) || frame < strip.startFrame || frame > endFrame) {
    return { changed: false, reason: `Influence keys must be whole frames inside this strip (${strip.startFrame}–${endFrame}).` };
  }
  if (!Number.isFinite(value)) return { changed: false, reason: 'Enter a finite channel influence between 0 and 1.' };
  const curves = structuredClone(strip.channelInfluenceCurves || {});
  const keys = Array.isArray(curves[channel]) ? curves[channel].slice() : [];
  const existingIndex = keys.findIndex(key => key.frame === frame);
  if (existingIndex < 0 && keys.length >= ANIMATION_NLA_LIMITS.maxInfluenceKeysPerChannel) {
    return { changed: false, reason: `A channel influence curve can contain at most ${ANIMATION_NLA_LIMITS.maxInfluenceKeysPerChannel} keys.` };
  }
  const interpolationValue = String(interpolationInput).toLowerCase();
  const interpolation = ['smooth', 'bezier'].includes(interpolationValue) ? interpolationValue : 'linear';
  const existing = existingIndex >= 0 ? keys[existingIndex] : null;
  const key = {
    ...(existing || {}), frame,
    value: Math.round(clamp(value, 0, 1, 1) * 1e6) / 1e6,
    interpolation
  };
  if (existingIndex >= 0) keys[existingIndex] = key; else keys.push(key);
  keys.sort((a, b) => a.frame - b.frame);
  curves[channel] = keys;
  const updated = updateAnimationNLAStrip(tracks, actions, track.id, strip.id, { channelInfluenceCurves: curves }, materialSlotCount);
  return updated.changed ? { ...updated, key, channel, updatedKey: existingIndex >= 0 } : updated;
}

export function removeAnimationNLAStripInfluenceKey(inputTracks, actions, trackId, stripId, channel, frameInput, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  const strip = track?.strips.find(item => item.id === String(stripId));
  if (!track || !strip) return { changed: false, reason: 'Select an existing NLA strip before removing a channel influence key.' };
  if (!(ANIMATION_NLA_CHANNELS[track.kind] || []).includes(String(channel))) {
    return { changed: false, reason: 'The selected influence channel does not belong to this NLA lane.' };
  }
  const frame = Number(frameInput);
  const keys = strip.channelInfluenceCurves?.[channel];
  if (!Number.isInteger(frame) || !Array.isArray(keys) || !keys.some(key => key.frame === frame)) {
    return { changed: false, reason: 'There is no influence key for this channel at the selected frame.' };
  }
  const curves = structuredClone(strip.channelInfluenceCurves || {});
  const remaining = curves[channel].filter(key => key.frame !== frame);
  if (remaining.length) curves[channel] = remaining; else delete curves[channel];
  const updated = updateAnimationNLAStrip(tracks, actions, track.id, strip.id, { channelInfluenceCurves: curves }, materialSlotCount);
  return updated.changed ? { ...updated, channel, frame } : updated;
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
      const transitions = normalizeAnimationNLATransitions(
        (item.transitions || []).filter(transition => transition.fromStripId !== String(stripId) && transition.toStripId !== String(stripId)),
        remaining, metaStrip
      );
      const next = { ...item, strips: remaining };
      if (metaStrip) next.metaStrip = metaStrip; else delete next.metaStrip;
      if (transitions.length) next.transitions = transitions; else delete next.transitions;
      return next;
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

function normalizeAnimationNLATransition(input, strips, metaStrip, occupiedStripIds = new Set(), usedTransitionIds = new Set()) {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id ?? '').trim();
  const fromStripId = String(input.fromStripId ?? '').trim();
  const toStripId = String(input.toStripId ?? '').trim();
  if (!TRANSITION_ID.test(id) || usedTransitionIds.has(id) || fromStripId === toStripId ||
      occupiedStripIds.has(fromStripId) || occupiedStripIds.has(toStripId)) return null;
  const byId = new Map(strips.map(strip => [strip.id, strip]));
  const from = byId.get(fromStripId);
  const to = byId.get(toStripId);
  if (!from || !to || Number(from.startFrame) >= Number(to.startFrame)) return null;
  const fromEnd = getAnimationNLAStripTimelineEndFrame(from);
  const toEnd = getAnimationNLAStripTimelineEndFrame(to);
  if (!Number.isFinite(fromEnd) || !Number.isFinite(toEnd) || fromEnd <= Number(to.startFrame) || toEnd < fromEnd) return null;
  const fromGrouped = metaStrip?.stripIds?.includes(fromStripId) === true;
  const toGrouped = metaStrip?.stripIds?.includes(toStripId) === true;
  if (fromGrouped !== toGrouped) return null;
  const overlapStart = Number(to.startFrame);
  const overlapEnd = Number(fromEnd);
  const startFrame = Math.round(clamp(input.startFrame, overlapStart, overlapEnd - 1, overlapStart));
  const endFrame = Math.round(clamp(input.endFrame, startFrame + 1, overlapEnd, overlapEnd));
  if (endFrame <= startFrame) return null;
  const curve = String(input.curve || 'smooth').toLowerCase();
  return {
    id,
    fromStripId,
    toStripId,
    startFrame,
    endFrame,
    curve: ['linear', 'smooth', 'ease-in', 'ease-out'].includes(curve) ? curve : 'smooth',
    muted: input.muted === true
  };
}

function normalizeAnimationNLATransitions(input, strips, metaStrip = null) {
  if (!Array.isArray(input) || !strips.length) return [];
  const result = [];
  const occupiedStripIds = new Set();
  const usedTransitionIds = new Set();
  for (const item of input) {
    if (result.length >= ANIMATION_NLA_LIMITS.maxTransitionsPerTrack) break;
    const transition = normalizeAnimationNLATransition(item, strips, metaStrip, occupiedStripIds, usedTransitionIds);
    if (!transition) continue;
    occupiedStripIds.add(transition.fromStripId);
    occupiedStripIds.add(transition.toStripId);
    usedTransitionIds.add(transition.id);
    result.push(transition);
  }
  return result;
}

export function createAnimationNLATransition(inputTracks, actions, trackId, options = {}, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track) return { changed: false, reason: 'Select an existing NLA track before adding a transition.' };
  if ((track.transitions || []).length >= ANIMATION_NLA_LIMITS.maxTransitionsPerTrack) {
    return { changed: false, reason: `An NLA track can contain at most ${ANIMATION_NLA_LIMITS.maxTransitionsPerTrack} transitions.` };
  }
  const id = String(options.id || nextId('nla-transition', new Set((track.transitions || []).map(item => item.id))));
  const candidate = normalizeAnimationNLATransition({
    id,
    fromStripId: options.fromStripId,
    toStripId: options.toStripId,
    startFrame: options.startFrame,
    endFrame: options.endFrame,
    curve: options.curve,
    muted: options.muted
  }, track.strips, track.metaStrip, new Set((track.transitions || []).flatMap(item => [item.fromStripId, item.toStripId])), new Set((track.transitions || []).map(item => item.id)));
  if (!candidate) return { changed: false, reason: 'Choose two unused, sequentially overlapping strips on this track. The outgoing strip must start first and end inside the incoming strip.' };
  const transitions = [...(track.transitions || []), candidate];
  const next = tracks.map(item => item.id === track.id ? { ...item, transitions } : item);
  return { changed: true, tracks: next, trackId: track.id, transition: { ...candidate } };
}

export function updateAnimationNLATransition(inputTracks, actions, trackId, transitionId, settings = {}, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  const transition = track?.transitions?.find(item => item.id === String(transitionId));
  if (!track || !transition) return { changed: false, reason: 'Select an existing NLA transition.' };
  const updated = normalizeAnimationNLATransition({ ...transition, ...settings, id: transition.id,
    fromStripId: transition.fromStripId, toStripId: transition.toStripId }, track.strips, track.metaStrip,
  new Set((track.transitions || []).filter(item => item.id !== transition.id).flatMap(item => [item.fromStripId, item.toStripId])),
  new Set((track.transitions || []).filter(item => item.id !== transition.id).map(item => item.id)));
  if (!updated) return { changed: false, reason: 'The transition interval must remain inside the two strips’ overlap.' };
  const next = tracks.map(item => item.id === track.id
    ? { ...item, transitions: item.transitions.map(entry => entry.id === transition.id ? updated : entry) }
    : item);
  return { changed: true, tracks: next, trackId: track.id, transition: { ...updated } };
}

export function removeAnimationNLATransition(inputTracks, actions, trackId, transitionId, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  if (!track?.transitions?.some(item => item.id === String(transitionId))) {
    return { changed: false, reason: 'Select an existing NLA transition to remove.' };
  }
  const transitions = track.transitions.filter(item => item.id !== String(transitionId));
  const next = tracks.map(item => {
    if (item.id !== track.id) return item;
    const value = { ...item };
    if (transitions.length) value.transitions = transitions;
    else delete value.transitions;
    return value;
  });
  return { changed: true, tracks: next, trackId: track.id };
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
    const channelInfluenceCurves = {};
    for (const [channel, keys] of Object.entries(strip.channelInfluenceCurves || {})) {
      const mappedKeys = [];
      for (const key of keys) {
        const exactFrame = meta.startFrame + (meta.reverse ? range.endFrame - key.frame : key.frame - range.startFrame) * meta.scale;
        const mappedFrame = Math.round(exactFrame);
        if (Math.abs(exactFrame - mappedFrame) > 1e-8) {
          return { changed: false, reason: 'Ungrouping would require fractional per-channel influence key frames. Adjust the Meta Strip scale or start frame first.' };
        }
        mappedKeys.push({ ...key, frame: mappedFrame });
      }
      channelInfluenceCurves[channel] = mappedKeys.sort((a, b) => a.frame - b.frame);
    }
    const updated = normalizeStrip({
      ...strip,
      startFrame,
      scale,
      reverse: strip.reverse !== (meta.reverse === true),
      blendInFrames,
      blendOutFrames,
      channelInfluenceCurves
    }, action);
    if (!updated) return { changed: false, reason: 'A child strip could not be restored from the Meta Strip.' };
    updatedStrips.push(updated);
  }
  const updatedTransitions = [];
  for (const transition of track.transitions || []) {
    const mappedStart = getAnimationNLAMetaStripSceneFrame(transition.startFrame, track);
    const mappedEnd = getAnimationNLAMetaStripSceneFrame(transition.endFrame, track);
    const startFrame = Math.min(mappedStart, mappedEnd);
    const endFrame = Math.max(mappedStart, mappedEnd);
    const losesTransitionPrecision = !Number.isFinite(startFrame) || !Number.isFinite(endFrame) ||
      Math.abs(startFrame - Math.round(startFrame)) > 1e-8 || Math.abs(endFrame - Math.round(endFrame)) > 1e-8;
    if (losesTransitionPrecision) {
      return { changed: false, reason: 'Ungrouping would require fractional transition frames that NLA transitions cannot store. Adjust the Meta Strip before ungrouping.' };
    }
    updatedTransitions.push({
      ...transition,
      fromStripId: meta.reverse ? transition.toStripId : transition.fromStripId,
      toStripId: meta.reverse ? transition.fromStripId : transition.toStripId,
      startFrame: Math.round(startFrame),
      endFrame: Math.round(endFrame)
    });
  }
  const checkedTransitions = normalizeAnimationNLATransitions(updatedTransitions, updatedStrips, null);
  if (checkedTransitions.length !== updatedTransitions.length) {
    return { changed: false, reason: 'Ungrouping would make an NLA transition invalid or require fractional transition timing. Adjust the Meta Strip before ungrouping.' };
  }
  const nextTracks = tracks.map(item => {
    if (item.id !== track.id) return item;
    const next = { ...item, strips: updatedStrips };
    if (checkedTransitions.length) next.transitions = checkedTransitions; else delete next.transitions;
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

export function getAnimationNLATransitionProgress(sceneFrame, transitionInput) {
  const frame = Number(sceneFrame);
  const start = Number(transitionInput?.startFrame);
  const end = Number(transitionInput?.endFrame);
  if (!Number.isFinite(frame) || !Number.isFinite(start) || !Number.isFinite(end) ||
      end <= start || frame < start || frame > end || transitionInput?.muted === true) return null;
  const curve = ['linear', 'smooth', 'ease-in', 'ease-out'].includes(String(transitionInput.curve))
    ? String(transitionInput.curve) : 'smooth';
  return Math.round(evaluateAnimationNLABlendCurve((frame - start) / (end - start), curve) * 1e6) / 1e6;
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

function resolveNlaInfluenceHandle(keys, index, side) {
  const key = keys[index];
  const neighbor = keys[index + (side === 'out' ? 1 : -1)];
  if (!key || !neighbor) return null;
  const span = Math.abs(neighbor.frame - key.frame);
  const mode = String(key.handleModes?.[side] || 'FREE').toUpperCase();
  if (mode === 'AUTO' || mode === 'AUTO_CLAMPED') {
    const previous = keys[index - 1];
    const next = keys[index + 1];
    let slope = 0;
    if (previous && next) {
      const leftSlope = (key.value - previous.value) / Math.max(1e-9, key.frame - previous.frame);
      const rightSlope = (next.value - key.value) / Math.max(1e-9, next.frame - key.frame);
      if (mode === 'AUTO_CLAMPED' && (leftSlope === 0 || rightSlope === 0 || Math.sign(leftSlope) !== Math.sign(rightSlope))) slope = 0;
      else slope = (next.value - previous.value) / Math.max(1e-9, next.frame - previous.frame);
    } else if (next) slope = (next.value - key.value) / Math.max(1e-9, next.frame - key.frame);
    else if (previous) slope = (key.value - previous.value) / Math.max(1e-9, key.frame - previous.frame);
    return { time: 1 / 3, value: clamp(key.value + (side === 'out' ? 1 : -1) * slope * span / 3, 0, 1, key.value) };
  }
  if (mode === 'VECTOR') return { time: 1 / 3, value: key.value + (neighbor.value - key.value) / 3 };
  const stored = key.curveHandles?.[side];
  return stored ? { time: stored.time, value: stored.value }
    : { time: 1 / 3, value: key.value + (neighbor.value - key.value) / 3 };
}

function cubicInfluence(a, b, c, d, t) {
  const inverse = 1 - t;
  return inverse ** 3 * a + 3 * inverse ** 2 * t * b + 3 * inverse * t ** 2 * c + t ** 3 * d;
}

function evaluateAnimationNLAInfluenceCurve(keys, frame) {
  if (!Array.isArray(keys) || !keys.length) return 1;
  if (frame <= keys[0].frame) return keys[0].value;
  if (frame >= keys.at(-1).frame) return keys.at(-1).value;
  let low = 0;
  let high = keys.length - 1;
  while (low + 1 < high) {
    const middle = (low + high) >> 1;
    if (keys[middle].frame <= frame) low = middle; else high = middle;
  }
  const from = keys[low];
  const to = keys[high];
  const span = Math.max(1, to.frame - from.frame);
  const t = (frame - from.frame) / span;
  if (from.interpolation === 'smooth') return from.value + (to.value - from.value) * t * t * (3 - 2 * t);
  if (from.interpolation !== 'bezier') return from.value + (to.value - from.value) * t;
  const out = resolveNlaInfluenceHandle(keys, low, 'out');
  const incoming = resolveNlaInfluenceHandle(keys, high, 'in');
  const x0 = from.frame, x1 = x0 + span * out.time, x2 = to.frame - span * incoming.time, x3 = to.frame;
  const y0 = from.value, y1 = out.value, y2 = incoming.value, y3 = to.value;
  let solveLow = 0, solveHigh = 1, solve = t;
  for (let iteration = 0; iteration < 24; iteration++) {
    const x = cubicInfluence(x0, x1, x2, x3, solve);
    if (x < frame) solveLow = solve; else solveHigh = solve;
    solve = (solveLow + solveHigh) / 2;
  }
  return cubicInfluence(y0, y1, y2, y3, solve);
}

export function getAnimationNLAStripInfluenceCurveSegmentHandles(stripInput, channel, startFrame) {
  const keys = stripInput?.channelInfluenceCurves?.[String(channel)];
  if (!Array.isArray(keys) || keys.length < 2) return null;
  const index = keys.findIndex(key => key.frame === Number(startFrame));
  if (index < 0 || index >= keys.length - 1 || keys[index].interpolation !== 'bezier') return null;
  const start = keys[index], end = keys[index + 1];
  return {
    start: { frame: start.frame, value: start.value },
    end: { frame: end.frame, value: end.value },
    out: resolveNlaInfluenceHandle(keys, index, 'out'),
    in: resolveNlaInfluenceHandle(keys, index + 1, 'in'),
    outMode: String(start.handleModes?.out || 'FREE'),
    inMode: String(end.handleModes?.in || 'FREE')
  };
}

export function setAnimationNLAStripInfluenceHandle(inputTracks, actions, trackId, stripId, channel, frameInput, sideInput, handleInput, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  const strip = track?.strips.find(item => item.id === String(stripId));
  const channelId = String(channel);
  const side = String(sideInput);
  const frame = Number(frameInput);
  const time = Number(handleInput?.time);
  const value = Number(handleInput?.value);
  if (!track || !strip) return { changed: false, reason: 'Select an existing NLA strip before editing a curve handle.' };
  if (!(ANIMATION_NLA_CHANNELS[track.kind] || []).includes(channelId) || !['in', 'out'].includes(side)) {
    return { changed: false, reason: 'Choose a valid influence channel and adjacent handle.' };
  }
  if (!Number.isInteger(frame) || !Number.isFinite(time) || !Number.isFinite(value)) {
    return { changed: false, reason: 'Curve handle coordinates must be finite and use an existing key.' };
  }
  if (time < 0.02 || time > 0.5 || value < 0 || value > 1) {
    return { changed: false, reason: 'Influence handles must stay within 2–50% of the neighboring segment and 0–1 influence.' };
  }
  const curves = structuredClone(strip.channelInfluenceCurves || {});
  const keys = Array.isArray(curves[channelId]) ? curves[channelId].map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => key.frame === frame);
  const neighborIndex = index + (side === 'out' ? 1 : -1);
  if (index < 0 || neighborIndex < 0 || neighborIndex >= keys.length) {
    return { changed: false, reason: `The selected influence key has no ${side === 'out' ? 'following' : 'previous'} segment.` };
  }
  const key = { ...keys[index], curveHandles: { ...(keys[index].curveHandles || {}), [side]: {
    time: Math.round(clamp(time, 0.02, 0.5, 1 / 3) * 1e6) / 1e6,
    value: Math.round(clamp(value, 0, 1, keys[index].value) * 1e6) / 1e6
  } }, handleModes: { ...(keys[index].handleModes || {}), [side]: 'FREE' } };
  if (side === 'out') key.interpolation = 'bezier';
  else keys[neighborIndex] = { ...keys[neighborIndex], interpolation: 'bezier' };
  keys[index] = key;
  curves[channelId] = keys;
  const updated = updateAnimationNLAStrip(tracks, actions, track.id, strip.id, { channelInfluenceCurves: curves }, materialSlotCount);
  return updated.changed ? { ...updated, channel: channelId, frame, side, handle: key.curveHandles[side] } : updated;
}

export function setAnimationNLAStripInfluenceHandleMode(inputTracks, actions, trackId, stripId, channel, frameInput, modeInput, materialSlotCount = 0) {
  const tracks = normalizeAnimationNLATracks(inputTracks, actions, materialSlotCount);
  const track = tracks.find(item => item.id === String(trackId));
  const strip = track?.strips.find(item => item.id === String(stripId));
  const channelId = String(channel);
  const frame = Number(frameInput);
  const mode = String(modeInput || '').toUpperCase();
  if (!track || !strip || !(ANIMATION_NLA_CHANNELS[track.kind] || []).includes(channelId) ||
      !['FREE', 'ALIGNED', 'VECTOR', 'AUTO', 'AUTO_CLAMPED'].includes(mode)) {
    return { changed: false, reason: 'Select a valid NLA influence key and handle mode.' };
  }
  const curves = structuredClone(strip.channelInfluenceCurves || {});
  const keys = Array.isArray(curves[channelId]) ? curves[channelId].map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => key.frame === frame);
  if (index < 0) return { changed: false, reason: 'Select an existing NLA influence key before changing its handle mode.' };
  const key = { ...keys[index], handleModes: { ...(keys[index].handleModes || {}) } };
  const hasIn = index > 0, hasOut = index < keys.length - 1;
  if (!hasIn && !hasOut) return { changed: false, reason: 'The selected NLA influence key has no adjacent segment handles.' };
  if (hasIn) {
    key.handleModes.in = mode;
    keys[index - 1] = { ...keys[index - 1], interpolation: 'bezier' };
  }
  if (hasOut) {
    key.handleModes.out = mode;
    key.interpolation = 'bezier';
  }
  if (mode === 'ALIGNED') {
    const incoming = hasIn ? resolveNlaInfluenceHandle(keys, index, 'in') : null;
    const outgoing = hasOut ? resolveNlaInfluenceHandle(keys, index, 'out') : null;
    const slope = outgoing
      ? (outgoing.value - key.value) / Math.max(1e-9, outgoing.time * (keys[index + 1].frame - frame))
      : (key.value - incoming.value) / Math.max(1e-9, incoming.time * (frame - keys[index - 1].frame));
    if (hasOut) key.curveHandles = { ...(key.curveHandles || {}), out: { ...outgoing } };
    if (hasIn) key.curveHandles = { ...(key.curveHandles || {}), in: { ...incoming, value: clamp(key.value - slope * incoming.time * (frame - keys[index - 1].frame), 0, 1, key.value) } };
  }
  keys[index] = key;
  curves[channelId] = keys;
  const updated = updateAnimationNLAStrip(tracks, actions, track.id, strip.id, { channelInfluenceCurves: curves }, materialSlotCount);
  return updated.changed ? { ...updated, channel: channelId, frame, mode } : updated;
}

export function getAnimationNLAStripChannelCurveValue(sceneFrame, stripInput, channel) {
  const keys = stripInput?.channelInfluenceCurves?.[String(channel)];
  if (!Array.isArray(keys) || !keys.length) return 1;
  const frame = Number(sceneFrame);
  return Number.isFinite(frame) ? Math.round(clamp(evaluateAnimationNLAInfluenceCurve(keys, frame), 0, 1, 1) * 1e6) / 1e6 : 1;
}

export function getAnimationNLAStripChannelInfluence(sceneFrame, stripInput, channel) {
  const base = getAnimationNLAStripInfluence(sceneFrame, stripInput);
  if (base <= 0) return 0;
  return Math.round(clamp(base * getAnimationNLAStripChannelCurveValue(sceneFrame, stripInput, channel), 0, 1, 0) * 1e6) / 1e6;
}

export function getAnimationNLAStripChannelInfluences(sceneFrame, stripInput, kind) {
  return Object.fromEntries((ANIMATION_NLA_CHANNELS[kind] || []).map(channel => [
    channel, getAnimationNLAStripChannelInfluence(sceneFrame, stripInput, channel)
  ]));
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

export function mixAnimationNLATransform(fromInput, toInput, amountInput = 0.5) {
  const from = normalizeTransformBase(fromInput);
  const to = normalizeTransformBase(toInput);
  if (!from || !to) return fromInput ? { ...fromInput } : (toInput ? { ...toInput } : null);
  const amount = clamp(amountInput, 0, 1, 0.5);
  return {
    position: from.position.map((value, index) => value + (to.position[index] - value) * amount),
    quaternion: quaternionSlerp(from.quaternion, to.quaternion, amount),
    scale: from.scale.map((value, index) => value + (to.scale[index] - value) * amount)
  };
}

export function mixAnimationNLAMaterial(fromInput, toInput, amountInput = 0.5) {
  const from = normalizeMaterialBase(fromInput);
  const to = normalizeMaterialBase(toInput);
  if (!from || !to) return fromInput ? { ...fromInput } : (toInput ? { ...toInput } : null);
  const amount = clamp(amountInput, 0, 1, 0.5);
  const channels = [16, 8, 0].map(shift => {
    const a = (from.color >> shift) & 255;
    const b = (to.color >> shift) & 255;
    return Math.round(a + (b - a) * amount);
  });
  const result = { color: (channels[0] << 16) | (channels[1] << 8) | channels[2] };
  for (const key of ['roughness', 'metalness', 'detailStrength']) {
    result[key] = Number((from[key] + (to[key] - from[key]) * amount).toFixed(6));
  }
  return result;
}

export function blendAnimationNLATransform(baseInput, sampleInput, referenceInput, influenceInput = 1, blendMode = 'replace') {
  const base = normalizeTransformBase(baseInput);
  const sample = normalizeTransformBase(sampleInput);
  const reference = normalizeTransformBase(referenceInput);
  if (!base || !sample || !reference) return baseInput ? { ...baseInput } : null;
  const scalarAmount = clamp(typeof influenceInput === 'number' ? influenceInput : 1, 0, 1, 1);
  const channelAmount = channel => clamp(
    influenceInput && typeof influenceInput === 'object' ? influenceInput[channel] : scalarAmount,
    0, 1, scalarAmount
  );
  const additive = String(blendMode).toLowerCase() === 'add';
  const position = base.position.map((value, index) => {
    const amount = channelAmount(['location.x', 'location.y', 'location.z'][index]);
    return additive ? value + (sample.position[index] - reference.position[index]) * amount
      : value + (sample.position[index] - value) * amount;
  });
  const rotationAmount = channelAmount('rotation');
  let quaternion;
  if (additive) {
    const inverseReference = [-reference.quaternion[0], -reference.quaternion[1], -reference.quaternion[2], reference.quaternion[3]];
    const delta = quaternionMultiply(inverseReference, sample.quaternion);
    const weightedDelta = quaternionSlerp([0, 0, 0, 1], delta, rotationAmount);
    quaternion = quaternionMultiply(base.quaternion, weightedDelta);
  } else quaternion = quaternionSlerp(base.quaternion, sample.quaternion, rotationAmount);
  const scale = base.scale.map((value, index) => {
    const amount = channelAmount(['scale.x', 'scale.y', 'scale.z'][index]);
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
  const scalarAmount = clamp(typeof influenceInput === 'number' ? influenceInput : 1, 0, 1, 1);
  const channelAmount = channel => clamp(
    influenceInput && typeof influenceInput === 'object' ? influenceInput[channel] : scalarAmount,
    0, 1, scalarAmount
  );
  const additive = String(blendMode).toLowerCase() === 'add';
  const colorNames = ['color.r', 'color.g', 'color.b'];
  const shifts = [16, 8, 0];
  const channels = shifts.map((shift, index) => {
    const amount = channelAmount(colorNames[index]);
    const current = (base.color >> shift) & 255;
    const target = (sample.color >> shift) & 255;
    const origin = (reference.color >> shift) & 255;
    const next = additive ? current + (target - origin) * amount : current + (target - current) * amount;
    return Math.max(0, Math.min(255, Math.round(next)));
  });
  const result = { color: (channels[0] << 16) | (channels[1] << 8) | channels[2] };
  for (const channel of ['roughness', 'metalness', 'detailStrength']) {
    const amount = channelAmount(channel);
    const next = additive
      ? base[channel] + (sample[channel] - reference[channel]) * amount
      : base[channel] + (sample[channel] - base[channel]) * amount;
    result[channel] = Number(Math.max(0, Math.min(channel === 'detailStrength' ? 2 : 1, next)).toFixed(6));
  }
  return result;
}
