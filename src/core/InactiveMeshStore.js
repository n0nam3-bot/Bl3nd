import { snapshotJsonChunks, yieldToMainThread } from './SnapshotStream.js';

const DIRECTORY_NAME = 'bl3nd-inactive-mesh-v1';
const FILE_PATTERN = /^cold-mesh-[a-z0-9-]+\.bin$/i;
const DEFAULT_OBJECT_LIMIT = 32 * 1024 * 1024;
const DEFAULT_TOTAL_LIMIT = 64 * 1024 * 1024;

export function isInactiveMeshReference(value) {
  return Boolean(value && typeof value === 'object' && value.version === 1 &&
    typeof value.file === 'string' && FILE_PATTERN.test(value.file) &&
    (value.codec === 'gzip' || value.codec === 'json') &&
    Number.isSafeInteger(value.bytes) && value.bytes > 0 && value.bytes <= DEFAULT_OBJECT_LIMIT &&
    Number.isSafeInteger(value.rawBytes) && value.rawBytes > 0 &&
    value.rawBytes <= DEFAULT_OBJECT_LIMIT);
}

async function validatePayload(payload, { yieldEvery = 2048, yieldControl = yieldToMainThread } = {}) {
  if (!payload || payload.version !== 1 || !Array.isArray(payload.positions) || !Array.isArray(payload.faces) ||
    !payload.selection || typeof payload.selection !== 'object') {
    throw new Error('Inactive mesh data is invalid.');
  }
  if (payload.positions.length > 250000 || payload.faces.length > 250000) {
    throw new Error('Inactive mesh data exceeds the editable topology limit.');
  }
  const limit = Math.max(64, Math.floor(Number(yieldEvery) || 2048));
  let work = 0;
  const step = async (units = 1) => {
    work += Math.max(1, Number(units) || 1);
    if (work >= limit) { work %= limit; await yieldControl(); }
  };
  for (const point of payload.positions) {
    if (!Array.isArray(point) || point.length < 3 || !point.slice(0, 3).every(Number.isFinite)) {
      throw new Error('Inactive mesh contains an invalid vertex.');
    }
    await step();
  }
  for (const face of payload.faces) {
    if (!Array.isArray(face) || face.length < 3) throw new Error('Inactive mesh contains an invalid face.');
    for (const index of face) {
      if (!Number.isInteger(index) || index < 0 || index >= payload.positions.length) {
        throw new Error('Inactive mesh contains an invalid face.');
      }
      await step();
    }
  }
  for (const key of ['vertices', 'edges', 'faces']) {
    const values = payload.selection[key];
    if (!Array.isArray(values)) throw new Error('Inactive mesh selection data is invalid.');
    for (const value of values) {
      if (!Number.isInteger(value) || value < 0) throw new Error('Inactive mesh selection data is invalid.');
      await step();
    }
  }
  if (!['vertex', 'edge', 'face'].includes(payload.selectionMode)) payload.selectionMode = 'face';
  return payload;
}

/**
 * OPFS sidecar store for inactive editable topology. Render BufferGeometry stays
 * resident; only the CPU HalfEdgeMesh source graph is evicted from a cold object.
 * References are session-local and are deliberately not written into scene files.
 */
export class InactiveMeshStore {
  constructor({
    storage = globalThis.navigator?.storage,
    maxObjectBytes = DEFAULT_OBJECT_LIMIT,
    maxTotalBytes = DEFAULT_TOTAL_LIMIT,
    chunkBytes = 64 * 1024,
    yieldEvery = 2048
  } = {}) {
    this.storage = storage;
    this.maxObjectBytes = Math.max(1024, Math.min(DEFAULT_OBJECT_LIMIT, Number(maxObjectBytes) || DEFAULT_OBJECT_LIMIT));
    this.maxTotalBytes = Math.max(this.maxObjectBytes, Number(maxTotalBytes) || DEFAULT_TOTAL_LIMIT);
    this.chunkBytes = Math.max(1024, Number(chunkBytes) || 64 * 1024);
    this.yieldEvery = Math.max(64, Number(yieldEvery) || 2048);
    this.directoryPromise = null;
    this.serial = 0;
  }

  async directory() {
    if (!this.storage?.getDirectory) return null;
    if (!this.directoryPromise) {
      this.directoryPromise = this.storage.getDirectory()
        .then(root => root.getDirectoryHandle(DIRECTORY_NAME, { create: true }))
        .catch(() => null);
    }
    return this.directoryPromise;
  }

