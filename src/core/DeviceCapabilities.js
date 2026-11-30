export async function detectCapabilities() {
  const nav = globalThis.navigator || {};
  const memory = Number(nav.deviceMemory) || null;
  const threads = Number(nav.hardwareConcurrency) || 2;
  let webgpu = false;
  if (nav.gpu?.requestAdapter) {
    try {
      webgpu = Boolean(await nav.gpu.requestAdapter());
    } catch { /* WebGPU can be blocked by browser policy or hardware. */ }
  }
  let webgl2 = false;
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('webgl2');
    webgl2 = Boolean(context);
    // Release the probe context before the real renderer is initialized. Some
    // mobile browsers enforce a small per-page WebGL context budget.
    context?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch { /* WebGL2 unavailable. */ }
  const mobile = /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent || '') || matchMedia('(max-width: 760px)').matches;
  const tier = mobile || (memory && memory <= 4) || threads <= 4 ? 'Mobile' : 'PC';
  let storage = false;
  try { storage = Boolean(await nav.storage?.getDirectory?.()); } catch { /* OPFS is optional. */ }
  return {
    tier,
    memory,
    threads,
    webgpu,
    webgl2,
    storage,
    rendererPreference: webgpu ? 'WebGPU available · initializing' : webgl2 ? 'WebGL2' : 'Unavailable',
    workerConcurrency: tier === 'PC' ? Math.max(1, Math.min(threads - 1, 6)) : 1,
    maxUndoEntries: tier === 'PC' ? 40 : 12,
    undoHistoryMaxBytes: tier === 'PC' ? 384 * 1024 * 1024 : 112 * 1024 * 1024,
    undoHistoryMaxSnapshotBytes: tier === 'PC' ? 192 * 1024 * 1024 : 64 * 1024 * 1024,
    undoHistoryMaxMemoryBytes: tier === 'PC' ? 48 * 1024 * 1024 : 12 * 1024 * 1024,
    pixelRatioCap: tier === 'PC' ? 2 : 1.35
  };
}
