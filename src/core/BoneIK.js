/** Bounded two-segment analytic IK records and a deterministic pole-vector solver. */
export const BONE_IK_LIMITS = Object.freeze({
  constraintsPerArmature: 16,
  idLength: 48,
  nameLength: 64,
  coordinate: 1e4,
  minimumLength: 1e-5,
  epsilon: 1e-7
});

const finiteVector = value => Array.isArray(value) && value.length === 3 &&
  value.every(component => Number.isFinite(Number(component)) && Math.abs(Number(component)) <= BONE_IK_LIMITS.coordinate)
  ? value.map(Number) : null;
const safeId = value => /^[a-zA-Z0-9_-]{1,48}$/.test(String(value || ''));
const safeObjectId = value => value == null || value === '' || /^object-[a-zA-Z0-9_-]{1,48}$/.test(String(value));
const cleanName = value => String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, BONE_IK_LIMITS.nameLength) || 'Two-Bone IK';
const sub = (a, b) => a.map((value, index) => value - b[index]);
const addScaled = (a, b, scale) => a.map((value, index) => value + b[index] * scale);
const dot = (a, b) => a.reduce((sum, value, index) => sum + value * b[index], 0);
const length = value => Math.hypot(...value);
const normalize = (value, fallback = [0, 1, 0]) => {
  const magnitude = length(value);
  return Number.isFinite(magnitude) && magnitude > BONE_IK_LIMITS.minimumLength
    ? value.map(component => component / magnitude) : fallback.slice();
};

/** Keep only constraints whose end bone is a direct child of the selected root. */
export function normalizeBoneIKConstraintRecords(input, bones) {
  if (!Array.isArray(input) || !Array.isArray(bones)) return [];
  const byId = new Map(bones.map(bone => [String(bone?.id || ''), bone]));
  const ids = new Set();
  const occupiedBones = new Set();
  const output = [];
  for (const source of input) {
    if (output.length >= BONE_IK_LIMITS.constraintsPerArmature) break;
    if (!source || typeof source !== 'object') continue;
    const id = String(source.id || '').trim();
    const rootBoneId = String(source.rootBoneId || '').trim();
    const endBoneId = String(source.endBoneId || '').trim();
    const root = byId.get(rootBoneId);
    const end = byId.get(endBoneId);
    const target = finiteVector(source.target);
    const pole = finiteVector(source.pole);
    const targetObjectId = safeObjectId(source.targetObjectId) ? (source.targetObjectId ? String(source.targetObjectId) : null) : null;
    const poleObjectId = safeObjectId(source.poleObjectId) ? (source.poleObjectId ? String(source.poleObjectId) : null) : null;
    if (!safeId(id) || ids.has(id) || !root || !end || end.parentId !== rootBoneId || rootBoneId === endBoneId ||
        occupiedBones.has(rootBoneId) || occupiedBones.has(endBoneId) || !target || !pole) continue;
    const influenceValue = Number(source.influence ?? 1);
    if (!Number.isFinite(influenceValue)) continue;
    const influence = Math.max(0, Math.min(1, influenceValue));
    const name = cleanName(source.name || `${root.name} → ${end.name}`);
    output.push({ id, name, rootBoneId, endBoneId, target, pole, targetObjectId, poleObjectId, influence, enabled: source.enabled !== false });
    ids.add(id);
    occupiedBones.add(rootBoneId);
    occupiedBones.add(endBoneId);
  }
  return output;
}

export function createTwoBoneIKConstraintRecord(armature, endBoneId, existingInput = armature?.ikConstraints || []) {
  const bones = Array.isArray(armature?.bones) ? armature.bones : [];
  const end = bones.find(bone => bone.id === String(endBoneId || ''));
  const root = end?.parentId ? bones.find(bone => bone.id === end.parentId) : null;
  if (!root || !end) return { ok: false, reason: 'Select a child bone with a valid parent to create a two-bone IK chain.' };
  const existing = normalizeBoneIKConstraintRecords(existingInput, bones);
  if (existing.length >= BONE_IK_LIMITS.constraintsPerArmature) {
    return { ok: false, reason: `An armature supports at most ${BONE_IK_LIMITS.constraintsPerArmature} two-bone IK constraints.` };
  }
  if (existing.some(item => item.rootBoneId === root.id || item.rootBoneId === end.id || item.endBoneId === root.id || item.endBoneId === end.id)) {
    return { ok: false, reason: 'One of these bones already belongs to another two-bone IK chain.' };
  }
  const usedIds = new Set(existing.map(item => item.id));
  let suffix = existing.length + 1;
  let id = `ik-${suffix}`;
  while (usedIds.has(id) && suffix < 1000) id = `ik-${++suffix}`;
  const midpoint = end.head.map((value, index) => (value + end.tail[index]) * 0.5);
  const chainLength = Math.max(BONE_IK_LIMITS.minimumLength, length(sub(end.head, root.head)));
  const record = {
    id,
    name: `${root.name} → ${end.name}`.slice(0, BONE_IK_LIMITS.nameLength),
    rootBoneId: root.id,
    endBoneId: end.id,
    target: end.tail.slice(),
    pole: [midpoint[0], midpoint[1], midpoint[2] + Math.max(0.5, chainLength)],
    targetObjectId: null,
    poleObjectId: null,
    influence: 1,
    enabled: true
  };
  return { ok: true, constraint: record, constraints: [...existing, record] };
}

