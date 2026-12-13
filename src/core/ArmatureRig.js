import { normalizeBoneAnimationKeyframes } from './BoneAnimation.js';
import { normalizeBoneIKConstraintRecords } from './BoneIK.js';
import { BONE_ANIMATION_NLA_LIMITS, normalizeBoneAnimationActions, normalizeBoneAnimationNLAStrips } from './BoneAnimationNLA.js';
/** Bounded editable armature/bone hierarchy records and pose channels for CPU skinning. */
export const ARMATURE_LIMITS = Object.freeze({
  armatures: 16,
  bonesPerArmature: 64,
  idLength: 48,
  nameLength: 64,
  coordinate: 1e4,
  minimumBoneLength: 1e-4,
  maximumBoneLength: 1e4,
  maximumDepth: 32,
  minimumPoseScale: 1e-3,
  maximumPoseScale: 1e3,
  maximumPoseRotation: Math.PI * 20
});

const finite = (value, fallback = 0) => {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
};
const clamp = (value, min, max, fallback) => Math.max(min, Math.min(max, finite(value, fallback)));
const cleanText = (value, fallback, maxLength) => {
  const text = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, maxLength);
  return text || fallback;
};
const validId = value => /^[a-zA-Z0-9_-]{1,48}$/.test(String(value || ''));

function vector3(value, fallback, min = -ARMATURE_LIMITS.coordinate, max = ARMATURE_LIMITS.coordinate) {
  if (!Array.isArray(value) || value.length !== 3) return fallback.slice();
  const result = value.map(item => Number(item));
  return result.every(item => Number.isFinite(item) && item >= min && item <= max) ? result : fallback.slice();
}

export function normalizeBonePose(input = {}) {
  const source = input && typeof input === 'object' ? input : {};
  return {
    location: vector3(source.location, [0, 0, 0]),
    rotation: vector3(source.rotation, [0, 0, 0], -ARMATURE_LIMITS.maximumPoseRotation, ARMATURE_LIMITS.maximumPoseRotation),
    scale: vector3(source.scale, [1, 1, 1], ARMATURE_LIMITS.minimumPoseScale, ARMATURE_LIMITS.maximumPoseScale)
  };
}

/** Return a stable parent-before-child order or a non-mutating validation failure. */
export function buildArmatureBoneEvaluationOrder(inputBones) {
  const bones = Array.isArray(inputBones) ? inputBones : [];
  const byId = new Map();
  for (const bone of bones) {
    const id = String(bone?.id || '');
    if (!validId(id) || byId.has(id)) return { ok: false, reason: 'Bone IDs must be unique and valid.' };
    byId.set(id, bone);
  }
  const state = new Map();
  const order = [];
  const depthById = new Map();
  const visit = (bone, depth) => {
    const id = String(bone.id);
    const status = state.get(id) || 0;
    if (status === 1) return { ok: false, reason: 'Bone parent links cannot contain a cycle.' };
    if (status === 2) return { ok: true };
    if (depth > ARMATURE_LIMITS.maximumDepth) return { ok: false, reason: `Bone hierarchies are limited to ${ARMATURE_LIMITS.maximumDepth} levels.` };
    state.set(id, 1);
    const parentId = bone.parentId == null || bone.parentId === '' ? null : String(bone.parentId);
    if (parentId) {
      const parent = byId.get(parentId);
      if (!parent) return { ok: false, reason: 'A bone references a missing parent.' };
      const result = visit(parent, depth + 1);
      if (!result.ok) return result;
      const nextDepth = (depthById.get(parentId) || 1) + 1;
      if (nextDepth > ARMATURE_LIMITS.maximumDepth) return { ok: false, reason: `Bone hierarchies are limited to ${ARMATURE_LIMITS.maximumDepth} levels.` };
      depthById.set(id, nextDepth);
    } else depthById.set(id, 1);
    state.set(id, 2);
    order.push(bone);
    return { ok: true };
  };
  for (const bone of bones) {
    const result = visit(bone, 1);
    if (!result.ok) return result;
  }
  return { ok: true, order, depthById };
}

