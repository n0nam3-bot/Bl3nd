import test from 'node:test';
import assert from 'node:assert/strict';
import { revealHiddenSceneObjects, setSceneObjectVisible } from '../src/core/ObjectVisibility.js';

function makeScene(objects, { active = null, selected = [], mode = 'object' } = {}) {
  return {
    objects,
    activeObject: active,
    selectedObjects: new Set(selected),
    mode,
    setMode(nextMode) { this.mode = nextMode === 'edit' ? 'edit' : 'object'; },
    appearanceSyncs: 0,
    syncObjectSelectionAppearance() { this.appearanceSyncs++; }
  };
}

test('hiding the active object exits Edit Mode and falls back to another visible selected object', () => {
  const first = { name: 'Cube', visible: true };
  const active = { name: 'Sphere', visible: true };
  const scene = makeScene([first, active], { active, selected: [first, active], mode: 'edit' });

  assert.equal(setSceneObjectVisible(scene, active, false), true);
  assert.equal(active.visible, false);
  assert.equal(scene.mode, 'object');
  assert.equal(scene.activeObject, first);
  assert.deepEqual([...scene.selectedObjects], [first]);
  assert.equal(scene.appearanceSyncs, 1);
});

test('hiding a selected non-active object removes only that object from the selection', () => {
  const active = { name: 'Cube', visible: true };
  const hidden = { name: 'Sphere', visible: true };
  const scene = makeScene([active, hidden], { active, selected: [active, hidden], mode: 'object' });

  assert.equal(setSceneObjectVisible(scene, hidden, false), true);
  assert.equal(scene.activeObject, active);
  assert.deepEqual([...scene.selectedObjects], [active]);
  assert.equal(scene.mode, 'object');
});

test('hiding the only active object clears active selection without deleting the object', () => {
  const object = { name: 'Cube', visible: true };
  const scene = makeScene([object], { active: object, selected: [object], mode: 'edit' });

  assert.equal(setSceneObjectVisible(scene, object, false), true);
  assert.equal(scene.objects.length, 1);
  assert.equal(scene.activeObject, null);
  assert.equal(scene.selectedObjects.size, 0);
  assert.equal(scene.mode, 'object');
});

test('reveal restores all hidden objects without changing the current selection', () => {
  const active = { name: 'Cube', visible: true };
  const one = { name: 'Sphere', visible: false };
  const two = { name: 'Cylinder', visible: false };
  const scene = makeScene([active, one, two], { active, selected: [active] });

  assert.equal(revealHiddenSceneObjects(scene), 2);
  assert.equal(one.visible, true);
  assert.equal(two.visible, true);
  assert.equal(scene.activeObject, active);
  assert.deepEqual([...scene.selectedObjects], [active]);
  assert.equal(revealHiddenSceneObjects(scene), 0);
});

test('visibility helper rejects foreign targets, invalid values and no-op changes', () => {
  const object = { name: 'Cube', visible: true };
  const scene = makeScene([object], { active: object, selected: [object] });
  const before = { visible: object.visible, active: scene.activeObject, selected: [...scene.selectedObjects] };

  assert.equal(setSceneObjectVisible(scene, { name: 'Foreign' }, false), false);
  assert.equal(setSceneObjectVisible(scene, object, 'hidden'), false);
  assert.equal(setSceneObjectVisible(scene, object, true), false);
  assert.deepEqual({ visible: object.visible, active: scene.activeObject, selected: [...scene.selectedObjects] }, before);
  assert.equal(revealHiddenSceneObjects(null), 0);
});
