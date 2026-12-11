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

export const ANIMATION_GRAPH_HANDLE_MODES = Object.freeze(['FREE', 'ALIGNED', 'VECTOR', 'AUTO', 'AUTO_CLAMPED']);
const CHANNEL_IDS = new Set([...ANIMATION_GRAPH_CHANNELS.transform, ...ANIMATION_GRAPH_CHANNELS.material].map(item => item.id));
const GRAPH_VALUE_LIMIT = 1e7;
const MIN_HANDLE_TIME = 0.02;
const MAX_HANDLE_TIME = 0.5;
const HANDLE_MODE_SET = new Set(ANIMATION_GRAPH_HANDLE_MODES);

function channelValueBounds(channel) {
  if (channel.startsWith('color.')) return [0, 255];
  if (channel === 'roughness' || channel === 'metalness') return [0, 1];
  if (channel === 'detailStrength') return [0, 2];
  return [-GRAPH_VALUE_LIMIT, GRAPH_VALUE_LIMIT];
}

function boundedHandleTime(value) {
  return Math.max(MIN_HANDLE_TIME, Math.min(MAX_HANDLE_TIME, Number(value)));
}

export function normalizeAnimationGraphHandleMode(value, fallback = 'FREE') {
  const candidate = String(value ?? '').trim().toUpperCase();
  if (HANDLE_MODE_SET.has(candidate)) return candidate;
  if (fallback === null) return null;
  const safeFallback = String(fallback ?? 'FREE').trim().toUpperCase();
  return HANDLE_MODE_SET.has(safeFallback) ? safeFallback : 'FREE';
}

export function normalizeAnimationGraphHandleModes(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result = {};
  for (const channel of CHANNEL_IDS) {
    const source = input[channel];
    if (!source || typeof source !== 'object' || Array.isArray(source)) continue;
    const sides = {};
    for (const side of ['in', 'out']) {
      const value = String(source[side] ?? '').trim().toUpperCase();
      if (HANDLE_MODE_SET.has(value)) sides[side] = value;
    }
    if (Object.keys(sides).length) result[channel] = sides;
  }
  return result;
}

export function getAnimationGraphChannelDefinitions(trackType = 'transform') {
  return ANIMATION_GRAPH_CHANNELS[trackType === 'material' ? 'material' : 'transform'].map(item => ({ ...item }));
}

/** Return the semantic channel family used for compatible graph overlays. */
export function getAnimationGraphChannelGroup(trackType = 'transform', channel) {
  return ANIMATION_GRAPH_CHANNELS[trackType === 'material' ? 'material' : 'transform']
    .find(item => item.id === channel)?.group || null;
}

/** Resolve the channels that share the selected channel's unit family. */
export function getAnimationGraphChannelsInGroup(trackType = 'transform', channel) {
  const definitions = getAnimationGraphChannelDefinitions(trackType);
  const group = getAnimationGraphChannelGroup(trackType, channel);
  return group ? definitions.filter(item => item.group === group) : [];
}

