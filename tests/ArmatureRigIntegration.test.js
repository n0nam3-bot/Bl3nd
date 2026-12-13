import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, index, styles, viewport, worker, handoff, browser, version, rig, modelIO, animationExport] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../src/styles.css'), read('../src/ui/Viewport.js'), read('../sw.js'),
  read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md'), read('../version.json'), read('../src/core/ArmatureRig.js'),
  read('../src/io/ModelIO.js'), read('../src/core/AnimationExport.js')
]);

test('SceneDocument owns armature guide lifecycle and rest/pose bone operations', () => {
  for (const method of ['createArmatureGuide', 'disposeArmatureGuide', 'getArmature', 'setActiveArmature', 'addArmature', 'updateArmature', 'addArmatureBone', 'updateArmatureBone', 'reparentArmatureBone', 'removeArmatureBone', 'removeArmature']) {
    assert.match(scene, new RegExp(`\\b${method}\\(`));
  }
  assert.match(scene, /armatures: normalizeArmatureRecords\(this\.armatures\)/);
  assert.match(scene, /activeArmatureId: this\.activeArmatureId/);
  assert.match(scene, /activeArmatureBoneId: this\.activeArmatureBoneId/);
  assert.match(scene, /const stagedArmatureGroups = new Map\(\)/);
  assert.match(scene, /previousState\.armatureGroups/);
  assert.match(scene, /this\.armatureGroups = stagedArmatureGroups/);
  assert.match(scene, /this\.armatureCounter = Math\.max/);
});

test('armature UI provides direct controls for creation, parenting, rest edits and pose transforms', () => {
  for (const id of ['armature-select', 'armature-add', 'armature-remove', 'armature-bone-select', 'armature-add-root-bone', 'armature-add-child-bone', 'armature-remove-bone', 'armature-parent-select', 'armature-connected', 'armature-apply-bone']) {
    assert.ok(index.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(index, /data-armature-head="x"/);
  assert.match(index, /data-armature-tail="z"/);
  assert.match(index, /data-armature-pose-location="y"/);
  assert.match(index, /data-armature-pose-rotation="z"/);
  assert.match(index, /data-armature-pose-scale="x"/);
  assert.match(index, /<summary>Armature rigs and bone hierarchy<\/summary>/);
  assert.match(main, /armature\.bone\.reparent/);
  assert.match(main, /armature\.bone\.update/);
  assert.match(main, /refreshArmatureRigUI\(\)/);
  assert.match(styles, /\.armature-rig-tools/);
});

test('bone guides are viewport helpers hidden during still render and model export', () => {
  assert.match(scene, /root\.userData\.bl3ndArmatureHelper = true/);
  assert.match(viewport, /data\.bl3ndArmatureHelper === true/);
  assert.match(scene, /this\.scene\.add\(guide\)/);
  assert.match(modelIO, /createAnimationExportNode\(document\.content/);
  assert.match(modelIO, /const group=this\.document\.content/);
  assert.match(animationExport, /const candidates = \[\.\.\.\(document\.objects \|\| \[\]\), \.\.\.\(document\.cameras \|\| \[\]\)/);
  assert.match(handoff, /Bone guides are tagged as viewport-only helpers/);
  assert.match(handoff, /skinning/);
});

test('armature core is included in the offline shell and current release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/ArmatureRig\.js/);
  assert.match(worker, /0\.1\.316/);
  assert.match(index, /app-release" content="0\.1\.316"/);
  assert.match(index, /APP_RELEASE = '0\.1\.316'/);
  assert.equal(JSON.parse(version).version, '0.1.316');
  assert.match(handoff, /## v0\.1\.316 — Armature/);
  assert.match(browser, /Armature Rigs \(v0\.1\.316\)/);
});

test('armature core export names are explicit and do not evaluate user-authored code', () => {
  for (const name of ['ARMATURE_LIMITS', 'normalizeArmatureRecord', 'normalizeArmatureRecords', 'buildArmatureBoneEvaluationOrder', 'addArmatureBoneRecord', 'updateArmatureBoneRecord', 'reparentArmatureBoneRecord', 'removeArmatureBoneRecord']) {
    assert.match(rig, new RegExp(`export (?:const|function) ${name}\\b`));
  }
  assert.doesNotMatch(rig, /eval\s*\(|new Function\s*\(/);
});
