import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, constraints, main, index, styles, worker, handoff, browser, version] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/core/AnimationConstraints.js'),
  read('../src/main.js'), read('../index.html'), read('../src/styles.css'),
  read('../sw.js'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md'), read('../version.json')
]);

test('SceneDocument persists stable constraint IDs, ordered stacks and base poses', () => {
  assert.match(scene, /allocateConstraintObjectId\(/);
  assert.match(scene, /bl3ndConstraintObjectId/);
  assert.match(scene, /bl3ndObjectConstraints/);
  assert.match(scene, /bl3ndConstraintBaseTransform/);
  assert.match(scene, /constraintObjectCounter: this\.constraintObjectCounter/);
  assert.match(scene, /objectConstraints: this\.getObjectConstraints\(mesh\)/);
  assert.match(scene, /const restoredObjectConstraints = normalizeObjectConstraints\(item\.objectConstraints\)/);
  assert.match(scene, /validConstraints = normalizeObjectConstraints\(mesh\.userData\.bl3ndObjectConstraints\)\.filter\(record => record\.targetObjectId !== mesh\.userData\.bl3ndConstraintObjectId && restoredConstraintObjectIds\.has\(record\.targetObjectId\)\)/);
});

test('SceneDocument named constraint imports all resolve to real module exports', () => {
  const match = scene.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/AnimationConstraints\.js['"];?/s);
  assert.ok(match, 'SceneDocument must retain an explicit named import from AnimationConstraints.js');
  const importedNames = match[1].split(',').map(item => item.trim().split(/\s+as\s+/)[0]).filter(Boolean);
  const exportedNames = new Set([...constraints.matchAll(/\bexport\s+(?:const|function|class)\s+([A-Za-z_$][\w$]*)/g)].map(item => item[1]));
  for (const name of importedNames) assert.ok(exportedNames.has(name), `AnimationConstraints.js does not export imported name ${name}`);
  assert.match(scene, /applyObjectCopyConstraint\s+as\s+applyObjectCopyConstraintTransform/);
  assert.match(scene, /applyObjectTrackToConstraint/);
  assert.match(scene, /deriveObjectCopyConstraintOffset/);
});

test('SceneDocument exposes validated add/update/remove/base-pose operations and applies constraints after animation', () => {
  for (const method of ['addObjectConstraint', 'updateObjectConstraint', 'moveObjectConstraint', 'removeObjectConstraint', 'captureObjectConstraintBase', 'applyTransformConstraints']) {
    assert.match(scene, new RegExp(`\\b${method}\\(`));
  }
  assert.match(scene, /buildObjectConstraintEvaluationOrder\(/);
  assert.match(scene, /moveObjectConstraintRecord\(/);
  assert.match(scene, /applyObjectCopyConstraintTransform\(/);
  assert.match(scene, /applyObjectTrackToConstraint\(/);
  assert.match(scene, /getConstraintSpaceTransform\(/);
  assert.match(scene, /maintainOffset/);
  assert.match(scene, /offset: record\.offset \? \{/);
  assert.match(scene, /this\.applyTransformConstraints\(\);\s*return applied;/);
  assert.match(scene, /Join Objects is unavailable while a participating mesh is constrained/);
  assert.match(scene, /separated\.userData\.bl3ndConstraintObjectId = this\.allocateConstraintObjectId\(\)/);
});

test('Scene panel exposes direct touch controls and nests constraint guidance in the existing Help hub', () => {
  for (const id of ['object-constraint-target', 'object-constraint-type', 'object-constraint-space', 'object-constraint-maintain-offset', 'object-constraint-track-axis', 'object-constraint-up-axis', 'object-constraint-track-fields', 'object-constraint-copy-axes', 'object-constraint-influence', 'object-constraint-add', 'object-constraint-capture-base', 'object-constraint-list']) {
    assert.ok(index.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(index, /id="scene-help-hub"/);
  assert.match(index, /<summary>Object Constraints<\/summary>/);
  assert.match(index, /Copy Location, Copy Rotation, Copy Scale, Copy Transforms or Track To/);
  assert.match(index, /Maintain Offset/);
  assert.match(index, /Track Axis/);
  assert.match(styles, /\.object-constraint-tools/);
  assert.match(main, /object\.constraint\.add/);
  assert.match(main, /maintainOffset/);
  assert.match(main, /data-constraint-track/);
  assert.match(main, /createCopyAxes/);
  assert.match(main, /object\.constraint\.update/);
  assert.match(main, /object\.constraint\.remove/);
  assert.match(main, /object\.constraint\.move/);
  assert.match(main, /data-constraint-move/);
  assert.match(main, /object\.constraint\.capture_base/);
  assert.match(main, /refreshObjectConstraintsUI\(\)/);
});

test('constraint model is included in offline app shell and current release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/AnimationConstraints\.js/);
  assert.match(worker, /0\.1\.312/);
  assert.match(index, /app-release" content="0\.1\.312"/);
  assert.match(index, /APP_RELEASE = '0\.1\.312'/);
  assert.equal(JSON.parse(version).version, '0.1.312');
  assert.match(handoff, /## v0\.1\.312 — Maintain Offset and Track To Constraints/);
  assert.match(browser, /Object Constraints \(v0\.1\.312\)/);
});
