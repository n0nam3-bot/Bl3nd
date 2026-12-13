import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ARMATURE_LIMITS,
  addArmatureBoneRecord,
  buildArmatureBoneEvaluationOrder,
  createArmatureRecord,
  normalizeArmatureRecord,
  normalizeArmatureRecords,
  normalizeBonePose,
  reparentArmatureBoneRecord,
  removeArmatureBoneRecord,
  updateArmatureBoneRecord,
  updateArmatureRecord
} from '../src/core/ArmatureRig.js';

function rigWithRoot() {
  const result = createArmatureRecord({
    id: 'armature-a', name: 'Character', position: [2, 3, 4],
    bone: { id: 'root', name: 'Root', head: [0, 0, 0], tail: [0, 2, 0] }
  });
  assert.equal(result.ok, true);
  return result.armature;
}

test('armature records normalize bounded transforms, unique IDs and a starting bone', () => {
  const result = createArmatureRecord({ name: 'Character' });
  assert.equal(result.ok, true);
  assert.equal(result.armature.bones.length, 1);
  assert.deepEqual(result.armature.bones[0].head, [0, 0, 0]);
  assert.deepEqual(result.armature.bones[0].tail, [0, 1, 0]);
  assert.equal(result.armature.bones[0].pose.scale[0], 1);
  assert.equal(ARMATURE_LIMITS.armatures, 16);
  assert.equal(ARMATURE_LIMITS.bonesPerArmature, 64);
  assert.deepEqual(normalizeArmatureRecords([result.armature, result.armature]).map(item => item.id), [result.armature.id]);
});

test('adding connected children anchors their heads to parent tails', () => {
  const root = rigWithRoot();
  const result = addArmatureBoneRecord(root, { id: 'child', name: 'Child', parentId: 'root', connected: true });
  assert.equal(result.changed, true);
  assert.deepEqual(result.bone.head, [0, 2, 0]);
  assert.deepEqual(result.bone.tail, [0, 3, 0]);
  assert.equal(result.bone.parentId, 'root');
  assert.equal(result.bone.connected, true);
});

test('connected descendants follow rest-tail edits without changing their bone length', () => {
  const root = rigWithRoot();
  const child = addArmatureBoneRecord(root, { id: 'child', parentId: 'root', connected: true }).armature;
  const changed = updateArmatureBoneRecord(child, 'root', { tail: [0, 4, 0] });
  assert.equal(changed.changed, true);
  const nextChild = changed.armature.bones.find(item => item.id === 'child');
  assert.deepEqual(nextChild.head, [0, 4, 0]);
  assert.deepEqual(nextChild.tail, [0, 5, 0]);
  assert.equal(Math.hypot(...nextChild.tail.map((value, i) => value - nextChild.head[i])), 1);
});

test('bone pose channels remain separate from rest coordinates and normalize bounded values', () => {
  const root = rigWithRoot();
  const changed = updateArmatureBoneRecord(root, 'root', {
    pose: { location: [1, 2, 3], rotation: [0.2, -0.4, 0.6], scale: [2, 0.5, 1.25] }
  });
  assert.equal(changed.changed, true);
  assert.deepEqual(changed.bone.head, [0, 0, 0]);
  assert.deepEqual(changed.bone.tail, [0, 2, 0]);
  assert.deepEqual(changed.bone.pose.location, [1, 2, 3]);
  assert.deepEqual(changed.bone.pose.rotation, [0.2, -0.4, 0.6]);
  assert.deepEqual(normalizeBonePose({ location: [1e9, 0, 0], scale: [0, 1, 1] }), {
    location: [0, 0, 0], rotation: [0, 0, 0], scale: [1, 1, 1]
  });
});

