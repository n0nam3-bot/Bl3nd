import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('material animation tracks are captured, restored and included in the scene animation cap', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /materialAnimationTracks: this\.getMaterialAnimationTracks\(mesh\)/);
  assert.match(source, /bl3ndMaterialAnimationTracks/);
  assert.match(source, /restoredMaterialTrackCount/);
  assert.match(source, /restoredAnimationTrackCount > ANIMATION_MAX_TRACKS/);
  assert.match(source, /const restoredMaterialTracks = normalizeMaterialAnimationTracks\(item\.materialAnimationTracks/);
});

test('material playback interpolates each slot without rebuilding mesh topology or texture maps', () => {
  const source = read('src/core/SceneDocument.js');
  const start = source.indexOf('  applyMaterialAnimation(frame) {');
  const end = source.indexOf('\n  hasSelectedTransformKeyframe', start);
  const method = source.slice(start, end);
  assert.match(method, /material\.color\.setHex\(settings\.color, 'srgb'\)/);
  assert.match(method, /material\.roughness = settings\.roughness/);
  assert.match(method, /material\.metalness = settings\.metalness/);
  assert.match(method, /material\.normalScale\.set\(settings\.detailStrength, settings\.detailStrength\)/);
  assert.doesNotMatch(method, /updateMesh\(/);
  assert.match(source, /this\.applyMaterialAnimation\(value\)/);
});

test('material key controls are direct, explicit and integrated with the existing timeline', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  assert.match(html, /id="material-animation-key-insert"/);
  assert.match(html, /id="material-animation-key-remove"/);
  assert.match(html, /Insert \/ Update Material Key/);
  assert.match(main, /animation\.material_keyframe\.insert/);
  assert.match(main, /animation\.material_keyframe\.remove/);
  assert.match(main, /refreshAnimatedMaterialControls\(\)/);
  assert.match(main, /sceneDocument\.getMaterialAnimationTracks\(materialMesh\)/);
});

test('duplicate and Separate Selection copy material tracks while slot remapping and Join reject unsafe changes', () => {
  const source = read('src/core/SceneDocument.js');
  assert.match(source, /duplicate\.userData\.bl3ndMaterialAnimationTracks = duplicateMaterialTracks/);
  assert.match(source, /separated\.userData\.bl3ndMaterialAnimationTracks = inheritedMaterialTracks/);
  assert.match(source, /Clear this mesh’s material keyframes before changing its material-slot list/);
  assert.match(source, /Join Objects cannot merge material-slot animation/);
});

test('MaterialAnimation is precached and all current release markers agree on v0.1.285', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const release = JSON.parse(read('version.json')).version;
  assert.match(worker, /\.\/src\/core\/MaterialAnimation\.js/);
  assert.match(worker, /0\.1\.285/);
  assert.match(html, /APP_RELEASE = '0\.1\.285'/);
  assert.match(html, /APP v0\.1\.285/);
  assert.equal(release, '0.1.285');
});


test('startup evaluates restored transform and material tracks at the scene start frame before first refresh', () => {
  const main = read('src/main.js');
  const start = main.indexOf('const startupAnimationSettings = sceneDocument.getAnimationSettings()');
  const refresh = main.indexOf('try {\n  refresh();', start);
  assert.ok(start >= 0 && refresh > start, 'startup animation evaluation must precede the first workspace refresh');
  const startup = main.slice(start, refresh);
  assert.match(startup, /animationCurrentFrame = startupAnimationSettings\.startFrame/);
  assert.match(startup, /sceneDocument\.applyTransformAnimation\(animationCurrentFrame\)/);
});
