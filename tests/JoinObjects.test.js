import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import {
  MAX_JOIN_MATERIAL_SLOTS,
  MAX_JOIN_OBJECTS,
  MAX_JOIN_VERTICES,
  buildJoinObjectsCandidate,
  faceMaterialTopologySignature
} from '../src/core/JoinObjects.js';

const TRIANGLE_POSITIONS = [[0, 0, 0], [1, 0, 0], [0, 1, 0]];
const TRIANGLE_FACES = [[0, 1, 2]];

function translationMatrix(x = 0, y = 0, z = 0, sx = 1, sy = 1, sz = 1) {
  return { elements: [sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, x, y, z, 1] };
}
function material(color = 0xffffff) {
  return {
    isMaterial: true, color: { value: color, setHex(value) { this.value = value; } },
    roughness: 0.5, metalness: 0, map: null, normalMap: null, roughnessMap: null,
    metalnessMap: null, alphaMap: null, aoMap: null, lightMap: null, bumpMap: null,
    displacementMap: null, emissiveMap: null, envMap: null, specularMap: null,
    clone() { return material(this.color.value); }, dispose() { this.disposed = true; }
  };
}
function makeMesh(name, { matrix = translationMatrix(), faces = TRIANGLE_FACES, positions = TRIANGLE_POSITIONS, materials = [material()], parent = null } = {}) {
  const hem = new HalfEdgeMesh(positions, faces);
  hem.validateTopology();
  return {
    isMesh: true, isObject3D: true, name, parent, visible: true,
    position: { x: matrix.elements[12], y: matrix.elements[13], z: matrix.elements[14], clone() { return { ...this, clone: this.clone }; }, toArray() { return [this.x, this.y, this.z]; } },
    quaternion: { x: 0, y: 0, z: 0, w: 1, clone() { return { ...this, clone: this.clone }; }, toArray() { return [0, 0, 0, 1]; } },
    scale: { x: matrix.elements[0], y: matrix.elements[5], z: matrix.elements[10], clone() { return { ...this, clone: this.clone }; }, toArray() { return [this.x, this.y, this.z]; } },
    matrixWorld: new Matrix(matrix.elements), updateWorldMatrix() {},
    geometry: { morphAttributes: {}, getAttribute() { return null; } },
    material: materials.length === 1 ? materials[0] : materials,
    userData: { hem, modifiers: [] },
    children: [],
    add(child) { child.parent?.remove?.(child); child.parent = this; this.children.push(child); },
    remove(child) { this.children = this.children.filter(item => item !== child); child.parent = null; },
    removeFromParent() { this.parent?.remove?.(this); }
  };
}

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
class Matrix {
  constructor(elements) { this.elements = [...elements]; }
  clone() { return new Matrix(this.elements); }
  invert() {
    const e = this.elements;
    // The child-preservation fixture uses translation-only matrices.
    e[12] *= -1; e[13] *= -1; e[14] *= -1;
    return this;
  }
  multiply(other) {
    const a = this.elements, b = other.elements, out = new Array(16).fill(0);
    for (let column = 0; column < 4; column++) for (let row = 0; row < 4; row++) {
      for (let inner = 0; inner < 4; inner++) out[column * 4 + row] += a[inner * 4 + row] * b[column * 4 + inner];
    }
    this.elements = out;
    return this;
  }
  determinant() { return 1; }
  decompose(position, quaternion, scale) {
    position.x = this.elements[12]; position.y = this.elements[13]; position.z = this.elements[14];
    quaternion.x = 0; quaternion.y = 0; quaternion.z = 0; quaternion.w = 1;
    scale.x = 1; scale.y = 1; scale.z = 1;
  }
  identity() { this.elements = [...translationMatrix().elements]; return this; }
  compose(position) { this.elements[12] = position.x; this.elements[13] = position.y; this.elements[14] = position.z; return this; }
}
function makeChild(name, parent, position = [1, 2, 3]) {
  const child = {
    isObject3D: true, name, parent,
    position: new Vec3(...position), quaternion: new Quaternion(), scale: new Vec3(1, 1, 1),
    matrixWorld: new Matrix(translationMatrix(...position).elements),
    updateWorldMatrix() {}, updateMatrix() {},
  };
  return child;
}
function build(objects, active = objects[0], selected = objects) {
  return buildJoinObjectsCandidate({ objects, selectedObjects: new Set(selected), activeObject: active });
}

 test('join candidate converts source vertices into active-local space without welding disconnected meshes', () => {
  const active = makeMesh('Active');
  const second = makeMesh('Second', { matrix: translationMatrix(5, -2, 3) });
  const result = build([active, second], active);
  assert.equal(result.changed, true);
  assert.equal(result.summary.objectCount, 2);
  assert.equal(result.candidate.positions.length, 6);
  assert.equal(result.candidate.faces.length, 2);
  assert.deepEqual(result.candidate.positions.slice(3), [[5, -2, 3], [6, -2, 3], [5, -1, 3]]);
  assert.deepEqual(result.candidate.faces, [[0, 1, 2], [3, 4, 5]]);
  assert.equal(result.candidate.validateTopology().valid, true);
});

