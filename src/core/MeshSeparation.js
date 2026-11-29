import { HalfEdgeMesh } from './HalfEdgeMesh.js';

function validFace(face, positions) {
  return Array.isArray(face) && face.length >= 3 && new Set(face).size === face.length &&
    face.every(id => Number.isInteger(id) && id >= 0 && id < positions.length &&
      Array.isArray(positions[id]) && positions[id].length >= 3 &&
      positions[id].slice(0, 3).every(Number.isFinite));
}

function compactFaceSubset(positions, faces) {
  const vertexMap = new Map();
  const compactPositions = [];
  const compactFaces = faces.map(face => face.map(sourceId => {
    if (!vertexMap.has(sourceId)) {
      vertexMap.set(sourceId, compactPositions.length);
      compactPositions.push([...positions[sourceId]]);
    }
    return vertexMap.get(sourceId);
  }));
  return new HalfEdgeMesh(compactPositions, compactFaces);
}

/**
 * Build independent editable meshes from a face selection.
 * The source is never mutated; each output receives its own copy of every
 * referenced vertex, including vertices along the new object boundary.
 */
export function separateSelectedFaces(hem) {
  const fail = reason => ({ changed: false, reason });
  if (!hem || !Array.isArray(hem.positions) || !Array.isArray(hem.faces)) {
    return fail('Select an editable mesh before separating faces.');
  }
  if (hem.selectionMode !== 'face') {
    return fail('Switch to Face Select before separating faces.');
  }
  if (!(hem.faceSelection instanceof Set) || hem.faceSelection.size === 0) {
    return fail('Select one or more faces to separate.');
  }

  const selectedIds = [...hem.faceSelection].sort((a, b) => a - b);
  if (selectedIds.some(id => !Number.isInteger(id) || id < 0 || id >= hem.faces.length)) {
    return fail('The face selection is no longer valid. Nothing was changed.');
  }
  if (selectedIds.length === hem.faces.length) {
    return fail('All faces are selected. Switch to Object Mode to move the entire object; no split is needed.');
  }
  if (hem.faces.some(face => !validFace(face, hem.positions))) {
    return fail('This mesh contains malformed faces. Repair the mesh before separating it.');
  }

  const selectedSet = new Set(selectedIds);
  const remainingIds = hem.faces.map((_, id) => id).filter(id => !selectedSet.has(id));
  const separated = compactFaceSubset(hem.positions, selectedIds.map(id => hem.faces[id]));
  const remaining = compactFaceSubset(hem.positions, remainingIds.map(id => hem.faces[id]));
  separated.setSelectionMode('face');
  separated.faceSelection = new Set(separated.faces.map((_, id) => id));
  remaining.setSelectionMode('face');
  remaining.clearSelection();

  const selectedVertices = new Set(selectedIds.flatMap(id => hem.faces[id]));
  const retainedVertices = new Set(remainingIds.flatMap(id => hem.faces[id]));

  return {
    changed: true,
    separated,
    remaining,
    selectedFaceCount: separated.faces.length,
    remainingFaceCount: remaining.faces.length,
    duplicatedBoundaryVertices: [...selectedVertices].filter(vertexId => retainedVertices.has(vertexId)).length
  };
}
