import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { separateSelectedFaceGroup } from '../src/core/MeshSeparation.js';
import { commitSeparatedFaceGroup } from '../src/core/MultiObjectSeparation.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, indexSource, workerSource, versionSource, handoffSource, browserSource] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'), read('../sw.js'),
  read('../version.json'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md')
]);

const cubePositions = [
  [-1,-1,-1], [1,-1,-1], [1,1,-1], [-1,1,-1],
  [-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1]
];
const cubeFaces = [
  [0,3,2,1], [4,5,6,7], [0,1,5,4],
  [1,2,6,5], [2,3,7,6], [3,0,4,7]
];

function makeMesh(name, { mode = 'face', selection = [1] } = {}) {
  const hem = new HalfEdgeMesh(cubePositions, cubeFaces);
  hem.setSelectionMode(mode);
  if (mode === 'face') hem.faceSelection = new Set(selection);
  else if (mode === 'vertex') hem.vertexSelection = new Set(selection);
  else hem.edgeSelection = new Set(selection);
  return { name, userData: { hem }, geometry: { source: name }, material: {} };
}

function faceEdgeIds(hem, faceId) {
  const byPair = new Map(hem.edges.map(edge => [
    edge.vertices.slice().sort((a, b) => a - b).join(':'), edge.id
  ]));
  const face = hem.faces[faceId];
  return face.map((a, index) => byPair.get(
    [a, face[(index + 1) % face.length]].sort((x, y) => x - y).join(':')
  ));
}

test('group separation builds one independent split for every selected face mesh and skips non-participants', () => {
  const first = makeMesh('First');
  const second = makeMesh('Second', { selection: [2, 3] });
  const untouched = makeMesh('No Selection', { selection: [] });
  const before = [first, second, untouched].map(mesh => ({ hem: mesh.userData.hem, faces: JSON.stringify(mesh.userData.hem.faces) }));

  const result = separateSelectedFaceGroup([first, second, untouched], 'face');

  assert.equal(result.changed, true);
  assert.equal(result.meshCount, 2);
  assert.equal(result.selectedFaceCount, 3);
  assert.equal(result.remainingFaceCount, 9);
  assert.deepEqual(result.records.map(record => record.mesh.name), ['First', 'Second']);
  assert.equal(result.records[0].split.separated.faces.length, 1);
  assert.equal(result.records[1].split.separated.faces.length, 2);
  assert.equal(first.userData.hem, before[0].hem);
  assert.equal(second.userData.hem, before[1].hem);
  assert.equal(untouched.userData.hem, before[2].hem);
  assert.deepEqual([first, second, untouched].map(mesh => JSON.stringify(mesh.userData.hem.faces)), before.map(item => item.faces));
});

test('group separation supports complete-face inference from Vertex and Edge selection on each mesh', () => {
  const first = makeMesh('Vertex Source', { mode: 'vertex', selection: cubeFaces[1] });
  const second = makeMesh('Edge Source', { mode: 'edge', selection: [] });
  second.userData.hem.setSelectionMode('edge');
  second.userData.hem.edgeSelection = new Set(faceEdgeIds(second.userData.hem, 2));

  const vertexResult = separateSelectedFaceGroup([first], 'vertex');
  const edgeResult = separateSelectedFaceGroup([second], 'edge');

  assert.equal(vertexResult.changed, true);
  assert.equal(vertexResult.records[0].split.selectionMode, 'vertex');
  assert.equal(edgeResult.changed, true);
  assert.equal(edgeResult.records[0].split.selectionMode, 'edge');
  assert.equal(vertexResult.selectedFaceCount, 1);
  assert.equal(edgeResult.selectedFaceCount, 1);
});

test('group separation rejects an unsupported later participant without mutating any source', () => {
  const first = makeMesh('Supported First');
  const second = makeMesh('Unsupported Second', { selection: [0,1,2,3,4,5] });
  const originals = [first, second].map(mesh => ({ hem: mesh.userData.hem, faces: JSON.stringify(mesh.userData.hem.faces) }));

  const result = separateSelectedFaceGroup([first, second], 'face');

  assert.equal(result.changed, false);
  assert.match(result.reason, /Unsupported Second.*entire mesh/i);
  for (const [index, mesh] of [first, second].entries()) {
    assert.equal(mesh.userData.hem, originals[index].hem);
    assert.equal(JSON.stringify(mesh.userData.hem.faces), originals[index].faces);
  }
});

