import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  GROUND_SURFACE_PAINT_MASK_SIZE,
  GROUND_SURFACE_PAINT_MASK_PIXELS,
  GROUND_SURFACE_PAINT_MAX_POINTS,
  GROUND_SURFACE_PAINT_MAX_STAMPS,
  GROUND_SURFACE_PAINT_MAX_WORK,
  GROUND_SURFACE_PAINT_RADIUS_MIN,
  GROUND_SURFACE_PAINT_RADIUS_MAX,
  GROUND_SURFACE_PAINT_STRENGTH_MIN,
  GROUND_SURFACE_PAINT_STRENGTH_MAX,
  normalizeGroundSurfacePaintMask,
  normalizeGroundSurfacePaintMasks,
  getGroundSurfacePaintMask,
  setGroundSurfacePaintMask,
  serializeGroundSurfacePaintMasks,
  sampleGroundSurfacePaintMask,
  applyGroundSurfacePaintStroke
} from '../src/core/GroundSurfaceLayerPaint.js';
import { buildGroundSurfaceLayerColors } from '../src/core/GroundObject.js';
import { buildGroundSurfaceLayerTextureField } from '../src/core/GroundSurfaceLayerTexture.js';

const bounds = { minX: -10, maxX: 10, minY: -10, maxY: 10 };

function painted(mode = 'erase', extra = {}) {
  return applyGroundSurfacePaintStroke(null, [{ u: 0.5, v: 0.5 }], {
    ...bounds, mode, radius: 2, strength: 1, size: 64, ...extra
  });
}

test('Ground paint mask defaults to full coverage and safely normalizes persisted bytes', () => {
  assert.equal(GROUND_SURFACE_PAINT_MASK_SIZE, 256);
  assert.equal(GROUND_SURFACE_PAINT_MASK_PIXELS, 65_536);
  assert.equal(sampleGroundSurfacePaintMask(null, 0.25, 0.75), 1);
  const source = new Uint8Array(GROUND_SURFACE_PAINT_MASK_PIXELS).fill(128);
  const normalized = normalizeGroundSurfacePaintMask(source);
  assert.notEqual(normalized, source);
  assert.equal(normalized.length, GROUND_SURFACE_PAINT_MASK_PIXELS);
  assert.equal(normalized[0], 128);
  assert.equal(normalizeGroundSurfacePaintMask([0, 64, 128, 255], { size: 2 })?.length, 4);
  assert.equal(normalizeGroundSurfacePaintMask([0, 255], { size: 3 }), null);
});

test('Ground paint mask samples coverage bilinearly and clamps outside coordinates', () => {
  const mask = new Uint8Array([0, 255, 255, 0]);
  assert.equal(sampleGroundSurfacePaintMask(mask, 0, 0, 2), 0);
  assert.equal(sampleGroundSurfacePaintMask(mask, 1, 0, 2), 1);
  assert.equal(sampleGroundSurfacePaintMask(mask, 0, 1, 2), 1);
  assert.equal(sampleGroundSurfacePaintMask(mask, 1, 1, 2), 0);
  assert.equal(sampleGroundSurfacePaintMask(mask, 0.5, 0.5, 2), 0.5);
  assert.equal(sampleGroundSurfacePaintMask(mask, -2, -2, 2), 0);
  assert.equal(sampleGroundSurfacePaintMask(mask, 2, 2, 2), 0);
});

test('Ground Erase creates a soft radial coverage hole without changing distant areas', () => {
  const result = painted('erase');
  assert.equal(result.changed, true);
  assert.ok(result.changedPixels > 0);
  assert.equal(result.mode, 'erase');
  const mask = result.mask;
  assert.ok(mask instanceof Uint8Array);
  assert.ok(mask[32 * 64 + 32] < 2, 'the brush center is erased');
  assert.equal(mask[0], 255, 'pixels outside the brush remain fully covered');
  assert.ok(mask[32 * 64 + 38] > 0 && mask[32 * 64 + 38] < 255, 'the brush edge has a soft gradient');
});

