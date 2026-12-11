import { HalfEdgeMesh } from './HalfEdgeMesh.js';
import { isObjectHierarchyVisible, getWorldPreservingLocalTransform } from './ObjectParenting.js';

export const MAX_JOIN_OBJECTS = 128;
export const MAX_JOIN_VERTICES = 1000000;
export const MAX_JOIN_FACES = 1000000;
export const MAX_JOIN_MATERIAL_SLOTS = 128;

const TEXTURE_KEYS = Object.freeze([
  'map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'aoMap',
  'lightMap', 'bumpMap', 'displacementMap', 'emissiveMap', 'envMap', 'specularMap'
]);
const UV_DATA_KEYS = Object.freeze([
  'bl3ndUVMapping', 'bl3ndUVBounds', 'bl3ndUVTransform', 'bl3ndUVCornerOverrides',
  'bl3ndUVSeamEdges', 'bl3ndUVPinnedTriangles', 'bl3ndUVVertexPins', 'bl3ndTextureSpaceOffset'
]);

// Three.js matrices expose their column-major storage as `elements`. These
// bounded helpers keep the candidate builder renderer-independent and make
// its transform math directly testable in the Node regression suite.
function multiplyMatrixElements(a, b) {
  const output = new Array(16).fill(0);
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      for (let inner = 0; inner < 4; inner++) output[column * 4 + row] += a[inner * 4 + row] * b[column * 4 + inner];
    }
  }
  return output;
}

function invertMatrixElements(elements) {
  if (!Array.isArray(elements) && !ArrayBuffer.isView(elements)) return null;
  if (elements.length !== 16 || !Array.from(elements).every(Number.isFinite)) return null;
  const rows = Array.from({ length: 4 }, (_, row) => [
    elements[row], elements[4 + row], elements[8 + row], elements[12 + row],
    ...(row === 0 ? [1, 0, 0, 0] : row === 1 ? [0, 1, 0, 0] : row === 2 ? [0, 0, 1, 0] : [0, 0, 0, 1])
  ]);
  let determinant = 1;
  for (let column = 0; column < 4; column++) {
    let pivot = column;
    for (let row = column + 1; row < 4; row++) {
      if (Math.abs(rows[row][column]) > Math.abs(rows[pivot][column])) pivot = row;
    }
    const value = rows[pivot][column];
    if (!Number.isFinite(value) || Math.abs(value) < 1e-12) return null;
    if (pivot !== column) { [rows[pivot], rows[column]] = [rows[column], rows[pivot]]; determinant *= -1; }
    determinant *= value;
    for (let index = 0; index < 8; index++) rows[column][index] /= value;
    for (let row = 0; row < 4; row++) {
      if (row === column) continue;
      const factor = rows[row][column];
      if (!factor) continue;
      for (let index = 0; index < 8; index++) rows[row][index] -= factor * rows[column][index];
    }
  }
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return null;
  const inverse = new Array(16);
  for (let row = 0; row < 4; row++) for (let column = 0; column < 4; column++) inverse[column * 4 + row] = rows[row][column + 4];
  return inverse.every(Number.isFinite) ? { elements: inverse, determinant } : null;
}

function transformPoint(elements, point) {
  const x = point[0], y = point[1], z = point[2];
  const w = elements[3] * x + elements[7] * y + elements[11] * z + elements[15];
  if (!Number.isFinite(w) || Math.abs(w) < 1e-12) return null;
  const result = [
    (elements[0] * x + elements[4] * y + elements[8] * z + elements[12]) / w,
    (elements[1] * x + elements[5] * y + elements[9] * z + elements[13]) / w,
    (elements[2] * x + elements[6] * y + elements[10] * z + elements[14]) / w
  ];
  return result.every(Number.isFinite) ? result : null;
}

function fail(reason) { return { changed: false, reason }; }

export function faceMaterialTopologySignature(hem) {
  if (!Array.isArray(hem?.faces) || hem.faces.some(face => !Array.isArray(face))) return null;
  let hash = 2166136261;
  let count = 0;
  for (const face of hem.faces) {
    hash ^= face.length; hash = Math.imul(hash, 16777619); count++;
    for (const id of face) { hash ^= Number(id) >>> 0; hash = Math.imul(hash, 16777619); }
    hash ^= 0xffffffff; hash = Math.imul(hash, 16777619);
  }
  return `${count}:${hash >>> 0}`;
}

function sourceFaceMaterialIndices(mesh, slotCount) {
  const values = mesh.userData?.bl3ndFaceMaterialIndices;
  const signature = mesh.userData?.bl3ndFaceMaterialSignature;
  const topologySignature = faceMaterialTopologySignature(mesh.userData.hem);
  if (!topologySignature) return null;
  if (values == null || signature !== topologySignature) return new Array(mesh.userData.hem.faces.length).fill(0);
  if (!Array.isArray(values) || values.length !== mesh.userData.hem.faces.length ||
      values.some(index => !Number.isInteger(index) || index < 0 || index >= slotCount)) return null;
  return values;
}

