import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [modal, viewport, html, main, worker, regression, targetSnap, version] = await Promise.all([
  read('src/operators/ModalTransform.js'), read('src/ui/Viewport.js'), read('index.html'),
  read('src/main.js'), read('sw.js'), read('tests/BROWSER_REGRESSION.md'),
  read('src/core/TransformTargetSnap.js'), read('version.json')
]);

test('Move modal captures targets once and refreshes them only when the target mode changes', () => {
  assert.match(modal, /this\.refreshTransformSnapCandidates\(\);/);
  assert.match(modal, /const previousTargetMode = this\.transformSnapSettings\.targetMode/);
  assert.match(modal, /if \(this\.transformSnapSettings\.targetMode !== previousTargetMode\) this\.refreshTransformSnapCandidates\(\)/);
  assert.match(modal, /this\.transformSnapCandidates = null/);
  assert.match(modal, /this\.moveDeltaCache = null/);
  assert.match(modal, /this\.moveDeltaCache\?\.signature === cacheSignature/);
});

test('vertex, edge, midpoint and face targets apply only to free pointer Move and never typed values', () => {
  assert.match(modal, /if \(numeric \|\| this\.type !== 'move'\) return delta/);
  assert.match(modal, /!\['vertex', 'edge', 'edge-midpoint', 'face-center'\]\.includes\(mode\) \|\| this\.axis \|\| this\.planeNormal/);
  assert.match(modal, /targetMode === 'grid'/);
  assert.match(modal, /resolveMoveSnapAmount\(rawAmount, this\.transformSnapSettings/);
});

test('viewport target cache excludes hidden, selected, modified and animated meshes with bounded geometry counts', () => {
  assert.match(viewport, /!this\.isViewportObjectVisible\(object\)/);
  assert.match(viewport, /isExcluded\(object\)/);
  assert.match(viewport, /modifiers\.some\(item => item\?\.enabled !== false\)/);
  assert.match(viewport, /MAX_VERTICES = 4096/);
  assert.match(viewport, /MAX_EDGES = 8192/);
  assert.match(viewport, /MAX_FACE_CENTERS = 4096/);
  assert.match(viewport, /face\.length > 256/);
  assert.match(viewport, /edgeMidpoints/);
  assert.match(viewport, /faceCenters/);
  assert.match(viewport, /MAX_TARGET_MESHES = 256/);
  assert.match(viewport, /MAX_RAYCAST_MESHES = 512/);
  assert.match(viewport, /isWaterObject\(object\) \|\| isVegetationWindObject\(object\)/);
});

test('viewport target choice uses pointer-aware distance and rejects occluded geometry', () => {
  assert.match(viewport, /coarse \? 27 : 18/);
  assert.match(viewport, /intersectObjects\(candidates\.raycastObjects, false\)/);
  assert.match(viewport, /hit\.object !== target\.object/);
  assert.match(viewport, /candidates\.occlusionTruncated/);
  assert.match(viewport, /state\.targetMarker/);
});

test('desktop and touch UIs expose the target snap cycle in the existing transform controls', () => {
  assert.match(html, /id="desktop-transform-snap-target-toggle"/);
  assert.match(html, /id="pad-transform-snap-target-toggle"/);
  assert.match(main, /cycleTransformSnapTargetMode\(modalTransform\.transformSnapSettings\.targetMode\)/);
  assert.match(html, /<summary>Transform snapping<\/summary>[\s\S]*?Vertex, Edge, Edge Midpoint, Face Center and Grid/);
  assert.match(main, /'edge-midpoint':'TARGET · EDGE MID'/);
});

test('target snap helper is cached offline and app release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/TransformTargetSnap\.js/);
  assert.match(worker, /0\.1\.290/);
  assert.match(html, /APP_RELEASE = '0\.1\.290'/);
  assert.equal(JSON.parse(version).version, '0.1.290');
});

test('browser regression plan covers real Android and desktop snapping behavior', () => {
  assert.match(regression, /v0\.1\.245.*Geometric Transform Snap Targets/i);
  assert.match(regression, /Android Chrome \/ WebGPU/);
  assert.match(regression, /Desktop Chrome \/ WebGL2/);
  assert.match(regression, /pointercancel|second pointer/i);
});

test('grid snapping retains a strict per-modal candidate and pointer-work budget', () => {
  assert.match(targetSnap, /MAX_CANDIDATE_CHECKS = 12288/);
  assert.match(targetSnap, /MAX_NEAR_TARGETS = 8/);
  assert.match(viewport, /MAX_VERTICES = 4096/);
  assert.match(viewport, /MAX_EDGES = 8192/);
  assert.match(viewport, /MAX_FACE_CENTERS = 4096/);
  assert.match(viewport, /edgeMidpoints/);
  assert.match(viewport, /faceCenters/);
  assert.match(viewport, /MAX_TARGET_MESHES = 256/);
  assert.match(viewport, /MAX_RAYCAST_MESHES = 512/);
});