/** Build one shared value range for every visible channel, including authored handles. */
export function getAnimationGraphOverlayValueRange(keyframes, channels = []) {
  const selected = [...new Set((Array.isArray(channels) ? channels : []).filter(channel => CHANNEL_IDS.has(channel)))];
  if (!selected.length) return { minValue: 0, maxValue: 1 };
  const definitions = [...ANIMATION_GRAPH_CHANNELS.transform, ...ANIMATION_GRAPH_CHANNELS.material]
    .filter(item => selected.includes(item.id));
  const samples = [];
  for (const channel of selected) {
    for (const key of getAnimationGraphChannelKeys(keyframes, channel)) samples.push(key.value);
    const channelKeys = getAnimationGraphChannelKeys(keyframes, channel);
    for (let index = 0; index < channelKeys.length - 1; index++) {
      const segment = getAnimationGraphSegmentHandles(keyframes, index, channel);
      if (segment) samples.push(segment.out.value, segment.in.value);
    }
  }
  const hasDynamicBounds = definitions.some(item => !Number.isFinite(item.min) || !Number.isFinite(item.max));
  let minValue = hasDynamicBounds ? Math.min(...samples) : Math.min(...definitions.map(item => item.min));
  let maxValue = hasDynamicBounds ? Math.max(...samples) : Math.max(...definitions.map(item => item.max));
  if (definitions.some(item => Number.isFinite(item.min))) minValue = Math.min(minValue, ...definitions.filter(item => Number.isFinite(item.min)).map(item => item.min));
  if (definitions.some(item => Number.isFinite(item.max))) maxValue = Math.max(maxValue, ...definitions.filter(item => Number.isFinite(item.max)).map(item => item.max));
  if (!Number.isFinite(minValue) || !Number.isFinite(maxValue)) { minValue = 0; maxValue = 1; }
  if (maxValue - minValue < 1e-5) {
    const pad = Math.max(0.5, Math.abs(maxValue) * 0.1);
    minValue -= pad;
    maxValue += pad;
  } else if (hasDynamicBounds) {
    const pad = Math.max((maxValue - minValue) * 0.12, 0.001);
    minValue -= pad;
    maxValue += pad;
  }
  return { minValue, maxValue };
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
      sides[side] = { time: boundedHandleTime(time), value: Math.max(minimum, Math.min(maximum, value)) };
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
    curveHandles: normalizeAnimationGraphCurveHandles(keyframe.curveHandles)[channel] || {},
    handleModes: normalizeAnimationGraphHandleModes(keyframe.handleModes)[channel] || {}
  })).filter(key => Number.isInteger(key.frame) && Number.isFinite(key.value) && key.frame >= 1 && key.frame <= 1000)
    .sort((a, b) => a.frame - b.frame);
}

function defaultHandle(start, end, side) {
  const time = 1 / 3;
  const delta = end.value - start.value;
  if (start.interpolation === 'BEZIER') return { time, value: side === 'out' ? start.value : end.value };
  return { time, value: side === 'out' ? start.value + delta / 3 : end.value - delta / 3 };
}

function vectorHandle(keys, index, channel, side) {
  const key = keys[index];
  const neighbor = keys[index + (side === 'out' ? 1 : -1)];
  if (!key || !neighbor) return null;
  return { time: 1 / 3, value: key.value + (neighbor.value - key.value) / 3 };
}

function automaticSlope(keys, index, clamped = false) {
  const previous = keys[index - 1];
  const current = keys[index];
  const next = keys[index + 1];
  if (!current) return 0;
  if (!previous && !next) return 0;
  if (!previous) return (next.value - current.value) / Math.max(1e-9, next.frame - current.frame);
  if (!next) return (current.value - previous.value) / Math.max(1e-9, current.frame - previous.frame);
  const previousSpan = Math.max(1e-9, current.frame - previous.frame);
  const nextSpan = Math.max(1e-9, next.frame - current.frame);
  const previousSlope = (current.value - previous.value) / previousSpan;
  const nextSlope = (next.value - current.value) / nextSpan;
  if (!clamped) return (next.value - previous.value) / (previousSpan + nextSpan);
  if (previousSlope === 0 || nextSlope === 0 || Math.sign(previousSlope) !== Math.sign(nextSlope)) return 0;
  const weightPrevious = 2 * nextSpan + previousSpan;
  const weightNext = nextSpan + 2 * previousSpan;
  const denominator = weightPrevious / previousSlope + weightNext / nextSlope;
  if (!Number.isFinite(denominator) || Math.abs(denominator) < 1e-12) return 0;
  const slope = (weightPrevious + weightNext) / denominator;
  return Math.sign(slope) * Math.min(Math.abs(slope), 3 * Math.min(Math.abs(previousSlope), Math.abs(nextSlope)));
}

