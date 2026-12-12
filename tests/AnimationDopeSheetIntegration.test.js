import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

test('Dope Sheet is directly accessible with track search, target selection and key navigation', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of ['animation-dope-sheet-panel', 'animation-dope-sheet-search', 'animation-dope-sheet-status', 'animation-dope-sheet-tracks', 'animation-dope-selected-key', 'animation-dope-move-key']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(html, /Animation Dope Sheet · All Tracks/);
  assert.match(main, /buildAnimationDopeSheetTracks/);
  assert.match(main, /filterAnimationDopeSheetTracks/);
  assert.match(main, /sceneDocument\.setActiveCamera|run\('scene\.camera\.select'/);
  assert.match(main, /run\('scene\.light\.select'/);
  assert.match(main, /run\('explorer\.select_object'/);
  assert.match(main, /setAnimationFrame\(selectedAnimationDopeKey\?\.frame \?\? keyFrame\)/);
});

test('Dope Sheet key retiming is a CommandBus edit with distinct transform and material targets', () => {
  const main = read('src/main.js');
  const document = read('src/core/SceneDocument.js');
  assert.match(main, /animation\.dope_key\.move_transform/);
  assert.match(main, /animation\.dope_key\.move_material/);
  assert.match(document, /moveAnimationKeyframe\(object, sourceFrame, destinationFrame\)/);
  assert.match(document, /moveMaterialAnimationKeyframe\(mesh, slotIndex, sourceFrame, destinationFrame\)/);
  assert.match(document, /moveTransformKeyframe\(this\.getTransformKeyframes\(object\), sourceFrame, destinationFrame\)/);
  assert.match(document, /moveMaterialKeyframe\(this\.getMaterialAnimationTracks\(mesh\), slotIndex, sourceFrame, destinationFrame\)/);
  assert.match(document, /retiming material keys/);
});

test('Dope Sheet is bounded for mobile and its helper is in the offline app shell', () => {
  const helper = read('src/core/AnimationDopeSheet.js');
  const worker = read('sw.js');
  const css = read('src/styles.css');
  assert.match(helper, /ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS = 64/);
  assert.match(helper, /filterAnimationDopeSheetTracks/);
  assert.match(worker, /\.\/src\/core\/AnimationDopeSheet\.js/);
  assert.match(css, /\.animation-dope-sheet-tracks\{[^}]*max-height/);
  assert.match(css, /@media\(max-width:650px\)/);
});
