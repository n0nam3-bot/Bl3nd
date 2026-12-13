/** Bounded, non-destructive object constraint records and transform helpers. */
export const OBJECT_CONSTRAINT_LIMITS = Object.freeze({
  perObject: 8,
  idLength: 48,
  nameLength: 64,
  influenceMin: 0,
  influenceMax: 1,
  quaternionEpsilon: 1e-10
});

export const OBJECT_CONSTRAINT_TYPES = Object.freeze({
  COPY_LOCATION: 'copy_location',
  COPY_ROTATION: 'copy_rotation',
  COPY_SCALE: 'copy_scale',
  COPY_TRANSFORMS: 'copy_transforms',
  TRACK_TO: 'track_to',
  LIMIT_LOCATION: 'limit_location',
  LIMIT_ROTATION: 'limit_rotation',
  LIMIT_SCALE: 'limit_scale',
  CHILD_OF: 'child_of'
});

const VALID_TYPES = new Set(Object.values(OBJECT_CONSTRAINT_TYPES));
const VALID_SPACES = new Set(['local', 'world']);
const AXES = Object.freeze(['x', 'y', 'z']);
const SIGNED_AXES = new Set(['x', 'y', 'z', '-x', '-y', '-z']);
const ZERO_OFFSET = Object.freeze({ position: [0, 0, 0], quaternion: [0, 0, 0, 1], scale: [0, 0, 0] });
const LIMIT_DEFAULT_RANGE = 1e7;
const LIMIT_TYPES = new Set([OBJECT_CONSTRAINT_TYPES.LIMIT_LOCATION, OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION, OBJECT_CONSTRAINT_TYPES.LIMIT_SCALE]);
const COPY_TYPES = new Set([OBJECT_CONSTRAINT_TYPES.COPY_LOCATION, OBJECT_CONSTRAINT_TYPES.COPY_ROTATION, OBJECT_CONSTRAINT_TYPES.COPY_SCALE, OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS]);

function finite(value, fallback = 0) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, min, max, fallback) {
  return Math.max(min, Math.min(max, finite(value, fallback)));
}

function cleanText(value, fallback, maxLength) {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
  return text || fallback;
}

function normalizeVector(input, fallback, min = -1e7, max = 1e7) {
  if (!Array.isArray(input) || input.length !== 3) return fallback.slice();
  const output = input.map(value => finite(value, NaN));
  return output.every(value => Number.isFinite(value) && value >= min && value <= max) ? output : fallback.slice();
}

export function normalizeConstraintTransform(input) {
  if (!input || typeof input !== 'object') return null;
  const position = normalizeVector(input.position, [0, 0, 0]);
  const scale = normalizeVector(input.scale, [1, 1, 1], -1e4, 1e4);
  const source = Array.isArray(input.quaternion) && input.quaternion.length === 4
    ? input.quaternion.map(value => finite(value, NaN)) : [0, 0, 0, 1];
  if (!source.every(Number.isFinite) || source.some(value => Math.abs(value) > 1e4)) return null;
  const length = Math.hypot(...source);
  const quaternion = length > OBJECT_CONSTRAINT_LIMITS.quaternionEpsilon
    ? source.map(value => value / length) : [0, 0, 0, 1];
  return { position, quaternion, scale };
}

