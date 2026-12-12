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

const GRAPH_VIEW_VALUE_LIMIT = 1e7;
const GRAPH_VIEW_MIN_TIME_SPAN = 0.25;
const GRAPH_VIEW_MIN_VALUE_SPAN = 1e-5;

function graphFrameBounds(input = {}) {
  let min = Number(input.startFrame ?? input.minFrame ?? input.min ?? 1);
  let max = Number(input.endFrame ?? input.maxFrame ?? input.max ?? 1000);
  if (!Number.isFinite(min)) min = 1;
  if (!Number.isFinite(max)) max = 1000;
  if (max < min) [min, max] = [max, min];
  if (max - min < GRAPH_VIEW_MIN_TIME_SPAN) max = min + GRAPH_VIEW_MIN_TIME_SPAN;
  return { min, max };
}

function clampGraphNumber(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/** Normalize the transient Graph Editor range without touching animation key data. */
export function normalizeAnimationGraphView(view, frameBounds = {}) {
  const bounds = graphFrameBounds(frameBounds);
  const maxFrameSpan = bounds.max - bounds.min;
  const minFrameSpan = Math.min(GRAPH_VIEW_MIN_TIME_SPAN, maxFrameSpan);
  let frameMin = Number(view?.frameMin);
  let frameMax = Number(view?.frameMax);
  if (!Number.isFinite(frameMin) || !Number.isFinite(frameMax) || frameMax <= frameMin) {
    frameMin = bounds.min;
    frameMax = bounds.max;
  }
  const frameSpan = clampGraphNumber(frameMax - frameMin, minFrameSpan, maxFrameSpan);
  frameMin = clampGraphNumber(frameMin, bounds.min, bounds.max - frameSpan);
  frameMax = frameMin + frameSpan;

  let valueMin = Number(view?.valueMin);
  let valueMax = Number(view?.valueMax);
  if (!Number.isFinite(valueMin) || !Number.isFinite(valueMax)) {
    valueMin = 0;
    valueMax = 1;
  }
  if (valueMax < valueMin) [valueMin, valueMax] = [valueMax, valueMin];
  const center = clampGraphNumber((valueMin + valueMax) / 2, -GRAPH_VIEW_VALUE_LIMIT, GRAPH_VIEW_VALUE_LIMIT);
  let valueSpan = valueMax - valueMin;
  if (valueSpan < GRAPH_VIEW_MIN_VALUE_SPAN) valueSpan = GRAPH_VIEW_MIN_VALUE_SPAN;
  valueSpan = Math.min(valueSpan, GRAPH_VIEW_VALUE_LIMIT * 2);
  valueMin = clampGraphNumber(center - valueSpan / 2, -GRAPH_VIEW_VALUE_LIMIT, GRAPH_VIEW_VALUE_LIMIT - valueSpan);
  valueMax = valueMin + valueSpan;
  return { frameMin, frameMax, valueMin, valueMax };
}

/** Translate the visible time/value window. Time movement stays inside project frame bounds. */
export function panAnimationGraphView(view, offset = {}, frameBounds = {}) {
  const current = normalizeAnimationGraphView(view, frameBounds);
  const bounds = graphFrameBounds(frameBounds);
  const frameSpan = current.frameMax - current.frameMin;
  const valueSpan = current.valueMax - current.valueMin;
  const frameOffset = Number.isFinite(Number(offset.frames)) ? Number(offset.frames) : 0;
  const valueOffset = Number.isFinite(Number(offset.values)) ? Number(offset.values) : 0;
  const frameMin = clampGraphNumber(current.frameMin + frameOffset, bounds.min, bounds.max - frameSpan);
  const valueMin = clampGraphNumber(current.valueMin + valueOffset, -GRAPH_VIEW_VALUE_LIMIT, GRAPH_VIEW_VALUE_LIMIT - valueSpan);
  return normalizeAnimationGraphView({
    frameMin, frameMax: frameMin + frameSpan,
    valueMin, valueMax: valueMin + valueSpan
  }, bounds);
}

/** Zoom around a graph-space anchor so the point under the pointer stays stationary. */
export function zoomAnimationGraphView(view, anchor = {}, factors = {}, frameBounds = {}) {
  const current = normalizeAnimationGraphView(view, frameBounds);
  const bounds = graphFrameBounds(frameBounds);
  const frameSpan = current.frameMax - current.frameMin;
  const valueSpan = current.valueMax - current.valueMin;
  const frameAnchor = Number.isFinite(Number(anchor.frame))
    ? Number(anchor.frame) : (current.frameMin + current.frameMax) / 2;
  const valueAnchor = Number.isFinite(Number(anchor.value))
    ? Number(anchor.value) : (current.valueMin + current.valueMax) / 2;
  const timeFactor = clampGraphNumber(Number(factors.timeFactor) || 1, 0.05, 20);
  const valueFactor = clampGraphNumber(Number(factors.valueFactor) || 1, 0.05, 20);
  const zoomRange = (min, max, focus, factor, minSpan, maxSpan, lower, upper) => {
    const span = max - min;
    const nextSpan = clampGraphNumber(span * factor, minSpan, maxSpan);
    const focusRatio = clampGraphNumber((focus - min) / span, 0, 1);
    const nextMin = focus - focusRatio * nextSpan;
    const boundedMin = clampGraphNumber(nextMin, lower, upper - nextSpan);
    return [boundedMin, boundedMin + nextSpan];
  };
  const nextTime = zoomRange(
    current.frameMin, current.frameMax, frameAnchor, timeFactor,
    Math.min(GRAPH_VIEW_MIN_TIME_SPAN, bounds.max - bounds.min), bounds.max - bounds.min,
    bounds.min, bounds.max
  );
  const nextValues = zoomRange(
    current.valueMin, current.valueMax, valueAnchor, valueFactor,
    GRAPH_VIEW_MIN_VALUE_SPAN, GRAPH_VIEW_VALUE_LIMIT * 2,
    -GRAPH_VIEW_VALUE_LIMIT, GRAPH_VIEW_VALUE_LIMIT
  );
  return normalizeAnimationGraphView({
    frameMin: nextTime[0], frameMax: nextTime[1],
    valueMin: nextValues[0], valueMax: nextValues[1]
  }, bounds);
}

/** Fit visible curves and authored tangent handles into the graph with bounded padding. */
export function fitAnimationGraphView(keyframes, channels = [], frameBounds = {}) {
  const bounds = graphFrameBounds(frameBounds);
  const selectedChannels = [...new Set((Array.isArray(channels) ? channels : []).filter(channel => CHANNEL_IDS.has(channel)))];
  const frames = [];
  const values = [];
  for (const channel of selectedChannels) {
    const keys = getAnimationGraphChannelKeys(keyframes, channel);
    for (const key of keys) {
      frames.push(key.frame);
      values.push(key.value);
    }
    for (let index = 0; index < keys.length - 1; index++) {
      const segment = getAnimationGraphSegmentHandles(keyframes, index, channel);
      if (!segment) continue;
      const span = segment.end.frame - segment.start.frame;
      frames.push(segment.start.frame + span * segment.out.time);
      frames.push(segment.end.frame - span * segment.in.time);
      values.push(segment.out.value, segment.in.value);
    }
  }
  if (!frames.length || !values.length) {
    return normalizeAnimationGraphView({
      frameMin: bounds.min, frameMax: bounds.max, valueMin: 0, valueMax: 1
    }, bounds);
  }
  let frameMin = Math.min(...frames);
  let frameMax = Math.max(...frames);
  const framePadding = Math.max(1, (frameMax - frameMin) * 0.08);
  frameMin = Math.max(bounds.min, frameMin - framePadding);
  frameMax = Math.min(bounds.max, frameMax + framePadding);
  if (frameMax - frameMin < Math.min(GRAPH_VIEW_MIN_TIME_SPAN, bounds.max - bounds.min)) {
    const midpoint = (frameMin + frameMax) / 2;
    const half = Math.min(GRAPH_VIEW_MIN_TIME_SPAN, bounds.max - bounds.min) / 2;
    frameMin = Math.max(bounds.min, midpoint - half);
    frameMax = Math.min(bounds.max, frameMin + half * 2);
    frameMin = Math.max(bounds.min, frameMax - half * 2);
  }
  let valueMin = Math.min(...values);
  let valueMax = Math.max(...values);
  const valueSpan = valueMax - valueMin;
  const valuePadding = Math.max(0.001, valueSpan * 0.12, Math.abs((valueMin + valueMax) / 2) * 0.02);
  valueMin -= valuePadding;
  valueMax += valuePadding;
  return normalizeAnimationGraphView({ frameMin, frameMax, valueMin, valueMax }, bounds);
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


const GRAPH_KEY_FRAME_MIN = 1;
const GRAPH_KEY_FRAME_MAX = 1000;

/** Select keyframe records whose visible channel markers fall inside a graph-space box. */
export function selectAnimationGraphKeysInBox(keyframes, channels = [], box = {}) {
  const selectedChannels = [...new Set((Array.isArray(channels) ? channels : []).filter(channel => CHANNEL_IDS.has(channel)))];
  const frameA = Number(box.frameMin), frameB = Number(box.frameMax);
  const valueA = Number(box.valueMin), valueB = Number(box.valueMax);
  if (!selectedChannels.length || ![frameA, frameB, valueA, valueB].every(Number.isFinite)) return [];
  const frameMin = Math.min(frameA, frameB), frameMax = Math.max(frameA, frameB);
  const valueMin = Math.min(valueA, valueB), valueMax = Math.max(valueA, valueB);
  const selected = new Set();
  for (const channel of selectedChannels) {
    for (const key of getAnimationGraphChannelKeys(keyframes, channel)) {
      if (key.frame >= frameMin && key.frame <= frameMax && key.value >= valueMin && key.value <= valueMax) {
        selected.add(key.frame);
      }
    }
  }
  return [...selected].sort((a, b) => a - b);
}

/** Move a bounded group of complete transform or material key records in time atomically. */
export function moveAnimationGraphKeyframes(keyframes, selectedFrames = [], frameDelta = 0, frameBounds = {}) {
  const current = Array.isArray(keyframes) ? keyframes : [];
  const minimum = Number.isFinite(Number(frameBounds.minFrame)) ? Math.round(Number(frameBounds.minFrame)) : GRAPH_KEY_FRAME_MIN;
  const maximum = Number.isFinite(Number(frameBounds.maxFrame)) ? Math.round(Number(frameBounds.maxFrame)) : GRAPH_KEY_FRAME_MAX;
  const delta = Number(frameDelta);
  const sources = [...new Set((Array.isArray(selectedFrames) ? selectedFrames : []).map(Number))].sort((a, b) => a - b);
  if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < GRAPH_KEY_FRAME_MIN || maximum > GRAPH_KEY_FRAME_MAX || maximum < minimum) {
    return { ok: false, reason: `Choose a valid graph frame range within ${GRAPH_KEY_FRAME_MIN}–${GRAPH_KEY_FRAME_MAX}.` };
  }
  if (!sources.length || sources.length > 120 || !sources.every(Number.isInteger)) {
    return { ok: false, reason: 'Select between one and 120 valid keyframes before moving them.' };
  }
  if (!Number.isInteger(delta) || delta === 0) {
    return { ok: false, reason: 'Move selected keys by a non-zero whole number of frames.' };
  }
  const sourceSet = new Set(sources);
  const existingFrames = new Set(current.map(key => Number(key?.frame)).filter(Number.isInteger));
  if (sources.some(frame => !existingFrames.has(frame))) {
    return { ok: false, reason: 'One or more selected keys no longer exist in this animation track.' };
  }
  const destinations = sources.map(frame => frame + delta);
  if (destinations.some(frame => frame < minimum || frame > maximum)) {
    return { ok: false, reason: `All moved keys must remain within frames ${minimum}–${maximum}.` };
  }
  const destinationSet = new Set(destinations);
  if (destinationSet.size !== destinations.length || destinations.some(frame => existingFrames.has(frame) && !sourceSet.has(frame))) {
    return { ok: false, reason: 'The move would overlap an unselected key. No keys were changed.' };
  }
  const movedKeyframes = current.map(key => sourceSet.has(Number(key.frame))
    ? { ...key, frame: Number(key.frame) + delta }
    : { ...key });
  movedKeyframes.sort((a, b) => Number(a.frame) - Number(b.frame));
  return { ok: true, keyframes: movedKeyframes, sourceFrames: sources, destinationFrames: destinations, frameDelta: delta };
}

function cloneAnimationGraphRecord(value) {
  if (Array.isArray(value)) return value.map(cloneAnimationGraphRecord);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, cloneAnimationGraphRecord(item)]));
  }
  return value;
}

