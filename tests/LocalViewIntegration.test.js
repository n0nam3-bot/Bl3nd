import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');

const [viewport, main, entry, worker] = await Promise.all([
  read('../src/ui/Viewport.js'),
  read('../src/main.js'),
  read('../index.html'),
  read('../sw.js')
]);

test('Viewport owns Local View layer lifecycle and exits it for Camera View, reset and dispose', () => {
  assert.match(viewport, /import \{ LocalViewState \} from '\.\.\/core\/LocalViewState\.js'/);
  assert.match(viewport, /enterLocalView\(objects = \[\], selectedObjects = \[\]\)/);
  assert.match(viewport, /syncLocalView\(objects = \[\], selectedObjects = \[\]\)/);
  assert.match(viewport, /object\?\.layers\?\.test\?\.\(this\.camera\?\.layers\)/);
  assert.match(viewport, /if \(this\.localViewActive\) this\.exitLocalView\(\{ notify: false \}\)/);
  assert.match(viewport, /dispose\(\) \{\s*this\.exitLocalView\(\{ notify: false \}\)/);
  assert.match(viewport, /this\.isViewportObjectVisible\(object\)/);
});

test('Local View command is transient, synced during scene refresh and directly available on touch UI', () => {
  assert.match(main, /commandBus\.register\('view\.local_view\.toggle'[\s\S]{0,330}\{ recordUndo: false \}\)/);
  assert.match(main, /viewport\.syncLocalView\(sceneDocument\.objects, sceneDocument\.selectedObjects\)/);
  assert.match(main, /#local-view-btn'\)\.addEventListener\('click'/);
  assert.match(entry, /id="local-view-btn"/);
  assert.match(entry, /Local View \/ isolate selection/);
  assert.match(entry, /Numpad Divide \(\/\)/);
});

test('Local View module is included in the versioned offline app shell', () => {
  assert.match(worker, /'\.\/src\/core\/LocalViewState\.js'/);
});
