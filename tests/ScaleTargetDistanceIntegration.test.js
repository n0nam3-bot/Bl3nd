import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [modal, viewport, snap, html, main, worker, version] = await Promise.all([
  read('src/operators/ModalTransform.js'), read('src/ui/Viewport.js'), read('src/core/TransformSnap.js'),
  read('index.html'), read('src/main.js'), read('sw.js'), read('version.json')
]);

test('scale-to-target is a separate opt-in preference and remains off by default', () => {
  assert.match(snap, /scaleTargetMode: 'off'/);
  assert.match(snap, /scaleTargetElement: 'vertex'/);
  assert.match(snap, /\['off', 'uniform', 'local-x', 'local-y', 'local-z'\]/);
  assert.match(html, /id="transform-scale-target-mode"/);
  assert.match(main, /settings:\{scaleTargetMode:event\.target\.value\}/);
  assert.match(main, /settings:\{scaleTargetElement:event\.target\.value\}/);
});

test('scale target source is a selected visible vertex and target is an unselected visible vertex', () => {
  assert.match(modal, /captureTransformSnapCandidates\(\[\]\)/);
  assert.match(modal, /allowedObjects: objects/);
  assert.match(modal, /allowedElementIds: sourceElements/);
  assert.match(modal, /excludedObjects: this\.scaleTargetExcludedObjects/);
  assert.match(viewport, /allowedObjects = null, excludedObjects = null, allowedElementIds = null/);
  assert.match(viewport, /if \(allowed && !allowed\.has\(item\.object\)\) return false/);
  assert.match(viewport, /if \(elementIds && !elementIds\.has\(item\.elementId\)\) return false/);
  assert.match(viewport, /for \(let parent = item\.object; parent; parent = parent\.parent\) if \(excluded\.has\(parent\)\) return false/);
});

test('scale target fails safely for unsupported pivots, modifiers, hierarchies and proportional Edit Mode', () => {
  assert.match(modal, /this\.document\.pivot === 'individual'/);
  assert.match(modal, /this\.proportionalSettings\.enabled/);
  assert.match(modal, /object\.parent !== content \|\| object\.children\?\.length/);
  assert.match(modal, /object\.userData\?\.evaluatedGeometry/);
  assert.match(modal, /modifiers\.some\(item => item\?\.enabled !== false\)/);
});

test('scale target uses a local single axis or uniform mode and preserves the active pivot', () => {
  assert.match(modal, /const axisMatch = \/\^local-\(\[xyz\]\)\$\//);
  assert.match(modal, /this\.orientation = 'local'/);
  assert.match(modal, /this\.worldPivot\.toArray\(\)/);
  assert.match(modal, /this\.scaleWorldOffset\(offset, factor\)/);
  assert.match(modal, /Local X\/Y\/Z distance alignment requires selected objects with matching world orientations/);
});

test('numeric input bypasses target acquisition and target misses keep Scale neutral', () => {
  assert.match(modal, /if \(numeric\) \{ this\.activeTargetSnap = null; return Math\.max\(0\.001, Number\(this\.numeric\)\); \}/);
  assert.match(modal, /resolveActiveScaleTarget\(false\) \?\? 1/);
  assert.match(main, /EXACT INPUT \(TARGET BYPASSED\)/);
});

test('source and target acquisition use existing pointer radius and occlusion-aware viewport resolution', () => {
  assert.match(modal, /resolveTransformTargetSnap\(/);
  assert.match(viewport, /coarse \? 27 : 18/);
  assert.match(viewport, /intersectObjects\(candidates\.raycastObjects, false\)/);
  assert.match(viewport, /candidates\.occlusionTruncated/);
});

test('Scale-to-Target has direct Scene-panel control and the existing Help hub explains its limits', () => {
  assert.match(html, /Uniform distance/);
  assert.match(html, /Local X distance/);
  assert.match(html, /distance constraint/);
  assert.match(html, /Numeric scale input bypasses target alignment/);
  assert.match(main, /scaleTargetModeInput\.value=snapSettings\.scaleTargetMode/);
  assert.match(main, /scaleTargetModeInput\.disabled=modalTransform\.active/);
  assert.match(main, /scaleTargetElementInput\.value=snapSettings\.scaleTargetElement/);
  assert.match(main, /scaleTargetElementInput\.disabled=modalTransform\.active/);
  assert.match(main, /SCALE TO TARGET DISTANCE/);
});

test('new scale target helper is part of the offline shell and release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/ScaleTargetDistance\.js/);
  assert.match(worker, /0\.1\.268/);
  assert.match(html, /APP_RELEASE = '0\.1\.268'/);
  assert.equal(JSON.parse(version).version, '0.1.268');
});
