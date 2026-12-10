export const DEFAULT_SCENE_COLLECTION_ID = 'collection-1';
export const DEFAULT_SCENE_COLLECTION_NAME = 'Collection';
export const MAX_SCENE_COLLECTIONS = 128;
export const MAX_SCENE_COLLECTION_NAME_LENGTH = 48;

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

/** Migrate old scenes and validate collection records without touching mesh data. */
export function normalizeSceneCollections(records) {
  const source = Array.isArray(records) ? records : [];
  const collections = [];
  const ids = new Set();
  let nextNumericId = 1;
  for (const record of source) {
    if (collections.length >= MAX_SCENE_COLLECTIONS) break;
    const id = typeof record?.id === 'string' ? record.id.trim().slice(0, 48) : '';
    const name = normalizeSceneCollectionName(record?.name);
    if (!/^[a-z0-9][a-z0-9_-]{0,47}$/i.test(id) || !name || ids.has(id)) continue;
    const uniqueName = makeUniqueSceneCollectionName(name, collections);
    if (!uniqueName) continue;
    collections.push({ id, name: uniqueName });
    ids.add(id);
    const numeric = id.match(/^collection-(\d+)$/);
    if (numeric) {
      const parsed = Number(numeric[1]);
      if (Number.isSafeInteger(parsed) && parsed < Number.MAX_SAFE_INTEGER) {
        nextNumericId = Math.max(nextNumericId, parsed + 1);
      }
    }
  }
  if (!collections.length) {
    collections.push({ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME });
    nextNumericId = 2;
  }
  return { collections, collectionCounter: nextNumericId };
}

export function resolveSceneCollectionId(collections, candidate, fallback = null) {
  const rows = Array.isArray(collections) ? collections : [];
  if (typeof candidate === 'string' && rows.some(item => item?.id === candidate)) return candidate;
  if (typeof fallback === 'string' && rows.some(item => item?.id === fallback)) return fallback;
  return rows[0]?.id || DEFAULT_SCENE_COLLECTION_ID;
}
