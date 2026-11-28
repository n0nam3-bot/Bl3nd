import test from 'node:test';
import assert from 'node:assert/strict';
import { ModifierStack } from '../src/modifiers/ModifierStack.js';

class FakeWorker {
  static instances = [];
  constructor() {
    this.messages = [];
    this.terminated = false;
    FakeWorker.instances.push(this);
  }
  postMessage(message) { this.messages.push(message); }
  terminate() { this.terminated = true; }
  emit(data) { this.onmessage?.({ data }); }
}

function makeMesh(modifiers) {
  const positions = new Float32Array([0,0,0, 1,0,0, 1,1,0, 0,1,0]);
  const indices = new Uint32Array([0,1,2, 0,2,3]);
  return {
    geometry: { name: 'source-geometry' },
    userData: {
      hem: {
        faces: [[0,1,2,3]],
        toBufferGeometry() { return { positions, indices }; }
      },
      modifiers,
      evaluatedGeometry: null
    }
  };
}

function stageResult(message, overrides = {}) {
  return {
    id: message.id,
    stageIndex: message.stageIndex,
    type: 'stage-result',
    positions: new Float32Array(message.positions),
    indices: new Uint32Array(message.indices),
    faces: message.faces,
    ...overrides
  };
}

function setup(options = {}) {
  FakeWorker.instances = [];
  const progress = [];
  const stack = new ModifierStack({
    workerFactory: () => new FakeWorker(),
    geometryFactory: result => ({ name: 'evaluated', positions: result.positions, indices: result.indices, dispose() { this.disposed = true; } }),
    onProgress: event => progress.push(event),
    ...options
  });
  return { stack, progress, workers: FakeWorker.instances };
}

test('ModifierStack splits a stack into ordered worker stages and reports progress', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([
    { id: 'mirror-a', type: 'mirror', enabled: true },
    { id: 'solidify-a', type: 'solidify', enabled: true }
  ]);
  const promise = stack.evaluate(mesh);
  assert.equal(stack.busy, true);
  assert.equal(workers.length, 1);
  const worker = workers[0];
  const first = worker.messages[0];
  assert.equal(first.type, 'evaluate-stage');
  assert.equal(first.stageIndex, 0);
  assert.equal(first.modifier.type, 'mirror');

  const mirroredPositions = new Float32Array([...first.positions, 2,0,0]);
  const mirroredIndices = new Uint32Array([0,1,2,0,2,3]);
  worker.emit(stageResult(first, { positions: mirroredPositions, indices: mirroredIndices, faces: null }));
  await new Promise(resolve => setTimeout(resolve, 0));

  const second = worker.messages[1];
  assert.equal(second.stageIndex, 1);
  assert.equal(second.modifier.type, 'solidify');
  assert.equal(second.positions.length, mirroredPositions.length);
  worker.emit(stageResult(second));
  const geometry = await promise;
  assert.equal(geometry.name, 'evaluated');
  assert.equal(mesh.geometry, geometry);
  assert.equal(mesh.userData.evaluatedGeometry, geometry);
  assert.equal(stack.busy, false);
  assert.equal(progress.at(-1).state, 'complete');
  assert.equal(progress.at(-1).progress, 100);
});

test('legacy Mirror stages inherit Bisect unless the user explicitly turned it off', async () => {
  const { stack, workers } = setup();
  const legacy = makeMesh([{ id: 'mirror-legacy', type: 'mirror', enabled: true }]);
  const pending = stack.evaluate(legacy);
  assert.equal(workers[0].messages[0].modifier.bisect, true);
  assert.equal(workers[0].messages[0].modifier.bisectFlip, false);
  stack.cancel();
  await assert.rejects(pending, { name: 'AbortError' });

  const explicitlyDisabled = makeMesh([{ id: 'mirror-legacy-off', type: 'mirror', bisect: false, enabled: true }]);
  const second = stack.evaluate(explicitlyDisabled);
  assert.equal(workers[1].messages[0].modifier.bisect, false);
  stack.cancel();
  await assert.rejects(second, { name: 'AbortError' });
});

test('ModifierStack cancellation terminates active worker and keeps previous geometry', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 3, enabled: true }]);
  const original = mesh.geometry;
  const promise = stack.evaluate(mesh);
  assert.equal(stack.busy, true);
  assert.equal(stack.cancel('Cancelled by user.'), true);
  await assert.rejects(promise, error => error.name === 'AbortError' && /Cancelled by user/.test(error.message));
  assert.equal(workers[0].terminated, true);
  assert.equal(mesh.geometry, original);
  assert.equal(mesh.userData.evaluatedGeometry, null);
  assert.equal(stack.busy, false);
  assert.equal(progress.at(-1).state, 'cancelled');
});

