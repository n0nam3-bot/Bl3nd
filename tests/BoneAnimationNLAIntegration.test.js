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

test('NLA helper is in the service-worker shell and release markers agree on v0.1.323', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/BoneAnimationNLA\.js/);
  assert.match(worker, /0\.1\.323/);
  assert.match(html, /app-release" content="0\.1\.323"/);
  assert.match(html, /APP_RELEASE = '0\.1\.323'/);
  assert.equal(version.version, '0.1.323');
});
