import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeSnapshotFile } from '../src/core/SnapshotDecode.js';

const encoder = new TextEncoder();

function chunkedFile(bytes, chunkSize = 11) {
  return {
    stream() {
      let offset = 0;
      return new ReadableStream({
        pull(controller) {
          if (offset >= bytes.length) { controller.close(); return; }
          const next = bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize));
          offset += next.length;
          controller.enqueue(next);
        }
      });
    }
  };
}

test('snapshot decoder incrementally decodes UTF-8 chunks before parsing plain JSON', async () => {
  const source = { name: 'Dense mesh 🧊', values: Array.from({ length: 1200 }, (_, index) => [index, index * 2, -(index + 1)]) };
  const bytes = encoder.encode(JSON.stringify(source));
  const decoded = await decodeSnapshotFile(chunkedFile(bytes, 7), { codec: 'json', rawBytes: bytes.length });
  assert.deepEqual(decoded, source);
});

test('snapshot decoder inflates gzip streams and validates the uncompressed byte count', async () => {
  const source = { version: 1, objects: [{ name: 'Cube', positions: Array.from({ length: 3000 }, (_, index) => index / 7) }] };
  const bytes = encoder.encode(JSON.stringify(source));
  const compressed = await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))).blob();
  const decoded = await decodeSnapshotFile(compressed, { codec: 'gzip', rawBytes: bytes.length });
  assert.deepEqual(decoded, source);
});

test('snapshot decoder rejects truncated or oversized decoded content', async () => {
  const bytes = encoder.encode('{"value":1}');
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(bytes), { codec: 'json', rawBytes: bytes.length + 1 }), /incomplete/);
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(bytes), { codec: 'json', rawBytes: bytes.length - 1 }), /exceeds/);
});

test('snapshot decoder rejects malformed JSON, invalid UTF-8 and unsupported codecs', async () => {
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(encoder.encode('{broken')), { codec: 'json' }));
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(new Uint8Array([0xff, 0xfe])), { codec: 'json' }));
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(encoder.encode('{}')), { codec: 'br' }), /codec/);
});

test('snapshot decoder rejects non-object JSON roots', async () => {
  await assert.rejects(() => decodeSnapshotFile(chunkedFile(encoder.encode('null')), { codec: 'json' }), /invalid/);
});