export function normalizeObjectConstraint(input, fallbackId = 'constraint-1') {
  if (!input || typeof input !== 'object') return null;
  const type = String(input.type || '').toLowerCase();
  if (!VALID_TYPES.has(type)) return null;
  const targetOptional = LIMIT_TYPES.has(type);
  const targetObjectId = targetOptional ? '' : String(input.targetObjectId ?? '').trim();
  if (!targetOptional && !/^object-[a-zA-Z0-9_-]{1,48}$/.test(targetObjectId)) return null;
  const id = cleanText(input.id, fallbackId, OBJECT_CONSTRAINT_LIMITS.idLength);
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id)) return null;
  const axesInput = input.axes && typeof input.axes === 'object' ? input.axes : {};
  const trackAxis = SIGNED_AXES.has(String(input.trackAxis).toLowerCase()) ? String(input.trackAxis).toLowerCase() : '-z';
  let upAxis = AXES.includes(String(input.upAxis).toLowerCase()) ? String(input.upAxis).toLowerCase() : 'y';
  if (trackAxis.replace('-', '') === upAxis) upAxis = trackAxis.replace('-', '') === 'y' ? 'z' : 'y';
  const maintainOffset = COPY_TYPES.has(type) && input.maintainOffset === true;
  const offset = maintainOffset ? (normalizeConstraintTransform(input.offset) || normalizeConstraintTransform(ZERO_OFFSET)) : null;
  const childOfInverseMatrix = type === OBJECT_CONSTRAINT_TYPES.CHILD_OF && Array.isArray(input.childOfInverseMatrix) && input.childOfInverseMatrix.length === 16
    ? input.childOfInverseMatrix.map(Number) : null;
  if (type === OBJECT_CONSTRAINT_TYPES.CHILD_OF && (!childOfInverseMatrix || !childOfInverseMatrix.every(value => Number.isFinite(value) && Math.abs(value) <= 1e12))) return null;
  const limitInput = input.limits && typeof input.limits === 'object' ? input.limits : {};
  const limitRange = type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? Math.PI : LIMIT_DEFAULT_RANGE;
  const limitMin = normalizeVector(limitInput.min, [type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? -Math.PI : 0, type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? -Math.PI : 0, type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? -Math.PI : 0], -limitRange, limitRange);
  const limitMax = normalizeVector(limitInput.max, [type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? Math.PI : 0, type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? Math.PI : 0, type === OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION ? Math.PI : 0], -limitRange, limitRange);
  for (let axis = 0; axis < 3; axis++) { if (limitMin[axis] > limitMax[axis]) [limitMin[axis], limitMax[axis]] = [limitMax[axis], limitMin[axis]]; }
  const useMinInput = limitInput.useMin && typeof limitInput.useMin === 'object' ? limitInput.useMin : {};
  const useMaxInput = limitInput.useMax && typeof limitInput.useMax === 'object' ? limitInput.useMax : {};
  const limits = {
    min: limitMin,
    max: limitMax,
    useMin: Object.fromEntries(AXES.map(axis => [axis, useMinInput[axis] === true])),
    useMax: Object.fromEntries(AXES.map(axis => [axis, useMaxInput[axis] === true]))
  };
  return {
    id,
    name: cleanText(input.name, type.replaceAll('_', ' ').replace(/\b\w/g, char => char.toUpperCase()), OBJECT_CONSTRAINT_LIMITS.nameLength),
    type,
    targetObjectId,
    enabled: input.enabled !== false,
    influence: Math.round(clamp(input.influence, 0, 1, 1) * 1e6) / 1e6,
    space: [OBJECT_CONSTRAINT_TYPES.TRACK_TO, OBJECT_CONSTRAINT_TYPES.CHILD_OF].includes(type) ? 'world' : (VALID_SPACES.has(String(input.space).toLowerCase()) ? String(input.space).toLowerCase() : 'world'),
    axes: Object.fromEntries(AXES.map(axis => [axis, axesInput[axis] !== false])),
    maintainOffset,
    offset,
    trackAxis,
    upAxis,
    limits,
    childOfInverseMatrix
  };
}

export function normalizeObjectConstraints(input) {
  if (!Array.isArray(input)) return [];
  const output = [];
  const ids = new Set();
  for (const source of input) {
    if (output.length >= OBJECT_CONSTRAINT_LIMITS.perObject) break;
    const record = normalizeObjectConstraint(source, `constraint-${output.length + 1}`);
    if (!record || ids.has(record.id)) continue;
    ids.add(record.id);
    output.push(record);
  }
  return output;
}

