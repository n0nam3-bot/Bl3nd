const finite = value => Number.isFinite(Number(value));
const quantize = value => Math.round(Number(value) * 1e6);

function endpointKey(position, uv) {
  if (!position || !uv || !position.every(finite) || !uv.every(finite)) return null;
  return `${position.map(quantize).join(',')}|${uv.map(quantize).join(',')}`;
}

function edgeKey(first, second) {
  return first < second ? `${first}~${second}` : `${second}~${first}`;
}

/**
 * Validate a UV chart and return only its true boundary edges. A chart-local
 * edge incidence of two is an internal triangle edge; one is a boundary edge.
 * Position plus UV identity keeps split UV seams separate and welded internal
 * triangulation edges joined. The input arrays are never mutated.
 */
export function getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles = 25000 } = {}) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array;
  const indices = index?.array || index;
  const maximum = Number(maxTriangles);
  if ((!Array.isArray(cornerUVs) && !ArrayBuffer.isView(cornerUVs)) || cornerUVs.length < 6
    || cornerUVs.length % 2 !== 0 || !positions || position.itemSize !== 3
    || positions.length % 3 !== 0 || !indices || indices.length % 3 !== 0
    || cornerUVs.length !== indices.length * 2
    || !Array.isArray(island?.triangleIndices) || !island.triangleIndices.length
    || !Number.isInteger(maximum) || maximum < 1 || island.triangleIndices.length > maximum
    || !Array.isArray(island?.cornerIndices) || !island.cornerIndices.length) return null;

  const cornerCount = indices.length;
  const triangleSet = new Set(island.triangleIndices);
  if (triangleSet.size !== island.triangleIndices.length
    || island.triangleIndices.some(triangle => !Number.isInteger(triangle) || triangle < 0 || triangle >= cornerCount / 3)) return null;
  const expectedCorners = new Set(island.triangleIndices.flatMap(triangle => [triangle * 3, triangle * 3 + 1, triangle * 3 + 2]));
  const suppliedCorners = new Set(island.cornerIndices);
  if (suppliedCorners.size !== island.cornerIndices.length || suppliedCorners.size !== expectedCorners.size
    || [...expectedCorners].some(corner => !suppliedCorners.has(corner))) return null;
  const bounds = [island.minU, island.maxU, island.minV, island.maxV].map(Number);
  if (bounds.some(value => !Number.isFinite(value)) || bounds[1] < bounds[0] || bounds[3] < bounds[2]) return null;

  const edges = new Map();
  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const vertices = [0, 1, 2].map(offset => Number(indices[base + offset]));
    if (vertices.some(vertex => !Number.isInteger(vertex) || vertex < 0 || vertex >= positions.length / 3)) return null;
    const keys = vertices.map((vertex, corner) => {
      const p = [positions[vertex * 3], positions[vertex * 3 + 1], positions[vertex * 3 + 2]];
      const uv = [Number(cornerUVs[(base + corner) * 2]), Number(cornerUVs[(base + corner) * 2 + 1])];
      if (uv.some(value => !Number.isFinite(value) || Math.abs(value) > 16)) return null;
      return endpointKey(p, uv);
    });
    if (keys.some(key => key === null)) return null;
    for (let edge = 0; edge < 3; edge++) {
      const next = (edge + 1) % 3;
      const key = edgeKey(keys[edge], keys[next]);
      const record = edges.get(key);
      if (record) record.count++;
      else {
        const firstCorner = base + edge, secondCorner = base + next;
        const firstU = Number(cornerUVs[firstCorner * 2]);
        const firstV = Number(cornerUVs[firstCorner * 2 + 1]);
        const secondU = Number(cornerUVs[secondCorner * 2]);
        const secondV = Number(cornerUVs[secondCorner * 2 + 1]);
        const du = secondU - firstU, dv = secondV - firstV;
        edges.set(key, {
          count: 1,
          firstCorner,
          secondCorner,
          firstKey: keys[edge],
          secondKey: keys[next],
          firstU,
          firstV,
          secondU,
          secondV,
          du,
          dv,
          lengthSquared: du * du + dv * dv
        });
      }
    }
  }

  const boundary = [];
  for (const edge of edges.values()) {
    if (edge.count > 2) return null;
    if (edge.count !== 1) continue;
    if (!Number.isFinite(edge.lengthSquared) || edge.lengthSquared <= 1e-14) continue;
    boundary.push(edge);
  }
  return boundary.length ? boundary : null;
}

/** Find the closest true chart-boundary edge to a 0–1 UV point. */
export function findUVIslandBoundaryEdgeAtPoint(cornerUVs, geometry, island, point, {
  tileSize = 176,
  radius = 12,
  maxTriangles = 25000
} = {}) {
  const u = Number(point?.u), v = Number(point?.v);
  const size = Number(tileSize), limit = Number(radius);
  if (![u, v, size, limit].every(Number.isFinite) || size <= 0 || limit < 0) return null;
  const edges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  if (!edges) return null;
  const limitSquared = limit * limit;
  let best = null;
  for (const edge of edges) {
    const ax = edge.firstU * size, ay = edge.firstV * size;
    const bx = edge.secondU * size, by = edge.secondV * size;
    const px = u * size, py = v * size;
    const dx = bx - ax, dy = by - ay;
    const lengthSquared = dx * dx + dy * dy;
    const t = lengthSquared > 1e-12
      ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lengthSquared))
      : 0;
    const closestX = ax + dx * t, closestY = ay + dy * t;
    const offsetX = px - closestX, offsetY = py - closestY;
    const distanceSquared = offsetX * offsetX + offsetY * offsetY;
    if (distanceSquared > limitSquared || (best && distanceSquared >= best.distanceSquared)) continue;
    best = {
      firstCorner: edge.firstCorner,
      secondCorner: edge.secondCorner,
      distancePixels: Math.sqrt(distanceSquared),
      distanceSquared
    };
  }
  return best;
}

