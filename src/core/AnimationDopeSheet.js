/** Build a bounded, renderer-independent index of every animated scene track. */
export const ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS = 64;

const TRACK_KIND_ORDER = Object.freeze({ mesh: 0, camera: 1, light: 2 });

function safeName(object, fallback) {
  const name = typeof object?.name === 'string' ? object.name.trim() : '';
  return name.slice(0, 80) || fallback;
}

function copyKeys(keys) {
  if (!Array.isArray(keys)) return [];
  return keys.map(key => ({ frame: Number(key.frame), interpolation: String(key.interpolation || 'LINEAR').toUpperCase() }))
    .filter(key => Number.isInteger(key.frame) && key.frame >= 1 && key.frame <= 1000)
    .sort((a, b) => a.frame - b.frame);
}

/**
 * Each transform object is one track; each animated material slot is one track.
 * Object references are intentionally retained for the caller's in-memory
 * selection actions and are never serialized into the scene document.
 */
export function buildAnimationDopeSheetTracks({
  meshes = [], cameras = [], lights = [],
  getTransformKeyframes = () => [],
  getMaterialAnimationTracks = () => [],
  getMaterialSlotLabels = () => []
} = {}) {
  const tracks = [];
  const addTransform = (object, targetKind, index) => {
    if (!object || typeof object.uuid !== 'string') return;
    const keyframes = copyKeys(getTransformKeyframes(object));
    if (!keyframes.length) return;
    const kindLabel = targetKind === 'mesh' ? 'Object' : targetKind === 'camera' ? 'Camera' : 'Light';
    tracks.push({
      id: `${targetKind}:${object.uuid}:transform`, targetKind, targetUuid: object.uuid,
      object, slotIndex: null, name: safeName(object, `${kindLabel} ${index + 1}`),
      channel: 'Transform', label: `${kindLabel} Transform`, keyframes, keyCount: keyframes.length
    });
  };
  meshes.forEach((mesh, index) => {
    addTransform(mesh, 'mesh', index);
    const labels = getMaterialSlotLabels(mesh) || [];
    for (const track of getMaterialAnimationTracks(mesh) || []) {
      const slotIndex = Number(track?.slotIndex);
      const keyframes = copyKeys(track?.keyframes);
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || !keyframes.length || typeof mesh?.uuid !== 'string') continue;
      const slotName = String(labels[slotIndex] || `Slot ${slotIndex + 1}`).slice(0, 48);
      tracks.push({
        id: `mesh:${mesh.uuid}:material:${slotIndex}`, targetKind: 'mesh', targetUuid: mesh.uuid,
        object: mesh, slotIndex, name: safeName(mesh, `Object ${index + 1}`),
        channel: 'Material', label: `Material · ${slotName}`, keyframes, keyCount: keyframes.length
      });
    }
  });
  cameras.forEach((camera, index) => addTransform(camera, 'camera', index));
  lights.forEach((light, index) => addTransform(light, 'light', index));
  tracks.sort((a, b) => TRACK_KIND_ORDER[a.targetKind] - TRACK_KIND_ORDER[b.targetKind] ||
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }) ||
    (a.slotIndex ?? -1) - (b.slotIndex ?? -1));
  return tracks;
}

export function filterAnimationDopeSheetTracks(tracks, query = '') {
  const source = Array.isArray(tracks) ? tracks : [];
  const needle = String(query || '').trim().toLocaleLowerCase();
  if (!needle) return source.slice();
  return source.filter(track => `${track.name} ${track.label} ${track.targetKind}`.toLocaleLowerCase().includes(needle));
}

export function getAnimationDopeSheetMarkerPosition(frame, startFrame, endFrame) {
  const value = Number(frame), start = Number(startFrame), end = Number(endFrame);
  if (![value, start, end].every(Number.isFinite) || end <= start || value < start || value > end) return null;
  return Math.max(0, Math.min(100, ((value - start) / (end - start)) * 100));
}