function resolveSideHandle(keys, index, channel, side) {
  const key = keys[index];
  const neighbor = keys[index + (side === 'out' ? 1 : -1)];
  if (!key || !neighbor) return null;
  const mode = normalizeAnimationGraphHandleMode(key.handleModes?.[side]);
  const span = Math.abs(neighbor.frame - key.frame);
  if (mode === 'VECTOR') return vectorHandle(keys, index, channel, side);
  if (mode === 'AUTO' || mode === 'AUTO_CLAMPED') {
    const slope = automaticSlope(keys, index, mode === 'AUTO_CLAMPED');
    const direction = side === 'out' ? 1 : -1;
    const [minimum, maximum] = channelValueBounds(channel);
    return { time: 1 / 3, value: Math.max(minimum, Math.min(maximum, key.value + direction * slope * span / 3)) };
  }
  const stored = key.curveHandles?.[side];
  if (stored) return stored;
  return side === 'out' ? defaultHandle(key, neighbor, 'out') : defaultHandle(neighbor, key, 'in');
}

export function getAnimationGraphSegmentHandles(keyframes, startIndex, channel) {
  const keys = getAnimationGraphChannelKeys(keyframes, channel);
  const start = keys[startIndex], end = keys[startIndex + 1];
  if (!start || !end) return null;
  return {
    start: { frame: start.frame, value: start.value },
    end: { frame: end.frame, value: end.value },
    out: resolveSideHandle(keys, startIndex, channel, 'out'),
    in: resolveSideHandle(keys, startIndex + 1, channel, 'in'),
    customOut: Boolean(start.curveHandles.out),
    customIn: Boolean(end.curveHandles.in),
    outMode: normalizeAnimationGraphHandleMode(start.handleModes.out),
    inMode: normalizeAnimationGraphHandleMode(end.handleModes.in),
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
  const startIndex = upperIndex - 1;
  const start = keys[startIndex], end = keys[upperIndex];
  const span = end.frame - start.frame;
  if (span <= 0) return start.value;
  const hasCustomHandles = Boolean(start.curveHandles.out || end.curveHandles.in);
  const hasHandleModes = Boolean(start.handleModes.out || end.handleModes.in);
  if (start.interpolation === 'CONSTANT' && !hasCustomHandles && !hasHandleModes) return start.value;
  const custom = start.interpolation === 'BEZIER' && (hasCustomHandles || hasHandleModes);
  if (!custom) {
    const rawT = Math.max(0, Math.min(1, (target - start.frame) / span));
    const t = evaluateAnimationInterpolation(start.interpolation, rawT);
    return start.value + (end.value - start.value) * t;
  }
  const out = resolveSideHandle(keys, startIndex, channel, 'out');
  const incoming = resolveSideHandle(keys, upperIndex, channel, 'in');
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

function cloneModes(input) {
  return Object.fromEntries(Object.entries(normalizeAnimationGraphHandleModes(input)).map(([channel, sides]) => [channel, { ...sides }]));
}

function cloneHandles(input) {
  return Object.fromEntries(Object.entries(normalizeAnimationGraphCurveHandles(input)).map(([channel, sides]) => [channel, { ...sides }]));
}

function setKeyMetadata(keys, index, { curveHandles, handleModes } = {}) {
  const key = { ...keys[index] };
  if (curveHandles && Object.keys(curveHandles).length) key.curveHandles = curveHandles;
  else delete key.curveHandles;
  if (handleModes && Object.keys(handleModes).length) key.handleModes = handleModes;
  else delete key.handleModes;
  keys[index] = key;
}

/** Set a selected key/channel's handle policy for every adjacent segment. */
export function setAnimationGraphHandleMode(keyframes, frame, channel, modeInput) {
  const keys = Array.isArray(keyframes) ? keyframes.map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => Number(key.frame) === Number(frame));
  const mode = normalizeAnimationGraphHandleMode(modeInput, null);
  if (index < 0 || !CHANNEL_IDS.has(channel) || !mode) {
    return { ok: false, reason: 'Select a valid key, graph channel and handle mode before changing handle type.' };
  }
  const graphKeys = getAnimationGraphChannelKeys(keys, channel);
  const graphIndex = graphKeys.findIndex(key => key.frame === Number(frame));
  const graphKey = graphKeys[graphIndex];
  const hasIn = graphIndex > 0;
  const hasOut = graphIndex >= 0 && graphIndex < graphKeys.length - 1;
  if (!hasIn && !hasOut) return { ok: false, reason: 'The selected key has no adjacent curve segment.' };
  if ((!hasIn || graphKey.handleModes.in === mode) && (!hasOut || graphKey.handleModes.out === mode)) {
    return { ok: false, reason: 'The selected key already uses that handle mode.' };
  }

  const modes = cloneModes(keys[index].handleModes);
  const channelModes = { ...(modes[channel] || {}) };
  if (hasIn) channelModes.in = mode;
  if (hasOut) channelModes.out = mode;
  modes[channel] = channelModes;
  const handles = cloneHandles(keys[index].curveHandles);
  const channelHandles = { ...(handles[channel] || {}) };

  if (mode === 'ALIGNED') {
    const currentOut = hasOut ? resolveSideHandle(graphKeys, graphIndex, channel, 'out') : null;
    const currentIn = hasIn ? resolveSideHandle(graphKeys, graphIndex, channel, 'in') : null;
    const anchorValue = graphKey.value;
    let slope = 0;
    if (currentOut) {
      const nextSpan = graphKeys[graphIndex + 1].frame - graphKey.frame;
      slope = (currentOut.value - anchorValue) / Math.max(1e-9, currentOut.time * nextSpan);
    } else if (currentIn) {
      const previousSpan = graphKey.frame - graphKeys[graphIndex - 1].frame;
      slope = (anchorValue - currentIn.value) / Math.max(1e-9, currentIn.time * previousSpan);
    }
    if (hasOut) channelHandles.out = { ...currentOut };
    if (hasIn) {
      const previousSpan = graphKey.frame - graphKeys[graphIndex - 1].frame;
      channelHandles.in = { ...currentIn, value: anchorValue - slope * currentIn.time * previousSpan };
    }
  }

  handles[channel] = channelHandles;
  setKeyMetadata(keys, index, { curveHandles: handles, handleModes: modes });
  if (hasIn) {
    const previousIndex = keys.findIndex(key => Number(key.frame) === graphKeys[graphIndex - 1].frame);
    keys[previousIndex] = { ...keys[previousIndex], interpolation: 'BEZIER' };
  }
  if (hasOut) keys[index] = { ...keys[index], interpolation: 'BEZIER' };
  return { ok: true, changed: true, keyframes: keys, frame: Number(frame), channel, mode };
}

/** Update one key's incoming/outgoing handle. Aligned mode mirrors its tangent. */
export function setAnimationGraphCurveHandle(keyframes, frame, channel, side, input) {
  const keys = Array.isArray(keyframes) ? keyframes.map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => Number(key.frame) === Number(frame));
  if (index < 0 || !CHANNEL_IDS.has(channel) || !['in', 'out'].includes(side)) {
    return { ok: false, reason: 'Select a valid key and graph channel before editing a curve handle.' };
  }
  const neighborIndex = index + (side === 'out' ? 1 : -1);
  if (neighborIndex < 0 || neighborIndex >= keys.length) {
    return { ok: false, reason: `The selected key has no ${side === 'out' ? 'following' : 'previous'} segment.` };
  }
  const time = Number(input?.time), value = Number(input?.value);
  if (!Number.isFinite(time) || !Number.isFinite(value) || Math.abs(value) > GRAPH_VALUE_LIMIT) {
    return { ok: false, reason: 'Curve handles must contain finite, bounded frame and value coordinates.' };
  }
  const graphKeys = getAnimationGraphChannelKeys(keys, channel);
  const graphIndex = graphKeys.findIndex(key => key.frame === Number(frame));
  const graphKey = graphKeys[graphIndex];
  const [minimum, maximum] = channelValueBounds(channel);
  const nextHandle = { time: boundedHandleTime(time), value: Math.max(minimum, Math.min(maximum, value)) };
  const handles = cloneHandles(keys[index].curveHandles);
  const channelHandles = { ...(handles[channel] || {}) };
  channelHandles[side] = nextHandle;
  const modes = cloneModes(keys[index].handleModes);
  const channelModes = { ...(modes[channel] || {}) };
  const currentMode = normalizeAnimationGraphHandleMode(channelModes[side]);
  if (currentMode === 'ALIGNED') {
    const opposite = side === 'out' ? 'in' : 'out';
    const oppositeIndex = graphIndex + (opposite === 'out' ? 1 : -1);
    if (oppositeIndex >= 0 && oppositeIndex < graphKeys.length) {
      const oppositeHandle = resolveSideHandle(graphKeys, graphIndex, channel, opposite);
      const oppositeSpan = Math.abs(graphKeys[oppositeIndex].frame - graphKey.frame);
      const currentSpan = Math.abs(graphKeys[neighborIndex].frame - graphKey.frame);
      const slope = side === 'out'
        ? (nextHandle.value - graphKey.value) / Math.max(1e-9, nextHandle.time * currentSpan)
        : (graphKey.value - nextHandle.value) / Math.max(1e-9, nextHandle.time * currentSpan);
      const alignedValue = side === 'out'
        ? graphKey.value - slope * oppositeHandle.time * oppositeSpan
        : graphKey.value + slope * oppositeHandle.time * oppositeSpan;
      channelHandles[opposite] = {
        ...oppositeHandle,
        value: Math.max(minimum, Math.min(maximum, alignedValue))
      };
      channelModes[opposite] = 'ALIGNED';
    }
  } else {
    channelModes[side] = 'FREE';
  }
  modes[channel] = channelModes;
  handles[channel] = channelHandles;
  setKeyMetadata(keys, index, { curveHandles: handles, handleModes: modes });
  const segmentStart = side === 'out' ? index : neighborIndex;
  keys[segmentStart] = { ...keys[segmentStart], interpolation: 'BEZIER' };
  if (currentMode === 'ALIGNED' && channelHandles[side === 'out' ? 'in' : 'out']) {
    const oppositeStart = side === 'out' ? index - 1 : index;
    if (oppositeStart >= 0) keys[oppositeStart] = { ...keys[oppositeStart], interpolation: 'BEZIER' };
  }
  return { ok: true, keyframes: keys, frame: Number(frame), channel, side, handle: channelHandles[side], mode: channelModes[side] };
}

