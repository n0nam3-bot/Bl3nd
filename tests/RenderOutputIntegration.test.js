import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

const html = read('index.html');
const main = read('src/main.js');
const viewport = read('src/ui/Viewport.js');
const worker = read('sw.js');
const browser = read('tests/BROWSER_REGRESSION.md');

test('camera still output has direct Scene controls on desktop and touch layouts', () => {
  for (const id of ['render-output-resolution', 'render-output-create', 'render-output-status']) {
    assert.match(html, new RegExp(`id="${id}"`));
    assert.match(main, new RegExp(`#${id}`));
  }
  assert.match(main, /\$\('#render-output-create'\)\.addEventListener\('click'/);
  assert.match(main, /viewport\.renderStill\(camera, output\)/);
  assert.match(main, /if \(viewport\.renderCaptureActive\)[\s\S]{0,180}return false/);
  assert.match(main, /buildRenderOutputFilename\(camera\.name\)/);
});

test('render output guidance is nested under the existing Camera Help topic', () => {
  assert.match(html, /<details class="help-topic"><summary>Camera still renders<\/summary>/);
  assert.match(html, /not a path-traced renderer/);
  assert.match(html, /does not add physical global illumination/);
});

test('Viewport camera capture validates scene camera and pixel budget, then restores viewport state', () => {
  assert.match(viewport, /async renderStill\(camera, \{ width, height \} = \{\}\)/);
  assert.match(viewport, /camera\.parent !== this\.scene/);
  assert.match(viewport, /outputWidth > 2560 \|\| outputHeight > 1440/);
  assert.match(viewport, /renderer\.setPixelRatio\(1\)/);
  assert.match(viewport, /renderer\.renderAsync\(this\.scene, camera\)/);
  assert.match(viewport, /canvas\.toBlob/);
  assert.match(viewport, /camera\.aspect = previousAspect/);
  assert.match(viewport, /renderer\.setPixelRatio\(previousPixelRatio\)/);
  assert.match(viewport, /hiddenObjects\.forEach\(object => \{ object\.visible = true; \}\)/);
});

test('camera capture hides editor helpers, freezes previews and restores Local View masks', () => {
  assert.match(viewport, /data\.bl3ndSelectionOutline \|\| data\.bl3ndCameraHelper === true \|\| data\.bl3ndLightHelper === true/);
  assert.match(viewport, /hide\(this\.gridFine\)/);
  assert.match(viewport, /hide\(this\.gridCoarse\)/);
  assert.match(viewport, /hide\(this\.axes\)/);
  assert.match(viewport, /pauseWaterAnimationsForExport\(\)/);
  assert.match(viewport, /groundCoverWindExportPaused = true/);
  assert.match(viewport, /this\.localViewState\.originalMasks/);
  assert.match(viewport, /object\.layers\.mask = mask/);
  assert.match(viewport, /if \(this\.renderCaptureActive\) return/);
});

test('RenderOutput helper is in the offline app shell and has device-bounded sizes', () => {
  assert.match(worker, /\.\/src\/core\/RenderOutput\.js/);
  assert.match(browser, /v0\.1\.278 — Camera Still PNG Output/);
  assert.match(html, /APP_RELEASE = '0\.1\.279'/);
});
