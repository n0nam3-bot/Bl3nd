import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('Auto Key is opt-in and is stored with backward-compatible timeline settings', () => {
  const timeline = read('src/core/AnimationTimeline.js');
  const scene = read('src/core/SceneDocument.js');
  const html = read('index.html');
  assert.match(timeline, /DEFAULT_ANIMATION_SETTINGS = Object\.freeze\(\{ startFrame: 1, endFrame: 120, fps: 24, autoKey: false \}\)/);
  assert.match(timeline, /autoKey: source\.autoKey === undefined \? base\.autoKey === true : source\.autoKey === true/);
  assert.match(scene, /next\.autoKey === current\.autoKey/);
  assert.match(scene, /animationSettings: this\.getAnimationSettings\(\)/);
  assert.ok(html.includes('id="animation-auto-key"'));
  assert.match(html, /Auto Key is off by default/);
});

test('committed modal transforms insert keys in the same transform Undo snapshot', () => {
  const modal = read('src/operators/ModalTransform.js');
  const main = read('src/main.js');
  assert.match(modal, /getAutoKeyContext/);
  assert.match(modal, /changedObjectTransform/);
  assert.match(modal, /setSelectedTransformKeyframe\(autoKeyContext\.frame, \{ autoKey: true \}\)/);
  assert.match(modal, /const after = await this\.document\.serialize\(\)/);
  assert.match(main, /getAutoKeyContext: \(\) => \(\{ enabled: sceneDocument\.getAnimationSettings\(\)\.autoKey, frame: animationCurrentFrame \}\)/);
});

test('numeric mesh, camera and light transforms and supported material edits are auto-keyed', () => {
  const main = read('src/main.js');
  assert.match(main, /commandBus\.register\('object\.set_transform'[\s\S]*?autoKeyTransformTarget\(mesh\)/);
  assert.match(main, /commandBus\.register\('scene\.camera\.set'[\s\S]*?autoKeyTransformTarget\(camera\)/);
  assert.match(main, /commandBus\.register\('scene\.light\.set'[\s\S]*?autoKeyTransformTarget\(light\)/);
  assert.match(main, /commandBus\.register\('object\.set_material_slot'[\s\S]*?autoKeyMaterialTarget\(object, slotIndex\)/);
  assert.match(main, /#animation-auto-key'\)\.addEventListener\('change'/);
});

test('Auto Key preserves Action-local time and refuses to key through an active NLA strip', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /prepareTransformKeyframePlan\(object, frame, \{ autoKey = false \} = \{\}\)/);
  assert.match(scene, /getAnimationActionPlaybackFrame\(frame, playback, source\)/);
  assert.match(scene, /hasActiveAnimationNLAStripAtFrame\(object, \{ kind: 'transform', frame \}\)/);
  assert.match(scene, /hasActiveAnimationNLAStripAtFrame\(mesh, \{ kind: 'material', slotIndex, frame \}\)/);
  assert.match(scene, /edit the strip Action instead/);
  assert.match(scene, /setMaterialKeyframeForObject\(mesh, frame, slotIndex = 0, options = \{\}\)/);
});

test('Auto Key controls are touch-visible, reflect saved state and are explained in Animation Help', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const styles = read('src/styles.css');
  assert.match(html, /id="animation-auto-key"[^>]*type="checkbox"/);
  assert.match(html, /dragging a modal transform does not create keys until you confirm it/);
  assert.match(html, /Auto Key skips a target\/property while an unmuted NLA strip actively controls it/);
  assert.match(main, /autoKey\.checked = settings\.autoKey === true/);
  assert.match(main, /autoKey\.disabled = interactionBlocked \|\| animationPlaybackActive/);
  assert.match(styles, /\.animation-auto-key-setting/);
});

test('Auto Key release marker and manual Android/desktop checks are present', () => {
  const html = read('index.html');
  const worker = read('sw.js');
  const version = JSON.parse(read('version.json'));
  const browser = read('tests/BROWSER_REGRESSION.md');
  assert.match(html, /APP_RELEASE = '0\.1\.325'/);
  assert.match(worker, /0\.1\.325/);
  assert.equal(version.version, '0.1.325');
  assert.match(browser, /Auto Key/i);
});