test('Ground Paint restores erased coverage without altering distant pixels', () => {
  const erased = painted('erase');
  const restored = applyGroundSurfacePaintStroke(erased.mask, [{ u: 0.5, v: 0.5 }], {
    ...bounds, mode: 'paint', radius: 2, strength: 1, size: 64
  });
  assert.equal(restored.changed, true);
  assert.ok(restored.mask instanceof Uint8Array, 'the local stroke retains the sparse 8-bit mask');
  assert.equal(restored.mask[32 * 64 + 32], 255, 'the brush center is fully restored');
  assert.ok(sampleGroundSurfacePaintMask(restored.mask, 32 / 63, 32 / 63, 64) > 0.99);
});

test('Ground Paint brush strength accumulates predictably and radius is bounded', () => {
  const once = painted('erase', { strength: 0.5, radius: -50 });
  assert.equal(once.radius, GROUND_SURFACE_PAINT_RADIUS_MIN);
  assert.equal(once.strength, 0.5);
  const twice = applyGroundSurfacePaintStroke(once.mask, [{ u: 0.5, v: 0.5 }], {
    ...bounds, mode: 'erase', radius: 0.15, strength: 0.5, size: 64
  });
  const centerOnce = once.mask[32 * 64 + 32];
  const centerTwice = twice.mask[32 * 64 + 32];
  assert.ok(centerOnce > 0 && centerOnce < 255);
  assert.ok(centerTwice < centerOnce);
  assert.equal(painted('erase', { strength: 8, radius: 80 }).radius, GROUND_SURFACE_PAINT_RADIUS_MAX);
  assert.equal(GROUND_SURFACE_PAINT_STRENGTH_MIN, 0.05);
  assert.equal(GROUND_SURFACE_PAINT_STRENGTH_MAX, 1);
});

test('Ground Paint interpolates drag paths with continuous brush coverage', () => {
  const result = applyGroundSurfacePaintStroke(null, [{ u: 0.2, v: 0.5 }, { u: 0.8, v: 0.5 }], {
    ...bounds, mode: 'erase', radius: 0.8, strength: 1, size: 64
  });
  assert.equal(result.changed, true);
  const mask = result.mask;
  for (const u of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    assert.ok(sampleGroundSurfacePaintMask(mask, u, 0.5, 64) < 0.3, `stroke should cover u=${u}`);
  }
  assert.ok(sampleGroundSurfacePaintMask(mask, 0.5, 0.1, 64) > 0.95, 'areas beyond the brush are unchanged');
});

test('Ground Paint rejects invalid strokes and rolls back over-budget paths atomically', () => {
  const initial = new Uint8Array(64 * 64).fill(128);
  const tooMany = Array.from({ length: GROUND_SURFACE_PAINT_MAX_POINTS + 1 }, () => ({ u: 0.5, v: 0.5 }));
  assert.equal(applyGroundSurfacePaintStroke(initial, tooMany, { ...bounds, size: 64 }).reason, 'invalid-points');
  assert.equal(applyGroundSurfacePaintStroke(initial, [{ u: 0.5, v: 0.5 }], { ...bounds, mode: 'smudge', size: 64 }).reason, 'invalid-mode');
  assert.equal(applyGroundSurfacePaintStroke(initial, [{ u: 0.5, v: 0.5 }], { minX: 1, maxX: 1, minY: 0, maxY: 1, size: 64 }).reason, 'invalid-bounds');
  const tooLong = [{ u: 0, v: 0.5 }, { u: 1, v: 0.5 }];
  const rejected = applyGroundSurfacePaintStroke(initial, tooLong, { minX: -500, maxX: 500, minY: -10, maxY: 10, mode: 'erase', radius: 0.15, size: 64 });
  assert.equal(rejected.changed, false);
  assert.equal(rejected.reason, 'stamp-budget');
  assert.deepEqual([...initial], new Array(64 * 64).fill(128), 'failed strokes do not mutate the source mask');
  assert.ok(GROUND_SURFACE_PAINT_MAX_STAMPS <= 10_000);
  assert.ok(GROUND_SURFACE_PAINT_MAX_WORK <= 2_000_000);
});

