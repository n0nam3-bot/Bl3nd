import test from 'node:test';
import assert from 'node:assert/strict';
import { UndoManager } from '../src/core/UndoManager.js';
import { decodeSnapshotFile } from '../src/core/SnapshotDecode.js';

const snapshot = value => ({ value });

function fakeStorage() {
  const directories = new Map();
  const state = { failWrites: false, writeCalls: 0, maxWriteBytes: 0, readArrayBufferCalls: 0 };
  const root = {
    async getDirectoryHandle(name, { create = false } = {}) {
      if (!directories.has(name)) {
        if (!create) throw new Error('Directory not found');
        directories.set(name, fakeDirectory());
      }
      return directories.get(name);
    }
  };
  function fakeDirectory() {
    const files = new Map();
    return {
      files,
      async getFileHandle(name, { create = false } = {}) {
        if (!files.has(name)) {
          if (!create) throw new Error('File not found');
          files.set(name, new Uint8Array());
        }
        return {
          async createWritable() {
            if (state.failWrites) throw new Error('Quota/write failure');
            let pending = [];
            return {
              async write(value) {
                const chunk = typeof value === 'string' ? new TextEncoder().encode(value) : new Uint8Array(value).slice();
                state.writeCalls++;
                state.maxWriteBytes = Math.max(state.maxWriteBytes, chunk.byteLength);
                pending.push(chunk);
              },
              async close() {
                const length = pending.reduce((sum, chunk) => sum + chunk.byteLength, 0);
                const output = new Uint8Array(length);
                let offset = 0;
                for (const chunk of pending) { output.set(chunk, offset); offset += chunk.byteLength; }
                files.set(name, output);
              },
              async abort() { pending = []; }
            };
          },
          async getFile() {
            const bytes = files.get(name);
            return {
              size: bytes.byteLength,
              async arrayBuffer() { state.readArrayBufferCalls++; return bytes.slice().buffer; },
              async text() { return new TextDecoder().decode(bytes); },
              stream() { return new Blob([bytes]).stream(); }
            };
          }
        };
      },
      async removeEntry(name) {
        if (!files.delete(name)) throw new Error('File not found');
      },
      async *entries() {
        for (const [name] of files) yield [name, {}];
      }
    };
  }
  return { async getDirectory() { return root; }, directories, state };
}

test('clear removes in-memory history and resets both history boundaries', async () => {
  const manager = new UndoManager({ onRestore: async () => {}, storage: null });
  await manager.record('first', snapshot(0), snapshot(1));
  await manager.record('second', snapshot(1), snapshot(2));
  assert.equal(manager.canUndo, true);
  assert.equal(await manager.undo(), true);
  assert.equal(manager.canRedo, true);
  const removed = await manager.clear();
  assert.equal(removed, 2);
  assert.equal(manager.entries.length, 0);
  assert.equal(manager.index, -1);
  assert.equal(manager.canUndo, false);
  assert.equal(manager.canRedo, false);
});

test('OPFS history compresses snapshots and restores Undo/Redo after a new manager instance', async () => {
  const storage = fakeStorage();
  const original = [];
  const first = new UndoManager({ storage, onRestore: async value => original.push(value) });
  await first.initialize();
  assert.equal(await first.record('sculpt.stroke', { value: 0, padding: 'mesh-data-'.repeat(400) }, { value: 1, padding: 'mesh-data-'.repeat(400) }), true);
  assert.equal(first.persistent, true);
  assert.ok(first.diskBytes > 0);
  const directory = storage.directories.get('bl3nd-undo-v2');
  const stored = [...directory.files.entries()].find(([name]) => name.startsWith('snapshot-'));
  assert.ok(stored);
  const manifest = JSON.parse(new TextDecoder().decode(directory.files.get('history.json')));
  assert.equal(manifest.schema, 2);
  assert.equal(manifest.entries.length, 1);
  assert.equal(manifest.entries[0].before.codec, typeof CompressionStream === 'function' ? 'gzip' : 'json');

  const restored = [];
  const afterReload = new UndoManager({ storage, onRestore: async value => restored.push(value) });
  assert.equal(await afterReload.initialize(), 1);
  assert.equal(afterReload.canUndo, true);
  assert.equal(await afterReload.undo(), true);
  assert.equal(restored[0].value, 0);
  assert.equal(afterReload.canRedo, true);
  const reloadedAgain = new UndoManager({ storage, onRestore: async value => restored.push(value) });
  await reloadedAgain.initialize();
  assert.equal(reloadedAgain.canRedo, true, 'Undo index should persist across another reload');
  assert.equal(await reloadedAgain.redo(), true);
  assert.equal(restored.at(-1).value, 1);
});

