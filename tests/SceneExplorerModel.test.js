import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSceneExplorerRows, summarizeSceneExplorer } from '../src/core/SceneExplorerModel.js';

function mesh(name, faces) {
  const maxVertex = Math.max(-1, ...faces.flat());
  const positions = Array.from({ length: maxVertex + 1 }, (_, id) => [id, id * 0.5, -id]);
  const edgeIds = new Map();
  const edges = [];
  for (const face of faces) {
    for (let index = 0; index < face.length; index++) {
      const a = face[index], b = face[(index + 1) % face.length];
      const key = a < b ? `${a}:${b}` : `${b}:${a}`;
      if (!edgeIds.has(key)) {
        edgeIds.set(key, edges.length);
        edges.push({ id: edges.length, vertices: [a, b] });
      }
    }
  }
  return {
    name,
    userData: { hem: {
      positions,
      vertices: positions.map((_, id) => ({ id })),
      edges,
      faces,
      vertexSelection: new Set(),
      edgeSelection: new Set(),
      faceSelection: new Set()
    } }
  };
}

function makeCube() {
  return mesh('Cube', [
    [0,3,2,1],[4,5,6,7],[0,1,5,4],
    [1,2,6,5],[2,3,7,6],[3,0,4,7]
  ]);
}

const cube = makeCube();
const sphere = mesh('Sphere', Array.from({ length: 12 }, () => [0,1,2]));

test('scene explorer lists object rows in scene order and reports selection counts', () => {
  const rows = buildSceneExplorerRows({ objects: [cube, sphere], selectedObjects: new Set([sphere]), activeObject: sphere });
  assert.deepEqual(rows.map(row => row.kind), ['object', 'object']);
  assert.equal(rows[0].name, 'Cube');
  assert.equal(rows[0].vertexCount, 8);
  assert.equal(rows[0].edgeCount, 12);
  assert.equal(rows[0].faceCount, 6);
  assert.equal(rows[1].selected, true);
  assert.equal(rows[1].visible, true);
  assert.deepEqual(summarizeSceneExplorer({ objects: [cube, sphere], selectedObjects: new Set([sphere]) }), { objectCount: 2, selectedCount: 1 });
});

test('expanded object exposes separate Vertex, Edge and Face groups and rows', () => {
  const object = makeCube();
  const rows = buildSceneExplorerRows({
    objects: [object], activeObject: object, selectedObjects: new Set([object]),
    mode: 'edit', expandedObjects: new Set([object]),
    expandedVertices: new Set([object]), expandedEdges: new Set([object]), expandedFaces: new Set([object])
  });
  assert.equal(rows[0].kind, 'object');
  assert.deepEqual(rows.filter(row => ['vertices', 'edges', 'faces'].includes(row.kind)).map(row => row.kind), ['vertices', 'edges', 'faces']);
  assert.equal(rows.filter(row => row.kind === 'vertex').length, 8);
  assert.equal(rows.filter(row => row.kind === 'edge').length, 12);
  assert.equal(rows.filter(row => row.kind === 'face').length, 6);
  assert.equal(rows.find(row => row.kind === 'vertex').name, 'Vertex 001');
  assert.equal(rows.find(row => row.kind === 'vertex').detail, '0.00, 0.00, 0.00');
  assert.match(rows.find(row => row.kind === 'edge').detail, /^V\d{3}–V\d{3}$/);
  assert.equal(rows.find(row => row.kind === 'face').detail, '4V');
});

test('search matches an object name without requiring expanded element groups', () => {
  const object = makeCube();
  const rows = buildSceneExplorerRows({ objects: [object, sphere], query: 'cube', expandedObjects: new Set([object]) });
  assert.deepEqual(rows.map(row => row.kind), ['object', 'vertices', 'edges', 'faces']);
});

test('typed vertex search opens only Vertices and finds an exact numbered row', () => {
  const object = makeCube();
  const rows = buildSceneExplorerRows({ objects: [object], query: 'Vertex 003' });
  assert.deepEqual(rows.map(row => row.kind), ['object', 'vertices', 'vertex', 'edges', 'faces']);
  const vertex = rows.find(row => row.kind === 'vertex');
  assert.equal(vertex.vertexId, 2);
  assert.equal(vertex.name, 'Vertex 003');
  assert.equal(rows[1].expanded, true);
  assert.equal(rows.find(row => row.kind === 'edges').expanded, false);
  assert.equal(rows.find(row => row.kind === 'faces').expanded, false);
});