test('Ground layer vertex-color fallback obeys the painted coverage mask', () => {
  const positions = new Float32Array([-5, -5, 0, 5, -5, 0, 5, 5, 2, -5, 5, 0.5]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0.6, 0, 0.8, 0.2, 0, 0.98]);
  const open = buildGroundSurfaceLayerColors(positions, normals, { profile: 'natural', strength: 1, size: 20, paintMask: new Uint8Array(256 * 256) });
  const covered = buildGroundSurfaceLayerColors(positions, normals, { profile: 'natural', strength: 1, size: 20 });
  assert.ok(open);
  assert.ok(covered);
  assert.deepEqual([...open], new Array(positions.length).fill(1), 'unpainted pixels neutralize the procedural tint');
  assert.notDeepEqual([...covered], [...open]);
});

test('Ground texture-mask rasterizer obeys paint coverage without double-applying the vertex mask', () => {
  const positions = new Float32Array([-2, -2, 0, 2, -2, 0, 2, 2, 1.5, -2, 2, 0.5]);
  const normals = new Float32Array([0, 0, 1, 0, 0, 1, 0.75, 0, 0.66, 0.58, 0, 0.81]);
  const indices = new Uint16Array([0, 1, 2, 0, 2, 3]);
  const off = buildGroundSurfaceLayerTextureField(positions, normals, indices, {
    profile: 'natural', strength: 1, size: 20, paintMask: new Uint8Array(256 * 256).fill(0)
  });
  const full = buildGroundSurfaceLayerTextureField(positions, normals, indices, { profile: 'natural', strength: 1, size: 20 });
  assert.ok(off && full);
  assert.deepEqual([...off.values], new Array(off.values.length).fill(1));
  assert.notDeepEqual([...full.values], [...off.values]);
});

