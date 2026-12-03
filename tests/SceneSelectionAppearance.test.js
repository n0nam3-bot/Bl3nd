import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const sceneSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');

test('Object Mode selection is drawn separately and never recolors material emissive channels', () => {
  assert.match(sceneSource, /new THREE\.BoxHelper\(item,/);
  assert.match(sceneSource, /this\.scene\.add\(helper\)/);
  assert.match(sceneSource, /helper\.material\.color\.setHex\(active \? 0xffa34a : 0x43bfe8\)/);
  assert.doesNotMatch(sceneSource, /emissive\.setHex\(/);
  assert.match(sceneSource, /removeSelectionHelper\(mesh\)/);
  assert.match(sceneSource, /helper\.visible = this\.mode === 'object'/);
});

test('selection outlines track viewport transforms and are cleaned up when scene objects are replaced', () => {
  assert.match(viewportSource, /updateSelectionOutlines\(\)/);
  assert.match(viewportSource, /child\.userData\?\.bl3ndSelectionOutline\) child\.update\(\)/);
  assert.match(sceneSource, /for \(const mesh of previousState\.objects\) \{[\s\S]*?removeSelectionHelper\(mesh\)/);
});
