import test from 'node:test';
import assert from 'node:assert/strict';
import { UndoManager } from '../src/core/UndoManager.js';

const snapshot = value => ({ value });

test('clear removes undo and redo entries and resets both history boundaries', async () => {
  const manager = new UndoManager({ onRestore: async () => {} });
  // Keep this test on the in-memory path without depending on browser OPFS.
  manager.directoryPromise = Promise.resolve(null);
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
