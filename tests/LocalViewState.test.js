import test from 'node:test';
import assert from 'node:assert/strict';
import { LOCAL_VIEW_HIDDEN_LAYER, LocalViewState } from '../src/core/LocalViewState.js';

function mesh(mask = 1, visible = true) {
  return {
    visible,
    layers: {
      mask,
      set(layer) { this.mask = 1 << layer; }
    }
  };
}

test('Local View isolates the selected objects using a reserved layer', () => {
  const first = mesh(1), second = mesh(3), third = mesh(5);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second, third], [first, third]), true);
  assert.equal(state.active, true);
  assert.equal(state.includedCount, 2);
  assert.equal(first.layers.mask, 1);
  assert.equal(second.layers.mask, 1 << LOCAL_VIEW_HIDDEN_LAYER);
  assert.equal(third.layers.mask, 5);
});

test('Local View never changes saved Object3D visibility', () => {
  const visible = mesh(1, true), alreadyHidden = mesh(3, false);
  const state = new LocalViewState();
  assert.equal(state.enter([visible, alreadyHidden], [visible]), true);
  assert.equal(alreadyHidden.visible, false);
  assert.equal(visible.visible, true);
  state.exit();
  assert.equal(alreadyHidden.visible, false);
  assert.equal(visible.visible, true);
});

test('exit restores exact custom layer masks for every scene object', () => {
  const objects = [mesh(1), mesh(3), mesh(0x10001), mesh(7)];
  const masks = objects.map(object => object.layers.mask);
  const state = new LocalViewState();
  assert.equal(state.enter(objects, [objects[2]]), true);
  assert.equal(state.exit(), true);
  assert.deepEqual(objects.map(object => object.layers.mask), masks);
  assert.equal(state.active, false);
  assert.equal(state.includedCount, 0);
});

test('empty or out-of-scene selections do not enter Local View', () => {
  const first = mesh(), outsider = mesh();
  const state = new LocalViewState();
  assert.equal(state.enter([first], []), false);
  assert.equal(state.enter([first], [outsider]), false);
  assert.equal(state.active, false);
  assert.equal(first.layers.mask, 1);
});

test('repeated enter is rejected and does not replace the original visibility set', () => {
  const first = mesh(1), second = mesh(2), third = mesh(4);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second, third], [first]), true);
  assert.equal(state.enter([first, second, third], [third]), false);
  assert.equal(first.layers.mask, 1);
  assert.equal(third.layers.mask, 1 << LOCAL_VIEW_HIDDEN_LAYER);
});

test('sync includes newly selected meshes and hides newly added unselected meshes', () => {
  const first = mesh(1), second = mesh(2), added = mesh(4);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second], [first]), true);
  assert.equal(state.sync([first, second, added], [added]), true);
  assert.equal(added.layers.mask, 4);
  assert.equal(second.layers.mask, 1 << LOCAL_VIEW_HIDDEN_LAYER);
  assert.equal(state.includedCount, 2);
});

test('sync preserves prior Local View members after they are deselected', () => {
  const first = mesh(1), second = mesh(2);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second], [first]), true);
  state.sync([first, second], []);
  assert.equal(first.layers.mask, 1);
  assert.equal(second.layers.mask, 1 << LOCAL_VIEW_HIDDEN_LAYER);
});

test('sync restores objects removed from the scene and drops their cached references', () => {
  const first = mesh(1), second = mesh(2);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second], [first]), true);
  assert.equal(state.sync([first], []), true);
  assert.equal(second.layers.mask, 2);
  assert.equal(state.includedCount, 1);
  assert.equal(state.active, true);
  state.exit();
  assert.equal(first.layers.mask, 1);
});

test('objects without a compatible layer interface are ignored safely', () => {
  const first = mesh(1), invalid = { visible: true, layers: { mask: 1 } };
  const state = new LocalViewState();
  assert.equal(state.enter([first, invalid], [first]), true);
  assert.equal(invalid.layers.mask, 1);
  state.exit();
  assert.equal(first.layers.mask, 1);
});

test('exit is idempotent', () => {
  const first = mesh(1), second = mesh(2);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second], [first]), true);
  assert.equal(state.exit(), true);
  assert.equal(state.exit(), false);
});

test('sync preserves hidden Object3D visibility while selections and scene rows change', () => {
  const first = mesh(1), second = mesh(2), added = mesh(4);
  const state = new LocalViewState();
  assert.equal(state.enter([first, second], [first]), true);
  second.visible = false;
  state.sync([first, second, added], [added]);
  assert.equal(second.visible, false);
  assert.equal(added.layers.mask, 4);
  state.exit();
  assert.equal(second.visible, false);
  assert.equal(first.visible, true);
  assert.equal(added.visible, true);
  assert.equal(second.layers.mask, 2);
});

test('enter restores every changed mask when a layer setter throws midway', () => {
  const first = mesh(1);
  const second = mesh(2);
  const selected = mesh(4);
  second.layers.set = () => { throw new Error('mock layer failure'); };
  const state = new LocalViewState();
  assert.equal(state.enter([first, second, selected], [selected]), false);
  // The failed transaction must restore the first object's already-changed mask.
  assert.equal(first.layers.mask, 1);
  assert.equal(second.layers.mask, 2);
  assert.equal(selected.layers.mask, 4);
  assert.equal(state.active, false);
  state.exit();
  assert.equal(first.layers.mask, 1);
  assert.equal(second.layers.mask, 2);
});