test('typed edge search opens only Edges and identifies its endpoint vertices', () => {
  const object = makeCube();
  const rows = buildSceneExplorerRows({ objects: [object], query: 'Edge 004' });
  const edge = rows.find(row => row.kind === 'edge');
  assert.ok(edge);
  assert.equal(edge.edgeId, 3);
  assert.equal(edge.name, 'Edge 004');
  assert.match(edge.detail, /^V\d{3}–V\d{3}$/);
  assert.equal(rows.find(row => row.kind === 'edges').expanded, true);
  assert.equal(rows.find(row => row.kind === 'vertices').expanded, false);
});

test('search can find a face by its displayed index under each matching object', () => {
  const first = makeCube();
  const second = mesh('Sphere', Array.from({ length: 12 }, () => [0,1,2]));
  const rows = buildSceneExplorerRows({ objects: [first, second], query: 'face 003' });
  assert.deepEqual(rows.filter(row => row.kind === 'face').map(row => row.faceId), [2, 2]);
  assert.equal(rows.filter(row => row.kind === 'object').length, 2);
  assert.equal(rows.filter(row => row.kind === 'faces').every(row => row.expanded), true);
});

test('selected element states and group counts are reflected only for the active Edit Mode object', () => {
  const first = makeCube(), second = makeCube();
  first.userData.hem.vertexSelection.add(2);
  first.userData.hem.vertexSelection.add(4);
  first.userData.hem.edgeSelection.add(1);
  first.userData.hem.faceSelection.add(5);
  second.userData.hem.vertexSelection.add(2);
  const rows = buildSceneExplorerRows({
    objects: [first, second], activeObject: first, selectedObjects: new Set([first]), mode: 'edit',
    expandedObjects: new Set([first, second]),
    expandedVertices: new Set([first, second]), expandedEdges: new Set([first]), expandedFaces: new Set([first])
  });
  const vertices = rows.find(row => row.kind === 'vertices' && row.object === first);
  const edges = rows.find(row => row.kind === 'edges' && row.object === first);
  const faces = rows.find(row => row.kind === 'faces' && row.object === first);
  assert.equal(vertices.selectedCount, 2);
  assert.equal(edges.selectedCount, 1);
  assert.equal(faces.selectedCount, 1);
  assert.equal(rows.find(row => row.kind === 'vertex' && row.object === first && row.vertexId === 2).selected, true);
  assert.equal(rows.find(row => row.kind === 'edge' && row.edgeId === 1).selected, true);
  assert.equal(rows.find(row => row.kind === 'face' && row.faceId === 5).selected, true);
  assert.equal(rows.find(row => row.kind === 'vertex' && row.object === second && row.vertexId === 2).selected, false);
});

test('bare numeric search continues to resolve exact Face IDs', () => {
  const object = mesh('DenseMesh', Array.from({ length: 40 }, () => [0, 1, 2]));
  const rows = buildSceneExplorerRows({ objects: [object], query: '3' });
  assert.deepEqual(rows.filter(row => row.kind === 'face').map(row => row.faceId), [2]);
  assert.equal(rows.some(row => row.kind === 'vertex' || row.kind === 'edge'), false);
});

test('large expanded element groups cap rows at 250 and expose searchable truncation counts', () => {
  const object = mesh('DenseMesh', Array.from({ length: 400 }, (_, index) => [index, index + 1, index + 2]));
  const rows = buildSceneExplorerRows({
    objects: [object], expandedObjects: new Set([object]),
    expandedVertices: new Set([object]), expandedEdges: new Set([object]), expandedFaces: new Set([object])
  });
  assert.equal(rows.filter(row => row.kind === 'vertex').length, 250);
  assert.equal(rows.filter(row => row.kind === 'edge').length, 250);
  assert.equal(rows.filter(row => row.kind === 'face').length, 250);
  assert.equal(rows.filter(row => row.kind === 'limit').length, 3);
  assert.ok(rows.find(row => row.kind === 'limit' && row.elementType === 'vertex').total > 250);
  assert.ok(rows.find(row => row.kind === 'limit' && row.elementType === 'edge').total > 250);
});


