import test from 'node:test';
import assert from 'node:assert/strict';
import { CommandBus } from '../src/core/CommandBus.js';

function documentStub() {
  let revision = 0;
  return {
    activeObject: { name: 'Cube' },
    async serialize() { return { revision }; },
    change() { revision++; }
  };
}

test('CommandBus notifies the observer after a successful command and undo snapshot', async () => {
  const order = [];
  const document = documentStub();
  const bus = new CommandBus({
    undoManager: { async record(name, before, after) { order.push(['undo', name, before.revision, after.revision]); } },
    onCommand: detail => order.push(['change', detail.name, detail.result, detail.recordUndo, detail.branchSensitive])
  });
  bus.register('mesh.test', () => { document.change(); return true; });
  assert.equal(await bus.dispatch('mesh.test', { document }), true);
  assert.deepEqual(order, [['undo', 'Mesh Test · Cube', 0, 1], ['change', 'mesh.test', true, true, true]]);
});


test('CommandBus captures the affected object name before a command changes active selection', async () => {
  const document = documentStub();
  const recorded = [];
  const bus = new CommandBus({ undoManager: { async record(label) { recorded.push(label); } } });
  bus.register('object.delete', () => {
    document.activeObject = { name: 'Sphere' };
    document.change();
    return true;
  });
  await bus.dispatch('object.delete', { document });
  assert.deepEqual(recorded, ['Delete Object · Cube']);
});

test('CommandBus notifies the observer for successful non-undoable state changes', async () => {
  const observed = [];
  const bus = new CommandBus({ onCommand: detail => observed.push(detail.name) });
  bus.register('selection.test', () => undefined, { recordUndo: false });
  assert.equal(await bus.dispatch('selection.test'), true);
  assert.deepEqual(observed, ['selection.test']);
});

test('CommandBus observer receives undo and branch policy for non-undoable notifications', async () => {
  let observed = null;
  const bus = new CommandBus({ onCommand: detail => { observed = detail; } });
  bus.register('selection.test', () => true, { recordUndo: false, branchSensitive: true });
  await bus.dispatch('selection.test', { flag: 'kept' });
  assert.equal(observed.recordUndo, false);
  assert.equal(observed.branchSensitive, true);
  assert.deepEqual(observed.payload, { flag: 'kept' });
});

test('CommandBus does not notify persistence observers when a command rejects', async () => {
  let calls = 0;
  const bus = new CommandBus({ onCommand: () => calls++ });
  bus.register('mesh.rejected', () => false, { recordUndo: false });
  assert.equal(await bus.dispatch('mesh.rejected'), false);
  assert.equal(calls, 0);
});

test('observer errors do not convert a completed command into a failure', async () => {
  const bus = new CommandBus({ onCommand() { throw new Error('observer failure'); } });
  bus.register('mesh.ok', () => true, { recordUndo: false });
  assert.equal(await bus.dispatch('mesh.ok'), true);
});

test('CommandBus runs the pre-command hook before serialization and handler execution', async () => {
  const order = [];
  const document = {
    async serialize() { order.push('serialize'); return { revision: 0 }; }
  };
  const bus = new CommandBus({
    onBeforeCommand: ({ name, payload }) => order.push(`before:${name}:${payload.flag}`),
    undoManager: { async record() { order.push('undo'); } },
    onCommand: () => order.push('after')
  });
  bus.register('scene.change', () => { order.push('handler'); return true; });
  await bus.dispatch('scene.change', { document, flag: 'x' });
  assert.deepEqual(order, ['before:scene.change:x', 'serialize', 'handler', 'serialize', 'undo', 'after']);
});

test('CommandBus awaits asynchronous preflight before snapshotting and handling a command', async () => {
  const order = [];
  const document = { async serialize() { order.push('serialize'); return { revision: 0 }; } };
  const bus = new CommandBus({
    onBeforeCommand: async () => { await Promise.resolve(); order.push('hydrated'); },
    undoManager: { async record() { order.push('undo'); } }
  });
  bus.register('mesh.cold_target', () => { order.push('handler'); return true; });
  await bus.dispatch('mesh.cold_target', { document });
  assert.deepEqual(order, ['hydrated', 'serialize', 'handler', 'serialize', 'undo']);
});

test('CommandBus does not execute a command when its pre-command hook rejects', async () => {
  let handled = false;
  const bus = new CommandBus({ onBeforeCommand() { throw new Error('restore failed'); } });
  bus.register('scene.change', () => { handled = true; }, { recordUndo: false });
  await assert.rejects(bus.dispatch('scene.change'), /restore failed/);
  assert.equal(handled, false);
  assert.equal(bus.running, false);
});


test('an async modeling command waits for its complete worker stage before recording one undo step', async () => {
  const document = documentStub();
  const records = [];
  let workerFinished = false;
  const bus = new CommandBus({
    undoManager: { async record(name, before, after) { records.push({ name, before, after }); } }
  });
  bus.register('sculpt.stroke', async () => {
    await Promise.resolve();
    workerFinished = true;
    document.change();
    document.change();
    return true;
  });
  assert.equal(await bus.dispatch('sculpt.stroke', { document }), true);
  assert.equal(workerFinished, true);
  assert.equal(records.length, 1);
  assert.deepEqual(records[0], { name: 'Sculpt Stroke · Cube', before: { revision: 0 }, after: { revision: 2 } });
});


test('CommandBus reports when a completed command cannot be retained in Undo history', async () => {
  const messages = [];
  const document = documentStub();
  const bus = new CommandBus({
    undoManager: { async record() { return false; } },
    status: message => messages.push(message)
  });
  bus.register('sculpt.stroke', () => { document.change(); return true; });
  assert.equal(await bus.dispatch('sculpt.stroke', { document }), true);
  assert.equal((await document.serialize()).revision, 1);
  assert.ok(messages.some(message => message.includes('Undo step not retained')));
});


test('CommandBus supplies undoability to preflight and stops cleanly when a destructive branch is declined', async () => {
  const order = [];
  const document = documentStub();
  const bus = new CommandBus({
    onBeforeCommand: detail => { order.push(['before', detail.name, detail.recordUndo, detail.branchSensitive]); return false; },
    undoManager: { async record() { order.push(['undo']); } },
    onCommand: () => order.push(['after'])
  });
  bus.register('mesh.change', () => { order.push(['handler']); document.change(); return true; });
  assert.equal(await bus.dispatch('mesh.change', { document }), false);
  assert.deepEqual(order, [['before', 'mesh.change', true, true]]);
  assert.equal((await document.serialize()).revision, 0);
  assert.equal(bus.running, false);
});

test('non-undoable commands receive an explicit non-undoable preflight flag', async () => {
  let preflight;
  const bus = new CommandBus({ onBeforeCommand: detail => { preflight = detail; } });
  bus.register('selection.change', () => true, { recordUndo: false });
  assert.equal(await bus.dispatch('selection.change'), true);
  assert.equal(preflight.recordUndo, false);
  assert.equal(preflight.branchSensitive, false);
});


test('modal commits can be branch-sensitive without creating a duplicate CommandBus snapshot', async () => {
  let preflight;
  let handlerRan = false;
  const bus = new CommandBus({ onBeforeCommand: detail => { preflight = detail; return false; } });
  bus.register('transform.modal_confirm', () => { handlerRan = true; }, { recordUndo: false, branchSensitive: true });
  assert.equal(await bus.dispatch('transform.modal_confirm'), false);
  assert.equal(preflight.recordUndo, false);
  assert.equal(preflight.branchSensitive, true);
  assert.equal(handlerRan, false);
});