test('group separation rejects a later stale selection and a mismatched component mode atomically', () => {
  const first = makeMesh('First Valid');
  const stale = makeMesh('Stale ID', { selection: [1] });
  stale.userData.hem.faceSelection = new Set([99]);
  const staleResult = separateSelectedFaceGroup([first, stale], 'face');
  assert.equal(staleResult.changed, false);
  assert.match(staleResult.reason, /Stale ID.*no longer valid/i);
  assert.equal(first.userData.hem.faces.length, 6);

  const mismatch = makeMesh('Mismatched Mode', { mode: 'edge', selection: [0] });
  const modeResult = separateSelectedFaceGroup([makeMesh('First Valid'), mismatch], 'face');
  assert.equal(modeResult.changed, false);
  assert.match(modeResult.reason, /Mismatched Mode.*selection mode/i);
});

test('separated and retained meshes keep independent copies of all cut-boundary vertices across participants', () => {
  const first = makeMesh('First');
  const second = makeMesh('Second');
  const result = separateSelectedFaceGroup([first, second], 'face');
  assert.equal(result.changed, true);
  for (const record of result.records) {
    const separated = record.split.separated.positions;
    const remaining = record.split.remaining.positions;
    const overlap = separated.flatMap(point => remaining.filter(other => other.join(',') === point.join(',')));
    assert.equal(overlap.length, 4);
    assert.ok(separated.every(point => !remaining.includes(point)));
  }
  const firstSeparated = result.records[0].split.separated.positions;
  const secondSeparated = result.records[1].split.separated.positions;
  assert.notEqual(firstSeparated[0], secondSeparated[0]);
  firstSeparated[0][0] += 25;
  assert.notEqual(firstSeparated[0][0], secondSeparated[0][0]);
});

function makeCommitFixture({ failUpdate = null, failAdd = null } = {}) {
  const makeSource = name => ({
    name,
    userData: { hem: { id: `${name}-source` }, bl3ndUVSeamEdges: [[0, 1]], annotation: `${name}-original` },
    geometry: { id: `${name}-geometry`, disposed: 0, dispose() { this.disposed++; } },
    material: { id: `${name}-material` }
  });
  const first = makeSource('First');
  const second = makeSource('Second');
  const other = makeSource('Other');
  const content = {
    children: [],
    add(object) {
      object.parent = this;
      this.children.push(object);
      if (object.name === failAdd) throw new Error('injected scene add failure');
    },
    remove(object) { this.children = this.children.filter(item => item !== object); object.parent = null; }
  };
  const document = {
    objects: [first, second, other], content,
    mode: 'edit', selectionMode: 'edge', selectedObjects: new Set([first, second, other]),
    activeObject: second, activeSelectionKind: 'mesh',
    updates: [], syncCount: 0,
    updateMesh(mesh, options) {
      this.updates.push({ mesh, options });
      if (mesh.name === failUpdate) throw new Error('injected render rebuild failure');
      mesh.geometry = { id: `${mesh.name}-rebuilt`, disposed: 0, dispose() { this.disposed++; } };
      mesh.userData.bl3ndUVSeamEdges = [[1, 2]];
    },
    syncObjectSelectionAppearance() { this.syncCount++; }
  };
  const record = (source, index) => ({
    source,
    split: {
      changed: true,
      remaining: { id: `${source.name}-remaining` },
      separated: { id: `${source.name}-separated` },
      selectedFaceCount: index + 1,
      remainingFaceCount: 5 - index,
      selectedElementCount: 4,
      duplicatedBoundaryVertices: 4,
      selectionMode: 'edge'
    }
  });
  const records = [record(first, 0), record(second, 1)];
  const buildObject = (item, available) => ({
    name: `${item.source.name}.001`,
    userData: { hem: item.split.separated },
    geometry: { id: `${item.source.name}-new-geometry`, disposed: 0, dispose() { this.disposed++; } },
    material: { disposeCount: 0, dispose() { this.disposeCount++; } }
  });
  return { document, first, second, other, records, buildObject };
}

test('scene commit inserts all separated objects in source order and selects the complete new group', () => {
  const fixture = makeCommitFixture();
  const { document, first, second, other, records, buildObject } = fixture;
  const oldGeometry = [first.geometry, second.geometry];
  const result = commitSeparatedFaceGroup(document, records, buildObject);

  assert.equal(result.changed, true);
  assert.equal(result.meshCount, 2);
  assert.equal(result.objectCount, 2);
  assert.deepEqual(document.objects.map(object => object.name), ['First', 'First.001', 'Second', 'Second.001', 'Other']);
  assert.deepEqual([...document.selectedObjects].map(object => object.name), ['First.001', 'Second.001']);
  assert.equal(document.activeObject.name, 'Second.001');
  assert.equal(document.mode, 'object');
  assert.equal(document.selectionMode, 'face');
  assert.equal(document.activeSelectionKind, 'mesh');
  assert.deepEqual(document.updates.map(update => update.options), [{ disposePrevious: false }, { disposePrevious: false }]);
  assert.equal(oldGeometry[0].disposed, 1);
  assert.equal(oldGeometry[1].disposed, 1);
  assert.equal(first.userData.hem.id, 'First-remaining');
  assert.equal(second.userData.hem.id, 'Second-remaining');
  assert.equal(other.userData.hem.id, 'Other-source');
  assert.equal(document.content.children.length, 2);
  assert.equal(document.syncCount, 1);
  assert.equal(result.meshes.length, 4);
});

