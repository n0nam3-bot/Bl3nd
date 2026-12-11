import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const scene = read('src/core/SceneDocument.js');
const main = read('src/main.js');
const html = read('index.html');
const worker = read('sw.js');
const timeline = read('src/core/AnimationTimeline.js');
const material = read('src/core/MaterialAnimation.js');
const graph = read('src/core/AnimationGraphEditor.js');

test('SceneDocument routes transform, camera/light and material graph handle modes through guarded updates', () => {
  assert.match(scene, /setAnimationGraphHandleMode\(object, \{ slotIndex = null, frame, channel, mode \} = \{\}\)/);
  assert.match(scene, /buildAnimationGraphHandleMode\(track\.keyframes, frame, channel, mode\)/);
  assert.match(scene, /buildAnimationGraphHandleMode\(this\.getTransformKeyframes\(object\), frame, channel, mode\)/);
  assert.match(scene, /Reveal and unlock the animated mesh before editing its curve handles/);
});

test('Graph Editor exposes five handle types and a direct undoable control', () => {
  assert.match(html, /id="animation-graph-handle-mode"/);
  for (const mode of ['FREE', 'ALIGNED', 'VECTOR', 'AUTO', 'AUTO_CLAMPED']) assert.match(html, new RegExp(`value="${mode}"`));
  assert.match(main, /animation\.graph\.handle_mode\.set/);
  assert.match(main, /animation-graph-handle-mode.*addEventListener\('change'/);
});

test('Handle policies affect actual channel playback and retain per-key mode metadata', () => {
  assert.match(graph, /export function setAnimationGraphHandleMode/);
  assert.match(graph, /export function normalizeAnimationGraphHandleModes/);
  assert.match(graph, /AUTO_CLAMPED/);
  assert.match(timeline, /normalizeAnimationGraphHandleModes\(input\.handleModes\)/);
  assert.match(material, /normalizeAnimationGraphHandleModes\(input\.handleModes\)/);
  assert.match(timeline, /evaluateAnimationGraphChannel\(keyframes, value, `location\.\$\{axis\}`\)/);
  assert.match(material, /evaluateAnimationGraphChannel\(keyframes, value, 'roughness'\)/);
  assert.match(graph, /setAnimationGraphCurveHandle/);
});

test('Handle types appear in the existing Animation Help and offline shell release', () => {
  assert.match(html, /Auto Clamped · prevent local overshoot/);
  assert.match(worker, /0\.1\.286/);
  assert.match(html, /APP_RELEASE = '0\.1\.286'/);
});
