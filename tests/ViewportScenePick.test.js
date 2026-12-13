import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveViewportScenePick } from '../src/core/ViewportScenePick.js';

const light = { name: 'Key' };

test('a visible light guide is selectable when it is in front of mesh geometry', () => {
  const result = resolveViewportScenePick({
    meshHit: { distance: 8, object: { name: 'Cube' } },
    lightHit: { distance: 4, light }
  });
  assert.equal(result.kind, 'light');
  assert.equal(result.light, light);
});

test('mesh geometry occludes a light guide behind its nearest surface', () => {
  const meshHit = { distance: 4, object: { name: 'Cube' } };
  const result = resolveViewportScenePick({ meshHit, lightHit: { distance: 4.2, light }, occlusionSlack: 0.01 });
  assert.equal(result.kind, 'mesh');
  assert.equal(result.hit, meshHit);
});

test('light guides can be selected in empty viewport space', () => {
  const result = resolveViewportScenePick({ lightHit: { distance: 2, light } });
  assert.equal(result.kind, 'light');
});

test('empty clicks remain empty when neither a mesh nor a light guide is hit', () => {
  assert.deepEqual(resolveViewportScenePick(), { kind: 'empty', hit: null });
});


test('a visible armature bone guide is selected ahead of the mesh behind it', () => {
  const hit = { distance: 3, instanceId: 1 };
  const result = resolveViewportScenePick({
    meshHit: { distance: 6, object: { name: 'Cube' } },
    occlusionHit: { distance: 6, object: { name: 'Cube' } },
    boneHit: { ...hit, armatureId: 'rig-1', boneId: 'bone-2' }
  });
  assert.equal(result.kind, 'bone');
  assert.equal(result.armatureId, 'rig-1');
  assert.equal(result.boneId, 'bone-2');
  assert.equal(result.hit.instanceId, 1);
});

test('a mesh surface occludes a bone hit target, including a locked non-selectable mesh', () => {
  const lockedSurface = { distance: 2, object: { name: 'Locked', userData: { selectionLocked: true } } };
  const result = resolveViewportScenePick({
    meshHit: null,
    occlusionHit: lockedSurface,
    boneHit: { distance: 3, armatureId: 'rig-1', boneId: 'bone-1' }
  });
  assert.deepEqual(result, { kind: 'empty', hit: null });
});

test('bone guides can be selected in empty viewport space and do not outrank nearer lights', () => {
  const boneHit = { distance: 2, armatureId: 'rig-1', boneId: 'bone-1' };
  assert.equal(resolveViewportScenePick({ boneHit }).kind, 'bone');
  const result = resolveViewportScenePick({ boneHit, lightHit: { distance: 1, light } });
  assert.equal(result.kind, 'light');
  assert.equal(result.light, light);
});

test('a bone hidden behind the nearest mesh cannot steal the mesh selection', () => {
  const meshHit = { distance: 4, object: { name: 'Cube' } };
  const result = resolveViewportScenePick({
    meshHit,
    occlusionHit: meshHit,
    boneHit: { distance: 4.2, armatureId: 'rig-1', boneId: 'bone-1' },
    occlusionSlack: 0.01
  });
  assert.equal(result.kind, 'mesh');
  assert.equal(result.hit, meshHit);
});
