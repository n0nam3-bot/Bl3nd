import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSceneTransformTarget } from '../src/core/SceneTransformTarget.js';

const mesh = { name: 'Cube', userData: { hem: {} } };
const area = { name: 'Area', userData: { bl3ndLightType: 'area' } };
const point = { name: 'Point', userData: { bl3ndLightType: 'point' } };
const spot = { name: 'Spot', userData: { bl3ndLightType: 'spot' } };
const camera = { name: 'Camera' };

function documentFor(activeSelectionKind, selected) {
  return {
    mode: 'object', activeSelectionKind,
    activeObject: mesh, activeLight: selected, activeCamera: selected,
    lights: selected ? [selected] : []
  };
}

test('Move and Rotate target the active independent light without changing mesh selection', () => {
  for (const type of ['move', 'rotate']) {
    const target = resolveSceneTransformTarget(documentFor('light', area), type);
    assert.equal(target.kind, 'light');
    assert.equal(target.object, area);
  }
});

test('Area Light supports modal Scale while Point and Spot scale are rejected explicitly', () => {
  assert.equal(resolveSceneTransformTarget(documentFor('light', area), 'scale').kind, 'light');
  for (const light of [point, spot]) {
    const target = resolveSceneTransformTarget(documentFor('light', light), 'scale');
    assert.equal(target.kind, 'unsupported');
    assert.match(target.reason, /Area lights/);
  }
});

test('Edit Mode continues to target mesh geometry even if a light is the last Object Mode item', () => {
  const document = documentFor('light', area);
  document.mode = 'edit';
  const target = resolveSceneTransformTarget(document, 'move');
  assert.equal(target.kind, 'mesh');
  assert.equal(target.object, mesh);
});

test('selecting a camera blocks mesh transforms from accidentally targeting the stale active mesh', () => {
  const target = resolveSceneTransformTarget(documentFor('camera', camera), 'move');
  assert.equal(target.kind, 'none');
  assert.match(target.reason, /Camera transforms/);
});

test('legacy snapshots with no scene-item selection kind continue to use the active mesh', () => {
  const document = documentFor(undefined, null);
  delete document.activeSelectionKind;
  const target = resolveSceneTransformTarget(document, 'move');
  assert.equal(target.kind, 'mesh');
  assert.equal(target.object, mesh);
});