test('ModifierStack can create a fresh worker after cancellation', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const pending = stack.evaluate(mesh);
  stack.cancel();
  await assert.rejects(pending, { name: 'AbortError' });
  const next = stack.evaluate(mesh);
  assert.equal(workers.length, 2);
  assert.equal(workers[1].terminated, false);
  stack.cancel();
  await assert.rejects(next, { name: 'AbortError' });
});

test('ModifierStack preflight budget rejects a job before creating or posting to a worker', async () => {
  const { stack, workers } = setup({ budget: { tier: 'Mobile', maxWorkingBytes: 1, maxVertices: 1, maxTriangles: 1 } });
  const mesh = makeMesh([{ id: 'array', type: 'array', count: 20, enabled: true }]);
  await assert.rejects(stack.evaluate(mesh), /paused for Mobile safety/);
  assert.equal(workers.length, 0);
  assert.equal(stack.busy, false);
});

test('ModifierStack rejects a concurrent evaluation instead of racing geometry commits', async () => {
  const { stack } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const first = stack.evaluate(mesh);
  await assert.rejects(stack.evaluate(mesh), /already running/);
  stack.cancel();
  await assert.rejects(first, { name: 'AbortError' });
});

test('ModifierStack disposal cancels work and releases its worker', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const pending = stack.evaluate(mesh);
  stack.dispose();
  await assert.rejects(pending, { name: 'AbortError' });
  assert.equal(workers[0].terminated, true);
  assert.equal(stack.worker, null);
});

test('ModifierStack cancellation between stages discards partial buffers and keeps the prior mesh', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([
    { id: 'mirror', type: 'mirror', enabled: true },
    { id: 'solidify', type: 'solidify', enabled: true }
  ]);
  const original = mesh.geometry;
  const pending = stack.evaluate(mesh);
  const worker = workers[0];
  const first = worker.messages[0];
  worker.emit(stageResult(first, { faces: null }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(worker.messages.length, 2);
  assert.equal(worker.messages[1].stageIndex, 1);
  stack.cancel('Cancelled between stages.');
  await assert.rejects(pending, /Cancelled between stages/);
  assert.equal(mesh.geometry, original);
  assert.equal(mesh.userData.evaluatedGeometry, null);
  assert.equal(worker.terminated, true);
});

test('ModifierStack stage failure does not replace the last valid evaluated result', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([{ id: 'solidify', type: 'solidify', enabled: true }]);
  const original = mesh.geometry;
  const pending = stack.evaluate(mesh);
  workers[0].emit({ id: workers[0].messages[0].id, stageIndex: 0, type: 'stage-error', error: 'Unsafe shell topology.' });
  await assert.rejects(pending, /Unsafe shell topology/);
  assert.equal(mesh.geometry, original);
  assert.equal(mesh.userData.evaluatedGeometry, null);
  assert.equal(progress.at(-1).state, 'failed');
});

test('ModifierStack records inspectable input/output counts and elapsed time per successful stage', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([
    { id: 'mirror-a', type: 'mirror', axis: 'x', mergeDistance: 0.001, enabled: true },
    { id: 'array-a', type: 'array', count: 3, offset: [1,0,0], enabled: true }
  ]);
  const pending = stack.evaluate(mesh);
  const worker = workers[0];
  const first = worker.messages[0];
  worker.emit(stageResult(first, {
    positions: new Float32Array(15),
    indices: new Uint32Array(9),
    faces: null
  }));
  await new Promise(resolve => setTimeout(resolve, 0));
  const second = worker.messages[1];
  worker.emit(stageResult(second, {
    positions: new Float32Array(24),
    indices: new Uint32Array(18),
    faces: null
  }));
  await pending;

  const diagnostics = stack.getLastDiagnostics(mesh);
  assert.equal(diagnostics.length, 2);
  assert.deepEqual(diagnostics[0].input, { vertices: 4, triangles: 2 });
  assert.deepEqual(diagnostics[0].output, { vertices: 5, triangles: 3 });
  assert.equal(diagnostics[0].state, 'complete');
  assert.equal(diagnostics[0].settings, 'Axis X · Bisect on · Merge 0.001');
  assert.deepEqual(diagnostics[1].input, { vertices: 5, triangles: 3 });
  assert.deepEqual(diagnostics[1].output, { vertices: 8, triangles: 6 });
  assert.equal(diagnostics[1].settings, '3 copies · Offset (1, 0, 0)');
  assert.ok(diagnostics.every(item => Number.isFinite(item.elapsedMs) && item.elapsedMs >= 0));
  assert.equal(progress.at(-1).state, 'complete');
  assert.equal(progress.at(-1).stageDiagnostics.length, 2);
  assert.equal(progress.at(-1).stageDiagnostics[1].position, 2);
});

