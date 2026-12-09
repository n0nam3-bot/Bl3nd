import test from 'node:test';
import assert from 'node:assert/strict';
import { InactiveMeshStore, isInactiveMeshReference } from '../src/core/InactiveMeshStore.js';

function memoryOPFS() {
  const files = new Map();
  const directory = {
    async getFileHandle(name) {
      return {
        async createWritable() {
          const chunks = [];
          return {
            async write(chunk) { chunks.push(new Uint8Array(chunk)); },
            async close() {
              const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
              const bytes = new Uint8Array(size);
              let offset = 0;
              for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
              files.set(name, bytes);
            },
            async abort() { files.delete(name); }
          };
        },
        async getFile() {
          const bytes = files.get(name);
          if (!bytes) throw new Error('File not found');
          return new Blob([bytes]);
        }
      };
    },
    async removeEntry(name) { files.delete(name); },
    async *entries() { for (const name of files.keys()) yield [name, {}]; }
  };
  return { files, storage: { async getDirectory() { return { async getDirectoryHandle() { return directory; } }; } } };
}

function payload() {
  return {
    version: 1,
    positions: [[0, 0, 0], [1, 0, 0], [0, 1, 0], [0, 0, 1]],
    faces: [[0, 1, 2], [0, 3, 1]],
    selection: { vertices: [1], edges: [0], faces: [1] },
    selectionMode: 'edge'
  };
}

test('inactive topology references are strictly validated', () => {
  const valid = { version: 1, file: 'cold-mesh-42-1-abcd.bin', codec: 'gzip', bytes: 42, rawBytes: 84 };
  assert.equal(isInactiveMeshReference(valid), true);
  for (const invalid of [null, {}, { ...valid, file: '../cold-mesh.bin' }, { ...valid, codec: 'br' }, { ...valid, rawBytes: -1 }, { ...valid, bytes: 0 }]) {
    assert.equal(isInactiveMeshReference(invalid), false);
  }
});

test('OPFS sidecars round-trip topology and selection without changing the source payload', async () => {
  const { storage, files } = memoryOPFS();
  const store = new InactiveMeshStore({ storage, maxObjectBytes: 1024 * 1024 });
  const source = payload();
  const expected = structuredClone(source);
  const reference = await store.write(source);
  assert.ok(isInactiveMeshReference(reference));
  assert.ok(reference.bytes <= store.maxObjectBytes);
  assert.equal(files.size, 1);
  assert.deepEqual(await store.read(reference), expected);
  assert.deepEqual(source, expected);
  assert.equal(await store.remove(reference), true);
  assert.equal(files.size, 0);
});

test('sidecar writes reject malformed topology and object-size overages', async () => {
  const { storage } = memoryOPFS();
  const store = new InactiveMeshStore({ storage, maxObjectBytes: 1024 });
  assert.equal(await store.write({ ...payload(), faces: [[0, 1, 99]] }), null);
  const oversized = { ...payload(), positions: Array.from({ length: 300 }, (_, id) => [id, 0, 0]) };
  assert.equal(await store.write(oversized), null);
});

test('sidecar reads reject truncation and enforce the configured per-object cap', async () => {
  const { storage, files } = memoryOPFS();
  const store = new InactiveMeshStore({ storage, maxObjectBytes: 1024 * 1024 });
  const source = { ...payload(), positions: Array.from({ length: 256 }, (_, id) => [id, id * 0.25, -id]) };
  source.faces = Array.from({ length: 254 }, (_, id) => [id, id + 1, id + 2]);
  const reference = await store.write(source);
  assert.ok(reference.rawBytes > 1024);
  const bytes = files.get(reference.file);
  const constrained = new InactiveMeshStore({ storage, maxObjectBytes: 1024 });
  await assert.rejects(constrained.read(reference), /invalid/i);
  files.set(reference.file, bytes.slice(0, Math.max(1, bytes.length - 2)));
  await assert.rejects(store.read(reference), /incomplete|size|content/i);
});

test('sweep removes orphaned sidecars but preserves references still owned by the scene', async () => {
  const { storage, files } = memoryOPFS();
  const store = new InactiveMeshStore({ storage });
  const first = await store.write(payload());
  const second = await store.write(payload());
  assert.equal(files.size, 2);
  assert.equal(await store.sweep([first]), 1);
  assert.equal(files.has(first.file), true);
  assert.equal(files.has(second.file), false);
});


test('store safely disables itself when OPFS is unavailable', async () => {
  const store = new InactiveMeshStore({ storage: null });
  assert.equal(await store.write(payload()), null);
  assert.equal(await store.sweep([]), 0);
});