/**
 * Rotate one UV chart so a selected true boundary edge is horizontal. When no
 * edge is supplied, use the longest actual boundary edge for the legacy action.
 * The chart rotates rigidly around its bounds center; scale and shape are fixed.
 */
export function alignUVIslandToBoundaryEdge(cornerUVs, geometry, island, boundaryEdgeCorners = null, { maxTriangles = 25000 } = {}) {
  const edges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  if (!edges) return null;
  let selected = null;
  if (boundaryEdgeCorners === null) {
    for (const edge of edges) {
      if (!selected || edge.lengthSquared > selected.lengthSquared + 1e-12) selected = edge;
    }
  } else {
    if (!Array.isArray(boundaryEdgeCorners) || boundaryEdgeCorners.length !== 2
      || !boundaryEdgeCorners.every(Number.isInteger) || boundaryEdgeCorners[0] === boundaryEdgeCorners[1]) return null;
    selected = edges.find(edge =>
      (edge.firstCorner === boundaryEdgeCorners[0] && edge.secondCorner === boundaryEdgeCorners[1])
      || (edge.firstCorner === boundaryEdgeCorners[1] && edge.secondCorner === boundaryEdgeCorners[0])
    ) || null;
  }
  if (!selected) return null;

  const centerU = (Number(island.minU) + Number(island.maxU)) * 0.5;
  const centerV = (Number(island.minV) + Number(island.maxV)) * 0.5;
  if (!Number.isFinite(centerU) || !Number.isFinite(centerV)) return null;
  const angle = -Math.atan2(selected.dv, selected.du);
  if (!Number.isFinite(angle)) return null;
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  const output = new Float32Array(cornerUVs);
  for (const corner of island.cornerIndices) {
    const u = Number(cornerUVs[corner * 2]) - centerU;
    const v = Number(cornerUVs[corner * 2 + 1]) - centerV;
    const nextU = centerU + cosine * u - sine * v;
    const nextV = centerV + sine * u + cosine * v;
    if (!Number.isFinite(nextU) || !Number.isFinite(nextV) || Math.abs(nextU) > 16 || Math.abs(nextV) > 16) return null;
    output[corner * 2] = nextU;
    output[corner * 2 + 1] = nextV;
  }
  return {
    cornerUVs: output,
    rotationDegrees: angle * 180 / Math.PI,
    edgeLength: Math.sqrt(selected.lengthSquared),
    boundaryEdgeCorners: [selected.firstCorner, selected.secondCorner]
  };
}

export function alignUVIslandToLongestBoundary(cornerUVs, geometry, island, options = {}) {
  return alignUVIslandToBoundaryEdge(cornerUVs, geometry, island, null, options);
}


/**
 * Straighten one or more disjoint open chains of true UV chart-boundary edges.
 * Each chain is constrained to its endpoint segment using original arc-length
 * proportions. Other boundary vertices stay fixed; interior UV vertices receive
 * one shared bounded weighted-harmonic relaxation. Closed/branched components,
 * one-edge fragments and candidates that flip/collapse a triangle are rejected.
 * Mesh topology is never changed.
 */