function normalizeAnimationGraphSelectionGroups(groups) {
  if (!Array.isArray(groups) || groups.length < 1 || groups.length > 120) {
    return { ok: false, reason: 'Select between one and 120 animation tracks before using a cross-track operation.' };
  }
  const trackIds = new Set();
  const normalized = [];
  let totalSelected = 0;
  let family = null;
  for (const group of groups) {
    const trackId = String(group?.trackId ?? '').trim();
    const candidateFamily = String(group?.family ?? '').trim();
    if (!trackId || trackIds.has(trackId)) {
      return { ok: false, reason: 'Cross-track selection contains a missing or duplicate track.' };
    }
    if (!['transform', 'material'].includes(candidateFamily)) {
      return { ok: false, reason: 'Cross-track operations require a valid Transform or Material track.' };
    }
    if (family && family !== candidateFamily) {
      return { ok: false, reason: 'Transform keys and Material keys cannot be combined in one cross-track operation.' };
    }
    const rawFrames = Array.isArray(group?.frames) ? group.frames : [];
    const frames = rawFrames.map(Number).sort((a, b) => a - b);
    if (!frames.length || frames.length > 120 || frames.some((frame, index) => !Number.isInteger(frame) || frame < GRAPH_KEY_FRAME_MIN || frame > GRAPH_KEY_FRAME_MAX || (index > 0 && frame === frames[index - 1]))) {
      return { ok: false, reason: 'Each selected track must contain unique keyframes within frames 1–1000.' };
    }
    totalSelected += frames.length;
    if (totalSelected > 120) {
      return { ok: false, reason: 'Select no more than 120 keys across all tracks for one atomic operation.' };
    }
    trackIds.add(trackId);
    family ||= candidateFamily;
    normalized.push({ trackId, family: candidateFamily, keyframes: Array.isArray(group?.keyframes) ? group.keyframes : [], frames });
  }
  return { ok: true, groups: normalized, family, selectedCount: totalSelected };
}

