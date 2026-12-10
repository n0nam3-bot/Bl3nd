import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SCENE_COLLECTION_ID,
  DEFAULT_SCENE_COLLECTION_NAME,
  MAX_SCENE_COLLECTIONS,
  normalizeSceneCollectionName,
  makeUniqueSceneCollectionName,
  normalizeSceneCollections,
  resolveSceneCollectionId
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
    collections: [{ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME }],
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
    { id: 'alpha', name: 'Props' }, { id: 'beta', name: 'Props.001' }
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
