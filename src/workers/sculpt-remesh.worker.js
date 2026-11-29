import { voxelRemesh } from '../sculpt/VoxelRemesh.js';

self.addEventListener('message', event => {
  const { id, payload } = event.data || {};
  try {
    const result = voxelRemesh(payload || {});
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error?.message || String(error) });
  }
});
