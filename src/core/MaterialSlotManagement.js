export const MAX_MATERIAL_SLOTS = 128;

function validSlotIndex(index, slotCount) {
  return Number.isInteger(index) && index >= 0 && index < slotCount;
}

/**
 * Resolve one material-slot list edit without touching materials or geometry.
 * `order` maps each new slot position to its previous slot index; `oldToNew`
 * maps each previous face assignment to its new slot index.
 */
export function resolveMaterialSlotMutation(slotCount, action, slotIndex, targetIndex = null) {
  if (!Number.isInteger(slotCount) || slotCount < 1 || slotCount > MAX_MATERIAL_SLOTS) {
    return { ok: false, reason: 'The material-slot count is invalid.' };
  }
  if (!validSlotIndex(slotIndex, slotCount)) return { ok: false, reason: 'Choose a valid material slot.' };

  const identity = Array.from({ length: slotCount }, (_, index) => index);
  if (action === 'add') {
    if (slotCount >= MAX_MATERIAL_SLOTS) return { ok: false, reason: `An object can have at most ${MAX_MATERIAL_SLOTS} material slots.` };
    return { ok: true, action, order: [...identity, -1], oldToNew: identity, slotIndex: slotCount, nextSlotCount: slotCount + 1 };
  }

  if (action === 'remove') {
    if (slotCount <= 1) return { ok: false, reason: 'An object must keep at least one material slot.' };
    const order = identity.filter(index => index !== slotIndex);
    const oldToNew = identity.map(index => index === slotIndex
      ? Math.min(slotIndex, slotCount - 2)
      : index > slotIndex ? index - 1 : index);
    return {
      ok: true, action, order, oldToNew,
      slotIndex: Math.min(slotIndex, slotCount - 2),
      removedSlotIndex: slotIndex,
      nextSlotCount: slotCount - 1
    };
  }

  if (action === 'move') {
    if (!validSlotIndex(targetIndex, slotCount) || Math.abs(targetIndex - slotIndex) !== 1) {
      return { ok: false, reason: 'Material slots can move only one position at a time.' };
    }
    const order = identity.slice();
    [order[slotIndex], order[targetIndex]] = [order[targetIndex], order[slotIndex]];
    const oldToNew = new Array(slotCount);
    order.forEach((oldIndex, newIndex) => { oldToNew[oldIndex] = newIndex; });
    return { ok: true, action, order, oldToNew, slotIndex: targetIndex, nextSlotCount: slotCount };
  }

  return { ok: false, reason: 'The requested material-slot operation is not supported.' };
}

/** Remap saved per-face assignments. Null means the mesh uses implicit slot zero. */
export function remapFaceMaterialSlotAssignments(assignments, faceCount, oldSlotCount, oldToNew) {
  if (assignments == null) return { ok: true, assignments: null };
  if (!Array.isArray(assignments) || assignments.length !== faceCount || !Array.isArray(oldToNew) || oldToNew.length !== oldSlotCount) {
    return { ok: false, reason: 'The saved face-material map is malformed.' };
  }
  const remapped = new Array(assignments.length);
  for (let faceId = 0; faceId < assignments.length; faceId++) {
    const oldIndex = assignments[faceId];
    const nextIndex = Number.isInteger(oldIndex) && oldIndex >= 0 && oldIndex < oldToNew.length
      ? oldToNew[oldIndex] : -1;
    if (!Number.isInteger(nextIndex) || nextIndex < 0) {
      return { ok: false, reason: 'A face refers to a missing material slot.' };
    }
    remapped[faceId] = nextIndex;
  }
  return { ok: true, assignments: remapped };
}