  async write(payload) {
    try { await validatePayload(payload, { yieldEvery: this.yieldEvery }); } catch { return null; }
    const dir = await this.directory();
    if (!dir) return null;
    const nonce = globalThis.crypto?.randomUUID?.().replaceAll('-', '') || Math.random().toString(36).slice(2, 12);
    const name = `cold-mesh-${Date.now()}-${++this.serial}-${nonce}.bin`;
    let fileWriter = null;
    let compressorWriter = null;
    let drainPromise = null;
    let rawBytes = 0;
    let storedBytes = 0;
    let codec = 'json';

    try {
      const handle = await dir.getFileHandle(name, { create: true });
      fileWriter = await handle.createWritable();
      if (typeof CompressionStream === 'function') {
        codec = 'gzip';
        const compressor = new CompressionStream('gzip');
        compressorWriter = compressor.writable.getWriter();
        const reader = compressor.readable.getReader();
        drainPromise = (async () => {
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            storedBytes += value.byteLength;
            await fileWriter.write(value);
          }
        })();
      }

      for await (const chunk of snapshotJsonChunks(payload, {
        chunkBytes: this.chunkBytes,
        yieldEvery: this.yieldEvery
      })) {
        rawBytes += chunk.byteLength;
        if (rawBytes > this.maxObjectBytes) throw new Error('Inactive mesh exceeds the OPFS offload limit.');
        if (compressorWriter) await compressorWriter.write(chunk);
        else {
          storedBytes += chunk.byteLength;
          await fileWriter.write(chunk);
        }
      }
      if (compressorWriter) {
        await compressorWriter.close();
        await drainPromise;
      }
      await fileWriter.close();
      if (!rawBytes || !storedBytes) throw new Error('Inactive mesh sidecar is empty.');
      if (storedBytes > this.maxObjectBytes) throw new Error('Compressed inactive mesh exceeds the OPFS offload limit.');
      return { version: 1, file: name, codec, bytes: storedBytes, rawBytes };
    } catch {
      try { await compressorWriter?.abort?.(); } catch { /* The stream may already be closed. */ }
      try { await drainPromise; } catch { /* Partial files are removed below. */ }
      try { await fileWriter?.abort?.(); } catch { /* Some writers do not expose abort. */ }
      try { await dir.removeEntry(name); } catch { /* Best-effort cleanup. */ }
      return null;
    }
  }

  async read(reference) {
    if (!isInactiveMeshReference(reference) || reference.rawBytes > this.maxObjectBytes) throw new Error('Inactive mesh reference is invalid.');
    const dir = await this.directory();
    if (!dir) throw new Error('Inactive mesh storage is unavailable.');
    const handle = await dir.getFileHandle(reference.file);
    const file = await handle.getFile();
    if (file.size !== reference.bytes) throw new Error('Inactive mesh sidecar is incomplete.');

    let stream = file.stream();
    if (reference.codec === 'gzip') {
      if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot restore inactive mesh data.');
      stream = stream.pipeThrough(new DecompressionStream('gzip'));
    }
    const reader = stream.getReader();
    const decoder = new TextDecoder('utf-8', { fatal: true });
    let json = '';
    let rawBytes = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        rawBytes += value.byteLength;
        if (rawBytes > reference.rawBytes) throw new Error('Inactive mesh sidecar exceeds its recorded size.');
        json += decoder.decode(value, { stream: true });
      }
      json += decoder.decode();
    } catch (error) {
      try { await reader.cancel(error); } catch { /* Closed stream. */ }
      throw error;
    } finally {
      try { reader.releaseLock(); } catch { /* Closed stream. */ }
    }
    if (rawBytes !== reference.rawBytes) throw new Error('Inactive mesh sidecar content is incomplete.');
    return validatePayload(JSON.parse(json), { yieldEvery: this.yieldEvery });
  }

  async remove(reference) {
    if (!isInactiveMeshReference(reference)) return false;
    try {
      const dir = await this.directory();
      await dir?.removeEntry(reference.file);
      return true;
    } catch { return false; }
  }

  async sweep(references = []) {
    const dir = await this.directory();
    if (!dir?.entries) return 0;
    const keep = new Set(references.filter(isInactiveMeshReference).map(reference => reference.file));
    let removed = 0;
    try {
      for await (const [name] of dir.entries()) {
        if (FILE_PATTERN.test(name) && !keep.has(name)) {
          await dir.removeEntry(name);
          removed++;
        }
      }
    } catch { /* Cleanup is best-effort; live references are never removed. */ }
    return removed;
  }
}
