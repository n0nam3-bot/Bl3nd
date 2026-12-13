import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
import {
  ANIMATION_EXPORT_LIMITS,
  appendAnimationPointerTracks,
  appendAnimationPointerTracksToGlb,
  buildAnimationExportSchedule,
  collectAnimationExportSourceFrames,
  collectAnimationExportTargets
} from '../src/core/AnimationExport.js';

function makeGlb(json, binary = new Uint8Array()) {
  const jsonBytesRaw = new TextEncoder().encode(JSON.stringify(json));
  const jsonPadding = (4 - jsonBytesRaw.length % 4) % 4;
  const jsonBytes = new Uint8Array(jsonBytesRaw.length + jsonPadding);
  jsonBytes.fill(0x20); jsonBytes.set(jsonBytesRaw);
  const binaryPadding = (4 - binary.length % 4) % 4;
  const binaryBytes = new Uint8Array(binary.length + binaryPadding);
  binaryBytes.set(binary);
  const length = 12 + 8 + jsonBytes.length + 8 + binaryBytes.length;
  const buffer = new ArrayBuffer(length), view = new DataView(buffer);
  view.setUint32(0, 0x46546c67, true); view.setUint32(4, 2, true); view.setUint32(8, length, true);
  view.setUint32(12, jsonBytes.length, true); view.setUint32(16, 0x4e4f534a, true);
  new Uint8Array(buffer, 20, jsonBytes.length).set(jsonBytes);
  const binaryOffset = 20 + jsonBytes.length;
  view.setUint32(binaryOffset, binaryBytes.length, true); view.setUint32(binaryOffset + 4, 0x004e4942, true);
  new Uint8Array(buffer, binaryOffset + 8, binaryBytes.length).set(binaryBytes);
  return buffer;
}

function readGlb(buffer) {
  const view = new DataView(buffer);
  const jsonLength = view.getUint32(12, true);
  const json = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, jsonLength)).trim());
  const binaryOffset = 20 + jsonLength;
  const binaryLength = view.getUint32(binaryOffset, true);
  return { json, binaryLength, totalLength: view.byteLength, declaredLength: view.getUint32(8, true) };
}

test('animation export schedule preserves source events and stays within the 120-sample budget', () => {
  const result = buildAnimationExportSchedule({ startFrame: 1, endFrame: 240, fps: 24, sampleStep: 4 }, [17, 38, 99, 182]);
  assert.equal(result.ok, true);
  assert.ok(result.frames.length <= ANIMATION_EXPORT_LIMITS.maxFrames);
  for (const frame of [1, 17, 38, 99, 182, 240]) assert.ok(result.frames.includes(frame));
  assert.equal(result.frames[0], 1);
  assert.equal(result.frames.at(-1), 240);
});

test('animation export refuses authored event sets larger than the bounded schedule', () => {
  const result = buildAnimationExportSchedule({ startFrame: 1, endFrame: 1000, sampleStep: 24 }, Array.from({ length: 121 }, (_, index) => index + 1));
  assert.equal(result.ok, false);
  assert.match(result.reason, /120 keys per track|120/);
});

test('export target discovery includes enabled transforms, material keys and active NLA lanes', () => {
  const mesh = { name: 'Animated Mesh' };
  const camera = { name: 'Camera' };
  const doc = {
    objects: [mesh], cameras: [camera], lights: [],
    getTransformKeyframes: object => object === mesh ? [{ frame: 1 }, { frame: 12 }] : [{ frame: 1 }],
    getAnimationActionPlayback: () => null,
    getAnimationNLATracks: object => object === camera ? [{ kind: 'transform', muted: false, strips: [{ muted: false, influence: 1 }] }] : [],
    getMaterialAnimationTracks: object => object === mesh ? [{ slotIndex: 1, keyframes: [{ frame: 1 }] }] : []
  };
  const result = collectAnimationExportTargets(doc);
  assert.equal(result.length, 2);
  assert.equal(result[0].transform, true);
  assert.deepEqual(result[0].materialSlots, [1]);
  assert.equal(result[1].transform, true);
});

