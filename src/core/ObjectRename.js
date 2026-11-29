export const MAX_OBJECT_NAME_LENGTH = 80;

/** Return a trimmed, printable object name with a bounded display length. */
export function normalizeObjectName(value) {
  if (typeof value !== 'string') return '';
  return Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim())
    .slice(0, MAX_OBJECT_NAME_LENGTH)
    .join('');
}

/** Resolve a Blender-style numeric suffix without renaming any other object. */
export function makeUniqueObjectName(requestedName, objects = [], target = null) {
  const base = normalizeObjectName(requestedName);
  if (!base) return '';
  const names = new Set((Array.isArray(objects) ? objects : [])
    .filter(object => object && object !== target)
    .map(object => String(object.name || '')));
  if (!names.has(base)) return base;

  const match = base.match(/^(.*?)(?:\.(\d{3,}))?$/);
  const stem = match?.[1] || 'Object';
  let suffix = match?.[2] ? Number(match[2]) + 1 : 1;
  while (Number.isSafeInteger(suffix)) {
    const candidate = `${stem}.${String(suffix).padStart(3, '0')}`;
    if (!names.has(candidate)) return candidate;
    suffix++;
  }
  return '';
}