export function straightenUVIslandBoundaryChains(cornerUVs, geometry, island, selectedEdges, {
  maxTriangles = 12000,
  maxNodes = 36000,
  iterations = 96,
  minimumAreaRatio = 0.002,
  pinnedCornerIndices = []
} = {}) {
  const boundaryEdges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array;
  const indices = index?.array || index;
  const triangleLimit = Number(maxTriangles);
  const nodeLimit = Number(maxNodes);
  const iterationLimit = Number(iterations);
  const areaRatio = Number(minimumAreaRatio);
  if (!boundaryEdges || !positions || !indices || !Number.isInteger(triangleLimit) || triangleLimit < 1
    || !Number.isInteger(nodeLimit) || nodeLimit < 3 || !Number.isInteger(iterationLimit) || iterationLimit < 1
    || !Number.isFinite(areaRatio) || areaRatio <= 0 || areaRatio > 0.25
    || !Array.isArray(selectedEdges) || selectedEdges.length < 2 || selectedEdges.length > boundaryEdges.length
    || !Array.isArray(pinnedCornerIndices) || pinnedCornerIndices.length > 512) return null;
  const pinnedCornerSet = new Set();
  for (const corner of pinnedCornerIndices) {
    if (!Number.isInteger(corner) || corner < 0 || corner >= cornerUVs.length / 2 || pinnedCornerSet.has(corner)) return null;
    pinnedCornerSet.add(corner);
  }

  const boundaryByCorners = new Map();
  for (const edge of boundaryEdges) {
    const key = edge.firstCorner < edge.secondCorner
      ? `${edge.firstCorner}:${edge.secondCorner}` : `${edge.secondCorner}:${edge.firstCorner}`;
    boundaryByCorners.set(key, edge);
  }
  const selected = [];
  const selectedKeys = new Set();
  for (const pair of selectedEdges) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isInteger) || pair[0] === pair[1]) return null;
    const key = pair[0] < pair[1] ? `${pair[0]}:${pair[1]}` : `${pair[1]}:${pair[0]}`;
    const edge = boundaryByCorners.get(key);
    if (!edge || selectedKeys.has(key)) return null;
    selectedKeys.add(key);
    selected.push(edge);
  }

  const nodeByKey = new Map();
  const nodes = [];
  const cornerNode = new Map();
  const getNode = (vertex, cornerIndex) => {
    const p = [Number(positions[vertex * 3]), Number(positions[vertex * 3 + 1]), Number(positions[vertex * 3 + 2])];
    const uv = [Number(cornerUVs[cornerIndex * 2]), Number(cornerUVs[cornerIndex * 2 + 1])];
    const key = endpointKey(p, uv);
    if (!key) return -1;
    let node = nodeByKey.get(key);
    if (!node) {
      if (nodes.length >= nodeLimit) return -1;
      node = { key, index: nodes.length, u: uv[0], v: uv[1], corners: [], neighbors: new Set(), boundary: false, fixed: false, pinned: false };
      nodeByKey.set(key, node);
      nodes.push(node);
    }
    if (pinnedCornerSet.has(cornerIndex)) node.pinned = true;
    node.corners.push(cornerIndex);
    cornerNode.set(cornerIndex, node.key);
    return node.index;
  };

  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const vertexIds = [0, 1, 2].map(offset => Number(indices[base + offset]));
    if (vertexIds.some(vertex => !Number.isInteger(vertex) || vertex < 0 || vertex >= positions.length / 3)) return null;
    const nodeIds = vertexIds.map((vertex, offset) => getNode(vertex, base + offset));
    if (nodeIds.some(node => node < 0)) return null;
    for (let edge = 0; edge < 3; edge++) {
      const first = nodes[nodeIds[edge]], second = nodes[nodeIds[(edge + 1) % 3]];
      if (!first || !second || first === second) return null;
      first.neighbors.add(nodeIds[(edge + 1) % 3]);
      second.neighbors.add(nodeIds[edge]);
    }
  }
  if (!nodes.length || cornerNode.size !== island.cornerIndices.length) return null;

  const nodeIndexByKey = new Map(nodes.map((node, index) => [node.key, index]));
  for (const edge of boundaryEdges) {
    const first = nodeIndexByKey.get(edge.firstKey), second = nodeIndexByKey.get(edge.secondKey);
    if (first === undefined || second === undefined) return null;
    nodes[first].boundary = true;
    nodes[second].boundary = true;
  }

  // Split the selected edge graph into independent components. Every component
  // must be an open, non-branching path with its own stable pair of endpoints.
  const chainAdjacency = new Map();
  const chainEdgeKeys = new Set();
  for (const edge of selected) {
    const first = edge.firstKey, second = edge.secondKey;
    const key = first < second ? `${first}~${second}` : `${second}~${first}`;
    if (chainEdgeKeys.has(key)) return null;
    chainEdgeKeys.add(key);
    if (!chainAdjacency.has(first)) chainAdjacency.set(first, new Set());
    if (!chainAdjacency.has(second)) chainAdjacency.set(second, new Set());
    chainAdjacency.get(first).add(second);
    chainAdjacency.get(second).add(first);
  }

  const components = [];
  const unseen = new Set(chainAdjacency.keys());
  while (unseen.size) {
    const seed = [...unseen].sort()[0];
    const stack = [seed];
    const componentNodes = new Set();
    while (stack.length) {
      const key = stack.pop();
      if (componentNodes.has(key)) continue;
      componentNodes.add(key);
      unseen.delete(key);
      for (const next of chainAdjacency.get(key) || []) if (!componentNodes.has(next)) stack.push(next);
    }
    const componentEdges = selected.filter(edge => componentNodes.has(edge.firstKey) && componentNodes.has(edge.secondKey));
    if (componentEdges.length < 2) return null;
    const endpoints = [...componentNodes].filter(key => chainAdjacency.get(key)?.size === 1).sort();
    if (endpoints.length !== 2 || [...componentNodes].some(key => {
      const degree = chainAdjacency.get(key)?.size || 0;
      return degree < 1 || degree > 2;
    })) return null;

    const orderedKeys = [endpoints[0]];
    const visitedEdges = new Set();
    let previousKey = null, currentKey = endpoints[0];
    while (true) {
      const options = [...(chainAdjacency.get(currentKey) || [])].filter(next => {
        const key = currentKey < next ? `${currentKey}~${next}` : `${next}~${currentKey}`;
        return next !== previousKey && !visitedEdges.has(key);
      }).sort();
      if (!options.length) break;
      if (options.length !== 1) return null;
      const nextKey = options[0];
      const edgeKeyValue = currentKey < nextKey ? `${currentKey}~${nextKey}` : `${nextKey}~${currentKey}`;
      visitedEdges.add(edgeKeyValue);
      previousKey = currentKey;
      currentKey = nextKey;
      orderedKeys.push(currentKey);
      if (orderedKeys.length > componentEdges.length + 1) return null;
    }
    if (visitedEdges.size !== componentEdges.length || orderedKeys.length !== componentEdges.length + 1
      || orderedKeys.at(-1) !== endpoints[1]) return null;

    const orderedNodes = orderedKeys.map(key => nodes[nodeIndexByKey.get(key)]);
    if (orderedNodes.some(node => !node)) return null;
    // A pinned chain endpoint is safe because it is already a fixed chord
    // endpoint. A pinned intermediate point cannot be moved onto that chord.
    if (orderedNodes.slice(1, -1).some(node => node.pinned)) return null;
    const edgeLengths = [];
    let totalLength = 0;
    for (let index = 0; index + 1 < orderedNodes.length; index++) {
      const length = Math.hypot(orderedNodes[index + 1].u - orderedNodes[index].u, orderedNodes[index + 1].v - orderedNodes[index].v);
      if (!Number.isFinite(length) || length <= 1e-8) return null;
      edgeLengths.push(length);
      totalLength += length;
    }
    const start = orderedNodes[0], end = orderedNodes.at(-1);
    const chordLength = Math.hypot(end.u - start.u, end.v - start.v);
    if (!Number.isFinite(chordLength) || chordLength <= Math.max(1e-8, totalLength * 0.005)) return null;
    components.push({ orderedNodes, edgeCount: componentEdges.length, totalLength, edgeLengths, start, end });
  }
  if (!components.length) return null;

  // All chart perimeter nodes and explicit UV anchors stay fixed. Selected
  // chain nodes receive endpoint/chord targets; separate chains share one
  // interior solve while interior vertex pins remain exact Dirichlet anchors.
  for (const node of nodes) {
    if (node.boundary || node.pinned) node.fixed = true;
  }
  let totalChainVertices = 0, totalChainEdges = 0;
  for (const component of components) {
    let cumulative = 0;
    for (let index = 0; index < component.orderedNodes.length; index++) {
      const node = component.orderedNodes[index];
      const t = component.totalLength > 0 ? cumulative / component.totalLength : 0;
      node.targetU = component.start.u + (component.end.u - component.start.u) * t;
      node.targetV = component.start.v + (component.end.v - component.start.v) * t;
      node.fixed = true;
      if (index < component.edgeLengths.length) cumulative += component.edgeLengths[index];
    }
    totalChainVertices += component.orderedNodes.length;
    totalChainEdges += component.edgeCount;
  }

  let currentU = new Float64Array(nodes.map(node => node.fixed ? node.targetU ?? node.u : node.u));
  let currentV = new Float64Array(nodes.map(node => node.fixed ? node.targetV ?? node.v : node.v));
  let nextU = new Float64Array(currentU.length);
  let nextV = new Float64Array(currentV.length);
  const weights = nodes.map(node => [...node.neighbors].map(neighbor => {
    const other = nodes[neighbor];
    const distance = Math.hypot(node.u - other.u, node.v - other.v);
    return { index: neighbor, weight: 1 / Math.max(1e-5, distance) };
  }));
  let usedIterations = 0;
  for (let iteration = 0; iteration < Math.min(200, iterationLimit); iteration++) {
    nextU.set(currentU);
    nextV.set(currentV);
    let maximumDelta = 0;
    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
      const node = nodes[nodeIndex];
      if (node.fixed) continue;
      let sumU = 0, sumV = 0, totalWeight = 0;
      for (const neighbor of weights[nodeIndex]) {
        sumU += currentU[neighbor.index] * neighbor.weight;
        sumV += currentV[neighbor.index] * neighbor.weight;
        totalWeight += neighbor.weight;
      }
      if (!Number.isFinite(totalWeight) || totalWeight <= 0) return null;
      const u = sumU / totalWeight, v = sumV / totalWeight;
      if (!Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) > 16 || Math.abs(v) > 16) return null;
      maximumDelta = Math.max(maximumDelta, Math.hypot(u - currentU[nodeIndex], v - currentV[nodeIndex]));
      nextU[nodeIndex] = u;
      nextV[nodeIndex] = v;
    }
    const swapU = currentU; currentU = nextU; nextU = swapU;
    const swapV = currentV; currentV = nextV; nextV = swapV;
    usedIterations = iteration + 1;
    if (maximumDelta <= 1e-7) break;
  }

  const minimumRatio = Math.max(1e-6, areaRatio);
  let maximumDisplacement = 0, squaredDisplacement = 0, movedNodes = 0;
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    const node = nodes[nodeIndex];
    const displacement = Math.hypot(currentU[nodeIndex] - node.u, currentV[nodeIndex] - node.v);
    maximumDisplacement = Math.max(maximumDisplacement, displacement);
    if (displacement > 1e-7) { movedNodes++; squaredDisplacement += displacement * displacement; }
  }

  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const ids = [0, 1, 2].map(offset => nodeIndexByKey.get(cornerNode.get(base + offset)));
    if (ids.some(id => id === undefined)) return null;
    const [a, b, c] = ids;
    const oldA = Number(cornerUVs[(base + 0) * 2]), oldAV = Number(cornerUVs[(base + 0) * 2 + 1]);
    const oldB = Number(cornerUVs[(base + 1) * 2]), oldBV = Number(cornerUVs[(base + 1) * 2 + 1]);
    const oldC = Number(cornerUVs[(base + 2) * 2]), oldCV = Number(cornerUVs[(base + 2) * 2 + 1]);
    const oldArea = (oldB - oldA) * (oldCV - oldAV) - (oldBV - oldAV) * (oldC - oldA);
    const newArea = (currentU[b] - currentU[a]) * (currentV[c] - currentV[a])
      - (currentV[b] - currentV[a]) * (currentU[c] - currentU[a]);
    if (!Number.isFinite(oldArea) || !Number.isFinite(newArea) || Math.abs(oldArea) <= 1e-10
      || oldArea * newArea <= 0 || Math.abs(newArea) < Math.max(1e-10, Math.abs(oldArea) * minimumRatio)) return null;
  }

  const output = new Float32Array(cornerUVs);
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    for (const corner of nodes[nodeIndex].corners) {
      output[corner * 2] = currentU[nodeIndex];
      output[corner * 2 + 1] = currentV[nodeIndex];
    }
  }
  if ([...output].some(value => !Number.isFinite(value) || Math.abs(value) > 16)) return null;
  return {
    cornerUVs: output,
    chainCount: components.length,
    edgeCount: totalChainEdges,
    chainVertexCount: totalChainVertices,
    movedVertexCount: movedNodes,
    pinnedAnchorCount: nodes.filter(node => node.pinned).length,
    maxDisplacement: maximumDisplacement,
    meanDisplacement: movedNodes ? Math.sqrt(squaredDisplacement / movedNodes) : 0,
    iterations: usedIterations
  };
}

