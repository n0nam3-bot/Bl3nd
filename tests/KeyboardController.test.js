import test from 'node:test';
import assert from 'node:assert/strict';
import { KeyboardController } from '../src/input/KeyboardController.js';

class FakeInput {}
class FakeTextArea {}

function makeController(mode = 'edit') {
  const listeners = new Map();
  globalThis.HTMLInputElement = FakeInput;
  globalThis.HTMLTextAreaElement = FakeTextArea;
  globalThis.window = {
    addEventListener(name, callback) { listeners.set(name, callback); },
    removeEventListener(name) { listeners.delete(name); }
  };
  const calls = [];
  const document = { mode };
  const viewport = { selectionTool: 'tap', getPointerOrigin() { return { x: 12, y: 34 }; } };
  const controller = new KeyboardController({
    viewport,
    commandBus: { async dispatch(name, payload) { calls.push({ name, payload }); return true; } },
    modalTransform: { active: false },
    getDocument: () => document,
    ui: { pieMenuOpen: false },
    notify() {}
  });
  return { controller, calls, document, listeners, viewport };
}

function keyEvent({ key, code, ctrlKey = false, metaKey = false, altKey = false, shiftKey = false } = {}) {
  return {
    key, code, ctrlKey, metaKey, altKey, shiftKey, target: null,
    prevented: false,
    preventDefault() { this.prevented = true; }
  };
}

test('numpad view keys take priority over Edit Mode 1/2/3 selection-mode keys', async () => {
  const { controller, calls } = makeController('edit');
  const event = keyEvent({ key: '1', code: 'Numpad1' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => [call.name, call.payload.view]), [['view.set', 'front']]);
  controller.dispose();
});

test('Ctrl plus numpad direction chooses the opposite cardinal view', async () => {
  const { controller, calls } = makeController();
  const event = keyEvent({ key: 'End', code: 'Numpad1', ctrlKey: true });
  await controller.onKeyDown(event);
  assert.deepEqual(calls.map(call => [call.name, call.payload.view]), [['view.set', 'back']]);
  controller.dispose();
});

test('numpad orbit keys dispatch view-only steps without entering transforms', async () => {
  const { controller, calls } = makeController('object');
  const event = keyEvent({ key: 'ArrowLeft', code: 'Numpad4' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'view.orbit_step');
  assert.equal(calls[0].payload.horizontalSteps, 1);
  assert.equal(calls[0].payload.verticalSteps, 0);
  controller.dispose();
});

test('NumpadDecimal frames selection even when NumLock-off reports Delete', async () => {
  const { controller, calls } = makeController('edit');
  const event = keyEvent({ key: 'Delete', code: 'NumpadDecimal' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => call.name), ['view.frame_selection']);
  controller.dispose();
});

test('the regular Delete key still invokes delete and ordinary digit keys remain selection shortcuts', async () => {
  const { controller, calls } = makeController('edit');
  const deleteEvent = keyEvent({ key: 'Delete', code: 'Delete' });
  await controller.onKeyDown(deleteEvent);
  const digitEvent = keyEvent({ key: '2', code: 'Digit2' });
  await controller.onKeyDown(digitEvent);
  assert.deepEqual(calls.map(call => call.name), ['mesh.delete', 'mesh.selection_mode']);
  assert.equal(calls[1].payload.mode, 'edge');
  controller.dispose();
});


test('Numpad Divide toggles Local View without creating a scene-history command', async () => {
  const { controller, calls } = makeController('object');
  const event = keyEvent({ key: '/', code: 'NumpadDivide' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => call.name), ['view.local_view.toggle']);
  controller.dispose();
});

test('modified Numpad Divide remains available to browser shortcuts', async () => {
  const { controller, calls } = makeController('object');
  const event = keyEvent({ key: '/', code: 'NumpadDivide', ctrlKey: true });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, false);
  assert.equal(calls.length, 0);
  controller.dispose();
});