test('large OPFS history snapshots stream through the encoder and remain fully restorable', async () => {
  const storage = fakeStorage();
  const manager = new UndoManager({ storage, onRestore: async () => {} });
  await manager.initialize();
  const mesh = {
    positions: Array.from({ length: 9000 }, (_, index) => [index / 10, index / 20, -index / 30]),
    faces: Array.from({ length: 9000 }, (_, index) => [index, index + 1, index + 2])
  };
  const before = { version: 1, objects: [{ name: 'Dense', ...mesh }] };
  const after = { version: 1, objects: [{ name: 'Dense', ...mesh, nameAfter: 'Changed' }] };
  assert.equal(await manager.record('Dense edit', before, after), true);
  assert.ok(storage.state.writeCalls > 2, 'the OPFS writer should receive multiple stream chunks');

  const restored = [];
  const reloaded = new UndoManager({ storage, onRestore: async value => restored.push(value) });
  assert.equal(await reloaded.initialize(), 1);
  assert.equal(await reloaded.undo(), true);
  assert.equal(restored[0].objects[0].positions.length, 9000);
  assert.deepEqual(restored[0].objects[0].positions.at(-1), mesh.positions.at(-1));
});

test('OPFS snapshot restore delegates gzip decoding and JSON parsing to the module worker', async () => {
  const storage = fakeStorage();
  let workerCount = 0, terminated = 0;
  const workerFactory = () => {
    workerCount++;
    const worker = {
      onmessage: null, onerror: null,
      postMessage({ id, file, codec, rawBytes }) {
        decodeSnapshotFile(file, { codec, rawBytes }).then(
          snapshot => queueMicrotask(() => worker.onmessage?.({ data: { id, snapshot } })),
          error => queueMicrotask(() => worker.onmessage?.({ data: { id, error: error.message } }))
        );
      },
      terminate() { terminated++; }
    };
    return worker;
  };
  const manager = new UndoManager({ storage, onRestore: async () => {}, snapshotWorkerFactory: workerFactory });
  await manager.initialize();
  const before = { value: 0, mesh: Array.from({ length: 2048 }, (_, index) => [index, index + 1, index + 2]) };
  const after = { value: 1, mesh: before.mesh.map(point => point.map(component => component + 1)) };
  await manager.record('Large edit', before, after);
  const beforeWorkerReads = storage.state.readArrayBufferCalls;

  const reloaded = new UndoManager({ storage, snapshotWorkerFactory: workerFactory, onRestore: async value => { reloaded.restored = value; } });
  await reloaded.initialize();
  assert.equal(await reloaded.undo(), true);
  assert.equal(reloaded.restored.value, 0);
  assert.equal(reloaded.restored.mesh.length, 2048);
  assert.equal(storage.state.readArrayBufferCalls, beforeWorkerReads, 'the worker path must not copy the snapshot file into the main thread');
  assert.ok(workerCount >= 1);
  assert.equal(terminated, workerCount, 'each one-shot worker is terminated after the result');
});

