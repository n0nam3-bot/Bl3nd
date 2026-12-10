import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, model, explorer, index, styles, worker, version] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../src/core/SceneExplorerModel.js'),
  read('../src/ui/SceneExplorer.js'), read('../index.html'), read('../src/styles.css'), read('../sw.js'), read('../version.json')
]);

test('scene collections are created by default and new, duplicate and separated meshes retain membership', () => {
  assert.match(scene, /this\.collections = \[\{ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME \}\]/);
  assert.match(scene, /mesh\.userData\.bl3ndCollectionId = resolveSceneCollectionId\(this\.collections, this\.activeCollectionId\)/);
  assert.match(scene, /duplicate\.userData\.bl3ndCollectionId = resolveSceneCollectionId\(this\.collections, source\.userData\?\.bl3ndCollectionId/);
  assert.match(scene, /separated\.userData\.bl3ndCollectionId = resolveSceneCollectionId\(this\.collections, source\.userData\?\.bl3ndCollectionId/);
});

test('collection names, order, active destination and per-mesh membership persist through scene snapshots', () => {
  assert.match(scene, /collections: this\.collections\.map\(collection => \(\{ id: collection\.id, name: collection\.name, parentId: collection\.parentId \|\| null \}\)\)/);
  assert.match(scene, /activeCollectionId: resolveSceneCollectionId\(this\.collections, this\.activeCollectionId\)/);
  assert.match(scene, /collectionId: resolveSceneCollectionId\(this\.collections, mesh\.userData\.bl3ndCollectionId\)/);
  assert.match(scene, /const nextCollectionState = normalizeSceneCollections\(data\.collections\)/);
  assert.match(scene, /mesh\.userData\.bl3ndCollectionId = resolveSceneCollectionId\(nextCollectionState\.collections, item\.collectionId, nextActiveCollectionId\)/);
  assert.match(scene, /this\.collections = previousState\.collections/);
  assert.match(scene, /this\.activeCollectionId = previousState\.activeCollectionId/);
});

test('collection create, rename, delete and multi-selection move are bounded scene operations', () => {
  for (const name of ['createCollection', 'renameCollection', 'reparentCollection', 'deleteCollection', 'moveSelectedObjectsToCollection', 'setActiveCollection']) {
    assert.match(scene, new RegExp(`\\b${name}\\(`));
  }
  assert.match(scene, /MAX_SCENE_COLLECTIONS/);
  assert.match(scene, /setSceneCollectionParent/);
  assert.match(scene, /deleteSceneCollectionRecord/);
  assert.match(scene, /parentId: collection\.parentId \|\| null/);

  assert.match(scene, /const selected = \[\.\.\.this\.selectedObjects\]\.filter\(object => this\.objects\.includes\(object\)\)/);
  for (const action of ['create', 'rename', 'reparent', 'delete', 'move_selection', 'set_active']) {
    assert.match(main, new RegExp(`scene\\.collection\\.${action}`));
  }
  assert.match(main, /recordUndo: false/);
});

test('Scene Explorer renders collapsible collection groups and direct Object Mode controls', () => {
  assert.match(model, /kind: 'collection'/);
  assert.match(model, /visitCollection/);
  assert.match(model, /indentTargetId/);
  assert.match(model, /collapsedCollections/);
  assert.match(explorer, /scene-explorer-add-collection/);
  assert.match(explorer, /move-selection-to-collection/);
  assert.match(explorer, /create-child-collection/);
  assert.match(explorer, /indent-collection/);
  assert.match(explorer, /outdent-collection/);
  assert.match(explorer, /rename-collection/);
  assert.match(explorer, /delete-collection/);
  assert.match(index, /id="scene-explorer-add-collection"/);
  assert.match(styles, /\.scene-explorer-collection-row/);
  assert.match(index, /Mesh Collections in Scene Explorer/);
  assert.match(index, /nested Collection tree/);
});

test('the app shell includes collection persistence code and all release markers agree', () => {
  assert.match(worker, /'\.\/src\/core\/SceneCollections\.js'/);
  assert.match(worker, /0\.1\.273/);
  assert.match(index, /app-release" content="0\.1\.273"/);
  assert.match(index, /APP v0\.1\.273/);
  assert.match(index, /APP_RELEASE = '0\.1\.273'/);
  assert.equal(JSON.parse(version).version, '0.1.273');
});
