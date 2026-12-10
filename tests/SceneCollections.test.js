import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCENE_COLLECTION_ID,
  DEFAULT_SCENE_COLLECTION_NAME,
  MAX_SCENE_COLLECTIONS,
  normalizeSceneCollectionName,
  makeUniqueSceneCollectionName,
  normalizeSceneCollections,
  resolveSceneCollectionId,
  MAX_SCENE_COLLECTION_DEPTH,
  getSceneCollectionDepth,
  canSetSceneCollectionParent,
  setSceneCollectionParent,
  deleteSceneCollectionRecord
} from '../src/core/SceneCollections.js';

test('collection labels remove control characters, trim whitespace and cap length', () => {
  assert.equal(normalizeSceneCollectionName('  Props\n\tSet  '), 'Props  Set');
  assert.equal(normalizeSceneCollectionName('  \u0000\u0001  '), '');
  assert.equal([...normalizeSceneCollectionName('x'.repeat(200))].length, 48);
  assert.equal(normalizeSceneCollectionName(null), '');
});

test('collection names receive deterministic numeric suffixes without renaming peers', () => {
  const collections = [{ id: 'a', name: 'Props' }, { id: 'b', name: 'Props.001' }];
  assert.equal(makeUniqueSceneCollectionName('Props', collections), 'Props.002');
  assert.equal(makeUniqueSceneCollectionName('Props', collections, collections[0]), 'Props');
  assert.equal(makeUniqueSceneCollectionName('  ', collections), '');
});

test('legacy scenes without collection records migrate to one default collection', () => {
  const result = normalizeSceneCollections(undefined);
  assert.deepEqual(result, {
    collections: [{ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME, parentId: null }],
    collectionCounter: 2
  });
});

test('collection records reject invalid/duplicate IDs, cap count and normalize duplicate labels', () => {
  const records = [
    { id: 'alpha', name: 'Props' },
    { id: 'alpha', name: 'Ignored duplicate id' },
    { id: 'bad id', name: 'Invalid ID' },
    { id: 'beta', name: 'Props' },
    ...Array.from({ length: MAX_SCENE_COLLECTIONS + 4 }, (_, index) => ({ id: `custom-${index}`, name: `Set ${index}` }))
  ];
  const result = normalizeSceneCollections(records);
  assert.equal(result.collections.length, MAX_SCENE_COLLECTIONS);
  assert.deepEqual(result.collections.slice(0, 2), [
    { id: 'alpha', name: 'Props', parentId: null }, { id: 'beta', name: 'Props.001', parentId: null }
  ]);
});

test('collection resolver falls back safely for stale IDs', () => {
  const collections = [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }];
  assert.equal(resolveSceneCollectionId(collections, 'b'), 'b');
  assert.equal(resolveSceneCollectionId(collections, 'gone', 'b'), 'b');
  assert.equal(resolveSceneCollectionId(collections, 'gone'), 'a');
  assert.equal(resolveSceneCollectionId([], 'gone'), DEFAULT_SCENE_COLLECTION_ID);
});


test('uniquified collection names stay within the public 48-character limit', () => {
  const long = 'x'.repeat(48);
  const unique = makeUniqueSceneCollectionName(long, [{ id: 'long', name: long }]);
  assert.equal([...unique].length, 48);
  assert.match(unique, /\.001$/);
});

test('unsafe numeric IDs cannot overflow the next generated collection ID', () => {
  const result = normalizeSceneCollections([
    { id: 'collection-999999999999999999999999999999999999', name: 'Imported' }
  ]);
  assert.equal(Number.isSafeInteger(result.collectionCounter), true);
  assert.equal(result.collectionCounter, 1);
});


test('duplicate names with oversized numeric suffixes still normalize deterministically', () => {
  const name = 'Props.999999999999999999999999';
  assert.equal(makeUniqueSceneCollectionName(name, [{ id: 'a', name }]), 'Props.001');
});


