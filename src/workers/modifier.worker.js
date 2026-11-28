import { clampSubdivisionLevel, subdivideCatmullClarkSteps } from '../modifiers/CatmullClark.js';
import { mirrorGeometry } from '../modifiers/MirrorGeometry.js';
import { solidifyGeometry } from '../modifiers/SolidifyGeometry.js';

const WORK_CHUNK_SIZE = 2048;

function* trianglesToFacesSteps(indices, chunkSize = WORK_CHUNK_SIZE) {
  const faces = [];
  const triangleCount = Math.floor(indices.length / 3);
  for (let triangle = 0; triangle < triangleCount; triangle++) {
    const offset = triangle * 3;
    faces.push([indices[offset], indices[offset + 1], indices[offset + 2]]);
    if ((triangle + 1) % chunkSize === 0) {
      yield { progress: 100 * (triangle + 1) / Math.max(1, triangleCount), phase: 'Building polygon cage' };
    }
  }
  return faces;
}

function* facesToTriangleIndexSteps(faces, chunkSize = WORK_CHUNK_SIZE) {
  let triangleCount = 0;
  for (let faceId = 0; faceId < faces.length; faceId++) {
    triangleCount += Math.max(0, faces[faceId].length - 2);
    if ((faceId + 1) % chunkSize === 0) {
      yield { progress: 10 * (faceId + 1) / Math.max(1, faces.length), phase: 'Sizing triangle output' };
    }
  }
  const indices = new Uint32Array(triangleCount * 3);
  let offset = 0, processed = 0;
  for (const face of faces) {
    for (let corner = 1; corner + 1 < face.length; corner++) {
      indices[offset++] = face[0];
      indices[offset++] = face[corner];
      indices[offset++] = face[corner + 1];
      processed++;
      if (processed % chunkSize === 0) {
        yield { progress: 10 + 90 * processed / Math.max(1, triangleCount), phase: 'Packing triangle indices' };
      }
    }
  }
  return indices;
}

function reportProgress(data, progress, phase, level = null, levelCount = null) {
  self.postMessage({
    id: data.id,
    stageIndex: data.stageIndex,
    type: 'stage-progress',
    progress: Math.max(0, Math.min(100, progress)),
    phase,
    ...(level ? { level, levelCount } : {})
  });
}

async function consumeSteps(iterator, onProgress) {
  let step = iterator.next();
  while (!step.done) {
    onProgress(step.value);
    // A worker-task yield lets queued progress messages reach the main thread
    // and allows the worker event loop to accept the next message. Main-thread
    // cancellation still terminates the worker immediately at any checkpoint.
    await new Promise(resolve => setTimeout(resolve, 0));
    step = iterator.next();
  }
  return step.value;
}

async function subdivide(positions, indices, sourceFaces, modifier, data) {
  let nextPositions = positions;
  let nextFaces;
  const levels = clampSubdivisionLevel(modifier.level);
  const hasSourceFaces = Array.isArray(sourceFaces) && sourceFaces.length > 0;
  if (hasSourceFaces) nextFaces = sourceFaces;
  else {
    nextFaces = await consumeSteps(
      trianglesToFacesSteps(indices),
      step => reportProgress(data, step.progress * 0.04, step.phase)
    );
  }

  const geometryProgressStart = hasSourceFaces ? 0 : 4;
  const geometryProgressSpan = 94 - geometryProgressStart;
  for (let level = 0; level < levels; level++) {
    const iterator = subdivideCatmullClarkSteps(nextPositions, nextFaces, { chunkSize: WORK_CHUNK_SIZE });
    const result = await consumeSteps(iterator, step => {
      const progress = geometryProgressStart + ((level + step.progress / 100) / levels) * geometryProgressSpan;
      reportProgress(data, progress, step.phase, level + 1, levels);
    });
    nextPositions = result.positions;
    nextFaces = result.faces;
  }

  const outputIndices = await consumeSteps(
    facesToTriangleIndexSteps(nextFaces),
    step => reportProgress(data, 94 + step.progress * 0.06, step.phase, levels, levels)
  );
  reportProgress(data, 100, 'Subdivision complete', levels, levels);
  return { positions: nextPositions, faces: nextFaces, indices: outputIndices };
}

function arrayMesh(positions, indices, modifier) {
  const count = Math.max(1, Math.min(20, Math.round(Number(modifier.count) || 2)));
  const offset = Array.isArray(modifier.offset) ? modifier.offset : [2,0,0];
  const baseCount = positions.length / 3, points = [], out = [];
  for (let copy=0; copy<count; copy++) {
    for (let i=0;i<positions.length;i+=3) points.push(positions[i]+offset[0]*copy,positions[i+1]+offset[1]*copy,positions[i+2]+offset[2]*copy);
    for (const index of indices) out.push(index + baseCount*copy);
  }
  return { positions:new Float32Array(points), indices:new Uint32Array(out) };
}

const yieldToWorker = () => new Promise(resolve => setTimeout(resolve, 0));

/**
 * Each modifier is a separate worker stage. Returning ownership of the buffers
 * between stages lets the main thread report progress and terminate the active
 * worker immediately on Cancel. Catmull-Clark additionally yields within each
 * topology/geometry pass so large levels expose real per-stage progress.
 */
self.onmessage = async ({ data }) => {
  if (data?.type !== 'evaluate-stage') return;
  try {
    // Yield before work so a newly posted stage can be superseded before it starts.
    await yieldToWorker();
    // The main thread transfers these buffers, so the worker already owns
    // them. Reuse that ownership instead of making another full-size copy.
    let result = {
      positions: data.positions instanceof Float32Array ? data.positions : new Float32Array(data.positions),
      indices: data.indices instanceof Uint32Array ? data.indices : new Uint32Array(data.indices),
      faces: Array.isArray(data.faces) ? data.faces : null
    };
    const modifier = data.modifier || {};
    if (modifier.enabled !== false) {
      if (modifier.type === 'subdivision') result = await subdivide(result.positions, result.indices, result.faces, modifier, data);
      else if (modifier.type === 'mirror') result = { ...mirrorGeometry(result.positions, result.indices, modifier), faces: null };
      else if (modifier.type === 'array') result = { ...arrayMesh(result.positions, result.indices, modifier), faces: null };
      else if (modifier.type === 'solidify') result = { ...solidifyGeometry(result.positions, result.indices, modifier), faces: null };
      else throw new Error(`Unknown modifier stage: ${modifier.type || 'undefined'}`);
    }
    await yieldToWorker();
    self.postMessage({
      id: data.id,
      stageIndex: data.stageIndex,
      type: 'stage-result',
      positions: result.positions,
      indices: result.indices,
      faces: result.faces
    }, [result.positions.buffer, result.indices.buffer]);
  } catch (error) {
    self.postMessage({ id: data.id, stageIndex: data.stageIndex, type: 'stage-error', error: error?.message || 'Modifier evaluation failed' });
  }
};
