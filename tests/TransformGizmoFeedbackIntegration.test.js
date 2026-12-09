import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [viewport, styles, html, core] = await Promise.all([
  read('src/ui/Viewport.js'), read('src/styles.css'), read('index.html'), read('src/core/TransformGizmoInput.js')
]);

test('the guide groups visible X/Y/Z axes and rotation rings under one stable visual key', () => {
  assert.match(viewport, /data-gizmo-visual=\"axis-\$\{name\}\"/);
  assert.match(viewport, /data-gizmo-visual=\"axis-\$\{ring\.axis\}\"/);
  assert.match(viewport, /data-gizmo-handle=\"axis\" data-axis=\"\$\{name\}\"/);
  assert.match(viewport, /data-gizmo-handle=\"axis\" data-axis=\"\$\{ring\.axis\}\"/);
});

test('plane squares and the center/free handle have separate visual groups', () => {
  assert.match(viewport, /data-gizmo-visual=\"plane-\$\{handle\.plane\}\"/);
  assert.match(viewport, /data-gizmo-handle=\"plane\" data-plane=\"\$\{handle\.plane\}\"/);
  assert.match(viewport, /data-gizmo-visual=\"free\"/);
  assert.match(viewport, /data-gizmo-handle=\"free\"/);
});

test('hover feedback is mouse/pen-only, resolves explicit handles and clears on guide leave', () => {
  assert.match(viewport, /updateTransformGizmoHover\(event\)/);
  assert.match(viewport, /if \(this\.gizmoPointer \|\| !isTransformGizmoHoverPointer\(event\)\) return/);
  assert.match(viewport, /event\.target\?\.closest\?\.\('\[data-gizmo-hit\]'\)/);
  assert.match(viewport, /onTransformGuidePointerLeave\(\)/);
  assert.match(viewport, /addEventListener\('pointerleave', event => this\.onTransformGuidePointerLeave\(event\)\)/);
  assert.match(core, /pointerType === 'mouse' \|\| pointerType === 'pen'/);
});

test('the selected handle remains highlighted during captured drags, then clears on cancel/reset', () => {
  assert.match(viewport, /visualKey = resolveTransformGizmoVisualKey\(handle\)/);
  assert.match(viewport, /this\.gizmoPointer = \{ pointerId: event\.pointerId, start: point, moved: false, visualKey \}/);
  assert.match(viewport, /const activeKey = this\.gizmoPointer\?\.visualKey \|\| null/);
  assert.match(viewport, /document\.elementFromPoint\?\.\(event\.clientX, event\.clientY\)/);
  assert.match(viewport, /resolveTransformGizmoHandle\(releaseTarget\)/);
  assert.match(viewport, /classList\.toggle\('is-active', Boolean\(activeKey && key === activeKey\)\)/);
  assert.match(viewport, /onTransformGuidePointerCancel\(event\)[\s\S]*?this\.transformGizmoHoverKey = null/);
  assert.match(viewport, /if \(clearGizmo\)[\s\S]*?this\.transformGizmoHoverKey = null/);
});

test('regenerating the guide restores feedback without changing pointer targets or geometry sizing', () => {
  assert.match(viewport, /this\.applyTransformGizmoFeedback\(\);\s*\}/);
  assert.match(viewport, /this\.transformGuideSvg\.style\.pointerEvents = 'none'/);
  assert.match(viewport, /resolveTransformGuidePointerEvents\(element\)/);
  assert.match(core, /axisStroke: 40, ringStroke: 40, planeStroke: 28, freeRadius: 20/);
  assert.match(core, /axisStroke: 24, ringStroke: 24, planeStroke: 16, freeRadius: 15/);
});

test('hover and active feedback use only presentation filters and are documented in the existing Scene Help hub', () => {
  assert.match(styles, /data-gizmo-visual\]\.is-hovered\{filter:drop-shadow/);
  assert.match(styles, /data-gizmo-visual\]\.is-active\{filter:drop-shadow/);
  assert.match(html, /hovering pen/);
  assert.match(html, /Touch has no hover state but shows the same pressed-handle highlight/);
  assert.match(html, /<summary>Transform snapping<\/summary>/);
});
