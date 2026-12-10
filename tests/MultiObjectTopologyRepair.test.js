import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { MeshOperators } from '../src/operators/MeshOperators.js';
import { buildTopologyDiagnostics } from '../src/core/TopologyDiagnostics.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [mainSource, helpSource, handoffSource, browserSource] = await Promise.all([
  read('../src/main.js'), read('../index.html'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md')
]);

function makeRepairMesh(name, offset = 0) {
  const positions = [
    [offset, 0, 0], [offset + 1, 0, 0], [offset + 1, 1, 0], [offset, 1, 0],
    [offset + 3, 0, 0], [offset + 3, 1, 0], [offset + 9, 9, 9]
  ];
  // One shared edge has inconsistent winding; the third face is a duplicate;
  // the final position is isolated and should be removed by compaction.
  const hem = new HalfEdgeMesh(positions, [[0, 1, 2, 3], [1, 2, 5, 4], [0, 1, 2, 3]]);
  hem.setSelectionMode('face');
  const mesh = {
    name,
    userData: { hem, bl3ndUVSeamEdges: [{ a: 0, b: 1 }], bl3ndUVSeamSignature: 'source-signature' },
    geometry: { source: name }
  };
  return mesh;
}

function makeNonManifoldMesh(name) {
  const hem = new HalfEdgeMesh(
    [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1]],
    [[0, 1, 2], [1, 0, 3], [0, 1, 4]]
  );
  return { name, userData: { hem }, geometry: { source: name } };
}

function makeDocument(meshes, updateMesh = mesh => { mesh.geometry = { rebuilt: true }; }) {
  return {
    mode: 'edit',
    activeObject: meshes[0],
    objects: meshes,
    getEditModeMeshes: () => meshes,
    updateMesh
  };
}

test('Safe Repair builds independent candidates and reports every selected mesh, including unchanged members', () => {
  const first = makeRepairMesh('Winding + Duplicate', 0);
  const second = makeRepairMesh('Second Dirty Mesh', 10);
  const preserved = makeNonManifoldMesh('Preserved Non-manifold');
  const document = makeDocument([first, second, preserved]);
  const sourceRefs = [first, second, preserved].map(mesh => mesh.userData.hem);
  const updated = [];
  document.updateMesh = mesh => { updated.push(mesh); mesh.geometry = { rebuilt: mesh.name }; };

  const result = MeshOperators.repairTopology(document);

  assert.equal(result.changed, true);
  assert.equal(result.meshCount, 3);
  assert.equal(result.changedMeshCount, 2);
  assert.deepEqual(result.changedMeshes, [first, second]);
  assert.deepEqual(updated, [first, second]);
  assert.notEqual(first.userData.hem, sourceRefs[0]);
  assert.notEqual(second.userData.hem, sourceRefs[1]);
  assert.equal(preserved.userData.hem, sourceRefs[2]);
  assert.equal(result.meshes[0].remaining.issueCount, 0);
  assert.equal(result.meshes[1].remaining.issueCount, 0);
  assert.equal(result.meshes[2].remaining.counts.nonManifoldEdges, 1);
  assert.equal(result.remaining.issueCount, 1);
  assert.equal(document.lastMeshOperationMeshes.length, 2);

  const model = buildTopologyDiagnostics(result.remaining, result);
  assert.equal(model.title, 'Multi-object safe repair results');
  assert.equal(model.meshSummaries.length, 3);
  assert.match(model.meshSummaries[0].objectName, /Winding \+ Duplicate/);
  assert.equal(model.meshSummaries[2].changed, false);
  assert.equal(model.meshSummaries[0].beforeIssueCount > model.meshSummaries[0].remainingIssueCount, true);
  assert.ok(model.sections.some(section => section.label === 'Preserved Non-manifold · Non-manifold edges'));
  assert.match(model.sections.find(section => section.meshName === 'Preserved Non-manifold').items[0], /Edge 0:1/);
});