export function resetAnimationGraphCurveHandles(keyframes, frame, channel, side = 'both') {
  const keys = Array.isArray(keyframes) ? keyframes.map(key => ({ ...key })) : [];
  const index = keys.findIndex(key => Number(key.frame) === Number(frame));
  if (index < 0 || !CHANNEL_IDS.has(channel) || !['in', 'out', 'both'].includes(side)) return { changed: false, keyframes: keys };
  const currentHandles = cloneHandles(keys[index].curveHandles);
  const currentModes = cloneModes(keys[index].handleModes);
  const nextChannelHandles = { ...(currentHandles[channel] || {}) };
  const nextChannelModes = { ...(currentModes[channel] || {}) };
  if (side === 'in' || side === 'both') { delete nextChannelHandles.in; delete nextChannelModes.in; }
  if (side === 'out' || side === 'both') { delete nextChannelHandles.out; delete nextChannelModes.out; }
  const nextHandles = { ...currentHandles };
  const nextModes = { ...currentModes };
  if (Object.keys(nextChannelHandles).length) nextHandles[channel] = nextChannelHandles;
  else delete nextHandles[channel];
  if (Object.keys(nextChannelModes).length) nextModes[channel] = nextChannelModes;
  else delete nextModes[channel];
  if (JSON.stringify(nextHandles) === JSON.stringify(currentHandles) && JSON.stringify(nextModes) === JSON.stringify(currentModes)) {
    return { changed: false, keyframes: keys };
  }
  setKeyMetadata(keys, index, { curveHandles: nextHandles, handleModes: nextModes });
  const affectedSegments = [];
  if ((side === 'out' || side === 'both') && index < keys.length - 1) affectedSegments.push(index);
  if ((side === 'in' || side === 'both') && index > 0) affectedSegments.push(index - 1);
  for (const segmentIndex of affectedSegments) keys[segmentIndex] = { ...keys[segmentIndex], interpolation: 'BEZIER' };
  return { changed: true, keyframes: keys, frame: Number(frame), channel, side };
}