function normalizeBone(input, fallbackId) {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id || fallbackId).trim();
  if (!validId(id)) return null;
  const head = vector3(input.head, [0, 0, 0]);
  const tail = vector3(input.tail, [0, 1, 0]);
  const length = Math.hypot(tail[0] - head[0], tail[1] - head[1], tail[2] - head[2]);
  if (!Number.isFinite(length) || length < ARMATURE_LIMITS.minimumBoneLength || length > ARMATURE_LIMITS.maximumBoneLength) return null;
  const parentId = input.parentId == null || input.parentId === '' ? null : String(input.parentId).trim();
  if (parentId && !validId(parentId)) return null;
  const keyframes = normalizeBoneAnimationKeyframes(input.keyframes);
  return {
    id,
    name: cleanText(input.name, 'Bone', ARMATURE_LIMITS.nameLength),
    parentId,
    connected: input.connected === true && Boolean(parentId),
    head,
    tail,
    roll: Math.round(clamp(input.roll, -Math.PI * 20, Math.PI * 20, 0) * 1e6) / 1e6,
    pose: normalizeBonePose(input.pose),
    ...(keyframes.length ? { keyframes } : {})
  };
}

function shiftVector(value, delta) {
  return value.map((component, index) => clamp(component + delta[index], -ARMATURE_LIMITS.coordinate, ARMATURE_LIMITS.coordinate, component));
}

/** Normalize IDs, links, connected joints, rest coordinates and pose channels. */
export function normalizeArmatureRecord(input, fallbackId = 'armature-1') {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id || fallbackId).trim();
  if (!validId(id)) return null;
  const sourceBones = Array.isArray(input.bones) ? input.bones.slice(0, ARMATURE_LIMITS.bonesPerArmature) : [];
  const bones = [];
  const used = new Set();
  for (let index = 0; index < sourceBones.length; index++) {
    const bone = normalizeBone(sourceBones[index], `bone-${index + 1}`);
    if (!bone || used.has(bone.id)) continue;
    used.add(bone.id);
    bones.push(bone);
  }
  for (const bone of bones) {
    if (bone.parentId && !used.has(bone.parentId)) return null;
    if (bone.parentId === bone.id) return null;
  }
  const orderResult = buildArmatureBoneEvaluationOrder(bones);
  if (!orderResult.ok) return null;
  const byId = new Map(bones.map(bone => [bone.id, bone]));
  for (const bone of orderResult.order) {
    const parent = bone.parentId ? byId.get(bone.parentId) : null;
    if (bone.connected && parent) {
      const delta = parent.tail.map((component, index) => component - bone.head[index]);
      bone.head = parent.tail.slice();
      bone.tail = shiftVector(bone.tail, delta);
    }
    const length = Math.hypot(
      bone.tail[0] - bone.head[0], bone.tail[1] - bone.head[1], bone.tail[2] - bone.head[2]
    );
    if (!Number.isFinite(length) || length < ARMATURE_LIMITS.minimumBoneLength || length > ARMATURE_LIMITS.maximumBoneLength) return null;
  }
  const names = new Set();
  for (const bone of bones) {
    const base = bone.name;
    let name = base;
    for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) name = `${base.slice(0, 58)}.${String(suffix).padStart(3, '0')}`;
    bone.name = name;
    names.add(name.toLowerCase());
  }
  const boneActions = normalizeBoneAnimationActions(input.boneActions, bones);
  const boneNlaStrips = normalizeBoneAnimationNLAStrips(input.boneNlaStrips, boneActions);
  return {
    id,
    name: cleanText(input.name, 'Armature', ARMATURE_LIMITS.nameLength),
    position: vector3(input.position, [0, 0, 0]),
    rotation: vector3(input.rotation, [0, 0, 0], -Math.PI * 20, Math.PI * 20),
    scale: vector3(input.scale, [1, 1, 1], ARMATURE_LIMITS.minimumPoseScale, ARMATURE_LIMITS.maximumPoseScale),
    visible: input.visible !== false,
    bones,
    ikConstraints: normalizeBoneIKConstraintRecords(input.ikConstraints, bones),
    boneActions,
    boneNlaStrips
  };
}

