import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeArmatureRecord } from '../src/core/ArmatureRig.js';
import { createBoneAnimationActionRecord, appendBoneAnimationNLAStrip } from '../src/core/BoneAnimationNLA.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');
const pose = x => ({ location: [x, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] });

function armatureWithActionAndStrip() {
  const source = {
    id: 'rig-main', name: 'Main Rig',
    bones: [{ id: 'root', name: 'Root', head: [0, 0, 0], tail: [0, 1, 0], keyframes: [
      { frame: 1, pose: pose(0) }, { frame: 10, pose: pose(2) }
    ] }]
  };
  const created = createBoneAnimationActionRecord(source, [], 'Walk');
  const strip = appendBoneAnimationNLAStrip([], created.actions, created.action.id, { startFrame: 20, repeat: 2, blendInFrames: 3 });
  return normalizeArmatureRecord({ ...source, boneActions: created.actions, boneNlaStrips: strip.strips });
}

test('Armature normalization persists reusable Bone Actions and only valid NLA references', () => {
  const normalized = armatureWithActionAndStrip();
  assert.equal(normalized.boneActions.length, 1);
  assert.equal(normalized.boneActions[0].tracks[0].boneId, 'root');
  assert.equal(normalized.boneNlaStrips.length, 1);
  const stale = normalizeArmatureRecord({
    ...normalized,
    boneActions: normalized.boneActions,
    boneNlaStrips: [...normalized.boneNlaStrips, { ...normalized.boneNlaStrips[0], id: 'bone-strip-2', actionId: 'missing-action' }]
  });
  assert.equal(stale.boneNlaStrips.length, 1);
});

