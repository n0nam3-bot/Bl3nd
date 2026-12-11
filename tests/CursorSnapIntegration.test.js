import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [viewport, main, html, search, labels, worker, regression, handoff] = await Promise.all([
  read('src/ui/Viewport.js'), read('src/main.js'), read('index.html'), read('src/ui/CommandSearch.js'),
  read('src/core/HistoryLabel.js'), read('sw.js'), read('tests/BROWSER_REGRESSION.md'), read('HANDOFF.md')
]);

function ordered(source, first, second, message) {
  const a = source.indexOf(first), b = source.indexOf(second, a + first.length);
  assert.notEqual(a, -1, `missing ${first}`);
  assert.notEqual(b, -1, `missing ${second}`);
  assert.ok(a < b, message);
}

test('Cursor Snap intercepts one owned tap without invoking selection or orbit', () => {
  const start = viewport.indexOf('if (this.cursorSnapMode && event.button === 0)');
  const end = viewport.indexOf('this.lastPointer = { x: event.clientX, y: event.clientY };', start + 20);
  const path = viewport.slice(start, end);
  assert.match(path, /preventDefault\(\)/);
  assert.match(path, /stopImmediatePropagation\(\)/);
  assert.match(path, /cursorSnapPointerId = event\.pointerId/);
  assert.match(viewport, /void this\.snapCursorFromPointer\(event\.clientX, event\.clientY, event\)/);
});

test('A second touch cancels a pending Cursor Snap tap without disarming the tool', () => {
  const start = viewport.indexOf('if (this.cursorSnapMode && event.button === 0)');
  const end = viewport.indexOf('this.lastPointer = { x: event.clientX, y: event.clientY };', start + 20);
  const path = viewport.slice(start, end);
  const touch = path.indexOf('this.activeTouchPointers.add(event.pointerId)');
  const multi = path.indexOf('this.activeTouchPointers.size > 1');
  const ownership = path.indexOf('if (this.cursorSnapPointerId !== null) return');
  assert.ok(touch >= 0 && multi > touch && ownership > multi,
    'touch arbitration must run before rejecting the second pointer');
  assert.match(path, /this\.cursorSnapPointerId = null;[\s\S]*?this\.downPoint = null;/);
  assert.match(path, /this\.cursorSnapMode/);
});

test('Cursor Snap raycasts only visible mesh content and disarms only after success', () => {
  assert.match(viewport, /getVisibleSceneMeshes\(\)/);
  assert.match(viewport, /isViewportObjectVisible\(object\)/);
  assert.match(viewport, /intersectObjects\(pickableObjects, false\)/);
  assert.match(viewport, /await this\.onCursorSnap\(hit, \{ x, y \}, event\)/);
  assert.match(viewport, /if \(accepted\) this\.setCursorSnapMode\(false\)/);
  assert.match(viewport, /Finish the active viewport tool before enabling Cursor Snap/);
});

test('Edit Mode maps the visible hit to a face and resolves a nearest topology element in screen space', () => {
  assert.match(main, /resolveCursorSnapTarget\(\{/);
  assert.match(main, /faceIdForTriangle\(hem, hit\.faceIndex/);
  assert.match(main, /selectionMode: sceneDocument\.selectionMode/);
  assert.match(main, /maxDistance: matchMedia\('\(pointer: coarse\)'\)\.matches \? 27 : 18/);
  assert.match(main, /mesh\.localToWorld\(new THREE\.Vector3\(\.\.\.target\.localPoint\)\)/);
  assert.match(main, /const clipW = projection\[3\][\s\S]*?w: clipW/);
  assert.match(main, /if \(!hasActiveEvaluatedModifiers\(mesh\)\)/);
});

test('Cursor Snap writes a branch-sensitive cursor snapshot and exposes a non-undoable mode toggle', () => {
  const snap = main.match(/commandBus\.register\('cursor\.snap',[\s\S]*?\n  \}\);/)?.[0] || '';
  assert.match(snap, /sceneDocument\.cursor\.fromArray\(point\.slice\(0, 3\)\)/);
  assert.doesNotMatch(snap, /recordUndo:\s*false/);
  assert.match(main, /commandBus\.register\('cursor\.snap_mode\.toggle',[\s\S]*?recordUndo:\s*false/);
  assert.match(labels, /'cursor\.snap': 'Snap 3D Cursor'/);
});

test('Cursor Snap has a direct Scene control, Command Search entry and nested Help', () => {
  assert.match(html, /id="cursor-snap-toggle"/);
  assert.match(main, /#cursor-snap-toggle'\)\.addEventListener/);
  assert.match(main, /onCursorSnapModeChange = active/);
  assert.match(search, /cursor-snap-mode[\s\S]*?cursor\.snap_mode\.toggle/);
  assert.match(html, /<summary>Snap Cursor to Element<\/summary>/);
});

test('Cursor Snap module is precached and current release markers agree', () => {
  assert.match(worker, /'\.\/src\/core\/CursorSnap\.js'/);
  assert.match(html, /APP_RELEASE = '0\.1\.280'/);
  assert.match(worker, /'0\.1\.280'/);
  assert.match(handoff, /v0\.1\.244 — Cursor Snap to Visible Elements/);
  assert.match(regression, /v0\.1\.244.*Cursor Snap/);
});
