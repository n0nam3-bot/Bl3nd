export const MAX_OBJECT_PARENT_DEPTH = 64;

/** True when ancestor occurs anywhere in object's current Three.js parent chain. */
export function isObjectAncestor(ancestor, object) {
  if (!ancestor || !object || ancestor === object) return false;
  const seen = new Set();
  for (let current = object.parent; current; current = current.parent) {
    if (current === ancestor) return true;
    if (seen.has(current)) return true;
    seen.add(current);
  }
  return false;
}

/** Scene-object depth, ignoring non-document containers such as Scene Objects. */
export function getSceneObjectDepth(object, objects = []) {
  const objectSet = objects instanceof Set ? objects : new Set(objects);
  let depth = 0;
  const seen = new Set([object]);
  for (let current = object?.parent; current && objectSet.has(current); current = current.parent) {
    if (seen.has(current)) return null;
    seen.add(current);
    depth++;
    if (depth > MAX_OBJECT_PARENT_DEPTH) return null;
  }
  return depth;
}

/** Keep children of hidden parent objects out of scene selection and Outliner affordances. */
export function isObjectHierarchyVisible(object) {
  const seen = new Set();
  for (let current = object; current; current = current.parent) {
    if (current.visible === false || seen.has(current)) return false;
    seen.add(current);
  }
  return Boolean(object);
}

/**
 * Preflight whether reparenting can preserve a complete world matrix using the
 * position/quaternion/scale representation supported by Object3D. Three.js
 * attach() cannot retain shear, so reject such cases before mutating anything.
 */
export function getWorldPreservingLocalTransform(object, parent) {
  if (!object?.isObject3D || !parent?.isObject3D || object === parent || isObjectAncestor(object, parent)) return null;
  object.updateWorldMatrix?.(true, false);
  parent.updateWorldMatrix?.(true, false);
  const parentMatrix = parent.matrixWorld;
  const objectMatrix = object.matrixWorld;
  const values = [...parentMatrix.elements, ...objectMatrix.elements];
  if (!values.every(Number.isFinite)) return null;
  const determinant = parentMatrix.determinant();
  if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return null;
  const localMatrix = parentMatrix.clone().invert().multiply(objectMatrix);
  const position = object.position?.clone?.();
  const quaternion = object.quaternion?.clone?.();
  const scale = object.scale?.clone?.();
  if (!position || !quaternion || !scale || typeof localMatrix.decompose !== 'function') return null;
  localMatrix.decompose(position, quaternion, scale);
  if (![...position.toArray(), ...quaternion.toArray(), ...scale.toArray()].every(Number.isFinite)) return null;
  const recomposed = localMatrix.clone().identity().compose(position, quaternion, scale);
  const source = localMatrix.elements;
  const rebuilt = recomposed.elements;
  const error = source.reduce((maximum, value, index) => Math.max(maximum, Math.abs(value - rebuilt[index])), 0);
  const magnitude = Math.max(1, ...source.map(Math.abs));
  if (!Number.isFinite(error) || error > magnitude * 1e-7) return null;
  return { position, quaternion, scale, matrix: localMatrix };
}

/** Validate serialized parent indices and break malformed cycles/depth deterministically. */
export function normalizeObjectParentIndices(records = []) {
  const rows = Array.isArray(records) ? records : [];
  const parents = rows.map((record, index) => {
    const candidate = record?.parentIndex;
    return Number.isInteger(candidate) && candidate >= 0 && candidate < rows.length && candidate !== index
      ? candidate : -1;
  });
  for (let start = 0; start < parents.length; start++) {
    const path = [];
    const seen = new Map();
    let current = start;
    while (current >= 0) {
      if (seen.has(current)) {
        const cycleStart = seen.get(current);
        const breakAt = path.at(-1);
        if (Number.isInteger(breakAt)) parents[breakAt] = -1;
        break;
      }
      seen.set(current, path.length);
      path.push(current);
      if (path.length > MAX_OBJECT_PARENT_DEPTH) {
        parents[current] = -1;
        break;
      }
      current = parents[current];
    }
  }
  return parents;
}
