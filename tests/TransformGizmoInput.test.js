import test from 'node:test';
import assert from 'node:assert/strict';
import { canStartModalTransformPointer, canStartTransformGesture, isTransformGizmoDrag, isTransformPointerOwner, isTransformGizmoHoverPointer, resolveTransformGestureInterruption, resolveTransformGizmoHandle, resolveTransformGizmoVisualKey, resolveTransformGizmoHitTargets, resolveTransformGuidePointerEvents } from '../src/core/TransformGizmoInput.js';
import { readFile } from 'node:fs/promises';

const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const modalTransformSource = await readFile(new URL('../src/operators/ModalTransform.js', import.meta.url), 'utf8');
const entrySource = await readFile(new URL('../index.html', import.meta.url), 'utf8');

test('axis handles accept only the three canonical axes', () => {
  for (const axis of ['x', 'y', 'z']) {
    assert.deepEqual(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'axis', axis } }), { kind: 'axis', axis });
  }
  for (const axis of ['', 'w', 'X-invalid', null]) {
    assert.equal(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'axis', axis } }), null);
  }
});

test('center handle resolves to the unconstrained transform action', () => {
  assert.deepEqual(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'free' } }), { kind: 'free' });
});

test('unrelated SVG elements cannot start a gizmo transform', () => {
  assert.equal(resolveTransformGizmoHandle(null), null);
  assert.equal(resolveTransformGizmoHandle({ dataset: {} }), null);
  assert.equal(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'plane', axis: 'z' } }), null);
});

test('gizmo movement ignores sub-threshold pointer jitter', () => {
  assert.equal(isTransformGizmoDrag({ x: 10, y: 10 }, { x: 12, y: 11 }, 3), false);
  assert.equal(isTransformGizmoDrag({ x: 10, y: 10 }, { x: 13, y: 10 }, 3), true);
});

test('gizmo movement uses radial distance in any direction', () => {
  assert.equal(isTransformGizmoDrag({ x: 0, y: 0 }, { x: -2.2, y: 2.2 }, 3), true);
  assert.equal(isTransformGizmoDrag({ x: 0, y: 0 }, { x: -1, y: -1 }, 3), false);
});

test('invalid pointer positions or thresholds do not count as drags', () => {
  assert.equal(isTransformGizmoDrag({ x: NaN, y: 0 }, { x: 10, y: 10 }), false);
  assert.equal(isTransformGizmoDrag({ x: 0, y: 0 }, { x: 10, y: Infinity }), false);
  assert.equal(isTransformGizmoDrag({ x: 0, y: 0 }, { x: 10, y: 10 }, -1), false);
});

test('the full-size SVG guide passes blank-area pointer input through to the viewport', () => {
  assert.equal(resolveTransformGuidePointerEvents({ dataset: {} }), 'none');
  assert.equal(resolveTransformGuidePointerEvents({ dataset: { label: 'axis badge' } }), 'none');
});

test('only explicit gizmo handles remain pointer targets above the canvas', () => {
  for (const axis of ['x', 'y', 'z']) {
    assert.equal(resolveTransformGuidePointerEvents({ dataset: { gizmoHandle: 'axis', axis, gizmoHit: '' } }), 'stroke');
  }
  assert.equal(resolveTransformGuidePointerEvents({ dataset: { gizmoHandle: 'free', gizmoHit: '' } }), 'all');
  assert.equal(resolveTransformGuidePointerEvents({ dataset: { gizmoHandle: 'axis', axis: 'w', gizmoHit: '' } }), 'none');
});


test('modal viewport drags remain owned by their initiating pointer ID', () => {
  assert.equal(isTransformPointerOwner(7, { pointerId: 7 }), true);
  // The same pointer remains valid when a browser retargets the event to SVG/UI.
  assert.equal(isTransformPointerOwner(7, { pointerId: 7, target: { id: 'transform-guide' } }), true);
  assert.equal(isTransformPointerOwner(7, { pointerId: 8 }), false);
  assert.equal(isTransformPointerOwner(0, { pointerId: 0 }), true);
  assert.equal(isTransformPointerOwner(null, { pointerId: 0 }), false);
  assert.equal(isTransformPointerOwner(7, {}), false);
});

