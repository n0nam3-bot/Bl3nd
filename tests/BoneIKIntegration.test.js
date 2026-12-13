import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeArmatureRecord } from '../src/core/ArmatureRig.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

const baseArmature = {
  id: 'rig', name: 'Rig',
  bones: [
    { id: 'root', name: 'Root', head: [0, 0, 0], tail: [0, 1, 0] },
    { id: 'end', name: 'End', parentId: 'root', connected: true, head: [0, 1, 0], tail: [0, 2, 0] }
  ],
  ikConstraints: [{ id: 'ik-1', rootBoneId: 'root', endBoneId: 'end', target: [1, 1, 0], pole: [0, 0, 1], influence: 0.75, enabled: true }]
};

test('armature normalization persists only valid two-bone IK chains', () => {
  const normalized = normalizeArmatureRecord(baseArmature);
  assert.equal(normalized.ikConstraints.length, 1);
  assert.deepEqual(normalized.ikConstraints[0].target, [1, 1, 0]);
  assert.equal(normalizeArmatureRecord({ ...baseArmature, ikConstraints: [{ ...baseArmature.ikConstraints[0], endBoneId: 'root' }] }).ikConstraints.length, 0);
});

test('SceneDocument evaluates two-bone IK after authored bone keys and before CPU skinning', async () => {
  const scene = await read('../src/core/SceneDocument.js');
  assert.match(scene, /addArmatureTwoBoneIK\(/);
  assert.match(scene, /updateArmatureIKConstraint\(/);
  assert.match(scene, /removeArmatureIKConstraint\(/);
  assert.match(scene, /setActiveArmatureIKConstraint\(/);
  assert.match(scene, /applyArmatureIKConstraint\(/);
  const animation = scene.slice(scene.indexOf('  applyArmatureBoneAnimation('), scene.indexOf('  reparentArmatureBone('));
  assert.ok(animation.indexOf('applyArmatureIKConstraint') < animation.indexOf('applyArmatureSkinning'));
  assert.match(scene, /activeArmatureIKConstraintId: this\.activeArmatureIKConstraintId/);
  assert.match(scene, /this\.activeArmatureIKConstraintId = activeArmature\?\.ikConstraints/);
});

test('direct armature controls expose IK target, pole, influence, enabled state and CRUD commands', async () => {
  const [html, main, worker, version, handoff, browser] = await Promise.all([
    read('../index.html'), read('../src/main.js'), read('../sw.js'), read('../version.json'),
    read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md')
  ]);
  for (const id of ['armature-ik-select', 'armature-ik-add', 'armature-ik-remove', 'armature-ik-influence', 'armature-ik-enabled', 'armature-ik-apply', 'armature-ik-status']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(html, /data-armature-ik-target="x"/);
  assert.match(html, /data-armature-ik-pole="z"/);
  assert.match(html, /<summary>Armature rigs and bone hierarchy<\/summary>/);
  for (const command of ['armature.ik.select', 'armature.ik.add', 'armature.ik.update', 'armature.ik.remove']) assert.ok(main.includes(`'${command}'`));
  assert.match(worker, /\.\/src\/core\/BoneIK\.js/);
  assert.match(worker, /0\.1\.321/);
  assert.equal(JSON.parse(version).version, '0.1.321');
  assert.match(html, /app-release" content="0\.1\.321"/);
  assert.match(handoff, /v0\.1\.321/);
  assert.match(browser, /Two-Bone IK/);
});
