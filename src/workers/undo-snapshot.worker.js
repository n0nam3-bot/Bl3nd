import { decodeSnapshotFile } from '../core/SnapshotDecode.js';

self.addEventListener('message', async event => {
  const { id, file, codec, rawBytes } = event.data || {};
  try {
    const snapshot = await decodeSnapshotFile(file, { codec, rawBytes });
    self.postMessage({ id, snapshot });
  } catch (error) {
    self.postMessage({ id, error: error?.message || String(error) });
  }
});
