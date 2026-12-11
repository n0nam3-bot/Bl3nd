import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_RENDER_OUTPUT_PRESETS,
  getDefaultRenderOutputPreset,
  getRenderOutputPresets,
  resolveRenderOutputPreset,
  buildRenderOutputFilename
} from '../src/core/RenderOutput.js';

test('mobile render output exposes only the bounded HD preset', () => {
  assert.deepEqual(getRenderOutputPresets('Mobile').map(item => item.id), ['hd']);
  assert.equal(getDefaultRenderOutputPreset('Mobile'), 'hd');
  assert.deepEqual(resolveRenderOutputPreset('hd', 'Mobile'), {
    ok: true,
    ...DEFAULT_RENDER_OUTPUT_PRESETS.hd,
    aspect: 16 / 9,
    pixels: 1280 * 720
  });
});

test('PC render output exposes HD, Full HD and QHD with Full HD as default', () => {
  assert.deepEqual(getRenderOutputPresets('PC').map(item => item.id), ['hd', 'full-hd', 'qhd']);
  assert.equal(getDefaultRenderOutputPreset('PC'), 'full-hd');
  assert.equal(resolveRenderOutputPreset('full-hd', 'PC').pixels, 1920 * 1080);
  assert.equal(resolveRenderOutputPreset('qhd', 'PC').pixels, 2560 * 1440);
});

test('unknown and out-of-tier render sizes reject without guessing', () => {
  assert.equal(resolveRenderOutputPreset('4k', 'PC').ok, false);
  assert.equal(resolveRenderOutputPreset('qhd', 'Mobile').ok, false);
  assert.equal(resolveRenderOutputPreset('full-hd', 'Mobile').ok, false);
});

test('PNG filename sanitizes filesystem-reserved characters and uses a stable UTC date', () => {
  assert.equal(
    buildRenderOutputFilename('Hero / Main: Camera?', new Date('2026-12-10T23:59:00Z')),
    'Bl3nd_Hero_Main_Camera_2026-12-10.png'
  );
  assert.equal(buildRenderOutputFilename('***', new Date('2026-01-02T00:00:00Z')), 'Bl3nd_Camera_2026-01-02.png');
  assert.match(buildRenderOutputFilename('', new Date('2026-01-02T00:00:00Z')), /^Bl3nd_Camera_2026-01-02\.png$/);
});