/** Backwards-compatible singular API; multiple components are also accepted. */
export function straightenUVIslandBoundaryChain(cornerUVs, geometry, island, selectedEdges, options = {}) {
  return straightenUVIslandBoundaryChains(cornerUVs, geometry, island, selectedEdges, options);
}


function polygonContainsPoint(point, polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const [x1, y1] = polygon[previous];
    const [x2, y2] = polygon[index];
    const cross = (point[0] - x1) * (y2 - y1) - (point[1] - y1) * (x2 - x1);
    const dot = (point[0] - x1) * (point[0] - x2) + (point[1] - y1) * (point[1] - y2);
    if (Math.abs(cross) <= 1e-9 && dot <= 1e-9) return null;
    if ((y1 > point[1]) !== (y2 > point[1])) {
      const crossingX = x1 + ((point[1] - y1) * (x2 - x1)) / (y2 - y1);
      if (point[0] < crossingX) inside = !inside;
    }
  }
  return inside;
}

function segmentsIntersect(a, b, c, d) {
  const orient = (first, second, point) => (second[0] - first[0]) * (point[1] - first[1])
    - (second[1] - first[1]) * (point[0] - first[0]);
  const onSegment = (first, second, point) => Math.abs(orient(first, second, point)) <= 1e-9
    && point[0] >= Math.min(first[0], second[0]) - 1e-9 && point[0] <= Math.max(first[0], second[0]) + 1e-9
    && point[1] >= Math.min(first[1], second[1]) - 1e-9 && point[1] <= Math.max(first[1], second[1]) + 1e-9;
  const abC = orient(a, b, c), abD = orient(a, b, d);
  const cdA = orient(c, d, a), cdB = orient(c, d, b);
  if ((abC > 1e-9 && abD < -1e-9 || abC < -1e-9 && abD > 1e-9)
    && (cdA > 1e-9 && cdB < -1e-9 || cdA < -1e-9 && cdB > 1e-9)) return true;
  return onSegment(a, b, c) || onSegment(a, b, d) || onSegment(c, d, a) || onSegment(c, d, b);
}

