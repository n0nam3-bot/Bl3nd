import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, styles, worker, handoff, browser, version, groups, skin, boneAnimation] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../src/styles.css'), read('../sw.js'), read('../HANDOFF.md'),
  read('./BROWSER_REGRESSION.md'), read('../version.json'), read('../src/core/VertexGroups.js'), read('../src/core/Skinning.js'), read('../src/core/BoneAnimation.js')
]);

test('SceneDocument owns weight data, edit selection, snapshots and safe topology invalidation', () => {
  for (const method of ['getVertexGroupState', 'setVertexGroupState', 'createVertexGroup', 'updateVertexGroup', 'removeVertexGroup', 'getSelectedEditVertexIds', 'assignVertexGroupWeight', 'selectVertexGroupVertices', 'unbindVertexGroupsFromBone', 'getArmatureRestBoneWorldMatrix', 'captureVertexGroupInverseBindMatrix', 'applyArmatureSkinning']) {
    assert.match(scene, new RegExp(`\\b${method}\\(`), `missing SceneDocument.${method}`);
  }
  assert.match(scene, /mesh\.userData\.bl3ndVertexGroups = state/);
  assert.match(scene, /this\.getArmature\(group\.armatureId\)/);
  assert.match(scene, /group\.boneId/);
  assert.match(scene, /vertexGroups: vertexGroups &&/);
  assert.match(scene, /normalizeVertexGroupState\(\s*item\.vertexGroups/);
  assert.match(scene, /remapVertexGroupStateForFaces\(sourceGroups, record\.sourceHem, split\.selectedFaceIds, split\.separated\)/);
  assert.match(scene, /remapVertexGroupStateForFaces\(sourceGroups, record\.sourceHem, split\.remainingFaceIds, split\.remaining\)/);
  assert.match(scene, /Join Objects cannot merge vertex-group weights/);
  assert.match(scene, /bl3ndSkinSourceVertices/);
  assert.match(scene, /bl3ndArmatureRestBoneMatrices/);
  assert.match(scene, /deformVertexPositionsCPU/);
  assert.match(scene, /activeModifiers/);
  assert.match(scene, /Evaluated and cold geometry is owned by another pipeline/);
  assert.match(scene, /bl3ndSkinApplied/);
  assert.match(scene, /writeRestPositionsForEvaluation/);
  assert.match(scene, /this\.applyArmatureSkinning\(\);[\s\S]*?return \{ changed: true, armature: removed \}/);
});

test('Scene UI exposes group creation, optional bone binding, assignment, removal and group selection', () => {
  for (const id of ['vertex-group-select', 'vertex-group-name', 'vertex-group-add', 'vertex-group-rename', 'vertex-group-remove', 'vertex-group-armature', 'vertex-group-bone', 'vertex-group-bind', 'vertex-group-unbind', 'vertex-group-weight', 'vertex-group-assign', 'vertex-group-remove-weight', 'vertex-group-select-vertices', 'vertex-group-status']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
  for (const command of ['vertex_group.add', 'vertex_group.update', 'vertex_group.remove', 'vertex_group.assign', 'vertex_group.select_vertices']) {
    assert.ok(main.includes(`'${command}'`), `missing CommandBus command ${command}`);
  }
  assert.match(main, /getSelectedEditVertexIds\(mesh\)/);
  assert.match(main, /minimumWeight: Number\(\$\('#vertex-group-weight'\)/);
  assert.match(main, /'vertex_group.select_vertices',[\s\S]*?\}, \{ recordUndo: false \}\)/);
  assert.match(styles, /\.vertex-group-tools/);
  assert.match(html, /<summary>Vertex groups &amp; bone weights<\/summary>/);
});

test('VertexGroups, Skinning and BoneAnimation cores are in the offline shell and v0.1.320 release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/VertexGroups\.js/);
  assert.match(worker, /\.\/src\/core\/Skinning\.js/);
  assert.match(worker, /\.\/src\/core\/BoneAnimation\.js/);
  assert.match(worker, /0\.1\.320/);
  assert.match(html, /app-release" content="0\.1\.320"/);
  assert.match(html, /APP v0\.1\.320/);
  assert.match(html, /APP_RELEASE = '0\.1\.320'/);
  assert.equal(JSON.parse(version).version, '0.1.320');
  assert.match(handoff, /## v0\.1\.320 — CPU Bone Skinning Foundation/);
  assert.match(browser, /Vertex Groups & Bone Weight Authoring \(v0\.1\.318\)/);
  assert.match(browser, /CPU Bone Skinning Foundation \(v0\.1\.319\)/);
});

test('weight core is bounded, topology-aware and contains no dynamic code execution', () => {
  for (const name of ['VERTEX_GROUP_LIMITS', 'getVertexGroupTopologySignature', 'normalizeVertexGroupState', 'createVertexGroupRecord', 'updateVertexGroupRecord', 'removeVertexGroupRecord', 'assignVertexGroupWeights', 'getVertexGroupWeightedVertices', 'remapVertexGroupStateForFaces']) {
    assert.match(groups, new RegExp(`export (?:const|function) ${name}\\b`));
  }
  assert.doesNotMatch(groups, /eval\s*\(|new Function\s*\(/);
  assert.match(groups, /influencesPerVertex: 4/);
  assert.match(groups, /groupsPerMesh: 64/);
  assert.match(groups, /inverseBindMatrix/);
  for (const name of ['SKINNING_LIMITS', 'normalizeInverseBindMatrix', 'getSkinningBindingKey', 'deformVertexPositionsCPU']) {
    assert.match(skin, new RegExp(`export (?:const|function) ${name}\\b`));
  }
  assert.doesNotMatch(skin, /eval\s*\(|new Function\s*\(/);
  for (const name of ['BONE_ANIMATION_LIMITS', 'normalizeBoneAnimationKeyframes', 'insertBoneAnimationKeyframe', 'evaluateBoneAnimationKeyframes']) {
    assert.match(boneAnimation, new RegExp(`export (?:const|function) ${name}\\b`));
  }
  assert.doesNotMatch(boneAnimation, /eval\s*\(|new Function\s*\(/);
});
