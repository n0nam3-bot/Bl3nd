import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TREE_DEFAULTS, TREE_SCATTER_LIMITS, TREE_SCATTER_DEFAULTS,
  normalizeTreeScatterOptions, generateTreeScatterLayout
} from '../src/core/TreeObject.js';
import { describeHistoryAction } from '../src/core/HistoryLabel.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, viewportSource, htmlSource, handoffSource] = await Promise.all([
  read('../src/core/SceneDocument.js'),
  read('../src/main.js'),
  read('../src/ui/Viewport.js'),
  read('../index.html'),
  read('../HANDOFF.md')
]);

test('tree scatter options clamp count, radius, type and seed to bounded values', () => {
  assert.deepEqual(normalizeTreeScatterOptions({}), TREE_SCATTER_DEFAULTS);
  assert.deepEqual(normalizeTreeScatterOptions({ count: -8, radius: -2, kind: 'oak', seed: -1 }), {
    count: TREE_SCATTER_LIMITS.minCount,
    radius: TREE_SCATTER_LIMITS.minRadius,
    kind: 'oak',
    seed: 0xffffffff
  });
  assert.deepEqual(normalizeTreeScatterOptions({ count: 1000, radius: 999, kind: 'invalid', seed: Infinity }), {
    count: TREE_SCATTER_LIMITS.maxCount,
    radius: TREE_SCATTER_LIMITS.maxRadius,
    kind: 'mixed',
    seed: TREE_SCATTER_DEFAULTS.seed
  });
  assert.equal(normalizeTreeScatterOptions({ count: 5.6 }).count, 6);
  assert.ok(Object.keys(TREE_DEFAULTS).includes('pine'));
});

test('tree scatter layout is deterministic for identical normalized options', () => {
  const options = { count: 18, radius: 27, kind: 'mixed', seed: 0xdecafbad };
  assert.deepEqual(generateTreeScatterLayout(options), generateTreeScatterLayout(options));
  assert.equal(generateTreeScatterLayout(options).length, 18);
});

test('tree scatter positions remain inside the requested radius and use bounded individual yaw and scale', () => {
  for (const options of [
    { count: 2, radius: 6, kind: 'pine', seed: 4 },
    { count: 24, radius: 48, kind: 'mixed', seed: 12345 }
  ]) {
    const layout = generateTreeScatterLayout(options);
    assert.equal(layout.length, options.count);
    assert.ok(layout.every(item => Math.hypot(item.x, item.y) <= options.radius + 1e-9));
    assert.ok(layout.every(item => item.rotation >= 0 && item.rotation < Math.PI * 2));
    assert.ok(layout.every(item => item.scale >= TREE_SCATTER_LIMITS.minScale && item.scale <= TREE_SCATTER_LIMITS.maxScale));
    assert.ok(layout.every(item => Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, item.kind)));
  }
});

test('fixed-kind scatter creates only that tree form; mixed scatter covers the catalog', () => {
  for (const kind of ['pine', 'oak', 'cluster']) {
    assert.ok(generateTreeScatterLayout({ count: 24, radius: 24, kind, seed: 10 }).every(item => item.kind === kind));
  }
  const kinds = new Set(generateTreeScatterLayout({ count: 24, radius: 24, kind: 'mixed', seed: 10 }).map(item => item.kind));
  assert.deepEqual([...kinds].sort(), ['cluster', 'oak', 'pine']);
});

test('SceneDocument scatter creates ordinary tree meshes, selects the grove and rolls back a failed batch', () => {
  assert.match(sceneSource, /addTreeScatter\(options = \{\}, \{ at = this\.cursor \} = \{\}\)/);
  assert.match(sceneSource, /const layout = generateTreeScatterLayout\(settings\)/);
  assert.match(sceneSource, /this\.addTree\(item\.kind/);
  assert.match(sceneSource, /tree\.rotation\.set\(0, 0, item\.rotation\)/);
  assert.match(sceneSource, /tree\.scale\.setScalar\(item\.scale\)/);
  assert.match(sceneSource, /this\.setActive\(created\[0\]\)/);
  assert.match(sceneSource, /this\.setActive\(tree, \{ additive: true \}\)/);
  assert.match(sceneSource, /const added = this\.objects\.filter\(mesh => !originalObjects\.has\(mesh\)\)/);
  assert.match(sceneSource, /this\.syncObjectSelectionAppearance\(\)/);
  assert.match(sceneSource, /throw error/);
});

test('Scene UI and Add radial menu expose scatter directly with bounded settings', () => {
  assert.match(mainSource, /commandBus\.register\('scene\.tree\.scatter'/);
  assert.match(mainSource, /sceneDocument\.addTreeScatter\(\{ count, radius, kind, seed \}\)/);
  assert.match(mainSource, /viewport\.frameObjects\(grove\.trees\)/);
  assert.match(mainSource, /\['Scatter','add_tree_scatter',6\]/);
  assert.match(mainSource, /command==='add_tree_scatter'/);
  assert.match(mainSource, /#tree-scatter-create'\)\.addEventListener\('click'/);
  assert.match(htmlSource, /id="tree-scatter-count"[^>]+min="2"[^>]+max="24"/);
  assert.match(htmlSource, /id="tree-scatter-radius"[^>]+min="6"[^>]+max="48"/);
  assert.match(htmlSource, /id="tree-scatter-kind"/);
  assert.match(htmlSource, /id="tree-scatter-create"/);
  assert.match(htmlSource, /id="tree-appearance-settings" hidden/);
});

test('scatter frames the complete grove and history labels one batch by count and type', () => {
  assert.match(viewportSource, /frameObjects\(objects = \[\]\)/);
  assert.match(viewportSource, /bounds\.expandByObject\(object\)/);
  assert.equal(describeHistoryAction('scene.tree.scatter', { count: 12, kind: 'mixed' }), 'Scatter 12 Mixed Trees');
  assert.equal(describeHistoryAction('scene.tree.scatter', { count: 4, kind: 'oak' }), 'Scatter 4 Oak Trees');
  assert.match(handoffSource, /v0\.1\.204.*vegetation scatter/i);
});
