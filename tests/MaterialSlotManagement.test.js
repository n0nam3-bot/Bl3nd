import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_MATERIAL_SLOTS,
  resolveMaterialSlotMutation,
  remapFaceMaterialSlotAssignments
} from '../src/core/MaterialSlotManagement.js';

test('material slot management uses the same 128-slot bound as joined meshes', () => {
  assert.equal(MAX_MATERIAL_SLOTS, 128);
  assert.equal(resolveMaterialSlotMutation(128, 'add', 0).ok, false);
  assert.equal(resolveMaterialSlotMutation(127, 'add', 2).nextSlotCount, 128);
});

test('adding a material slot appends without changing existing face slot indices', () => {
  const result = resolveMaterialSlotMutation(3, 'add', 2);
  assert.equal(result.ok, true);
  assert.deepEqual(result.order, [0, 1, 2, -1]);
  assert.deepEqual(result.oldToNew, [0, 1, 2]);
  const remapped = remapFaceMaterialSlotAssignments([0, 2, 1, 2], 4, 3, result.oldToNew);
  assert.deepEqual(remapped.assignments, [0, 2, 1, 2]);
});

test('removing the first slot maps its faces to the new first slot and shifts higher indices', () => {
  const result = resolveMaterialSlotMutation(4, 'remove', 0);
  assert.deepEqual(result.order, [1, 2, 3]);
  assert.deepEqual(result.oldToNew, [0, 0, 1, 2]);
  assert.deepEqual(remapFaceMaterialSlotAssignments([0, 1, 2, 3], 4, 4, result.oldToNew).assignments, [0, 0, 1, 2]);
  assert.equal(result.slotIndex, 0);
});

test('removing a middle slot remaps its faces to the following adjacent slot', () => {
  const result = resolveMaterialSlotMutation(4, 'remove', 1);
  assert.deepEqual(result.order, [0, 2, 3]);
  assert.deepEqual(result.oldToNew, [0, 1, 1, 2]);
  assert.deepEqual(remapFaceMaterialSlotAssignments([0, 1, 2, 3], 4, 4, result.oldToNew).assignments, [0, 1, 1, 2]);
  assert.equal(result.slotIndex, 1);
});

test('removing the last slot remaps its faces to the previous slot', () => {
  const result = resolveMaterialSlotMutation(3, 'remove', 2);
  assert.deepEqual(result.oldToNew, [0, 1, 1]);
  assert.equal(result.slotIndex, 1);
});

test('the last material slot cannot be removed', () => {
  const result = resolveMaterialSlotMutation(1, 'remove', 0);
  assert.equal(result.ok, false);
  assert.match(result.reason, /at least one/i);
});

test('moving a slot up swaps only adjacent slot order and remaps every face assignment', () => {
  const result = resolveMaterialSlotMutation(4, 'move', 2, 1);
  assert.deepEqual(result.order, [0, 2, 1, 3]);
  assert.deepEqual(result.oldToNew, [0, 2, 1, 3]);
  assert.deepEqual(remapFaceMaterialSlotAssignments([0, 1, 2, 3], 4, 4, result.oldToNew).assignments, [0, 2, 1, 3]);
  assert.equal(result.slotIndex, 1);
});

test('moving a slot down uses the inverse adjacent remap', () => {
  const result = resolveMaterialSlotMutation(4, 'move', 1, 2);
  assert.deepEqual(result.order, [0, 2, 1, 3]);
  assert.deepEqual(result.oldToNew, [0, 2, 1, 3]);
  assert.equal(result.slotIndex, 2);
});

test('move rejects non-adjacent destinations and invalid indices', () => {
  assert.equal(resolveMaterialSlotMutation(4, 'move', 0, 3).ok, false);
  assert.equal(resolveMaterialSlotMutation(4, 'move', -1, 0).ok, false);
  assert.equal(resolveMaterialSlotMutation(4, 'move', 3, 4).ok, false);
});

test('slot mutation rejects unknown actions and malformed counts', () => {
  assert.equal(resolveMaterialSlotMutation(0, 'add', 0).ok, false);
  assert.equal(resolveMaterialSlotMutation(129, 'remove', 0).ok, false);
  assert.equal(resolveMaterialSlotMutation(2, 'weld', 0).ok, false);
});

test('face-material remapping preserves implicit slot-zero meshes', () => {
  const result = remapFaceMaterialSlotAssignments(null, 12, 1, [0]);
  assert.deepEqual(result, { ok: true, assignments: null });
});

test('face-material remapping rejects malformed arrays and dangling slot IDs', () => {
  assert.equal(remapFaceMaterialSlotAssignments([0], 2, 1, [0]).ok, false);
  assert.equal(remapFaceMaterialSlotAssignments([0, 2], 2, 2, [0, 1]).ok, false);
  assert.equal(remapFaceMaterialSlotAssignments([0, 1], 2, 2, [0]).ok, false);
});
