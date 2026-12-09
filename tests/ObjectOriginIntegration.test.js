import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [scene, main, html, search, labels, worker, handoff, regression] = await Promise.all([
  read('src/core/SceneDocument.js'), read('src/main.js'), read('index.html'),
  read('src/ui/CommandSearch.js'), read('src/core/HistoryLabel.js'), read('sw.js'),
  read('HANDOFF.md'), read('tests/BROWSER_REGRESSION.md')
]);

function ordered(source, first, second, message) {
  const a = source.indexOf(first);
  const b = source.indexOf(second, a + first.length);
  assert.notEqual(a, -1, `missing ${first}`);
  assert.notEqual(b, -1, `missing ${second}`);
  assert.ok(a < b, message);
}

test('Object Origin is a branch-sensitive Object Mode command with a readable per-mode History label', () => {
  assert.match(main, /commandBus\.register\('object\.set_origin'/);
  assert.match(main, /sceneDocument\.mode !== 'object'/);
  assert.match(main, /sceneDocument\.setObjectOrigin\(mode\)/);
  assert.match(labels, /'object\.set_origin': 'Set Object Origin'/);
  assert.match(labels, /payload\.mode === 'cursor' \? 'Set Origin to 3D Cursor' : 'Set Origin to Geometry Center'/);
});

test('all selected meshes are preflighted before any topology or render vertices are shifted', () => {
  const method = scene.slice(scene.indexOf('  setObjectOrigin('), scene.indexOf('  createCameraPair(', scene.indexOf('  setObjectOrigin(')));
  assert.match(method, /this\.mode !== 'object'/);
  assert.match(method, /getSelectedObjects\(\)/);
  assert.match(method, /hasValidOriginPositions\(hem\?\.positions\)/);
  assert.match(method, /mesh\.userData\?\.bl3ndColdMeshRef/);
  assert.match(method, /bl3ndEnvironmentType \|\| modifiers\.length \|\| mesh\.userData\?\.evaluatedGeometry \|\| mesh\.children\?\.length/);
  assert.match(method, /mesh\.scale\.x, mesh\.scale\.y, mesh\.scale\.z/);
  ordered(method, 'const plans = [];', 'for (const plan of plans)', 'no selected mesh may be changed until every target passes preflight');
  assert.match(method, /mesh\.userData\.hem\.positions/);
  assert.match(method, /attribute\.setXYZ\(index, attribute\.getX\(index\) - offset\[0\]/);
  assert.match(method, /mesh\.position\.copy\(newPosition\)/);
  assert.match(method, /mesh\.updateMatrixWorld\(true\)/);
  assert.match(method, /sourceTopologySignature/);
  assert.match(method, /bl3ndUVCornerSignature/);
  assert.match(method, /bl3ndUVSeamSignature/);
  assert.match(method, /bl3ndUVPinSignature/);
  assert.match(method, /bl3ndUVVertexPinSignature/);
});

test('origin moves use geometry bounds or a world-to-local cursor and compensate the object transform', () => {
  const method = scene.slice(scene.indexOf('  setObjectOrigin('), scene.indexOf('  createCameraPair(', scene.indexOf('  setObjectOrigin(')));
  assert.match(method, /mesh\.worldToLocal\(this\.cursor\.clone\(\)\)\.toArray\(\)/);
  assert.match(method, /mesh\.localToWorld\(new THREE\.Vector3\(\.\.\.offset\)\)/);
  assert.match(method, /parent\.worldToLocal\(newOriginWorld\.clone\(\)\)/);
  assert.match(method, /getObjectOriginOffset\(hem\.positions, mode, cursorLocal\)/);
  assert.match(method, /geometry\.computeBoundingBox\(\)/);
  assert.match(method, /geometry\.computeBoundingSphere\(\)/);
});

test('UV texture coordinates are reconstructed from pre-origin local positions on rebuild and restore', () => {
  assert.match(scene, /texturePositions = addTextureSpaceOffset\(data\.positions, textureSpaceOffset\)/);
  assert.match(scene, /textureSpaceOffset: mesh\.userData\.bl3ndTextureSpaceOffset \|\| null/);
  assert.match(scene, /textureSpaceOffset: mesh\.userData\.bl3ndTextureSpaceOffset \? normalizeTextureSpaceOffset/);
  assert.match(scene, /restoredTextureSpaceOffset = normalizeTextureSpaceOffset\(item\.textureSpaceOffset\)/);
  assert.match(scene, /texturePositions = addTextureSpaceOffset\(buffers\.positions, restoredTextureSpaceOffset\)/);
  assert.match(scene, /if \(restoredTextureSpaceOffset\.some\(value => Math\.abs\(value\) > 1e-12\)\) mesh\.userData\.bl3ndTextureSpaceOffset/);
  assert.match(scene, /delete mesh\.userData\.bl3ndTextureSpaceOffset/);
  assert.match(scene, /delete mesh\.userData\.bl3ndTextureSpaceOffset[\s\S]*?if \(next === 'planar'\)/);
});

test('origin offset survives duplicate and Separate Selection geometry reconstruction', () => {
  assert.match(scene, /geometryFromHem\(hem, \{[\s\S]*?textureSpaceOffset: source\.userData\.bl3ndTextureSpaceOffset/);
  assert.match(scene, /duplicate\.userData\.bl3ndTextureSpaceOffset = normalizeTextureSpaceOffset/);
  assert.match(scene, /geometryFromHem\(split\.separated, \{[\s\S]*?textureSpaceOffset: source\.userData\.bl3ndTextureSpaceOffset/);
  assert.match(scene, /separated\.userData\.bl3ndTextureSpaceOffset = normalizeTextureSpaceOffset/);
});

test('cold selected meshes hydrate before origin commands take their undo snapshot', () => {
  assert.match(main, /if \(name === 'object\.set_origin'\)[\s\S]*?addColdTarget\(mesh\)/);
  ordered(main, "if (name === 'object.set_origin')", 'for (const mesh of coldTargets)', 'origin hydration is part of preflight');
  assert.match(main, /await sceneDocument\.ensureObjectMeshHot\(mesh\)/);
});

test('Geometry Center and 3D Cursor have direct Scene controls, Command Search entries and nested Help', () => {
  assert.ok(html.includes('id="origin-to-geometry"'));
  assert.ok(html.includes('id="origin-to-cursor"'));
  assert.match(html, /<summary>Object origins<\/summary>/);
  assert.match(main, /#origin-to-geometry'\)\.addEventListener/);
  assert.match(main, /#origin-to-cursor'\)\.addEventListener/);
  assert.match(search, /origin-to-geometry[\s\S]*?object\.set_origin[\s\S]*?mode:'geometry'/);
  assert.match(search, /origin-to-cursor[\s\S]*?object\.set_origin[\s\S]*?mode:'cursor'/);
  assert.match(regression, /v0\.1\.242 Object Origin/);
  assert.match(handoff, /v0\.1\.242 — Object Origin to Geometry Center/);
});

test('Object Origin implementation is included in the offline service-worker app shell', () => {
  assert.match(worker, /'\.\/src\/core\/ObjectOrigin\.js'/);
  assert.match(html, /APP_RELEASE = '0\.1\.249'/);
  assert.match(worker, /'0\.1\.249'/);
});