test('Numpad 5 toggles camera projection without creating a scene command', async () => {
  const { controller, calls } = makeController('edit');
  const event = keyEvent({ key: '5', code: 'Numpad5' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => call.name), ['view.toggle_projection']);
  controller.dispose();
});


test('modified Numpad 5 is left to browser shortcuts instead of toggling projection', async () => {
  const { controller, calls } = makeController('object');
  const event = keyEvent({ key: '5', code: 'Numpad5', ctrlKey: true });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, false);
  assert.equal(calls.length, 0);
  controller.dispose();
});


test('slash opens command search when the viewport owns focus', async () => {
  const { controller } = makeController('object');
  let opened = 0;
  controller.commandSearch = { isOpen:false, open() { opened++; return true; } };
  const event = keyEvent({ key:'/', code:'Slash' });
  await controller.onKeyDown(event);
  assert.equal(opened, 1);
  assert.equal(event.prevented, true);
  controller.dispose();
});

test('slash remains ordinary text in editable fields', async () => {
  const { controller } = makeController('object');
  let opened = 0;
  controller.commandSearch = { isOpen:false, open() { opened++; return true; } };
  const event = keyEvent({ key:'/', code:'Slash' });
  event.target = { tagName:'INPUT' };
  await controller.onKeyDown(event);
  assert.equal(opened, 0);
  assert.equal(event.prevented, false);
  controller.dispose();
});

test('slash does not open command search during an active transform', async () => {
  const { controller } = makeController('object');
  let opened = 0;
  controller.commandSearch = { isOpen:false, open() { opened++; return true; } };
  controller.modal.active = true;
  const event = keyEvent({ key:'/', code:'Slash' });
  await controller.onKeyDown(event);
  assert.equal(opened, 0);
  assert.equal(event.prevented, false);
  controller.dispose();
});

test('radial menu keeps keyboard focus ahead of command search', async () => {
  const { controller } = makeController('object');
  let opened = 0;
  controller.commandSearch = { isOpen:false, open() { opened++; return true; } };
  controller.ui.pieMenuOpen = true;
  const event = keyEvent({ key:'/', code:'Slash' });
  await controller.onKeyDown(event);
  assert.equal(opened, 0);
  assert.equal(event.prevented, false);
  controller.dispose();
});


test('G/R/S synchronize the remembered tool before starting the existing modal', async () => {
  for (const [key, tool] of [['g', 'move'], ['r', 'rotate'], ['s', 'scale']]) {
    const { controller, calls } = makeController('object');
    const event = keyEvent({ key, code: `Key${key.toUpperCase()}` });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, true);
    assert.deepEqual(calls.map(call => call.name), ['transform.tool.select', 'transform.modal_start']);
    assert.equal(calls[0].payload.tool, tool);
    assert.equal(calls[1].payload.type, tool);
    assert.deepEqual(calls[1].payload.pointer, { x: 12, y: 34 });
    controller.dispose();
  }
});

test('Q restores the Select tool and Click Select without starting a transform', async () => {
  const { controller, calls, viewport } = makeController('object');
  viewport.selectionTool = 'lasso';
  const event = keyEvent({ key: 'q', code: 'KeyQ' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => [call.name, call.payload.tool]), [
    ['transform.tool.select', 'select'],
    ['selection.tool.set', 'tap']
  ]);
  controller.dispose();
});


test('Shift+D duplicates selected objects only in Object Mode and anchors the Move preview', async () => {
  const { controller, calls, viewport } = makeController('object');
  const event = keyEvent({ key: 'D', code: 'KeyD', shiftKey: true });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'object.duplicate');
  assert.deepEqual(calls[0].payload.pointer, { x: 12, y: 34 });
  controller.dispose();
});