test('snapshot restore falls back to the legacy reader when the worker cannot stream the OPFS File', async () => {
  const storage = fakeStorage();
  const manager = new UndoManager({ storage, onRestore: async () => {} });
  await manager.initialize();
  await manager.record('saved change', snapshot(0), snapshot(1));
  const readsBefore = storage.state.readArrayBufferCalls;
  const reloaded = new UndoManager({
    storage,
    onRestore: async value => { reloaded.restored = value; },
    snapshotWorkerFactory: () => {
      const worker = {
        onmessage: null, onerror: null,
        postMessage({ id }) { queueMicrotask(() => worker.onmessage?.({ data: { id, error: 'Undo snapshot file stream is unavailable.' } })); },
        terminate() {}
      };
      return worker;
    }
  });
  await reloaded.initialize();
  assert.equal(await reloaded.undo(), true);
  assert.equal(reloaded.restored.value, 0);
  assert.ok(storage.state.readArrayBufferCalls > readsBefore, 'legacy fallback reads the stored file on the main thread');
});

test('recording after Undo removes the redo branch and its stored files', async () => {
  const storage = fakeStorage();
  const manager = new UndoManager({ storage, onRestore: async () => {} });
  await manager.initialize();
  await manager.record('first', snapshot(0), snapshot(1));
  await manager.record('second', snapshot(1), snapshot(2));
  assert.equal(await manager.undo(), true);
  assert.equal(manager.canRedo, true);
  await manager.record('alternate', snapshot(1), snapshot(3));
  assert.equal(manager.canRedo, false);
  const reloaded = new UndoManager({ storage, onRestore: async () => {} });
  await reloaded.initialize();
  assert.equal(reloaded.entries.length, 2);
  assert.equal(reloaded.canRedo, false);
  assert.equal(reloaded.entries.at(-1).label, 'alternate');
});

test('history evicts oldest snapshots within entry and byte budgets', async () => {
  const manager = new UndoManager({
    storage: null, maxEntries: 2, maxBytes: 4096, maxSnapshotBytes: 2048, maxMemoryBytes: 4096
  });
  await manager.record('one', snapshot(0), snapshot(1));
  await manager.record('two', snapshot(1), snapshot(2));
  await manager.record('three', snapshot(2), snapshot(3));
  assert.equal(manager.entries.length, 2);
  assert.equal(manager.entries[0].label, 'two');
  assert.equal(manager.entries[1].label, 'three');
  assert.ok(manager.totalBytes <= 4096);
});

test('oversized snapshots are not retained in unbounded memory fallback', async () => {
  const messages = [];
  const manager = new UndoManager({
    storage: null, maxSnapshotBytes: 1024, maxMemoryBytes: 128,
    status: message => messages.push(message)
  });
  await manager.record('prior valid step', snapshot(0), snapshot(1));
  assert.equal(manager.canUndo, true);
  const result = await manager.record('large sculpt', snapshot(1), { value: 'x'.repeat(256) });
  assert.equal(result, false);
  assert.equal(manager.entries.length, 0, 'an omitted mutation must not leave an older misleading Undo chain');
  assert.equal(manager.canUndo, false);
  assert.ok(messages.some(message => message.includes('device storage limit')));
});

test('a broken snapshot pair invalidates the full history chain and orphaned files are cleaned', async () => {
  const storage = fakeStorage();
  const original = new UndoManager({ storage, onRestore: async () => {} });
  await original.initialize();
  await original.record('first', snapshot(0), snapshot(1));
  await original.record('second', snapshot(1), snapshot(2));
  await original.record('third', snapshot(2), snapshot(3));
  const directory = storage.directories.get('bl3nd-undo-v2');
  directory.files.delete(original.entries[1].before.file);
  directory.files.set('snapshot-orphan.bin', new Uint8Array([1, 2, 3]));
  const restored = new UndoManager({ storage, onRestore: async () => {} });
  assert.equal(await restored.initialize(), 0);
  assert.equal(restored.canUndo, false, 'Undo must not jump across a missing link in the command chain');
  assert.equal(restored.canRedo, false);
  assert.equal(directory.files.has('history.json'), false);
  assert.equal([...directory.files.keys()].some(name => name.startsWith('snapshot-')), false);
});