test('animated export includes constrained dependents and nested constrained chains', () => {
  const source = { userData: { bl3ndConstraintObjectId: 'object-source' } };
  const middle = { userData: { bl3ndConstraintObjectId: 'object-middle', bl3ndObjectConstraints: [{ enabled: true, influence: 1, targetObjectId: 'object-source' }] } };
  const end = { userData: { bl3ndConstraintObjectId: 'object-end', bl3ndObjectConstraints: [{ enabled: true, influence: 0.75, targetObjectId: 'object-middle' }] } };
  const doc = {
    objects: [source, middle, end], cameras: [], lights: [],
    getConstraintObjectId: object => object.userData.bl3ndConstraintObjectId,
    getObjectConstraints: object => object.userData.bl3ndObjectConstraints || [],
    getTransformKeyframes: object => object === source ? [{ frame: 1 }, { frame: 12 }] : [],
    getAnimationActionPlayback: () => null,
    getAnimationNLATracks: () => [],
    getMaterialAnimationTracks: () => []
  };
  const result = collectAnimationExportTargets(doc);
  assert.deepEqual(result.map(item => item.object), [source, middle, end]);
  assert.deepEqual(result.map(item => item.transform), [true, true, true]);
});

test('animated export follows chained material-to-transform and transform-to-material property drivers', () => {
  const source = { userData: { bl3ndConstraintObjectId: 'object-source' } };
  const middle = { userData: { bl3ndConstraintObjectId: 'object-middle' } };
  const end = { userData: { bl3ndConstraintObjectId: 'object-end' } };
  const drivers = new Map([
    [source, []],
    [middle, [{ id: 'material-to-location', sourceObjectId: 'object-source', sourceProperty: 'roughness', sourceSlotIndex: 0, targetProperty: 'location_z', targetSlotIndex: 0, enabled: true, influence: 1 }]],
    [end, [{ id: 'location-to-material', sourceObjectId: 'object-middle', sourceProperty: 'location_z', sourceSlotIndex: 0, targetProperty: 'metalness', targetSlotIndex: 1, enabled: true, influence: 0.5 }]]
  ]);
  const doc = {
    objects: [source, middle, end], cameras: [], lights: [],
    getConstraintObjectId: object => object.userData.bl3ndConstraintObjectId,
    getObjectConstraints: () => [],
    getObjectPropertyDrivers: object => drivers.get(object) || [],
    getTransformKeyframes: () => [],
    getAnimationActionPlayback: () => null,
    getAnimationNLATracks: () => [],
    getMaterialAnimationTracks: object => object === source ? [{ slotIndex: 0, keyframes: [{ frame: 1 }, { frame: 12 }] }] : []
  };
  const result = collectAnimationExportTargets(doc);
  assert.deepEqual(result.map(item => item.object), [source, middle, end]);
  assert.deepEqual(result.map(item => item.transform), [false, true, false]);
  assert.deepEqual(result.map(item => item.materialSlots), [[0], [], [1]]);
});

test('animated export includes camera and light transform sources driving mesh outputs', () => {
  const mesh = { userData: { bl3ndConstraintObjectId: 'object-driven' } };
  const camera = { userData: { bl3ndCameraId: 'camera-001' } };
  const light = { userData: { bl3ndLightId: 'light-001' } };
  const drivers = new Map([[mesh, [
    { sourceObjectId: 'camera-001', sourceProperty: 'location_x', targetProperty: 'location_y', enabled: true, influence: 1 },
    { sourceObjectId: 'light-001', sourceProperty: 'rotation_z', targetProperty: 'location_z', enabled: true, influence: 1 }
  ]]]);
  const doc = {
    objects: [mesh], cameras: [camera], lights: [light],
    getConstraintObjectId: object => object.userData?.bl3ndConstraintObjectId || null,
    getPropertyDriverSourceId: object => object.userData?.bl3ndConstraintObjectId || object.userData?.bl3ndCameraId || object.userData?.bl3ndLightId || null,
    getObjectConstraints: () => [],
    getObjectPropertyDrivers: object => drivers.get(object) || [],
    getTransformKeyframes: object => object === camera || object === light ? [{ frame: 1 }, { frame: 24 }] : [],
    getAnimationActionPlayback: () => null,
    getAnimationNLATracks: () => [],
    getMaterialAnimationTracks: () => []
  };
  const result = collectAnimationExportTargets(doc);
  assert.deepEqual(result.map(item => item.object), [mesh, camera, light]);
  assert.deepEqual(result.map(item => item.transform), [true, true, true]);
});

