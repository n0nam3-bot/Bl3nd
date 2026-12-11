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

const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

function resolveSelectedFaces(hem) {
  const mode = hem.selectionMode;
  if (!['vertex', 'edge', 'face'].includes(mode)) {
    return { reason: 'Choose Vertex, Edge or Face Select before separating geometry.' };
  }

  // The previous face-only check (hem.selectionMode !== 'face') is now
  // intentionally handled by the complete-face inference below.
  const selection = mode === 'vertex' ? hem.vertexSelection
    : mode === 'edge' ? hem.edgeSelection : hem.faceSelection;
  if (!(selection instanceof Set) || selection.size === 0) {
    return { reason: `Select ${mode} geometry to separate.` };
  }

  const ids = [...selection].sort((a, b) => a - b);
  const limit = mode === 'vertex' ? hem.positions.length
    : mode === 'edge' ? hem.edges.length : hem.faces.length;
  if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= limit)) {
    return { reason: `The ${mode} selection is no longer valid. Nothing was changed.` };
  }
  if (mode === 'face') return { faceIds: ids, selectedElementCount: ids.length };

  // Vertex/Edge detach is deliberately face-bounded in this first pass.
  // Refuse malformed or non-manifold input before deriving a polygon subset.
  const topology = hem.validateTopology({ allowSafeWarpedQuads: true });
  if (!topology.valid) {
    return {
      reason: `Vertex/Edge separation requires valid source topology. Validate and repair safe issues first (${topology.issueCount} issue(s)); nothing was changed.`
    };
  }

  if (mode === 'vertex') {
    const selectedVertices = new Set(ids);
    const faceIds = [];
    const enclosedVertices = new Set();

    hem.faces.forEach((face, faceId) => {
      if (!face.every(vertexId => selectedVertices.has(vertexId))) return;
      faceIds.push(faceId);
      face.forEach(vertexId => enclosedVertices.add(vertexId));
    });

    if (!faceIds.length) {
      return {
        reason: 'Vertex Select needs every vertex of at least one complete face. Partial faces and loose vertices are not separated.'
      };
    }
    if (enclosedVertices.size !== selectedVertices.size || ids.some(id => !enclosedVertices.has(id))) {
      return {
        reason: 'Every selected vertex must belong to a complete selected face. Remove extra vertices or complete the face selection; nothing was changed.'
      };
    }
    return { faceIds, selectedElementCount: ids.length };
  }

  const edgeIdsByPair = new Map(
    hem.edges.map(edge => [edgeKey(edge.vertices[0], edge.vertices[1]), edge.id])
  );
  const selectedEdges = new Set(ids);
  const faceIds = [];
  const enclosedEdges = new Set();

  hem.faces.forEach((face, faceId) => {
    const boundaryEdges = face.map((vertexId, index) =>
      edgeIdsByPair.get(edgeKey(vertexId, face[(index + 1) % face.length]))
    );
    if (!boundaryEdges.length || !boundaryEdges.every(id => Number.isInteger(id) && selectedEdges.has(id))) return;
    faceIds.push(faceId);
    boundaryEdges.forEach(id => enclosedEdges.add(id));
  });

  if (!faceIds.length) {
    return {
      reason: 'Edge Select needs every edge around at least one complete face boundary. Partial edge paths are not supported; use Face Select or select the full boundary.'
    };
  }
  if (enclosedEdges.size !== selectedEdges.size || ids.some(id => !enclosedEdges.has(id))) {
    return {
      reason: 'Every selected edge must belong to a complete selected face boundary. Remove extra edges or complete the face boundary; nothing was changed.'
    };
  }
  return { faceIds, selectedElementCount: ids.length };
}

/**
 * Build independent editable meshes from the active Vertex, Edge or Face
 * selection. Vertex/Edge modes infer only complete face polygons. The source
 * mesh is never mutated; both outputs copy cut-boundary vertices independently.
 */
