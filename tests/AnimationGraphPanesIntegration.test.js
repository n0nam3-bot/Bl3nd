import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = relative => fs.readFileSync(path.join(root, relative), 'utf8');

test('Split Graph Editor exposes complementary channel panes and independent navigation', () => {
  const html = read('index.html');
  const main = read('src/main.js');
  const css = read('src/styles.css');
  for (const id of [
    'animation-graph-split-toggle', 'animation-graph-panes', 'animation-graph-primary-pane',
    'animation-graph-secondary-pane', 'animation-graph-canvas-secondary',
    'animation-graph-secondary-title', 'animation-graph-secondary-fit', 'animation-graph-secondary-reset'
  ]) assert.ok(html.includes(`id="${id}"`), `missing ${id}`);
  assert.match(main, /refreshAnimationGraphSecondaryPane\(track, channelType, overlayGroup, draft\)/);
  assert.match(main, /groups\.find\(group => group !== primaryGroup\)/);
  assert.match(main, /setAnimationGraphSelection\(track, \[frame\], frame\)/);
  assert.match(main, /channelSelect\.value = channel/);
  assert.match(main, /zoomAnimationGraphView/);
  assert.match(main, /panAnimationGraphView/);
  assert.match(main, /fitAnimationGraphView/);
  assert.match(css, /\.animation-graph-panes\.is-split/);
  assert.match(css, /@media\(max-width:760px\)/);
});

test('Split Graph Editor keeps key editing primary and stores the split preference locally', () => {
  const main = read('src/main.js');
  const html = read('index.html');
  assert.match(main, /localStorage\.getItem\('bl3nd-animation-graph-split'\)/);
  assert.match(main, /localStorage\.setItem\('bl3nd-animation-graph-split'/);
  assert.match(main, /data-graph-secondary-key/);
  assert.match(main, /animationGraphSecondaryNavigationDrag/);
  assert.match(html, /Use Split Panes to compare Location against Scale, or Base Color against PBR/);
});