test('plane handles resolve only XY, YZ and XZ to their perpendicular constraint axes', () => {
  assert.deepEqual(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'plane', plane: 'xy' } }), { kind: 'plane', plane: 'xy', axis: 'z' });
  assert.deepEqual(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'plane', plane: 'yz' } }), { kind: 'plane', plane: 'yz', axis: 'x' });
  assert.deepEqual(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'plane', plane: 'xz' } }), { kind: 'plane', plane: 'xz', axis: 'y' });
  for (const plane of ['', 'xx', 'zyx', null]) {
    assert.equal(resolveTransformGizmoHandle({ dataset: { gizmoHandle: 'plane', plane } }), null);
  }
});

test('plane squares remain interactive pointer targets above the transparent SVG guide', () => {
  assert.equal(resolveTransformGuidePointerEvents({ dataset: { gizmoHandle: 'plane', plane: 'xy' } }), 'all');
});


test('blank-area modal transforms claim only a fresh primary pointer', () => {
  assert.equal(canStartModalTransformPointer({ pointerId: 0, button: 0, isPrimary: true, pointerType: 'mouse' }), true);
  assert.equal(canStartModalTransformPointer({ pointerId: 4, button: 0, isPrimary: true, pointerType: 'touch' }), true);
  assert.equal(canStartModalTransformPointer({ pointerId: 9, button: 0, pointerType: 'pen' }), true);
  assert.equal(canStartModalTransformPointer({ pointerId: 4, button: 0, isPrimary: false, pointerType: 'touch' }), false);
  assert.equal(canStartModalTransformPointer({ pointerId: 4, button: 0, isPrimary: true }, 3), false);
  assert.equal(canStartModalTransformPointer({ pointerId: 3, button: 0, isPrimary: true }, 3), false);
});

test('secondary buttons and invalid pointer identities cannot start a modal drag', () => {
  for (const button of [1, 2, -1, undefined]) {
    assert.equal(canStartModalTransformPointer({ pointerId: 2, button, isPrimary: true }), false);
  }
  for (const pointerId of [undefined, null, -1, 1.5, NaN]) {
    assert.equal(canStartModalTransformPointer({ pointerId, button: 0, isPrimary: true }), false);
  }
});


test('touch-capable devices receive larger invisible G/R/S gizmo hit regions', () => {
  const desktop = resolveTransformGizmoHitTargets();
  assert.deepEqual(desktop, { axisStroke: 24, ringStroke: 24, planeStroke: 16, freeRadius: 15 });

  const coarse = resolveTransformGizmoHitTargets({ coarsePointer: true });
  assert.deepEqual(coarse, { axisStroke: 40, ringStroke: 40, planeStroke: 28, freeRadius: 20 });
  assert.ok(coarse.axisStroke > desktop.axisStroke);
  assert.ok(coarse.ringStroke > desktop.ringStroke);
  assert.ok(coarse.planeStroke > desktop.planeStroke);
  assert.ok(coarse.freeRadius > desktop.freeRadius);
});

test('hybrid touch hardware gets touch-sized targets and invalid capability values stay desktop-sized', () => {
  assert.deepEqual(
    resolveTransformGizmoHitTargets({ maxTouchPoints: 5 }),
    resolveTransformGizmoHitTargets({ coarsePointer: true })
  );
  assert.deepEqual(
    resolveTransformGizmoHitTargets({ coarsePointer: false, maxTouchPoints: 'not-a-number' }),
    resolveTransformGizmoHitTargets()
  );
  assert.deepEqual(
    resolveTransformGizmoHitTargets({ coarsePointer: false, maxTouchPoints: -1 }),
    resolveTransformGizmoHitTargets()
  );
});


test('only one primary pointer may own either modal transform entry path', () => {
  const first = { pointerId: 7, button: 0, isPrimary: true, pointerType: 'touch' };
  assert.equal(canStartTransformGesture(first), true);
  assert.equal(canStartTransformGesture({ ...first, pointerId: 8 }, { modalPointerId: 7 }), false);
  assert.equal(canStartTransformGesture({ ...first, pointerId: 8 }, { gizmoPointerId: 7 }), false);
  assert.equal(canStartTransformGesture({ ...first, pointerId: 8 }, { modalPointerId: 7, gizmoPointerId: 7 }), false);
});

test('pointer ID zero remains a valid active owner and blocks a second contact', () => {
  const second = { pointerId: 4, button: 0, isPrimary: true, pointerType: 'touch' };
  assert.equal(canStartTransformGesture(second, { modalPointerId: 0 }), false);
  assert.equal(canStartTransformGesture(second, { gizmoPointerId: 0 }), false);
  assert.equal(canStartTransformGesture({ pointerId: 0, button: 0, isPrimary: true }), true);
});

