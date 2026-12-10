import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { MeshOperators } from '../src/operators/MeshOperators.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [mainSource, helpSource, handoffSource] = await Promise.all([
  read('../src/main.js'), read('../index.html'), read('../HANDOFF.md')
]);

function makeGrid(name, width = 2, height = 1, { liftCenter = 0, mode = 'face', selected = true } = {}) {
  const positions = [];
  for (let y = 0; y <= height; y++) {
    for (let x = 0; x <= width; x++) {
      const center = x === Math.floor(width / 2) && y === Math.floor(height / 2);
      positions.push([x, y, center ? liftCenter : 0]);
    }
  }
  const id = (x, y) => y * (width + 1) + x;
  const faces = [];
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    faces.push([id(x, y), id(x + 1, y), id(x + 1, y + 1), id(x, y + 1)]);
  }
  const hem = new HalfEdgeMesh(positions, faces);
  hem.setSelectionMode(mode);
  if (selected && mode === 'face') hem.faceSelection = new Set(faces.map((_, index) => index));
  if (selected && mode === 'vertex') hem.vertexSelection = new Set([id(1, 1)]);
  if (selected && mode === 'edge') {
    const shared = hem.edges.find(edge => edge.vertices.includes(id(1, 0)) && edge.vertices.includes(id(1, 1)));
    hem.edgeSelection = new Set(shared ? [shared.id] : []);
  }
  return { name, visible: true, userData: { hem } };
}

function makeTriangleMesh(name) {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
    [[0,1,2],[0,2,3]]
  );
  hem.setSelectionMode('face');
  hem.faceSelection = new Set([0, 1]);
  return { name, visible: true, userData: { hem } };
}

function makeInvalidTriangleMesh(name) {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[0,1,0],[0,-1,0],[0,0,1]],
    [[0,1,2],[1,0,3],[0,1,4]]
  );
  hem.setSelectionMode('face');
  hem.faceSelection = new Set([0, 1, 2]);
  return { name, visible: true, userData: { hem } };
}

function makeScene(meshes, { activeObject = meshes[0], onUpdate = null } = {}) {
  const updated = [];
  const document = {
    mode: 'edit',
    selectionMode: meshes[0]?.userData?.hem?.selectionMode || 'face',
    selectedObjects: new Set(meshes),
    objects: meshes,
    activeObject,
    getEditModeMeshes() { return meshes; },
    updateMesh(mesh) { updated.push(mesh); onUpdate?.(mesh); }
  };
  return { document, updated, meshes };
}

const topo = hem => JSON.stringify({ positions: hem.positions, faces: hem.faces });

test('multi-object Face Dissolve builds independent candidates and preserves non-participating meshes', () => {
  const a = makeGrid('Left');
  const b = makeGrid('Right');
  const untouched = makeGrid('No selection', 2, 1, { selected: false });
  const untouchedSource = untouched.userData.hem;
  const scene = makeScene([a, b, untouched]);
  const originals = [a, b].map(mesh => mesh.userData.hem);

  assert.equal(MeshOperators.dissolveSelected(scene.document), true);
  assert.equal(scene.updated.length, 2);
  for (const [index, mesh] of [a, b].entries()) {
    assert.notEqual(mesh.userData.hem, originals[index]);
    assert.equal(mesh.userData.hem.faces.length, 1);
    assert.equal(mesh.userData.hem.validateTopology().valid, true);
    assert.equal(mesh.userData.hem.faceSelection.size, 1);
  }
  assert.notEqual(a.userData.hem, b.userData.hem);
  assert.equal(untouched.userData.hem, untouchedSource);
});

test('multi-object Dissolve discovers a selected non-active participant', () => {
  const active = makeGrid('Active', 2, 1, { selected: false });
  const secondary = makeGrid('Secondary');
  const scene = makeScene([active, secondary], { activeObject: active });
  const activeSource = active.userData.hem;

  assert.equal(MeshOperators.dissolveSelected(scene.document), true);
  assert.equal(scene.updated.length, 1);
  assert.equal(active.userData.hem, activeSource);
  assert.equal(secondary.userData.hem.faces.length, 1);
});

test('multi-object Edge Dissolve uses each mesh private candidate and remaps its boundary selection', () => {
  const a = makeGrid('Left', 2, 1, { mode: 'edge' });
  const b = makeGrid('Right', 2, 1, { mode: 'edge' });
  const scene = makeScene([a, b]);
  scene.document.selectionMode = 'edge';

  assert.equal(MeshOperators.dissolveSelected(scene.document), true);
  assert.equal(a.userData.hem.faces.length, 1);
  assert.equal(b.userData.hem.faces.length, 1);
  assert.ok(a.userData.hem.edgeSelection.size > 0);
  assert.ok(b.userData.hem.edgeSelection.size > 0);
  assert.equal(scene.updated.length, 2);
});