test('Ground paint mask is duplicated, serialized, restored and applied to both render paths', async () => {
  const scene = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
  const viewport = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const worker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  assert.match(scene, /paintGroundSurfaceLayer\(ground = this\.activeObject/);
  assert.match(scene, /bl3ndGroundSurfaceLayerPaintMasks = normalizeGroundSurfacePaintMasks\(/);
  assert.match(scene, /groundSurfaceLayerPaintMasks: mesh\.userData\.bl3ndEnvironmentType === 'ground'/);
  assert.match(scene, /bl3ndGroundSurfaceLayerPaintMasks = restoredGroundPaintMasks/);
  assert.match(scene, /getGroundSurfacePaintMask\(normalizeGroundSurfacePaintMasks\(/);
  assert.match(scene, /setGroundSurfacePaintMask\(masks, profile\.profile, result\.mask\)/);
  assert.match(main, /profile: session\.settings\.profile/);
  assert.match(main, /settings: \{ \.\.\.groundPaintSettings, profile: layerSettings\.profile \}/);
  assert.match(main, /commandBus\.register\('object\.paint_ground_surface_layer'/);
  assert.match(main, /run\('object\.paint_ground_surface_layer'/);
  assert.match(main, /setGroundPaintMode/);
  assert.match(main, /Disable active modifiers before painting/);
  assert.match(viewport, /setGroundPaintModeEnabled\(enabled\)/);
  assert.match(viewport, /onGroundPaintPointerStart/);
  assert.match(html, /ground-paint-mode-btn/);
  assert.match(html, /ground-paint-radius/);
  assert.match(html, /ground-paint-strength/);
  assert.match(worker, /\.\/src\/core\/GroundSurfaceLayerPaint\.js/);
});


test('Ground paint masks are isolated per biome while legacy shared masks migrate unchanged', () => {
  const legacy = painted('erase', { size: 256, radius: 1.25, strength: 1 }).mask;
  assert.ok(legacy);
  const migrated = normalizeGroundSurfacePaintMasks(undefined, legacy);
  assert.deepEqual(Object.keys(migrated).sort(), ['alpine', 'arid', 'natural', 'rocky']);
  assert.notEqual(migrated.natural, migrated.alpine, 'legacy coverage is copied, not aliased');
  for (const profile of ['natural', 'alpine', 'arid', 'rocky']) {
    assert.deepEqual([...migrated[profile]], [...legacy]);
    assert.ok(sampleGroundSurfacePaintMask(getGroundSurfacePaintMask(migrated, profile), 0.5, 0.5) < 1);
  }

  const rocky = applyGroundSurfacePaintStroke(getGroundSurfacePaintMask(migrated, 'rocky'), [{ u: 0.5, v: 0.5 }], {
    ...bounds, mode: 'paint', radius: 1.25, strength: 1, size: 256
  });
  assert.equal(rocky.changed, true);
  const updated = setGroundSurfacePaintMask(migrated, 'rocky', rocky.mask);
  assert.ok(sampleGroundSurfacePaintMask(getGroundSurfacePaintMask(updated, 'rocky'), 0.5, 0.5) > 0.98);
  assert.ok(sampleGroundSurfacePaintMask(getGroundSurfacePaintMask(updated, 'natural'), 0.5, 0.5) < 1,
    'painting Rocky does not change Natural');
  assert.ok(sampleGroundSurfacePaintMask(getGroundSurfacePaintMask(updated, 'alpine'), 0.5, 0.5) < 1,
    'painting Rocky does not change Alpine');
  assert.ok(sampleGroundSurfacePaintMask(getGroundSurfacePaintMask(updated, 'arid'), 0.5, 0.5) < 1,
    'painting Rocky does not change Arid');
});

test('Ground per-profile mask maps normalize, serialize and keep full coverage sparse', () => {
  const partial = new Uint8Array(GROUND_SURFACE_PAINT_MASK_PIXELS).fill(255);
  partial[100] = 64;
  const map = normalizeGroundSurfacePaintMasks({ natural: partial, alpine: new Uint8Array(partial.length).fill(255), unknown: partial });
  assert.deepEqual(Object.keys(map), ['natural']);
  assert.notEqual(map.natural, partial);
  const serialized = serializeGroundSurfacePaintMasks(map);
  assert.equal(serialized.natural.length, GROUND_SURFACE_PAINT_MASK_PIXELS);
  assert.equal(Object.hasOwn(serialized, 'alpine'), false);
  const roundTrip = normalizeGroundSurfacePaintMasks(serialized);
  assert.deepEqual([...roundTrip.natural], [...partial]);
  assert.deepEqual(normalizeGroundSurfacePaintMasks({}), {}, 'a present empty profile map means all masks use default full coverage');
  assert.deepEqual(setGroundSurfacePaintMask(map, 'invalid', null), null);
  assert.deepEqual(setGroundSurfacePaintMask(map, 'natural', null), {}, 'restoring full coverage removes its stored mask');
});

test('Ground mask migration and compatibility serialize active profile while storing all profile masks', async () => {
  const scene = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
  assert.match(scene, /normalizeGroundSurfacePaintMasks\(item\.groundSurfaceLayerPaintMasks, item\.groundSurfaceLayerPaintMask\)/);
  assert.match(scene, /groundSurfaceLayerPaintMask: mesh\.userData\.bl3ndEnvironmentType === 'ground'[\s\S]{0,400}getGroundSurfacePaintMask/);
  assert.match(scene, /duplicate\.userData\.bl3ndGroundSurfaceLayerPaintMasks = normalizeGroundSurfacePaintMasks/);
});