test('collection hierarchy preserves valid parent links and normalizes missing/self/cyclic parents', () => {
  const result = normalizeSceneCollections([
    { id: 'root', name: 'Root' },
    { id: 'child', name: 'Child', parentId: 'root' },
    { id: 'grand', name: 'Grandchild', parentId: 'child' },
    { id: 'cycle-a', name: 'Cycle A', parentId: 'cycle-b' },
    { id: 'cycle-b', name: 'Cycle B', parentId: 'cycle-a' },
    { id: 'missing', name: 'Missing', parentId: 'not-there' },
    { id: 'self', name: 'Self', parentId: 'self' }
  ]);
  const byId = new Map(result.collections.map(item => [item.id, item]));
  assert.deepEqual(byId.get('root'), { id: 'root', name: 'Root', parentId: null });
  assert.equal(byId.get('child').parentId, 'root');
  assert.equal(byId.get('grand').parentId, 'child');
  assert.equal(byId.get('cycle-a').parentId, null);
  assert.equal(byId.get('cycle-b').parentId, 'cycle-a');
  assert.equal(byId.get('missing').parentId, null);
  assert.equal(byId.get('self').parentId, null);
  assert.equal(getSceneCollectionDepth(result.collections, 'grand'), 2);
});

test('collection reparent policy rejects self, descendant cycles and excessive depth', () => {
  const collections = [
    { id: 'a', name: 'A', parentId: null },
    { id: 'b', name: 'B', parentId: 'a' },
    { id: 'c', name: 'C', parentId: 'b' },
    { id: 'sibling', name: 'Sibling', parentId: null }
  ];
  assert.equal(canSetSceneCollectionParent(collections, 'b', 'c'), false);
  assert.equal(canSetSceneCollectionParent(collections, 'b', 'b'), false);
  assert.equal(canSetSceneCollectionParent(collections, 'c', 'sibling'), true);
  assert.equal(canSetSceneCollectionParent(collections, 'a', null), true);
  const deep = Array.from({ length: MAX_SCENE_COLLECTION_DEPTH }, (_, index) => ({
    id: `d${index}`, name: `Depth ${index}`, parentId: index ? `d${index - 1}` : null
  }));
  assert.equal(getSceneCollectionDepth(deep, `d${MAX_SCENE_COLLECTION_DEPTH - 1}`), MAX_SCENE_COLLECTION_DEPTH - 1);
  assert.equal(canSetSceneCollectionParent(deep, 'd0', `d${MAX_SCENE_COLLECTION_DEPTH - 1}`), false);
});


test('reparenting preserves descendants and rejects any cycle before mutation', () => {
  const collections = [
    { id: 'root-a', name: 'Root A', parentId: null },
    { id: 'root-b', name: 'Root B', parentId: null },
    { id: 'child', name: 'Child', parentId: null },
    { id: 'grand', name: 'Grand', parentId: 'child' }
  ];
  const moved = setSceneCollectionParent(collections, 'child', 'root-b');
  assert.equal(moved.changed, true);
  assert.equal(moved.parent.id, 'root-b');
  assert.equal(collections.find(item => item.id === 'grand').parentId, 'child');
  const before = collections.map(item => ({ ...item }));
  const rejected = setSceneCollectionParent(collections, 'root-b', 'grand');
  assert.equal(rejected.changed, false);
  assert.deepEqual(collections, before);
});

test('deleting nested collections promotes children and returns a safe direct-member target', () => {
  const collections = [
    { id: 'root', name: 'Root', parentId: null },
    { id: 'child', name: 'Child', parentId: 'root' },
    { id: 'grand', name: 'Grand', parentId: 'child' },
    { id: 'sibling', name: 'Sibling', parentId: null }
  ];
  const result = deleteSceneCollectionRecord(collections, 'child');
  assert.equal(result.changed, true);
  assert.equal(result.target.id, 'root');
  assert.equal(result.promotedCount, 1);
  assert.equal(collections.some(item => item.id === 'child'), false);
  assert.equal(collections.find(item => item.id === 'grand').parentId, 'root');
});

test('deleting a root collection promotes child groups and moves direct content to a remaining collection', () => {
  const collections = [
    { id: 'root', name: 'Root', parentId: null },
    { id: 'child', name: 'Child', parentId: 'root' },
    { id: 'sibling', name: 'Sibling', parentId: null }
  ];
  const result = deleteSceneCollectionRecord(collections, 'root');
  assert.equal(result.target.id, 'sibling');
  assert.equal(collections.find(item => item.id === 'child').parentId, null);
  assert.equal(collections.length, 2);
});
