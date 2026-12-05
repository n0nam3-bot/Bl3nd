import { packUVIslands } from './UVMapping.js';

const finite = value => Number.isFinite(Number(value));
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/** Normalize source triangle IDs used to keep UV islands fixed during packing. */
export function normalizeUVPinnedTriangles(value, triangleCount, maxTriangles = 25000) {
  const count = Math.floor(Number(triangleCount));
  if ((!Array.isArray(value) && !ArrayBuffer.isView(value)) || !Number.isInteger(count) || count < 0 || count > maxTriangles) return [];
  const result = new Set();
  for (const item of value) {
    const triangle = Number(item);
    if (Number.isInteger(triangle) && triangle >= 0 && triangle < count) result.add(triangle);
  }
  return [...result].sort((a, b) => a - b);
}

/** Resolve whole islands pinned by their source triangle IDs. */
export function getPinnedUVIslandIds(islands, pinnedTriangles) {
  const pinned = new Set((Array.isArray(pinnedTriangles) ? pinnedTriangles : [])
    .map(Number).filter(value => Number.isInteger(value) && value >= 0));
  const result = new Set();
  for (const island of Array.isArray(islands) ? islands : []) {
    if (Array.isArray(island?.triangleIndices) && island.triangleIndices.some(triangle => pinned.has(Number(triangle)))) {
      result.add(island.id);
    }
  }
  return result;
}

/** Add or remove every source triangle in one selected island from the pin set. */
export function updateUVPinnedTriangles(existing, island, pinned, triangleCount) {
  if (!Array.isArray(island?.triangleIndices) || !Number.isInteger(Number(triangleCount)) || Number(triangleCount) < 0) return null;
  const current = new Set(normalizeUVPinnedTriangles(existing, Number(triangleCount)));
  const requested = island.triangleIndices.map(Number);
  if (!requested.length || requested.some(value => !Number.isInteger(value) || value < 0 || value >= Number(triangleCount))) return null;
  for (const triangle of requested) {
    if (pinned) current.add(triangle);
    else current.delete(triangle);
  }
  return [...current].sort((a, b) => a - b);
}

function validIsland(island, cornerCount) {
  if (!island || !Number.isInteger(Number(island.id)) || !Array.isArray(island.cornerIndices) || !island.cornerIndices.length) return false;
  const bounds = ['minU', 'maxU', 'minV', 'maxV'].map(key => Number(island[key]));
  if (bounds.some(value => !Number.isFinite(value)) || bounds[1] < bounds[0] || bounds[3] < bounds[2]) return false;
  return island.cornerIndices.every(corner => Number.isInteger(corner) && corner >= 0 && corner < cornerCount);
}

function intersects(a, b, epsilon = 1e-9) {
  return a.x < b.x + b.w - epsilon && a.x + a.w > b.x + epsilon
    && a.y < b.y + b.h - epsilon && a.y + a.h > b.y + epsilon;
}

function splitFreeRectangles(freeRectangles, used) {
  const result = [];
  for (const free of freeRectangles) {
    if (!intersects(free, used)) {
      result.push(free);
      continue;
    }
    if (used.x > free.x + 1e-9) {
      result.push({ x: free.x, y: free.y, w: used.x - free.x, h: free.h });
    }
    if (used.x + used.w < free.x + free.w - 1e-9) {
      result.push({ x: used.x + used.w, y: free.y, w: free.x + free.w - (used.x + used.w), h: free.h });
    }
    if (used.y > free.y + 1e-9) {
      result.push({ x: free.x, y: free.y, w: free.w, h: used.y - free.y });
    }
    if (used.y + used.h < free.y + free.h - 1e-9) {
      result.push({ x: free.x, y: used.y + used.h, w: free.w, h: free.y + free.h - (used.y + used.h) });
    }
  }
  const nonEmpty = result.filter(rect => rect.w > 1e-8 && rect.h > 1e-8);
  const pruned = [];
  for (let index = 0; index < nonEmpty.length; index++) {
    const candidate = nonEmpty[index];
    let contained = false;
    for (let other = 0; other < nonEmpty.length; other++) {
      if (index === other) continue;
      const rect = nonEmpty[other];
      if (candidate.x >= rect.x - 1e-9 && candidate.y >= rect.y - 1e-9
        && candidate.x + candidate.w <= rect.x + rect.w + 1e-9
        && candidate.y + candidate.h <= rect.y + rect.h + 1e-9) {
        contained = true;
        break;
      }
    }
    if (!contained) pruned.push(candidate);
  }
  return pruned;
}

function placeRect(freeRectangles, width, height) {
  let best = null;
  for (let index = 0; index < freeRectangles.length; index++) {
    const free = freeRectangles[index];
    for (const rotated of [false, true]) {
      const w = rotated ? height : width;
      const h = rotated ? width : height;
      if (w > free.w + 1e-9 || h > free.h + 1e-9) continue;
      const leftoverW = free.w - w, leftoverH = free.h - h;
      const shortSide = Math.min(leftoverW, leftoverH);
      const longSide = Math.max(leftoverW, leftoverH);
      const score = [shortSide, longSide, free.y, free.x, rotated ? 1 : 0];
      if (!best || score.some((value, i) => value < best.score[i] - 1e-9
        && score.slice(0, i).every((prior, j) => Math.abs(prior - best.score[j]) <= 1e-9))) {
        best = { x: free.x, y: free.y, w, h, rotated, score };
      }
    }
  }
  return best;
}

