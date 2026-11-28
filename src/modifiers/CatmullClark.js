const edgeKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;

const clampChunkSize = value => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.max(16, Math.min(8192, Math.floor(number))) : 512;
};

/**
 * Incremental Catmull-Clark pass. Each yielded checkpoint marks a bounded
 * amount of topology/geometry work so a worker can post progress and yield to
 * its event loop, allowing progress messages to reach the UI during a pass.
 * The generator still owns a private candidate; it never mutates source data.
 */
export function* subdivideCatmullClarkSteps(positions, faces, { maxFaces = 200_000, chunkSize = 512 } = {}) {
  const fail = message => { throw new Error(`Catmull-Clark: ${message}`); };
  if (!positions || positions.length % 3 !== 0) fail('the position buffer is invalid.');
  const vertexCount = positions.length / 3;
  if (!Array.isArray(faces) || !faces.length) fail('a polygon surface is required.');

  const batchSize = clampChunkSize(chunkSize);
  let work = 0;
  let totalCorners = 0;
  for (let index = 0; index < positions.length; index++) {
    if (!Number.isFinite(positions[index])) fail('non-finite vertex positions are not supported.');
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 5 * (index + 1) / Math.max(1, positions.length), phase: 'Checking source vertices' };
    }
  }
  work = 0;
  for (let faceId = 0; faceId < faces.length; faceId++) {
    if (!Array.isArray(faces[faceId])) fail(`face ${faceId} is malformed.`);
    totalCorners += faces[faceId].length;
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 5 + 5 * (faceId + 1) / faces.length, phase: 'Sizing the next topology' };
    }
  }
  if (totalCorners > maxFaces) fail(`the next level would exceed the ${maxFaces.toLocaleString()}-face safety limit.`);

  const edgeMap = new Map();
  const vertexFaces = new Array(vertexCount);
  const vertexEdges = new Array(vertexCount);
  for (let vertexId = 0; vertexId < vertexCount; vertexId++) {
    vertexFaces[vertexId] = new Set();
    vertexEdges[vertexId] = new Set();
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 10 + 2 * (vertexId + 1) / Math.max(1, vertexCount), phase: 'Preparing vertex adjacency' };
    }
  }

  const facePoints = new Array(faces.length);
  let processedCorners = 0;
  let processedEdgeCorners = 0;
  for (let faceId = 0; faceId < faces.length; faceId++) {
    const face = faces[faceId];
    if (face.length < 3) fail(`face ${faceId} is malformed.`);
    const point = [0, 0, 0];
    const uniqueVertices = new Set();
    for (const vertexId of face) {
      if (!Number.isInteger(vertexId) || vertexId < 0 || vertexId >= vertexCount || uniqueVertices.has(vertexId)) {
        fail(`face ${faceId} is malformed.`);
      }
      uniqueVertices.add(vertexId);
      vertexFaces[vertexId].add(faceId);
      for (let axis = 0; axis < 3; axis++) point[axis] += positions[vertexId * 3 + axis] / face.length;
      processedCorners++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: 12 + 14 * processedCorners / Math.max(1, totalCorners), phase: 'Building face points and vertex adjacency' };
      }
    }
    facePoints[faceId] = point;

    for (let corner = 0; corner < face.length; corner++) {
      const a = face[corner], b = face[(corner + 1) % face.length];
      const key = edgeKey(a, b);
      let edge = edgeMap.get(key);
      if (!edge) {
        edge = { a: Math.min(a, b), b: Math.max(a, b), faces: [], directions: [] };
        edgeMap.set(key, edge);
      }
      edge.faces.push(faceId);
      edge.directions.push([a, b]);
      if (edge.faces.length === 2) {
        const [first, second] = edge.directions;
        if (first[0] === second[0] && first[1] === second[1]) {
          fail(`edge ${key} has inconsistent face winding.`);
        }
      }
      vertexEdges[a].add(key);
      vertexEdges[b].add(key);
      if (edge.faces.length > 2) fail(`edge ${key} is non-manifold (used by more than two faces).`);
      processedEdgeCorners++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: 26 + 14 * processedEdgeCorners / Math.max(1, totalCorners), phase: 'Building shared edge topology' };
      }
    }
  }

  const boundaryNeighbors = new Array(vertexCount);
  for (let vertexId = 0; vertexId < vertexCount; vertexId++) {
    boundaryNeighbors[vertexId] = new Set();
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 40 + 3 * (vertexId + 1) / Math.max(1, vertexCount), phase: 'Preparing boundary rules' };
    }
  }
  let boundaryEdgesVisited = 0;
  for (const edge of edgeMap.values()) {
    if (edge.faces.length === 1) {
      boundaryNeighbors[edge.a].add(edge.b);
      boundaryNeighbors[edge.b].add(edge.a);
    }
    boundaryEdgesVisited++;
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 43 + 4 * boundaryEdgesVisited / Math.max(1, edgeMap.size), phase: 'Finding open boundary edges' };
    }
  }

  // Verify every used vertex has one connected fan. Iteration over incidence
  // sets, adjacency construction and BFS traversal all yield within the same
  // bounded batch, including a single unusually high-valence vertex.
  let fanWorkDone = 0;
  const fanWorkTotal = Math.max(1, vertexCount + totalCorners * 3 + edgeMap.size * 6);
  const reportFanProgress = () => 47 + 13 * Math.min(1, fanWorkDone / fanWorkTotal);
  for (let vertexId = 0; vertexId < vertexCount; vertexId++) {
    const incidentFaces = [];
    for (const faceId of vertexFaces[vertexId]) {
      incidentFaces.push(faceId);
      fanWorkDone++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
      }
    }
    if (!incidentFaces.length) {
      fanWorkDone++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
      }
      continue;
    }
    const boundaryCount = boundaryNeighbors[vertexId].size;
    if (boundaryCount !== 0 && boundaryCount !== 2) fail(`vertex ${vertexId} has an ambiguous boundary fan.`);
    const expectedEdges = boundaryCount === 2 ? incidentFaces.length + 1 : incidentFaces.length;
    if (vertexEdges[vertexId].size !== expectedEdges) fail(`vertex ${vertexId} has a non-manifold or disconnected face fan.`);
    const incidentSet = new Set();
    for (const faceId of incidentFaces) {
      incidentSet.add(faceId);
      fanWorkDone++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
      }
    }
    const adjacency = new Map();
    for (const faceId of incidentFaces) {
      adjacency.set(faceId, []);
      fanWorkDone++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
      }
    }
    for (const key of vertexEdges[vertexId]) {
      const edge = edgeMap.get(key);
      if (edge?.faces.length === 2) {
        const [a, b] = edge.faces;
        if (incidentSet.has(a) && incidentSet.has(b)) {
          adjacency.get(a).push(b);
          adjacency.get(b).push(a);
        }
      }
      fanWorkDone++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
      }
    }
    const visited = new Set([incidentFaces[0]]), queue = [incidentFaces[0]];
    for (let cursor = 0; cursor < queue.length; cursor++) {
      for (const next of adjacency.get(queue[cursor])) {
        if (!visited.has(next)) { visited.add(next); queue.push(next); }
        fanWorkDone++;
        if (++work >= batchSize) {
          work = 0;
          yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
        }
      }
    }
    if (visited.size !== incidentFaces.length) fail(`vertex ${vertexId} has disconnected incident face fans.`);
    fanWorkDone++;
    if (++work >= batchSize) {
      work = 0;
      yield { progress: reportFanProgress(), phase: 'Checking manifold vertex fans' };
    }
  }

  const nextPositions = [];
  for (let index = 0; index < positions.length; index++) {
    nextPositions.push(positions[index]);
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 60 + 2 * (index + 1) / Math.max(1, positions.length), phase: 'Copying source position buffer' };
    }
  }
  const edgePointIds = new Map();
  let processedEdges = 0;
  for (const [key, edge] of edgeMap) {
    const point = [0, 0, 0];
    for (let axis = 0; axis < 3; axis++) {
      const a = positions[edge.a * 3 + axis], b = positions[edge.b * 3 + axis];
      if (edge.faces.length === 1) point[axis] = (a + b) * 0.5;
      else point[axis] = (a + b + facePoints[edge.faces[0]][axis] + facePoints[edge.faces[1]][axis]) * 0.25;
    }
    edgePointIds.set(key, nextPositions.length / 3);
    nextPositions.push(...point);
    processedEdges++;
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 62 + 13 * processedEdges / Math.max(1, edgeMap.size), phase: 'Generating shared edge points' };
    }
  }

  const facePointIds = new Array(facePoints.length);
  for (let faceId = 0; faceId < facePoints.length; faceId++) {
    const id = nextPositions.length / 3;
    nextPositions.push(...facePoints[faceId]);
    facePointIds[faceId] = id;
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 75 + 2 * (faceId + 1) / Math.max(1, facePoints.length), phase: 'Generating face points' };
    }
  }

  // Reposition original cage vertices after all face and edge points exist.
  // Direct indexed writes avoid repeated Array.splice movement (quadratic on
  // large vertex arrays) while preserving the same Catmull-Clark coordinates.
  for (let vertexId = 0; vertexId < vertexCount; vertexId++) {
    const incidentSet = vertexFaces[vertexId];
    const n = incidentSet.size;
    if (!n) continue;
    const boundary = [...boundaryNeighbors[vertexId]];
    let next;
    let localDone = 0;
    const localTotal = Math.max(1, n + vertexEdges[vertexId].size);
    const smoothingProgress = () => 77 + 13 * ((vertexId + Math.min(0.99, localDone / localTotal)) / Math.max(1, vertexCount));
    if (boundary.length === 2) {
      next = [0, 1, 2].map(axis =>
        (6 * positions[vertexId * 3 + axis] +
          positions[boundary[0] * 3 + axis] + positions[boundary[1] * 3 + axis]) / 8
      );
    } else {
      if (n < 3) fail(`interior vertex ${vertexId} has fewer than three incident faces.`);
      const averageFace = [0, 0, 0];
      for (const faceId of incidentSet) {
        const point = facePoints[faceId];
        averageFace[0] += point[0] / n;
        averageFace[1] += point[1] / n;
        averageFace[2] += point[2] / n;
        localDone++;
        if (++work >= batchSize) {
          work = 0;
          yield { progress: smoothingProgress(), phase: 'Smoothing original vertices' };
        }
      }
      const averageEdge = [0, 0, 0];
      for (const key of vertexEdges[vertexId]) {
        const edge = edgeMap.get(key);
        averageEdge[0] += (positions[edge.a * 3] + positions[edge.b * 3]) * 0.5 / n;
        averageEdge[1] += (positions[edge.a * 3 + 1] + positions[edge.b * 3 + 1]) * 0.5 / n;
        averageEdge[2] += (positions[edge.a * 3 + 2] + positions[edge.b * 3 + 2]) * 0.5 / n;
        localDone++;
        if (++work >= batchSize) {
          work = 0;
          yield { progress: smoothingProgress(), phase: 'Smoothing original vertices' };
        }
      }
      next = [0, 1, 2].map(axis =>
        (averageFace[axis] + 2 * averageEdge[axis] + (n - 3) * positions[vertexId * 3 + axis]) / n
      );
    }
    nextPositions[vertexId * 3] = next[0];
    nextPositions[vertexId * 3 + 1] = next[1];
    nextPositions[vertexId * 3 + 2] = next[2];
    if (++work >= batchSize) {
      work = 0;
      yield { progress: 77 + 13 * (vertexId + 1) / Math.max(1, vertexCount), phase: 'Smoothing original vertices' };
    }
  }

  const nextFaces = [];
  let generatedCorners = 0;
  for (let faceId = 0; faceId < faces.length; faceId++) {
    const face = faces[faceId];
    const facePointId = facePointIds[faceId];
    for (let corner = 0; corner < face.length; corner++) {
      const previous = face[(corner - 1 + face.length) % face.length];
      const current = face[corner];
      const next = face[(corner + 1) % face.length];
      nextFaces.push([
        current,
        edgePointIds.get(edgeKey(current, next)),
        facePointId,
        edgePointIds.get(edgeKey(previous, current))
      ]);
      generatedCorners++;
      if (++work >= batchSize) {
        work = 0;
        yield { progress: 90 + 10 * generatedCorners / Math.max(1, totalCorners), phase: 'Generating output faces' };
      }
    }
  }

  return {
    positions: new Float32Array(nextPositions),
    faces: nextFaces,
    stats: { sourceVertices: vertexCount, sourceFaces: faces.length, outputVertices: nextPositions.length / 3, outputFaces: nextFaces.length }
  };
}

/** One-pass synchronous wrapper retained for renderer-independent callers/tests. */
export function subdivideCatmullClark(positions, faces, options = {}) {
  const steps = subdivideCatmullClarkSteps(positions, faces, { ...options, chunkSize: Number.MAX_SAFE_INTEGER });
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

export function clampSubdivisionLevel(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 1;
  return Math.max(1, Math.min(3, Math.round(number)));
}
export function getSubdivisionLevelOptions(value) {
  const activeLevel = clampSubdivisionLevel(value);
  return [1, 2, 3].map(level => ({
    level,
    label: `LEVEL ${level}`,
    selected: level === activeLevel
  }));
}