test('Shift+D is not intercepted in Edit Mode or when browser modifiers are held', async () => {
  for (const options of [
    { mode: 'edit', event: { key: 'd', shiftKey: true } },
    { mode: 'object', event: { key: 'd', shiftKey: true, ctrlKey: true } },
    { mode: 'object', event: { key: 'd', shiftKey: true, altKey: true } }
  ]) {
    const { controller, calls } = makeController(options.mode);
    const event = keyEvent({ ...options.event, code: 'KeyD' });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, false);
    assert.equal(calls.length, 0);
    controller.dispose();
  }
});


test('F2 renames the active object only in Object Mode', async () => {
  const { controller, calls } = makeController('object');
  const event = keyEvent({ key: 'F2', code: 'F2' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'object.rename');
  controller.dispose();
});

test('F2 is not intercepted in Edit Mode or with browser modifiers', async () => {
  for (const options of [
    { mode: 'edit', event: { key: 'F2' } },
    { mode: 'object', event: { key: 'F2', ctrlKey: true } },
    { mode: 'object', event: { key: 'F2', altKey: true } },
    { mode: 'object', event: { key: 'F2', shiftKey: true } },
    { mode: 'object', event: { key: 'F2', metaKey: true } }
  ]) {
    const { controller, calls } = makeController(options.mode);
    const event = keyEvent({ ...options.event, code: 'F2' });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, false);
    assert.equal(calls.length, 0);
    controller.dispose();
  }
});


test('P separates selected faces only in Edit Mode and prevents the browser key action', async () => {
  const { controller, calls } = makeController('edit');
  const event = keyEvent({ key: 'P', code: 'KeyP' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].name, 'mesh.separate_faces');
  controller.dispose();
});

test('P separation shortcut ignores Object Mode and browser-modified shortcuts', async () => {
  for (const options of [
    { mode: 'object', event: { key: 'p' } },
    { mode: 'edit', event: { key: 'p', ctrlKey: true } },
    { mode: 'edit', event: { key: 'p', metaKey: true } },
    { mode: 'edit', event: { key: 'p', altKey: true } }
  ]) {
    const { controller, calls } = makeController(options.mode);
    const event = keyEvent({ ...options.event, code: 'KeyP' });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, false);
    assert.equal(calls.length, 0);
    controller.dispose();
  }
});


test('F toggles fine pointer sensitivity only while a G/R/S transform modal is active', async () => {
  const { controller, calls } = makeController('object');
  controller.modal.active = true;
  const event = keyEvent({ key: 'f', code: 'KeyF' });
  await controller.onKeyDown(event);
  assert.equal(event.prevented, true);
  assert.deepEqual(calls.map(call => call.name), ['transform.modal_precision_toggle']);
  controller.dispose();
});

test('F does not steal browser shortcuts or run outside an active transform modal', async () => {
  for (const options of [
    { modal: false, key: 'f' },
    { modal: true, key: 'f', ctrlKey: true },
    { modal: true, key: 'f', metaKey: true },
    { modal: true, key: 'f', altKey: true },
    { modal: true, key: 'F', shiftKey: true }
  ]) {
    const { controller, calls } = makeController('object');
    controller.modal.active = options.modal;
    const event = keyEvent({ key: options.key, code: 'KeyF', ctrlKey: options.ctrlKey, metaKey: options.metaKey, altKey: options.altKey, shiftKey: options.shiftKey });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, false);
    assert.equal(calls.length, 0);
    controller.dispose();
  }
});


test('Shift+X/Y/Z still selects the perpendicular transform plane during a modal', async () => {
  for (const axis of ['x', 'y', 'z']) {
    const { controller, calls } = makeController('object');
    controller.modal.active = true;
    const event = keyEvent({ key: axis.toUpperCase(), code: `Key${axis.toUpperCase()}`, shiftKey: true });
    await controller.onKeyDown(event);
    assert.equal(event.prevented, true);
    assert.deepEqual(calls.map(call => [call.name, call.payload.axis, call.payload.plane]), [
      ['transform.modal_axis', axis, true]
    ]);
    controller.dispose();
  }
});