/** Build all cross-track retime candidates before any scene track is changed. */
export function moveAnimationGraphKeyGroups(groups = [], frameDelta = 0, frameBounds = {}) {
  const normalized = normalizeAnimationGraphSelectionGroups(groups);
  if (!normalized.ok) return normalized;
  const delta = Number(frameDelta);
  if (!Number.isInteger(delta) || delta === 0) return { ok: false, reason: 'Move the selected keys by a non-zero whole number of frames.' };
  const results = [];
  for (const group of normalized.groups) {
    const result = moveAnimationGraphKeyframes(group.keyframes, group.frames, delta, frameBounds);
    if (!result.ok) return { ok: false, reason: `${group.trackId}: ${result.reason}` };
    results.push({ trackId: group.trackId, family: group.family, ...result });
  }
  return { ok: true, family: normalized.family, selectedCount: normalized.selectedCount, frameDelta: delta, groups: results };
}

/** Build all cross-track deletion candidates before any scene track is changed. */
export function deleteAnimationGraphKeyGroups(groups = []) {
  const normalized = normalizeAnimationGraphSelectionGroups(groups);
  if (!normalized.ok) return normalized;
  const results = [];
  for (const group of normalized.groups) {
    const result = deleteAnimationGraphKeyframes(group.keyframes, group.frames);
    if (!result.ok) return { ok: false, reason: `${group.trackId}: ${result.reason}` };
    results.push({ trackId: group.trackId, family: group.family, ...result });
  }
  return { ok: true, family: normalized.family, selectedCount: normalized.selectedCount, groups: results };
}