export function separateSelectedFaces(hem) {
  const fail = reason => ({ changed: false, reason });
  if (!hem || !Array.isArray(hem.positions) || !Array.isArray(hem.faces) || !Array.isArray(hem.edges)) {
    return fail('Select an editable mesh before separating geometry.');
  }
  if (hem.faces.some(face => !validFace(face, hem.positions))) {
    return fail('This mesh contains malformed faces. Repair the mesh before separating geometry.');
  }

  const resolved = resolveSelectedFaces(hem);
  if (!resolved.faceIds?.length) {
    return fail(resolved.reason || 'Select complete face geometry to separate.');
  }

  const selectedIds = [...resolved.faceIds].sort((a, b) => a - b);
  if (selectedIds.length === hem.faces.length) {
    return fail('The selection covers the entire mesh. Switch to Object Mode to move the whole object; no split is needed.');
  }

  const selectedSet = new Set(selectedIds);
  const remainingIds = hem.faces.map((_, id) => id).filter(id => !selectedSet.has(id));
  const separated = compactFaceSubset(hem.positions, selectedIds.map(id => hem.faces[id]));
  const remaining = compactFaceSubset(hem.positions, remainingIds.map(id => hem.faces[id]));

  // Vertex/Edge inference is stricter than the established Face path: verify
  // that both compacted candidate meshes remain independently editable.
  if (hem.selectionMode !== 'face') {
    const separatedReport = separated.validateTopology({ allowSafeWarpedQuads: true });
    const remainingReport = remaining.validateTopology({ allowSafeWarpedQuads: true });
    if (!separatedReport.valid || !remainingReport.valid) {
      return fail('The proposed split did not produce two valid editable meshes. The original mesh was not changed.');
    }
  }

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
    selectionMode: hem.selectionMode,
    selectedFaceIds: selectedIds,
    remainingFaceIds: remainingIds,
    selectedElementCount: resolved.selectedElementCount,
    selectedFaceCount: separated.faces.length,
    remainingFaceCount: remaining.faces.length,
    duplicatedBoundaryVertices: [...selectedVertices].filter(vertexId => retainedVertices.has(vertexId)).length
  };
}

/**
 * Build independent separation candidates for every selected mesh in an
 * Edit Mode group. One unsupported participant rejects the complete group;
 * source meshes are never mutated while candidates are being prepared.
 */
export function separateSelectedFaceGroup(meshes = [], selectionMode = 'face') {
  const fail = reason => ({ changed: false, reason });
  if (!Array.isArray(meshes) || !['vertex', 'edge', 'face'].includes(selectionMode)) {
    return fail('Choose Vertex, Edge or Face Select before separating geometry.');
  }

  const records = [];
  for (const mesh of meshes) {
    const hem = mesh?.userData?.hem;
    if (!hem) continue;
    const selection = selectionMode === 'vertex' ? hem.vertexSelection
      : selectionMode === 'edge' ? hem.edgeSelection : hem.faceSelection;
    if (hem.selectionMode !== selectionMode) {
      const hasAnySelection = Boolean(hem.vertexSelection?.size || hem.edgeSelection?.size || hem.faceSelection?.size);
      if (hasAnySelection) {
        return fail(`${mesh.name || 'A selected mesh'} has a different component selection mode. The complete group was left unchanged.`);
      }
      continue;
    }
    if (!(selection instanceof Set) || selection.size === 0) continue;

    const split = separateSelectedFaces(hem);
    if (!split.changed) {
      return fail(`${mesh.name || 'A selected mesh'}: ${split.reason || 'The selection cannot be separated.'} The complete group was left unchanged.`);
    }
    records.push({ mesh, source: mesh, sourceHem: hem, split });
  }

  if (!records.length) return fail(`Select ${selectionMode} geometry on at least one Edit Mode mesh before separating.`);
  return {
    changed: true,
    selectionMode,
    records,
    meshCount: records.length,
    selectedFaceCount: records.reduce((sum, record) => sum + record.split.selectedFaceCount, 0),
    remainingFaceCount: records.reduce((sum, record) => sum + record.split.remainingFaceCount, 0),
    selectedElementCount: records.reduce((sum, record) => sum + record.split.selectedElementCount, 0),
    duplicatedBoundaryVertices: records.reduce((sum, record) => sum + record.split.duplicatedBoundaryVertices, 0)
  };
}