test('hidden objects remain in the Explorer but do not expose selectable mesh descendants', () => {
  const object = makeCube();
  object.visible = false;
  const rows = buildSceneExplorerRows({
    objects: [object], activeObject: object, selectedObjects: new Set([object]), mode: 'edit',
    expandedObjects: new Set([object]), expandedVertices: new Set([object]),
    expandedEdges: new Set([object]), expandedFaces: new Set([object])
  });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'object');
  assert.equal(rows[0].visible, false);
  assert.equal(rows[0].expanded, false);
});

test('typed element search does not expose hidden object mesh rows', () => {
  const object = makeCube();
  object.visible = false;
  const rows = buildSceneExplorerRows({ objects: [object], query: 'Vertex 003' });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'object');
  assert.equal(rows[0].visible, false);
});

test('Scene Explorer exposes selection-lock state on object and element rows', () => {
  const object = makeCube();
  object.userData.selectionLocked = true;
  const rows = buildSceneExplorerRows({
    objects:[object], activeObject:object, selectedObjects:new Set(), mode:'object',
    expandedObjects:new Set([object]), expandedVertices:new Set([object])
  });
  assert.equal(rows.find(row=>row.kind==='object').locked,true);
  assert.equal(rows.find(row=>row.kind==='vertex').locked,true);
});


test('scene explorer lists independent cameras after meshes without counting them as mesh objects', () => {
  const camera = { name: 'Camera.001', fov: 42 };
  const rows = buildSceneExplorerRows({
    objects: [cube], cameras: [camera], activeCamera: camera, activeObject: cube,
    selectedObjects: new Set([cube])
  });
  assert.deepEqual(rows.map(row => row.kind), ['object', 'camera']);
  assert.equal(rows[1].camera, camera);
  assert.equal(rows[1].name, 'Camera.001');
  assert.equal(rows[1].active, true);
  assert.equal(rows[1].fov, 42);
  assert.deepEqual(summarizeSceneExplorer({ objects: [cube], selectedObjects: new Set([cube]) }), { objectCount: 1, selectedCount: 1 });
});

test('scene explorer camera search matches camera names without changing mesh search behavior', () => {
  const camera = { name: 'Portrait Camera', fov: 65 };
  const rows = buildSceneExplorerRows({ objects: [cube], cameras: [camera], query: 'portrait' });
  assert.deepEqual(rows.map(row => row.kind), ['camera']);
  assert.equal(rows[0].name, 'Portrait Camera');
  assert.deepEqual(buildSceneExplorerRows({ objects: [cube], cameras: [camera], query: 'camera' }).map(row => row.kind), ['camera']);
});


test('Scene Explorer camera rows distinguish selected, viewed and guide visibility states', () => {
  const camera = { name: 'Render Camera', fov: 55, userData: { selectionLocked: true, bl3ndCameraGuideVisible: false } };
  const rows = buildSceneExplorerRows({ cameras: [camera], activeCamera: camera, viewingCamera: camera });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].kind, 'camera');
  assert.equal(rows[0].name, 'Render Camera');
  assert.equal(rows[0].active, true, 'selection remains a separate state');
  assert.equal(rows[0].viewing, true, 'the row identifies the camera currently driving the viewport');
  assert.equal(rows[0].visible, false, 'the row exposes persisted frustum-guide visibility independently');
  assert.equal(Object.hasOwn(rows[0], 'locked'), false, 'cameras no longer have a selection lock');
});