/**
 * Repack unpinned islands while leaving every pinned island's corner UVs exactly
 * where they are. Pinned islands reserve their padded bounds; if those bounds
 * already overlap or leave the 0–1 tile, the operation rejects without mutation.
 */
export function packUVIslandsWithPins(cornerUVs, islands, pinnedTriangles, {
  padding = 0.018,
  maxIslands = 4096,
  maxTriangles = 25000
} = {}) {
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 2 !== 0 || !Array.isArray(islands) || !islands.length || islands.length > maxIslands) return null;
  const corners = new Float32Array(cornerUVs.length);
  for (let index = 0; index < cornerUVs.length; index++) {
    const value = Number(cornerUVs[index]);
    if (!Number.isFinite(value) || Math.abs(value) > 16) return null;
    corners[index] = value;
  }
  if (islands.some(island => !validIsland(island, corners.length / 2))) return null;

  const safePadding = clamp(finite(padding) ? Number(padding) : 0.018, 0.002, 0.08);
  const pinned = new Set(normalizeUVPinnedTriangles(pinnedTriangles, maxTriangles, maxTriangles));
  if (!pinned.size) return packUVIslands(corners, islands, { padding: safePadding, maxIslands });

  const pinnedIds = getPinnedUVIslandIds(islands, [...pinned]);
  if (!pinnedIds.size) return packUVIslands(corners, islands, { padding: safePadding, maxIslands });
  const fixedIslands = islands.filter(island => pinnedIds.has(island.id));
  const movableIslands = islands.filter(island => !pinnedIds.has(island.id));
  const obstacles = fixedIslands.map(island => {
    const minU = Number(island.minU), minV = Number(island.minV);
    const maxU = Number(island.maxU), maxV = Number(island.maxV);
    const x = Math.max(0, minU - safePadding);
    const y = Math.max(0, minV - safePadding);
    const right = Math.min(1, maxU + safePadding);
    const bottom = Math.min(1, maxV + safePadding);
    return { x, y, w: right - x, h: bottom - y, minU, minV, maxU, maxV };
  });
  if (obstacles.some(rect => ![rect.x, rect.y, rect.w, rect.h, rect.minU, rect.minV, rect.maxU, rect.maxV].every(Number.isFinite)
    || rect.minU < -1e-8 || rect.minV < -1e-8 || rect.maxU > 1 + 1e-8 || rect.maxV > 1 + 1e-8
    || rect.w <= 0 || rect.h <= 0)) return null;
  for (let first = 0; first < obstacles.length; first++) {
    for (let second = first + 1; second < obstacles.length; second++) {
      if (intersects(obstacles[first], obstacles[second])) return null;
    }
  }
  if (!movableIslands.length) return corners;

  const items = movableIslands.map(island => ({
    island,
    width: Math.max(0.0005, island.maxU - island.minU),
    height: Math.max(0.0005, island.maxV - island.minV)
  })).sort((a, b) => Math.max(b.width, b.height) - Math.max(a.width, a.height)
    || b.width * b.height - a.width * a.height || a.island.id - b.island.id);

  const attempt = scale => {
    let free = [{ x: 0, y: 0, w: 1, h: 1 }];
    for (const obstacle of obstacles) free = splitFreeRectangles(free, obstacle);
    const placements = new Map();
    for (const item of items) {
      const innerWidth = Math.max(0.0005, item.width * scale);
      const innerHeight = Math.max(0.0005, item.height * scale);
      const placed = placeRect(free, innerWidth + safePadding * 2, innerHeight + safePadding * 2);
      if (!placed) return null;
      placements.set(item.island.id, {
        x: placed.x + safePadding,
        y: placed.y + safePadding,
        rotated: placed.rotated
      });
      free = splitFreeRectangles(free, placed);
    }
    return placements;
  };

  let low = 0, high = 4, best = null;
  for (let iteration = 0; iteration < 28; iteration++) {
    const middle = (low + high) * 0.5;
    const placement = attempt(middle);
    if (placement) { low = middle; best = placement; }
    else high = middle;
  }
  if (!best) return null;

  const output = new Float32Array(corners);
  for (const item of items) {
    const island = item.island;
    const placement = best.get(island.id);
    if (!placement) return null;
    for (const corner of island.cornerIndices) {
      const u = corners[corner * 2], v = corners[corner * 2 + 1];
      let localU = u - island.minU, localV = v - island.minV;
      if (placement.rotated) [localU, localV] = [localV, item.width - localU];
      output[corner * 2] = placement.x + localU * low;
      output[corner * 2 + 1] = placement.y + localV * low;
    }
  }
  return output.every(Number.isFinite) ? output : null;
}
