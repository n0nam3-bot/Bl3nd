import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument samples target and animated ancestor transforms without mutating the live scene', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /getAnimationMotionPathSamples\(object, settingsInput = \{\}\)/);
  assert.match(scene, /getTransformKeyframes\(item\)/);
  assert.match(scene, /getAnimationActionPlayback\(item\)/);
  assert.match(scene, /evaluateNlaTransformTracks\(record\.nlaTracks, base, frame\)/);
  assert.match(scene, /const parentWorld = new THREE\.Matrix4\(\)/);
  assert.match(scene, /new THREE\.Vector3\(\.\.\.targetTransform\.position\)\.applyMatrix4\(parentWorld\)/);
  assert.match(scene, /selected target and its parents have no keyed Transform or Transform NLA animation/);
});

test('Viewport draws motion paths as separate disposable, non-pickable guide objects', () => {
  const viewport = read('src/ui/Viewport.js');
  assert.match(viewport, /setAnimationMotionPaths\(records = \[\]\)/);
  assert.match(viewport, /clearAnimationMotionPaths\(\)/);
  assert.match(viewport, /new THREE\.Line\(lineGeometry, lineMaterial\)/);
  assert.match(viewport, /new THREE\.Points\(markerGeometry, markerMaterial\)/);
  assert.match(viewport, /bl3ndViewportOnly/);
  assert.match(viewport, /hide\(this\.animationMotionPathGroup\)/);
  assert.match(viewport, /this\.clearEditOverlay\(\);\s*this\.clearAnimationMotionPaths\(\);\s*if \(this\.contentGroup\) this\.scene\.remove\(this\.contentGroup\);\s*this\.contentGroup = group/);
  assert.match(viewport, /dispose\(\)\s*\{\s*this\.exitLocalView\(\{ notify: false \}\);\s*this\.clearAnimationMotionPaths\(\)/);
});

test('Motion Paths controls are touch-visible and recalculate or clear transient previews', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of [
    'animation-motion-path-step', 'animation-motion-path-calculate',
    'animation-motion-path-clear', 'animation-motion-path-status'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  assert.match(main, /calculateAnimationMotionPaths\(\)/);
  assert.match(main, /sceneDocument\.getAnimationMotionPathSamples\(object/);
  assert.match(main, /viewport\.setAnimationMotionPaths\(paths\)/);
  assert.match(main, /viewport\.clearAnimationMotionPaths\(\)/);
  assert.match(main, /Motion Paths cleared after/);
});

test('Motion Paths are documented inside Animation Help and cached offline', () => {
  const html = read('index.html');
  const worker = read('sw.js');
  assert.match(html, /<summary>Animation timeline and transform keyframes<\/summary>[\s\S]*Motion Paths adds transient world-space trajectory guides/);
  assert.match(worker, /\.\/src\/core\/AnimationMotionPaths\.js/);
  assert.match(worker, /0\.1\.307/);
  assert.match(html, /app-release" content="0\.1\.307"/);
  assert.equal(JSON.parse(read('version.json')).version, '0.1.307');
});