test('scene explorer lists independent Point, Spot and Area lights after meshes and cameras', () => {
  const camera = { name: 'Camera.001', fov: 48 };
  const makeLight = (name, type, intensity, visible = true) => ({
    name, intensity, visible, userData: { bl3ndLightType: type, bl3ndLightVisible: visible },
    color: { getHexString: () => 'ffffff' }
  });
  const point = makeLight('Point', 'point', 40);
  const spot = makeLight('Key Spot', 'spot', 80, false);
  const area = makeLight('Softbox', 'area', 4);
  const rows = buildSceneExplorerRows({
    objects: [cube], cameras: [camera], activeCamera: camera,
    lights: [point, spot, area], activeLight: spot, activeObject: cube
  });
  assert.deepEqual(rows.map(row => row.kind), ['object', 'camera', 'light', 'light', 'light']);
  assert.deepEqual(rows.slice(2).map(row => [row.name, row.type, row.active, row.visible, row.intensity]), [
    ['Point', 'point', false, true, 40],
    ['Key Spot', 'spot', true, false, 80],
    ['Softbox', 'area', false, true, 4]
  ]);
  assert.deepEqual(summarizeSceneExplorer({ objects: [cube], selectedObjects: new Set() }), { objectCount: 1, selectedCount: 0 },
    'lights and cameras do not affect mesh selection counts');
});

test('scene explorer light search matches the light name or type without changing mesh/camera rows', () => {
  const point = { name: 'Point.001', userData: { bl3ndLightType: 'point' }, color: { getHexString: () => 'ffffff' }, intensity: 40 };
  const area = { name: 'Large Softbox', userData: { bl3ndLightType: 'area' }, color: { getHexString: () => 'ffffff' }, intensity: 4 };
  assert.deepEqual(buildSceneExplorerRows({ lights: [point, area], query: 'area' }).map(row => row.name), ['Large Softbox']);
  assert.deepEqual(buildSceneExplorerRows({ lights: [point, area], query: 'point.001' }).map(row => row.name), ['Point.001']);
});


test('cold object rows preserve saved topology counts without materializing element rows', () => {
  const cold = {
    name: 'Offloaded Sphere', visible: true,
    userData: { bl3ndColdMeshRef: { version: 1 }, bl3ndColdMeshStats: { vertices: 386, edges: 768, faces: 384 } }
  };
  const rows = buildSceneExplorerRows({ objects: [cold] });
  assert.equal(rows.length, 1);
  assert.equal(rows[0].vertexCount, 386);
  assert.equal(rows[0].edgeCount, 768);
  assert.equal(rows[0].faceCount, 384);
});

test('Scene Explorer groups meshes into ordered collections and keeps empty collections visible', () => {
  const first = makeCube();
  const second = makeCube();
  const third = mesh('Tree', [[0, 1, 2]]);
  first.userData.bl3ndCollectionId = 'set-a';
  second.userData.bl3ndCollectionId = 'set-b';
  third.userData.bl3ndCollectionId = 'set-a';
  const collections = [
    { id: 'set-a', name: 'Architecture' },
    { id: 'set-b', name: 'Nature' },
    { id: 'set-c', name: 'Empty' }
  ];
  const rows = buildSceneExplorerRows({
    objects: [first, second, third], collections, activeCollectionId: 'set-b',
    selectedObjects: new Set([first, second])
  });
  assert.deepEqual(rows.filter(row => row.kind === 'collection').map(row => [row.name, row.objectCount, row.selectedCount]), [
    ['Architecture', 2, 1], ['Nature', 1, 1], ['Empty', 0, 0]
  ]);
  assert.deepEqual(rows.filter(row => row.kind === 'object').map(row => row.name), ['Cube', 'Tree', 'Cube']);
  assert.equal(rows.find(row => row.kind === 'collection' && row.collectionId === 'set-b').active, true);
});

test('collapsed collections hide only their child rows while retaining collection headers', () => {
  const first = makeCube();
  first.userData.bl3ndCollectionId = 'a';
  const rows = buildSceneExplorerRows({
    objects: [first], collections: [{ id: 'a', name: 'Models' }],
    collapsedCollections: new Set(['a'])
  });
  assert.deepEqual(rows.map(row => row.kind), ['collection']);
  assert.equal(rows[0].expanded, false);
});