test('multi-object Vertex Dissolve accepts closed selected interior fans only', () => {
  const a = makeGrid('Left', 2, 2, { mode: 'vertex' });
  const b = makeGrid('Right', 2, 2, { mode: 'vertex' });
  const scene = makeScene([a, b]);
  scene.document.selectionMode = 'vertex';

  assert.equal(MeshOperators.dissolveSelected(scene.document), true);
  assert.equal(a.userData.hem.faces.length, 1);
  assert.equal(b.userData.hem.faces.length, 1);
  assert.ok(a.userData.hem.vertexSelection.size > 0);
  assert.ok(b.userData.hem.vertexSelection.size > 0);
});

test('Face Dissolve rejects a group that mixes a valid patch with a selected singleton face', () => {
  const hem = new HalfEdgeMesh(
    [[0,0,0],[1,0,0],[2,0,0],[0,1,0],[1,1,0],[2,1,0],[4,0,0],[5,0,0],[5,1,0],[4,1,0]],
    [[0,1,4,3],[1,2,5,4],[6,7,8,9]]
  );
  hem.setSelectionMode('face');
  hem.faceSelection = new Set([0, 1, 2]);
  const before = topo(hem);
  assert.equal(hem.dissolveSelected({ requireAll: true }), false);
  assert.equal(topo(hem), before);
});

test('one unsupported selected Dissolve region rejects the entire mesh group', () => {
  const valid = makeGrid('Valid');
  const unsupported = makeGrid('Warped', 2, 2, { liftCenter: 0.2 });
  const scene = makeScene([valid, unsupported]);
  const originalA = valid.userData.hem;
  const originalB = unsupported.userData.hem;
  const beforeA = topo(originalA), beforeB = topo(originalB);

  assert.equal(MeshOperators.dissolveSelected(scene.document), false);
  assert.equal(valid.userData.hem, originalA);
  assert.equal(unsupported.userData.hem, originalB);
  assert.equal(topo(originalA), beforeA);
  assert.equal(topo(originalB), beforeB);
  assert.deepEqual(scene.updated, []);
  assert.match(scene.document.lastMeshOperationError, /Warped.*cannot be safely dissolved/i);
});

test('Dissolve render rebuild failure restores every HEM and UV topology annotation', () => {
  const a = makeGrid('First');
  const b = makeGrid('Second');
  const originalA = a.userData.hem;
  const originalB = b.userData.hem;
  const originalGeometryB = { dispose() { this.disposed = true; } };
  const candidateGeometryB = { dispose() { this.disposed = true; } };
  b.geometry = originalGeometryB;
  const originalOverrides = [{ corner: 1, uv: [0.25, 0.75] }];
  b.userData.bl3ndUVCornerOverrides = originalOverrides;
  b.userData.bl3ndUVCornerSignature = 'source-signature';
  let injected = false;
  const scene = makeScene([a, b], {
    onUpdate(mesh) {
      if (mesh === b) {
        if (!injected && mesh.userData.hem !== originalB) {
          injected = true;
          mesh.geometry = candidateGeometryB;
          delete mesh.userData.bl3ndUVCornerOverrides;
          throw new Error('injected render failure');
        }
        if (mesh.userData.hem === originalB) throw new Error('injected source rebuild failure');
      }
    }
  });

  assert.equal(MeshOperators.dissolveSelected(scene.document), false);
  assert.equal(a.userData.hem, originalA);
  assert.equal(b.userData.hem, originalB);
  assert.equal(b.geometry, originalGeometryB);
  assert.equal(candidateGeometryB.disposed, true);
  assert.equal(b.userData.bl3ndUVCornerOverrides, originalOverrides);
  assert.equal(b.userData.bl3ndUVCornerSignature, 'source-signature');
  assert.match(scene.document.lastMeshOperationError, /injected render failure/i);
});

