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
    const meshes = document.mode === 'edit'
      ? (document.getEditModeMeshes?.() || [document.activeObject].filter(Boolean))
      : [document.activeObject].filter(Boolean);
    const selectionKey = document.selectionMode === 'vertex' ? 'vertexSelection'
      : document.selectionMode === 'edge' ? 'edgeSelection' : 'faceSelection';
    const candidates = [];
    for (const mesh of meshes) {
      const source = mesh?.userData?.hem;
      if (!source || !source[selectionKey]?.size) continue;
      const candidate = source.clone();
      candidate.selectionMode = source.selectionMode;
      candidate.vertexSelection = new Set(source.vertexSelection);
      candidate.edgeSelection = new Set(source.edgeSelection);
      candidate.faceSelection = new Set(source.faceSelection);
      if (!candidate.deleteSelectedElements()) return false;
      candidates.push({ mesh, candidate });
    }
    if (!candidates.length) return false;
    // Every target has a validated private result before the first source mesh is replaced.
    for (const { mesh, candidate } of candidates) mesh.userData.hem = candidate;
    for (const { mesh } of candidates) document.updateMesh(mesh);
    return true;
  },
  deleteFaces(document) { return this.deleteSelected(document); },
  dissolveSelected(document) {
    const hem = document.activeObject?.userData?.hem;
    if (!hem || !hem.dissolveSelected()) return false;
    document.updateMesh(); return true;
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
    const hem = document.activeObject?.userData?.hem;
    if (!hem) return false;
    hem.subdivide(); document.updateMesh(); return true;
  }
};