export function createObjectConstraintRecord(input = {}, existingInput = []) {
  const existing = normalizeObjectConstraints(existingInput);
  if (existing.length >= OBJECT_CONSTRAINT_LIMITS.perObject) {
    return { ok: false, reason: `An object can have at most ${OBJECT_CONSTRAINT_LIMITS.perObject} constraints.` };
  }
  const type = String(input.type || '').toLowerCase();
  const targetOptional = LIMIT_TYPES.has(type);
  const targetId = String(input.targetObjectId ?? '').trim();
  if (!targetOptional && !/^object-[a-zA-Z0-9_-]{1,48}$/.test(targetId)) {
    return { ok: false, reason: 'Choose another scene mesh as the constraint target.' };
  }
  if (targetOptional && targetId && !/^object-[a-zA-Z0-9_-]{1,48}$/.test(targetId)) {
    return { ok: false, reason: 'The optional target reference is invalid.' };
  }
  const baseName = cleanText(input.name, String(input.type || 'copy_transforms').replaceAll('_', ' '), OBJECT_CONSTRAINT_LIMITS.nameLength);
  const names = new Set(existing.map(item => item.name.toLowerCase()));
  let name = baseName;
  for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) name = `${baseName.slice(0, 54)} ${suffix}`;
  const usedIds = new Set(existing.map(item => item.id));
  let id = String(input.id || '').trim();
  if (!/^[a-zA-Z0-9_-]{1,48}$/.test(id) || usedIds.has(id)) {
    let suffix = existing.length + 1;
    do { id = `constraint-${suffix++}`; } while (usedIds.has(id) && suffix < 1000);
  }
  const record = normalizeObjectConstraint({ ...input, id, name, targetObjectId: targetId });
  if (!record) return { ok: false, reason: type === OBJECT_CONSTRAINT_TYPES.CHILD_OF ? 'Child Of requires a valid captured inverse transform and target.' : 'Choose a supported object constraint and a valid target.' };
  if (record.influence <= 0) return { ok: false, reason: 'Constraint Influence must be greater than zero when adding a constraint.' };
  return { ok: true, constraint: record, constraints: [...existing, record] };
}

export function updateObjectConstraintRecord(inputConstraints, constraintId, settings = {}) {
  const constraints = normalizeObjectConstraints(inputConstraints);
  const index = constraints.findIndex(item => item.id === String(constraintId));
  if (index < 0) return { changed: false, reason: 'Select an existing object constraint before updating it.' };
  const next = normalizeObjectConstraint({ ...constraints[index], ...settings, id: constraints[index].id, targetObjectId: constraints[index].targetObjectId });
  if (!next) return { changed: false, reason: 'The constraint settings are invalid.' };
  if (JSON.stringify(next) === JSON.stringify(constraints[index])) return { changed: false, reason: 'The constraint already has those settings.' };
  constraints[index] = next;
  return { changed: true, constraints, constraint: next };
}

export function removeObjectConstraintRecord(inputConstraints, constraintId) {
  const constraints = normalizeObjectConstraints(inputConstraints);
  const next = constraints.filter(item => item.id !== String(constraintId));
  if (next.length === constraints.length) return { changed: false, reason: 'Select an existing object constraint to remove.' };
  return { changed: true, constraints: next };
}

/** Move one constraint by one stack position without changing its authored settings. */
export function moveObjectConstraintRecord(inputConstraints, constraintId, direction) {
  const constraints = normalizeObjectConstraints(inputConstraints);
  const index = constraints.findIndex(item => item.id === String(constraintId));
  const delta = direction === 'up' ? -1 : direction === 'down' ? 1 : 0;
  const destination = index + delta;
  if (index < 0 || !delta) return { changed: false, reason: 'Select an existing constraint and choose Up or Down.' };
  if (destination < 0 || destination >= constraints.length) {
    return { changed: false, reason: `The constraint is already at the ${delta < 0 ? 'top' : 'bottom'} of its stack.` };
  }
  const [record] = constraints.splice(index, 1);
  constraints.splice(destination, 0, record);
  return { changed: true, constraints, constraint: record, fromIndex: index, toIndex: destination };
}