export function updateTwoBoneIKConstraintRecord(input, constraintId, settings = {}, bones = []) {
  const current = normalizeBoneIKConstraintRecords(input, bones);
  const index = current.findIndex(item => item.id === String(constraintId || ''));
  if (index < 0) return { changed: false, reason: 'Select an existing two-bone IK constraint first.' };
  const source = settings && typeof settings === 'object' ? settings : {};
  const target = source.target === undefined ? current[index].target : finiteVector(source.target);
  const pole = source.pole === undefined ? current[index].pole : finiteVector(source.pole);
  const influenceValue = source.influence === undefined ? current[index].influence : Number(source.influence);
  const targetObjectId = source.targetObjectId === undefined ? current[index].targetObjectId : (source.targetObjectId == null || source.targetObjectId === '' ? null : String(source.targetObjectId));
  const poleObjectId = source.poleObjectId === undefined ? current[index].poleObjectId : (source.poleObjectId == null || source.poleObjectId === '' ? null : String(source.poleObjectId));
  if (!target || !pole || !Number.isFinite(influenceValue) || !safeObjectId(targetObjectId) || !safeObjectId(poleObjectId)) {
    return { changed: false, reason: 'IK target, pole and influence must contain finite values.' };
  }
  const next = {
    ...current[index],
    ...(source.name === undefined ? {} : { name: cleanName(source.name) }),
    target,
    pole,
    targetObjectId,
    poleObjectId,
    influence: Math.max(0, Math.min(1, influenceValue)),
    enabled: source.enabled === undefined ? current[index].enabled : source.enabled === true
  };
  if (JSON.stringify(next) === JSON.stringify(current[index])) return { changed: false, reason: 'The IK constraint already has those settings.' };
  const constraints = current.slice();
  constraints[index] = next;
  return { changed: true, constraints, constraint: next };
}

export function removeTwoBoneIKConstraintRecord(input, constraintId, bones = []) {
  const current = normalizeBoneIKConstraintRecords(input, bones);
  const id = String(constraintId || '');
  const constraints = current.filter(item => item.id !== id);
  if (constraints.length === current.length) return { changed: false, reason: 'Select an existing IK constraint to remove.' };
  return { changed: true, constraints, removedConstraintId: id };
}

/**
 * Solve a two-segment chain in world space. The pole point controls bend direction;
 * unreachable targets are clamped to the nearest reachable point without stretching.
 */
export function solveTwoBoneIK({ root, joint, end, target, pole }) {
  const fail = reason => ({ ok: false, reason, jointTarget: null, endTarget: null, reachable: false, rootLength: 0, endLength: 0 });
  const start = finiteVector(root);
  const currentJoint = finiteVector(joint);
  const currentEnd = finiteVector(end);
  const requestedTarget = finiteVector(target);
  const polePoint = finiteVector(pole);
  if (!start || !currentJoint || !currentEnd || !requestedTarget || !polePoint) return fail('IK points must be finite three-dimensional coordinates.');
  const rootVector = sub(currentJoint, start);
  const endVector = sub(currentEnd, currentJoint);
  const rootLength = length(rootVector);
  const endLength = length(endVector);
  if (rootLength < BONE_IK_LIMITS.minimumLength || endLength < BONE_IK_LIMITS.minimumLength) {
    return { ...fail('Both IK bones must have a non-zero evaluated length.'), rootLength, endLength };
  }
  let targetVector = sub(requestedTarget, start);
  let requestedDistance = length(targetVector);
  if (requestedDistance < BONE_IK_LIMITS.minimumLength) {
    targetVector = addScaled(rootVector, endVector, 1);
    requestedDistance = length(targetVector);
  }
  const direction = normalize(targetVector, [0, 1, 0]);
  const lowerReach = Math.abs(rootLength - endLength) + BONE_IK_LIMITS.epsilon;
  const upperReach = Math.max(lowerReach, rootLength + endLength - BONE_IK_LIMITS.epsilon);
  const distance = Math.max(lowerReach, Math.min(upperReach, requestedDistance));
  const endTarget = addScaled(start, direction, distance);
  const along = (rootLength * rootLength + distance * distance - endLength * endLength) / (2 * distance);
  const perpendicularLength = Math.sqrt(Math.max(0, rootLength * rootLength - along * along));
  const poleVector = sub(polePoint, start);
  const poleProjection = sub(poleVector, direction.map(value => value * dot(poleVector, direction)));
  let bend = normalize(poleProjection, [0, 0, 0]);
  if (length(bend) < 0.5) {
    const currentProjection = sub(rootVector, direction.map(value => value * dot(rootVector, direction)));
    bend = normalize(currentProjection, [0, 0, 0]);
  }
  if (length(bend) < 0.5) {
    const axes = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].sort((a, b) => Math.abs(dot(a, direction)) - Math.abs(dot(b, direction)));
    const fallback = sub(axes[0], direction.map(value => value * dot(axes[0], direction)));
    bend = normalize(fallback, [0, 0, 1]);
  }
  const jointTarget = addScaled(addScaled(start, direction, along), bend, perpendicularLength);
  const residual = length(sub(requestedTarget, endTarget));
  return {
    ok: jointTarget.every(Number.isFinite) && endTarget.every(Number.isFinite),
    reason: '',
    jointTarget,
    endTarget,
    reachable: residual <= Math.max(1e-5, requestedDistance * 1e-5),
    requestedDistance,
    solvedDistance: distance,
    rootLength,
    endLength
  };
}
