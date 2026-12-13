import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { normalizeArmatureRecord } from '../src/core/ArmatureRig.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

test('armature records retain normalized bone pose keyframes through the shared record sanitizer', () => {
  const armature = normalizeArmatureRecord({
    id: 'rig-one',
    name: 'Rig',
    bones: [{ id: 'root', name: 'Root', head: [0, 0, 0], tail: [0, 1, 0], keyframes: [
      { frame: 20, pose: { location: [2, 0, 0], rotation: [0, 0, 1], scale: [1, 1, 1] } },
      { frame: 10, pose: { location: [1, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1] } }
    ] }]
  });
  assert.deepEqual(armature.bones[0].keyframes.map(key => key.frame), [10, 20]);
});

test('SceneDocument evaluates bone tracks alongside object animation and counts them for playback', async () => {
  const source = await read('../src/core/SceneDocument.js');
  assert.match(source, /applyArmatureBoneAnimation\(value\)/);
  assert.match(source, /getArmatureBoneAnimationTrackCount\(\)/);
  assert.match(source, /BONE_ANIMATION_LIMITS\.maxTracksPerScene/);
  assert.match(source, /getAnimationTrackCount\(\) >= ANIMATION_MAX_TRACKS/);
  assert.match(source, /setArmatureBoneKeyframe\(/);
  assert.match(source, /removeArmatureBoneKeyframe\(/);
  assert.match(source, /this\.applyArmatureSkinning\(\)/);
});

test('bone key controls, Auto Key, help and offline shell are wired for v0.1.325', async () => {
  const [html, main, worker, version] = await Promise.all([
    read('../index.html'), read('../src/main.js'), read('../sw.js'), read('../version.json')
  ]);
  assert.match(html, /id="armature-bone-key-insert"/);
  assert.match(html, /id="armature-bone-key-remove"/);
  assert.match(html, /per-bone Location\/Rotation\/Scale pose keys/);
  assert.match(main, /armature\.bone\.key_insert/);
  assert.match(main, /armature\.bone\.key_remove/);
  assert.match(main, /autoKey: sceneDocument\.getAnimationSettings\(\)\.autoKey/);
  assert.match(worker, /\.\/src\/core\/BoneAnimation\.js/);
  assert.equal(JSON.parse(version).version, '0.1.325');
});