export function normalizeArmatureRecords(input) {
  if (!Array.isArray(input)) return [];
  const result = [];
  const ids = new Set();
  let sceneStripCount = 0;
  for (const source of input) {
    if (result.length >= ARMATURE_LIMITS.armatures) break;
    const record = normalizeArmatureRecord(source, `armature-${result.length + 1}`);
    if (!record || ids.has(record.id)) continue;
    const availableStrips = Math.max(0, BONE_ANIMATION_NLA_LIMITS.stripsPerScene - sceneStripCount);
    if (record.boneNlaStrips.length > availableStrips) record.boneNlaStrips = record.boneNlaStrips.slice(0, availableStrips);
    sceneStripCount += record.boneNlaStrips.length;
    ids.add(record.id);
    result.push(record);
  }
  return result;
}

export function createArmatureRecord(input = {}, existingInput = []) {
  const existing = normalizeArmatureRecords(existingInput);
  if (existing.length >= ARMATURE_LIMITS.armatures) return { ok: false, reason: `A scene can contain at most ${ARMATURE_LIMITS.armatures} armatures.` };
  const names = new Set(existing.map(record => record.name.toLowerCase()));
  const baseName = cleanText(input.name, 'Armature', ARMATURE_LIMITS.nameLength);
  let name = baseName;
  for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) name = `${baseName.slice(0, 55)} ${suffix}`;
  const usedIds = new Set(existing.map(record => record.id));
  let id = String(input.id || '').trim();
  if (!validId(id) || usedIds.has(id)) {
    let suffix = existing.length + 1;
    do { id = `armature-${suffix++}`; } while (usedIds.has(id) && suffix < 1000);
  }
  const firstBone = normalizeBone(input.bone || { id: 'bone-1', name: 'Bone', head: [0, 0, 0], tail: [0, 1, 0] }, 'bone-1');
  const record = normalizeArmatureRecord({ ...input, id, name, bones: firstBone ? [firstBone] : [] }, id);
  if (!record) return { ok: false, reason: 'The armature transform or starting bone is invalid.' };
  return { ok: true, armature: record, armatures: [...existing, record] };
}

export function addArmatureBoneRecord(inputArmature, inputBone = {}) {
  const armature = normalizeArmatureRecord(inputArmature);
  if (!armature) return { changed: false, reason: 'Select a valid armature before adding a bone.' };
  if (armature.bones.length >= ARMATURE_LIMITS.bonesPerArmature) return { changed: false, reason: `An armature can contain at most ${ARMATURE_LIMITS.bonesPerArmature} bones.` };
  const parentId = inputBone.parentId == null || inputBone.parentId === '' ? null : String(inputBone.parentId);
  const parent = parentId ? armature.bones.find(bone => bone.id === parentId) : null;
  if (parentId && !parent) return { changed: false, reason: 'Choose an existing parent bone.' };
  const head = vector3(inputBone.head, parent ? parent.tail : [0, 0, 0]);
  const tail = vector3(inputBone.tail, [head[0], head[1] + 1, head[2]]);
  const usedIds = new Set(armature.bones.map(bone => bone.id));
  let id = String(inputBone.id || '').trim();
  if (!validId(id) || usedIds.has(id)) {
    let suffix = armature.bones.length + 1;
    do { id = `bone-${suffix++}`; } while (usedIds.has(id) && suffix < 1000);
  }
  const names = new Set(armature.bones.map(bone => bone.name.toLowerCase()));
  const baseName = cleanText(inputBone.name, parent ? 'Child Bone' : 'Bone', ARMATURE_LIMITS.nameLength);
  let name = baseName;
  for (let suffix = 2; names.has(name.toLowerCase()) && suffix < 1000; suffix++) name = `${baseName.slice(0, 56)} ${suffix}`;
  const bone = normalizeBone({ ...inputBone, id, name, parentId, head, tail, connected: inputBone.connected === true && Boolean(parentId) }, id);
  if (!bone) return { changed: false, reason: 'The new bone must have finite endpoints and a valid length.' };
  const next = normalizeArmatureRecord({ ...armature, bones: [...armature.bones, bone] }, armature.id);
  if (!next) return { changed: false, reason: 'The new bone would create an invalid hierarchy or exceed its depth limit.' };
  return { changed: true, armature: next, bone: next.bones.find(item => item.id === id) };
}

