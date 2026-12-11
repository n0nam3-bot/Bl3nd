import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const read = relative => fs.readFileSync(new URL(relative, import.meta.url), 'utf8');

test('SceneDocument exposes transactional group assignment and face selection by slot', () => {
  const source = read('../src/core/SceneDocument.js');
  assert.match(source, /assignSelectedFacesToMaterialSlot\(slotIndex = 0\)/);
  assert.match(source, /updateMesh\(plan\.mesh, \{ disposePrevious: false \}\)/);
  assert.match(source, /selectFacesByMaterialSlot\(slotIndex = 0, \{ deselect = false, additive = false \} = \{\}\)/);
  assert.match(source, /bl3ndFaceMaterialSignature = plan\.signature/);
});

test('direct desktop and touch controls use CommandBus material commands', () => {
  const source = read('../src/main.js');
  const html = read('../index.html');
  assert.match(source, /mesh\.assign_material_slot/);
  assert.match(source, /mesh\.select_material_slot/);
  assert.match(source, /mesh\.deselect_material_slot/);
  assert.match(source, /mobile-assign-face-material/);
  for (const id of ['assign-material-slot-btn', 'select-material-slot-btn', 'deselect-material-slot-btn', 'mobile-assign-face-material']) {
    assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  }
});

test('face material controls are explained only in the existing Help hub and helper is offline cached', () => {
  const html = read('../index.html');
  const worker = read('../sw.js');
  const helpTopic = html.match(/<details class="help-topic"><summary>Material and UV controls<\/summary>([\s\S]*?)<\/details>/)?.[1] || '';
  assert.match(helpTopic, /Assign Material/);
  assert.match(helpTopic, /Select by Material/);
  assert.match(worker, /\.\/src\/core\/FaceMaterialAssignment\.js/);
  assert.match(html, /app-release" content="0\.1\.276"/);
});

test('assignment stages the complete group before changing maps and restores every render/map reference on failure', () => {
  const source = read('../src/core/SceneDocument.js');
  const preflight = source.indexOf('const plans = [];', source.indexOf('assignSelectedFacesToMaterialSlot(slotIndex = 0)'));
  const capture = source.indexOf('const originals = plans.map', preflight);
  const writes = source.indexOf('plan.mesh.userData.bl3ndFaceMaterialIndices = plan.assignments.slice()', capture);
  const rebuilds = source.indexOf('this.updateMesh(plan.mesh, { disposePrevious: false })', writes);
  assert.ok(preflight >= 0 && capture > preflight && writes > capture && rebuilds > writes);
  assert.match(source, /original\.mesh\.geometry = original\.geometry/);
  assert.match(source, /if \(original\.hadIndices\) original\.mesh\.userData\.bl3ndFaceMaterialIndices = original\.indices/);
  assert.match(source, /if \(original\.hadSignature\) original\.mesh\.userData\.bl3ndFaceMaterialSignature = original\.signature/);
  assert.match(source, /generated\.dispose\?\.\(\)/);
  assert.match(source, /original\.geometry\.dispose\?\.\(\)/);
});

test('assignment validates source topology and rejects procedural or evaluated participants before scene mutation', () => {
  const source = read('../src/core/SceneDocument.js');
  assert.match(source, /hem\.validateTopology\(\{ allowSafeWarpedQuads: true \}\)/);
  assert.match(source, /hem\.faces\.some\(\(_, faceId\) => !hem\.triangulateFace\(faceId\)\.length\)/);
  assert.match(source, /mesh\.userData\?\.evaluatedGeometry/);
  assert.match(source, /isTreeObject\(mesh\) \|\| isFlowerObject\(mesh\)/);
});
