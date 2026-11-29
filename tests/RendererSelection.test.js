import test from 'node:test';
import assert from 'node:assert/strict';
import { createRendererWithFallback } from '../src/core/RendererSelection.js';

test('selects an initialized WebGPU renderer when the device exposes an adapter', async () => {
  const webgpu = { name: 'webgpu-renderer' };
  let webglCalls = 0;
  const result = await createRendererWithFallback({
    webgpuAvailable: true,
    async createWebGPU() { return webgpu; },
    createWebGL() { webglCalls++; return { name: 'webgl2-renderer' }; }
  });
  assert.equal(result.renderer, webgpu);
  assert.equal(result.backend, 'WebGPU');
  assert.equal(result.fallbackReason, null);
  assert.equal(webglCalls, 0);
});

test('falls back to WebGL2 when WebGPU initialization rejects', async () => {
  const webgl = { name: 'webgl2-renderer' };
  let webglCalls = 0;
  const result = await createRendererWithFallback({
    webgpuAvailable: true,
    async createWebGPU() { throw new Error('adapter/device initialization failed'); },
    createWebGL() { webglCalls++; return webgl; }
  });
  assert.equal(result.renderer, webgl);
  assert.equal(result.backend, 'WebGL2');
  assert.equal(result.fallbackReason, 'WebGPU initialization failed');
  assert.equal(webglCalls, 1);
});

test('does not import or initialize WebGPU when it is unavailable', async () => {
  let webgpuCalls = 0;
  const webgl = { name: 'webgl2-renderer' };
  const result = await createRendererWithFallback({
    webgpuAvailable: false,
    async createWebGPU() { webgpuCalls++; return { name: 'unexpected-webgpu' }; },
    createWebGL() { return webgl; }
  });
  assert.equal(result.renderer, webgl);
  assert.equal(result.backend, 'WebGL2');
  assert.equal(result.fallbackReason, null);
  assert.equal(webgpuCalls, 0);
});

test('reports a missing WebGL2 fallback instead of returning an invalid renderer', async () => {
  await assert.rejects(
    createRendererWithFallback({ webgpuAvailable: false, createWebGL() { return null; } }),
    /WebGL2 renderer factory returned no renderer/
  );
});

test('requires a WebGL2 factory so the preferred backend always has a safe fallback', async () => {
  await assert.rejects(createRendererWithFallback({ webgpuAvailable: true }), /WebGL2 renderer factory is required/);
});
