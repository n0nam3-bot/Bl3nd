import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS,
  buildAnimationDopeSheetTracks,
  filterAnimationDopeSheetTracks,
  getAnimationDopeSheetMarkerPosition
} from '../src/core/AnimationDopeSheet.js';

const object = (uuid, name) => ({ uuid, name });
const keys = frames => frames.map(frame => ({ frame, interpolation: 'LINEAR' }));

test('Dope Sheet enumerates transform, camera, light and material-slot tracks independently', () => {
  const mesh = object('mesh-1', 'Robot');
  const camera = object('camera-1', 'Shot Camera');
  const light = object('light-1', 'Key Light');
  const tracks = buildAnimationDopeSheetTracks({
    meshes: [mesh], cameras: [camera], lights: [light],
    getTransformKeyframes: target => target === mesh || target === camera ? keys([1, 24]) : keys([12]),
    getMaterialAnimationTracks: target => target === mesh ? [{ slotIndex: 1, keyframes: keys([8, 16, 24]) }] : [],
    getMaterialSlotLabels: () => ['Base', 'Metal']
  });
  assert.deepEqual(tracks.map(track => track.id), [
    'mesh:mesh-1:transform', 'mesh:mesh-1:material:1', 'camera:camera-1:transform', 'light:light-1:transform'
  ]);
  assert.equal(tracks[1].label, 'Material · Metal');
  assert.equal(tracks[1].targetKind, 'mesh');
  assert.equal(tracks[1].slotIndex, 1);
  assert.equal(tracks[3].label, 'Light Transform');
  assert.equal(tracks[0].object, mesh);
});

test('Dope Sheet drops invalid, empty and non-addressable tracks', () => {
  const mesh = object('m', 'Mesh');
  const tracks = buildAnimationDopeSheetTracks({
    meshes: [mesh, { name: 'No UUID' }],
    getTransformKeyframes: target => target === mesh ? [{ frame: 0 }, { frame: 1001 }, { frame: 4 }] : [],
    getMaterialAnimationTracks: () => [{ slotIndex: -1, keyframes: keys([2]) }, { slotIndex: 0, keyframes: [] }]
  });
  assert.equal(tracks.length, 1);
  assert.deepEqual(tracks[0].keyframes.map(key => key.frame), [4]);
});

test('Dope Sheet search matches target names, track kinds and channel labels', () => {
  const mesh = object('m', 'Robot');
  const tracks = buildAnimationDopeSheetTracks({
    meshes: [mesh], getTransformKeyframes: () => keys([1]),
    getMaterialAnimationTracks: () => [{ slotIndex: 0, keyframes: keys([12]) }],
    getMaterialSlotLabels: () => ['Chrome Surface']
  });
  assert.deepEqual(filterAnimationDopeSheetTracks(tracks, 'chrome').map(track => track.slotIndex), [0]);
  assert.deepEqual(filterAnimationDopeSheetTracks(tracks, 'robot').length, 2);
  assert.deepEqual(filterAnimationDopeSheetTracks(tracks, 'missing'), []);
  assert.equal(ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS, 64);
});

test('Dope Sheet marker positions reject keys outside the visible range', () => {
  assert.equal(getAnimationDopeSheetMarkerPosition(1, 1, 101), 0);
  assert.equal(getAnimationDopeSheetMarkerPosition(51, 1, 101), 50);
  assert.equal(getAnimationDopeSheetMarkerPosition(101, 1, 101), 100);
  assert.equal(getAnimationDopeSheetMarkerPosition(0, 1, 101), null);
  assert.equal(getAnimationDopeSheetMarkerPosition(102, 1, 101), null);
  assert.equal(getAnimationDopeSheetMarkerPosition(1, 1, 1), null);
});
