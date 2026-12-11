import { evaluateAnimationInterpolation, normalizeAnimationInterpolation } from './AnimationCurves.js';

export const ANIMATION_GRAPH_CHANNELS = Object.freeze({
  transform: Object.freeze([
    { id: 'location.x', label: 'Location X', group: 'Location' },
    { id: 'location.y', label: 'Location Y', group: 'Location' },
    { id: 'location.z', label: 'Location Z', group: 'Location' },
    { id: 'scale.x', label: 'Scale X', group: 'Scale' },
    { id: 'scale.y', label: 'Scale Y', group: 'Scale' },
    { id: 'scale.z', label: 'Scale Z', group: 'Scale' }
  ]),
  material: Object.freeze([
    { id: 'color.r', label: 'Base Color · Red', group: 'Base Color', min: 0, max: 255 },
    { id: 'color.g', label: 'Base Color · Green', group: 'Base Color', min: 0, max: 255 },
    { id: 'color.b', label: 'Base Color · Blue', group: 'Base Color', min: 0, max: 255 },
    { id: 'roughness', label: 'Roughness', group: 'PBR', min: 0, max: 1 },
    { id: 'metalness', label: 'Metalness', group: 'PBR', min: 0, max: 1 },
    { id: 'detailStrength', label: 'Normal Detail Strength', group: 'PBR', min: 0, max: 2 }
  ])
});

const CHANNEL_IDS = new Set([...ANIMATION_GRAPH_CHANNELS.transform, ...ANIMATION_GRAPH_CHANNELS.material].map(item => item.id));
const GRAPH_VALUE_LIMIT = 1e7;
const MIN_HANDLE_TIME = 0.02;
const MAX_HANDLE_TIME = 0.5;

function channelValueBounds(channel) {
  if (channel.startsWith('color.')) return [0, 255];
  if (channel === 'roughness' || channel === 'metalness') return [0, 1];
  if (channel === 'detailStrength') return [0, 2];
  return [-GRAPH_VALUE_LIMIT, GRAPH_VALUE_LIMIT];
}

export function getAnimationGraphChannelDefinitions(trackType = 'transform') {
  return ANIMATION_GRAPH_CHANNELS[trackType === 'material' ? 'material' : 'transform'].map(item => ({ ...item }));
}

export function normalizeAnimationGraphCurveHandles(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result = {};
  for (const channel of CHANNEL_IDS) {
    const source = input[channel];
    if (!source || typeof source !== 'object') continue;
    const sides = {};
    for (const side of ['in', 'out']) {
      const handle = source[side];
      if (!handle || typeof handle !== 'object') continue;
      const time = Number(handle.time);
      const value = Number(handle.value);
      if (!Number.isFinite(time) || !Number.isFinite(value) || Math.abs(value) > GRAPH_VALUE_LIMIT) continue;
      const [minimum, maximum] = channelValueBounds(channel);
      sides[side] = { time: Math.max(MIN_HANDLE_TIME, Math.min(MAX_HANDLE_TIME, time)), value: Math.max(minimum, Math.min(maximum, value)) };
    }
    if (Object.keys(sides).length) result[channel] = sides;
  }
  return result;
}

function channelIndex(channel) {
  const axis = channel.split('.').at(-1);
  return axis === 'x' ? 0 : axis === 'y' ? 1 : axis === 'z' ? 2 : -1;
}

export function getAnimationGraphKeyValue(keyframe, channel) {
  if (!keyframe || !CHANNEL_IDS.has(channel)) return null;
  if (channel.startsWith('location.')) return Number(keyframe.position?.[channelIndex(channel)]);
  if (channel.startsWith('scale.')) return Number(keyframe.scale?.[channelIndex(channel)]);
  if (channel.startsWith('color.')) {
    const shift = channel.endsWith('.r') ? 16 : channel.endsWith('.g') ? 8 : 0;
    return (Number(keyframe.color) >>> shift) & 255;
  }
  if (['roughness', 'metalness', 'detailStrength'].includes(channel)) return Number(keyframe[channel]);
  return null;
}

export function getAnimationGraphChannelKeys(keyframes, channel) {
  if (!Array.isArray(keyframes) || !CHANNEL_IDS.has(channel)) return [];
  return keyframes.map(keyframe => ({
    frame: Number(keyframe.frame), value: getAnimationGraphKeyValue(keyframe, channel),
    interpolation: normalizeAnimationInterpolation(keyframe.interpolation),
    curveHandles: normalizeAnimationGraphCurveHandles(keyframe.curveHandles)[channel] || {}
  })).filter(key => Number.isInteger(key.frame) && Number.isFinite(key.value) && key.frame >= 1 && key.frame <= 1000)
    .sort((a, b) => a.frame - b.frame);
}

function defaultHandle(start, end, side) {
  const time = 1 / 3;
  const delta = end.value - start.value;
  if (start.interpolation === 'BEZIER') return { time, value: side === 'out' ? start.value : end.value };
  return { time, value: side === 'out' ? start.value + delta / 3 : end.value - delta / 3 };
}

export function getAnimationGraphSegmentHandles(keyframes, startIndex, channel) {
  const keys = getAnimationGraphChannelKeys(keyframes, channel);
  const start = keys[startIndex], end = keys[startIndex + 1];
  if (!start || !end) return null;
  return {
    start: { frame: start.frame, value: start.value },
    end: { frame: end.frame, value: end.value },
    out: start.curveHandles.out || defaultHandle(start, end, 'out'),
    in: end.curveHandles.in || defaultHandle(start, end, 'in'),
    customOut: Boolean(start.curveHandles.out),
    customIn: Boolean(end.curveHandles.in),
    interpolation: start.interpolation
  };
}

