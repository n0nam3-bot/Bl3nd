import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [modal, viewport, html, main, snap, version, handoff, browser] = await Promise.all([
  read('src/operators/ModalTransform.js'), read('src/ui/Viewport.js'), read('index.html'),
  read('src/main.js'), read('src/core/TransformSnap.js'), read('version.json'),
  read('HANDOFF.md'), read('tests/BROWSER_REGRESSION.md')
]);

test('Scale-to-Target resolves the same selected geometric element policy for source and target', () => {
  assert.match(modal, /mode: this\.activeScaleTargetElement/);
  assert.match(modal, /const signature = `\$\{this\.activeScaleTargetMode\}:\$\{this\.activeScaleTargetElement\}/);
  assert.match(modal, /allowedElementIds: sourceElements/);
  assert.match(viewport, /mode === 'edge-midpoint' \? candidates\.edgeMidpoints/);
  assert.match(viewport, /mode === 'face-center' \? candidates\.faceCenters/);
});

test('Edit Mode source acquisition requires the corresponding selected element type', () => {
  assert.match(modal, /new Set\(sourceHem\.edgeSelection \|\| \[\]\)/);
  assert.match(modal, /new Set\(sourceHem\.faceSelection \|\| \[\]\)/);
  assert.match(modal, /select at least one \$\{required\} source element/);
});

test('Object Mode and Edit Mode source acquisition retains selection and moving-object exclusions', () => {
  assert.match(modal, /allowedObjects: objects/);
  assert.match(modal, /excludedObjects: this\.scaleTargetExcludedObjects/);
  assert.match(modal, /this\.scaleTargetExcludedObjects = \[\.\.\.objects\]/);
});

test('Scene exposes direct Scale source/target element choices and keeps them locked during a modal', () => {
  assert.match(html, /id="transform-scale-target-element"/);
  for (const option of ['vertex', 'edge', 'edge-midpoint', 'face-center']) {
    assert.match(html, new RegExp(`option value="${option}"`));
  }
  assert.match(main, /scaleTargetElementInput\.value=snapSettings\.scaleTargetElement/);
  assert.match(main, /scaleTargetElementInput\.disabled=modalTransform\.active/);
  assert.match(main, /settings:\{scaleTargetElement:event\.target\.value\}/);
});

test('Help explains matching element semantics and the v0.1.256 release markers agree', () => {
  assert.match(html, /MATCH SOURCE \/ TARGET/);
  assert.match(html, /Face Center ↔ Face Center/);
  assert.match(html, /in Edit Mode, the corresponding source element must also be selected/);
  assert.match(handoff, /v0\.1\.251 — Scale-to-Target Element Policies/);
  assert.match(browser, /v0\.1\.251 — Scale-to-Target Element Policies/);
  assert.equal(JSON.parse(version).version, '0.1.256');
  assert.match(html, /APP_RELEASE = '0\.1\.256'/);
  assert.match(snap, /scaleTargetElement: 'vertex'/);
});
