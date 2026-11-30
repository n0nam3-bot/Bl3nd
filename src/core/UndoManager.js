import { snapshotJsonChunks } from './SnapshotStream.js';

const HISTORY_SCHEMA = 2;
const HISTORY_DIRECTORY = 'bl3nd-undo-v2';
const HISTORY_MANIFEST = 'history.json';
const SNAPSHOT_WORKER_FALLBACK = Symbol('snapshot-worker-fallback');

function positiveInteger(value, fallback) {
  return Number.isSafeInteger(value) && value > 0 ? value : fallback;
}

function isSnapshotReference(value) {
  return Boolean(value && typeof value === 'object' &&
    typeof value.file === 'string' && /^snapshot-[a-z0-9-]+\.bin$/i.test(value.file) &&
    (value.codec === 'gzip' || value.codec === 'json') &&
    Number.isSafeInteger(value.bytes) && value.bytes > 0 &&
    Number.isSafeInteger(value.rawBytes) && value.rawBytes > 0);
}

async function transformBytes(bytes, StreamType) {
  const stream = new Blob([bytes]).stream().pipeThrough(new StreamType('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}


export class UndoManager {
  constructor({
    maxEntries = 20,
    maxBytes = 128 * 1024 * 1024,
    maxSnapshotBytes = 64 * 1024 * 1024,
    maxMemoryBytes = 16 * 1024 * 1024,
    onRestore,
    status,
    onChange,
    storage = globalThis.navigator?.storage,
    snapshotWorkerFactory = () => typeof Worker === 'function'
      ? new Worker(new URL('../workers/undo-snapshot.worker.js', import.meta.url), { type: 'module', name: 'Bl3nd Undo Snapshot Reader' })
      : null
  } = {}) {
    this.maxEntries = positiveInteger(maxEntries, 20);
    this.maxBytes = positiveInteger(maxBytes, 128 * 1024 * 1024);
    this.maxSnapshotBytes = positiveInteger(maxSnapshotBytes, 64 * 1024 * 1024);
    this.maxMemoryBytes = positiveInteger(maxMemoryBytes, 16 * 1024 * 1024);
    this.onRestore = onRestore;
    this.status = status;
    this.onChange = onChange;
    this.storage = storage;
    this.snapshotWorkerFactory = snapshotWorkerFactory;
    this.entries = [];
    this.index = -1;
    this.directoryPromise = null;
    this.serial = 0;
    this.totalBytes = 0;
    this.diskBytes = 0;
    this.memoryBytes = 0;
    this.ready = false;
    this.persistent = false;
    this.persistQueue = Promise.resolve();
    this.restoring = false;
  }

  async directory() {
    if (!this.storage?.getDirectory) return null;
    if (!this.directoryPromise) {
      this.directoryPromise = this.storage.getDirectory()
        .then(root => root.getDirectoryHandle(HISTORY_DIRECTORY, { create: true }))
        .catch(() => null);
    }
    return this.directoryPromise;
  }

  async measureSnapshot(snapshot, limit = this.maxSnapshotBytes) {
    let rawBytes = 0;
    for await (const chunk of snapshotJsonChunks(snapshot)) {
      rawBytes += chunk.byteLength;
      if (rawBytes > limit) return null;
    }
    return rawBytes;
  }

  async saveSnapshot(snapshot) {
    const dir = await this.directory();
    if (!dir) {
      const rawBytes = await this.measureSnapshot(snapshot, Math.min(this.maxSnapshotBytes, this.maxMemoryBytes));
      if (!rawBytes) return null;
      return { memory: snapshot, bytes: rawBytes, rawBytes };
    }

    const nonce = globalThis.crypto?.randomUUID?.().replaceAll('-', '') || Math.random().toString(36).slice(2, 10);
    const name = `snapshot-${Date.now()}-${++this.serial}-${nonce}.bin`;
    let fileWriter = null;
    let compressorWriter = null;
    let drainPromise = null;
    let rawBytes = 0;
    let storedBytes = 0;
    let codec = 'json';
    try {
      const handle = await dir.getFileHandle(name, { create: true });
      fileWriter = await handle.createWritable();
      const canCompress = typeof CompressionStream === 'function';
      if (canCompress) {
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

      for await (const chunk of snapshotJsonChunks(snapshot)) {
        rawBytes += chunk.byteLength;
        if (rawBytes > this.maxSnapshotBytes) throw new Error('Undo snapshot exceeds the device storage limit.');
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
      if (!rawBytes || !storedBytes) return null;
      return { file: name, codec, bytes: storedBytes, rawBytes };
    } catch {
      try { await compressorWriter?.abort?.(); } catch { /* The compressor may already be closed. */ }
      try { await drainPromise; } catch { /* A failed write is discarded below. */ }
      try { await fileWriter?.abort?.(); } catch { /* Some test/browser writers expose no abort. */ }
      try { await dir.removeEntry(name); } catch { /* A partial file is cleaned on the next load. */ }
      return null;
    }
  }

  async decodeSnapshotInWorker(file, ref) {
    let worker;
    try { worker = this.snapshotWorkerFactory?.(); }
    catch { return SNAPSHOT_WORKER_FALLBACK; }
    if (!worker) return SNAPSHOT_WORKER_FALLBACK;

    const id = `undo-snapshot-${Date.now()}-${++this.serial}`;
    return new Promise((resolve, reject) => {
      let settled = false;
      const finish = (callback, value) => {
        if (settled) return;
        settled = true;
        worker.onmessage = null;
        worker.onerror = null;
        worker.onmessageerror = null;
        try { worker.terminate?.(); } catch { /* The worker may already have stopped. */ }
        callback(value);
      };
      worker.onmessage = event => {
        const data = event.data || {};
        if (data.id !== id) return;
        if (data.error) {
          if (/cannot decompress saved Undo history|file stream is unavailable/i.test(data.error)) {
            finish(resolve, SNAPSHOT_WORKER_FALLBACK);
          } else finish(reject, new Error(data.error));
        } else finish(resolve, data.snapshot);
      };
      worker.onerror = () => finish(resolve, SNAPSHOT_WORKER_FALLBACK);
      worker.onmessageerror = () => finish(resolve, SNAPSHOT_WORKER_FALLBACK);
      try {
        // File/Blob is structured-cloned by reference; compressed bytes are read,
        // inflated and parsed inside the worker rather than copied onto the UI thread.
        worker.postMessage({ id, file, codec: ref.codec, rawBytes: ref.rawBytes });
      } catch { finish(resolve, SNAPSHOT_WORKER_FALLBACK); }
    });
  }

  async loadSnapshot(ref) {
    if (ref?.memory) return ref.memory;
    if (!isSnapshotReference(ref)) throw new Error('Undo snapshot reference is invalid.');
    const dir = await this.directory();
    if (!dir) throw new Error('Undo snapshot storage is unavailable.');
    const handle = await dir.getFileHandle(ref.file);
    const file = await handle.getFile();
    if (file.size !== ref.bytes) throw new Error('Undo snapshot file is incomplete.');

    let snapshot = await this.decodeSnapshotInWorker(file, ref);
    if (snapshot === SNAPSHOT_WORKER_FALLBACK) {
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (bytes.byteLength !== ref.bytes) throw new Error('Undo snapshot file is incomplete.');
      let jsonBytes = bytes;
      if (ref.codec === 'gzip') {
        if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot decompress saved Undo history.');
        jsonBytes = await transformBytes(bytes, DecompressionStream);
      }
      if (jsonBytes.byteLength !== ref.rawBytes) throw new Error('Undo snapshot content is incomplete.');
      snapshot = JSON.parse(new TextDecoder().decode(jsonBytes));
    }
    if (!snapshot || typeof snapshot !== 'object') throw new Error('Undo snapshot content is invalid.');
    return snapshot;
  }

  async removeSnapshot(ref) {
    if (!ref?.file) return;
    try { const dir = await this.directory(); await dir?.removeEntry(ref.file); }
    catch { /* Stale files are harmless and are swept during history initialization. */ }
  }

  recount() {
    this.totalBytes = 0;
    this.diskBytes = 0;
    this.memoryBytes = 0;
    for (const entry of this.entries) {
      this.totalBytes += entry.bytes || 0;
      for (const ref of [entry.before, entry.after]) {
        if (ref?.file) this.diskBytes += ref.bytes || 0;
        else if (ref?.memory) this.memoryBytes += ref.bytes || ref.rawBytes || 0;
      }
    }
  }

  emitChange() {
    this.recount();
    try {
      this.onChange?.({
        entries: this.entries.length,
        undo: Math.max(0, this.index + 1),
        redo: Math.max(0, this.entries.length - this.index - 1),
        totalBytes: this.totalBytes,
        diskBytes: this.diskBytes,
        memoryBytes: this.memoryBytes,
        persistent: this.persistent,
        canUndo: this.canUndo,
        canRedo: this.canRedo
      });
    } catch { /* History UI must never interrupt a modeling command. */ }
  }

  async prune() {
    this.recount();
    while (this.entries.length > this.maxEntries ||
      this.totalBytes > this.maxBytes || this.memoryBytes > this.maxMemoryBytes) {
      const old = this.entries.shift();
      if (!old) break;
      this.index--;
      await this.removeSnapshot(old.before);
      await this.removeSnapshot(old.after);
      this.recount();
    }
  }

  async persistManifest() {
    const dir = await this.directory();
    if (!dir) { this.persistent = false; return false; }
    const task = async () => {
      const entries = [];
      let index = -1;
      for (let i = 0; i < this.entries.length; i++) {
        const entry = this.entries[i];
        if (!isSnapshotReference(entry.before) || !isSnapshotReference(entry.after)) continue;
        entries.push({ label: entry.label, before: entry.before, after: entry.after, createdAt: entry.createdAt || null });
        if (i <= this.index) index++;
      }
      const payload = JSON.stringify({ schema: HISTORY_SCHEMA, entries, index, savedAt: Date.now() });
      const handle = await dir.getFileHandle(HISTORY_MANIFEST, { create: true });
      const writer = await handle.createWritable();
      await writer.write(payload);
      await writer.close();
      this.persistent = true;
      return true;
    };
    this.persistQueue = this.persistQueue.then(task, task);
    try { return await this.persistQueue; }
    catch {
      this.persistent = false;
      try { await dir.removeEntry(HISTORY_MANIFEST); } catch { /* A stale index must never be restored. */ }
      this.status?.('Undo history is available for this session but could not be saved for the next visit.');
      return false;
    }
  }

  async cleanOrphanFiles() {
    const dir = await this.directory();
    if (!dir?.entries) return;
    const keep = new Set();
    for (const entry of this.entries) {
      if (entry.before?.file) keep.add(entry.before.file);
      if (entry.after?.file) keep.add(entry.after.file);
    }
    try {
      for await (const [name] of dir.entries()) {
        if (name.startsWith('snapshot-') && name.endsWith('.bin') && !keep.has(name)) {
          await dir.removeEntry(name);
        }
      }
    } catch { /* Cleanup is best-effort; referenced history remains intact. */ }
  }

  async initialize() {
    if (this.ready) return this.entries.length;
    const dir = await this.directory();
    if (!dir) {
      this.ready = true;
      this.emitChange();
      return 0;
    }

    try {
      const handle = await dir.getFileHandle(HISTORY_MANIFEST);
      const manifest = JSON.parse(await (await handle.getFile()).text());
      if (manifest?.schema !== HISTORY_SCHEMA || !Array.isArray(manifest.entries) ||
        !Number.isInteger(manifest.index) || manifest.index < -1 || manifest.index >= manifest.entries.length) {
        throw new Error('Unsupported Undo history manifest.');
      }
      let restoredIndex = -1;
      for (let i = 0; i < manifest.entries.length; i++) {
        const item = manifest.entries[i];
        if (!item || typeof item.label !== 'string' || !isSnapshotReference(item.before) || !isSnapshotReference(item.after) ||
          item.before.rawBytes > this.maxSnapshotBytes || item.after.rawBytes > this.maxSnapshotBytes) {
          throw new Error('Undo history contains an invalid snapshot pair.');
        }
        const beforeHandle = await dir.getFileHandle(item.before.file);
        const afterHandle = await dir.getFileHandle(item.after.file);
        const [beforeFile, afterFile] = await Promise.all([beforeHandle.getFile(), afterHandle.getFile()]);
        if (beforeFile.size !== item.before.bytes || afterFile.size !== item.after.bytes) {
          throw new Error('Undo history contains a missing or incomplete snapshot pair.');
        }
        this.entries.push({
          label: item.label.slice(0, 120), before: item.before, after: item.after,
          bytes: item.before.bytes + item.after.bytes,
          createdAt: Number.isFinite(item.createdAt) ? item.createdAt : null
        });
        if (i <= manifest.index) restoredIndex++;
      }
      this.index = restoredIndex;
      this.persistent = this.entries.length > 0;
      this.serial = Date.now() % 1000000;
      await this.prune();
      await this.cleanOrphanFiles();
      if (this.entries.length) await this.persistManifest();
      else { try { await dir.removeEntry(HISTORY_MANIFEST); } catch { /* Empty history needs no manifest. */ } }
    } catch {
      this.entries = [];
      this.index = -1;
      this.persistent = false;
      try { await dir.removeEntry(HISTORY_MANIFEST); } catch { /* A missing manifest is already clean. */ }
      await this.cleanOrphanFiles();
    }
    this.ready = true;
    this.emitChange();
    return this.entries.length;
  }

  async record(label, before, after) {
    const beforeRef = await this.saveSnapshot(before);
    const afterRef = await this.saveSnapshot(after);
    if (!beforeRef || !afterRef) {
      await this.removeSnapshot(beforeRef);
      await this.removeSnapshot(afterRef);
      await this.clear();
      this.status?.('Undo history cleared · this change exceeded the device storage limit and was not added to Undo.');
      this.emitChange();
      return false;
    }

    const stale = this.entries.splice(this.index + 1);
    for (const entry of stale) {
      await this.removeSnapshot(entry.before);
      await this.removeSnapshot(entry.after);
    }
    const entry = {
      label: String(label || 'Change').slice(0, 120),
      before: beforeRef,
      after: afterRef,
      bytes: beforeRef.bytes + afterRef.bytes,
      createdAt: Date.now()
    };
    this.entries.push(entry);
    this.index = this.entries.length - 1;
    await this.prune();
    const kept = this.entries.includes(entry);
    await this.persistManifest();
    await this.cleanOrphanFiles();
    this.emitChange();
    if (!kept) this.status?.('Undo history limit reached · this change remains, but its Undo step could not be retained.');
    return kept;
  }

  getTimeline() {
    return {
      index: this.index,
      entries: this.entries.map((entry, index) => ({
        index,
        label: entry.label,
        createdAt: entry.createdAt || null,
        current: index === this.index,
        direction: index < this.index ? 'undo' : index > this.index ? 'redo' : 'current'
      }))
    };
  }

  async jumpTo(targetIndex, { statusMessage = null } = {}) {
    if (!Number.isInteger(targetIndex) || targetIndex < -1 || targetIndex >= this.entries.length ||
      targetIndex === this.index || this.restoring || !this.entries.length) return false;
    this.restoring = true;
    try {
      const snapshotRef = targetIndex === -1
        ? this.entries[0].before
        : this.entries[targetIndex].after;
      const snapshot = await this.loadSnapshot(snapshotRef);
      await this.onRestore?.(snapshot);
      this.index = targetIndex;
      await this.persistManifest();
      const label = targetIndex === -1 ? 'earliest saved state' : this.entries[targetIndex].label;
      this.status?.(statusMessage || `History restored · ${label}`);
      return true;
    } finally {
      this.restoring = false;
      this.emitChange();
    }
  }

  async undo() {
    if (!this.canUndo) return false;
    const label = this.entries[this.index].label;
    return this.jumpTo(this.index - 1, { statusMessage: `Undo: ${label}` });
  }

  async redo() {
    if (!this.canRedo) return false;
    const label = this.entries[this.index + 1].label;
    return this.jumpTo(this.index + 1, { statusMessage: `Redo: ${label}` });
  }

  async clear() {
    try { await this.persistQueue; } catch { /* A failed prior write must not re-create history after clear. */ }
    const entries = this.entries.splice(0);
    this.index = -1;
    this.recount();
    await Promise.all(entries.flatMap(entry => [this.removeSnapshot(entry.before), this.removeSnapshot(entry.after)]));
    const dir = await this.directory();
    try { await dir?.removeEntry(HISTORY_MANIFEST); } catch { /* No manifest is already a clean state. */ }
    this.persistent = false;
    this.status?.('Undo history cleared');
    this.emitChange();
    return entries.length;
  }

  get canUndo() { return this.index >= 0; }
  get canRedo() { return this.index + 1 < this.entries.length; }
}