test('animated export target discovery excludes hidden objects and hidden parents', () => {
  const visible = { visible: true };
  const hidden = { visible: false };
  const childOfHidden = { visible: true, parent: hidden };
  const doc = {
    objects: [visible, hidden, childOfHidden], cameras: [], lights: [],
    getTransformKeyframes: () => [{ frame: 1 }, { frame: 12 }],
    getAnimationActionPlayback: () => null,
    getAnimationNLATracks: () => [],
    getMaterialAnimationTracks: () => []
  };
  const result = collectAnimationExportTargets(doc);
  assert.deepEqual(result.map(item => item.object), [visible]);
});

test('source event collection maps reusable Action keyframes through target playback and NLA strips', () => {
  const mesh = {};
  const doc = {
    objects: [mesh], cameras: [], lights: [],
    getAnimationActions: () => [{ id: 'action-a', keyframes: [{ frame: 1 }, { frame: 8 }] }],
    getTransformKeyframes: () => [{ frame: 1 }, { frame: 8 }],
    getAnimationActionPlayback: () => ({ enabled: true, anchorFrame: 10, speed: 1, offsetFrames: 0, loop: false }),
    getMaterialAnimationTracks: () => [],
    getAnimationNLATracks: () => [{
      kind: 'transform', muted: false, strips: [{ id: 'strip-a', actionId: 'action-a', startFrame: 30, actionStartFrame: 1, actionEndFrame: 8, scale: 2, repeat: 1, influence: 1, blendInFrames: 2, blendOutFrames: 3, reverse: false }],
      transitions: []
    }]
  };
  const target = { object: mesh, transform: true, materialSlots: [] };
  const result = collectAnimationExportSourceFrames(doc, [target], { startFrame: 1, endFrame: 80 });
  assert.equal(result.ok, true);
  for (const frame of [10, 17, 30, 32, 41, 44]) assert.ok(result.frames.includes(frame), `missing frame ${frame}`);
});

test('KHR_animation_pointer appends aligned accessors and material animation channels', () => {
  const gltf = { asset: { version: '2.0' }, buffers: [{ byteLength: 0 }], bufferViews: [], accessors: [], materials: [{}], animations: [] };
  const result = appendAnimationPointerTracks(gltf, new Uint8Array(), [
    { pointer: '/materials/0/pbrMetallicRoughness/baseColorFactor', itemSize: 4, times: [0, 1], values: [1, 0, 0, 1, 0, 1, 0, 1] },
    { pointer: '/materials/0/pbrMetallicRoughness/roughnessFactor', itemSize: 1, times: [0, 1], values: [0.2, 0.8] }
  ]);
  assert.equal(result.channelCount, 2);
  assert.ok(result.gltf.extensionsUsed.includes('KHR_animation_pointer'));
  assert.equal(result.gltf.animations[0].channels.length, 2);
  assert.equal(result.gltf.animations[0].channels[0].target.extensions.KHR_animation_pointer.pointer, '/materials/0/pbrMetallicRoughness/baseColorFactor');
  assert.equal(result.gltf.accessors[0].type, 'SCALAR');
  assert.equal(result.gltf.accessors[1].type, 'VEC4');
  assert.equal(result.gltf.accessors[3].type, 'SCALAR');
  assert.equal(result.gltf.buffers[0].byteLength, result.binary.length);
});

test('GLB append keeps container lengths, original binary and KHR pointer payload valid', () => {
  const initialBinary = new Uint8Array([1, 2, 3, 4]);
  const source = makeGlb({ asset: { version: '2.0' }, buffers: [{ byteLength: 4 }], bufferViews: [], accessors: [], materials: [{}], animations: [] }, initialBinary);
  const result = appendAnimationPointerTracksToGlb(source, [
    { pointer: '/materials/0/pbrMetallicRoughness/metallicFactor', itemSize: 1, times: [0, 1], values: [0, 1] }
  ]);
  const decoded = readGlb(result.arrayBuffer);
  assert.equal(result.channelCount, 1);
  assert.equal(decoded.declaredLength, decoded.totalLength);
  assert.ok(decoded.binaryLength >= initialBinary.length + 16);
  assert.ok(decoded.json.extensionsUsed.includes('KHR_animation_pointer'));
  assert.equal(decoded.json.buffers[0].byteLength, 20);
});

