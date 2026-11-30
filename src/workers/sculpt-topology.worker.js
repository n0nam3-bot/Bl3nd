import { refineLocalizedTopology } from '../sculpt/LocalizedTopology.js';

self.addEventListener('message', event => {
  const { id, payload } = event.data || {};
  try {
    const result = refineLocalizedTopology(payload || {});
    self.postMessage({ id, result });
  } catch (error) {
    self.postMessage({ id, error: error?.message || String(error) });
  }
});