test('Clear Saved Work removes the OPFS manifest and all referenced history files', async () => {
  const storage = fakeStorage();
  const manager = new UndoManager({ storage, onRestore: async () => {} });
  await manager.initialize();
  await manager.record('one', snapshot(0), snapshot(1));
  const directory = storage.directories.get('bl3nd-undo-v2');
  assert.ok(directory.files.has('history.json'));
  assert.ok([...directory.files.keys()].some(name => name.startsWith('snapshot-')));
  await manager.clear();
  assert.equal(directory.files.has('history.json'), false);
  assert.equal([...directory.files.keys()].some(name => name.startsWith('snapshot-')), false);
  const reloaded = new UndoManager({ storage, onRestore: async () => {} });
  assert.equal(await reloaded.initialize(), 0);
  assert.equal(reloaded.canUndo, false);
});

test('an OPFS write failure clears stale disk history rather than persisting a broken gap', async () => {
  const storage = fakeStorage();
  const messages = [];
  const manager = new UndoManager({ storage, status: message => messages.push(message), onRestore: async () => {} });
  await manager.initialize();
  await manager.record('saved', snapshot(0), snapshot(1));
  assert.equal(manager.canUndo, true);
  storage.state.failWrites = true;
  assert.equal(await manager.record('write failure', snapshot(1), snapshot(2)), false);
  assert.equal(manager.canUndo, false);
  const directory = storage.directories.get('bl3nd-undo-v2');
  assert.equal(directory.files.has('history.json'), false);
  assert.ok(messages.some(message => message.includes('device storage limit')));
  storage.state.failWrites = false;
  const reloaded = new UndoManager({ storage, onRestore: async () => {} });
  assert.equal(await reloaded.initialize(), 0);
});

test('history timeline exposes the current point and jumpTo restores any retained state', async () => {
  const restored = [];
  const changeRestoringStates = [];
  let manager;
  manager = new UndoManager({
    storage: null,
    onRestore: async value => restored.push(value.value),
    onChange: () => changeRestoringStates.push(manager.restoring)
  });
  await manager.record('Add Cube', snapshot(0), snapshot(1));
  await manager.record('Move Transform', snapshot(1), snapshot(2));
  await manager.record('Sculpt Stroke', snapshot(2), snapshot(3));

  let timeline = manager.getTimeline();
  assert.equal(timeline.index, 2);
  assert.deepEqual(timeline.entries.map(entry => entry.direction), ['undo', 'undo', 'current']);
  assert.ok(timeline.entries.every(entry => Number.isFinite(entry.createdAt)));

  assert.equal(await manager.jumpTo(0), true);
  assert.equal(changeRestoringStates.at(-1), false, 'the History UI must re-enable rows after a restore completes');
  assert.equal(restored.at(-1), 1);
  assert.equal(manager.index, 0);
  assert.equal(manager.canRedo, true);
  timeline = manager.getTimeline();
  assert.deepEqual(timeline.entries.map(entry => entry.direction), ['current', 'redo', 'redo']);

  assert.equal(await manager.jumpTo(-1), true);
  assert.equal(restored.at(-1), 0);
  assert.equal(manager.canUndo, false);
  assert.equal(manager.canRedo, true);
  assert.equal(await manager.jumpTo(3), false, 'out-of-range history targets are rejected');
  assert.equal(await manager.jumpTo(-1), false, 'jumping to the current point is a no-op');
});

test('jumping within history persists the selected Redo branch position after refresh', async () => {
  const storage = fakeStorage();
  const manager = new UndoManager({ storage, onRestore: async () => {} });
  await manager.initialize();
  await manager.record('Add Cube', snapshot(0), snapshot(1));
  await manager.record('Move Transform', snapshot(1), snapshot(2));
  await manager.record('Sculpt Stroke', snapshot(2), snapshot(3));
  await manager.jumpTo(0);

  const reloaded = new UndoManager({ storage, onRestore: async () => {} });
  await reloaded.initialize();
  assert.equal(reloaded.index, 0);
  assert.equal(reloaded.canUndo, true);
  assert.equal(reloaded.canRedo, true);
  const timeline = reloaded.getTimeline();
  assert.deepEqual(timeline.entries.map(entry => entry.direction), ['current', 'redo', 'redo']);
  assert.ok(timeline.entries[0].createdAt > 0);
});