function hasUnsupportedTexture(material) {
  return TEXTURE_KEYS.some(key => material?.[key]);
}

function validateSource(mesh, targetParent, objectSet) {
  if (!objectSet.has(mesh) || !mesh?.isMesh || !mesh.userData?.hem || mesh.userData?.bl3ndColdMeshRef) {
    return 'Every selected object must be a loaded, editable mesh.';
  }
  if (!isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true) {
    return `${mesh.name || 'A selected mesh'} is hidden or selection-locked.`;
  }
  if (mesh.parent !== targetParent) {
    return 'Join Objects currently requires selected meshes to share the same object parent.';
  }
  if ((mesh.userData.modifiers || []).length || mesh.userData.evaluatedGeometry) {
    return `${mesh.name || 'A selected mesh'} has modifiers or evaluated geometry. Apply or remove them before joining.`;
  }
  if (mesh.userData.bl3ndEnvironmentType || mesh.userData.bl3ndSurfacePattern ||
      mesh.userData.bl3ndGroundSurfaceLayerProfile || mesh.userData.bl3ndGroundSurfaceLayerPaintMasks) {
    return `${mesh.name || 'A selected mesh'} is a generated environment object and cannot be joined in this first pass.`;
  }
  if (UV_DATA_KEYS.some(key => mesh.userData[key] != null) || mesh.geometry?.getAttribute?.('uv') ||
      mesh.geometry?.getAttribute?.('color') || Object.keys(mesh.geometry?.morphAttributes || {}).length || mesh.isSkinnedMesh) {
    return `${mesh.name || 'A selected mesh'} uses UVs, custom vertex data or deformation that this Join Objects pass cannot preserve safely.`;
  }
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  if (!materials.length || materials.some(material => !material?.isMaterial || !material.color?.setHex ||
      typeof material.roughness !== 'number' || typeof material.metalness !== 'number' || hasUnsupportedTexture(material))) {
    return `${mesh.name || 'A selected mesh'} uses an unsupported or texture-mapped material.`;
  }
  const hem = mesh.userData.hem;
  const report = hem.validateTopology({ allowSafeWarpedQuads: true });
  if (!report?.valid || hem.faces.some((_, faceId) => !hem.triangulateFace(faceId).length)) {
    return `${mesh.name || 'A selected mesh'} has invalid topology or an untriangulatable face.`;
  }
  if (!sourceFaceMaterialIndices(mesh, materials.length)) {
    return `${mesh.name || 'A selected mesh'} has invalid per-face material assignments.`;
  }
  return null;
}

/**
 * Build a private joined HEM in the active object's local coordinate system.
 * Source objects remain independent and no coincident vertices are welded.
 * Per-face material slots are remapped into one joined material table.
 */
