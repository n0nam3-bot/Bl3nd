import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_CAMERA_OBJECT_SETTINGS,
  normalizeCameraObjectSettings,
  sameCameraObjectSettings,
  serializeCameraObject
} from '../src/core/CameraObject.js';

test('camera object settings have an independent perspective-camera default', () => {
  const first = normalizeCameraObjectSettings();
  const second = normalizeCameraObjectSettings();
  assert.deepEqual(first, {
    id: '', name: 'Camera', position: [7, -9, 7], rotation: [0, 0, 0],
    fov: 48, near: 0.05, far: 2000, selectionLocked: false, guideVisible: true
  });
  first.position[0] = 99;
  assert.deepEqual(second.position, [7, -9, 7]);
  assert.equal(DEFAULT_CAMERA_OBJECT_SETTINGS.fov, 48);
});

test('camera object settings normalize vectors and clamp perspective projection ranges', () => {
  assert.deepEqual(normalizeCameraObjectSettings({
    name: '  Capture\n Camera  ', position: [-2000000, 2.5, 7], rotation: [0, 1, -2],
    fov: 200, near: -1, far: 0
  }), {
    id: '', name: 'Capture  Camera', position: [-1000000, 2.5, 7], rotation: [0, 1, -2],
    fov: 120, near: 0.001, far: 2000, selectionLocked: false, guideVisible: true
  });
});

test('camera object partial settings preserve all omitted values', () => {
  const prior = normalizeCameraObjectSettings({
    id: 'camera-2', name: 'Portrait', position: [1, 2, 3], rotation: [0.1, 0.2, 0.3],
    fov: 35, near: 0.1, far: 800, selectionLocked: false
  });
  assert.deepEqual(normalizeCameraObjectSettings({ fov: 70 }, prior), {
    ...prior, fov: 70
  });
});

test('camera object settings equality compares values rather than array identity', () => {
  const a = normalizeCameraObjectSettings({ id: 'camera-1', position: [1, 2, 3] });
  const b = normalizeCameraObjectSettings({ id: 'camera-1', position: [1, 2, 3] });
  assert.equal(sameCameraObjectSettings(a, b), true);
  assert.equal(sameCameraObjectSettings(a, { ...b, fov: 60 }), false);
  assert.equal(sameCameraObjectSettings(a, { ...b, guideVisible: false }), false);
  assert.equal(sameCameraObjectSettings(null, b), false);
});


test('live perspective cameras serialize to detached scene-camera settings', () => {
  const camera = {
    isPerspectiveCamera: true,
    userData: { bl3ndCameraId: 'camera-004' },
    name: 'Render Camera',
    position: { toArray: () => [2, -4, 8] },
    rotation: { toArray: () => [0.1, 0.2, 0.3, 'XYZ'] },
    fov: 62, near: 0.1, far: 900
  };
  camera.userData.bl3ndCameraGuideVisible = false;
  const saved = serializeCameraObject(camera);
  assert.deepEqual(saved, {
    id: 'camera-004', name: 'Render Camera', position: [2, -4, 8],
    rotation: [0.1, 0.2, 0.3], fov: 62, near: 0.1, far: 900, selectionLocked: false, guideVisible: false
  });
  saved.position[0] = 99;
  assert.deepEqual(camera.position.toArray(), [2, -4, 8]);
  assert.equal(serializeCameraObject({ isPerspectiveCamera: false }), null);
});


test('camera selection locks are normalized and included in persistent camera snapshots', () => {
  const locked = normalizeCameraObjectSettings({ id: 'camera-008', selectionLocked: true });
  const unlocked = normalizeCameraObjectSettings({ id: 'camera-008', selectionLocked: false });
  assert.equal(locked.selectionLocked, true);
  assert.equal(unlocked.selectionLocked, false);
  assert.equal(sameCameraObjectSettings(locked, unlocked), false);
  const camera = {
    isPerspectiveCamera: true,
    userData: { bl3ndCameraId: 'camera-008', selectionLocked: true },
    name: 'Locked Camera',
    position: { toArray: () => [1, 2, 3] },
    rotation: { toArray: () => [0, 0, 0, 'XYZ'] },
    fov: 48, near: 0.05, far: 2000
  };
  assert.equal(serializeCameraObject(camera).selectionLocked, true);
  assert.equal(serializeCameraObject(camera).guideVisible, true, 'legacy cameras without a guide flag default to visible');
});
