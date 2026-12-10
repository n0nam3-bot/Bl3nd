import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [scene, main, html, search, labels, worker, handoff, regression] = await Promise.all([
  read('src/core/SceneDocument.js'), read('src/main.js'), read('index.html'),
  read('src/ui/CommandSearch.js'), read('src/core/HistoryLabel.js'), read('sw.js'),
  read('HANDOFF.md'), read('tests/BROWSER_REGRESSION.md')
]);

function ordered(source, first, second, message) {
  const a = source.indexOf(first);
  const b = source.indexOf(second, a + first.length);
  assert.notEqual(a, -1, `missing ${first}`);
  assert.notEqual(b, -1, `missing ${second}`);
  assert.ok(a < b, message);
}

test('Cursor to Selected is a branch-sensitive undoable command with a readable history label', () => {
  assert.match(main, /commandBus\.register\('cursor\.to_selection'/);
  assert.match(main, /sceneDocument\.getSelectionCenterWorld\(\)/);
  assert.match(main, /sceneDocument\.cursor\.fromArray\(point\)/);
  assert.match(labels, /'cursor\.to_selection': 'Move Cursor to Selection'/);
  assert.doesNotMatch(main.match(/commandBus\.register\('cursor\.to_selection',[\s\S]*?\n  \}\);/)?.[0] || '', /recordUndo:\s*false/);
});

test('Object Mode averages selected world object origins and Edit Mode transforms selected element centers to world space', () => {
  const method = scene.slice(scene.indexOf('  getSelectionCenterWorld('), scene.indexOf('  setObjectOrigin(', scene.indexOf('  getSelectionCenterWorld(')));
  assert.match(method, /this\.mode === 'object'/);
  assert.match(method, /getSelectedObjects\(\)/);
  assert.match(method, /getWorldPosition\?\.\(new THREE\.Vector3\(\)\)/);
  assert.match(method, /this\.mode !== 'edit'/);
  assert.match(method, /getEditSelectionLocalCenters\(hem\)/);
  assert.match(method, /mesh\.localToWorld\(new THREE\.Vector3\(\.\.\.center\)\)/);
  assert.match(method, /averageSelectionPoints\(worldCenters\)/);
});

test('Scene button availability checks selection metadata without triangulating faces on every refresh', () => {
  const method = scene.slice(scene.indexOf('  hasCursorSelection('), scene.indexOf('  getSelectionCenterWorld(', scene.indexOf('  hasCursorSelection(')));
  assert.match(method, /hem\.selectionMode === 'vertex' \? hem\.vertexSelection/);
  assert.match(method, /hem\.selectionMode === 'edge' \? hem\.edgeSelection/);
  assert.match(method, /hem\.selectionMode === 'face' \? hem\.faceSelection/);
  assert.match(method, /selection instanceof Set && selection\.size > 0/);
  assert.doesNotMatch(method, /triangulateFace|getSelectionCenterWorld/);
});

test('Edit Mode command hydrates a cold active mesh before taking its undo snapshot', () => {
  assert.match(main, /name === 'cursor\.to_selection' && sceneDocument\.mode === 'edit'\) addColdTarget\(sceneDocument\.activeObject\)/);
  ordered(main, "if (name === 'cursor.to_selection'", 'for (const mesh of coldTargets)', 'cold edit topology must hydrate before command snapshot');
  assert.match(main, /await sceneDocument\.ensureObjectMeshHot\(mesh\)/);
});

test('Cursor to Selected has a direct Scene control, Command Search action and nested Help', () => {
  assert.ok(html.includes('id="cursor-to-selected"'));
  assert.match(main, /#cursor-to-selected'\)\.addEventListener/);
  assert.match(main, /#cursor-to-selected'\)\.disabled = !sceneDocument\.hasCursorSelection\(\)/);
  assert.match(search, /cursor-to-selection[\s\S]*?cursor\.to_selection/);
  assert.match(html, /<summary>Cursor to Selected<\/summary>/);
  assert.match(regression, /v0\.1\.243.*Cursor to Selected/);
  assert.match(handoff, /v0\.1\.243 — Cursor to Selected/);
});

test('Selection center helper is included in the offline app shell and release markers agree', () => {
  assert.match(worker, /'\.\/src\/core\/SelectionCenter\.js'/);
  assert.match(html, /APP_RELEASE = '0\.1\.268'/);
  assert.match(worker, /'0\.1\.268'/);
});
