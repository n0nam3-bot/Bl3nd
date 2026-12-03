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