test('bone evaluation order is parent-first even when child records are stored first', () => {
  const ordered = buildArmatureBoneEvaluationOrder([
    { id: 'child', parentId: 'parent' },
    { id: 'parent', parentId: null },
    { id: 'sibling', parentId: 'parent' }
  ]);
  assert.equal(ordered.ok, true);
  assert.deepEqual(ordered.order.map(bone => bone.id), ['parent', 'child', 'sibling']);
  assert.equal(ordered.depthById.get('parent'), 1);
  assert.equal(ordered.depthById.get('child'), 2);
  assert.equal(ordered.depthById.get('sibling'), 2);
  const maximum = Array.from({ length: ARMATURE_LIMITS.maximumDepth }, (_, index) => ({
    id: `level-${index}`, parentId: index ? `level-${index - 1}` : null
  }));
  assert.equal(buildArmatureBoneEvaluationOrder(maximum).ok, true);
});

test('bone parenting rejects self links, cycles, missing parents and excessive depth', () => {
  const root = rigWithRoot();
  const childResult = addArmatureBoneRecord(root, { id: 'child', parentId: 'root', connected: true });
  const grandResult = addArmatureBoneRecord(childResult.armature, { id: 'grand', parentId: 'child', connected: true });
  assert.equal(reparentArmatureBoneRecord(grandResult.armature, 'root', 'grand').changed, false);
  assert.equal(reparentArmatureBoneRecord(grandResult.armature, 'child', 'child').changed, false);
  assert.equal(reparentArmatureBoneRecord(grandResult.armature, 'child', 'missing').changed, false);
  const cyclic = grandResult.armature.bones.map(bone => bone.id === 'root' ? { ...bone, parentId: 'grand' } : bone);
  assert.equal(buildArmatureBoneEvaluationOrder(cyclic).ok, false);
  const deep = Array.from({ length: ARMATURE_LIMITS.maximumDepth + 1 }, (_, index) => ({
    id: `bone-${index}`, parentId: index ? `bone-${index - 1}` : null
  }));
  assert.equal(buildArmatureBoneEvaluationOrder(deep).ok, false);
});

test('reparenting supports independent roots and connected parent joins', () => {
  const root = rigWithRoot();
  const branch = addArmatureBoneRecord(root, { id: 'branch', name: 'Branch', head: [3, 0, 0], tail: [3, 1, 0] }).armature;
  const joined = reparentArmatureBoneRecord(branch, 'branch', 'root', true);
  assert.equal(joined.changed, true);
  assert.deepEqual(joined.bone.head, [0, 2, 0]);
  assert.deepEqual(joined.bone.tail, [0, 3, 0]);
  const independent = reparentArmatureBoneRecord(joined.armature, 'branch', null, false);
  assert.equal(independent.changed, true);
  assert.equal(independent.bone.parentId, null);
  assert.deepEqual(independent.bone.head, [0, 2, 0]);
});

test('a parent with children cannot be removed until those children are reparented or removed', () => {
  const root = rigWithRoot();
  const child = addArmatureBoneRecord(root, { id: 'child', parentId: 'root', connected: true }).armature;
  const blocked = removeArmatureBoneRecord(child, 'root');
  assert.equal(blocked.changed, false);
  assert.match(blocked.reason, /child bones/i);
  const removedChild = removeArmatureBoneRecord(child, 'child');
  assert.equal(removedChild.changed, true);
  assert.equal(removedChild.armature.bones.length, 1);
  assert.equal(removeArmatureBoneRecord(removedChild.armature, 'root').armature.bones.length, 0);
});

test('invalid bone lengths, bad references and unsafe armature transforms reject safely', () => {
  const root = rigWithRoot();
  assert.equal(updateArmatureBoneRecord(root, 'root', { tail: [0, 0, 0] }).changed, false);
  assert.equal(normalizeArmatureRecord({ ...root, bones: [{ id: 'a', parentId: 'missing', head: [0,0,0], tail: [0,1,0] }] }), null);
  assert.equal(updateArmatureRecord(root, { scale: [0, 1, 1] }).changed, false);
  assert.equal(normalizeArmatureRecord({ ...root, position: [Infinity, 0, 0] }).position[0], 0);
});
