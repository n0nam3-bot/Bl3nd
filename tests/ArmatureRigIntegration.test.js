import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, index, styles, viewport, viewportPick, worker, handoff, browser, version, rig, modelIO, animationExport] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../src/styles.css'), read('../src/ui/Viewport.js'), read('../src/core/ViewportScenePick.js'), read('../sw.js'),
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
  for (const id of ['armature-select', 'armature-add', 'armature-remove', 'armature-bone-select', 'armature-add-root-bone', 'armature-add-child-bone', 'armature-remove-bone', 'armature-parent-select', 'armature-connected', 'armature-apply-bone', 'armature-bone-key-insert', 'armature-bone-key-remove', 'armature-bone-animation-status']) {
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
  assert.match(main, /armature\.bone\.key_insert/);
  assert.match(main, /armature\.bone\.key_remove/);
  assert.match(scene, /applyArmatureBoneAnimation\(value\)/);
  assert.match(index, /per-bone Location\/Rotation\/Scale pose keys/);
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
  assert.match(worker, /0\.1\.320/);
  assert.match(index, /app-release" content="0\.1\.320"/);
  assert.match(index, /APP_RELEASE = '0\.1\.320'/);
  assert.equal(JSON.parse(version).version, '0.1.320');
  assert.match(handoff, /## v0\.1\.317 — Viewport Bone Selection/);
  assert.match(browser, /Armature Rigs & Viewport Bone Selection \(v0\.1\.317\)/);
});

test('armature core export names are explicit and do not evaluate user-authored code', () => {
  for (const name of ['ARMATURE_LIMITS', 'normalizeArmatureRecord', 'normalizeArmatureRecords', 'buildArmatureBoneEvaluationOrder', 'addArmatureBoneRecord', 'updateArmatureBoneRecord', 'reparentArmatureBoneRecord', 'removeArmatureBoneRecord']) {
    assert.match(rig, new RegExp(`export (?:const|function) ${name}\\b`));
  }
  assert.doesNotMatch(rig, /eval\s*\(|new Function\s*\(/);
});


test('viewport bone selection uses instanced touch targets, depth occlusion and active-bone highlighting', () => {
  assert.match(viewport, /onSelectBone/);
  assert.match(viewport, /canSelectBone\?\.\(\) !== false/);
  assert.match(viewport, /bl3ndArmatureBonePickTarget/);
  assert.match(viewport, /bl3ndArmatureBoneIds/);
  assert.match(viewport, /boneCandidate\.instanceId/);
  assert.match(viewport, /occlusionHit/);
  assert.match(viewport, /selectionLocked !== true/);
  assert.match(viewport, /resolveViewportScenePick\(\{ meshHit, occlusionHit, boneHit, lightHit/);
  assert.match(viewportPick, /kind: 'bone'/);
  assert.match(viewportPick, /nearestHelper/);
  assert.match(scene, /new THREE\.InstancedMesh/);
  assert.match(scene, /colorWrite: false/);
  assert.match(scene, /bl3ndArmatureBoneVisual/);
  assert.match(scene, /0xffdc75/);
  assert.match(scene, /syncArmatureSelectionAppearance\(\)/);
  assert.match(main, /onSelectBone: \(armatureId, boneId\) => run\('armature\.bone\.select'/);
  assert.match(main, /canSelectBone: \(\) => sceneDocument\.mode === 'object'.*animationPlaybackActive/);
  assert.match(main, /armature\.bone\.select/);
  assert.match(main, /\}, \{ recordUndo: false \}\)/);
  assert.match(index, /Tap a visible bone in the viewport or choose it here/);
  assert.match(index, /active bone highlights gold/);
  assert.match(index, /<summary>Armature rigs and bone hierarchy<\/summary>/);
});