/** Duplicate complete selected key records on every compatible track with one shared time offset. */
export function duplicateAnimationGraphKeyGroups(groups = [], frameBounds = {}) {
  const normalized = normalizeAnimationGraphSelectionGroups(groups);
  if (!normalized.ok) return normalized;
  const minimum = Number.isFinite(Number(frameBounds.minFrame)) ? Math.round(Number(frameBounds.minFrame)) : GRAPH_KEY_FRAME_MIN;
  const maximum = Number.isFinite(Number(frameBounds.maxFrame)) ? Math.round(Number(frameBounds.maxFrame)) : GRAPH_KEY_FRAME_MAX;
  if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < GRAPH_KEY_FRAME_MIN || maximum > GRAPH_KEY_FRAME_MAX || maximum < minimum) {
    return { ok: false, reason: `Choose a valid graph frame range within ${GRAPH_KEY_FRAME_MIN}–${GRAPH_KEY_FRAME_MAX}.` };
  }

  const prepared = [];
  const allSelectedFrames = [];
  for (const group of normalized.groups) {
    const current = group.keyframes;
    if (!current.length || current.length > 120 || current.length + group.frames.length > 120) {
      return { ok: false, reason: `${group.trackId}: duplicating these keys would exceed the 120-key limit for this animation track.` };
    }
    const existingFrames = current.map(key => Number(key?.frame));
    const existingSet = new Set(existingFrames);
    if (existingFrames.some(frame => !Number.isInteger(frame) || frame < minimum || frame > maximum) || existingSet.size !== current.length) {
      return { ok: false, reason: `${group.trackId}: the animation track contains duplicate or invalid frame records.` };
    }
    if (group.frames.some(frame => !existingSet.has(frame))) {
      return { ok: false, reason: `${group.trackId}: one or more selected keys no longer exist in this animation track.` };
    }
    prepared.push({ ...group, existingSet });
    allSelectedFrames.push(...group.frames);
  }

  const first = Math.min(...allSelectedFrames);
  const last = Math.max(...allSelectedFrames);
  const adjacentSpan = last - first + 1;
  const fits = delta => prepared.every(group => {
    const destinations = group.frames.map(frame => frame + delta);
    return destinations.every(frame => frame >= minimum && frame <= maximum && !group.existingSet.has(frame)) &&
      new Set(destinations).size === destinations.length;
  });
  let frameDelta = null;
  for (let delta = Math.max(1, adjacentSpan); delta <= maximum - last; delta++) {
    if (fits(delta)) { frameDelta = delta; break; }
  }
  if (frameDelta === null) {
    for (let delta = -Math.max(1, adjacentSpan); delta >= minimum - first; delta--) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  if (frameDelta === null) {
    for (let delta = 1; delta < adjacentSpan && delta <= maximum - last; delta++) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  if (frameDelta === null) {
    for (let delta = -1; delta > -adjacentSpan && delta >= minimum - first; delta--) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  if (frameDelta === null) return { ok: false, reason: 'No shared free frame block can fit every selected track within frames 1–1000.' };

  const results = prepared.map(group => {
    const selected = new Set(group.frames);
    const duplicates = group.keyframes.filter(key => selected.has(Number(key.frame))).map(key => {
      const clone = cloneAnimationGraphRecord(key);
      clone.frame = Number(key.frame) + frameDelta;
      return clone;
    }).sort((a, b) => Number(a.frame) - Number(b.frame));
    return {
      trackId: group.trackId,
      family: group.family,
      keyframes: [...group.keyframes.map(key => cloneAnimationGraphRecord(key)), ...duplicates]
        .sort((a, b) => Number(a.frame) - Number(b.frame)),
      sourceFrames: [...group.frames],
      destinationFrames: duplicates.map(key => Number(key.frame)),
      duplicatedCount: duplicates.length
    };
  });
  return {
    ok: true,
    family: normalized.family,
    selectedCount: normalized.selectedCount,
    frameDelta,
    groups: results
  };
}

/** Transform compatible channel values across selected tracks using one shared, safely clamped delta. */
export function transformAnimationGraphKeyValueGroups(groups = [], channels = [], valueDelta = 0) {
  const normalized = normalizeAnimationGraphSelectionGroups(groups);
  if (!normalized.ok) return normalized;
  const selectedChannels = [...new Set((Array.isArray(channels) ? channels : []).map(String))];
  if (!selectedChannels.length || selectedChannels.length > 3 || selectedChannels.some(channel => !CHANNEL_IDS.has(channel))) {
    return { ok: false, reason: 'Choose one to three supported graph channels before changing key values.' };
  }
  const channelType = selectedChannels[0].startsWith('location.') || selectedChannels[0].startsWith('scale.') ? 'transform' : 'material';
  if (channelType !== normalized.family) {
    return { ok: false, reason: 'The selected graph channel family does not match the cross-track selection.' };
  }
  const channelGroup = getAnimationGraphChannelGroup(channelType, selectedChannels[0]);
  if (!channelGroup || selectedChannels.some(channel => getAnimationGraphChannelGroup(channelType, channel) !== channelGroup)) {
    return { ok: false, reason: 'Selected graph channels must share one compatible unit family.' };
  }
  const requested = Number(valueDelta);
  if (!Number.isFinite(requested) || Math.abs(requested) > GRAPH_VALUE_LIMIT || Math.abs(requested) < 1e-12) {
    return { ok: false, reason: 'The graph value movement must be finite, non-zero and within the supported numeric range.' };
  }

  const firstPass = [];
  for (const group of normalized.groups) {
    const result = transformAnimationGraphKeyframeValues(group.keyframes, group.frames, selectedChannels, requested);
    if (!result.ok) return { ok: false, reason: `${group.trackId}: ${result.reason}` };
    firstPass.push({ group, result });
  }
  const appliedDelta = requested > 0
    ? Math.min(...firstPass.map(item => item.result.valueDelta))
    : Math.max(...firstPass.map(item => item.result.valueDelta));
  if (!Number.isFinite(appliedDelta) || Math.abs(appliedDelta) < 1e-12) {
    return { ok: false, reason: 'The selected cross-track keys are already at the shared value limit for these channels.' };
  }

  const results = [];
  for (const { group } of firstPass) {
    const result = transformAnimationGraphKeyframeValues(group.keyframes, group.frames, selectedChannels, appliedDelta);
    if (!result.ok || Math.abs(result.valueDelta - appliedDelta) > 1e-10) {
      return { ok: false, reason: `${group.trackId}: the shared value adjustment cannot be applied consistently across every selected track.` };
    }
    results.push({ trackId: group.trackId, family: group.family, ...result });
  }
  return {
    ok: true,
    family: normalized.family,
    selectedCount: normalized.selectedCount,
    channels: selectedChannels,
    valueDelta: appliedDelta,
    requestedValueDelta: requested,
    groups: results
  };
}

/** Copy selected complete key records into a transient clipboard candidate. */
export function copyAnimationGraphKeyframes(keyframes, selectedFrames = []) {
  const current = Array.isArray(keyframes) ? keyframes : [];
  const sources = [...new Set((Array.isArray(selectedFrames) ? selectedFrames : []).map(Number))].sort((a, b) => a - b);
  if (!sources.length || sources.length > 120 || !sources.every(frame => Number.isInteger(frame) && frame >= GRAPH_KEY_FRAME_MIN && frame <= GRAPH_KEY_FRAME_MAX)) {
    return { ok: false, reason: 'Select between one and 120 valid graph keys before copying them.' };
  }
  if (!current.length || current.length > 120) {
    return { ok: false, reason: 'The source animation track is empty or exceeds its 120-key limit.' };
  }
  const existingFrames = current.map(key => Number(key?.frame));
  const existingSet = new Set(existingFrames);
  if (existingFrames.some(frame => !Number.isInteger(frame) || frame < GRAPH_KEY_FRAME_MIN || frame > GRAPH_KEY_FRAME_MAX) || existingSet.size !== current.length) {
    return { ok: false, reason: 'The source animation track contains duplicate or invalid frame records.' };
  }
  if (sources.some(frame => !existingSet.has(frame))) {
    return { ok: false, reason: 'One or more selected source keys no longer exist in this animation track.' };
  }
  const copied = current.filter(key => sources.includes(Number(key.frame)))
    .map(key => cloneAnimationGraphRecord(key)).sort((a, b) => Number(a.frame) - Number(b.frame));
  return {
    ok: true,
    keyframes: copied,
    sourceFrames: sources,
    firstSourceFrame: sources[0],
    copiedCount: copied.length
  };
}

/** Paste complete clipboard records at an anchor frame without overwriting destination keys. */
export function pasteAnimationGraphKeyframes(destinationKeyframes, clipboardKeyframes, anchorFrame = 1, frameBounds = {}) {
  const destination = Array.isArray(destinationKeyframes) ? destinationKeyframes : [];
  const source = Array.isArray(clipboardKeyframes) ? clipboardKeyframes : [];
  const minimum = Number.isFinite(Number(frameBounds.minFrame)) ? Math.round(Number(frameBounds.minFrame)) : GRAPH_KEY_FRAME_MIN;
  const maximum = Number.isFinite(Number(frameBounds.maxFrame)) ? Math.round(Number(frameBounds.maxFrame)) : GRAPH_KEY_FRAME_MAX;
  const anchor = Number(anchorFrame);
  if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < GRAPH_KEY_FRAME_MIN || maximum > GRAPH_KEY_FRAME_MAX || maximum < minimum) {
    return { ok: false, reason: `Choose a valid graph frame range within ${GRAPH_KEY_FRAME_MIN}–${GRAPH_KEY_FRAME_MAX}.` };
  }
  if (!Number.isInteger(anchor) || anchor < minimum || anchor > maximum) {
    return { ok: false, reason: `Choose a paste anchor within frames ${minimum}–${maximum}.` };
  }
  if (!source.length || source.length > 120 || source.some(key => !key || typeof key !== 'object')) {
    return { ok: false, reason: 'The graph clipboard is empty or exceeds its 120-key limit.' };
  }
  const sourceFrames = source.map(key => Number(key.frame));
  const sortedSourceFrames = [...sourceFrames].sort((a, b) => a - b);
  if (sourceFrames.some(frame => !Number.isInteger(frame) || frame < GRAPH_KEY_FRAME_MIN || frame > GRAPH_KEY_FRAME_MAX) ||
      new Set(sourceFrames).size !== sourceFrames.length) {
    return { ok: false, reason: 'The graph clipboard contains duplicate or invalid frame records.' };
  }
  if (destination.length > 120) return { ok: false, reason: 'The destination animation track exceeds its 120-key limit.' };
  const destinationFrames = destination.map(key => Number(key?.frame));
  const destinationSet = new Set(destinationFrames);
  if (destinationFrames.some(frame => !Number.isInteger(frame) || frame < minimum || frame > maximum) || destinationSet.size !== destination.length) {
    return { ok: false, reason: 'The destination animation track contains duplicate or invalid frame records.' };
  }
  if (destination.length + source.length > 120) {
    return { ok: false, reason: 'Pasting these keys would exceed the 120-key limit for the destination animation track.' };
  }
  const frameDelta = anchor - sortedSourceFrames[0];
  const pastedFrames = sortedSourceFrames.map(frame => frame + frameDelta);
  if (pastedFrames.some(frame => frame < minimum || frame > maximum)) {
    return { ok: false, reason: `All pasted keys must fit within frames ${minimum}–${maximum}.` };
  }
  if (pastedFrames.some(frame => destinationSet.has(frame))) {
    return { ok: false, reason: 'The paste would overwrite an existing destination key. Choose another playhead frame; no keys were changed.' };
  }
  const pasted = source.map(key => {
    const clone = cloneAnimationGraphRecord(key);
    clone.frame = Number(key.frame) + frameDelta;
    return clone;
  }).sort((a, b) => Number(a.frame) - Number(b.frame));
  const keyframes = [...destination.map(key => cloneAnimationGraphRecord(key)), ...pasted]
    .sort((a, b) => Number(a.frame) - Number(b.frame));
  return {
    ok: true,
    keyframes,
    sourceFrames: sortedSourceFrames,
    destinationFrames: pasted.map(key => key.frame),
    frameDelta,
    pastedCount: pasted.length
  };
}

/** Duplicate complete selected key records into the next free adjacent frame block. */
export function duplicateAnimationGraphKeyframes(keyframes, selectedFrames = [], frameBounds = {}) {
  const current = Array.isArray(keyframes) ? keyframes : [];
  const minimum = Number.isFinite(Number(frameBounds.minFrame)) ? Math.round(Number(frameBounds.minFrame)) : GRAPH_KEY_FRAME_MIN;
  const maximum = Number.isFinite(Number(frameBounds.maxFrame)) ? Math.round(Number(frameBounds.maxFrame)) : GRAPH_KEY_FRAME_MAX;
  const sources = [...new Set((Array.isArray(selectedFrames) ? selectedFrames : []).map(Number))].sort((a, b) => a - b);
  if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < GRAPH_KEY_FRAME_MIN || maximum > GRAPH_KEY_FRAME_MAX || maximum < minimum) {
    return { ok: false, reason: `Choose a valid graph frame range within ${GRAPH_KEY_FRAME_MIN}–${GRAPH_KEY_FRAME_MAX}.` };
  }
  if (!sources.length || sources.length > 120 || !sources.every(Number.isInteger)) {
    return { ok: false, reason: 'Select between one and 120 valid keyframes before duplicating them.' };
  }
  if (current.length + sources.length > 120) {
    return { ok: false, reason: 'Duplicating these keys would exceed the 120-key limit for this animation track.' };
  }
  const existingFrames = new Set(current.map(key => Number(key?.frame)).filter(Number.isInteger));
  if (existingFrames.size !== current.length) {
    return { ok: false, reason: 'This animation track contains duplicate or invalid frame records; no keys were changed.' };
  }
  if (sources.some(frame => !existingFrames.has(frame))) {
    return { ok: false, reason: 'One or more selected keys no longer exist in this animation track.' };
  }
  const first = sources[0];
  const last = sources.at(-1);
  const adjacentSpan = last - first + 1;
  const fits = delta => {
    const destinations = sources.map(frame => frame + delta);
    return destinations.every(frame => frame >= minimum && frame <= maximum && !existingFrames.has(frame));
  };
  let frameDelta = null;
  // Prefer the next free block after the selected time span, retaining every gap.
  for (let delta = adjacentSpan; delta <= maximum - last; delta++) {
    if (fits(delta)) { frameDelta = delta; break; }
  }
  // At the end of the project, use the nearest free block before the selection.
  if (frameDelta === null) {
    for (let delta = -adjacentSpan; delta >= minimum - first; delta--) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  // If neither adjacent block fits, allow the nearest unoccupied shift while
  // preserving the exact spacing between source frames.
  if (frameDelta === null) {
    for (let delta = 1; delta < adjacentSpan && delta <= maximum - last; delta++) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  if (frameDelta === null) {
    for (let delta = -1; delta > -adjacentSpan && delta >= minimum - first; delta--) {
      if (fits(delta)) { frameDelta = delta; break; }
    }
  }
  if (frameDelta === null) {
    return { ok: false, reason: 'No free frame block can fit this duplicate within frames 1–1000.' };
  }
  const sourceSet = new Set(sources);
  const duplicates = current.filter(key => sourceSet.has(Number(key.frame))).map(key => {
    const clone = cloneAnimationGraphRecord(key);
    clone.frame = Number(key.frame) + frameDelta;
    return clone;
  });
  const nextKeyframes = [...current.map(key => cloneAnimationGraphRecord(key)), ...duplicates]
    .sort((a, b) => Number(a.frame) - Number(b.frame));
  return {
    ok: true,
    keyframes: nextKeyframes,
    sourceFrames: sources,
    destinationFrames: duplicates.map(key => key.frame).sort((a, b) => a - b),
    frameDelta,
    duplicatedCount: duplicates.length
  };
}

/** Delete selected complete key records without changing the timing or metadata of survivors. */
export function deleteAnimationGraphKeyframes(keyframes, selectedFrames = []) {
  const current = Array.isArray(keyframes) ? keyframes : [];
  const sources = [...new Set((Array.isArray(selectedFrames) ? selectedFrames : []).map(Number))].sort((a, b) => a - b);
  if (!sources.length || sources.length > 120 || !sources.every(frame => Number.isInteger(frame) && frame >= GRAPH_KEY_FRAME_MIN && frame <= GRAPH_KEY_FRAME_MAX)) {
    return { ok: false, reason: 'Select between one and 120 valid graph keys before deleting them.' };
  }
  if (!current.length || current.length > 120) {
    return { ok: false, reason: 'The current animation track is empty or exceeds its 120-key limit; no keys were changed.' };
  }
  const existingFrames = current.map(key => Number(key?.frame));
  const existingSet = new Set(existingFrames);
  if (existingFrames.some(frame => !Number.isInteger(frame) || frame < GRAPH_KEY_FRAME_MIN || frame > GRAPH_KEY_FRAME_MAX) || existingSet.size !== current.length) {
    return { ok: false, reason: 'This animation track contains duplicate or invalid frame records; no keys were changed.' };
  }
  if (sources.some(frame => !existingSet.has(frame))) {
    return { ok: false, reason: 'One or more selected keys no longer exist in this animation track.' };
  }
  const sourceSet = new Set(sources);
  const retained = current
    .filter(key => !sourceSet.has(Number(key.frame)))
    .map(key => cloneAnimationGraphRecord(key))
    .sort((a, b) => Number(a.frame) - Number(b.frame));
  return {
    ok: true,
    keyframes: retained,
    deletedFrames: sources,
    remainingFrames: retained.map(key => Number(key.frame)),
    deletedCount: sources.length,
    remainingCount: retained.length
  };
}

function setAnimationGraphKeyValue(keyframe, channel, value) {
  if (channel.startsWith('location.') || channel.startsWith('scale.')) {
    const property = channel.startsWith('location.') ? 'position' : 'scale';
    const values = Array.isArray(keyframe[property]) ? [...keyframe[property]] : [];
    values[channelIndex(channel)] = value;
    keyframe[property] = values;
    return;
  }
  if (channel.startsWith('color.')) {
    const shift = channel.endsWith('.r') ? 16 : channel.endsWith('.g') ? 8 : 0;
    const current = Number(keyframe.color) >>> 0;
    keyframe.color = ((current & ~(255 << shift)) | ((Math.round(value) & 255) << shift)) >>> 0;
    return;
  }
  keyframe[channel] = value;
}

/** Apply one bounded value delta to selected records across compatible visible channels. */
export function transformAnimationGraphKeyframeValues(keyframes, selectedFrames = [], channels = [], valueDelta = 0) {
  const current = Array.isArray(keyframes) ? keyframes : [];
  const sources = [...new Set((Array.isArray(selectedFrames) ? selectedFrames : []).map(Number))].sort((a, b) => a - b);
  const selectedChannels = [...new Set((Array.isArray(channels) ? channels : []).map(String))];
  const requestedDelta = Number(valueDelta);
  if (!sources.length || sources.length > 120 || !sources.every(frame => Number.isInteger(frame) && frame >= GRAPH_KEY_FRAME_MIN && frame <= GRAPH_KEY_FRAME_MAX)) {
    return { ok: false, reason: 'Select between one and 120 valid graph keys before changing their values.' };
  }
  if (!current.length || current.length > 120) {
    return { ok: false, reason: 'The current animation track is empty or exceeds its 120-key limit; no values were changed.' };
  }
  if (!selectedChannels.length || selectedChannels.length > 3 || selectedChannels.some(channel => !CHANNEL_IDS.has(channel))) {
    return { ok: false, reason: 'Choose one to three supported graph channels before changing key values.' };
  }
  const channelType = selectedChannels[0].startsWith('location.') || selectedChannels[0].startsWith('scale.') ? 'transform' : 'material';
  const group = getAnimationGraphChannelGroup(channelType, selectedChannels[0]);
  if (!group || selectedChannels.some(channel => getAnimationGraphChannelGroup(channelType, channel) !== group)) {
    return { ok: false, reason: 'Selected graph channels must share one compatible unit family.' };
  }
  if (!Number.isFinite(requestedDelta) || Math.abs(requestedDelta) > GRAPH_VALUE_LIMIT) {
    return { ok: false, reason: 'The graph value movement must be finite and within the supported numeric range.' };
  }
  const existingFrames = current.map(key => Number(key?.frame));
  const existingSet = new Set(existingFrames);
  if (existingFrames.some(frame => !Number.isInteger(frame) || frame < GRAPH_KEY_FRAME_MIN || frame > GRAPH_KEY_FRAME_MAX) || existingSet.size !== current.length) {
    return { ok: false, reason: 'This animation track contains duplicate or invalid frame records; no values were changed.' };
  }
  if (sources.some(frame => !existingSet.has(frame))) {
    return { ok: false, reason: 'One or more selected keys no longer exist in this animation track.' };
  }

  const sourceSet = new Set(sources);
  let minimumDelta = -GRAPH_VALUE_LIMIT;
  let maximumDelta = GRAPH_VALUE_LIMIT;
  for (const key of current) {
    if (!sourceSet.has(Number(key.frame))) continue;
    for (const channel of selectedChannels) {
      const [minimum, maximum] = channelValueBounds(channel);
      if (channel.startsWith('color.') && (!Number.isInteger(Number(key.color)) || Number(key.color) < 0 || Number(key.color) > 0xffffff)) {
        return { ok: false, reason: `Frame ${key.frame} has an invalid packed Base Color value; no keys were changed.` };
      }
      const value = getAnimationGraphKeyValue(key, channel);
      if (!Number.isFinite(value) || value < minimum || value > maximum) {
        return { ok: false, reason: `Frame ${key.frame} has an invalid ${channel} value; no keys were changed.` };
      }
      minimumDelta = Math.max(minimumDelta, minimum - value);
      maximumDelta = Math.min(maximumDelta, maximum - value);
      const handles = key.curveHandles?.[channel];
      if (handles && typeof handles === 'object' && !Array.isArray(handles)) {
        for (const side of ['in', 'out']) {
          if (!Object.hasOwn(handles, side)) continue;
          const handleValue = Number(handles[side]?.value);
          if (!Number.isFinite(handleValue) || handleValue < minimum || handleValue > maximum) {
            return { ok: false, reason: `Frame ${key.frame} has an invalid ${channel} Bezier handle; no keys were changed.` };
          }
          minimumDelta = Math.max(minimumDelta, minimum - handleValue);
          maximumDelta = Math.min(maximumDelta, maximum - handleValue);
        }
      }
    }
  }
  const isIntegerChannel = selectedChannels.some(channel => channel.startsWith('color.'));
  const quantizedDelta = isIntegerChannel ? Math.round(requestedDelta) : requestedDelta;
  const appliedDelta = Math.max(minimumDelta, Math.min(maximumDelta, quantizedDelta));
  if (!Number.isFinite(appliedDelta) || Math.abs(appliedDelta) < 1e-12) {
    return { ok: false, reason: 'The selected keys are already at the shared value limit for these channels.' };
  }

  const nextKeyframes = current.map(key => {
    const clone = cloneAnimationGraphRecord(key);
    if (!sourceSet.has(Number(key.frame))) return clone;
    for (const channel of selectedChannels) {
      const currentValue = getAnimationGraphKeyValue(key, channel);
      setAnimationGraphKeyValue(clone, channel, currentValue + appliedDelta);
      const channelHandles = clone.curveHandles?.[channel];
      if (channelHandles && typeof channelHandles === 'object') {
        for (const side of ['in', 'out']) {
          if (channelHandles[side]) channelHandles[side] = {
            ...channelHandles[side], value: Number(channelHandles[side].value) + appliedDelta
          };
        }
      }
    }
    return clone;
  });
  return {
    ok: true,
    keyframes: nextKeyframes,
    sourceFrames: sources,
    channels: selectedChannels,
    valueDelta: appliedDelta,
    requestedValueDelta: quantizedDelta,
    changedCount: sources.length
  };
}

