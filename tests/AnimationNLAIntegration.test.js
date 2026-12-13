import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('NLA composition uses an independent track/strip model referencing reusable Actions', () => {
  const model = read('src/core/AnimationNLA.js');
  const scene = read('src/core/SceneDocument.js');
  assert.match(model, /export const ANIMATION_NLA_LIMITS/);
  assert.match(model, /stripsPerScene: 512/);
  assert.match(model, /actionId: action\.id/);
  assert.match(scene, /assignAnimationActionAsNlaStrip\(/);
  assert.match(scene, /appendAnimationNLAStrip\(/);
  assert.match(scene, /getAnimationNLAStripActionFrame\(stripFrame, strip\)/);
  assert.match(scene, /evaluateNlaTransformTracks\(/);
  assert.match(scene, /evaluateNlaMaterialTracks\(/);
  assert.match(scene, /deleteAnimationAction\(actionId\)[\s\S]*still referenced by an NLA strip/);
  assert.match(scene, /result\.removedTrack && previousTrack\?\.kind === 'transform'[\s\S]*previousTrack\.baseTransform/);
  assert.match(scene, /result\.removedTrack && previousTrack\?\.kind === 'material'[\s\S]*previousTrack\.baseMaterial/);
});

test('NLA data persists and survives target duplication and Separate Selection', () => {
  const scene = read('src/core/SceneDocument.js');
  assert.match(scene, /nlaTracks: this\.getAnimationNLATracks\(mesh\)/);
  assert.match(scene, /nlaTracks: this\.getAnimationNLATracks\(camera\)/);
  assert.match(scene, /nlaTracks: this\.getAnimationNLATracks\(light\)/);
  assert.match(scene, /normalizeAnimationNLATracks\(item\.nlaTracks, data\.animationActions/);
  assert.match(scene, /normalizeAnimationNLATracks\(cameraRecord\?\.nlaTracks, data\.animationActions/);
  assert.match(scene, /normalizeAnimationNLATracks\(lightRecord\?\.nlaTracks, data\.animationActions/);
  assert.match(scene, /duplicateNlaTracks = normalizeAnimationNLATracks/);
  assert.match(scene, /inheritedNlaTracks = normalizeAnimationNLATracks/);
  assert.match(scene, /The NLA strip creation was rolled back|NLA strip creation was rolled back/);
});

test('NLA composition is separate from target-owned live Action playback and has safe timing/blend controls', () => {
  const scene = read('src/core/SceneDocument.js');
  const model = read('src/core/AnimationNLA.js');
  assert.match(scene, /getAnimationNLATracks\(object\)\.filter\(track => track\.kind === 'transform'\)/);
  assert.match(scene, /getAnimationNLATracks\(mesh\)\.filter\(track => track\.kind === 'material'\)/);
  assert.match(scene, /getAnimationNLAStripInfluence\(stripFrame, strip\)/);
  assert.match(scene, /blendAnimationNLATransform\(result, sample, reference, influence, strip\.blendMode\)/);
  assert.match(scene, /blendAnimationNLAMaterial\(result, sample, reference, influence, strip\.blendMode\)/);
  assert.match(scene, /blendInFrames > 0[\s\S]*blendOutFrames > 0/);
  assert.match(scene, /track\.muted/);
  assert.match(scene, /getAnimationNLAMetaStripSourceFrame\(frame, track\)/);
  assert.match(scene, /getAnimationNLAMetaStripSceneFrame\(value, track\)/);
  assert.match(model, /minScale: 0\.1/);
  assert.match(model, /maxScale: 10/);
  assert.match(model, /maxRepeat: 16/);
  assert.match(model, /influence/);
});

test('NLA controls are directly accessible and update through one CommandBus operation', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  for (const id of [
    'animation-nla-start', 'animation-nla-scale', 'animation-nla-repeat', 'animation-nla-influence',
    'animation-nla-blend', 'animation-nla-blend-in', 'animation-nla-blend-out', 'animation-nla-blend-curve',
    'animation-nla-reverse', 'animation-nla-assign', 'animation-nla-strip-select',
    'animation-nla-track-muted', 'animation-nla-strip-muted', 'animation-nla-update', 'animation-nla-remove',
    'animation-nla-meta-name', 'animation-nla-meta-start', 'animation-nla-meta-scale',
    'animation-nla-meta-reverse', 'animation-nla-meta-muted', 'animation-nla-meta-create',
    'animation-nla-meta-update', 'animation-nla-meta-ungroup', 'animation-nla-status'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  assert.match(html, /NLA TRACKS &amp; STRIPS/);
  assert.match(html, /separate non-destructive composition layer/);
  assert.match(main, /animation\.nla\.strip\.assign/);
  assert.match(main, /animation\.nla\.strip\.update/);
  assert.match(main, /animation\.nla\.strip\.remove/);
  assert.match(main, /animation\.nla\.meta\.create/);
  assert.match(main, /animation\.nla\.meta\.update/);
  assert.match(main, /animation\.nla\.meta\.ungroup/);
  assert.match(main, /trackMuted: \$\('#animation-nla-track-muted'\)/);
  assert.match(main, /blendInFrames: Number/);
  assert.match(main, /blendOutFrames: Number/);
});

test('NLA module is cached offline and release markers agree', () => {
  const worker = read('sw.js');
  const html = read('index.html');
  const version = JSON.parse(read('version.json'));
  assert.match(worker, /\.\/src\/core\/AnimationNLA\.js/);
  assert.match(worker, /0\.1\.305/);
  assert.match(html, /app-release" content="0\.1\.305"/);
  assert.equal(version.version, '0.1.305');
  assert.match(worker, /0\.1\.305/);
});
