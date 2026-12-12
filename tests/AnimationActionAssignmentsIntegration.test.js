import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

 test('Action assignment preflights the entire target group before committing independent target-owned copies', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /applyAnimationAction\(actionId, \{ object = this\.activeObject, objects = null, slotIndex = null \}/);
  assert.match(source, /const targets = \[\.\.\.new Set\(\(Array\.isArray\(objects\) \? objects : \[object\]\)\.filter\(Boolean\)\)\]/);
  assert.match(source, /for \(const target of targets\)/);
  assert.match(source, /this\.getAnimationTrackCount\(\) \+ plans\.length > ANIMATION_MAX_TRACKS/);
  assert.match(source, /this\.setAnimationActionPlayback\(plan\.object/);
  assert.match(source, /The destination already has transform keys/);
  assert.match(source, /already has keys\. Existing keys are never overwritten/);
  assert.match(source, /The Action assignment was rolled back/);
});

test('assigned playback is target-owned, bounded and independent for Transform and Material tracks', () => {
  const playback = read('src/core/AnimationActionPlayback.js');
  const source = read('src/core/SceneDocument.js');
  assert.match(playback, /minSpeed: 0\.1/);
  assert.match(playback, /maxSpeed: 4/);
  assert.match(playback, /minOffsetFrames: -999/);
  assert.match(playback, /loop/);
  assert.match(source, /bl3ndTransformActionPlayback/);
  assert.match(source, /bl3ndMaterialActionPlayback/);
  assert.match(source, /getAnimationActionPlaybackFrame\(value, playback, keyframes\)/);
  assert.match(source, /getAnimationActionPlaybackFrame\(value, playback, track\.keyframes\)/);
  assert.match(source, /setAnimationActionPlayback\(object, settings = \{\}/);
  assert.match(source, /delete object\.userData\.bl3ndTransformActionPlayback/);
  assert.match(source, /normalizeMaterialActionPlaybacks\(mesh\.userData\.bl3ndMaterialActionPlayback, materialTargets\(mesh\.material\)\.length, normalized\.map/);
});

test('Action playback settings persist through mesh/camera/light serialization and restore', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /transformActionPlayback: normalizeAnimationActionPlayback\(mesh\.userData\?\.bl3ndTransformActionPlayback\)/);
  assert.match(source, /materialActionPlayback: normalizeMaterialActionPlaybacks\(/);
  assert.match(source, /transformActionPlayback: this\.getAnimationActionPlayback\(camera\)/);
  assert.match(source, /transformActionPlayback: this\.getAnimationActionPlayback\(light\)/);
  assert.match(source, /restoredTransformActionPlayback = restoredTransformKeyframes\.length \? normalizeAnimationActionPlayback\(item\.transformActionPlayback\)/);
  assert.match(source, /restoredMaterialActionPlayback = normalizeMaterialActionPlaybacks\(item\.materialActionPlayback/);
  assert.match(source, /cameraRecord\?\.transformActionPlayback/);
  assert.match(source, /lightRecord\?\.transformActionPlayback/);
});

test('duplicate and Separate Selection preserve target-owned playback settings alongside copied tracks', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /duplicateTransformActionPlayback = normalizeAnimationActionPlayback/);
  assert.match(source, /duplicateMaterialActionPlayback = normalizeMaterialActionPlaybacks/);
  assert.match(source, /inheritedTransformActionPlayback = normalizeAnimationActionPlayback/);
  assert.match(source, /inheritedMaterialActionPlayback = normalizeMaterialActionPlaybacks/);
  assert.match(source, /delete object\.userData\.bl3ndTransformActionPlayback/);
  assert.match(source, /if \(playbacks\.length\) mesh\.userData\.bl3ndMaterialActionPlayback = playbacks/);
});

test('Animation UI exposes multi-target assignment and per-track playback controls through CommandBus', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of [
    'animation-action-apply', 'animation-action-playback-enabled', 'animation-action-playback-speed',
    'animation-action-playback-offset', 'animation-action-playback-loop', 'animation-action-playback-apply',
    'animation-action-playback-status'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  assert.match(html, /Assign to Selected Targets/);
  assert.match(html, /option value="0\.1">0\.1×/);
  assert.match(main, /getSelectedAnimationTargets\(\)/);
  assert.match(main, /animation\.action\.playback\.set/);
  assert.match(main, /independently to \$\{result\.objectCount\} target/);
});

test('Action playback module is cached offline and release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/AnimationActionPlayback\.js/);
  assert.match(worker, /0\.1\.298/);
  assert.match(html, /app-release" content="0\.1\.298"/);
  assert.equal(version.version, '0.1.298');
});
