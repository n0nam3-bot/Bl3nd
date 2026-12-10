import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [viewport, main, html, search, worker, regression, alignmentHelper] = await Promise.all([
  read('src/ui/Viewport.js'), read('src/main.js'), read('index.html'), read('src/ui/CommandSearch.js'),
  read('sw.js'), read('tests/BROWSER_REGRESSION.md'), read('src/core/SurfaceNormalAlignment.js')
]);

test('Surface Align owns one primary tap and suppresses selection/orbit', () => {
  const start = viewport.indexOf('if (this.surfaceAlignMode && event.button === 0)');
  const end = viewport.indexOf('if (this.cursorSnapMode && event.button === 0)', start + 20);
  const branch = viewport.slice(start, end);
  assert.match(branch, /preventDefault\(\)/);
  assert.match(branch, /stopImmediatePropagation\(\)/);
  assert.match(branch, /surfaceAlignPointerId = event\.pointerId/);
  assert.match(branch, /activeTouchPointers\.size > 1/);
  assert.match(viewport, /void this\.alignRotationFromPointer\(event\.clientX, event\.clientY, event\)/);
});

test('Surface Align raycasts only viewport-visible meshes and fails closed over its occluder cap', () => {
  const start = viewport.indexOf('async alignRotationFromPointer(');
  const end = viewport.indexOf('async snapCursorFromPointer(', start);
  const source = viewport.slice(start, end);
  assert.match(source, /this\.isViewportObjectVisible\(object\)/);
  assert.match(source, /maxPickMeshes = 512/);
  assert.match(source, /if \(truncated\)/);
  assert.match(source, /intersectObjects\(visibleMeshes, false\)/);
  assert.match(source, /getNormalMatrix\(hit\.object\.matrixWorld\)/);
  assert.match(source, /this\.onSurfaceAlign\(hit, normal/);
});

test('the one-shot alignment mode cancels on Camera View and viewport disposal', () => {
  assert.match(viewport, /if \(this\.surfaceAlignMode\) this\.setSurfaceAlignModeEnabled\(false\)/);
  assert.match(viewport, /this\.setSurfaceAlignModeEnabled\(false\);\s*this\.running = false/);
  assert.match(viewport, /if \(this\.cursorSnapMode\) this\.setCursorSnapMode\(false\)/);
  assert.match(viewport, /this\.cursorSnapMode\)\)\s*\{[\s\S]*?this\.surfaceAlignMode\)/);
});

test('surface alignment rejects selected targets and routes through one undoable scene command', () => {
  const start = main.indexOf("commandBus.register('object.align_rotation_to_surface'");
  const end = main.indexOf("commandBus.register('cursor.to_selection'", start);
  const source = main.slice(start, end);
  assert.ok(start >= 0 && end > start);
  assert.match(source, /sceneDocument\.mode !== 'object'/);
  assert.match(source, /targets\.length > 64/);
  assert.match(source, /hasSelectedAncestor\(targets\)/);
  assert.match(source, /resolveSurfaceNormalAlignment\(/);
  assert.match(source, /delta\.clone\(\)\.multiply\(currentWorld\)/);
  assert.match(source, /object\.quaternion\.copy\(local\)/);
  assert.doesNotMatch(source, /object\.position\s*=/);
  assert.doesNotMatch(source, /object\.scale\s*=/);
  assert.doesNotMatch(source, /recordUndo:\s*false/);
});

test('Scene button, local-axis selector, Help and Command Search expose the feature', () => {
  assert.match(html, /id="surface-align-axis"/);
  assert.match(html, /id="surface-align-rotation-toggle"/);
  assert.match(html, /<summary>Surface-normal rotation alignment<\/summary>/);
  assert.match(main, /viewport\.onSurfaceAlign\s*=/);
  assert.match(main, /viewport\.onSurfaceAlignModeChange\s*=/);
  assert.match(main, /object\.surface_align_mode\.toggle/);
  assert.match(search, /id:'surface-align-mode'.*Align Rotation to Surface/);
});

test('the rotation-alignment helper is in the offline app shell and release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/SurfaceNormalAlignment\.js/);
  assert.match(worker, /0\.1\.270/);
  assert.match(html, /app-release" content="0\.1\.270/);
  assert.match(html, /APP_RELEASE = '0\.1\.270'/);
  assert.match(regression, /v0\.1\.248.*Surface-normal Rotation Alignment/i);
});

test('selected hierarchy checks walk every ancestor, not only direct parents', () => {
  assert.match(alignmentHelper, /for \(let parent = object\?\.parent; parent; parent = parent\.parent\)/);
  assert.match(main, /hasSelectedAncestor\(targets\)/);
});

test('Surface Align pointer capture loss clears the pending one-shot tap owner', () => {
  assert.match(viewport, /addEventListener\('lostpointercapture', this\.viewportPickPointerInterrupted\)/);
  assert.match(viewport, /if \(this\.surfaceAlignPointerId === event\.pointerId\) this\.surfaceAlignPointerId = null/);
  assert.match(viewport, /removeEventListener\('lostpointercapture', this\.viewportPickPointerInterrupted\)/);
});
