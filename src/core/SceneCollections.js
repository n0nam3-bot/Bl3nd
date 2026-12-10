export const DEFAULT_SCENE_COLLECTION_ID = 'collection-1';
export const DEFAULT_SCENE_COLLECTION_NAME = 'Collection';
export const MAX_SCENE_COLLECTIONS = 128;
export const MAX_SCENE_COLLECTION_NAME_LENGTH = 48;
export const MAX_SCENE_COLLECTION_DEPTH = 8;

/** Normalize a collection label without allowing control characters or blank names. */
export function normalizeSceneCollectionName(value) {
  if (typeof value !== 'string') return '';
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim())
    .slice(0, MAX_SCENE_COLLECTION_NAME_LENGTH).join('');
}

/** Resolve a deterministic, Blender-style numeric suffix for collection labels. */
export function makeUniqueSceneCollectionName(value, collections = [], target = null) {
  const base = normalizeSceneCollectionName(value);
  if (!base) return '';
  const names = new Set((Array.isArray(collections) ? collections : [])
    .filter(item => item && item !== target)
    .map(item => String(item.name || '')));
  if (!names.has(base)) return base;
  const match = base.match(/^(.*?)(?:\.(\d{3,}))?$/);
  const originalStem = match?.[1] || 'Collection';
  const parsedSuffix = match?.[2] ? Number(match[2]) : 0;
  let suffix = Number.isSafeInteger(parsedSuffix) && parsedSuffix > 0 && parsedSuffix < Number.MAX_SAFE_INTEGER
    ? parsedSuffix + 1 : 1;
  while (Number.isSafeInteger(suffix)) {
    const suffixText = `.${String(suffix).padStart(3, '0')}`;
    const stem = Array.from(originalStem).slice(0, Math.max(1, MAX_SCENE_COLLECTION_NAME_LENGTH - suffixText.length)).join('');
    const candidate = `${stem}${suffixText}`;
    if (!names.has(candidate)) return candidate;
    suffix++;
  }
  return '';
}

function collectionMap(collections) {
  return new Map((Array.isArray(collections) ? collections : [])
    .filter(item => item && typeof item.id === 'string').map(item => [item.id, item]));
}

/** Return null for a stale ID; root collections have depth zero. */
export function getSceneCollectionDepth(collections, id) {
  const byId = collectionMap(collections);
  if (!byId.has(id)) return null;
  let depth = 0;
  let current = byId.get(id);
  const visited = new Set([id]);
  while (current?.parentId) {
    const parent = byId.get(current.parentId);
    if (!parent || visited.has(parent.id)) return null;
    visited.add(parent.id);
    current = parent;
    depth++;
    if (depth > MAX_SCENE_COLLECTIONS) return null;
  }
  return depth;
}

function getSceneCollectionSubtreeHeight(collections, id, visited = new Set()) {
  if (visited.has(id)) return Infinity;
  visited.add(id);
  const children = (Array.isArray(collections) ? collections : []).filter(item => item?.parentId === id);
  let height = 0;
  for (const child of children) height = Math.max(height, 1 + getSceneCollectionSubtreeHeight(collections, child.id, new Set(visited)));
  return height;
}

/** Check cycles, missing parents and depth limits before changing a parent link. */
export function canSetSceneCollectionParent(collections, id, parentId = null) {
  const rows = Array.isArray(collections) ? collections : [];
  const target = rows.find(item => item?.id === id);
  if (!target || (parentId !== null && typeof parentId !== 'string')) return false;
  if (parentId === null) return true;
  const parent = rows.find(item => item?.id === parentId);
  if (!parent || parent.id === id) return false;
  let current = parent;
  const seen = new Set();
  while (current) {
    if (current.id === id || seen.has(current.id)) return false;
    seen.add(current.id);
    current = rows.find(item => item?.id === current.parentId) || null;
  }
  const parentDepth = getSceneCollectionDepth(rows, parentId);
  if (!Number.isInteger(parentDepth)) return false;
  const subtreeHeight = getSceneCollectionSubtreeHeight(rows, id);
  return Number.isFinite(subtreeHeight) && parentDepth + 1 + subtreeHeight < MAX_SCENE_COLLECTION_DEPTH;
}

