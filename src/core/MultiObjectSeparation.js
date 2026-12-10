function restoreUserData(mesh, snapshot) {
  const target = snapshot.reference;
  mesh.userData = target;
  for (const key of Object.keys(target)) delete target[key];
  Object.assign(target, snapshot.values);
}

function disposeResource(resource) {
  try { resource?.dispose?.(); } catch { /* cleanup must never interrupt a transaction rollback */ }
}

function disposeSeparatedObject(object) {
  disposeResource(object?.geometry);
  const materials = Array.isArray(object?.material) ? object.material : [object?.material];
  for (const material of materials) disposeResource(material);
}

/**
 * Commit prepared, independent face-split objects as one scene mutation.
 * Source render geometries are retained until every update/add/selection step
 * succeeds, allowing exact rollback if any later participant fails.
 */
export function commitSeparatedFaceGroup(document, records = [], buildObject) {
  const fail = reason => {
    if (document) document.lastSeparationError = String(reason || 'The separation group was rejected.');
    return { changed: false, reason: String(reason || 'The separation group was rejected.') };
  };
  if (!document || !Array.isArray(document.objects) || !document.content || typeof document.updateMesh !== 'function') {
    return fail('The scene is not ready to separate selected meshes.');
  }
  if (!Array.isArray(records) || !records.length || typeof buildObject !== 'function') {
    return fail('No complete selected face regions were prepared for separation.');
  }

  const originalObjects = document.objects.slice();
  const uniqueSources = new Set();
  for (const record of records) {
    if (!record?.source || !record?.split?.changed || !originalObjects.includes(record.source) || uniqueSources.has(record.source)) {
      return fail('A selected source mesh is no longer available. The complete group was left unchanged.');
    }
    uniqueSources.add(record.source);
  }

  const originalState = {
    mode: document.mode,
    selectionMode: document.selectionMode,
    selectedObjects: document.selectedObjects,
    activeObject: document.activeObject,
    activeSelectionKind: document.activeSelectionKind
  };
  const sourceSnapshots = records.map(({ source }) => ({
    source,
    userData: { reference: source.userData, values: { ...source.userData } },
    geometry: source.geometry,
    material: source.material
  }));
  const staged = [];
  let attached = false;

  try {
    for (const record of records) {
      const object = buildObject(record, [...originalObjects, ...staged]);
      if (object) staged.push(object);
      if (!object || !object.geometry || !object.userData?.hem) {
        throw new Error(`${record.source.name || 'A selected mesh'} could not create its separated object.`);
      }
      record.object = object;
    }

    // Build every retained source render mesh before adding any scene object.
    // updateMesh({ disposePrevious:false }) keeps each original geometry alive
    // until the whole scene commit is known to have succeeded.
    for (const record of records) {
      record.source.userData.hem = record.split.remaining;
      document.updateMesh(record.source, { disposePrevious: false });
    }

    for (let index = 0; index < staged.length; index++) {
      const record = records[index];
      const parent = document.objects.includes(record.source.parent) ? record.source.parent : document.content;
      parent.add(staged[index]);
    }
    attached = true;

    const recordBySource = new Map(records.map(record => [record.source, record]));
    const nextObjects = [];
    for (const source of originalObjects) {
      nextObjects.push(source);
      const record = recordBySource.get(source);
      if (record) nextObjects.push(record.object);
    }
    document.objects.splice(0, document.objects.length, ...nextObjects);
    document.mode = 'object';
    document.selectionMode = 'face';
    document.selectedObjects = new Set(staged);
    document.activeObject = staged.at(-1) || null;
    document.activeSelectionKind = 'mesh';
    document.syncObjectSelectionAppearance?.();

    // All fallible scene operations have completed. Old source geometry can
    // now be released safely; it remained available for exact rollback above.
    for (const snapshot of sourceSnapshots) {
      if (snapshot.geometry && snapshot.geometry !== snapshot.source.geometry) disposeResource(snapshot.geometry);
    }
    document.lastSeparationError = '';
    return {
      changed: true,
      records,
      sourceObjects: records.map(record => record.source),
      separatedObjects: staged,
      meshes: [...records.map(record => record.source), ...staged],
      meshCount: records.length,
      objectCount: staged.length,
      selectedFaceCount: records.reduce((sum, record) => sum + record.split.selectedFaceCount, 0),
      remainingFaceCount: records.reduce((sum, record) => sum + record.split.remainingFaceCount, 0),
      selectedElementCount: records.reduce((sum, record) => sum + record.split.selectedElementCount, 0),
      duplicatedBoundaryVertices: records.reduce((sum, record) => sum + record.split.duplicatedBoundaryVertices, 0),
      sourceObject: records[0].source,
      object: staged.at(-1),
      separated: records[0].split.separated,
      remaining: records[0].split.remaining,
      selectionMode: records[0].split.selectionMode
    };
  } catch (error) {
    // Remove every newly created scene object, even when add() attached the
    // current object before throwing. Dispose cloned resources afterward.
    for (const object of staged) {
      try { document.removeSelectionHelper?.(object); } catch { /* continue rollback */ }
      try {
        if (typeof object.removeFromParent === 'function') object.removeFromParent();
        else document.content.remove?.(object);
      } catch { /* continue rollback */ }
    }
    if (attached || document.objects.length !== originalObjects.length) {
      document.objects.splice(0, document.objects.length, ...originalObjects);
    }

    for (const snapshot of sourceSnapshots) {
      const { source, userData, geometry, material } = snapshot;
      const changedGeometry = source.geometry;
      restoreUserData(source, userData);
      source.material = material;
      if (changedGeometry && changedGeometry !== geometry) disposeResource(changedGeometry);
      source.geometry = geometry;
    }

    document.mode = originalState.mode;
    document.selectionMode = originalState.selectionMode;
    document.selectedObjects = originalState.selectedObjects;
    document.activeObject = originalState.activeObject;
    document.activeSelectionKind = originalState.activeSelectionKind;
    try { document.syncObjectSelectionAppearance?.(); } catch { /* preserve the original scene state */ }
    for (const object of staged) disposeSeparatedObject(object);
    return fail(error?.message || 'A scene update failed while separating the selected meshes. The complete group was restored.');
  }
}