test('cross-route arbitration still rejects secondary, non-left and malformed pointers', () => {
  assert.equal(canStartTransformGesture({ pointerId: 3, button: 0, isPrimary: false }), false);
  assert.equal(canStartTransformGesture({ pointerId: 3, button: 2, isPrimary: true }), false);
  assert.equal(canStartTransformGesture({ pointerId: -1, button: 0, isPrimary: true }), false);
  assert.equal(canStartTransformGesture({ pointerId: 3.5, button: 0, isPrimary: true }), false);
  assert.equal(canStartTransformGesture({ button: 0, isPrimary: true }), false);
});

test('viewport canvas and SVG handle starts use the same cross-route pointer gate', () => {
  const svgStart = viewportSource.slice(
    viewportSource.indexOf('onTransformGuidePointerDown(event) {'),
    viewportSource.indexOf('onTransformGuidePointerMove(event) {')
  );
  const canvasStart = viewportSource.slice(
    viewportSource.indexOf('onPointerDown(event) {'),
    viewportSource.indexOf('onPointerUp(event) {')
  );
  assert.match(svgStart, /canStartTransformGesture\(event,/);
  assert.match(canvasStart, /canStartTransformGesture\(event,/);
  for (const source of [svgStart, canvasStart]) {
    assert.match(source, /modalPointerId:\s*this\.modalTransformPointerId/);
    assert.match(source, /gizmoPointerId:\s*this\.gizmoPointer\?\.pointerId/);
  }
});


test('pointercancel and lost capture interrupt only the pointer that owns a transform route', () => {
  assert.deepEqual(
    resolveTransformGestureInterruption({ type: 'pointercancel', pointerId: 7 }, { modalPointerId: 7 }),
    { pointerIds: [7], reason: 'pointercancel' }
  );
  assert.deepEqual(
    resolveTransformGestureInterruption({ type: 'lostpointercapture', pointerId: 0 }, { gizmoPointerId: 0 }),
    { pointerIds: [0], reason: 'lostpointercapture' }
  );
  assert.equal(resolveTransformGestureInterruption({ type: 'pointercancel', pointerId: 8 }, { modalPointerId: 7 }), null);
  assert.equal(resolveTransformGestureInterruption({ type: 'lostpointercapture', pointerId: -1 }, { gizmoPointerId: 0 }), null);
});

test('blur and hidden-document transitions recover active owners but ignore idle modal states', () => {
  assert.deepEqual(
    resolveTransformGestureInterruption({ type: 'blur' }, { modalPointerId: 3 }),
    { pointerIds: [3], reason: 'blur' }
  );
  assert.deepEqual(
    resolveTransformGestureInterruption({ type: 'visibilitychange' }, { gizmoPointerId: 4, visibilityState: 'hidden' }),
    { pointerIds: [4], reason: 'visibilitychange' }
  );
  assert.deepEqual(
    resolveTransformGestureInterruption({ type: 'blur' }, { modalPointerId: 3, gizmoPointerId: 4 }),
    { pointerIds: [3, 4], reason: 'blur' }
  );
  assert.equal(resolveTransformGestureInterruption({ type: 'blur' }), null);
  assert.equal(
    resolveTransformGestureInterruption({ type: 'visibilitychange' }, { modalPointerId: 3, visibilityState: 'visible' }),
    null
  );
});

test('viewport routes cancellation, lost capture, blur and hidden state through shared recovery', () => {
  assert.ok(viewportSource.includes("window.addEventListener('pointercancel', this.transformGestureInterrupted, true)"));
  assert.ok(viewportSource.includes("window.addEventListener('lostpointercapture', this.transformGestureInterrupted, true)"));
  assert.ok(viewportSource.includes("window.addEventListener('blur', this.transformGestureInterrupted)"));
  assert.ok(viewportSource.includes("document.addEventListener('visibilitychange', this.transformGestureInterrupted)"));
  assert.ok(viewportSource.includes('resetTransformPointerOwners(pointerId = null)'));
  assert.ok(viewportSource.includes('this.onTransformGestureInterrupted?.(interruption)'));
});

test('interrupted G/R/S recovery dispatches the normal transactional Cancel command', () => {
  assert.ok(mainSource.includes('viewport.onTransformGestureInterrupted = ({ reason } = {}) => {'));
  assert.ok(mainSource.includes("run('transform.modal_cancel').then"));
  const confirm = mainSource.slice(mainSource.indexOf("commandBus.register('transform.modal_confirm'"), mainSource.indexOf("commandBus.register('transform.modal_cancel'"));
  const cancel = mainSource.slice(mainSource.indexOf("commandBus.register('transform.modal_cancel'"), mainSource.indexOf("commandBus.register('transform.modal_update'"));
  assert.ok(confirm.includes('viewport.resetTransformPointerOwners()'));
  assert.ok(cancel.includes('viewport.resetTransformPointerOwners()'));
});


test('Fine 10% is wired through Move, Rotate and Scale pointer paths but not typed input', () => {
  assert.match(modalTransformSource, /applyTransformPrecision\([\s\S]*?this\.finePrecisionEnabled\s*\)/);
  assert.match(modalTransformSource, /applyScaleTransformPrecision\(snappedFactor, this\.finePrecisionEnabled\)/);
  assert.match(modalTransformSource, /if \(numeric\) \{ this\.activeTargetSnap = null; return Math\.max\(0\.001, Number\(this\.numeric\)\); \}/);
  assert.match(modalTransformSource, /if \(numeric\) \{[\s\S]*?setFromAxisAngle\(axis, THREE\.MathUtils\.degToRad\(Number\(this\.numeric\)\)\)/);
  assert.match(modalTransformSource, /cameraDelta\.slerp\(new THREE\.Quaternion\(\), 0\.9\)/);
});

test('Fine 10% has direct desktop and touch controls inside the existing transform UI', () => {
  assert.match(entrySource, /id="desktop-transform-precision-toggle"/);
  assert.match(entrySource, /id="pad-transform-precision-toggle"/);
  assert.match(entrySource, /<summary>Fine G\/R\/S transforms<\/summary>/);
  assert.match(mainSource, /transform\.modal_precision_toggle/);
  assert.match(mainSource, /desktop-transform-precision-toggle/);
});


test('viewport captures Shift at pointer start and clears temporary precision on pointer release', () => {
  assert.match(viewportSource, /onModalTransformPointerStart\?\.\([^;]*event\)/);
  assert.match(viewportSource, /onTransformGizmoStart\?\.\([\s\S]*?event\)/);
  assert.match(viewportSource, /onModalTransformPointerEnd\?\.\([^;]*event\)/);
  assert.match(viewportSource, /onTransformGizmoPointerEnd\?\.\([^;]*event\)/);
  assert.match(mainSource, /onModalTransformPointerStart = \(point, event\) => modalTransform\.reanchorPointer\(point, \{ shiftKey: event\?\.shiftKey === true \}\)/);
  assert.match(mainSource, /onTransformGizmoStart = \(\{ handle, point, event \}\) =>/);
  assert.match(mainSource, /onModalTransformPointerEnd = \(\) => modalTransform\.clearPointerPrecisionModifier\(\)/);
  assert.match(mainSource, /onTransformGizmoPointerEnd = \(\) => modalTransform\.clearPointerPrecisionModifier\(\)/);
});


test('gizmo visual keys map only valid axis, plane and center handles', () => {
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'axis', axis: 'x' }), 'axis-x');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'axis', axis: 'y' }), 'axis-y');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'axis', axis: 'z' }), 'axis-z');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'plane', plane: 'xy' }), 'plane-xy');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'plane', plane: 'yz' }), 'plane-yz');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'plane', plane: 'xz' }), 'plane-xz');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'free' }), 'free');
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'plane', plane: 'zy' }), null);
  assert.equal(resolveTransformGizmoVisualKey({ kind: 'axis', axis: 'w' }), null);
  assert.equal(resolveTransformGizmoVisualKey(null), null);
});

test('only unpressed mouse and pen pointers participate in hover highlighting', () => {
  assert.equal(isTransformGizmoHoverPointer({ pointerType: 'mouse', buttons: 0 }), true);
  assert.equal(isTransformGizmoHoverPointer({ pointerType: 'pen', buttons: 0 }), true);
  assert.equal(isTransformGizmoHoverPointer({ pointerType: 'touch', buttons: 0 }), false);
  assert.equal(isTransformGizmoHoverPointer({ pointerType: 'mouse', buttons: 1 }), false);
  assert.equal(isTransformGizmoHoverPointer({ pointerType: 'pen', buttons: 1 }), false);
  assert.equal(isTransformGizmoHoverPointer({ pointerType: '', buttons: 0 }), false);
});
