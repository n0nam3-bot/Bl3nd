import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('camera and light transform tracks are stored on their scene objects and included in snapshots', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /bl3ndCameraTransformKeyframes/);
  assert.match(source, /bl3ndLightTransformKeyframes/);
  assert.match(source, /transformKeyframes: this\.getTransformKeyframes\(camera\)/);
  assert.match(source, /transformKeyframes: this\.getTransformKeyframes\(light\)/);
  assert.match(source, /normalizeTransformKeyframes\(cameraRecord\?\.transformKeyframes\)/);
  assert.match(source, /normalizeTransformKeyframes\(lightRecord\?\.transformKeyframes\)/);
});

test('scene-wide animation limits count mesh, camera and light tracks before restore allocates scene objects', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /\[\.\.\.this\.objects, \.\.\.this\.cameras, \.\.\.this\.lights\]/);
  const preflight = source.indexOf('const restoredAnimationTrackCount = restoredTransformTrackCount + restoredMaterialTrackCount;');
  const firstRestoreAllocation = source.indexOf('for (const item of data.objects || [])', preflight);
  assert.ok(preflight >= 0 && firstRestoreAllocation > preflight, 'animation track preflight must precede staged mesh creation');
  assert.match(source, /restoredAnimationTrackCount > ANIMATION_MAX_TRACKS/);
});

test('evaluating camera and light keys updates their render helpers and Spot targets', () => {
  const source = read('src/core/SceneDocument.js');
  const start = source.indexOf('  applyTransformAnimation(frame) {');
  const end = source.indexOf('\n  hasSelectedTransformKeyframe', start);
  const method = source.slice(start, end);
  assert.match(method, /this\.cameraHelpers\.get\(object\)\?\.update\?\.\(\)/);
  assert.match(method, /this\.syncLightTransform\(object\)/);
  assert.match(source, /updateSpotTarget\(light, target, serializeSceneLight\(light\)\)/);
});

test('camera and light selection routes keyframe edits away from stale mesh selections', () => {
  const source = read('src/core/SceneDocument.js');
  const main = read('src/main.js');
  assert.match(source, /if \(this\.activeSelectionKind === 'camera'\) return this\.activeCamera/);
  assert.match(source, /if \(this\.activeSelectionKind === 'light'\) return this\.activeLight/);
  assert.match(source, /Select one or more mesh objects, a scene camera or a light to keyframe/);
  assert.match(main, /sceneDocument\.getSelectedAnimationTargets\(\)/);
  assert.match(main, /sceneDocument\.getAnimationTargetKind\(object\)/);
});

test('timeline Help distinguishes transform keys from camera lens and light properties', () => {
  const html = read('index.html');
  assert.match(html, /scene camera or Point\/Spot\/Area light/);
  assert.match(html, /Camera Field of View, clipping planes and guide visibility, plus light color, intensity, distance, angle, penumbra, area dimensions and shadow settings, are not keyframed/);
  assert.match(html, /256 animated tracks across meshes, cameras and lights/);
});