test('a later retained-source rebuild failure restores every source reference, annotations, geometry and scene selection', () => {
  const fixture = makeCommitFixture({ failUpdate: 'Second' });
  const { document, first, second, records, buildObject } = fixture;
  const original = [first, second].map(source => ({ hem: source.userData.hem, userData: source.userData,
    annotation: source.userData.annotation, seam: source.userData.bl3ndUVSeamEdges,
    geometry: source.geometry, material: source.material }));
  const oldObjects = [...document.objects];
  const oldSelection = document.selectedObjects;
  const result = commitSeparatedFaceGroup(document, records, buildObject);

  assert.equal(result.changed, false);
  assert.match(result.reason, /render rebuild failure/i);
  assert.deepEqual(document.objects, oldObjects);
  assert.equal(document.selectedObjects, oldSelection);
  assert.equal(document.activeObject, second);
  assert.equal(document.mode, 'edit');
  assert.equal(document.content.children.length, 0);
  for (const [index, source] of [first, second].entries()) {
    assert.equal(source.userData, original[index].userData);
    assert.equal(source.userData.hem, original[index].hem);
    assert.equal(source.userData.annotation, original[index].annotation);
    assert.equal(source.userData.bl3ndUVSeamEdges, original[index].seam);
    assert.equal(source.geometry, original[index].geometry);
    assert.equal(source.material, original[index].material);
  }
});

test('a later object-add failure removes staged objects and restores the whole source group', () => {
  const fixture = makeCommitFixture({ failAdd: 'Second.001' });
  const { document, first, second, records, buildObject } = fixture;
  const oldObjects = [...document.objects];
  const originals = [first, second].map(source => ({ hem: source.userData.hem, geometry: source.geometry }));
  const result = commitSeparatedFaceGroup(document, records, buildObject);

  assert.equal(result.changed, false);
  assert.match(result.reason, /scene add failure/i);
  assert.deepEqual(document.objects, oldObjects);
  assert.equal(document.content.children.length, 0);
  assert.equal(first.userData.hem, originals[0].hem);
  assert.equal(second.userData.hem, originals[1].hem);
  assert.equal(first.geometry, originals[0].geometry);
  assert.equal(second.geometry, originals[1].geometry);
});

test('single-mesh Separate Selection remains a compatible one-object operation', () => {
  const single = makeMesh('Legacy Single');
  const result = separateSelectedFaceGroup([single], 'face');
  assert.equal(result.changed, true);
  assert.equal(result.meshCount, 1);
  assert.equal(result.records[0].split.selectedFaceCount, 1);
});

test('Scene UI and CommandBus use one group transaction, re-evaluate all split meshes and frame every new object', () => {
  assert.match(sceneSource, /separateSelectedFaceGroup\(this\.getEditModeMeshes\(\), this\.selectionMode\)/);
  assert.match(sceneSource, /commitSeparatedFaceGroup\(this, group\.records, buildObject\)/);
  assert.match(sceneSource, /updateMesh\(mesh = this\.activeObject, \{ disposePrevious = true \} = \{\}\)/);
  assert.match(mainSource, /reapplyModifiersForMeshes\(result\.meshes/);
  assert.match(mainSource, /viewport\.frameObjects\(separatedObjects\)/);
  assert.match(mainSource, /sceneDocument\.getEditModeMeshes\(\)\.some\(mesh => mesh\?\.userData\?\.hem\?\.\[separationSelectionKey\]/);
  assert.match(indexSource, /Separate Selection now processes every participating mesh in the group/);
  assert.match(indexSource, /All new objects are selected together in Object Mode/);
  assert.match(handoffSource, /v0\.1\.270 — Multi-object Separate Faces/);
  assert.match(browserSource, /v0\.1\.270 — Multi-object Separate Faces/);
  assert.match(workerSource, /\.\/src\/core\/MultiObjectSeparation\.js/);
  assert.match(workerSource, /0\.1\.289/);
  assert.match(indexSource, /APP_RELEASE = '0\.1\.289'/);
  assert.equal(JSON.parse(versionSource).version, '0.1.289');
});
