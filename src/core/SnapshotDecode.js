/**
 * Decodes a saved scene snapshot inside a Worker. The File stream is inflated
 * and UTF-8 decoded incrementally; only JSON.parse requires the completed text.
 */
export async function decodeSnapshotFile(file, { codec = 'json', rawBytes = null } = {}) {
  if (!file || typeof file.stream !== 'function') throw new TypeError('Undo snapshot file stream is unavailable.');
  if (codec !== 'json' && codec !== 'gzip') throw new Error('Undo snapshot codec is unsupported.');

  let stream = file.stream();
  if (codec === 'gzip') {
    if (typeof DecompressionStream !== 'function') throw new Error('This browser cannot decompress saved Undo history.');
    stream = stream.pipeThrough(new DecompressionStream('gzip'));
  }

  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let jsonText = '';
  let decodedBytes = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      decodedBytes += value.byteLength;
      if (Number.isSafeInteger(rawBytes) && decodedBytes > rawBytes) {
        throw new Error('Undo snapshot content exceeds its recorded size.');
      }
      jsonText += decoder.decode(value, { stream: true });
    }
    jsonText += decoder.decode();
  } catch (error) {
    try { await reader.cancel(error); } catch { /* A failed or closed stream may not be cancellable. */ }
    throw error;
  } finally {
    try { reader.releaseLock(); } catch { /* Stream already closed. */ }
  }
  if (Number.isSafeInteger(rawBytes) && decodedBytes !== rawBytes) {
    throw new Error('Undo snapshot content is incomplete.');
  }

  const snapshot = JSON.parse(jsonText);
  if (!snapshot || typeof snapshot !== 'object') throw new Error('Undo snapshot content is invalid.');
  return snapshot;
}