test('join candidate handles rotated and non-uniformly scaled active transforms without world-space drift', () => {
  const activeMatrix = { elements: [0, 2, 0, 0, -3, 0, 0, 0, 0, 0, 4, 0, 3, 4, 0, 1] };
  const active = makeMesh('Active', { matrix: activeMatrix });
  const second = makeMesh('Second', { matrix: translationMatrix(9, 10, 12) });
  const result = build([active, second], active);
  assert.equal(result.changed, true);
  const approx = result.candidate.positions.slice(3);
  const expected = [[3, -2, 3], [3, -7 / 3, 3], [3.5, -2, 3]];
  for (let vertex = 0; vertex < expected.length; vertex++) {
    for (let axis = 0; axis < 3; axis++) assert.ok(Math.abs(approx[vertex][axis] - expected[vertex][axis]) < 1e-9);
  }
});

test('join candidate reverses winding for negative-determinant source transforms', () => {
  const active = makeMesh('Active');
  const mirrored = makeMesh('Mirrored', { matrix: translationMatrix(0, 0, 0, -1, 1, 1) });
  const result = build([active, mirrored], active);
  assert.equal(result.changed, true);
  assert.deepEqual(result.candidate.faces[1], [5, 4, 3]);
  assert.equal(result.candidate.validateTopology().valid, true);
});

test('join remaps each source face material slot into one combined material table', () => {
  const firstSlots = [material(0xff0000), material(0x00ff00)];
  const first = makeMesh('First', { materials: firstSlots, faces: [[0, 1, 2], [0, 2, 3]], positions: [[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0]] });
  first.userData.bl3ndFaceMaterialIndices = [1, 0];
  first.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(first.userData.hem);
  const second = makeMesh('Second', { matrix: translationMatrix(3), materials: [material(0x0000ff)] });
  const result = build([first, second], first);
  assert.equal(result.changed, true);
  assert.equal(result.materials.length, 3);
  assert.deepEqual(result.faceMaterialIndices, [1, 0, 2]);
  assert.deepEqual(result.sourceRecords.map(item => item.materialOffset), [0, 2]);
});

test('join rejects a selected parent and descendant rather than double-counting hierarchy', () => {
  const content = { visible: true, parent: null };
  const parent = makeMesh('Parent', { parent: content });
  const child = makeMesh('Child', { parent });
  const result = build([parent, child], parent);
  assert.equal(result.changed, false);
  assert.match(result.reason, /parent object together with one of its descendants/i);
});