test('SceneDocument owns Bone Action and NLA CRUD and persists via normalized armature snapshots', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /getArmatureBoneActions\(/);
  assert.match(scene, /createArmatureBoneAction\(/);
  assert.match(scene, /renameArmatureBoneAction\(/);
  assert.match(scene, /deleteArmatureBoneAction\(/);
  assert.match(scene, /appendArmatureBoneNLAStrip\(/);
  assert.match(scene, /updateArmatureBoneNLAStrip\(/);
  assert.match(scene, /removeArmatureBoneNLAStrip\(/);
  assert.match(scene, /hasArmatureBoneAnimationTrack\(/);
  assert.match(scene, /armatures: normalizeArmatureRecords\(this\.armatures\)/);
  assert.match(scene, /const pose = evaluateBoneAnimationNLA\(armature, bone\.id, value, basePose\)/);
  const evaluation = scene.slice(scene.indexOf('  applyArmatureBoneAnimation('), scene.indexOf('  reparentArmatureBone('));
  assert.ok(evaluation.indexOf('evaluateBoneAnimationNLA') < evaluation.indexOf('applyArmatureIKConstraint'));
  assert.ok(evaluation.indexOf('applyArmatureIKConstraint') < evaluation.indexOf('applyArmatureSkinning'));
  assert.match(scene, /getArmatureBoneAnimationTrackCount\(\)/);
  assert.match(scene, /boneNlaStrips/);
});

test('Bone Action and NLA controls have direct CommandBus and mobile/desktop UI access', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of [
    'armature-bone-action-select', 'armature-bone-action-name', 'armature-bone-action-create',
    'armature-bone-action-rename', 'armature-bone-action-delete', 'armature-bone-nla-strip-select',
    'armature-bone-nla-start', 'armature-bone-nla-scale', 'armature-bone-nla-repeat',
    'armature-bone-nla-influence', 'armature-bone-nla-blend-in', 'armature-bone-nla-blend-out',
    'armature-bone-nla-blend', 'armature-bone-nla-reverse', 'armature-bone-nla-muted',
    'armature-bone-nla-add', 'armature-bone-nla-update', 'armature-bone-nla-remove', 'armature-bone-nla-status'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  for (const command of [
    'armature.bone.action.create', 'armature.bone.action.rename', 'armature.bone.action.delete',
    'armature.bone.nla.add', 'armature.bone.nla.update', 'armature.bone.nla.remove'
  ]) assert.ok(main.includes(`'${command}'`), `missing ${command}`);
  assert.match(html, /BONE ACTIONS · REUSABLE POSE CLIPS/);
  assert.match(html, /BONE NLA · NON-DESTRUCTIVE STRIPS/);
  assert.match(html, /Original bone keys remain editable and are never overwritten by NLA playback/);
});

test('NLA helper is in the service-worker shell and release markers agree on v0.1.324', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/BoneAnimationNLA\.js/);
  assert.match(worker, /0\.1\.324/);
  assert.match(html, /app-release" content="0\.1\.324"/);
  assert.match(html, /APP_RELEASE = '0\.1\.324'/);
  assert.equal(version.version, '0.1.324');
});

test('Armature snapshots retain valid per-bone channel envelope keys and prune stale references', async () => {
  const { setBoneAnimationNLAEnvelopeKey } = await import('../src/core/BoneAnimationNLA.js');
  const rig = armatureWithActionAndStrip();
  const set = setBoneAnimationNLAEnvelopeKey(rig.boneNlaStrips, rig.boneActions, rig.boneNlaStrips[0].id, 'root', 'location.x', 20, 0.25, 'BEZIER');
  assert.equal(set.changed, true);
  const normalized = normalizeArmatureRecord({ ...rig, boneNlaStrips: set.strips });
  assert.equal(normalized.boneNlaStrips[0].channelEnvelopes.root['location.x'][0].value, 0.25);
  assert.equal(normalized.boneNlaStrips[0].channelEnvelopes.root['location.x'][0].interpolation, 'BEZIER');
  const stale = normalizeArmatureRecord({
    ...normalized,
    boneNlaStrips: [{ ...normalized.boneNlaStrips[0], channelEnvelopes: { missing: { 'location.x': [{ frame: 20, value: 0.2 }] }, root: { 'quaternion.w': [{ frame: 20, value: 0.2 }] } } }]
  });
  assert.deepEqual({ ...stale.boneNlaStrips[0].channelEnvelopes }, {});
});

test('SceneDocument exposes envelope CRUD as normal persistent armature-strip mutations', async () => {
  const scene = await read('src/core/SceneDocument.js');
  assert.match(scene, /setArmatureBoneNLAEnvelopeKey\(/);
  assert.match(scene, /removeArmatureBoneNLAEnvelopeKey\(/);
  assert.match(scene, /setBoneAnimationNLAEnvelopeKey\(/);
  assert.match(scene, /removeBoneAnimationNLAEnvelopeKey\(/);
  assert.match(scene, /replaceArmatureRecord\(\{ \.\.\.current, boneNlaStrips: result\.strips \}\)/);
  assert.match(scene, /evaluateBoneAnimationNLA\(armature, bone\.id, value, basePose\)/);
});

test('Bone NLA envelope controls are directly accessible for all nine bone transform channels', async () => {
  const [html, main, help] = await Promise.all([read('index.html'), read('src/main.js'), read('index.html')]);
  for (const id of [
    'armature-bone-nla-envelope-bone', 'armature-bone-nla-envelope-channel',
    'armature-bone-nla-envelope-frame', 'armature-bone-nla-envelope-value',
    'armature-bone-nla-envelope-interpolation', 'armature-bone-nla-envelope-key-set',
    'armature-bone-nla-envelope-key-remove', 'armature-bone-nla-envelope-status'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  for (const channel of ['location.x', 'location.y', 'location.z', 'rotation.x', 'rotation.y', 'rotation.z', 'scale.x', 'scale.y', 'scale.z']) {
    assert.ok(html.includes(`value="${channel}"`), `missing channel ${channel}`);
  }
  assert.match(main, /armature\.bone\.nla\.envelope_key\.set/);
  assert.match(main, /armature\.bone\.nla\.envelope_key\.remove/);
  assert.match(main, /getBoneAnimationNLAEnvelopeValue\(/);
  assert.match(main, /BONE_NLA_ENVELOPE_CHANNELS\.includes/);
  assert.match(help, /per-bone channel blend envelopes/);
});

test('Bone NLA envelope UI refresh retains strip-local curve keys and updates outgoing interpolation', async () => {
  const main = await read('src/main.js');
  assert.match(main, /const envelopeAction = actionRecords\.find\(item => item\.id === selectedStrip\?\.actionId\)/);
  assert.match(main, /const envelopeBoneOptions = envelopeAction\?\.tracks \|\| \[\]/);
  assert.match(main, /selectedStrip\?\.channelEnvelopes\?\.\[envelopeBoneId\]\?\.\[envelopeChannel\]/);
  assert.match(main, /setArmatureBoneNLAEnvelopeKey/);
  assert.match(main, /removeArmatureBoneNLAEnvelopeKey/);
  assert.match(main, /armature-bone-nla-envelope-interpolation/);
  assert.match(main, /key\.interpolation/);
});

test('Bone NLA strip getters detach nested channel envelope records and evaluation reuses cached normalized armature data', async () => {
  const scene = await read('src/core/SceneDocument.js');
  const nla = await read('src/core/BoneAnimationNLA.js');
  assert.match(scene, /channelEnvelopes: Object\.fromEntries\(Object\.entries\(strip\.channelEnvelopes \|\| \{\}\)/);
  assert.match(scene, /keys \|\| \[\]\)\.map\(key => \(\{ \.\.\.key \}\)\)/);
  assert.match(nla, /NORMALIZED_ARMATURE_NLA_CACHE = new WeakMap\(\)/);
  assert.match(nla, /cached\.actionsSource === armature\.boneActions/);
  assert.match(nla, /cached\.stripsSource === armature\.boneNlaStrips/);
});