test('collection search reveals matching members and collection-name search reveals that group', () => {
  const first = makeCube(); first.userData.bl3ndCollectionId = 'a';
  const second = mesh('Tree', [[0, 1, 2]]); second.userData.bl3ndCollectionId = 'b';
  const collections = [{ id: 'a', name: 'Architecture' }, { id: 'b', name: 'Nature' }];
  const objectRows = buildSceneExplorerRows({ objects: [first, second], collections, query: 'tree' });
  assert.deepEqual(objectRows.filter(row => row.kind === 'collection').map(row => row.name), ['Nature']);
  assert.deepEqual(objectRows.filter(row => row.kind === 'object').map(row => row.name), ['Tree']);
  const groupRows = buildSceneExplorerRows({ objects: [first, second], collections, query: 'architecture' });
  assert.deepEqual(groupRows.filter(row => row.kind === 'collection').map(row => row.name), ['Architecture']);
  assert.deepEqual(groupRows.filter(row => row.kind === 'object').map(row => row.name), ['Cube']);
});

test('legacy unassigned objects appear in the first collection without changing flat-list behavior', () => {
  const first = makeCube();
  const collections = [{ id: 'default', name: 'Collection' }, { id: 'other', name: 'Other' }];
  const grouped = buildSceneExplorerRows({ objects: [first], collections });
  assert.deepEqual(grouped.map(row => row.kind), ['collection', 'object', 'collection']);
  const legacy = buildSceneExplorerRows({ objects: [first] });
  assert.deepEqual(legacy.map(row => row.kind), ['object']);
});


test('nested collections render as an indented tree with recursive object counts', () => {
  const rootObject = makeCube(); rootObject.name = 'Root Mesh'; rootObject.userData.bl3ndCollectionId = 'root';
  const childObject = makeCube(); childObject.name = 'Child Mesh'; childObject.userData.bl3ndCollectionId = 'child';
  const grandObject = makeCube(); grandObject.name = 'Nested Mesh'; grandObject.userData.bl3ndCollectionId = 'grand';
  const collections = [
    { id: 'root', name: 'Assets', parentId: null },
    { id: 'child', name: 'Architecture', parentId: 'root' },
    { id: 'grand', name: 'Interiors', parentId: 'child' },
    { id: 'sibling', name: 'Nature', parentId: null }
  ];
  const rows = buildSceneExplorerRows({
    objects: [rootObject, childObject, grandObject], collections,
    selectedObjects: new Set([childObject]), activeCollectionId: 'grand'
  });
  assert.deepEqual(rows.filter(row => row.kind === 'collection').map(row => [row.name, row.depth, row.objectCount, row.descendantObjectCount, row.selectedCount]), [
    ['Assets', 0, 1, 3, 1], ['Architecture', 1, 1, 2, 1], ['Interiors', 2, 1, 1, 0], ['Nature', 0, 0, 0, 0]
  ]);
  assert.deepEqual(rows.filter(row => row.kind === 'object').map(row => [row.name, row.collectionDepth]), [
    ['Root Mesh', 0], ['Child Mesh', 1], ['Nested Mesh', 2]
  ]);
  const rootRow = rows.find(row => row.kind === 'collection' && row.collectionId === 'root');
  const childRow = rows.find(row => row.kind === 'collection' && row.collectionId === 'child');
  assert.equal(rootRow.canIndent, false);
  assert.equal(childRow.canOutdent, true);
  assert.equal(rows.find(row => row.collectionId === 'grand' && row.kind === 'collection').active, true);
});

test('collapsed parent collections hide the complete subtree and search expands matching ancestors', () => {
  const child = makeCube(); child.name = 'Kitchen Mesh'; child.userData.bl3ndCollectionId = 'child';
  const collections = [
    { id: 'root', name: 'Building', parentId: null },
    { id: 'child', name: 'Interior', parentId: 'root' }
  ];
  const collapsed = buildSceneExplorerRows({ objects: [child], collections, collapsedCollections: new Set(['root']) });
  assert.deepEqual(collapsed.map(row => row.kind), ['collection']);
  const searched = buildSceneExplorerRows({ objects: [child], collections, collapsedCollections: new Set(['root']), query: 'kitchen' });
  assert.deepEqual(searched.filter(row => row.kind === 'collection').map(row => row.name), ['Building', 'Interior']);
  assert.deepEqual(searched.filter(row => row.kind === 'object').map(row => row.name), ['Kitchen Mesh']);
});