test('join rejects differing source parents, hidden ancestors, locked meshes and non-Object Mode structures', () => {
  const rootA = { visible: true }, rootB = { visible: true };
  const a = makeMesh('A', { parent: rootA });
  const b = makeMesh('B', { parent: rootB });
  assert.match(build([a, b], a).reason, /share the same object parent/i);

  const hiddenRoot = { visible: false };
  const hidden = makeMesh('Hidden', { parent: hiddenRoot });
  const peer = makeMesh('Peer', { parent: hiddenRoot });
  assert.match(build([hidden, peer], hidden).reason, /hidden or selection-locked/i);

  peer.parent = hiddenRoot; peer.userData.selectionLocked = true;
  assert.match(build([hidden, peer], hidden).reason, /hidden or selection-locked/i);
});

test('join rejects modifiers, generated geometry, UV/custom data and texture-mapped materials before staging', () => {
  for (const mutate of [
    mesh => { mesh.userData.modifiers = [{ type: 'bevel' }]; },
    mesh => { mesh.userData.bl3ndEnvironmentType = 'ground'; },
    mesh => { mesh.geometry.getAttribute = name => name === 'uv' ? {} : null; },
    mesh => { mesh.geometry.morphAttributes.position = [{}]; },
    mesh => { mesh.material.map = {}; }
  ]) {
    const a = makeMesh('A'), b = makeMesh('B');
    mutate(b);
    const result = build([a, b], a);
    assert.equal(result.changed, false);
    assert.match(result.reason, /B/);
  }
});

test('join rejects invalid topology, stale material indices, singular target transforms and size budgets', () => {
  const a = makeMesh('A');
  const b = makeMesh('B');
  b.userData.bl3ndFaceMaterialIndices = [7];
  b.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(b.userData.hem);
  assert.match(build([a, b], a).reason, /invalid per-face material/i);

  const singular = makeMesh('Singular', { matrix: translationMatrix(0, 0, 0, 0, 1, 1) });
  assert.match(build([singular, makeMesh('Peer')], singular).reason, /singular/i);

  const many = Array.from({ length: MAX_JOIN_OBJECTS + 1 }, (_, index) => makeMesh(`Mesh ${index}`));
  assert.match(build(many).reason, new RegExp(`${MAX_JOIN_OBJECTS}`));
  assert.ok(MAX_JOIN_VERTICES > 0 && MAX_JOIN_MATERIAL_SLOTS > 0);
});

test('join preflights retained direct children and rejects an unrepresentable child transform', () => {
  const content = { visible: true, parent: null };
  const source = makeMesh('Source', { parent: content });
  const active = makeMesh('Active', { parent: content, matrix: translationMatrix(5, 0, 0) });
  const child = makeChild('Child', source, [1, 2, 3]);
  source.children.push(child);
  source.updateWorldMatrix = () => {};
  active.updateWorldMatrix = () => {};
  const result = build([source, active, child], active, [source, active]);
  assert.equal(result.changed, true);
  assert.equal(result.childPlans.length, 1);
  assert.equal(result.childPlans[0].child, child);
  assert.deepEqual(result.childPlans[0].transform.position.toArray(), [-4, 2, 3]);

  const shearedChild = makeChild('Unsafe Child', source, [1, 2, 3]);
  shearedChild.matrixWorld.elements[4] = 0.25;
  source.children = [shearedChild];
  const rejected = build([source, active, shearedChild], active, [source, active]);
  assert.equal(rejected.changed, false);
  assert.match(rejected.reason, /unsupported shear/i);
});


test('join rejects corrupt cyclic ancestry and malformed imported mesh records without throwing', () => {
  const a = makeMesh('Cycle A');
  const b = makeMesh('Cycle B');
  const c = { visible: true, parent: null };
  const d = { visible: true, parent: c };
  c.parent = d;
  a.parent = c;
  b.parent = c;
  const cycleResult = build([a, b], a);
  assert.equal(cycleResult.changed, false);
  assert.match(cycleResult.reason, /hidden or selection-locked|cyclic/i);

  const malformed = makeMesh('Malformed');
  malformed.userData.hem.validateTopology = () => { throw new Error('corrupt topology record'); };
  const malformedResult = build([makeMesh('Active'), malformed]);
  assert.equal(malformedResult.changed, false);
  assert.match(malformedResult.reason, /could not validate.*corrupt topology record/i);
});
