import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_OBJECT_PARENT_DEPTH,
  isObjectAncestor,
  getSceneObjectDepth,
  isObjectHierarchyVisible,
  getWorldPreservingLocalTransform,
  normalizeObjectParentIndices
} from '../src/core/ObjectParenting.js';

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { Object.assign(this, { x, y, z }); }
  clone() { return new Vec3(this.x, this.y, this.z); }
  toArray() { return [this.x, this.y, this.z]; }
}
class Quaternion {
  constructor(x = 0, y = 0, z = 0, w = 1) { Object.assign(this, { x, y, z, w }); }
  clone() { return new Quaternion(this.x, this.y, this.z, this.w); }
  toArray() { return [this.x, this.y, this.z, this.w]; }
}
class Matrix4 {
  constructor(elements = null, determinant = 1) {
    this.elements = elements ? [...elements] : [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    this._determinant = determinant;
  }
  clone() { return new Matrix4(this.elements, this._determinant); }
  determinant() { return this._determinant; }
  invert() {
    this.elements[12] *= -1; this.elements[13] *= -1; this.elements[14] *= -1;
    return this;
  }
  multiply(matrix) {
    this.elements[12] += matrix.elements[12];
    this.elements[13] += matrix.elements[13];
    this.elements[14] += matrix.elements[14];
    for (let i = 0; i < 16; i++) if (![12,13,14].includes(i)) this.elements[i] = matrix.elements[i];
    return this;
  }
  decompose(position, quaternion, scale) {
    position.x = this.elements[12]; position.y = this.elements[13]; position.z = this.elements[14];
    quaternion.x = 0; quaternion.y = 0; quaternion.z = 0; quaternion.w = 1;
    scale.x = 1; scale.y = 1; scale.z = 1;
    return this;
  }
  identity() {
    this.elements = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    return this;
  }
  compose(position, quaternion, scale) {
    this.elements[12] = position.x; this.elements[13] = position.y; this.elements[14] = position.z;
    return this;
  }
}
const identityMatrix = (x = 0, y = 0, z = 0, determinant = 1) => {
  const matrix = new Matrix4(null, determinant);
  matrix.elements[12] = x; matrix.elements[13] = y; matrix.elements[14] = z;
  return matrix;
};
function transformObject(name, worldMatrix = identityMatrix()) {
  return {
    isObject3D: true, name, parent: null, visible: true,
    position: new Vec3(), quaternion: new Quaternion(), scale: new Vec3(1,1,1), matrixWorld: worldMatrix,
    updateWorldMatrix() {}
  };
}

test('object ancestor resolution follows only the real parent chain and guards cycles', () => {
  const root = { name: 'Root', parent: null };
  const middle = { name: 'Middle', parent: root };
  const leaf = { name: 'Leaf', parent: middle };
  assert.equal(isObjectAncestor(root, leaf), true);
  assert.equal(isObjectAncestor(middle, leaf), true);
  assert.equal(isObjectAncestor(leaf, root), false);
  assert.equal(isObjectAncestor(root, root), false);
  middle.parent = leaf;
  assert.equal(isObjectAncestor({ name: 'Elsewhere' }, leaf), true, 'a corrupt cycle is never treated as a safe non-ancestor chain');
  assert.equal(getSceneObjectDepth(leaf, [root, middle, leaf]), null);
});

test('scene object depth ignores the document content container and counts only managed ancestors', () => {
  const content = { name: 'Scene Objects', parent: null };
  const root = { name: 'Root', parent: content };
  const child = { name: 'Child', parent: root };
  const grandchild = { name: 'Grandchild', parent: child };
  assert.equal(getSceneObjectDepth(root, [root, child, grandchild]), 0);
  assert.equal(getSceneObjectDepth(child, [root, child, grandchild]), 1);
  assert.equal(getSceneObjectDepth(grandchild, [root, child, grandchild]), 2);
});

test('hidden ancestors make descendants ineligible even when the child visibility bit remains true', () => {
  const parent = { visible: false, parent: null };
  const child = { visible: true, parent };
  const grandchild = { visible: true, parent: child };
  assert.equal(isObjectHierarchyVisible(parent), false);
  assert.equal(isObjectHierarchyVisible(child), false);
  assert.equal(isObjectHierarchyVisible(grandchild), false);
  parent.visible = true;
  assert.equal(isObjectHierarchyVisible(grandchild), true);
  grandchild.parent = grandchild;
  assert.equal(isObjectHierarchyVisible(grandchild), false, 'corrupt visibility cycles fail closed');
});

test('world-preserving local transform subtracts the new parent world translation', () => {
  const parent = transformObject('Parent', identityMatrix(10, -4, 2));
  const child = transformObject('Child', identityMatrix(22, 3, 8));
  const result = getWorldPreservingLocalTransform(child, parent);
  assert.ok(result);
  assert.deepEqual(result.position.toArray(), [12, 7, 6]);
  assert.deepEqual(result.quaternion.toArray(), [0,0,0,1]);
  assert.deepEqual(result.scale.toArray(), [1,1,1]);
});

test('world-preserving transform rejects non-object parents, singular parents, cycles and unrepresentable shear', () => {
  const parent = transformObject('Parent');
  const child = transformObject('Child', identityMatrix(2, 3, 4));
  assert.equal(getWorldPreservingLocalTransform(child, {}), null);
  assert.equal(getWorldPreservingLocalTransform(child, transformObject('Singular', identityMatrix(0,0,0,0))), null);
  parent.parent = child;
  assert.equal(getWorldPreservingLocalTransform(child, parent), null);
  parent.parent = null;
  const sheared = identityMatrix(2, 3, 4);
  sheared.elements[4] = 0.25;
  child.matrixWorld = sheared;
  assert.equal(getWorldPreservingLocalTransform(child, parent), null);
});

test('serialized parent links discard self references, dangling indices and deterministically break cycles', () => {
  const records = [
    { parentIndex: -1 },
    { parentIndex: 0 },
    { parentIndex: 1 },
    { parentIndex: 3 },
    { parentIndex: 99 },
    { parentIndex: '0' }
  ];
  assert.deepEqual(normalizeObjectParentIndices(records), [-1, 0, 1, -1, -1, -1]);
});

test('serialized parent normalization enforces the bounded hierarchy depth', () => {
  const records = Array.from({ length: MAX_OBJECT_PARENT_DEPTH + 4 }, (_, index) => ({ parentIndex: index ? index - 1 : -1 }));
  const parents = normalizeObjectParentIndices(records);
  for (let index = 0; index < parents.length; index++) {
    let depth = 0, current = index;
    while (parents[current] >= 0) { depth++; current = parents[current]; }
    assert.ok(depth <= MAX_OBJECT_PARENT_DEPTH);
  }
});
