export const MAX_UV_VERTEX_PINS = 512;

/** Normalize chart-local UV corner pins against the source indexed mesh topology. */
export function normalizeUVVertexPins(value, cornerCount, vertexCount, maxPins = MAX_UV_VERTEX_PINS) {
  const corners = Math.floor(Number(cornerCount));
  const vertices = Math.floor(Number(vertexCount));
  const limit = Math.min(MAX_UV_VERTEX_PINS, Math.max(0, Math.floor(Number(maxPins) || MAX_UV_VERTEX_PINS)));
  if (!Array.isArray(value) || !Number.isInteger(corners) || corners < 3 || corners > 75000
    || !Number.isInteger(vertices) || vertices < 3 || vertices > 25000) return [];
  const byCorner = new Map();
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const cornerIndex = Number(item.cornerIndex);
    const vertex = Number(item.vertex);
    const u = Number(item.u), v = Number(item.v);
    if (!Number.isInteger(cornerIndex) || cornerIndex < 0 || cornerIndex >= corners
      || !Number.isInteger(vertex) || vertex < 0 || vertex >= vertices
      || !Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) > 16 || Math.abs(v) > 16) continue;
    if (!byCorner.has(cornerIndex)) byCorner.set(cornerIndex, { cornerIndex, vertex, u, v });
    if (byCorner.size >= limit) break;
  }
  return [...byCorner.values()].sort((a, b) => a.cornerIndex - b.cornerIndex);
}

/** Add, replace or remove one chart-local pinned corner. */
export function updateUVVertexPins(existing, pin, pinned, cornerCount, vertexCount) {
  if (!pin || typeof pin !== 'object') return null;
  const current = normalizeUVVertexPins(existing, cornerCount, vertexCount);
  const cornerIndex = Number(pin.cornerIndex);
  if (!Number.isInteger(cornerIndex) || cornerIndex < 0 || cornerIndex >= Number(cornerCount)) return null;
  const next = new Map(current.map(item => [item.cornerIndex, item]));
  if (pinned) {
    const normalized = normalizeUVVertexPins([pin], cornerCount, vertexCount);
    if (normalized.length !== 1) return null;
    next.set(cornerIndex, normalized[0]);
  } else next.delete(cornerIndex);
  if (next.size > MAX_UV_VERTEX_PINS) return null;
  return [...next.values()].sort((a, b) => a.cornerIndex - b.cornerIndex);
}

/** Source triangles containing pinned UV corners; used to reserve anchored charts. */
export function getUVVertexPinTriangleIndices(pins) {
  return [...new Set((Array.isArray(pins) ? pins : [])
    .map(pin => Math.floor(Number(pin?.cornerIndex) / 3))
    .filter(value => Number.isInteger(value) && value >= 0))].sort((a, b) => a - b);
}
