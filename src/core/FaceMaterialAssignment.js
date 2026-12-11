/** Pure face-material assignment helpers. SceneDocument owns all mutations. */

function validMaterialIndex(value, materialCount) {
  return Number.isInteger(value) && value >= 0 && value < materialCount;
}

export function resolveFaceMaterialIndices({
  faceCount,
  faceMaterialIndices = null,
  signatureMatches = false,
  materialCount = 1
} = {}) {
  if (!Number.isInteger(faceCount) || faceCount < 0 ||
      !Number.isInteger(materialCount) || materialCount < 1) return null;
  if (faceMaterialIndices == null || !signatureMatches) return new Array(faceCount).fill(0);
  if (!Array.isArray(faceMaterialIndices) || faceMaterialIndices.length !== faceCount ||
      faceMaterialIndices.some(index => !validMaterialIndex(index, materialCount))) return null;
  return faceMaterialIndices.slice();
}

export function assignSelectedFacesToMaterialSlot({
  faceCount,
  selectedFaceIds,
  faceMaterialIndices = null,
  signatureMatches = false,
  materialCount = 1,
  slotIndex = 0
} = {}) {
  if (!validMaterialIndex(slotIndex, materialCount)) return { changed: false, reason: 'The selected material slot is unavailable on one or more selected meshes.' };
  if (!Array.isArray(selectedFaceIds) || !selectedFaceIds.length) return { changed: false, reason: 'Select one or more faces first.' };
  const assignments = resolveFaceMaterialIndices({ faceCount, faceMaterialIndices, signatureMatches, materialCount });
  if (!assignments) return { changed: false, reason: 'The existing face-material assignments are malformed. No faces were changed.' };
  const selected = new Set();
  for (const faceId of selectedFaceIds) {
    if (!Number.isInteger(faceId) || faceId < 0 || faceId >= faceCount || selected.has(faceId)) {
      return { changed: false, reason: 'The face selection contains an invalid or duplicate face ID.' };
    }
    selected.add(faceId);
  }
  let changedFaceCount = 0;
  for (const faceId of selected) {
    if (assignments[faceId] === slotIndex) continue;
    assignments[faceId] = slotIndex;
    changedFaceCount++;
  }
  return changedFaceCount
    ? { changed: true, assignments, changedFaceCount, selectedFaceCount: selected.size }
    : { changed: false, reason: 'The selected faces already use this material slot.', assignments, selectedFaceCount: selected.size };
}

export function resolveFacesForMaterialSlot({
  faceCount,
  faceMaterialIndices = null,
  signatureMatches = false,
  materialCount = 1,
  slotIndex = 0
} = {}) {
  if (!validMaterialIndex(slotIndex, materialCount)) return null;
  const assignments = resolveFaceMaterialIndices({ faceCount, faceMaterialIndices, signatureMatches, materialCount });
  if (!assignments) return null;
  const faceIds = [];
  for (let faceId = 0; faceId < faceCount; faceId++) if (assignments[faceId] === slotIndex) faceIds.push(faceId);
  return faceIds;
}
