import test from 'node:test';
import assert from 'node:assert/strict';
import { snapshotJsonChunks } from '../src/core/SnapshotStream.js';

async function decodeChunks(value, options) {
  const chunks = [];
  for await (const chunk of snapshotJsonChunks(value, options)) chunks.push(chunk);
  const size = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const joined = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
  return { json: new TextDecoder().decode(joined), chunks };
}

test('snapshot JSON streaming matches JSON.stringify for nested mesh-shaped data and unicode', async () => {
  const value = {
    version: 1,
    name: 'Sphere · 细节',
    objects: [{
      positions: [[0, 1, 2], [-3.5, 4.25, 0]],
      faces: [[0, 1, 2], [2, 1, 0]],
      selection: { vertices: [1, 2], edges: [], faces: [0] },
      modifiers: [{ type: 'Mirror', settings: { axis: 'X', enabled: true } }]
    }],
    optional: undefined,
    list: [undefined, null, false, 'quoted "text"']
  };
  const { json } = await decodeChunks(value, { chunkBytes: 1024, yieldEvery: 64 });
  assert.equal(json, JSON.stringify(value));
});

test('snapshot JSON streaming emits bounded chunks and yields during large arrays', async () => {
  let yields = 0;
  const value = { positions: Array.from({ length: 12000 }, (_, index) => [index, index + 1, index + 2]) };
  const { json, chunks } = await decodeChunks(value, {
    chunkBytes: 2048,
    yieldEvery: 96,
    yieldControl: async () => { yields++; }
  });
  assert.equal(json, JSON.stringify(value));
  assert.ok(chunks.length > 10);
  assert.ok(yields > 10, 'large snapshots should yield between bounded serialization slices');
  assert.ok(chunks.every(chunk => chunk.byteLength <= 2048));
});

test('snapshot JSON streaming rejects circular and non-JSON top-level values', async () => {
  const circular = {}; circular.self = circular;
  await assert.rejects(async () => {
    for await (const _chunk of snapshotJsonChunks(circular)) {}
  }, /circular or repeated/);
  await assert.rejects(async () => {
    for await (const _chunk of snapshotJsonChunks(undefined)) {}
  }, /not JSON serializable/);
});
