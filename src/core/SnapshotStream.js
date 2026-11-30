const encoder = new TextEncoder();

export function yieldToMainThread() {
  return new Promise(resolve => setTimeout(resolve, 0));
}

/**
 * Incrementally encodes a plain JSON snapshot. It avoids one large JSON.stringify
 * call and periodically yields so large mesh snapshots do not monopolize the UI.
 * Snapshot payloads are plain objects/arrays containing JSON-compatible values.
 */
export async function* snapshotJsonChunks(value, {
  chunkBytes = 64 * 1024,
  yieldEvery = 2048,
  yieldControl = yieldToMainThread
} = {}) {
  if (value === undefined || typeof value === 'function' || typeof value === 'symbol') {
    throw new TypeError('Snapshot is not JSON serializable.');
  }
  const maxChunkChars = Math.max(1024, Number(chunkBytes) || 64 * 1024);
  const workLimit = Math.max(64, Number(yieldEvery) || 2048);
  const stack = [{ type: 'value', value, arrayValue: false }];
  const seen = new WeakSet();
  let buffer = '';
  let work = 0;

  const append = text => { buffer += text; };
  const flush = () => {
    if (!buffer) return null;
    const chunk = encoder.encode(buffer);
    buffer = '';
    return chunk;
  };

  while (stack.length) {
    const frame = stack.pop();
    if (frame.type === 'raw') append(frame.value);
    else if (frame.type === 'array') {
      if (frame.index >= frame.value.length) {
        append(']');
        seen.delete(frame.value);
      } else {
        if (frame.index > 0) append(',');
        const item = frame.value[frame.index++];
        stack.push(frame);
        stack.push({ type: 'value', value: item, arrayValue: true });
      }
    } else if (frame.type === 'object') {
      while (frame.index < frame.keys.length) {
        const candidate = frame.value[frame.keys[frame.index]];
        if (candidate !== undefined && typeof candidate !== 'function' && typeof candidate !== 'symbol') break;
        frame.index++;
      }
      if (frame.index >= frame.keys.length) {
        append('}');
        seen.delete(frame.value);
      } else {
        if (frame.emitted) append(',');
        const key = frame.keys[frame.index++];
        frame.emitted = true;
        stack.push(frame);
        stack.push({ type: 'value', value: frame.value[key], arrayValue: false });
        stack.push({ type: 'raw', value: ':' });
        stack.push({ type: 'raw', value: JSON.stringify(key) });
      }
    } else {
      const item = frame.value;
      if (item === null || typeof item !== 'object') {
        const encoded = JSON.stringify(item);
        append(encoded === undefined ? (frame.arrayValue ? 'null' : '') : encoded);
      } else {
        if (seen.has(item)) throw new TypeError('Snapshot contains a circular or repeated object reference.');
        seen.add(item);
        if (Array.isArray(item)) {
          append('[');
          stack.push({ type: 'array', value: item, index: 0 });
        } else {
          append('{');
          stack.push({ type: 'object', value: item, keys: Object.keys(item), index: 0, emitted: false });
        }
      }
    }

    work++;
    if (buffer.length >= maxChunkChars || work >= workLimit) {
      const chunk = flush();
      if (chunk) yield chunk;
      if (work >= workLimit) {
        work = 0;
        await yieldControl();
      }
    }
  }
  const finalChunk = flush();
  if (finalChunk) yield finalChunk;
}