/** Mutate one validated parent link; collection order and object membership stay unchanged. */
export function setSceneCollectionParent(collections, id, parentId = null) {
  const rows = Array.isArray(collections) ? collections : [];
  const collection = rows.find(item => item?.id === id);
  if (!collection || !canSetSceneCollectionParent(rows, id, parentId)) {
    return { changed: false, reason: 'That collection move would create a cycle or exceed the nesting limit.' };
  }
  if ((collection.parentId || null) === parentId) return { changed: false, reason: 'The collection is already at that level.' };
  collection.parentId = parentId;
  return { changed: true, collection, parent: parentId ? rows.find(item => item.id === parentId) || null : null };
}

/** Delete one collection, promoting child collections and choosing a safe direct-member destination. */
export function deleteSceneCollectionRecord(collections, id) {
  const rows = Array.isArray(collections) ? collections : [];
  if (rows.length <= 1) return { changed: false, reason: 'A scene must keep at least one collection.' };
  const index = rows.findIndex(collection => collection?.id === id);
  if (index < 0) return { changed: false, reason: 'The collection no longer exists.' };
  const removed = rows[index];
  const children = rows.filter(collection => collection.parentId === removed.id);
  const parentId = rows.find(collection => collection.id === removed.parentId)?.id || null;
  const siblings = rows.filter(collection => collection.id !== removed.id && (collection.parentId || null) === parentId);
  const promotedTarget = children[0] || null;
  const target = (parentId && rows.find(collection => collection.id === parentId)) || siblings[0] || promotedTarget ||
    rows.find(collection => collection.id !== removed.id) || null;
  if (!target) return { changed: false, reason: 'A scene must keep at least one collection.' };
  rows.splice(index, 1);
  for (const child of children) child.parentId = parentId;
  return { changed: true, collection: removed, target, movedCount: 0, promotedCount: children.length };
}

/** Migrate older flat scenes and sanitize imported collection hierarchies. */
export function normalizeSceneCollections(records) {
  const source = Array.isArray(records) ? records : [];
  const collections = [];
  const ids = new Set();
  const candidateParents = new Map();
  let nextNumericId = 1;
  for (const record of source) {
    if (collections.length >= MAX_SCENE_COLLECTIONS) break;
    const id = typeof record?.id === 'string' ? record.id.trim().slice(0, 48) : '';
    const name = normalizeSceneCollectionName(record?.name);
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/i.test(id) || !name || ids.has(id)) continue;
    const uniqueName = makeUniqueSceneCollectionName(name, collections);
    if (!uniqueName) continue;
    collections.push({ id, name: uniqueName, parentId: null });
    ids.add(id);
    candidateParents.set(id, typeof record?.parentId === 'string' ? record.parentId.trim().slice(0, 48) : null);
    const numeric = id.match(/^collection-(\d+)$/);
    if (numeric) {
      const parsed = Number(numeric[1]);
      if (Number.isSafeInteger(parsed) && parsed < Number.MAX_SAFE_INTEGER) {
        nextNumericId = Math.max(nextNumericId, parsed + 1);
      }
    }
  }
  if (!collections.length) {
    collections.push({ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME, parentId: null });
    nextNumericId = 2;
  }

  // Resolve parent links after all IDs are known, then break malicious cycles deterministically.
  for (const collection of collections) {
    const parentId = candidateParents.get(collection.id);
    if (parentId && parentId !== collection.id && ids.has(parentId)) collection.parentId = parentId;
  }
  for (const collection of collections) {
    const seen = new Set([collection.id]);
    let current = collection;
    let depth = 0;
    while (current?.parentId) {
      const parent = collections.find(item => item.id === current.parentId);
      if (!parent || seen.has(parent.id)) {
        collection.parentId = null;
        break;
      }
      seen.add(parent.id);
      current = parent;
      depth++;
      if (depth >= MAX_SCENE_COLLECTION_DEPTH) {
        collection.parentId = null;
        break;
      }
    }
  }
  return { collections, collectionCounter: nextNumericId };
}

export function resolveSceneCollectionId(collections, candidate, fallback = null) {
  const rows = Array.isArray(collections) ? collections : [];
  if (typeof candidate === 'string' && rows.some(item => item?.id === candidate)) return candidate;
  if (typeof fallback === 'string' && rows.some(item => item?.id === fallback)) return fallback;
  return rows[0]?.id || DEFAULT_SCENE_COLLECTION_ID;
}