function cubic(a, b, c, d, t) {
  const inverse = 1 - t;
  return inverse ** 3 * a + 3 * inverse ** 2 * t * b + 3 * inverse * t ** 2 * c + t ** 3 * d;
}

/** Evaluate one channel, inverting the cubic's frame axis with a bounded binary solve. */
export function evaluateAnimationGraphChannel(keyframes, frame, channel) {
  const keys = getAnimationGraphChannelKeys(keyframes, channel);
  const target = Number(frame);
  if (!keys.length || !Number.isFinite(target)) return null;
  if (target <= keys[0].frame) return keys[0].value;
  if (target >= keys.at(-1).frame) return keys.at(-1).value;
  const upperIndex = keys.findIndex(key => key.frame >= target);
  const start = keys[upperIndex - 1], end = keys[upperIndex];
  const span = end.frame - start.frame;
  if (span <= 0) return start.value;
  if (start.interpolation === 'CONSTANT' && !start.curveHandles.out && !end.curveHandles.in) return start.value;
  const out = start.curveHandles.out || defaultHandle(start, end, 'out');
  const incoming = end.curveHandles.in || defaultHandle(start, end, 'in');
  const custom = start.interpolation === 'BEZIER' && Boolean(start.curveHandles.out || end.curveHandles.in);
  if (!custom) {
    const rawT = Math.max(0, Math.min(1, (target - start.frame) / span));
    const t = evaluateAnimationInterpolation(start.interpolation, rawT);
    return start.value + (end.value - start.value) * t;
  }
  const x0 = start.frame;
  const x1 = x0 + span * out.time;
  const x2 = end.frame - span * incoming.time;
  const x3 = end.frame;
  const y0 = start.value, y1 = out.value, y2 = incoming.value, y3 = end.value;
  let low = 0, high = 1, t = Math.max(0, Math.min(1, (target - x0) / span));
  for (let iteration = 0; iteration < 24; iteration++) {
    const x = cubic(x0, x1, x2, x3, t);
    if (x < target) low = t;
    else high = t;
    t = (low + high) / 2;
  }
  return cubic(y0, y1, y2, y3, t);
}

/** Update one key's incoming/outgoing handle. Time is normalized to the adjacent segment. */
export function setAnimationGraphCurveHandle(keyframes, frame, channel, side, input) {
  const keys = Array.isArray(keyframes) ? keyframes.map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => Number(key.frame) === Number(frame));
  if (index < 0 || !CHANNEL_IDS.has(channel) || !['in', 'out'].includes(side)) {
    return { ok: false, reason: 'Select a valid key and graph channel before editing a curve handle.' };
  }
  const neighborIndex = side === 'out' ? index + 1 : index - 1;
  if (neighborIndex < 0 || neighborIndex >= keys.length) {
    return { ok: false, reason: `The selected key has no ${side === 'out' ? 'following' : 'previous'} segment.` };
  }
  const time = Number(input?.time), value = Number(input?.value);
  if (!Number.isFinite(time) || !Number.isFinite(value) || Math.abs(value) > GRAPH_VALUE_LIMIT) {
    return { ok: false, reason: 'Curve handles must contain finite, bounded frame and value coordinates.' };
  }
  const key = keys[index];
  const [minimum, maximum] = channelValueBounds(channel);
  const boundedValue = Math.max(minimum, Math.min(maximum, value));
  const handles = normalizeAnimationGraphCurveHandles(key.curveHandles);
  const channelHandles = { ...(handles[channel] || {}) };
  channelHandles[side] = { time: Math.max(MIN_HANDLE_TIME, Math.min(MAX_HANDLE_TIME, time)), value: boundedValue };
  handles[channel] = channelHandles;
  keys[index] = { ...key, curveHandles: handles };
  const segmentStart = side === 'out' ? index : index - 1;
  keys[segmentStart] = { ...keys[segmentStart], interpolation: 'BEZIER' };
  return { ok: true, keyframes: keys, frame: Number(frame), channel, side, handle: channelHandles[side] };
}

export function resetAnimationGraphCurveHandles(keyframes, frame, channel, side = 'both') {
  const keys = Array.isArray(keyframes) ? keyframes.map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => Number(key.frame) === Number(frame));
  if (index < 0 || !CHANNEL_IDS.has(channel) || !['in', 'out', 'both'].includes(side)) return { changed: false, keyframes: keys };
  const current = normalizeAnimationGraphCurveHandles(keys[index].curveHandles);
  const nextChannel = { ...(current[channel] || {}) };
  if (side === 'in' || side === 'both') delete nextChannel.in;
  if (side === 'out' || side === 'both') delete nextChannel.out;
  const nextHandles = { ...current };
  if (Object.keys(nextChannel).length) nextHandles[channel] = nextChannel;
  else delete nextHandles[channel];
  if (JSON.stringify(nextHandles) === JSON.stringify(current)) return { changed: false, keyframes: keys };
  if (Object.keys(nextHandles).length) keys[index] = { ...keys[index], curveHandles: nextHandles };
  else {
    const { curveHandles, ...rest } = keys[index];
    keys[index] = rest;
  }
  const affectedSegments = [];
  if ((side === 'out' || side === 'both') && index < keys.length - 1) affectedSegments.push(index);
  if ((side === 'in' || side === 'both') && index > 0) affectedSegments.push(index - 1);
  for (const segmentIndex of affectedSegments) keys[segmentIndex] = { ...keys[segmentIndex], interpolation: 'BEZIER' };
  return { changed: true, keyframes: keys, frame: Number(frame), channel, side };
}
