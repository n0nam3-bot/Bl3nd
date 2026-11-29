import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { separateSelectedFaces } from '../src/core/MeshSeparation.js';

const cubePositions = [
  [-1,-1,-1], [1,-1,-1], [1,1,-1], [-1,1,-1],
  [-1,-1,1], [1,-1,1], [1,1,1], [-1,1,1]
];
const cubeFaces = [
  [0,3,2,1], [4,5,6,7], [0,1,5,4],
  [1,2,6,5], [2,3,7,6], [3,0,4,7]
];
function makeCube() {
  const hem = new HalfEdgeMesh(cubePositions, cubeFaces);
  hem.setSelectionMode('face');
  return hem;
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

test('separating one cube face builds two compact editable meshes without mutating the source', () => {
  const hem = makeCube();
  hem.faceSelection = new Set([1]);
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.faceSelection] });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectedFaceCount, 1);
  assert.equal(result.remainingFaceCount, 5);
  assert.equal(result.separated.positions.length, 4);
  assert.equal(result.remaining.positions.length, 8);
  assert.equal(result.duplicatedBoundaryVertices, 4);
  assert.deepEqual(result.separated.faces, [[0,1,2,3]]);
  assert.deepEqual(result.separated.faceSelection, new Set([0]));
  assert.equal(result.remaining.faceSelection.size, 0);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.faceSelection] }), before);
});

test('separated and remaining meshes own independent copies of their shared cut-boundary vertices', () => {
  const hem = makeCube();
  hem.faceSelection = new Set([1]);
  const { separated, remaining } = separateSelectedFaces(hem);
  const selectedCoordinates = new Set(separated.positions.map(position => position.join(',')));
  const remainingCoordinates = new Set(remaining.positions.map(position => position.join(',')));
  assert.equal([...selectedCoordinates].filter(position => remainingCoordinates.has(position)).length, 4);
  const sharedCopies = separated.positions.flatMap(selected => remaining.positions
    .filter(retained => retained.join(',') === selected.join(',')).map(retained => [selected, retained]));
  assert.equal(sharedCopies.length, 4);
  assert.ok(sharedCopies.every(([selected, retained]) => selected !== retained), 'matching boundary vertices must be distinct arrays');
  const [selectedBoundaryCopy] = sharedCopies[0];
  const remainingBeforeEdit = JSON.stringify(remaining.positions);
  selectedBoundaryCopy[0] += 10;
  assert.equal(JSON.stringify(remaining.positions), remainingBeforeEdit, 'editing a separated boundary vertex must not mutate the source-side copy');
});

test('multiple disconnected selected faces are separated together and compact independently', () => {
  const hem = makeCube();
  hem.faceSelection = new Set([0,1]);
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectedFaceCount, 2);
  assert.equal(result.remainingFaceCount, 4);
  assert.equal(result.separated.faces.length, 2);
  assert.equal(result.separated.faceSelection.size, 2);
});

test('separation rejects empty selections and incomplete edge selections without mutation', () => {
  const hem = makeCube();
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces });
  assert.equal(separateSelectedFaces(hem).changed, false);
  hem.setSelectionMode('edge');
  hem.edgeSelection = new Set([0]);
  const result = separateSelectedFaces(hem);
  assert.match(result.reason, /complete face|every edge around/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces }), before);
});

test('separation rejects a full-mesh face selection without creating an empty source mesh', () => {
  const hem = makeCube();
  hem.faceSelection = new Set(hem.faces.map((_, id) => id));
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, false);
  assert.match(result.reason, /entire mesh/i);
  assert.equal(hem.faces.length, 6);
});

test('separation rejects stale selected face IDs without mutation', () => {
  const hem = makeCube();
  hem.faceSelection = new Set([99]);
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces });
  assert.equal(separateSelectedFaces(hem).changed, false);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces }), before);
});

test('separation rejects malformed source faces before building either result', () => {
  const hem = makeCube();
  hem.faces[5] = [0,1,99];
  hem.faceSelection = new Set([1]);
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, false);
  assert.match(result.reason, /malformed/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces }), before);
});