test('Meta Strip export events follow reverse and time scale while influence keys stay child-timed', () => {
  const mesh = {};
  const track = {
    id: 'track-transform', kind: 'transform', muted: false,
    metaStrip: { id: 'meta-a', name: 'Grouped', stripIds: ['strip-a'], startFrame: 50, scale: 2, reverse: true, muted: false },
    strips: [{
      id: 'strip-a', actionId: 'action-a', startFrame: 10, actionStartFrame: 1, actionEndFrame: 5,
      scale: 1, repeat: 1, influence: 1, blendInFrames: 1, blendOutFrames: 1, reverse: false,
      channelInfluenceCurves: { 'location.x': [{ frame: 12, value: 0.5 }] }
    }],
    transitions: []
  };
  const doc = {
    objects: [mesh], cameras: [], lights: [],
    getAnimationActions: () => [{ id: 'action-a', keyframes: [{ frame: 1 }, { frame: 5 }] }],
    getTransformKeyframes: () => [],
    getAnimationActionPlayback: () => null,
    getMaterialAnimationTracks: () => [],
    getAnimationNLATracks: () => [track]
  };
  const result = collectAnimationExportSourceFrames(doc, [{ object: mesh, transform: true, materialSlots: [] }], { startFrame: 1, endFrame: 100 });
  assert.equal(result.ok, true);
  for (const frame of [50, 52, 54, 56, 58]) assert.ok(result.frames.includes(frame), `missing mapped Meta Strip event ${frame}`);
});

test('animated export UI, ModelIO entry point, offline cache and nested Help are wired', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const modelIO = read('src/io/ModelIO.js');
  const worker = read('sw.js');
  assert.match(html, /id="animation-export-animated"/);
  assert.match(html, /id="animation-export-format"[\s\S]*?value="glb"[\s\S]*?value="gltf"/);
  assert.match(html, /id="animation-export-status"/);
  assert.match(html, /summary>Animation timeline and transform keyframes</);
  assert.match(html, /KHR_animation_pointer/);
  assert.match(main, /#animation-export-animated'\)\.addEventListener\('click'/);
  assert.match(main, /modelIO\.exportAnimatedFile\(\{ format, sampleStep:/);
  assert.match(modelIO, /async exportAnimatedFile\(\{ format = 'glb', sampleStep = 4 \} = \{\}\)/);
  assert.match(modelIO, /target\.object\.isRectAreaLight/);
  assert.ok(!modelIO.includes('sourceRoot.clone(true)'));
  assert.ok(!modelIO.includes('camera.clone(false)'));
  assert.match(modelIO, /appendAnimationPointerTracksToGlb/);
  assert.match(modelIO, /appendAnimationPointerTracks\(/);
  assert.match(modelIO, /restoreRuntimeState\(this\.document, originalState\)/);
  assert.match(modelIO, /trs: true/);
  assert.ok(modelIO.includes('const objects = [...new Set([...(document.objects || []),'));
  assert.match(modelIO, /finally \{ disposeAnimationExportClone\(root, materialMap\); \}/);
  assert.match(worker, /\.\/src\/core\/AnimationExport\.js/);
});


test('GLB animation buffer alignment pads an unaligned source before adding accessors', () => {
  const source = makeGlb({ asset: { version: '2.0' }, buffers: [{ byteLength: 5 }], bufferViews: [], accessors: [], materials: [{}], animations: [] }, new Uint8Array([1, 2, 3, 4, 5]));
  const result = appendAnimationPointerTracksToGlb(source, [
    { pointer: '/materials/0/pbrMetallicRoughness/roughnessFactor', itemSize: 1, times: [0, 1], values: [0.25, 0.75] }
  ]);
  const decoded = readGlb(result.arrayBuffer);
  assert.equal(decoded.json.bufferViews[0].byteOffset, 8);
  assert.equal(decoded.json.buffers[0].byteLength % 4, 0);
  assert.equal(decoded.declaredLength, decoded.totalLength);
});
