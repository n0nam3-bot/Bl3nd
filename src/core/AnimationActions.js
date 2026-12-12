import { normalizeTransformKeyframes } from './AnimationTimeline.js';
import { normalizeMaterialKeyframes } from './MaterialAnimation.js';

export const ANIMATION_ACTION_LIMITS = Object.freeze({ actions: 64, nameLength: 64, keyframes: 120 });

function cleanName(value, fallback = 'Action') {
  const name = String(value ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, ANIMATION_ACTION_LIMITS.nameLength);
  return name || fallback;
}

function uniqueName(actions, requested, exceptId = null) {
  const base = cleanName(requested);
  const used = new Set(actions.filter(action => action.id !== exceptId).map(action => action.name.toLowerCase()));
  if (!used.has(base.toLowerCase())) return base;
  for (let suffix = 2; suffix < 10000; suffix++) {
    const tail = ` ${suffix}`;
    const candidate = `${base.slice(0, ANIMATION_ACTION_LIMITS.nameLength - tail.length)}${tail}`;
    if (!used.has(candidate.toLowerCase())) return candidate;
  }
  return `${base.slice(0, 54)} Copy`;
}

function normalizeAction(input) {
  if (!input || typeof input !== 'object') return null;
  const id = String(input.id ?? '').trim();
  if (!/^action-[a-zA-Z0-9_-]{1,48}$/.test(id)) return null;
  const kind = input.kind === 'material' ? 'material' : input.kind === 'transform' ? 'transform' : null;
  if (!kind) return null;
  const keyframes = (kind === 'transform' ? normalizeTransformKeyframes(input.keyframes) : normalizeMaterialKeyframes(input.keyframes))
    .slice(0, ANIMATION_ACTION_LIMITS.keyframes);
  if (!keyframes.length) return null;
  return {
    id,
    name: cleanName(input.name),
    kind,
    sourceLabel: cleanName(input.sourceLabel, 'Animation Track'),
    keyframes
  };
}

export function normalizeAnimationActions(input) {
  if (!Array.isArray(input)) return [];
  const actions = [];
  const ids = new Set();
  for (const record of input) {
    if (actions.length >= ANIMATION_ACTION_LIMITS.actions) break;
    const action = normalizeAction(record);
    if (!action || ids.has(action.id)) continue;
    action.name = uniqueName(actions, action.name);
    ids.add(action.id);
    actions.push(action);
  }
  return actions;
}

function detachedAction(action) {
  return normalizeAction(action);
}

export function createAnimationActionRecord(inputActions, inputAction) {
  const actions = normalizeAnimationActions(inputActions);
  if (actions.length >= ANIMATION_ACTION_LIMITS.actions) {
    return { ok: false, reason: `A scene can store at most ${ANIMATION_ACTION_LIMITS.actions} named animation Actions.` };
  }
  const action = normalizeAction(inputAction);
  if (!action) return { ok: false, reason: 'An Action needs a valid name, type and at least one valid keyframe.' };
  if (actions.some(item => item.id === action.id)) return { ok: false, reason: 'That Animation Action ID is already in use.' };
  action.name = uniqueName(actions, action.name);
  const next = [...actions, action];
  return { ok: true, actions: next, action: detachedAction(action) };
}

export function renameAnimationActionRecord(inputActions, actionId, name) {
  const actions = normalizeAnimationActions(inputActions);
  const index = actions.findIndex(action => action.id === String(actionId));
  if (index < 0) return { changed: false, reason: 'Select an existing Animation Action to rename.' };
  const nextName = cleanName(name, 'Action');
  if (actions[index].name === nextName) return { changed: false, reason: 'The Animation Action already has that name.' };
  const next = actions.map((action, itemIndex) => itemIndex === index
    ? { ...action, name: uniqueName(actions, nextName, action.id) }
    : detachedAction(action));
  return { changed: true, actions: next, action: detachedAction(next[index]) };
}

export function duplicateAnimationActionRecord(inputActions, actionId, newId) {
  const actions = normalizeAnimationActions(inputActions);
  const source = actions.find(action => action.id === String(actionId));
  if (!source) return { changed: false, reason: 'Select an existing Animation Action to duplicate.' };
  if (actions.length >= ANIMATION_ACTION_LIMITS.actions) {
    return { changed: false, reason: `A scene can store at most ${ANIMATION_ACTION_LIMITS.actions} named animation Actions.` };
  }
  const action = detachedAction({ ...source, id: String(newId ?? ''), name: uniqueName(actions, `${source.name} Copy`) });
  if (!action || actions.some(item => item.id === action.id)) return { changed: false, reason: 'Could not allocate a unique Animation Action ID.' };
  const next = [...actions, action];
  return { changed: true, actions: next, action: detachedAction(action) };
}

export function deleteAnimationActionRecord(inputActions, actionId) {
  const actions = normalizeAnimationActions(inputActions);
  const next = actions.filter(action => action.id !== String(actionId));
  if (next.length === actions.length) return { changed: false, reason: 'Select an existing Animation Action to delete.' };
  return { changed: true, actions: next };
}
