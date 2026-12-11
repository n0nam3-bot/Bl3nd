import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignSelectedFacesToMaterialSlot,
  resolveFaceMaterialIndices,
  resolveFacesForMaterialSlot
} from '../src/core/FaceMaterialAssignment.js';

test('legacy and stale face-material maps normalize to slot zero', () => {
  assert.deepEqual(resolveFaceMaterialIndices({ faceCount: 3, materialCount: 2 }), [0, 0, 0]);
  assert.deepEqual(resolveFaceMaterialIndices({ faceCount: 3, faceMaterialIndices: [1, 1, 0], signatureMatches: false, materialCount: 2 }), [0, 0, 0]);
});

test('valid face-material maps are copied and malformed maps reject', () => {
  const source = [0, 1, 0];
  const resolved = resolveFaceMaterialIndices({ faceCount: 3, faceMaterialIndices: source, signatureMatches: true, materialCount: 2 });
  assert.deepEqual(resolved, source);
  assert.notEqual(resolved, source);
  assert.equal(resolveFaceMaterialIndices({ faceCount: 3, faceMaterialIndices: [0, 2, 0], signatureMatches: true, materialCount: 2 }), null);
  assert.equal(resolveFaceMaterialIndices({ faceCount: 3, faceMaterialIndices: [0, 1], signatureMatches: true, materialCount: 2 }), null);
});

test('assigns only explicitly selected faces and preserves other slot assignments', () => {
  const result = assignSelectedFacesToMaterialSlot({
    faceCount: 5,
    selectedFaceIds: [1, 3],
    faceMaterialIndices: [0, 0, 1, 0, 1],
    signatureMatches: true,
    materialCount: 2,
    slotIndex: 1
  });
  assert.equal(result.changed, true);
  assert.deepEqual(result.assignments, [0, 1, 1, 1, 1]);
  assert.equal(result.changedFaceCount, 2);
  assert.equal(result.selectedFaceCount, 2);
});

test('rejects invalid selected IDs, unsupported slots, malformed maps, and empty selections', () => {
  assert.equal(assignSelectedFacesToMaterialSlot({ faceCount: 2, selectedFaceIds: [2], materialCount: 2, slotIndex: 1 }).changed, false);
  assert.equal(assignSelectedFacesToMaterialSlot({ faceCount: 2, selectedFaceIds: [0], materialCount: 1, slotIndex: 1 }).changed, false);
  assert.equal(assignSelectedFacesToMaterialSlot({ faceCount: 2, selectedFaceIds: [0], faceMaterialIndices: [1, 4], signatureMatches: true, materialCount: 2, slotIndex: 0 }).changed, false);
  assert.equal(assignSelectedFacesToMaterialSlot({ faceCount: 2, selectedFaceIds: [], materialCount: 2, slotIndex: 1 }).changed, false);
});

test('already assigned selections produce a non-mutating no-op', () => {
  const result = assignSelectedFacesToMaterialSlot({ faceCount: 3, selectedFaceIds: [0, 2], faceMaterialIndices: [1, 0, 1], signatureMatches: true, materialCount: 2, slotIndex: 1 });
  assert.equal(result.changed, false);
  assert.deepEqual(result.assignments, [1, 0, 1]);
});

test('material-slot selection resolves the exact matching face set', () => {
  assert.deepEqual(resolveFacesForMaterialSlot({ faceCount: 5, faceMaterialIndices: [0, 1, 0, 1, 1], signatureMatches: true, materialCount: 2, slotIndex: 1 }), [1, 3, 4]);
  assert.deepEqual(resolveFacesForMaterialSlot({ faceCount: 3, materialCount: 1, slotIndex: 0 }), [0, 1, 2]);
  assert.equal(resolveFacesForMaterialSlot({ faceCount: 3, materialCount: 2, slotIndex: 3 }), null);
});