/** Stable dependency order. A target (and any parent) is evaluated before its dependent object. */
export function buildObjectConstraintEvaluationOrder(objectsInput, getObjectId, getConstraints, getAdditionalDependencies = null) {
  const objects = Array.isArray(objectsInput) ? objectsInput : [];
  const byId = new Map();
  for (const object of objects) {
    const id = String(getObjectId?.(object) ?? '').trim();
    if (id) byId.set(id, object);
  }
  const edges = new Map(objects.map(object => [object, new Set()]));
  const indegree = new Map(objects.map(object => [object, 0]));
  const addDependency = (dependency, dependent) => {
    if (!dependency || dependency === dependent || !edges.has(dependency) || !edges.has(dependent)) return;
    const outgoing = edges.get(dependency);
    if (outgoing.has(dependent)) return;
    outgoing.add(dependent);
    indegree.set(dependent, indegree.get(dependent) + 1);
  };
  for (const owner of objects) {
    if (owner.parent && edges.has(owner.parent)) addDependency(owner.parent, owner);
    for (const constraint of normalizeObjectConstraints(getConstraints?.(owner))) {
      if (!constraint.enabled || constraint.influence <= 0) continue;
      const target = byId.get(constraint.targetObjectId);
      if (target === owner) {
        return { ok: false, reason: 'A constraint cannot target the object that owns it; remove the self-reference before evaluation.', cyclic: [owner] };
      }
      if (target) addDependency(target, owner);
    }
    const additionalIds = getAdditionalDependencies?.(owner);
    for (const dependencyId of Array.isArray(additionalIds) ? additionalIds : []) {
      const target = byId.get(String(dependencyId || ''));
      if (target === owner) {
        return { ok: false, reason: 'A property driver cannot read from the object that owns its destination; choose another source mesh.', cyclic: [owner] };
      }
      if (target) addDependency(target, owner);
    }
  }
  const queue = objects.filter(object => indegree.get(object) === 0);
  const ordered = [];
  for (let index = 0; index < queue.length; index++) {
    const object = queue[index];
    ordered.push(object);
    for (const dependent of edges.get(object)) {
      const next = indegree.get(dependent) - 1;
      indegree.set(dependent, next);
      if (next === 0) queue.push(dependent);
    }
  }
  if (ordered.length !== objects.length) {
    const cyclic = objects.filter(object => indegree.get(object) > 0);
    return { ok: false, reason: 'These constraints create a dependency cycle. Remove a target link before adding the constraint.', cyclic };
  }
  return { ok: true, order: ordered };
}

function normalizeQuaternion(value) {
  const source = Array.isArray(value) && value.length === 4 ? value.map(Number) : [0, 0, 0, 1];
  if (!source.every(Number.isFinite)) return [0, 0, 0, 1];
  const length = Math.hypot(...source);
  return length > OBJECT_CONSTRAINT_LIMITS.quaternionEpsilon ? source.map(component => component / length) : [0, 0, 0, 1];
}

function slerpQuaternion(aInput, bInput, amount) {
  const a = normalizeQuaternion(aInput);
  let b = normalizeQuaternion(bInput);
  let dot = a.reduce((sum, value, index) => sum + value * b[index], 0);
  if (dot < 0) { b = b.map(value => -value); dot = -dot; }
  dot = Math.max(-1, Math.min(1, dot));
  if (dot > 0.9995) {
    const mixed = a.map((value, index) => value + (b[index] - value) * amount);
    return normalizeQuaternion(mixed);
  }
  const angle = Math.acos(dot), sine = Math.sin(angle);
  if (Math.abs(sine) < OBJECT_CONSTRAINT_LIMITS.quaternionEpsilon) return a;
  const first = Math.sin((1 - amount) * angle) / sine;
  const second = Math.sin(amount * angle) / sine;
  return normalizeQuaternion(a.map((value, index) => value * first + b[index] * second));
}