test('ModifierStack marks disabled stages as bypassed and reports unchanged counts', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'solidify-off', type: 'solidify', enabled: false, thickness: 0.2, offset: 0 }]);
  const pending = stack.evaluate(mesh);
  workers[0].emit(stageResult(workers[0].messages[0]));
  await pending;
  const [diagnostic] = stack.getLastDiagnostics(mesh);
  assert.equal(diagnostic.state, 'bypassed');
  assert.equal(diagnostic.enabled, false);
  assert.deepEqual(diagnostic.input, diagnostic.output);
  assert.equal(diagnostic.settings, 'Thickness 0.2 · Center');
});

test('ModifierStack keeps the last accepted diagnostics when a later evaluation is cancelled', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const first = stack.evaluate(mesh);
  workers[0].emit(stageResult(workers[0].messages[0], {
    positions: new Float32Array(27), indices: new Uint32Array(24)
  }));
  await first;
  const accepted = stack.getLastDiagnostics(mesh);
  assert.equal(accepted[0].output.vertices, 9);

  const second = stack.evaluate(mesh);
  stack.cancel('Do not commit partial diagnostics.');
  await assert.rejects(second, { name: 'AbortError' });
  assert.deepEqual(stack.getLastDiagnostics(mesh), accepted);
});

test('ModifierStack clears derived diagnostics when evaluated geometry is removed', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const pending = stack.evaluate(mesh);
  workers[0].emit(stageResult(workers[0].messages[0]));
  await pending;
  assert.equal(stack.getLastDiagnostics(mesh).length, 1);
  stack.clearEvaluation(mesh);
  assert.deepEqual(stack.getLastDiagnostics(mesh), []);
});

test('ModifierStack previews only the selected stage prefix without replacing the accepted stack result', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([
    { id: 'mirror-preview', type: 'mirror', enabled: true },
    { id: 'array-preview', type: 'array', count: 3, enabled: true },
    { id: 'solidify-preview', type: 'solidify', thickness: 0.2, enabled: true }
  ]);
  const acceptedGeometry = { name: 'accepted-final', dispose() { this.disposed = true; } };
  mesh.geometry = acceptedGeometry;
  mesh.userData.evaluatedGeometry = acceptedGeometry;
  stack.lastDiagnostics.set(mesh, [{ modifierId: 'accepted', input: {}, output: { vertices: 4, triangles: 2 }, delta: {} }]);
  const acceptedDiagnostics = stack.getLastDiagnostics(mesh);

  const pending = stack.previewStage(mesh, 1);
  assert.equal(stack.busy, true);
  assert.equal(workers[0].messages.length, 1);
  assert.equal(workers[0].messages[0].modifier.id, 'mirror-preview');
  workers[0].emit(stageResult(workers[0].messages[0], {
    positions: new Float32Array(15), indices: new Uint32Array(9), faces: null
  }));
  await new Promise(resolve => setTimeout(resolve, 0));
  assert.equal(workers[0].messages.length, 2);
  assert.equal(workers[0].messages[1].modifier.id, 'array-preview');
  workers[0].emit(stageResult(workers[0].messages[1], {
    positions: new Float32Array(24), indices: new Uint32Array(18), faces: null
  }));
  const previewGeometry = await pending;

  assert.equal(mesh.geometry, previewGeometry);
  assert.notEqual(mesh.geometry, acceptedGeometry);
  assert.equal(mesh.userData.evaluatedGeometry, acceptedGeometry, 'final stack geometry reference remains unchanged');
  assert.deepEqual(stack.getStagePreviewInfo(mesh), {
    stageIndex: 1, modifierId: 'array-preview', modifierType: 'array'
  });
  assert.deepEqual(stack.getLastDiagnostics(mesh), acceptedDiagnostics, 'preview does not replace accepted diagnostics');
  assert.equal(progress.at(-1).state, 'previewed');
  assert.equal(stack.busy, false);

  assert.equal(stack.restoreStagePreview(mesh), true);
  assert.equal(mesh.geometry, acceptedGeometry);
  assert.equal(previewGeometry.disposed, true);
  assert.equal(stack.getStagePreviewInfo(mesh), null);
  assert.equal(stack.isPreviewing, false);
  assert.equal(stack.restoreStagePreview(mesh), false);
});

