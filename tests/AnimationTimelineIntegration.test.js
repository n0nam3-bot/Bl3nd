import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument stores bounded transform tracks and scene timing in snapshots', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /transformKeyframes: normalizeTransformKeyframes\(mesh\.userData\?\.bl3ndTransformKeyframes\)/);
  assert.match(source, /transformKeyframes: this\.getTransformKeyframes\(camera\)/);
  assert.match(source, /transformKeyframes: this\.getTransformKeyframes\(light\)/);
  assert.match(source, /animationSettings: this\.getAnimationSettings\(\)/);
  assert.match(source, /restoredTransformKeyframes = normalizeTransformKeyframes\(item\.transformKeyframes\)/);
  assert.match(source, /this\.animationSettings = nextAnimationSettings/);
  assert.match(source, /this\.animationSettings = previousState\.animationSettings/);
});

test('keyframe insertion/removal are selected-object scene commands with explicit caps', () => {
  const source = read('src/core/SceneDocument.js');
  const main = read('src/main.js');
  assert.match(source, /setSelectedTransformKeyframe\(frame, options = \{\}\)/);
  assert.match(source, /if \(this\.activeSelectionKind === 'camera'\)/);
  assert.match(source, /if \(this\.activeSelectionKind === 'light'\)/);
  assert.match(source, /getSelectedAnimationTargets\(\)/);
  assert.match(source, /isObjectHierarchyVisible\(object\)/);
  assert.match(source, /Clear transform keyframes before changing this parent hierarchy/);
  assert.match(source, /removeSelectedTransformKeyframe\(frame\)/);
  assert.match(source, /ANIMATION_MAX_TRACKS/);
  assert.match(source, /getAnimationTrackCount\(\)/);
  assert.match(source, /Separate Selection would exceed the/);
  assert.match(source, /Join Objects cannot merge the independent animation track/);
  assert.match(source, /Join Objects cannot reparent the animated child/);
  assert.match(source, /getDeleteAnimationBlockReason\(/);
  assert.match(source, /Change object origins before creating transform keyframes/);
  assert.match(source, /restoredAnimationTrackCount > ANIMATION_MAX_TRACKS/);
  assert.match(source, /saved scene exceeds the/);
  const helper = read('src/core/AnimationTimeline.js');
  assert.match(helper, /ANIMATION_MAX_KEYFRAMES_PER_OBJECT/);
  assert.match(main, /commandBus\.register\('animation\.keyframe\.insert'/);
  assert.match(main, /commandBus\.register\('animation\.keyframe\.remove'/);
  assert.match(main, /commandBus\.register\('animation\.settings\.set'/);
  assert.match(main, /getDeleteAnimationBlockReason\(targets\)/);
});

test('animation UI is directly accessible in Scene panel with touch-sized transport and keyframe controls', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of [
    'animation-timeline-panel', 'animation-fps', 'animation-end-frame', 'animation-first-frame',
    'animation-previous-frame', 'animation-play-toggle', 'animation-next-frame', 'animation-last-frame',
    'animation-frame', 'animation-keyframe-strip', 'animation-keyframe-insert', 'animation-keyframe-remove'
  ]) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(main, /#animation-frame'\)\.addEventListener\('input'/);
  assert.match(main, /#animation-play-toggle'\)\.addEventListener\('click'/);
  assert.match(main, /interactionBlocked = sceneDocument\.mode !== 'object'/);
  assert.match(main, /viewport\?\.renderCaptureActive\) return false/);
  assert.match(html, /<summary>Animation timeline and transform keyframes<\/summary>/);
});

test('keyframes follow duplicated and separated mesh objects', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /duplicateKeyframes = normalizeTransformKeyframes\(source\.userData\?\.bl3ndTransformKeyframes\)/);
  assert.match(source, /inheritedTransformKeyframes = normalizeTransformKeyframes\(source\.userData\?\.bl3ndTransformKeyframes\)/);
  assert.match(source, /bl3ndTransformKeyframes = duplicateKeyframes/);
  assert.match(source, /bl3ndTransformKeyframes = inheritedTransformKeyframes/);
});

test('animation helper is included in the offline shell and current release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/AnimationTimeline\.js/);
  assert.match(worker, /0\.1\.305/);
  assert.match(html, /app-release" content="0\.1\.305"/);
  assert.match(html, /APP_RELEASE = '0\.1\.305'/);
  assert.equal(version.version, '0.1.305');
});
