import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument bakes composed Transform Action and NLA playback into scene-frame keys', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /bakeSelectedAnimationToKeyframes\(objectsInput = this\.getSelectedAnimationTargets\(\), settingsInput = \{\}\)/);
  assert.match(scene, /getAnimationActionPlaybackFrame\(frame, playback, source\)/);
  assert.match(scene, /const localFrame = playback\?\.enabled \? getAnimationActionPlaybackFrame\(frame, playback, source\) : frame/);
  assert.match(scene, /playback\?\.enabled && playback\.actionId \? \[\] : source\.filter/);
  assert.match(scene, /const localFrame = record\.playback\?\.enabled \? getAnimationActionPlaybackFrame\(frame, record\.playback, record\.keyframes\) : frame/);
  assert.match(scene, /evaluateNlaTransformTracks\(transformNlaTracks, base, frame\)/);
  assert.match(scene, /buildAnimationBakeFrames\(bakeSettings, sourceFrames\)/);
  assert.match(scene, /interpolation: 'LINEAR'/);
  assert.match(scene, /delete plan\.object\.userData\.bl3ndTransformActionPlayback/);
  assert.match(scene, /allNlaTracks\.filter\(track => track\.kind !== 'transform'\)/);
  assert.match(scene, /The animation bake was rolled back/);
  assert.match(scene, /preserving keys outside the bake range would exceed/);
});

test('Bake control is directly available and uses one normal CommandBus Undo operation', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  assert.ok(html.includes('id="animation-bake-step"'));
  assert.ok(html.includes('id="animation-bake-transform"'));
  assert.ok(html.includes('id="animation-bake-status"'));
  assert.match(main, /commandBus\.register\('animation\.bake\.transform'/);
  assert.match(main, /sceneDocument\.bakeSelectedAnimationToKeyframes\(targets/);
  assert.match(main, /#animation-bake-transform'\)\.addEventListener\('click'/);
  assert.match(main, /bakeButton\.disabled = !targets\.length \|\| targets\.length > ANIMATION_BAKE_LIMITS\.maxTargets/);
  assert.match(html, /One Undo restores the original setup/);
});

test('Bake is documented as Transform-only; reusable Actions and Material NLA are retained', () => {
  const html = read('index.html');
  const browser = read('tests/BROWSER_REGRESSION.md');
  assert.match(html, /Bake Selected Transform Animation to Keys/);
  assert.match(html, /reusable Action library and Material NLA lanes remain/);
  assert.match(browser, /Every in-range authored source key and active NLA strip\/action-key boundary plus both endpoints/);
  assert.match(browser, /Animation baking \(v0\.1\.301\)/);
  assert.match(browser, /Undo once\. Confirm the original Transform key arrays, Action playback settings and every Transform NLA strip\/lane are restored/);
});

test('Animation Bake helper is cached offline and release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  assert.match(worker, /\.\/src\/core\/AnimationBake\.js/);
  assert.match(worker, /0\.1\.307/);
  assert.match(html, /APP_RELEASE = '0\.1\.307'/);
  assert.equal(JSON.parse(read('version.json')).version, '0.1.307');
});
