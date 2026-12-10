const SELECTION_KEYS = Object.freeze({
  vertex: 'vertexSelection',
  edge: 'edgeSelection',
  face: 'faceSelection'
});

const TOPOLOGY_ANNOTATION_KEYS = Object.freeze([
  'bl3ndUVCornerOverrides', 'bl3ndUVCornerSignature',
  'bl3ndUVSeamEdges', 'bl3ndUVSeamSignature',
  'bl3ndUVPinnedTriangles', 'bl3ndUVPinSignature',
  'bl3ndUVVertexPins', 'bl3ndUVVertexPinSignature',
  'bl3ndUVMapping', 'bl3ndUVBounds', 'bl3ndUVSmartStats'
]);

function cloneWithSelection(source) {
  const candidate = source.clone();
  candidate.selectionMode = source.selectionMode;
  candidate.vertexSelection = new Set(source.vertexSelection);
  candidate.edgeSelection = new Set(source.edgeSelection);
  candidate.faceSelection = new Set(source.faceSelection);
  return candidate;
}

function isCandidateValid(source, candidate) {
  const allowedSafeWarpedQuadSignatures = source.getSafeWarpedQuadSignatures?.() || new Set();
  const report = candidate.validateTopology({ allowedSafeWarpedQuadSignatures });
  return report.valid && candidate.faces.every((_, faceId) => candidate.triangulateFace(faceId).length > 0);
}

function captureTopologyAnnotations(mesh) {
  const snapshot = new Map();
  for (const key of TOPOLOGY_ANNOTATION_KEYS) {
    snapshot.set(key, Object.prototype.hasOwnProperty.call(mesh.userData, key)
      ? { present: true, value: mesh.userData[key] }
      : { present: false });
  }
  return snapshot;
}

function restoreTopologyAnnotations(mesh, snapshot) {
  for (const [key, record] of snapshot) {
    if (record.present) mesh.userData[key] = record.value;
    else delete mesh.userData[key];
  }
}

/**
 * Commits independent HEM candidates as one scene-level edit. Every HEM
 * reference is swapped before render rebuilding starts; any rebuild failure
 * restores every source HEM and its topology annotations, then attempts to
 * regenerate all original render geometries.
 */
function commitGroupCandidates(document, candidates) {
  document.lastMeshOperationMeshes = [];
  if (!candidates.length) return false;
  const originals = candidates.map(({ mesh }) => ({
    mesh,
    hem: mesh.userData.hem,
    geometry: mesh.geometry,
    annotations: captureTopologyAnnotations(mesh)
  }));
  try {
    for (const { mesh, candidate } of candidates) mesh.userData.hem = candidate;
    for (const { mesh } of candidates) document.updateMesh(mesh);
    document.lastMeshOperationMeshes = candidates.map(({ mesh }) => mesh);
    return true;
  } catch (error) {
    for (const { mesh, hem, annotations } of originals) {
      mesh.userData.hem = hem;
      restoreTopologyAnnotations(mesh, annotations);
    }
    // Continue after an individual recovery failure so every other
    // participant still gets its original render geometry regenerated. If a
    // rebuild itself fails after swapping geometry, restore the exact captured
    // source geometry reference rather than leaving a partial preview visible.
    for (const { mesh, geometry } of originals) {
      try { document.updateMesh(mesh); }
      catch {
        if (mesh.geometry !== geometry) mesh.geometry?.dispose?.();
        mesh.geometry = geometry;
      }
    }
    document.lastMeshOperationMeshes = [];
    document.lastMeshOperationError = error?.message || 'A render rebuild failed during the group operation.';
    return false;
  }
}

function editTargets(document) {
  return document.mode === 'edit'
    ? (document.getEditModeMeshes?.() || [document.activeObject].filter(Boolean))
    : [document.activeObject].filter(Boolean);
}

