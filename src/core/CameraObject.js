export const DEFAULT_CAMERA_OBJECT_SETTINGS = Object.freeze({
  name: 'Camera',
  position: Object.freeze([7, -9, 7]),
  rotation: Object.freeze([0, 0, 0]),
  fov: 48,
  near: 0.05,
  far: 2000,
  selectionLocked: false,
  guideVisible: true
});

const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

function vector3(value, fallback, limit) {
  if (!Array.isArray(value) || value.length < 3) return [...fallback];
  return value.slice(0, 3).map((item, index) => clamp(item, -limit, limit, fallback[index]));
}

function cleanName(value, fallback) {
  if (typeof value !== 'string') return fallback;
  const result = Array.from(value.replace(/[\u0000-\u001f\u007f]/g, ' ').trim()).slice(0, 80).join('');
  return result || fallback;
}

/** Normalize the serializable settings owned by one independent scene camera. */
export function normalizeCameraObjectSettings(settings = {}, fallback = DEFAULT_CAMERA_OBJECT_SETTINGS) {
  const base = fallback || DEFAULT_CAMERA_OBJECT_SETTINGS;
  const near = clamp(settings.near, 0.001, 10000, base.near);
  const requestedFar = Number(settings.far);
  const farFallback = Number.isFinite(Number(base.far)) && Number(base.far) > near ? Number(base.far) : near + 1000;
  const far = clamp(Number.isFinite(requestedFar) && requestedFar > near ? requestedFar : farFallback,
    near + 0.001, 10000000, farFallback);
  return {
    id: cleanName(settings.id, cleanName(base.id, '')),
    name: cleanName(settings.name, base.name),
    position: vector3(settings.position, base.position, 1000000),
    rotation: vector3(settings.rotation, base.rotation, Math.PI * 100),
    fov: clamp(settings.fov, 10, 120, base.fov),
    near,
    far,
    selectionLocked: settings.selectionLocked === true,
    guideVisible: settings.guideVisible !== false
  };
}

export function sameCameraObjectSettings(a, b) {
  if (!a || !b) return false;
  const left = normalizeCameraObjectSettings(a);
  const right = normalizeCameraObjectSettings(b);
  return left.id === right.id && left.name === right.name && left.fov === right.fov &&
    left.near === right.near && left.far === right.far && left.selectionLocked === right.selectionLocked &&
    left.guideVisible === right.guideVisible &&
    left.position.every((value, index) => value === right.position[index]) &&
    left.rotation.every((value, index) => value === right.rotation[index]);
}

/** Read detached primitive values from a live Three.js PerspectiveCamera. */
export function serializeCameraObject(camera) {
  if (!camera?.isPerspectiveCamera) return null;
  return normalizeCameraObjectSettings({
    id: camera.userData?.bl3ndCameraId,
    name: camera.name,
    position: camera.position?.toArray?.(),
    rotation: camera.rotation?.toArray?.().slice(0, 3),
    fov: camera.fov,
    near: camera.near,
    far: camera.far,
    selectionLocked: camera.userData?.selectionLocked === true,
    guideVisible: camera.userData?.bl3ndCameraGuideVisible !== false
  });
}
