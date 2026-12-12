import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('transform and material keyframe models share the same bounded interpolation contract', () => {
  const curves = read('src/core/AnimationCurves.js');
  const transforms = read('src/core/AnimationTimeline.js');
  const materials = read('src/core/MaterialAnimation.js');
  assert.match(curves, /ANIMATION_INTERPOLATION_MODES = Object\.freeze\(\['CONSTANT', 'LINEAR', 'BEZIER'\]\)/);
  assert.match(transforms, /evaluateAnimationInterpolation\(lower\.interpolation, rawT\)/);
  assert.match(materials, /evaluateAnimationGraphChannel\(keyframes, value, 'roughness'\)/);
  assert.match(transforms, /setTransformKeyframeInterpolation/);
  assert.match(materials, /setMaterialKeyframeInterpolation/);
});

test('SceneDocument applies interpolation changes only to existing selected transform or material keys', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /setSelectedTransformKeyframeInterpolation\(frame, interpolation/);
  assert.match(source, /setSelectedMaterialKeyframeInterpolation\(frame, slotIndex = 0, interpolation/);
  assert.match(source, /this\.getTransformKeyframes\(object\), frame, interpolation/);
  assert.match(source, /this\.getMaterialAnimationTracks\(mesh\), slotIndex, frame, interpolation/);
});

test('timeline and Material panel expose separate outgoing interpolation controls through CommandBus', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of ['animation-interpolation', 'material-animation-interpolation']) assert.match(html, new RegExp(`id="${id}"`));
  for (const mode of ['LINEAR', 'CONSTANT', 'BEZIER']) assert.match(html, new RegExp(`value="${mode}"`));
  assert.match(main, /animation\.keyframe\.interpolation\.set/);
  assert.match(main, /animation\.material_keyframe\.interpolation\.set/);
  assert.match(main, /syncAnimationInterpolationControls\(\)/);
  assert.match(main, /setSelectedTransformKeyframeInterpolation\(animationCurrentFrame, interpolation\)/);
  assert.match(main, /setSelectedMaterialKeyframeInterpolation\(animationCurrentFrame, activeMaterialSlotIndex, interpolation\)/);
});

test('AnimationCurves is available offline and release markers agree on v0.1.288', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json')).version;
  assert.match(worker, /\.\/src\/core\/AnimationCurves\.js/);
  assert.match(worker, /0\.1\.288/);
  assert.match(html, /app-release" content="0\.1\.288"/);
  assert.match(html, /APP v0\.1\.288/);
  assert.match(html, /APP_RELEASE = '0\.1\.288'/);
  assert.equal(version, '0.1.288');
});
