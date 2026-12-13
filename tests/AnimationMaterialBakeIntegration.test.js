import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('SceneDocument bakes the evaluated selected Material slot into ordinary scene-frame keys', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /bakeSelectedMaterialAnimationToKeyframes\(objectsInput = this\.getSelectedAnimationTargets\(\), slotIndexInput = 0, settingsInput = \{\}\)/);
  assert.match(scene, /getAnimationActionPlayback\(mesh, \{ slotIndex \}\)/);
  assert.match(scene, /getAnimationActionPlaybackFrame\(frame, playback, source\)/);
  assert.match(scene, /evaluateNlaMaterialTracks\(materialNlaTracks, base, frame\)/);
  assert.match(scene, /const localFrame = playback \? getAnimationActionPlaybackFrame\(frame, playback, source\) : frame/);
  assert.match(scene, /playback\?\.enabled && playback\.actionId \? \[\] : source\.filter/);
  assert.match(scene, /interpolation: 'LINEAR'/);
  assert.match(scene, /delete plan\.mesh\.userData\.bl3ndMaterialActionPlayback/);
  assert.match(scene, /filter\(track => !\(track\.kind === 'material' && track\.slotIndex === slotIndex\)\)/);
  assert.match(scene, /The Material animation bake was rolled back/);
  assert.match(scene, /preserving keys outside the bake range would exceed .* Material keys/);
});

test('Material Key enabled state is initialized before Material Bake button gating', () => {
  const main = read('src/main.js');
  const declaration = main.indexOf('const materialKeyEnabled = Boolean(');
  const firstRead = main.indexOf('materialBakeButton.disabled = !materialKeyEnabled');
  assert.ok(declaration >= 0, 'materialKeyEnabled declaration must exist');
  assert.ok(firstRead >= 0, 'Material Bake button gating must exist');
  assert.ok(declaration < firstRead, 'materialKeyEnabled must be initialized before its first use to avoid a temporal-dead-zone ReferenceError');
});

test('Material Bake control is direct, selected-slot scoped and routed through CommandBus', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  assert.ok(html.includes('id="animation-bake-material"'));
  assert.ok(html.includes('id="animation-bake-material-status"'));
  assert.match(main, /commandBus\.register\('animation\.bake\.material'/);
  assert.match(main, /sceneDocument\.bakeSelectedMaterialAnimationToKeyframes\(targets, Number\(slotIndex\)/);
  assert.match(main, /#animation-bake-material'\)\.addEventListener\('click'/);
  assert.match(main, /slotIndex: activeMaterialSlotIndex/);
  assert.match(main, /materialBakeButton\.disabled = !materialKeyEnabled \|\| !materialBakeSelectionValid/);
  assert.match(html, /Bake Selected Material Animation to Keys/);
  assert.match(html, /Transform playback and other material slots remain unchanged/);
});

test('Material Bake Help and Android/desktop regression steps explain slot-only conversion', () => {
  const html = read('index.html');
  const browser = read('tests/BROWSER_REGRESSION.md');
  assert.match(html, /Bake Selected Material Animation to Keys performs the same conversion for the selected mesh material slot/);
  assert.match(browser, /Material Animation baking \(v0\.1\.303\)/);
  assert.match(browser, /only the selected slot's Material Action playback and Material NLA lane are removed/);
  assert.match(browser, /Transform playback, other material slots, other NLA lanes and reusable Action assets remain/);
  assert.match(browser, /disabled assigned Action track with an active Material NLA lane uses that lane's captured base pose/);
});

test('Material Bake retains offline shell coverage and the v0.1.323 release markers', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  assert.match(worker, /0\.1\.323/);
  assert.match(html, /app-release" content="0\.1\.323"/);
  assert.match(html, /APP_RELEASE = '0\.1\.323'/);
  assert.equal(JSON.parse(read('version.json')).version, '0.1.323');
});