function polygonSelfIntersects(polygon) {
  for (let firstIndex = 0; firstIndex < polygon.length; firstIndex++) {
    const a = polygon[firstIndex], b = polygon[(firstIndex + 1) % polygon.length];
    for (let secondIndex = firstIndex + 1; secondIndex < polygon.length; secondIndex++) {
      if (secondIndex === firstIndex || secondIndex === firstIndex + 1
        || firstIndex === 0 && secondIndex === polygon.length - 1) continue;
      const c = polygon[secondIndex], d = polygon[(secondIndex + 1) % polygon.length];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

function polygonEdgesIntersect(first, second) {
  for (let firstIndex = 0; firstIndex < first.length; firstIndex++) {
    const a = first[firstIndex], b = first[(firstIndex + 1) % first.length];
    for (let secondIndex = 0; secondIndex < second.length; secondIndex++) {
      const c = second[secondIndex], d = second[(secondIndex + 1) % second.length];
      if (segmentsIntersect(a, b, c, d)) return true;
    }
  }
  return false;
}

/**
 * Circularize one or more complete closed UV chart-boundary loops. Each loop
 * keeps its own perimeter and winding; all loops share one bounded interior
 * weighted-harmonic relaxation. Original nesting relationships must survive,
 * and the generated loop polygons may not intersect. Interior UV vertex pins
 * remain exact anchors; pins on any selected loop reject. Only UV corner
 * coordinates are returned; mesh topology is never changed.
 */
export function circularizeUVIslandBoundaryLoops(cornerUVs, geometry, island, selectedEdges, {
  maxTriangles = 12000,
  maxNodes = 36000,
  iterations = 96,
  minimumAreaRatio = 0.002,
  pinnedCornerIndices = []
} = {}) {
  const boundaryEdges = getUVIslandBoundaryEdges(cornerUVs, geometry, island, { maxTriangles });
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const positions = position?.array;
  const indices = index?.array || index;
  const triangleLimit = Number(maxTriangles), nodeLimit = Number(maxNodes), iterationLimit = Number(iterations);
  const areaRatio = Number(minimumAreaRatio);
  if (!boundaryEdges || !positions || !indices || !Number.isInteger(triangleLimit) || triangleLimit < 1
    || !Number.isInteger(nodeLimit) || nodeLimit < 4 || !Number.isInteger(iterationLimit) || iterationLimit < 1
    || !Number.isFinite(areaRatio) || areaRatio <= 0 || areaRatio > 0.25
    || !Array.isArray(selectedEdges) || selectedEdges.length < 4 || selectedEdges.length > Math.min(boundaryEdges.length, 2048)
    || !Array.isArray(pinnedCornerIndices) || pinnedCornerIndices.length > 512) return null;

  const pinnedCorners = new Set();
  for (const corner of pinnedCornerIndices) {
    if (!Number.isInteger(corner) || corner < 0 || corner >= cornerUVs.length / 2 || pinnedCorners.has(corner)) return null;
    pinnedCorners.add(corner);
  }

  const boundaryByCorners = new Map();
  for (const edge of boundaryEdges) {
    const key = edge.firstCorner < edge.secondCorner
      ? `${edge.firstCorner}:${edge.secondCorner}` : `${edge.secondCorner}:${edge.firstCorner}`;
    boundaryByCorners.set(key, edge);
  }
  const selected = [];
  const selectedCornerKeys = new Set();
  for (const pair of selectedEdges) {
    if (!Array.isArray(pair) || pair.length !== 2 || !pair.every(Number.isInteger) || pair[0] === pair[1]) return null;
    const key = pair[0] < pair[1] ? `${pair[0]}:${pair[1]}` : `${pair[1]}:${pair[0]}`;
    const edge = boundaryByCorners.get(key);
    if (!edge || selectedCornerKeys.has(key)) return null;
    selectedCornerKeys.add(key);
    selected.push(edge);
  }

  const nodeByKey = new Map(), nodes = [], cornerNode = new Map();
  const getNode = (vertex, cornerIndex) => {
    const p = [Number(positions[vertex * 3]), Number(positions[vertex * 3 + 1]), Number(positions[vertex * 3 + 2])];
    const uv = [Number(cornerUVs[cornerIndex * 2]), Number(cornerUVs[cornerIndex * 2 + 1])];
    const key = endpointKey(p, uv);
    if (!key) return -1;
    let node = nodeByKey.get(key);
    if (!node) {
      if (nodes.length >= nodeLimit) return -1;
      node = { key, index: nodes.length, u: uv[0], v: uv[1], corners: [], neighbors: new Set(), boundary: false, fixed: false, pinned: false };
      nodeByKey.set(key, node);
      nodes.push(node);
    }
    if (pinnedCorners.has(cornerIndex)) node.pinned = true;
    node.corners.push(cornerIndex);
    cornerNode.set(cornerIndex, key);
    return node.index;
  };

  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const vertexIds = [0, 1, 2].map(offset => Number(indices[base + offset]));
    if (vertexIds.some(vertex => !Number.isInteger(vertex) || vertex < 0 || vertex >= positions.length / 3)) return null;
    const nodeIds = vertexIds.map((vertex, offset) => getNode(vertex, base + offset));
    if (nodeIds.some(node => node < 0)) return null;
    for (let edge = 0; edge < 3; edge++) {
      const first = nodes[nodeIds[edge]], second = nodes[nodeIds[(edge + 1) % 3]];
      if (!first || !second || first === second) return null;
      first.neighbors.add(nodeIds[(edge + 1) % 3]);
      second.neighbors.add(nodeIds[edge]);
    }
  }
  if (!nodes.length || cornerNode.size !== island.cornerIndices.length) return null;

  const nodeIndexByKey = new Map(nodes.map((node, nodeIndex) => [node.key, nodeIndex]));
  for (const edge of boundaryEdges) {
    const first = nodeIndexByKey.get(edge.firstKey), second = nodeIndexByKey.get(edge.secondKey);
    if (first === undefined || second === undefined) return null;
    nodes[first].boundary = true;
    nodes[second].boundary = true;
  }

  // Every selected component must be a distinct, complete, simple cycle.
  const adjacency = new Map();
  const selectedNodeKeys = new Set();
  for (const edge of selected) {
    const first = edge.firstKey, second = edge.secondKey;
    if (first === second) return null;
    if (!adjacency.has(first)) adjacency.set(first, new Set());
    if (!adjacency.has(second)) adjacency.set(second, new Set());
    if (adjacency.get(first).has(second)) return null;
    adjacency.get(first).add(second);
    adjacency.get(second).add(first);
    selectedNodeKeys.add(first);
    selectedNodeKeys.add(second);
  }
  if (selectedNodeKeys.size < 4 || [...adjacency.values()].some(neighbors => neighbors.size !== 2)) return null;

  const remainingKeys = new Set(selectedNodeKeys);
  const orderedLoops = [];
  while (remainingKeys.size) {
    const startKey = [...remainingKeys].sort()[0];
    const componentKeys = new Set([startKey]);
    const queue = [startKey];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      const key = queue[cursor];
      for (const next of adjacency.get(key) || []) {
        if (!componentKeys.has(next)) { componentKeys.add(next); queue.push(next); }
      }
    }
    if (componentKeys.size < 4 || [...componentKeys].some(key => adjacency.get(key)?.size !== 2)) return null;
    const firstOptions = [...adjacency.get(startKey)].sort();
    const orderedKeys = [startKey];
    let previousKey = startKey, currentKey = firstOptions[0];
    while (currentKey !== startKey) {
      if (orderedKeys.length >= componentKeys.size || !componentKeys.has(currentKey)) return null;
      orderedKeys.push(currentKey);
      const options = [...adjacency.get(currentKey)].filter(key => key !== previousKey).sort();
      if (options.length !== 1) return null;
      previousKey = currentKey;
      currentKey = options[0];
    }
    if (orderedKeys.length !== componentKeys.size) return null;
    const orderedNodes = orderedKeys.map(key => nodes[nodeIndexByKey.get(key)]);
    if (orderedNodes.some(node => !node || !node.boundary || node.pinned)) return null;
    for (const key of componentKeys) remainingKeys.delete(key);
    orderedLoops.push(orderedNodes);
  }
  if (!orderedLoops.length || orderedLoops.reduce((sum, loop) => sum + loop.length, 0) !== selected.length) return null;

  const loopRecords = [];
  for (let loopIndex = 0; loopIndex < orderedLoops.length; loopIndex++) {
    let orderedNodes = orderedLoops[loopIndex];
    let signedArea = 0, perimeter = 0, centerU = 0, centerV = 0;
    for (let index = 0; index < orderedNodes.length; index++) {
      const node = orderedNodes[index], next = orderedNodes[(index + 1) % orderedNodes.length];
      signedArea += node.u * next.v - next.u * node.v;
      perimeter += Math.hypot(next.u - node.u, next.v - node.v);
      centerU += node.u;
      centerV += node.v;
    }
    signedArea *= 0.5;
    centerU /= orderedNodes.length;
    centerV /= orderedNodes.length;
    const radius = perimeter / (Math.PI * 2);
    if (!Number.isFinite(signedArea) || Math.abs(signedArea) <= 1e-8
      || !Number.isFinite(perimeter) || perimeter <= 1e-6 || !Number.isFinite(radius) || radius <= 1e-6 || radius > 16) return null;

    let startIndex = 0, startRadius = -1;
    for (let index = 0; index < orderedNodes.length; index++) {
      const node = orderedNodes[index];
      const distance = Math.hypot(node.u - centerU, node.v - centerV);
      if (distance > startRadius + 1e-10 || (Math.abs(distance - startRadius) <= 1e-10 && node.key < orderedNodes[startIndex].key)) {
        startRadius = distance;
        startIndex = index;
      }
    }
    orderedNodes = orderedNodes.slice(startIndex).concat(orderedNodes.slice(0, startIndex));
    const startAngle = Math.atan2(orderedNodes[0].v - centerV, orderedNodes[0].u - centerU);
    const direction = signedArea > 0 ? 1 : -1;
    const cumulativeLengths = [0];
    for (let index = 0; index < orderedNodes.length - 1; index++) {
      const a = orderedNodes[index], b = orderedNodes[index + 1];
      const length = Math.hypot(b.u - a.u, b.v - a.v);
      if (!Number.isFinite(length) || length <= 1e-8) return null;
      cumulativeLengths.push(cumulativeLengths.at(-1) + length);
    }
    const originalPoints = orderedNodes.map(node => [node.u, node.v]);
    if (polygonSelfIntersects(originalPoints)) return null;
    const targetPoints = [];
    for (let index = 0; index < orderedNodes.length; index++) {
      const node = orderedNodes[index];
      const angle = startAngle + direction * Math.PI * 2 * cumulativeLengths[index] / perimeter;
      node.targetU = centerU + Math.cos(angle) * radius;
      node.targetV = centerV + Math.sin(angle) * radius;
      node.fixed = true;
      targetPoints.push([node.targetU, node.targetV]);
    }
    if (polygonSelfIntersects(targetPoints)) return null;
    loopRecords.push({ nodes: orderedNodes, originalPoints, targetPoints, centerU, centerV, perimeter, signedArea, radius });
  }

  // The circularized loops must remain disjoint/nested in the same way as the
  // original chart boundaries. This prevents independent circles from crossing
  // even when each individual triangle would otherwise remain locally oriented.
  for (const node of nodes) if (node.boundary || node.pinned) node.fixed = true;
  for (let firstIndex = 0; firstIndex < loopRecords.length; firstIndex++) {
    const first = loopRecords[firstIndex];
    for (let secondIndex = firstIndex + 1; secondIndex < loopRecords.length; secondIndex++) {
      const second = loopRecords[secondIndex];
      if (polygonEdgesIntersect(first.originalPoints, second.originalPoints)
        || polygonEdgesIntersect(first.targetPoints, second.targetPoints)) return null;
      const originalFirstInside = polygonContainsPoint(first.originalPoints[0], second.originalPoints);
      const originalSecondInside = polygonContainsPoint(second.originalPoints[0], first.originalPoints);
      const targetFirstInside = polygonContainsPoint(first.targetPoints[0], second.targetPoints);
      const targetSecondInside = polygonContainsPoint(second.targetPoints[0], first.targetPoints);
      if ([originalFirstInside, originalSecondInside, targetFirstInside, targetSecondInside].some(value => value === null)
        || originalFirstInside !== targetFirstInside || originalSecondInside !== targetSecondInside
        || originalFirstInside && originalSecondInside || targetFirstInside && targetSecondInside) return null;
    }
  }

  let currentU = new Float64Array(nodes.map(node => node.fixed ? node.targetU ?? node.u : node.u));
  let currentV = new Float64Array(nodes.map(node => node.fixed ? node.targetV ?? node.v : node.v));
  let nextU = new Float64Array(currentU.length), nextV = new Float64Array(currentV.length);
  const weights = nodes.map(node => [...node.neighbors].map(neighbor => {
    const other = nodes[neighbor];
    const distance = Math.hypot(node.u - other.u, node.v - other.v);
    return { index: neighbor, weight: 1 / Math.max(1e-5, distance) };
  }));
  let usedIterations = 0;
  for (let iteration = 0; iteration < Math.min(200, iterationLimit); iteration++) {
    nextU.set(currentU);
    nextV.set(currentV);
    let maximumDelta = 0;
    for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
      if (nodes[nodeIndex].fixed) continue;
      let sumU = 0, sumV = 0, totalWeight = 0;
      for (const neighbor of weights[nodeIndex]) {
        sumU += currentU[neighbor.index] * neighbor.weight;
        sumV += currentV[neighbor.index] * neighbor.weight;
        totalWeight += neighbor.weight;
      }
      if (!Number.isFinite(totalWeight) || totalWeight <= 0) return null;
      const u = sumU / totalWeight, v = sumV / totalWeight;
      if (!Number.isFinite(u) || !Number.isFinite(v) || Math.abs(u) > 16 || Math.abs(v) > 16) return null;
      maximumDelta = Math.max(maximumDelta, Math.hypot(u - currentU[nodeIndex], v - currentV[nodeIndex]));
      nextU[nodeIndex] = u;
      nextV[nodeIndex] = v;
    }
    [currentU, nextU] = [nextU, currentU];
    [currentV, nextV] = [nextV, currentV];
    usedIterations = iteration + 1;
    if (maximumDelta <= 1e-7) break;
  }

  const minimumRatio = Math.max(1e-6, areaRatio);
  let maximumDisplacement = 0, squaredDisplacement = 0, movedNodes = 0;
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    const node = nodes[nodeIndex];
    const displacement = Math.hypot(currentU[nodeIndex] - node.u, currentV[nodeIndex] - node.v);
    maximumDisplacement = Math.max(maximumDisplacement, displacement);
    if (displacement > 1e-7) { movedNodes++; squaredDisplacement += displacement * displacement; }
  }

  for (const triangle of island.triangleIndices) {
    const base = triangle * 3;
    const ids = [0, 1, 2].map(offset => nodeIndexByKey.get(cornerNode.get(base + offset)));
    if (ids.some(id => id === undefined)) return null;
    const [a, b, c] = ids;
    const oldA = Number(cornerUVs[base * 2]), oldAV = Number(cornerUVs[base * 2 + 1]);
    const oldB = Number(cornerUVs[(base + 1) * 2]), oldBV = Number(cornerUVs[(base + 1) * 2 + 1]);
    const oldC = Number(cornerUVs[(base + 2) * 2]), oldCV = Number(cornerUVs[(base + 2) * 2 + 1]);
    const oldArea = (oldB - oldA) * (oldCV - oldAV) - (oldBV - oldAV) * (oldC - oldA);
    const newArea = (currentU[b] - currentU[a]) * (currentV[c] - currentV[a])
      - (currentV[b] - currentV[a]) * (currentU[c] - currentU[a]);
    if (!Number.isFinite(oldArea) || !Number.isFinite(newArea) || Math.abs(oldArea) <= 1e-10
      || oldArea * newArea <= 0 || Math.abs(newArea) < Math.max(1e-10, Math.abs(oldArea) * minimumRatio)) return null;
  }

  const output = new Float32Array(cornerUVs);
  for (let nodeIndex = 0; nodeIndex < nodes.length; nodeIndex++) {
    for (const corner of nodes[nodeIndex].corners) {
      output[corner * 2] = currentU[nodeIndex];
      output[corner * 2 + 1] = currentV[nodeIndex];
    }
  }
  if ([...output].some(value => !Number.isFinite(value) || Math.abs(value) > 16)) return null;
  const radii = loopRecords.map(loop => loop.radius);
  return {
    cornerUVs: output,
    loopCount: loopRecords.length,
    edgeCount: selected.length,
    boundaryVertexCount: loopRecords.reduce((sum, loop) => sum + loop.nodes.length, 0),
    movedVertexCount: movedNodes,
    pinnedAnchorCount: nodes.filter(node => node.pinned).length,
    maxDisplacement: maximumDisplacement,
    meanDisplacement: movedNodes ? Math.sqrt(squaredDisplacement / movedNodes) : 0,
    iterations: usedIterations,
    radius: radii.length === 1 ? radii[0] : null,
    radii
  };
}

/** Backwards-compatible name; complete independent loops are also accepted. */
export function circularizeUVIslandBoundaryLoop(cornerUVs, geometry, island, selectedEdges, options = {}) {
  return circularizeUVIslandBoundaryLoops(cornerUVs, geometry, island, selectedEdges, options);
}