export const MeshOperators = {
  extrude(document, distance = 1) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem || !hem.extrudeSelectedRegion(distance).changed) return false;
    document.updateMesh(); return true;
  },
  inset(document, amount = 0.12) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem) return false;
    const result = hem.insetSelectedRegion(amount);
    if (!result.changed) return false;
    document.updateMesh(); return true;
  },
  separateSelectedFaces(document) {
    return document?.separateSelectedFaces?.() || { changed: false, reason: 'Select a mesh before separating faces.' };
  },
  deleteSelected(document) {
    document.lastMeshOperationError = '';
    document.lastMeshOperationMeshes = [];
    const meshes = editTargets(document);
    const selectionMode = document.selectionMode || document.activeObject?.userData?.hem?.selectionMode;
    const selectionKey = SELECTION_KEYS[selectionMode];
    if (!selectionKey) return false;
    const candidates = [];
    for (const mesh of meshes) {
      const source = mesh?.userData?.hem;
      if (!source || !source[selectionKey]?.size) continue;
      const candidate = cloneWithSelection(source);
      if (!candidate.deleteSelectedElements()) return false;
      if (!isCandidateValid(source, candidate)) return false;
      candidates.push({ mesh, candidate });
    }
    return commitGroupCandidates(document, candidates);
  },
  deleteFaces(document) { return this.deleteSelected(document); },
  dissolveSelected(document) {
    document.lastMeshOperationError = '';
    document.lastMeshOperationMeshes = [];
    const meshes = editTargets(document);
    const selectionMode = document.selectionMode || document.activeObject?.userData?.hem?.selectionMode;
    const selectionKey = SELECTION_KEYS[selectionMode];
    if (!selectionKey) {
      document.lastMeshOperationError = 'Switch to Vertex, Edge or Face Select and choose components to dissolve.';
      return false;
    }
    const selectedParticipants = meshes.filter(mesh => mesh?.userData?.hem?.[selectionKey]?.size);
    const requireAll = selectedParticipants.length > 1;
    const candidates = [];
    for (const mesh of selectedParticipants) {
      const source = mesh?.userData?.hem;
      if (!source) continue;
      if (source.selectionMode !== selectionMode) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} has a different component selection mode. The group was not changed.`;
        return false;
      }
      const sourceReport = source.validateTopology({ allowSafeWarpedQuads: true });
      if (!sourceReport.valid) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} has invalid source topology. Validate or repair it before group Dissolve.`;
        return false;
      }
      const candidate = cloneWithSelection(source);
      if (!candidate.dissolveSelected({ requireAll })) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} contains a selected region that cannot be safely dissolved. The complete group was left unchanged.`;
        return false;
      }
      if (!isCandidateValid(source, candidate)) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} failed final topology or triangulation checks. The complete group was left unchanged.`;
        return false;
      }
      candidates.push({ mesh, candidate });
    }
    if (!candidates.length) {
      document.lastMeshOperationError = 'Select at least one supported component on an Edit Mode mesh before dissolving.';
      return false;
    }
    return commitGroupCandidates(document, candidates);
  },
  repairTopology(document) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem) return null;
    const result = hem.repairTopology();
    if (result.changed) document.updateMesh();
    return result;
  },
  loopCut(document, options = {}) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem) return null;
    const result = hem.cutEdgeLoop(options);
    if (result.changed) document.updateMesh();
    return result;
  },
  bevel(document, options = {}) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem) return null;
    const result = hem.bevelSelectedEdge(options);
    if (result.changed) document.updateMesh();
    return result;
  },
  validateTopology(document) {
    return document.activeObject?.userData?.hem?.validateTopology() || null;
  },
  subdivide(document) {
    document.lastMeshOperationError = '';
    document.lastMeshOperationMeshes = [];
    const candidates = [];
    for (const mesh of editTargets(document)) {
      const source = mesh?.userData?.hem;
      if (!source) continue;
      // The current first-pass Subdivide operation splits triangle faces only.
      // Quads and n-gons remain unchanged; objects without triangles are
      // excluded and keep their existing component selection.
      if (!source.faces.some(face => face.length === 3)) continue;
      const sourceReport = source.validateTopology({ allowSafeWarpedQuads: true });
      if (!sourceReport.valid) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} has invalid source topology. The complete Subdivide group was left unchanged.`;
        return false;
      }
      const candidate = cloneWithSelection(source);
      candidate.subdivide();
      if (!isCandidateValid(source, candidate)) {
        document.lastMeshOperationError = `${mesh.name || 'A selected mesh'} failed Subdivide topology or triangulation checks. The complete group was left unchanged.`;
        return false;
      }
      candidates.push({ mesh, candidate });
    }
    if (!candidates.length) {
      document.lastMeshOperationError = 'No triangular faces were found in the selected Edit Mode meshes. The current Subdivide operation refines triangles only.';
      return false;
    }
    return commitGroupCandidates(document, candidates);
  }
};