function buildJoinObjectsCandidateInternal({ objects = [], selectedObjects = [], activeObject = null } = {}) {
  const selectedSet = selectedObjects instanceof Set ? selectedObjects : new Set(selectedObjects || []);
  const targets = objects.filter(object => selectedSet.has(object));
  if (targets.length < 2) return fail('Select at least two mesh objects to Join Objects.');
  if (targets.length > MAX_JOIN_OBJECTS) return fail(`Join Objects supports at most ${MAX_JOIN_OBJECTS} selected meshes per operation.`);
  if (!targets.includes(activeObject)) return fail('The active mesh must be part of the selected group.');

  const objectSet = new Set(objects);
  const targetParent = activeObject.parent;
  // Do not collapse a selected parent and one of its descendants into the
  // same output; test this before the same-parent peer check for a clear reason.
  for (const mesh of targets) {
    const ancestry = new Set([mesh]);
    for (let parent = mesh.parent; parent; parent = parent.parent) {
      if (ancestry.has(parent)) return fail(`${mesh.name || 'A selected mesh'} belongs to a corrupt cyclic object hierarchy.`);
      ancestry.add(parent);
      if (selectedSet.has(parent)) return fail('Do not join a parent object together with one of its descendants. Select peers at the same hierarchy level.');
    }
  }
  for (const mesh of targets) {
    const reason = validateSource(mesh, targetParent, objectSet);
    if (reason) return fail(reason);
  }

  activeObject.updateWorldMatrix?.(true, false);
  const activeWorld = activeObject.matrixWorld?.elements;
  const inverseResult = invertMatrixElements(activeWorld);
  if (!inverseResult) return fail('The active object has a singular or invalid world transform and cannot be used as the join target.');
  const activeInverse = inverseResult.elements;

  let totalVertices = 0, totalFaces = 0, totalMaterials = 0;
  const positions = [], faces = [], faceMaterialIndices = [], materials = [], sourceRecords = [];
  for (const mesh of targets) {
    mesh.updateWorldMatrix?.(true, false);
    const sourceWorld = mesh.matrixWorld?.elements;
    if (!sourceWorld || sourceWorld.length !== 16 || !Array.from(sourceWorld).every(Number.isFinite)) return fail(`${mesh.name || 'A selected mesh'} has an invalid world transform.`);
    const relativeValues = multiplyMatrixElements(activeInverse, sourceWorld);
    if (!relativeValues.every(Number.isFinite)) return fail(`${mesh.name || 'A selected mesh'} has an invalid world transform.`);
    const relativeDeterminant = invertMatrixElements(relativeValues)?.determinant;
    if (!Number.isFinite(relativeDeterminant)) return fail(`${mesh.name || 'A selected mesh'} has a singular or invalid transform.`);
    const reverseWinding = relativeDeterminant < 0;
    const sourceHem = mesh.userData.hem;
    const sourceSlots = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const sourceAssignments = sourceFaceMaterialIndices(mesh, sourceSlots.length);
    const vertexOffset = positions.length;
    const materialOffset = materials.length;
    totalVertices += sourceHem.positions.length;
    totalFaces += sourceHem.faces.length;
    totalMaterials += sourceSlots.length;
    if (totalVertices > MAX_JOIN_VERTICES || totalFaces > MAX_JOIN_FACES) {
      return fail(`Join Objects is limited to ${MAX_JOIN_VERTICES.toLocaleString()} vertices and faces per operation.`);
    }
    if (totalMaterials > MAX_JOIN_MATERIAL_SLOTS) {
      return fail(`Join Objects supports at most ${MAX_JOIN_MATERIAL_SLOTS} combined material slots.`);
    }
    for (const point of sourceHem.positions) {
      if (!Array.isArray(point) || point.length < 3 || !point.slice(0, 3).every(Number.isFinite)) {
        return fail(`${mesh.name || 'A selected mesh'} contains invalid vertex coordinates.`);
      }
      const transformed = transformPoint(relativeValues, point);
      if (!transformed) return fail(`${mesh.name || 'A selected mesh'} transform produced invalid joined coordinates.`);
      positions.push(transformed);
    }
    for (let faceId = 0; faceId < sourceHem.faces.length; faceId++) {
      const face = sourceHem.faces[faceId];
      if (!Array.isArray(face) || face.length < 3 || face.some(id => !Number.isInteger(id) || id < 0 || id >= sourceHem.positions.length)) {
        return fail(`${mesh.name || 'A selected mesh'} contains a malformed face.`);
      }
      const mapped = face.map(id => id + vertexOffset);
      if (reverseWinding) mapped.reverse();
      faces.push(mapped);
      faceMaterialIndices.push(materialOffset + sourceAssignments[faceId]);
    }
    materials.push(...sourceSlots);
    sourceRecords.push({ mesh, vertexOffset, faceOffset: faces.length - sourceHem.faces.length, materialOffset });
  }

  const candidate = new HalfEdgeMesh(positions, faces);
  candidate.setSelectionMode('face');
  candidate.clearSelection();
  const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
  if (!report.valid || candidate.faces.some((_, faceId) => !candidate.triangulateFace(faceId).length)) {
    return fail('The combined mesh failed topology or triangulation validation. No source object was changed.');
  }

  // Existing children on removed source objects must survive under the joined
  // active object. Preflight every world-preserving local transform first.
  activeObject.updateWorldMatrix?.(true, true);
  const childPlans = [];
  for (const source of targets) {
    if (source === activeObject) continue;
    for (const child of objects) {
      if (child.parent !== source) continue;
      const transform = getWorldPreservingLocalTransform(child, activeObject);
      if (!transform) return fail(`Joining would require an unsupported shear to preserve child “${child.name || 'Object'}”.`);
      childPlans.push({ child, source, transform });
    }
  }

  return {
    changed: true, activeObject, targets, candidate, faceMaterialIndices, materials,
    childPlans, sourceRecords,
    summary: {
      objectCount: targets.length,
      vertexCount: positions.length,
      faceCount: faces.length,
      materialSlotCount: materials.length,
      childCount: childPlans.length
    }
  };
}


/**
 * Public fail-closed boundary: malformed imported/runtime object records must
 * never escape as exceptions or leave SceneDocument with a partial operation.
 */
export function buildJoinObjectsCandidate(options = {}) {
  try {
    return buildJoinObjectsCandidateInternal(options);
  } catch (error) {
    return fail(`Join Objects could not validate the selected scene safely: ${error?.message || String(error)}`);
  }
}