test('multi-object Subdivide refines triangles on every eligible mesh in one independent commit', () => {
  const a = makeTriangleMesh('Left');
  const b = makeTriangleMesh('Right');
  const quadsOnly = makeGrid('Quads only', 2, 1, { selected: false });
  const aSource = a.userData.hem;
  const bSource = b.userData.hem;
  const quadSource = quadsOnly.userData.hem;
  const scene = makeScene([a, b, quadsOnly]);

  assert.equal(MeshOperators.subdivide(scene.document), true);
  assert.equal(scene.updated.length, 2);
  for (const mesh of [a, b]) {
    assert.notEqual(mesh.userData.hem, mesh === a ? aSource : bSource);
    assert.equal(mesh.userData.hem.faces.length, 8);
    assert.equal(mesh.userData.hem.positions.length, 9);
    assert.equal(mesh.userData.hem.faceSelection.size, 0);
    assert.equal(mesh.userData.hem.validateTopology().valid, true);
  }
  assert.notEqual(a.userData.hem, b.userData.hem);
  assert.equal(quadsOnly.userData.hem, quadSource);
});

test('multi-object Subdivide handles a non-active triangulated mesh when active mesh has no triangles', () => {
  const active = makeGrid('Active quads', 2, 1, { selected: false });
  const secondary = makeTriangleMesh('Secondary triangles');
  const scene = makeScene([active, secondary], { activeObject: active });
  const activeSource = active.userData.hem;

  assert.equal(MeshOperators.subdivide(scene.document), true);
  assert.equal(active.userData.hem, activeSource);
  assert.equal(secondary.userData.hem.faces.length, 8);
  assert.deepEqual(scene.updated, [secondary]);
});

test('one invalid Subdivide participant rejects all valid candidates before source mutation', () => {
  const valid = makeTriangleMesh('Valid');
  const invalid = makeInvalidTriangleMesh('Non-manifold');
  const scene = makeScene([valid, invalid]);
  const validSource = valid.userData.hem;
  const invalidSource = invalid.userData.hem;
  const validBefore = topo(validSource);
  const invalidBefore = topo(invalidSource);

  assert.equal(MeshOperators.subdivide(scene.document), false);
  assert.equal(valid.userData.hem, validSource);
  assert.equal(invalid.userData.hem, invalidSource);
  assert.equal(topo(validSource), validBefore);
  assert.equal(topo(invalidSource), invalidBefore);
  assert.deepEqual(scene.updated, []);
});

test('Subdivide render rebuild failure restores all source meshes', () => {
  const a = makeTriangleMesh('First');
  const b = makeTriangleMesh('Second');
  const originalA = a.userData.hem;
  const originalB = b.userData.hem;
  let injected = false;
  const scene = makeScene([a, b], {
    onUpdate(mesh) {
      if (mesh === b && !injected && mesh.userData.hem !== originalB) {
        injected = true;
        throw new Error('injected subdivision render failure');
      }
    }
  });

  assert.equal(MeshOperators.subdivide(scene.document), false);
  assert.equal(a.userData.hem, originalA);
  assert.equal(b.userData.hem, originalB);
  assert.equal(originalA.faces.length, 2);
  assert.equal(originalB.faces.length, 2);
});

test('Subdivide with no triangle faces is a clear no-op and preserves selections', () => {
  const mesh = makeGrid('Quad mesh', 2, 1, { selected: false });
  mesh.userData.hem.faceSelection = new Set([0]);
  const scene = makeScene([mesh]);
  const source = mesh.userData.hem;

  assert.equal(MeshOperators.subdivide(scene.document), false);
  assert.equal(mesh.userData.hem, source);
  assert.deepEqual([...source.faceSelection], [0]);
  assert.deepEqual(scene.updated, []);
  assert.match(scene.document.lastMeshOperationError, /triangles only/i);
});

test('multi-object Dissolve/Subdivide commands re-evaluate all target modifier stacks and document safe limits', () => {
  assert.match(mainSource, /MeshOperators\.dissolveSelected\(sceneDocument\)/);
  assert.match(mainSource, /mesh\.dissolve'[\s\S]*?reapplyModifiersForMeshes\(sceneDocument\.lastMeshOperationMeshes \|\| targets\)/);
  assert.match(mainSource, /MeshOperators\.subdivide\(sceneDocument\)/);
  assert.match(mainSource, /mesh\.subdivide'[\s\S]*?reapplyModifiersForMeshes\(sceneDocument\.lastMeshOperationMeshes \|\| targets\)/);
  assert.match(helpSource, /Dissolve, triangle-only Subdivide and Safe Repair operate across the selected Edit Mode mesh group/);
  assert.match(handoffSource, /v0\.1\.268 extends `MeshOperators` with atomic multi-object Dissolve and Subdivide/);
  assert.match(handoffSource, /existing triangle-only algorithm/);
});
