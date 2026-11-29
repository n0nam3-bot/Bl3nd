/**
 * Select the highest-priority renderer that successfully initializes.
 * The WebGPU module is loaded lazily by the caller so WebGL2-only browsers
 * never download or evaluate it. A failed WebGPU startup is non-fatal when
 * the WebGL2 fallback can be created.
 */
export async function createRendererWithFallback({
  webgpuAvailable = false,
  createWebGPU,
  createWebGL
} = {}) {
  if (typeof createWebGL !== 'function') {
    throw new TypeError('A WebGL2 renderer factory is required as the fallback.');
  }

  if (webgpuAvailable && typeof createWebGPU === 'function') {
    try {
      const renderer = await createWebGPU();
      if (!renderer) throw new Error('The WebGPU renderer factory returned no renderer.');
      return { renderer, backend: 'WebGPU', fallbackReason: null };
    } catch (error) {
      const renderer = await createWebGL();
      if (!renderer) throw new Error('The WebGL2 fallback renderer could not be created.', { cause: error });
      return { renderer, backend: 'WebGL2', fallbackReason: 'WebGPU initialization failed' };
    }
  }

  const renderer = await createWebGL();
  if (!renderer) throw new Error('The WebGL2 renderer factory returned no renderer.');
  return { renderer, backend: 'WebGL2', fallbackReason: null };
}