function quaternionToEulerXYZ(input) {
  const [x, y, z, w] = normalizeQuaternion(input);
  const sinr = 2 * (w * x + y * z);
  const cosr = 1 - 2 * (x * x + y * y);
  const roll = Math.atan2(sinr, cosr);
  const sinp = 2 * (w * y - z * x);
  const pitch = Math.abs(sinp) >= 1 ? Math.sign(sinp) * Math.PI / 2 : Math.asin(sinp);
  const siny = 2 * (w * z + x * y);
  const cosy = 1 - 2 * (y * y + z * z);
  return [roll, pitch, Math.atan2(siny, cosy)];
}

function eulerXYZToQuaternion([x, y, z]) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2);
  const s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  return normalizeQuaternion([
    s1 * c2 * c3 - c1 * s2 * s3,
    c1 * s2 * c3 + s1 * c2 * s3,
    c1 * c2 * s3 - s1 * s2 * c3,
    c1 * c2 * c3 + s1 * s2 * s3
  ]);
}

function shortestAngleDelta(from, to) {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta < -Math.PI) delta += Math.PI * 2;
  return delta;
}

function multiplyQuaternion(aInput, bInput) {
  const [ax, ay, az, aw] = normalizeQuaternion(aInput);
  const [bx, by, bz, bw] = normalizeQuaternion(bInput);
  return normalizeQuaternion([
    aw * bx + ax * bw + ay * bz - az * by,
    aw * by - ax * bz + ay * bw + az * bx,
    aw * bz + ax * by - ay * bx + az * bw,
    aw * bw - ax * bx - ay * by - az * bz
  ]);
}

function inverseQuaternion(input) {
  const [x, y, z, w] = normalizeQuaternion(input);
  return [-x, -y, -z, w];
}

/** Store the owner's current pose relative to a target for non-snapping Copy constraints. */
export function deriveObjectCopyConstraintOffset(ownerInput, targetInput) {
  const owner = normalizeConstraintTransform(ownerInput);
  const target = normalizeConstraintTransform(targetInput);
  if (!owner || !target) return null;
  return {
    position: owner.position.map((value, index) => value - target.position[index]),
    quaternion: multiplyQuaternion(inverseQuaternion(target.quaternion), owner.quaternion),
    scale: owner.scale.map((value, index) => value - target.scale[index])
  };
}

function axisVector(axis) {
  const token = String(axis || '').toLowerCase();
  const sign = token.startsWith('-') ? -1 : 1;
  const name = token.replace('-', '');
  const index = AXES.indexOf(name);
  if (index < 0) return null;
  const vector = [0, 0, 0];
  vector[index] = sign;
  return vector;
}