export function updateArmatureBoneRecord(inputArmature, boneId, settings = {}) {
  const armature = normalizeArmatureRecord(inputArmature);
  if (!armature) return { changed: false, reason: 'The armature data is invalid.' };
  const index = armature.bones.findIndex(bone => bone.id === String(boneId));
  if (index < 0) return { changed: false, reason: 'Select an existing bone before editing it.' };
  const current = armature.bones[index];
  const nextBone = normalizeBone({ ...current, ...settings, id: current.id, parentId: current.parentId }, current.id);
  if (!nextBone) return { changed: false, reason: 'Bone endpoints or pose values are invalid.' };
  const bones = armature.bones.map((bone, boneIndex) => boneIndex === index ? nextBone : bone);
  const next = normalizeArmatureRecord({ ...armature, bones }, armature.id);
  if (!next) return { changed: false, reason: 'This edit would invalidate the bone hierarchy or create a zero/oversized bone.' };
  if (JSON.stringify(next.bones) === JSON.stringify(armature.bones)) return { changed: false, reason: 'The bone already has those settings.' };
  return { changed: true, armature: next, bone: next.bones.find(bone => bone.id === current.id) };
}

export function reparentArmatureBoneRecord(inputArmature, boneId, parentId = null, connected = false) {
  const armature = normalizeArmatureRecord(inputArmature);
  if (!armature) return { changed: false, reason: 'The armature data is invalid.' };
  const index = armature.bones.findIndex(bone => bone.id === String(boneId));
  if (index < 0) return { changed: false, reason: 'Select an existing bone to reparent.' };
  const current = armature.bones[index];
  const nextParentId = parentId == null || parentId === '' ? null : String(parentId);
  if (nextParentId === current.id) return { changed: false, reason: 'A bone cannot be parented to itself.' };
  if (nextParentId && !armature.bones.some(bone => bone.id === nextParentId)) return { changed: false, reason: 'Choose an existing parent bone.' };
  if (current.parentId === nextParentId && current.connected === (connected === true && Boolean(nextParentId))) return { changed: false, reason: 'The bone already has that parent relationship.' };
  const bones = armature.bones.map((bone, boneIndex) => boneIndex === index
    ? { ...bone, parentId: nextParentId, connected: connected === true && Boolean(nextParentId) }
    : bone);
  const next = normalizeArmatureRecord({ ...armature, bones }, armature.id);
  if (!next) return { changed: false, reason: 'That parent would create a cycle or exceed the hierarchy depth limit.' };
  return { changed: true, armature: next, bone: next.bones.find(bone => bone.id === current.id) };
}

export function removeArmatureBoneRecord(inputArmature, boneId) {
  const armature = normalizeArmatureRecord(inputArmature);
  if (!armature) return { changed: false, reason: 'The armature data is invalid.' };
  const id = String(boneId);
  const bone = armature.bones.find(item => item.id === id);
  if (!bone) return { changed: false, reason: 'Select an existing bone to remove.' };
  if (armature.bones.some(item => item.parentId === id)) return { changed: false, reason: 'Remove or reparent child bones before removing this bone.' };
  const next = normalizeArmatureRecord({ ...armature, bones: armature.bones.filter(item => item.id !== id) }, armature.id);
  if (!next) return { changed: false, reason: 'The remaining armature hierarchy is invalid.' };
  return { changed: true, armature: next, removedBoneId: id };
}

export function updateArmatureRecord(inputArmature, settings = {}) {
  const current = normalizeArmatureRecord(inputArmature);
  if (!current) return { changed: false, reason: 'The armature data is invalid.' };
  const next = normalizeArmatureRecord({ ...current, ...settings, id: current.id, bones: current.bones }, current.id);
  if (!next) return { changed: false, reason: 'The armature object transform is invalid.' };
  if (JSON.stringify(next) === JSON.stringify(current)) return { changed: false, reason: 'The armature already has those settings.' };
  return { changed: true, armature: next };
}
