import { buildAnimationBakeFrames } from './AnimationBake.js';
import {
  getAnimationNLAMetaStripSceneFrame,
  getAnimationNLAMetaStripTimelineEndFrame,
  getAnimationNLAStripTimelineEndFrame
} from './AnimationNLA.js';

export const ANIMATION_EXPORT_LIMITS = Object.freeze({
  maxTargets: 16,
  maxFrames: 120,
  minFrame: 1,
  maxFrame: 1000
});

function asInteger(value, min, max, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(min, Math.min(max, Math.round(number))) : fallback;
}

function addFrame(set, value, startFrame, endFrame) {
  const frame = Number(value);
  if (!Number.isFinite(frame)) return;
  const rounded = Math.round(frame);
  if (rounded >= startFrame && rounded <= endFrame) set.add(rounded);
}

function addPlaybackEvents(set, keyframes, playback, startFrame, endFrame) {
  if (!Array.isArray(keyframes) || !keyframes.length) return;
  if (!playback) {
    for (const key of keyframes) addFrame(set, key.frame, startFrame, endFrame);
    return;
  }
  if (playback.enabled !== true) return;
  const first = Number(keyframes[0].frame), last = Number(keyframes.at(-1).frame);
  const duration = last - first + 1;
  if (!(duration > 0)) return;
  for (const key of keyframes) {
    if (playback.loop) {
      const minCycle = Math.floor(((startFrame - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) - 1;
      const maxCycle = Math.ceil(((endFrame - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) + 1;
      for (let cycle = minCycle; cycle <= maxCycle && cycle - minCycle < 1100; cycle++) {
        addFrame(set, playback.anchorFrame + (key.frame + cycle * duration - first - playback.offsetFrames) / playback.speed, startFrame, endFrame);
      }
    } else {
      addFrame(set, playback.anchorFrame + (key.frame - first - playback.offsetFrames) / playback.speed, startFrame, endFrame);
    }
  }
}

function addNlaTrackEvents(set, track, actions, startFrame, endFrame) {
  if (!track || track.muted === true || track.metaStrip?.muted === true) return;
  const metaActive = Boolean(track.metaStrip && !track.metaStrip.muted);
  const groupedIds = new Set(metaActive ? track.metaStrip.stripIds || [] : []);
  const mapChildFrame = (frame, stripId = null) => {
    const mapped = stripId && groupedIds.has(stripId)
      ? getAnimationNLAMetaStripSceneFrame(frame, track)
      : frame;
    addFrame(set, mapped, startFrame, endFrame);
  };

  if (metaActive) {
    addFrame(set, track.metaStrip.startFrame, startFrame, endFrame);
    addFrame(set, getAnimationNLAMetaStripTimelineEndFrame(track), startFrame, endFrame);
  }

  for (const transition of track.transitions || []) {
    if (transition.muted === true) continue;
    const grouped = groupedIds.has(transition.fromStripId) && groupedIds.has(transition.toStripId);
    const mapTransition = frame => {
      const mapped = grouped ? getAnimationNLAMetaStripSceneFrame(frame, track) : frame;
      addFrame(set, mapped, startFrame, endFrame);
    };
    mapTransition(transition.startFrame);
    mapTransition(transition.endFrame);
    mapTransition((Number(transition.startFrame) + Number(transition.endFrame)) / 2);
  }

  for (const strip of track.strips || []) {
    if (strip.muted === true || Number(strip.influence) <= 0) continue;
    const grouped = groupedIds.has(strip.id);
    if (track.metaStrip && !metaActive && grouped) continue;
    const map = frame => mapChildFrame(frame, grouped ? strip.id : null);
    const stripStart = Number(strip.startFrame);
    const stripEnd = getAnimationNLAStripTimelineEndFrame(strip);
    map(stripStart);
    map(stripEnd);
    const fadeIn = Math.max(0, Number(strip.blendInFrames) || 0);
    const fadeOut = Math.max(0, Number(strip.blendOutFrames) || 0);
    if (fadeIn > 0) map(stripStart + fadeIn);
    if (fadeOut > 0) map(stripEnd - fadeOut);
    for (const keys of Object.values(strip.channelInfluenceCurves || {})) {
      for (const key of Array.isArray(keys) ? keys : []) map(key.frame);
    }

    const action = actions.find(item => item.id === strip.actionId);
    if (!action?.keyframes?.length) continue;
    const actionStart = Number(strip.actionStartFrame);
    const actionEnd = Number(strip.actionEndFrame);
    const span = Math.max(1, actionEnd - actionStart);
    const scale = Math.max(0.1, Number(strip.scale) || 1);
    const repeat = Math.max(1, Math.round(Number(strip.repeat) || 1));
    for (let cycle = 0; cycle < repeat; cycle++) {
      map(stripStart + cycle * span * scale);
      for (const key of action.keyframes) {
        const actionFrame = Number(key.frame);
        if (actionFrame < actionStart || actionFrame > actionEnd) continue;
        const offset = strip.reverse ? actionEnd - actionFrame : actionFrame - actionStart;
        map(stripStart + (cycle * span + offset) * scale);
      }
    }
  }
}

function isVisibleExportTarget(object) {
  for (let node = object; node; node = node.parent) {
    if (node.visible === false) return false;
  }
  return true;
}

/** Visible direct animation targets plus constrained and property-driver dependents. */
export function collectAnimationExportTargets(document) {
  const targets = [];
  const candidates = [...(document.objects || []), ...(document.cameras || []), ...(document.lights || [])];
  const records = new Map();
  const animatedTransformIds = new Set();
  for (const object of candidates) {
    if (!isVisibleExportTarget(object)) continue;
    const transformKeys = document.getTransformKeyframes(object);
    const transformPlayback = transformKeys.length ? document.getAnimationActionPlayback(object) : null;
    const nlaTracks = document.getAnimationNLATracks(object);
    const activeTransformNla = nlaTracks.some(track => track.kind === 'transform' && track.muted !== true &&
      track.metaStrip?.muted !== true && track.strips.some(strip => strip.muted !== true && Number(strip.influence) > 0));
    const transformActive = transformKeys.length > 0 && (!transformPlayback || transformPlayback.enabled === true);
    const materialTracks = document.objects.includes(object) ? document.getMaterialAnimationTracks(object) : [];
    const activeMaterialSlots = new Set();
    for (const track of materialTracks) {
      const playback = document.getAnimationActionPlayback(object, { slotIndex: track.slotIndex });
      if (!playback || playback.enabled === true) activeMaterialSlots.add(track.slotIndex);
    }
    for (const track of nlaTracks) {
      if (track.kind !== 'material' || track.muted === true || track.metaStrip?.muted === true) continue;
      if (track.strips.some(strip => strip.muted !== true && Number(strip.influence) > 0)) activeMaterialSlots.add(track.slotIndex);
    }
    const objectId = document.getPropertyDriverSourceId?.(object) || document.getConstraintObjectId?.(object) ||
      object.userData?.bl3ndConstraintObjectId || object.userData?.bl3ndCameraId || object.userData?.bl3ndLightId || null;
    const constraints = document.getObjectConstraints?.(object) || object.userData?.bl3ndObjectConstraints || [];
    const drivers = document.getObjectPropertyDrivers?.(object) || object.userData?.bl3ndPropertyDrivers || [];
    const record = {
      object, objectId, constraints, drivers,
      transform: transformActive || activeTransformNla,
      materialSlots: [...activeMaterialSlots].sort((a, b) => a - b)
    };
    records.set(object, record);
    if (record.transform && objectId) animatedTransformIds.add(objectId);
  }

  // Constraint and driver owners do not necessarily have authored keyframes.
  // Propagate active animation through every supported object dependency until
  // no additional transform/material target is affected.
  const animatedMaterialKeys = new Set();
  for (const record of records.values()) for (const slotIndex of record.materialSlots) animatedMaterialKeys.add(`${record.objectId}:${slotIndex}`);
  const transformProperties = new Set(['location_x', 'location_y', 'location_z', 'rotation_x', 'rotation_y', 'rotation_z', 'scale_x', 'scale_y', 'scale_z']);
  let changed = true;
  while (changed) {
    changed = false;
    for (const record of records.values()) {
      if (!record.objectId) continue;
      if (!record.transform) {
        const constrained = record.constraints.some(constraint => constraint?.enabled !== false && Number(constraint?.influence ?? 1) > 0 &&
          animatedTransformIds.has(String(constraint?.targetObjectId || '')));
        if (constrained) {
          record.transform = true;
          animatedTransformIds.add(record.objectId);
          changed = true;
        }
      }
      for (const driver of record.drivers) {
        if (driver?.enabled === false || Number(driver?.influence ?? 1) <= 0) continue;
        const sourceId = String(driver.sourceObjectId || '');
        const sourceAnimated = transformProperties.has(driver.sourceProperty)
          ? animatedTransformIds.has(sourceId)
          : animatedMaterialKeys.has(`${sourceId}:${Number(driver.sourceSlotIndex) || 0}`);
        if (!sourceAnimated) continue;
        if (transformProperties.has(driver.targetProperty)) {
          if (!record.transform) { record.transform = true; animatedTransformIds.add(record.objectId); changed = true; }
        } else {
          const slot = Math.max(0, Math.trunc(Number(driver.targetSlotIndex) || 0));
          if (!record.materialSlots.includes(slot)) {
            record.materialSlots.push(slot);
            record.materialSlots.sort((a, b) => a - b);
            animatedMaterialKeys.add(`${record.objectId}:${slot}`);
            changed = true;
          }
        }
      }
    }
  }

  for (const record of records.values()) {
    if (record.transform || record.materialSlots.length) {
      targets.push({ object: record.object, transform: record.transform, materialSlots: record.materialSlots });
    }
  }
  return targets;
}

/** Preserve direct keys, Action loop events, NLA strip/fade/transition events and channel influence keys. */
export function collectAnimationExportSourceFrames(document, targets, settings = {}) {
  const startFrame = asInteger(settings.startFrame, ANIMATION_EXPORT_LIMITS.minFrame, ANIMATION_EXPORT_LIMITS.maxFrame - 1, 1);
  const endFrame = asInteger(settings.endFrame, startFrame + 1, ANIMATION_EXPORT_LIMITS.maxFrame, Math.max(startFrame + 1, 120));
  const actions = document.getAnimationActions();
  const frames = new Set();
  for (const target of targets) {
    const object = target.object;
    const transformKeys = document.getTransformKeyframes(object);
    if (target.transform) {
      addPlaybackEvents(frames, transformKeys, transformKeys.length ? document.getAnimationActionPlayback(object) : null, startFrame, endFrame);
    }
    for (const slotIndex of target.materialSlots) {
      const track = document.getMaterialAnimationTracks(object).find(item => item.slotIndex === slotIndex);
      if (!track) continue;
      addPlaybackEvents(frames, track.keyframes, document.getAnimationActionPlayback(object, { slotIndex }), startFrame, endFrame);
    }
    for (const track of document.getAnimationNLATracks(object)) {
      if ((track.kind === 'transform' && target.transform) || (track.kind === 'material' && target.materialSlots.includes(track.slotIndex))) {
        addNlaTrackEvents(frames, track, actions, startFrame, endFrame);
      }
    }
    if (frames.size > ANIMATION_EXPORT_LIMITS.maxFrames) {
      return { ok: false, reason: `More than ${ANIMATION_EXPORT_LIMITS.maxFrames} authored animation events fall inside the export range. Shorten the range or simplify the source animation before exporting.` };
    }
  }
  return { ok: true, frames: [...frames].sort((a, b) => a - b), startFrame, endFrame };
}

export function buildAnimationExportSchedule(settings = {}, sourceFrames = []) {
  const startFrame = asInteger(settings.startFrame, ANIMATION_EXPORT_LIMITS.minFrame, ANIMATION_EXPORT_LIMITS.maxFrame - 1, 1);
  const endFrame = asInteger(settings.endFrame, startFrame + 1, ANIMATION_EXPORT_LIMITS.maxFrame, Math.max(startFrame + 1, 120));
  const schedule = buildAnimationBakeFrames({ startFrame, endFrame, sampleStep: settings.sampleStep ?? 4 }, sourceFrames);
  if (!schedule.ok) return { ...schedule, reason: String(schedule.reason || 'The animation export schedule is invalid.').replace(/baking/gi, 'animated export').replace(/keys per track/gi, 'samples') };
  if (schedule.frames.length > ANIMATION_EXPORT_LIMITS.maxFrames) {
    return { ok: false, reason: `Animated export is limited to ${ANIMATION_EXPORT_LIMITS.maxFrames} samples. Increase the sampling interval or shorten the frame range.` };
  }
  return { ...schedule, fps: asInteger(settings.fps, 1, 60, 24) };
}

function float32Bytes(values) {
  const bytes = new Uint8Array(values.length * 4);
  const view = new DataView(bytes.buffer);
  values.forEach((value, index) => view.setFloat32(index * 4, Number(value), true));
  return bytes;
}

function concatBytes(parts) {
  const length = parts.reduce((sum, part) => sum + part.length, 0);
  const output = new Uint8Array(length);
  let offset = 0;
  for (const part of parts) { output.set(part, offset); offset += part.length; }
  return output;
}

/** Add KHR_animation_pointer material channels to an existing glTF JSON document and binary buffer. */
export function appendAnimationPointerTracks(gltfInput, binaryInput, pointerTracks) {
  const gltf = structuredClone(gltfInput);
  const binary = binaryInput instanceof Uint8Array ? binaryInput : new Uint8Array(binaryInput || 0);
  const validTracks = (Array.isArray(pointerTracks) ? pointerTracks : []).filter(track => {
    const count = Math.floor(Number(track.times?.length));
    return typeof track.pointer === 'string' && track.pointer.startsWith('/materials/') && count >= 2 &&
      Number.isInteger(track.itemSize) && track.itemSize >= 1 && track.itemSize <= 4 &&
      track.values?.length === count * track.itemSize &&
      [...track.times, ...track.values].every(value => Number.isFinite(Number(value))) &&
      track.times.every((time, index) => index === 0 || Number(time) > Number(track.times[index - 1]));
  });
  if (!validTracks.length) return { gltf, binary, channelCount: 0 };

  gltf.buffers ||= [{ byteLength: binary.length }];
  if (!gltf.buffers.length) gltf.buffers.push({ byteLength: binary.length });
  gltf.bufferViews ||= [];
  gltf.accessors ||= [];
  gltf.animations ||= [];
  gltf.extensionsUsed ||= [];
  if (!gltf.extensionsUsed.includes('KHR_animation_pointer')) gltf.extensionsUsed.push('KHR_animation_pointer');

  const alignedLength = Math.ceil(binary.length / 4) * 4;
  const alignedBinary = new Uint8Array(alignedLength);
  alignedBinary.set(binary);
  const parts = [alignedBinary];
  let byteOffset = alignedLength;
  const materialAnimation = { name: 'Bl3nd Material Animation', samplers: [], channels: [] };
  for (const track of validTracks) {
    const timeBytes = float32Bytes(track.times);
    const valueBytes = float32Bytes(track.values);
    const timeViewIndex = gltf.bufferViews.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: timeBytes.length });
    parts.push(timeBytes); byteOffset += timeBytes.length;
    const timeAccessorIndex = gltf.accessors.length;
    gltf.accessors.push({ bufferView: timeViewIndex, componentType: 5126, count: track.times.length, type: 'SCALAR', min: [Math.min(...track.times)], max: [Math.max(...track.times)] });

    const valueViewIndex = gltf.bufferViews.length;
    gltf.bufferViews.push({ buffer: 0, byteOffset, byteLength: valueBytes.length });
    parts.push(valueBytes); byteOffset += valueBytes.length;
    const valueAccessorIndex = gltf.accessors.length;
    gltf.accessors.push({ bufferView: valueViewIndex, componentType: 5126, count: track.times.length, type: `VEC${track.itemSize}` === 'VEC1' ? 'SCALAR' : `VEC${track.itemSize}` });

    const samplerIndex = materialAnimation.samplers.length;
    materialAnimation.samplers.push({ input: timeAccessorIndex, output: valueAccessorIndex, interpolation: track.interpolation === 'STEP' ? 'STEP' : 'LINEAR' });
    materialAnimation.channels.push({ sampler: samplerIndex, target: { extensions: { KHR_animation_pointer: { pointer: track.pointer } } } });
  }
  gltf.animations.push(materialAnimation);
  gltf.buffers[0].byteLength = byteOffset;
  return { gltf, binary: concatBytes(parts), channelCount: materialAnimation.channels.length };
}

function readGlb(arrayBuffer) {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 20 || view.getUint32(0, true) !== 0x46546c67 || view.getUint32(4, true) !== 2) {
    throw new Error('The animation exporter returned an invalid GLB container.');
  }
  const chunks = [];
  for (let offset = 12; offset + 8 <= view.byteLength;) {
    const length = view.getUint32(offset, true), type = view.getUint32(offset + 4, true);
    const start = offset + 8, end = start + length;
    if (end > view.byteLength) throw new Error('The GLB contains a truncated chunk.');
    chunks.push({ type, bytes: new Uint8Array(arrayBuffer.slice(start, end)) });
    offset = end;
  }
  const jsonChunk = chunks.find(chunk => chunk.type === 0x4e4f534a);
  const binaryChunk = chunks.find(chunk => chunk.type === 0x004e4942);
  if (!jsonChunk) throw new Error('The GLB JSON chunk is missing.');
  const jsonText = new TextDecoder().decode(jsonChunk.bytes).replace(/[\u0000\u0020]+$/g, '');
  return { json: JSON.parse(jsonText), binary: binaryChunk?.bytes || new Uint8Array(), chunks };
}

function writeU32(view, offset, value) { view.setUint32(offset, value, true); }

export function appendAnimationPointerTracksToGlb(arrayBuffer, pointerTracks) {
  const parsed = readGlb(arrayBuffer);
  const originalByteLength = Number(parsed.json.buffers?.[0]?.byteLength ?? parsed.binary.length);
  const sourceBinary = parsed.binary.slice(0, Math.min(parsed.binary.length, originalByteLength));
  const appended = appendAnimationPointerTracks(parsed.json, sourceBinary, pointerTracks);
  if (!appended.channelCount) return { arrayBuffer, channelCount: 0 };
  const jsonBytesRaw = new TextEncoder().encode(JSON.stringify(appended.gltf));
  const jsonPadding = (4 - (jsonBytesRaw.length % 4)) % 4;
  const jsonBytes = new Uint8Array(jsonBytesRaw.length + jsonPadding);
  jsonBytes.fill(0x20); jsonBytes.set(jsonBytesRaw);
  const binaryPadding = (4 - (appended.binary.length % 4)) % 4;
  const binaryBytes = new Uint8Array(appended.binary.length + binaryPadding);
  binaryBytes.set(appended.binary);

  const otherChunks = parsed.chunks.filter(chunk => chunk.type !== 0x4e4f534a && chunk.type !== 0x004e4942);
  const chunks = [{ type: 0x4e4f534a, bytes: jsonBytes }, { type: 0x004e4942, bytes: binaryBytes }, ...otherChunks];
  const totalLength = 12 + chunks.reduce((sum, chunk) => sum + 8 + chunk.bytes.length, 0);
  const output = new ArrayBuffer(totalLength);
  const view = new DataView(output);
  writeU32(view, 0, 0x46546c67); writeU32(view, 4, 2); writeU32(view, 8, totalLength);
  let offset = 12;
  for (const chunk of chunks) {
    writeU32(view, offset, chunk.bytes.length); writeU32(view, offset + 4, chunk.type);
    new Uint8Array(output, offset + 8, chunk.bytes.length).set(chunk.bytes);
    offset += 8 + chunk.bytes.length;
  }
  return { arrayBuffer: output, channelCount: appended.channelCount };
}