test('Vertex Select separates one complete face and duplicates cut-boundary vertices', () => {
  const hem = makeCube();
  hem.setSelectionMode('vertex');
  hem.vertexSelection = new Set(hem.faces[1]);
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectionMode, 'vertex');
  assert.equal(result.selectedElementCount, 4);
  assert.equal(result.selectedFaceCount, 1);
  assert.equal(result.remainingFaceCount, 5);
  assert.equal(result.duplicatedBoundaryVertices, 4);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] }), before);
});

test('Vertex Select separates adjacent complete faces together', () => {
  const hem = makeCube();
  hem.setSelectionMode('vertex');
  hem.vertexSelection = new Set([...hem.faces[1], ...hem.faces[3]]);
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectedFaceCount, 2);
  assert.equal(result.remainingFaceCount, 4);
});

test('Vertex Select rejects partial faces and unrelated extra vertices unchanged', () => {
  const hem = makeCube();
  hem.setSelectionMode('vertex');
  hem.vertexSelection = new Set(hem.faces[1].slice(0, 3));
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] });
  const partial = separateSelectedFaces(hem);
  assert.equal(partial.changed, false);
  assert.match(partial.reason, /every vertex.*complete face/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] }), before);

  hem.vertexSelection = new Set([...hem.faces[1], 0]);
  const beforeExtra = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] });
  const extra = separateSelectedFaces(hem);
  assert.equal(extra.changed, false);
  assert.match(extra.reason, /Every selected vertex/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] }), beforeExtra);
});

test('Vertex Select rejects a full-mesh selection without mutation', () => {
  const hem = makeCube();
  hem.setSelectionMode('vertex');
  hem.vertexSelection = new Set(hem.positions.map((_, id) => id));
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, false);
  assert.match(result.reason, /entire mesh/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] }), before);
});

test('Edge Select separates one face when every edge on its boundary is selected', () => {
  const hem = makeCube();
  hem.setSelectionMode('edge');
  hem.edgeSelection = new Set(faceEdgeIds(hem, 1));
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectionMode, 'edge');
  assert.equal(result.selectedElementCount, 4);
  assert.equal(result.selectedFaceCount, 1);
  assert.equal(result.remainingFaceCount, 5);
  assert.equal(result.duplicatedBoundaryVertices, 4);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] }), before);
});

test('Edge Select separates adjacent complete face boundaries together', () => {
  const hem = makeCube();
  hem.setSelectionMode('edge');
  hem.edgeSelection = new Set([...faceEdgeIds(hem, 1), ...faceEdgeIds(hem, 3)]);
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, true);
  assert.equal(result.selectedFaceCount, 2);
  assert.equal(result.remainingFaceCount, 4);
});

test('Edge Select rejects incomplete loops and unrelated extra edges unchanged', () => {
  const hem = makeCube();
  hem.setSelectionMode('edge');
  hem.edgeSelection = new Set(faceEdgeIds(hem, 1).slice(0, 3));
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] });
  const partial = separateSelectedFaces(hem);
  assert.equal(partial.changed, false);
  assert.match(partial.reason, /every edge around.*complete face boundary/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] }), before);

  const strayEdge = hem.edges.find(edge => !faceEdgeIds(hem, 1).includes(edge.id));
  hem.edgeSelection = new Set([...faceEdgeIds(hem, 1), strayEdge.id]);
  const beforeExtra = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] });
  const extra = separateSelectedFaces(hem);
  assert.equal(extra.changed, false);
  assert.match(extra.reason, /Every selected edge/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.edgeSelection] }), beforeExtra);
});

test('Vertex/Edge separation rejects invalid source topology before building candidates', () => {
  const hem = makeCube();
  hem.setSelectionMode('vertex');
  hem.vertexSelection = new Set(hem.faces[1]);
  hem.faces.push([...hem.faces[1]]);
  const before = JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] });
  const result = separateSelectedFaces(hem);
  assert.equal(result.changed, false);
  assert.match(result.reason, /valid source topology/i);
  assert.equal(JSON.stringify({ positions: hem.positions, faces: hem.faces, selection: [...hem.vertexSelection] }), before);
});