function dotVector(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function crossVector(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function normalizeVector3(value) {
  const length = Math.hypot(...value);
  return Number.isFinite(length) && length > 1e-10 ? value.map(component => component / length) : null;
}

function quaternionFromBasis(localRight, localUp, localTrack, worldRight, worldUp, worldTrack) {
  // R = [worldRight worldUp worldTrack] * transpose([localRight localUp localTrack]).
  const local = [localRight, localUp, localTrack];
  const world = [worldRight, worldUp, worldTrack];
  const m = Array.from({ length: 3 }, (_, row) => Array.from({ length: 3 }, (_, column) =>
    world.reduce((sum, basis, index) => sum + basis[row] * local[index][column], 0)));
  const trace = m[0][0] + m[1][1] + m[2][2];
  let x, y, z, w;
  if (trace > 0) {
    const s = Math.sqrt(trace + 1) * 2;
    w = 0.25 * s; x = (m[2][1] - m[1][2]) / s; y = (m[0][2] - m[2][0]) / s; z = (m[1][0] - m[0][1]) / s;
  } else if (m[0][0] > m[1][1] && m[0][0] > m[2][2]) {
    const s = Math.sqrt(Math.max(0, 1 + m[0][0] - m[1][1] - m[2][2])) * 2;
    x = 0.25 * s; y = (m[0][1] + m[1][0]) / s; z = (m[0][2] + m[2][0]) / s; w = (m[2][1] - m[1][2]) / s;
  } else if (m[1][1] > m[2][2]) {
    const s = Math.sqrt(Math.max(0, 1 + m[1][1] - m[0][0] - m[2][2])) * 2;
    x = (m[0][1] + m[1][0]) / s; y = 0.25 * s; z = (m[1][2] + m[2][1]) / s; w = (m[0][2] - m[2][0]) / s;
  } else {
    const s = Math.sqrt(Math.max(0, 1 + m[2][2] - m[0][0] - m[1][1])) * 2;
    x = (m[0][2] + m[2][0]) / s; y = (m[1][2] + m[2][1]) / s; z = 0.25 * s; w = (m[1][0] - m[0][1]) / s;
  }
  if (![x, y, z, w].every(Number.isFinite)) return null;
  return normalizeQuaternion([x, y, z, w]);
}

/** Aim a chosen local mesh axis at a world-space target while maintaining a deterministic roll/up basis. */
export function applyObjectTrackToConstraint(currentInput, targetInput, constraintInput) {
  const current = normalizeConstraintTransform(currentInput);
  const target = normalizeConstraintTransform(targetInput);
  const constraint = normalizeObjectConstraint(constraintInput);
  if (!current || !target || !constraint || constraint.type !== OBJECT_CONSTRAINT_TYPES.TRACK_TO || !constraint.enabled || constraint.influence <= 0) return current;
  const direction = normalizeVector3(target.position.map((value, index) => value - current.position[index]));
  if (!direction) return current;
  const track = axisVector(constraint.trackAxis);
  const up = axisVector(constraint.upAxis);
  if (!track || !up || Math.abs(dotVector(track, up)) > 1e-9) return current;
  const localRight = normalizeVector3(crossVector(up, track));
  const localUp = localRight && normalizeVector3(crossVector(track, localRight));
  let referenceUp = [0, 0, 1];
  if (Math.abs(dotVector(referenceUp, direction)) > 0.999) referenceUp = [0, 1, 0];
  const worldRight = normalizeVector3(crossVector(referenceUp, direction));
  const worldUp = worldRight && normalizeVector3(crossVector(direction, worldRight));
  if (!localRight || !localUp || !worldRight || !worldUp) return current;
  const desired = quaternionFromBasis(localRight, localUp, track, worldRight, worldUp, direction);
  if (!desired) return current;
  return {
    position: current.position.slice(),
    quaternion: slerpQuaternion(current.quaternion, desired, constraint.influence),
    scale: current.scale.slice()
  };
}

/** Pure TRS copy evaluator used by SceneDocument after resolving local/world space. */
export function applyObjectCopyConstraint(currentInput, targetInput, constraintInput) {
  const current = normalizeConstraintTransform(currentInput);
  const target = normalizeConstraintTransform(targetInput);
  const constraint = normalizeObjectConstraint(constraintInput);
  if (!current || !target || !constraint || !constraint.enabled || constraint.influence <= 0) return current;
  const amount = constraint.influence;
  const offset = constraint.maintainOffset ? (normalizeConstraintTransform(constraint.offset) || ZERO_OFFSET) : ZERO_OFFSET;
  const effectiveTarget = {
    position: target.position.map((value, index) => value + offset.position[index]),
    quaternion: constraint.maintainOffset ? multiplyQuaternion(target.quaternion, offset.quaternion) : target.quaternion,
    scale: target.scale.map((value, index) => value + offset.scale[index])
  };
  const next = {
    position: current.position.slice(),
    quaternion: current.quaternion.slice(),
    scale: current.scale.slice()
  };
  const copyLocation = constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_LOCATION || constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS;
  const copyRotation = constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_ROTATION || constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS;
  const copyScale = constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_SCALE || constraint.type === OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS;
  if (copyLocation) for (let axis = 0; axis < 3; axis++) {
    const key = AXES[axis];
    if (constraint.axes[key]) next.position[axis] += (effectiveTarget.position[axis] - current.position[axis]) * amount;
  }
  if (copyScale) for (let axis = 0; axis < 3; axis++) {
    const key = AXES[axis];
    if (constraint.axes[key]) next.scale[axis] += (effectiveTarget.scale[axis] - current.scale[axis]) * amount;
  }
  if (copyRotation) {
    if (AXES.every(axis => constraint.axes[axis])) next.quaternion = slerpQuaternion(current.quaternion, effectiveTarget.quaternion, amount);
    else {
      const from = quaternionToEulerXYZ(current.quaternion);
      const to = quaternionToEulerXYZ(effectiveTarget.quaternion);
      for (let axis = 0; axis < 3; axis++) if (constraint.axes[AXES[axis]]) {
        from[axis] += shortestAngleDelta(from[axis], to[axis]) * amount;
      }
      next.quaternion = eulerXYZToQuaternion(from);
    }
  }
  return normalizeConstraintTransform(next);
}


/** Clamp one TRS component set using independently enabled per-axis bounds. */
export function applyObjectLimitConstraint(currentInput, constraintInput) {
  const current = normalizeConstraintTransform(currentInput);
  const constraint = normalizeObjectConstraint(constraintInput);
  if (!current || !constraint || !LIMIT_TYPES.has(constraint.type) || !constraint.enabled || constraint.influence <= 0) return current;
  const values = constraint.type === OBJECT_CONSTRAINT_TYPES.LIMIT_LOCATION
    ? current.position.slice()
    : constraint.type === OBJECT_CONSTRAINT_TYPES.LIMIT_SCALE
      ? current.scale.slice()
      : quaternionToEulerXYZ(current.quaternion);
  const clamped = values.slice();
  for (let axis = 0; axis < 3; axis++) {
    const key = AXES[axis];
    if (constraint.limits.useMin[key]) clamped[axis] = Math.max(clamped[axis], constraint.limits.min[axis]);
    if (constraint.limits.useMax[key]) clamped[axis] = Math.min(clamped[axis], constraint.limits.max[axis]);
  }
  const amount = constraint.influence;
  const next = { position: current.position.slice(), quaternion: current.quaternion.slice(), scale: current.scale.slice() };
  if (constraint.type === OBJECT_CONSTRAINT_TYPES.LIMIT_LOCATION) {
    next.position = values.map((value, index) => value + (clamped[index] - value) * amount);
  } else if (constraint.type === OBJECT_CONSTRAINT_TYPES.LIMIT_SCALE) {
    next.scale = values.map((value, index) => value + (clamped[index] - value) * amount);
  } else {
    const euler = values.map((value, index) => value + shortestAngleDelta(value, clamped[index]) * amount);
    next.quaternion = eulerXYZToQuaternion(euler);
  }
  return normalizeConstraintTransform(next);
}


/** Blend the world-space pose produced by targetWorld × captured inverse toward the owner pose. */
export function applyObjectChildOfConstraint(currentInput, desiredInput, constraintInput) {
  const current = normalizeConstraintTransform(currentInput);
  const desired = normalizeConstraintTransform(desiredInput);
  const constraint = normalizeObjectConstraint(constraintInput);
  if (!current || !desired || !constraint || constraint.type !== OBJECT_CONSTRAINT_TYPES.CHILD_OF || !constraint.enabled || constraint.influence <= 0) return current;
  const amount = constraint.influence;
  return normalizeConstraintTransform({
    position: current.position.map((value, index) => value + (desired.position[index] - value) * amount),
    quaternion: slerpQuaternion(current.quaternion, desired.quaternion, amount),
    scale: current.scale.map((value, index) => value + (desired.scale[index] - value) * amount)
  });
}