test('ModifierStack switches stage previews by disposing the previous temporary geometry', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([
    { id: 'sub-first', type: 'subdivision', level: 1, enabled: true },
    { id: 'array-second', type: 'array', count: 2, enabled: true }
  ]);
  const original = mesh.geometry;
  const firstPending = stack.previewStage(mesh, 0);
  workers[0].emit(stageResult(workers[0].messages[0]));
  const firstPreview = await firstPending;
  assert.equal(mesh.geometry, firstPreview);

  const secondPending = stack.previewStage(mesh, 1);
  assert.equal(mesh.geometry, original, 'the first temporary stage is restored before the next prefix starts');
  assert.equal(firstPreview.disposed, true);
  workers[0].emit(stageResult(workers[0].messages[1]));
  await new Promise(resolve => setTimeout(resolve, 0));
  workers[0].emit(stageResult(workers[0].messages[2]));
  const secondPreview = await secondPending;
  assert.equal(mesh.geometry, secondPreview);
  assert.deepEqual(stack.getStagePreviewInfo(mesh), {
    stageIndex: 1, modifierId: 'array-second', modifierType: 'array'
  });
  stack.restoreStagePreview();
  assert.equal(mesh.geometry, original);
  assert.equal(secondPreview.disposed, true);
});

test('ModifierStack preview failure keeps the complete evaluated geometry visible', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([{ id: 'sub', type: 'subdivision', level: 1, enabled: true }]);
  const finalGeometry = { name: 'final', dispose() { this.disposed = true; } };
  mesh.geometry = finalGeometry;
  mesh.userData.evaluatedGeometry = finalGeometry;
  const pending = stack.previewStage(mesh, 0);
  workers[0].emit({ id: workers[0].messages[0].id, stageIndex: 0, type: 'stage-error', error: 'Preview is unsupported.' });
  await assert.rejects(pending, /Preview is unsupported/);
  assert.equal(mesh.geometry, finalGeometry);
  assert.equal(mesh.userData.evaluatedGeometry, finalGeometry);
  assert.equal(stack.getStagePreviewInfo(mesh), null);
  assert.equal(stack.busy, false);
});

test('A full modifier evaluation exits stage preview before committing the final stack', async () => {
  const { stack, workers } = setup();
  const mesh = makeMesh([
    { id: 'sub', type: 'subdivision', level: 1, enabled: true },
    { id: 'array', type: 'array', count: 2, enabled: true }
  ]);
  const previewPending = stack.previewStage(mesh, 0);
  workers[0].emit(stageResult(workers[0].messages[0]));
  const previewGeometry = await previewPending;
  const fullPending = stack.evaluate(mesh);
  assert.equal(previewGeometry.disposed, true);
  assert.equal(stack.getStagePreviewInfo(mesh), null);
  assert.notEqual(mesh.geometry, previewGeometry);
  const fullWorker = workers[0];
  const first = fullWorker.messages.at(-1);
  fullWorker.emit(stageResult(first));
  await new Promise(resolve => setTimeout(resolve, 0));
  const second = fullWorker.messages.at(-1);
  fullWorker.emit(stageResult(second));
  const finalGeometry = await fullPending;
  assert.equal(mesh.geometry, finalGeometry);
  assert.equal(mesh.userData.evaluatedGeometry, finalGeometry);
  assert.equal(stack.isPreviewing, false);
});


test('ModifierStack forwards inner subdivision progress with level and phase context', async () => {
  const { stack, progress, workers } = setup();
  const mesh = makeMesh([{ id: 'sub-progress', type: 'subdivision', level: 3, enabled: true }]);
  const pending = stack.evaluate(mesh);
  const worker = workers[0];
  worker.emit({
    id: worker.messages[0].id,
    stageIndex: 0,
    type: 'stage-progress',
    progress: 37.5,
    phase: 'Building shared edge topology',
    level: 2,
    levelCount: 3
  });
  const update = progress.at(-1);
  assert.equal(update.state, 'running');
  assert.equal(update.progress, 37.5);
  assert.equal(update.stageIndex, 0);
  assert.equal(update.stageCount, 1);
  assert.equal(update.phase, 'Building shared edge topology');
  assert.equal(update.level, 2);
  assert.equal(update.levelCount, 3);
  stack.cancel('Progress test complete.');
  await assert.rejects(pending, { name: 'AbortError' });
});