test('Safe Repair rejects a failing later candidate before replacing any source mesh', () => {
  const first = makeRepairMesh('First Candidate');
  const second = makeRepairMesh('Broken Candidate', 10);
  const originalFirst = first.userData.hem;
  const originalSecond = second.userData.hem;
  const clone = second.userData.hem.clone.bind(second.userData.hem);
  second.userData.hem.clone = () => {
    const candidate = clone();
    candidate.repairTopology = () => { throw new Error('injected repair candidate failure'); };
    return candidate;
  };
  let updateCount = 0;
  const document = makeDocument([first, second], () => { updateCount++; });

  const result = MeshOperators.repairTopology(document);

  assert.equal(result, false);
  assert.match(document.lastMeshOperationError, /Broken Candidate.*injected repair candidate failure/);
  assert.equal(first.userData.hem, originalFirst);
  assert.equal(second.userData.hem, originalSecond);
  assert.equal(updateCount, 0);
  assert.deepEqual(document.lastMeshOperationMeshes, []);
});

test('Safe Repair restores every source HEM, geometry reference and UV annotation after a later render rebuild fails', () => {
  const first = makeRepairMesh('First Mesh');
  const second = makeRepairMesh('Second Mesh', 10);
  const original = [first, second].map(mesh => ({
    hem: mesh.userData.hem,
    geometry: mesh.geometry,
    seamEdges: mesh.userData.bl3ndUVSeamEdges,
    seamSignature: mesh.userData.bl3ndUVSeamSignature
  }));
  let failed = false;
  const document = makeDocument([first, second], mesh => {
    if (mesh === second && !failed) {
      failed = true;
      throw new Error('injected second render rebuild failure');
    }
    if (failed) throw new Error('injected recovery rebuild failure');
    mesh.geometry = { rebuilt: true };
    mesh.userData.bl3ndUVSeamEdges = [{ a: 1, b: 2 }];
    mesh.userData.bl3ndUVSeamSignature = 'mutated';
  });

  const result = MeshOperators.repairTopology(document);

  assert.equal(result, false);
  assert.match(document.lastMeshOperationError, /second render rebuild failure/);
  for (const [index, mesh] of [first, second].entries()) {
    assert.equal(mesh.userData.hem, original[index].hem);
    assert.equal(mesh.geometry, original[index].geometry);
    assert.equal(mesh.userData.bl3ndUVSeamEdges, original[index].seamEdges);
    assert.equal(mesh.userData.bl3ndUVSeamSignature, original[index].seamSignature);
  }
  assert.deepEqual(document.lastMeshOperationMeshes, []);
});

test('Safe Repair rejects a candidate that increases an actual issue category but ignores boundary-edge growth', () => {
  const mesh = makeNonManifoldMesh('Worsening Candidate');
  const original = mesh.userData.hem;
  const clone = original.clone.bind(original);
  mesh.userData.hem.clone = () => {
    const candidate = clone();
    candidate.repairTopology = () => {
      candidate.faces.push([999, 0, 1]);
      return { changed: true };
    };
    return candidate;
  };
  let updates = 0;
  const document = makeDocument([mesh], () => { updates++; });

  const result = MeshOperators.repairTopology(document);

  assert.equal(result, false);
  assert.match(document.lastMeshOperationError, /Worsening Candidate.*invalidFaces/);
  assert.equal(mesh.userData.hem, original);
  assert.equal(updates, 0);
});

test('Safe Repair leaves unsupported-only meshes unchanged and still returns their individual report', () => {
  const mesh = makeNonManifoldMesh('Non-manifold only');
  const original = mesh.userData.hem;
  let updates = 0;
  const document = makeDocument([mesh], () => { updates++; });

  const result = MeshOperators.repairTopology(document);

  assert.equal(result.changed, false);
  assert.equal(result.meshCount, 1);
  assert.equal(result.changedMeshCount, 0);
  assert.equal(result.meshes[0].remaining.counts.nonManifoldEdges, 1);
  assert.equal(result.remaining.issueCount, 1);
  assert.equal(mesh.userData.hem, original);
  assert.equal(updates, 0);
});

test('repair command re-evaluates each changed modifier stack and exposes the multi-object repair topic in Help', () => {
  assert.match(mainSource, /reapplyModifiersForMeshes\(result\.changedMeshes/);
  assert.match(mainSource, /model\.meshSummaries \|\| \[\]/);
  assert.match(helpSource, /Safe Repair also keeps separate before\/after diagnostics for each object/);
  assert.match(handoffSource, /v0\.1\.269 extends Safe Repair across selected Edit Mode meshes/);
  assert.match(browserSource, /v0\.1\.269 — Multi-object Safe Topology Repair/);
});
