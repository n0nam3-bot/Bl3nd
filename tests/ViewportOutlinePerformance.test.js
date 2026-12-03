import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');

function methodBody(source, methodName, nextMethodName) {
  const start = source.indexOf(`${methodName}(`);
  assert.notEqual(start, -1, `missing ${methodName}`);
  const end = source.indexOf(`${nextMethodName}(`, start + methodName.length);
  assert.notEqual(end, -1, `missing next method ${nextMethodName}`);
  return source.slice(start, end);
}

test('selection outlines only recompute after explicit transform invalidation', () => {
  assert.match(viewportSource, /this\.selectionOutlinesDirty = true/);
  assert.match(viewportSource, /invalidateSelectionOutlines\(\)\s*\{\s*this\.selectionOutlinesDirty = true;/);
  const update = methodBody(viewportSource, 'updateSelectionOutlines', 'resize');
  assert.match(update, /if \(!this\.selectionOutlinesDirty\) return false/);
  assert.match(update, /this\.selectionOutlinesDirty = false/);
  assert.match(update, /child\.update\(\)/);
  const animate = methodBody(viewportSource, 'animate = ', 'dispose');
  assert.match(animate, /if \(this\.selectionOutlinesDirty\) this\.updateSelectionOutlines\(\)/);
});

test('modal and numeric object transforms invalidate outline bounds', () => {
  assert.match(mainSource, /onChange: \(\) => \{ viewport\.invalidateSelectionOutlines\(\); ui\?\.refreshModal\(\); \}/);
  const transformStart = mainSource.indexOf("commandBus.register('object.set_transform'");
  assert.notEqual(transformStart, -1);
  const transformEnd = mainSource.indexOf("commandBus.register('mode.toggle_edit'", transformStart);
  assert.notEqual(transformEnd, -1);
  assert.match(mainSource.slice(transformStart, transformEnd), /viewport\.invalidateSelectionOutlines\(\)/);
});
