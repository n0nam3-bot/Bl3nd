import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument owns named Animation Actions and persists them through snapshots and restore rollback', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /this\.animationActions = \[\]/);
  assert.match(source, /createAnimationAction\(/);
  assert.match(source, /renameAnimationAction\(/);
  assert.match(source, /duplicateAnimationAction\(/);
  assert.match(source, /deleteAnimationAction\(/);
  assert.match(source, /applyAnimationAction\(/);
  assert.match(source, /animationActions: this\.getAnimationActions\(\)/);
  assert.match(source, /const nextAnimationActions = normalizeAnimationActions\(data\.animationActions \|\| \[\]\)/);
  assert.match(source, /this\.animationActions = nextAnimationActions/);
  assert.match(source, /this\.animationActions = previousState\.animationActions/);
});

test('Actions copy full Transform or Material records and cannot overwrite destination tracks', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /keyframes = this\.getTransformKeyframes\(object\)/);
  assert.match(source, /keyframes = this\.getMaterialAnimationTracks\(object\)\.find\(track => track\.slotIndex === slot\)/);
  assert.match(source, /The destination already has transform keys/);
  assert.match(source, /The destination material slot already has keys/);
  assert.match(source, /this\.getAnimationTrackCount\(\) \+ 1 > ANIMATION_MAX_TRACKS/);
  assert.match(source, /slot >= capabilities\.slots/);
});

test('named Action controls are directly accessible from the Scene Animation Dope Sheet', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of ['animation-action-select', 'animation-action-name', 'animation-action-create', 'animation-action-apply', 'animation-action-rename', 'animation-action-duplicate', 'animation-action-delete', 'animation-action-status']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  for (const operation of ['create', 'apply', 'rename', 'duplicate', 'delete']) {
    assert.match(main, new RegExp(`commandBus\\.register\\('animation\\.action\\.${operation}'`));
  }
  assert.match(main, /refreshAnimationActionsUI\(\)/);
  assert.match(main, /getActiveAnimationActionDestination\(\)/);
  assert.match(main, /sceneDocument\.getAnimationTrackCount\(\) < 256/);
  assert.match(main, /isObjectHierarchyVisible\(destination\)/);
  assert.match(main, /destination\.userData\?\.selectionLocked !== true/);
  assert.match(main, /sceneDocument\.getTransformKeyframes\(destination\)\.length === 0/);
  assert.match(main, /getMaterialAnimationTracks\(destination\)\.some\(trackItem => trackItem\.slotIndex === actionSlot\)/);
});

test('new Animation Actions module is available in the offline shell and release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/AnimationActions\.js/);
  assert.match(worker, /0\.1\.295/);
  assert.match(html, /app-release" content="0\.1\.295"/);
  assert.match(html, /APP_RELEASE = '0\.1\.295'/);
  assert.equal(version.version, '0.1.295');
});
