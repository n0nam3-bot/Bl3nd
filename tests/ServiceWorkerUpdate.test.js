import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

const workerSource = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
const entrySource = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const mainSource = await readFile(new URL('../src/main.js', import.meta.url), 'utf8');
const searchSource = await readFile(new URL('../src/ui/CommandSearch.js', import.meta.url), 'utf8');
const styleSource = await readFile(new URL('../src/styles.css', import.meta.url), 'utf8');
const orderSource = await readFile(new URL('../src/modifiers/ModifierStackOrder.js', import.meta.url), 'utf8');
const catmullSource = await readFile(new URL('../src/modifiers/CatmullClark.js', import.meta.url), 'utf8');
const modifierWorkerSource = await readFile(new URL('../src/workers/modifier.worker.js', import.meta.url), 'utf8');
const modifierStackSource = await readFile(new URL('../src/modifiers/ModifierStack.js', import.meta.url), 'utf8');
const visibilitySource = await readFile(new URL('../src/core/ObjectVisibility.js', import.meta.url), 'utf8');
const uvMappingSource = await readFile(new URL('../src/core/UVMapping.js', import.meta.url), 'utf8');
const cameraObjectSource = await readFile(new URL('../src/core/CameraObject.js', import.meta.url), 'utf8');
const sceneLightObjectSource = await readFile(new URL('../src/core/SceneLightObject.js', import.meta.url), 'utf8');
const sceneExplorerSource = await readFile(new URL('../src/ui/SceneExplorer.js', import.meta.url), 'utf8');
const sceneExplorerModelSource = await readFile(new URL('../src/core/SceneExplorerModel.js', import.meta.url), 'utf8');
const duplicateSource = await readFile(new URL('../src/core/ObjectDuplicate.js', import.meta.url), 'utf8');
const objectRenameSource = await readFile(new URL('../src/core/ObjectRename.js', import.meta.url), 'utf8');
const sceneDocumentSource = await readFile(new URL('../src/core/SceneDocument.js', import.meta.url), 'utf8');
const materialSettingsSource = await readFile(new URL('../src/core/MaterialSettings.js', import.meta.url), 'utf8');
const sceneLightingSource = await readFile(new URL('../src/core/SceneLighting.js', import.meta.url), 'utf8');
const environmentMapAssetSource = await readFile(new URL('../src/core/EnvironmentMapAsset.js', import.meta.url), 'utf8');
const viewportVisualPolicySource = await readFile(new URL('../src/core/ViewportVisualPolicy.js', import.meta.url), 'utf8');
const cooperativeRestoreSource = await readFile(new URL('../src/core/CooperativeRestore.js', import.meta.url), 'utf8');
const modalTransformSource = await readFile(new URL('../src/operators/ModalTransform.js', import.meta.url), 'utf8');
const loopCutModalSource = await readFile(new URL('../src/operators/LoopCutModal.js', import.meta.url), 'utf8');
const bevelModalSource = await readFile(new URL('../src/operators/BevelModal.js', import.meta.url), 'utf8');
const faceOperationModalSource = await readFile(new URL('../src/operators/FaceOperationModal.js', import.meta.url), 'utf8');
const keyboardSource = await readFile(new URL('../src/input/KeyboardController.js', import.meta.url), 'utf8');
const separationSource = await readFile(new URL('../src/core/MeshSeparation.js', import.meta.url), 'utf8');
const rendererSelectionSource = await readFile(new URL('../src/core/RendererSelection.js', import.meta.url), 'utf8');
const sculptBrushSource = await readFile(new URL('../src/sculpt/SculptBrushes.js', import.meta.url), 'utf8');
const voxelRemeshSource = await readFile(new URL('../src/sculpt/VoxelRemesh.js', import.meta.url), 'utf8');
const localizedTopologySource = await readFile(new URL('../src/sculpt/LocalizedTopology.js', import.meta.url), 'utf8');
const localizedTopologyPreviewSource = await readFile(new URL('../src/sculpt/LocalizedTopologyPreview.js', import.meta.url), 'utf8');
const sculptTopologyWorkerSource = await readFile(new URL('../src/workers/sculpt-topology.worker.js', import.meta.url), 'utf8');
const sculptRemeshWorkerSource = await readFile(new URL('../src/workers/sculpt-remesh.worker.js', import.meta.url), 'utf8');
const commandBusSource = await readFile(new URL('../src/core/CommandBus.js', import.meta.url), 'utf8');
const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
const transformGizmoInputSource = await readFile(new URL('../src/core/TransformGizmoInput.js', import.meta.url), 'utf8');
const deviceCapabilitiesSource = await readFile(new URL('../src/core/DeviceCapabilities.js', import.meta.url), 'utf8');
const undoManagerSource = await readFile(new URL('../src/core/UndoManager.js', import.meta.url), 'utf8');
const snapshotStreamSource = await readFile(new URL('../src/core/SnapshotStream.js', import.meta.url), 'utf8');
const snapshotDecodeSource = await readFile(new URL('../src/core/SnapshotDecode.js', import.meta.url), 'utf8');
const undoSnapshotWorkerSource = await readFile(new URL('../src/workers/undo-snapshot.worker.js', import.meta.url), 'utf8');
const historyBranchConfirmationSource = await readFile(new URL('../src/core/HistoryBranchConfirmation.js', import.meta.url), 'utf8');
const historyLabelSource = await readFile(new URL('../src/core/HistoryLabel.js', import.meta.url), 'utf8');

class FakeRequest {
  constructor(input, init = {}) {
    const source = input instanceof FakeRequest
      ? input
      : { url: input instanceof URL ? input.href : String(input), method: input?.method || 'GET', mode: input?.mode || 'cors' };
    this.url = source.url;
    this.method = init.method || source.method || 'GET';
    this.mode = source.mode || init.mode || 'cors';
    this.cache = init.cache || source.cache || 'default';
  }
}

class FakeResponse {
  constructor(body, ok = true) {
    this.body = body;
    this.ok = ok;
    this.status = ok ? 200 : 503;
  }
  clone() { return new FakeResponse(this.body, this.ok); }
}

function createWorkerHarness({ fetchImpl = async () => new FakeResponse('fresh-page') } = {}) {
  const listeners = new Map();
  const openedCaches = [];
  const precacheRequests = [];
  const writes = [];
  const cacheEntries = new Map();
  const cache = {
    async addAll(requests) { precacheRequests.push(...requests); },
    async put(key, response) { cacheEntries.set(typeof key === 'string' ? key : key.url, response); },
    async match(key) {
      const normalized = typeof key === 'string' ? key : key.url;
      return cacheEntries.get(normalized) || (normalized === './index.html' ? new FakeResponse('offline-page') : undefined);
    }
  };
  const caches = {
    async open(name) { openedCaches.push(name); return cache; },
    async keys() { return openedCaches; },
    async delete() { return true; },
    async match(key) { return cache.match(key); }
  };
  const self = {
    location: new URL('https://example.test/Bl3nd/sw.js?v=0.1.280'),
    registration: { scope: 'https://example.test/Bl3nd/' },
    clients: { async claim() {} },
    addEventListener(type, listener) { listeners.set(type, listener); },
    async skipWaiting() {}
  };
  const fetchCalls = [];
  const fetch = async request => {
    fetchCalls.push(request);
    return fetchImpl(request);
  };

  vm.runInNewContext(workerSource, { self, caches, fetch, Request: FakeRequest, URL, Promise });
  return { listeners, openedCaches, precacheRequests, writes, fetchCalls, cache, FakeResponse };
}

test('app entry versions the worker URL and checks for updates on startup/foreground return', () => {
  assert.match(entrySource, /<meta name="app-release" content="0\.1\.280">/);
  assert.match(entrySource, /const APP_RELEASE = '0\.1\.280'/);
  assert.match(entrySource, /workerURL\.searchParams\.set\('v', APP_RELEASE\)/);
  assert.match(entrySource, /updateViaCache: 'none'/);
  assert.match(entrySource, /serviceWorkerRegistration\.update\(\)/);
  assert.match(styleSource, /numeric-pad\.bevel-mode #pad-bevel-segments-row\[hidden\]\s*,\s*\.numeric-pad\.bevel-mode #pad-bevel-profile-row\[hidden\]/);
  assert.match(entrySource, /addEventListener\('visibilitychange'/);
  assert.match(entrySource, /addEventListener\('focus'/);
  assert.match(entrySource, /addEventListener\('pageshow'/);
  assert.match(entrySource, /addEventListener\('controllerchange'/);
});



test('v0.1.116 auto-initializes WebGPU and keeps WebGL2 as a tested fallback', () => {
  assert.match(entrySource, /"three\/webgpu": "https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.180\.0\/build\/three\.webgpu\.js"/);
  assert.match(viewportSource, /static async create\(container, options = \{\}\)/);
  assert.match(viewportSource, /await import\('three\/webgpu'\)/);
  assert.match(viewportSource, /await renderer\.init\(\)/);
  assert.match(viewportSource, /createWebGL: \(\) => \{/);
  assert.match(mainSource, /await Viewport\.create\(/);
  assert.match(mainSource, /viewport\.rendererLabel/);
  assert.match(deviceCapabilitiesSource, /WEBGL_lose_context/);
  assert.match(workerSource, /src\/core\/RendererSelection\.js/);
  assert.match(workerSource, /src\/core\/StructureObject\.js/);
  assert.match(rendererSelectionSource, /WebGPU initialization failed/);
});

test('v0.1.117 exposes direct Sculpt controls and commits preview strokes through the undoable command path', () => {
  assert.match(entrySource, /id="sculpt-mode-btn"/);
  assert.match(entrySource, /id="mobile-sculpt-mode"/);
  assert.match(entrySource, /data-panel="sculpt"/);
  assert.match(entrySource, /id="panel-sculpt"/);
  assert.match(entrySource, /data-sculpt-brush="draw"/);
  assert.match(entrySource, /data-sculpt-brush="smooth"/);
  assert.match(entrySource, /id="sculpt-radius"/);
  assert.match(entrySource, /id="sculpt-strength"/);
  assert.match(mainSource, /commandBus\.register\('sculpt\.stroke'/);
  assert.match(mainSource, /viewport\.onSculptPointerStart/);
  assert.match(mainSource, /viewport\.onSculptPointerMove/);
  assert.match(mainSource, /viewport\.onSculptPointerEnd/);
  assert.match(mainSource, /cancelSculptOnEscape/);
  assert.match(mainSource, /sceneDocument\.updateMesh\(mesh\)/);
  assert.match(mainSource, /source\.faces, samples, settings, symmetryPlanes/);
  assert.match(mainSource, /Disable active modifiers before sculpting/);
  assert.match(viewportSource, /setSculptModeEnabled\(enabled\)/);
  assert.match(viewportSource, /raycastMeshAt\(x, y, mesh\)/);
  assert.match(sculptBrushSource, /MAX_DABS = 128/);
  assert.match(sculptBrushSource, /MAX_VERTICES = 50000/);
  assert.match(sculptBrushSource, /MAX_FACES = 100000/);
  assert.match(sculptBrushSource, /distancesWithinRadius/);
});

test('v0.1.122 routes mobile Sculpt settings through the List drawer instead of duplicate actionbar brushes', () => {
  const actionbar = entrySource.match(/<nav class="mobile-actionbar"[\s\S]*?<\/nav>/)?.[0] || '';
  assert.match(entrySource, /id="mobile-sculpt-mode"/);
  assert.doesNotMatch(actionbar, /data-sculpt-brush=/);
  for (const brush of ['draw', 'smooth', 'inflate', 'flatten', 'pinch', 'grab']) {
    assert.match(entrySource, new RegExp(`data-sculpt-brush="${brush}"`));
  }
  assert.match(mainSource, /function openMobilePropertiesTab\(name\)/);
  assert.match(mainSource, /openMobilePropertiesTab\('sculpt'\)/);
  assert.match(mainSource, /openMobilePropertiesTab\(sculptModeEnabled \? 'sculpt' : 'explorer'\)/);
  assert.match(mainSource, /classList\.add\('mobile-open'\)/);
  assert.match(styleSource, /\.mobile-actionbar\.sculpt-mode-active>button:not\(#mobile-sculpt-mode\):not\(#mobile-sculpt-cancel\):not\(#mobile-more\)\{display:none!important\}/);
  assert.match(mainSource, /classList\.toggle\('sculpt-mode-active', enabled\)/);
  assert.match(mainSource, /\$\$\('\[data-sculpt-brush\]'\)/);
});



test('v0.1.119 exposes object-local X/Y/Z Sculpt mirror symmetry controls and bounded reflection logic', () => {
  for (const axis of ['x', 'y', 'z']) {
    assert.match(entrySource, new RegExp(`data-sculpt-symmetry="${axis}"`));
    assert.match(mainSource, new RegExp(`dataset\\.sculptSymmetry`));
  }
  assert.match(entrySource, /Sculpt mirror symmetry axes/);
  assert.match(entrySource, /object's local orientation/);
  assert.match(styleSource, /\.sculpt-symmetry-grid button\.active/);
  assert.match(mainSource, /function sculptSymmetryPlanes\(matrixWorld\)/);
  assert.match(mainSource, /getNormalMatrix\(matrixWorld\)/);
  assert.match(mainSource, /symmetryPlanes: session\.symmetryPlanes/);
  assert.match(mainSource, /commandBus\.register\('sculpt\.stroke', async \(\{ mesh, samples, settings, symmetryPlanes \}/);
  assert.match(sculptBrushSource, /expandSymmetricSamplePaths/);
  assert.match(sculptBrushSource, /mergeMirroredDabs/);
  assert.match(sculptBrushSource, /MAX_DABS \/ Math\.max\(1, paths\.length\)/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.122 exposes six direct Sculpt brushes and routes them through the shared stroke pipeline', () => {
  for (const brush of ['draw', 'smooth', 'inflate', 'flatten', 'pinch', 'grab']) {
    assert.match(entrySource, new RegExp(`data-sculpt-brush="${brush}"`));
    assert.match(sculptBrushSource, new RegExp(`'${brush}'`));
  }
  assert.match(sculptBrushSource, /buildVertexNormals/);
  assert.match(sculptBrushSource, /Grab uses one immutable-source influence region/);
  assert.match(sculptBrushSource, /const signedDistance/);
  assert.match(mainSource, /function sculptBrushLabel/);
  assert.match(styleSource, /\.sculpt-brush-grid\{grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.122 exposes safe background Voxel Remesh controls and preserves the undoable scene path', () => {
  assert.match(entrySource, /id="sculpt-voxel-remesh"/);
  assert.match(entrySource, /id="sculpt-voxel-remesh-cancel"/);
  assert.match(entrySource, /id="sculpt-voxel-resolution"[^>]*min="16" max="64" step="4"/);
  assert.match(mainSource, /commandBus\.register\('sculpt\.voxel_remesh'/);
  assert.match(mainSource, /new Worker\(new URL\('\.\/workers\/sculpt-remesh\.worker\.js', import\.meta\.url\)/);
  assert.match(mainSource, /candidate\.validateTopology\(\{ allowSafeWarpedQuads: true \}\)/);
  assert.match(mainSource, /sceneDocument\.updateMesh\(mesh\)/);
  assert.match(mainSource, /cancelSculptRemesh/);
  assert.match(mainSource, /Sculpt topology job is running · cancel it before starting another stroke/);
  assert.match(voxelRemeshSource, /validateClosedTriangleMesh/);
  assert.match(voxelRemeshSource, /fillExterior/);
  assert.match(voxelRemeshSource, /extractSurface/);
  assert.match(voxelRemeshSource, /MAX_GRID_NODES = 600000/);
  assert.match(sculptRemeshWorkerSource, /voxelRemesh\(payload/);
  assert.match(workerSource, /src\/sculpt\/VoxelRemesh\.js/);
  assert.match(workerSource, /src\/workers\/sculpt-remesh\.worker\.js/);
});


test('v0.1.124 adds localized worker-based sculpt detail with one atomic Undo step', () => {
  assert.match(entrySource, /id="sculpt-dynamic-topology"[^>]*type="checkbox"/);
  assert.match(entrySource, /Live Local Detail/);
  assert.match(entrySource, /Distant mesh regions keep their existing topology/);
  assert.match(entrySource, /pointer updates are coalesced, only one worker runs at a time/);
  const strokeStart = mainSource.indexOf("commandBus.register('sculpt.stroke'");
  const remeshStart = mainSource.indexOf("commandBus.register('sculpt.voxel_remesh'");
  const strokeHandler = mainSource.slice(strokeStart, remeshStart);
  assert.match(strokeHandler, /async \(\{ mesh, samples, settings, symmetryPlanes \}/);
  assert.match(strokeHandler, /settings\?\.localizedDetail === true/);
  assert.match(strokeHandler, /await runSculptTopologyWorker/);
  assert.match(strokeHandler, /candidate\.validateTopology/);
  assert.match(strokeHandler, /mesh\.userData\.hem = committedMesh/);
  assert.match(mainSource, /localizedDetail: Boolean\(\$\('#sculpt-dynamic-topology'\)\?\.checked\)/);
  assert.match(mainSource, /new Worker\(new URL\('\.\/workers\/sculpt-topology\.worker\.js'/);
  assert.match(mainSource, /cancelSculptRemesh/);
  assert.match(localizedTopologySource, /segmentSegmentDistanceSquared/);
  assert.match(localizedTopologySource, /MAX_EDGE_PATH_TESTS/);
  assert.match(localizedTopologySource, /splitPointsByEdge/);
  assert.match(sculptTopologyWorkerSource, /refineLocalizedTopology\(payload/);
  assert.match(workerSource, /src\/sculpt\/LocalizedTopology\.js/);
  assert.match(workerSource, /src\/workers\/sculpt-topology\.worker\.js/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.126 exposes a direct mobile/desktop Sculpt Cancel that discards the preview or pending localized-detail worker', () => {
  assert.match(entrySource, /id="sculpt-stroke-cancel"[^>]*hidden/);
  assert.match(entrySource, /id="mobile-sculpt-cancel"[^>]*hidden/);
  assert.match(mainSource, /function syncSculptCancelUI\(\)/);
  assert.match(mainSource, /function cancelSculptOperation\(\)/);
  assert.match(mainSource, /const cancelledStroke = cancelSculptStroke\(\)/);
  assert.match(mainSource, /const cancelledWorker = activeSculptRemeshJob \? cancelSculptRemesh\(\) : false/);
  assert.match(mainSource, /restoreSculptPreview\(session\);[\s\S]*?syncSculptCancelUI\(\)/);
  assert.match(mainSource, /sculpt-stroke-cancel'\)\.addEventListener\('click', cancelSculptOperation/);
  assert.match(mainSource, /mobile-sculpt-cancel'\)\.addEventListener\('click', cancelSculptOperation/);
  assert.match(mainSource, /event\.key !== 'Escape' \|\| \(!sculptSession && !\(sculptModeEnabled && activeSculptRemeshJob\)\)/);
  assert.match(styleSource, /sculpt-mode-active>button:not\(#mobile-sculpt-mode\):not\(#mobile-sculpt-cancel\):not\(#mobile-more\)/);
  assert.match(styleSource, /#mobile-sculpt-cancel\[hidden\]/);
  assert.match(mainSource, /sculptTopologyPreviewScheduler\?\.cancel\(\)/);
});

test('v0.1.127 live preview retains bounded scheduling and v0.1.128 adds conservative local collapse', () => {
  assert.match(mainSource, /new LocalizedTopologyPreviewScheduler/);
  assert.match(mainSource, /delayMs:\s*180/);
  assert.match(mainSource, /scheduleLocalizedTopologyPreview\(sculptSession\)/);
  assert.match(mainSource, /scheduleLocalizedTopologyPreview\(session\)/);
  assert.match(mainSource, /applyLocalizedTopologyPreview/);
  assert.match(mainSource, /sculptTopologyPreviewScheduler\?\.cancel\(\)/);
  assert.match(mainSource, /session\.mesh\.geometry = geometry/);
  assert.match(mainSource, /candidate\.validateTopology/);
  assert.match(localizedTopologyPreviewSource, /this\.pending = \{ generation, payload, context \}/);
  assert.match(localizedTopologyPreviewSource, /active\.generation === this\.generation/);
  assert.match(localizedTopologyPreviewSource, /if \(this\.ready\) this\._pump\(\)/);
  assert.match(localizedTopologyPreviewSource, /active\?\.request\?\.cancel/);
  assert.match(localizedTopologyPreviewSource, /Only one worker may run at a time/);
  assert.match(localizedTopologySource, /collapseShortInteriorEdges/);
  assert.match(localizedTopologySource, /MAX_COLLAPSE_EDGES = 128/);
  assert.match(localizedTopologySource, /MAX_COLLAPSE_CANDIDATES = 2048/);
  assert.match(mainSource, /allowEdgeCollapse: false/);
  assert.match(workerSource, /src\/sculpt\/LocalizedTopologyPreview\.js/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.132 creates scene and history snapshots in bounded UI-yielding chunks', () => {
  assert.match(sceneDocumentSource, /async serialize\(options = \{\}\)/);
  assert.match(sceneDocumentSource, /async serializeChunked\(\{ yieldEvery = 2048/);
  assert.match(sceneDocumentSource, /this\.serializeQueue = new Promise/);
  assert.match(sceneDocumentSource, /async withSerializationQueue\(operation\)/);
  assert.match(sceneDocumentSource, /async restore\(data, options = \{\}\)[\s\S]*?return this\.withSerializationQueue/);
  assert.match(sceneDocumentSource, /const copyRows = async rows/);
  assert.match(sceneDocumentSource, /const copySet = async values/);
  assert.match(snapshotStreamSource, /export async function\* snapshotJsonChunks/);
  assert.match(snapshotStreamSource, /await yieldControl\(\)/);
  assert.match(undoManagerSource, /for await \(const chunk of snapshotJsonChunks\(snapshot\)\)/);
  assert.match(undoManagerSource, /compressor\.writable\.getWriter\(\)/);
  assert.match(workerSource, /src\/core\/SnapshotStream\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
});

test('v0.1.134 decodes stored history snapshots in a dedicated worker', () => {
  assert.match(undoManagerSource, /decodeSnapshotInWorker\(file, ref\)/);
  assert.match(undoManagerSource, /new Worker\(new URL\('\.\.\/workers\/undo-snapshot\.worker\.js', import\.meta\.url\), \{ type: 'module'/);
  assert.match(undoManagerSource, /worker\.postMessage\(\{ id, file, codec: ref\.codec, rawBytes: ref\.rawBytes \}\)/);
  assert.match(undoManagerSource, /SNAPSHOT_WORKER_FALLBACK/);
  assert.match(snapshotDecodeSource, /file\.stream\(\)/);
  assert.match(snapshotDecodeSource, /new DecompressionStream\('gzip'\)/);
  assert.match(snapshotDecodeSource, /new TextDecoder\('utf-8', \{ fatal: true \}\)/);
  assert.match(snapshotDecodeSource, /JSON\.parse\(jsonText\)/);
  assert.match(undoSnapshotWorkerSource, /decodeSnapshotFile\(file, \{ codec, rawBytes \}\)/);
  assert.match(workerSource, /\.\/src\/core\/SnapshotDecode\.js/);
  assert.match(workerSource, /\.\/src\/workers\/undo-snapshot\.worker\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
});

test('v0.1.135 hydrates snapshots cooperatively and swaps a complete staged scene atomically', () => {
  assert.match(sceneDocumentSource, /async restore\(data, options = \{\}\)/);
  assert.match(sceneDocumentSource, /hydrateHalfEdgeMeshCooperatively\(item, nextSelectionMode, restoreOptions\)/);
  assert.match(sceneDocumentSource, /buildRestoredGeometryDataCooperatively\(hem, restoreOptions\)/);
  assert.match(sceneDocumentSource, /const stagedObjects = \[\]/);
  assert.match(sceneDocumentSource, /resolveRestoredObjectSelection\([\s\S]*?objects: stagedObjects/);
  assert.match(sceneDocumentSource, /No await occurs during the swap/);
  assert.match(sceneDocumentSource, /commitStarted = true/);
  assert.match(sceneDocumentSource, /if \(!committed && commitStarted && previousState\)/);
  assert.match(sceneDocumentSource, /error\.name = 'AbortError'/);
  assert.match(sceneDocumentSource, /const disposeResource = resource => \{\s*try \{ resource\?\.dispose\?\.\(\); \}\s*catch/);
  assert.match(cooperativeRestoreSource, /export async function hydrateHalfEdgeMeshCooperatively/);
  assert.match(cooperativeRestoreSource, /export async function buildRestoredGeometryDataCooperatively/);
  assert.match(cooperativeRestoreSource, /await scheduler\.step\(\)/);
  assert.match(workerSource, /\.\/src\/core\/CooperativeRestore\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
});

test('v0.1.136 exposes undoable PBR material settings and restores them with scene snapshots', () => {
  assert.match(entrySource, /id="material-color" data-material-setting="color"/);
  assert.match(entrySource, /id="material-roughness"[^>]*data-material-setting="roughness"/);
  assert.match(entrySource, /id="material-metalness"[^>]*data-material-setting="metalness"/);
  assert.match(mainSource, /commandBus\.register\('object\.set_material'/);
  assert.match(mainSource, /run\('object\.set_material_slot', \{ settings: current, slotIndex: activeMaterialSlotIndex \}\)/);
  assert.match(mainSource, /run\('object\.set_texture_scale', \{ textureScale: value \}\)/);
  assert.match(mainSource, /if \(!changed\) \{[\s\S]*?materialColorInputValue\(restored\.color\)/);
  assert.match(sceneDocumentSource, /const materialSettings = this\.getMaterialSettings\(mesh\)/);
  assert.match(sceneDocumentSource, /roughness: materialSettings\.roughness/);
  assert.match(sceneDocumentSource, /metalness: materialSettings\.metalness/);
  assert.match(workerSource, /\.\/src\/core\/MaterialSettings\.js/);
  assert.match(materialSettingsSource, /export function normalizeMaterialSettings/);
  assert.match(materialSettingsSource, /export function applyMaterialSlotSettings/);
  assert.match(sceneDocumentSource, /materialSlotSettings: readMaterialSlotSettingsList\(mesh\.material\)/);
});

test('v0.1.129 stores bounded compressed Undo/Redo history in OPFS and restores it on startup', () => {
  assert.match(undoManagerSource, /HISTORY_SCHEMA = 2/);
  assert.match(undoManagerSource, /HISTORY_DIRECTORY = 'bl3nd-undo-v2'/);
  assert.match(undoManagerSource, /new CompressionStream\('gzip'\)/);
  assert.match(undoManagerSource, /snapshotJsonChunks\(snapshot\)/);
  assert.match(undoManagerSource, /await fileWriter\.write\(value\)/);
  assert.match(undoManagerSource, /transformBytes\(bytes, DecompressionStream\)/);
  assert.match(undoManagerSource, /maxMemoryBytes/);
  assert.match(undoManagerSource, /maxSnapshotBytes/);
  assert.match(undoManagerSource, /persistManifest/);
  assert.match(undoManagerSource, /cleanOrphanFiles/);
  assert.match(undoManagerSource, /async initialize\(\)/);
  assert.match(mainSource, /await undoManager\.initialize\(\)/);
  assert.match(mainSource, /maxBytes: capabilities\.undoHistoryMaxBytes/);
  assert.match(mainSource, /refreshUndoControls/);
  assert.match(deviceCapabilitiesSource, /undoHistoryMaxBytes:/);
  assert.match(deviceCapabilitiesSource, /undoHistoryMaxMemoryBytes:/);
  assert.match(commandBusSource, /Undo step not retained \(device history limit\)/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.130 exposes a persistent, selectable Undo/Redo timeline', async () => {
  const historyLabelSource = await readFile(new URL('../src/core/HistoryLabel.js', import.meta.url), 'utf8');
  assert.match(entrySource, /data-panel=\"history\"/);
  assert.match(entrySource, /id=\"panel-history\"/);
  assert.match(entrySource, /id=\"history-list\"/);
  assert.match(mainSource, /refreshHistoryPanel/);
  assert.match(mainSource, /undoManager\.jumpTo\(index\)/);
  assert.match(commandBusSource, /const objectName = String\(payload\.objectName \|\| payload\.document\?\.activeObject\?\.name \|\| ''\)\.trim\(\)/);
  assert.match(historyLabelSource, /withObjectContext\(label, payload\)/);
  assert.match(modalTransformSource, /const names = targets\.map/);
  assert.match(loopCutModalSource, /record\(targetLabel \? `Loop Cut/);
  assert.match(bevelModalSource, /record\(historyLabel, this\.before, after\)/);
  assert.match(faceOperationModalSource, /record\(targetLabel \? `\$\{label\}/);
  assert.match(mainSource, /data-history-index/);
  assert.match(mainSource, /if \(undoManager\.restoring\) throw new Error\('Wait for History to finish restoring the scene\.'\)/);
  assert.match(mainSource, /async undo\(\)\{if\(commandBus\.running \|\| undoManager\.restoring\)/);
  assert.match(mainSource, /async redo\(\)\{if\(commandBus\.running \|\| undoManager\.restoring\)/);
  assert.match(mainSource, /async jumpHistory\(index\)\{if\(commandBus\.running \|\| undoManager\.restoring\)/);
  assert.match(mainSource, /if\(undoManager\.restoring \|\| modifierStack\.busy/);
  assert.match(undoManagerSource, /getTimeline\(\)/);
  assert.match(undoManagerSource, /async jumpTo\(targetIndex, \{ statusMessage = null \} = \{\}\)/);
  assert.match(undoManagerSource, /createdAt: entry\.createdAt/);
  assert.match(commandBusSource, /describeHistoryAction\(name, \{ \.\.\.payload, objectName \}\)/);
  assert.match(workerSource, /src\/core\/HistoryLabel\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
  assert.ok(historyLabelSource.includes('Sculpt Stroke'));
});

test('v0.1.133 mobile History list clears the actionbar and has its own bounded scroll area', () => {
  assert.match(styleSource, /@media\s*\(max-width:650px\)\s*\{[\s\S]*?\.properties-panel\s*\{[^}]*display:flex[^}]*flex-direction:column[^}]*min-height:0[^}]*overflow:hidden/);
  assert.match(styleSource, /#panel-history:not\(\[hidden\]\)\s*\{[^}]*display:flex[^}]*flex-direction:column[^}]*min-height:0[^}]*overflow:hidden/);
  assert.match(styleSource, /#history-list\s*\{[^}]*flex:1 1 auto[^}]*min-height:0[^}]*max-height:none[^}]*overflow-y:auto/);
  assert.match(styleSource, /padding-bottom:calc\(70px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(styleSource, /scroll-padding-bottom:calc\(70px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(styleSource, /#history-list \.history-entry\s*\{[^}]*min-height:66px/);
  assert.match(entrySource, /id=\"history-list\"/);
  assert.match(entrySource, /class=\"mobile-actionbar\"/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});

test('latest repository release marker bypasses the app-shell cache', async () => {
  const harness = createWorkerHarness();
  let responsePromise;
  harness.listeners.get('fetch')({
    request: { method: 'GET', url: 'https://example.test/Bl3nd/version.json?check=123', mode: 'cors' },
    respondWith(promise) { responsePromise = promise; },
    waitUntil() {}
  });
  const response = await responsePromise;
  assert.equal(response.body, 'fresh-page');
  assert.equal(harness.fetchCalls.length, 1);
  assert.equal(harness.fetchCalls[0].cache, 'no-store');
  assert.equal(harness.openedCaches.length, 0);
});

test('CDN scripts and Wasm revalidate from the network before using runtime cache', async () => {
  const harness = createWorkerHarness();
  const url = 'https://cdn.example.test/three.module.js';
  await harness.cache.put(url, new harness.FakeResponse('stale-cached-module'));
  let responsePromise;
  harness.listeners.get('fetch')({
    request: { method: 'GET', url, mode: 'cors', destination: 'script' },
    respondWith(promise) { responsePromise = promise; },
    waitUntil() {}
  });

  const response = await responsePromise;
  assert.equal(response.body, 'fresh-page');
  assert.equal(harness.fetchCalls.length, 1);
  assert.equal(harness.fetchCalls[0].url, url);
  assert.equal((await harness.cache.match(url)).body, 'fresh-page');
  assert.ok(harness.openedCaches.includes('bl3nd-runtime-0.1.280'));
});

test('CDN runtime cache is used only as an offline fallback', async () => {
  const harness = createWorkerHarness({ fetchImpl: async () => { throw new Error('offline'); } });
  const url = 'https://cdn.example.test/three.module.js';
  await harness.cache.put(url, new harness.FakeResponse('cached-valid-module'));
  let responsePromise;
  harness.listeners.get('fetch')({
    request: { method: 'GET', url, mode: 'cors', destination: 'script' },
    respondWith(promise) { responsePromise = promise; },
    waitUntil() {}
  });

  const response = await responsePromise;
  assert.equal(response.body, 'cached-valid-module');
  assert.equal(harness.fetchCalls.length, 1);
});

test('startup diagnostics expose module location and stack; one-shot cache recovery preserves scene storage', () => {
  assert.match(entrySource, /const APP_RELEASE = '0\.1\.280'/);
  assert.match(entrySource, /async recover\(force = false\)/);
  assert.match(entrySource, /let recoveryStarted = false/);
  assert.match(entrySource, /\|\| recoveryStarted\) return false/);
  assert.match(entrySource, /__bl3nd_cache_reset/);
  assert.match(entrySource, /registration\.scope/);
  assert.match(entrySource, /name\.startsWith\('bl3nd-'\) \|\| name\.startsWith\('forge-'\)/);
  assert.match(entrySource, /context\.filename/);
  assert.match(entrySource, /event\.lineno/);
  assert.match(entrySource, /error\?\.stack/);
  assert.match(entrySource, /Retry with fresh app cache/);
  assert.match(styleSource, /\.loading-error\{max-height:min\(34vh,240px\);overflow:auto/);
  const recovery = entrySource.match(/async recover\(force = false\) \{([\s\S]*?)\n        \},\n        fail/);
  assert.ok(recovery, 'recovery routine should remain a bounded, isolated block');
  assert.doesNotMatch(recovery[1], /indexedDB|localStorage|navigator\.storage|SceneAutosave|OPFS/,
    'cache reset must not erase locally saved scenes or undo data');
  assert.match(entrySource, /if \(isSyntaxError && !alreadyRetried\) void window\.Bl3ndLoading\.recover\(false\)/);
});

test('Scene Explorer exposes searchable vertex, edge and face row selection', () => {
  assert.match(entrySource, /SEARCH COLLECTIONS \/ OBJECTS \/ VERTICES \/ EDGES \/ FACES/);
  assert.match(entrySource, /Vertex 003, Edge 004/);
  assert.match(mainSource, /explorer\.select_\$\{elementMode\}/);
  assert.match(mainSource, /registerExplorerElementSelection\('vertex'/);
  assert.match(mainSource, /registerExplorerElementSelection\('edge'/);
  assert.match(mainSource, /selectSceneExplorerElement/);
  assert.match(styleSource, /scene-explorer-element/);
});

test('workspace exposes current values, feature help, separate versions and a scene-preserving reset', () => {
  assert.match(mainSource, /bindNumericReadout/);
  assert.match(mainSource, /refreshRepositoryVersion/);
  assert.match(mainSource, /Reset Bl3nd to its default workspace/);
  assert.match(mainSource, /reset-workspace-panel-btn/);
  assert.match(mainSource, /Separate action or P.*P\/O View button switches projection/);
  assert.match(entrySource, /id=\"reset-workspace-panel-btn\"/);
  assert.match(mainSource, /Your current scene and model are kept/);
  assert.match(mainSource, /sceneAutosave\.clear\(\)/);
  assert.match(mainSource, /undoManager\.clear\(\)/);
  assert.match(mainSource, /Clear saved work and start a new scene/);
  assert.match(entrySource, /id="clear-saved-work-btn"/);
  assert.match(entrySource, /id="scene-help-hub"/);
  assert.match(entrySource, /id="modifier-help-hub"/);
  assert.doesNotMatch(mainSource, /const addHelp=/);
  assert.match(mainSource, /cursor.set',\{point:\[0,0,0\]\}/);
  assert.match(mainSource, /shading.set',\{mode:'solid'\}/);
  assert.match(entrySource, /id="app-version-badge"/);
  assert.match(entrySource, /id="running-version"/);
  assert.match(entrySource, /id="repository-version"/);
  assert.match(entrySource, /class="panel-help panel-help-hub"/);
  assert.match(entrySource, /id="scene-help-hub"[\s\S]*?Help\s*&amp; controls/);
  assert.match(entrySource, /<summary>Separate Selection<\/summary>[\s\S]*?Vertex Select, select every vertex[\s\S]*?Edge Select, select every edge around each complete face boundary/);
  assert.match(entrySource, /const editModeButton = document.getElementById\('edit-mode-btn'\)/);
  assert.match(entrySource, /mobileButton\.hidden = !editing/);
  assert.match(entrySource, /observer\.observe\(editModeButton, \{ attributes: true, attributeFilter: \['class'\] \}\)/);
  assert.match(entrySource, /id="modifier-help-hub"/);
  assert.doesNotMatch(entrySource, /<summary>Help · (?:Bevel|Loop Cut|Extrude and Inset)/);
});


test('mesh validation exposes detailed non-manifold and winding reports with explicit safe repair policy', async () => {
  const diagnosticsSource = await readFile(new URL('../src/core/TopologyDiagnostics.js', import.meta.url), 'utf8');
  const halfEdgeSource = await readFile(new URL('../src/core/HalfEdgeMesh.js', import.meta.url), 'utf8');
  assert.match(mainSource, /renderTopologyDiagnostics\(report, null/);
  assert.match(mainSource, /renderTopologyDiagnostics\(remaining, result/);
  assert.match(entrySource, /id="topology-diagnostics-panel"/);
  assert.match(entrySource, /id="topology-diagnostics-issues"/);
  assert.match(halfEdgeSource, /nonManifoldEdgeDetails/);
  assert.match(halfEdgeSource, /inconsistentWindingEdgeDetails/);
  assert.match(diagnosticsSource, /Preserved unchanged/);
  assert.match(diagnosticsSource, /Non-manifold edge fans/);
});

test('modifier stage inspector exposes non-destructive on-demand prefix preview and restore', async () => {
  const modifierStackSource = await readFile(new URL('../src/modifiers/ModifierStack.js', import.meta.url), 'utf8');
  const commandBusSource = await readFile(new URL('../src/core/CommandBus.js', import.meta.url), 'utf8');
  const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
  assert.match(mainSource, /modifierStack\.previewStage\(mesh, index\)/);
  assert.match(mainSource, /Preview output after this stage/);
  assert.match(mainSource, /Return to final result/);
  assert.match(mainSource, /modifierStack\.restoreStagePreview\(mesh\)/);
  assert.match(mainSource, /Temporary stage preview/);
  assert.match(modifierStackSource, /async previewStage\(mesh, stageIndex\)/);
  assert.match(modifierStackSource, /savedModifiers\.slice\(0, stageIndex \+ 1\)/);
  assert.match(modifierStackSource, /restoreStagePreview\(/);
  assert.match(modifierStackSource, /state: 'previewed'/);
  assert.match(commandBusSource, /onBeforeCommand/);
  assert.match(mainSource, /onBeforeCommand: async \(\{ name, payload, branchSensitive \}\)/);
  assert.match(mainSource, /viewport\.onBeforePick/);
  assert.match(viewportSource, /onBeforePick\?\.\(\{ x, y, event \}\)/);
  assert.match(viewportSource, /onBeforePick\?\.\(\{ x, y, event: null \}\)/);
});

test('new release derives fresh shell/runtime caches and bypasses HTTP cache for app-shell precache', async () => {
  const harness = createWorkerHarness();
  let installPromise;
  harness.listeners.get('install')({ waitUntil(promise) { installPromise = promise; } });
  await installPromise;

  assert.ok(harness.openedCaches.includes('bl3nd-shell-0.1.280'));
  assert.ok(harness.precacheRequests.length > 0);
  assert.ok(harness.precacheRequests.every(request => request.cache === 'reload'));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/index.html')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/main.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/modifiers/CatmullClark.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/EditOverlayStyle.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/SceneExplorerSelection.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/LocalViewState.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/ObjectSelectionLock.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/SceneLightObject.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/MaterialImageTexture.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/UVMapping.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/MeshSeparation.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/SnapshotDecode.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/CooperativeRestore.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/workers/undo-snapshot.worker.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/RendererSelection.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/sculpt/SculptBrushes.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/sculpt/VoxelRemesh.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/workers/sculpt-remesh.worker.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/operators/VertexBevelSegments.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/core/TopologyDiagnostics.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/modifiers/ModifierBudget.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/modifiers/ModifierStackOrder.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/modifiers/MirrorGeometry.js')));
  assert.ok(harness.precacheRequests.some(request => request.url.endsWith('/Bl3nd/src/modifiers/SolidifyGeometry.js')));
});

test('page navigation bypasses HTTP cache, returns the network page and stores an offline copy', async () => {
  const harness = createWorkerHarness();
  let responsePromise;
  const waitUntilPromises = [];
  harness.listeners.get('fetch')({
    request: { method: 'GET', url: 'https://example.test/Bl3nd/', mode: 'navigate' },
    respondWith(promise) { responsePromise = promise; },
    waitUntil(promise) { waitUntilPromises.push(promise); }
  });

  const response = await responsePromise;
  await Promise.all(waitUntilPromises);
  assert.equal(harness.fetchCalls.length, 1);
  assert.equal(harness.fetchCalls[0].cache, 'no-store');
  assert.equal(response.body, 'fresh-page');
  assert.ok(harness.openedCaches.includes('bl3nd-shell-0.1.280'));
});

test('offline navigation keeps the last cached app page available', async () => {
  const harness = createWorkerHarness({ fetchImpl: async () => { throw new Error('offline'); } });
  let responsePromise;
  harness.listeners.get('fetch')({
    request: { method: 'GET', url: 'https://example.test/Bl3nd/', mode: 'navigate' },
    respondWith(promise) { responsePromise = promise; },
    waitUntil() {}
  });

  const response = await responsePromise;
  assert.equal(response.body, 'offline-page');
});


test('mobile modifier panel exposes three large, named subdivision-level choices', () => {
  assert.match(mainSource, /SUBDIVISION LEVEL/);
  assert.match(mainSource, /getSubdivisionLevelOptions\(activeLevel\)/);
  assert.match(mainSource, /choice\.textContent=option\.label/);
  assert.match(mainSource, /choice\.setAttribute\('aria-pressed',String\(option\.selected\)\)/);
  assert.match(mainSource, /const previousValue = item\[field\]/);
  assert.match(mainSource, /item\[field\] = previousValue/);
  assert.match(mainSource, /More → Mods|More/);
  assert.match(styleSource, /\.modifier-level-button\[aria-pressed="true"\]/);
  assert.match(styleSource, /\.modifier-level-button\{min-height:46px/);
});


test('modifier panel exposes Mirror bisect, side flip and center-plane merge distance', () => {
  assert.match(mainSource, /addField\('Merge Distance','mergeDistance',clampMirrorMergeDistance\(mod\.mergeDistance\)/);
  assert.match(entrySource, /Bisect keeps one modeled half before reflecting/);
  assert.match(entrySource, /Flip retained side selects the preferred negative side when both halves contain geometry/);
  assert.match(mainSource, /addToggleField\('Bisect at center plane','bisect'/);
  assert.match(mainSource, /field === 'mergeDistance' \? clampMirrorMergeDistance\(value\)/);
  assert.match(mainSource, /DEFAULT_MIRROR_MERGE_DISTANCE|clampMirrorMergeDistance/);
});


test('mobile Solidify card exposes touch-sized Thickness and Inside/Center/Outside controls', () => {
  assert.match(mainSource, /SHELL POSITION/);
  assert.match(mainSource, /INSIDE/);
  assert.match(mainSource, /CENTER/);
  assert.match(mainSource, /OUTSIDE/);
  assert.match(mainSource, /solidify-position-button/);
  assert.match(mainSource, /clampSolidifyThickness\(value\)/);
  assert.match(mainSource, /clampSolidifyOffset\(value\)/);
  assert.match(styleSource, /\.solidify-position-button\{[^}]*min-height:40px/);
  assert.match(styleSource, /\.solidify-position-button\{min-height:46px/);
});


test('modifier add/toggle/remove/update restore previous stack state after worker rejection', () => {
  assert.match(mainSource, /const modifier = modifierStack\.add\(mesh, type\)/);
  assert.match(mainSource, /filter\(item => item\.id !== modifier\.id\)/);
  assert.match(mainSource, /modifiers\.splice\(index, 0, removed\)/);
  assert.match(mainSource, /item\.enabled = previousValue/);
  assert.match(mainSource, /item\[field\] = previousValue/);
  assert.match(mainSource, /refreshModifiers\(\);\s*throw error/);
});


test('modifier panel exposes staged progress, an explicit cancel action and device-limit feedback', () => {
  const htmlSource = entrySource;
  assert.match(htmlSource, /id="modifier-progress-panel"/);
  assert.match(htmlSource, /id="modifier-cancel-btn"/);
  assert.match(mainSource, /onProgress: updateModifierProgress/);
  assert.match(mainSource, /modifierStack\.cancel\('Cancelled by user/);
  assert.match(mainSource, /getModifierBudget\(capabilities\)/);
  assert.match(mainSource, /isIndeterminate/);
  assert.match(styleSource, /modifier-progress-sweep/);
  assert.match(mainSource, /AbortError/);
  assert.match(mainSource, /function assertStableModelForModifiers\(\)/);
  assert.match(mainSource, /Apply or cancel the active modeling operation before evaluating modifiers/);
  assert.match(styleSource, /\.modifier-progress-panel/);
  assert.match(styleSource, /@media\(max-width:650px\).*modifier-progress-heading button/s);
});


test('Subdivision exposes chunked inner-loop progress and level/phase details', () => {
  assert.match(catmullSource, /export function\* subdivideCatmullClarkSteps/);
  assert.match(catmullSource, /yield \{ progress:/);
  assert.match(modifierWorkerSource, /WORK_CHUNK_SIZE = 2048/);
  assert.match(modifierWorkerSource, /type: 'stage-progress'/);
  assert.match(modifierWorkerSource, /await new Promise\(resolve => setTimeout\(resolve, 0\)\)/);
  assert.match(modifierStackSource, /message\.type === 'stage-progress'/);
  assert.match(modifierStackSource, /levelCount: Number\.isInteger\(message\.levelCount\)/);
  assert.match(mainSource, /const level = info\.level && info\.levelCount/);
  assert.match(mainSource, /const phase = info\.phase/);
});

test('modifier cards expose touch/mouse drag handles with transactional direct-position commands', () => {
  assert.match(mainSource, /className = 'modifier-drag-handle'/);
  assert.match(mainSource, /bindModifierDragHandle\(dragHandle, card, mod\.id/);
  assert.match(mainSource, /addEventListener\('pointerdown'/);
  assert.match(mainSource, /distance < 7/);
  assert.match(mainSource, /addEventListener\('pointermove'/);
  assert.match(mainSource, /addEventListener\('pointercancel'/);
  assert.match(mainSource, /addEventListener\('keydown', onKeyDown, true\)/);
  assert.match(mainSource, /run\('modifier\.move_to'/);
  assert.match(mainSource, /commandBus\.register\('modifier\.move_to'/);
  assert.match(mainSource, /modifierStack\.busy/);
  assert.match(mainSource, /resolveModifierDropIndex/);
  assert.match(orderSource, /export function moveModifierToIndex\(/);
  assert.match(orderSource, /export async function moveModifierToIndexAndEvaluate\(/);
  assert.match(styleSource, /\.modifier-drag-handle[^}]*touch-action:none/);
  assert.match(styleSource, /\.modifier-card\.is-drop-before/);
  assert.match(styleSource, /\.modifier-card\.is-drop-after/);
});

test('modifier cards expose safe per-stage reordering and visible stack diagnostics', () => {
  assert.match(mainSource, /commandBus\.register\('modifier\.move'/);
  assert.match(mainSource, /reorderModifierAndEvaluate\(/);
  assert.match(mainSource, /catch \(error\) \{\s*refreshModifiers\(\);\s*throw error;/);
  assert.match(orderSource, /mesh\.userData\.modifiers = reordered\.modifiers/);
  assert.match(orderSource, /mesh\.userData\.modifiers = previousModifiers/);
  assert.match(mainSource, /Move .* earlier in the stack/);
  assert.match(mainSource, /Move .* later in the stack/);
  assert.match(mainSource, /modifier-stack-summary/);
  assert.match(mainSource, /ENABLED.*BYPASSED/s);
  assert.match(styleSource, /\.modifier-order-button/);
  assert.match(styleSource, /\.modifier-stack-summary/);
});


test('modifier cards expose expandable per-stage input/output and timing inspection', () => {
  assert.match(mainSource, /getLastDiagnostics\(mesh\)/);
  assert.match(mainSource, /Inspect last accepted stage output/);
  assert.match(mainSource, /INPUT/);
  assert.match(mainSource, /OUTPUT/);
  assert.match(mainSource, /STAGE TIME/);
  assert.match(mainSource, /worker round-trip/);
  assert.match(mainSource, /Stage previews re-run only the stack prefix/);
  assert.match(styleSource, /modifier-stage-preview-banner/);
  assert.match(styleSource, /\.modifier-stage-inspector/);
  assert.match(styleSource, /@media\(max-width:650px\).*modifier-stage-inspector>summary/s);
});


test('Scene Explorer exposes object visibility toggles and a scene-wide reveal action', () => {
  assert.match(entrySource, /id="scene-explorer-reveal-all"/);
  assert.match(mainSource, /commandBus\.register\('explorer\.toggle_visibility'/);
  assert.match(mainSource, /commandBus\.register\('object\.reveal_all'/);
  assert.match(mainSource, /Finish or cancel the active modeling operation before changing object visibility/);
  assert.match(mainSource, /Finish or cancel the active modeling operation before revealing hidden objects/);
  assert.match(mainSource, /setSceneObjectVisible/);
  assert.match(mainSource, /revealHiddenSceneObjects/);
  assert.match(visibilitySource, /scene\.selectedObjects/);
  assert.match(visibilitySource, /scene\.mode = 'object'/);
  assert.match(visibilitySource, /object\.visible = true/);
  assert.match(styleSource, /scene-explorer-visibility/);
  assert.match(styleSource, /scene-explorer-reveal/);
});


test('hidden meshes are excluded from viewport picking, cursor placement and region selection', async () => {
  const viewportSource = await readFile(new URL('../src/ui/Viewport.js', import.meta.url), 'utf8');
  const selectionSource = await readFile(new URL('../src/operators/SelectionOperators.js', import.meta.url), 'utf8');
  assert.ok((viewportSource.match(/getVisibleSceneMeshes\(/g) || []).length >= 4, 'ray, cursor and region-pick paths must share the inherited-visibility mesh resolver');
  assert.match(viewportSource, /isViewportObjectVisible\(object\)/);
  assert.match(selectionSource, /isObjectHierarchyVisible\(mesh\)/);
});


test('Object duplication copies the selected Object Mode group into one transactional Move modal', () => {
  assert.match(duplicateSource, /getDuplicableObjects/);
  assert.match(sceneDocumentSource, /duplicateSelectedObjects\(\)/);
  assert.match(sceneDocumentSource, /new HalfEdgeMesh\(sourceHem\.positions, sourceHem\.faces\)/);
  assert.match(sceneDocumentSource, /sourceEvaluated\?\.clone\?\./);
  assert.match(sceneDocumentSource, /JSON\.parse\(JSON\.stringify\(modifiers\)\)/);
  assert.match(sceneDocumentSource, /makeDuplicateObjectName/);
  assert.match(modalTransformSource, /async begin\(type, pointer = null, \{ beforeSnapshot = null, undoLabel = null \} = \{\}\)/);
  assert.match(modalTransformSource, /this\.before = beforeSnapshot \|\| await this\.document\.serialize\(\)/);
  assert.match(mainSource, /commandBus\.register\('object\.duplicate'/);
  assert.match(mainSource, /sceneDocument\.duplicateSelectedObjects\(\)/);
  assert.match(mainSource, /beginTransformModal\('move',[\s\S]*?beforeSnapshot, checkpoint: false, undoLabel: `Duplicate/);
  assert.match(mainSource, /commandBus\.register\('transform\.modal_confirm'/);
  assert.match(keyboardSource, /key==='d'[\s\S]*?object\.duplicate/);
  assert.match(mainSource, /Finish or cancel the active modeling operation before duplicating objects/);
  assert.match(searchSource, /duplicate-object/);
  assert.match(workerSource, /'\.\/src\/core\/ObjectDuplicate\.js'/);
});


test('Object Mode rename uses a validated unique-name policy and is available through F2/search/list', async () => {
  assert.match(objectRenameSource, /normalizeObjectName/);
  assert.match(objectRenameSource, /makeUniqueObjectName/);
  assert.match(mainSource, /commandBus\.register\('object\.rename'/);
  assert.match(mainSource, /makeUniqueObjectName\(requestedName, sceneDocument\.objects, target\)/);
  assert.match(mainSource, /globalThis\.prompt\('Rename Object'/);
  assert.doesNotMatch(mainSource, /target\.visible === false/);
  const explorerSource = await readFile(new URL('../src/ui/SceneExplorer.js', import.meta.url), 'utf8');
  assert.match(explorerSource, /rename-object/);
  assert.match(explorerSource, /this\.dispatch\?\.\('object\.rename', \{ object \}\)/);
  assert.match(keyboardSource, /key==='f2'[\s\S]*?object\.rename/);
  assert.match(searchSource, /rename-active-object/);
  assert.match(workerSource, /'\.\/src\/core\/ObjectRename\.js'/);
});


test('Separate Selected Faces is transactional, searchable, shortcut-accessible and copies object state', () => {
  assert.match(separationSource, /new HalfEdgeMesh\(compactPositions, compactFaces\)/);
  assert.match(separationSource, /hem\.selectionMode !== 'face'/);
  assert.match(sceneDocumentSource, /separateSelectedFaces\(\)/);
  assert.match(sceneDocumentSource, /makeUniqueObjectName\(`\$\{baseObjectName\}\.001`/);
  assert.match(sceneDocumentSource, /separated\.position\.copy\(source\.position\)/);
  assert.match(sceneDocumentSource, /separated\.quaternion\.copy\(source\.quaternion\)/);
  assert.match(sceneDocumentSource, /separated\.scale\.copy\(source\.scale\)/);
  assert.match(sceneDocumentSource, /JSON\.parse\(JSON\.stringify\(source\.userData\.modifiers/);
  assert.match(mainSource, /commandBus\.register\('mesh\.separate_faces'/);
  assert.match(mainSource, /Finish or cancel the active modeling operation before separating faces/);
  assert.match(keyboardSource, /key==='p'.*mesh\.separate_faces/);
  assert.match(searchSource, /separate-faces.*mesh\.separate_faces/);
});


test('v0.1.128 keeps Sculpt controls compact behind one closed-by-default help hub', () => {
  const sculptPanel = entrySource.match(/<section class="panel-content" id="panel-sculpt" hidden>([\s\S]*?)<\/section>/)?.[1] || '';
  assert.match(sculptPanel, /<details id="sculpt-help-hub" class="panel-help panel-help-hub">/);
  assert.match(sculptPanel, /<summary>ⓘ Help &amp; sculpting<\/summary>/);
  assert.doesNotMatch(sculptPanel, /<details id="sculpt-help-hub"[^>]*\sopen/);
  assert.match(sculptPanel, /Brushes &amp; stroke controls/);
  assert.match(sculptPanel, /Live Local Detail/);
  assert.match(sculptPanel, /Voxel Remesh/);
  assert.doesNotMatch(sculptPanel, /sculpt-dynamic-note|sculpt-remesh-note|CURRENT LIMITS/);
});


test('v0.1.131 confirms before discarding the Redo branch and leaves non-undoable actions available', () => {
  assert.match(commandBusSource, /const accepted = await this\.onBeforeCommand\?\.\(\{ name, payload, recordUndo: entry\.recordUndo, branchSensitive: entry\.branchSensitive \}\)/);
  assert.match(commandBusSource, /if \(accepted === false\) return false/);
  assert.match(commandBusSource, /branchSensitive: options\.branchSensitive \?\? recordUndo/);
  assert.match(mainSource, /if \(branchSensitive && undoManager\.canRedo\)/);
  assert.match(mainSource, /confirmHistoryBranchChange\(/);
  for (const command of ['mesh.face_operation_confirm', 'mesh.bevel_confirm', 'mesh.loop_cut_confirm', 'transform.modal_confirm']) {
    const at = mainSource.indexOf(`commandBus.register('${command}'`);
    const next = mainSource.indexOf('\n  commandBus.register(', at + 1);
    const tail = mainSource.slice(at, next > at ? next : at + 4000);
    assert.match(tail, /recordUndo: false, branchSensitive: true/);
  }
  assert.match(mainSource, /commandBus\.register\('model\.import'/);
  assert.match(mainSource, /run\('model\.import',\{file\}\)/);
  assert.match(historyLabelSource, /Import Model/);
  assert.match(mainSource, /Change cancelled · restored scene and Redo history kept/);
  assert.match(mainSource, /onBeforeCommand: async \(\{ name, payload, branchSensitive \}\) =>/);
  assert.match(historyBranchConfirmationSource, /permanently discard \$\{steps\} currently available in Redo/);
  assert.match(historyBranchConfirmationSource, /if \(typeof confirm !== 'function'\) return false/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.138 keeps the grid visible from all angles and selection never alters Base Color', () => {
  assert.match(viewportSource, /new THREE\.GridHelper\(100, 50,/);
  assert.match(viewportSource, /new THREE\.GridHelper\(100, 10,/);
  assert.match(viewportSource, /this\.gridFine\.visible = next === 'fine'/);
  assert.match(viewportSource, /this\.gridCoarse\.visible = next === 'coarse'/);
  assert.match(viewportSource, /this\.updateGroundGridDetail\(\)/);
  assert.match(viewportVisualPolicySource, /export function chooseGroundGridDetail/);
  assert.match(viewportSource, /import \{ chooseGroundGridDetail, STUDIO_KEY_CASTS_SHADOWS, VIEWPORT_STUDIO_LIGHTING \} from '\.\.\/core\/ViewportVisualPolicy\.js'/);
  assert.match(viewportSource, /renderer\.toneMapping = THREE\.NoToneMapping/);
  assert.match(viewportSource, /renderer\.toneMappingExposure = 1/);
  assert.match(viewportSource, /VIEWPORT_STUDIO_LIGHTING/);
  assert.doesNotMatch(sceneDocumentSource, /emissive\.setHex\(/);
  assert.match(sceneDocumentSource, /new THREE\.BoxHelper\(item,/);
  assert.match(materialSettingsSource, /setHex\(settings\.color, MATERIAL_COLOR_SPACE\)/);
  assert.match(materialSettingsSource, /getHex\?\.\(MATERIAL_COLOR_SPACE\)/);
  assert.match(workerSource, /\.\/src\/core\/ViewportVisualPolicy\.js/);
});


test('v0.1.142 exposes undoable scene lighting controls and persists them in snapshots', () => {
  assert.match(entrySource, /id="lighting-hemisphere"/);
  assert.match(entrySource, /id="lighting-key"/);
  assert.match(entrySource, /id="lighting-fill"/);
  assert.match(entrySource, /id="lighting-key-x"/);
  assert.match(entrySource, /id="lighting-key-y"/);
  assert.match(entrySource, /id="lighting-key-z"/);
  for (const id of ['lighting-hemisphere-sky-color', 'lighting-hemisphere-ground-color', 'lighting-key-color', 'lighting-fill-color']) assert.match(entrySource, new RegExp(`id=\"${id}\" type=\"color\"`));
  assert.match(mainSource, /commandBus\.register\('scene\.set_lighting'/);
  assert.match(mainSource, /sceneDocument\.setLightingSettings\(settings\)/);
  assert.match(mainSource, /viewport\.setLightingSettings\(updated\)/);
  assert.match(mainSource, /run\('scene\.set_lighting'/);
  assert.match(historyLabelSource, /'scene\.set_lighting': 'Adjust Scene Lighting'/);
  assert.match(sceneDocumentSource, /lightingSettings: this\.getLightingSettings\(\)/);
  assert.match(sceneDocumentSource, /normalizeSceneLighting\(data\.lightingSettings \|\| DEFAULT_SCENE_LIGHTING\)/);
  assert.match(viewportSource, /setLightingSettings\(settings\)/);
  assert.match(viewportSource, /this\.stageLights\.key\.position\.set\(\.\.\.normalized\.keyPosition\)/);
  assert.match(viewportSource, /hemisphere\.color\.setHex\(normalized\.hemisphereSkyColor\)/);
  assert.match(viewportSource, /hemisphere\.groundColor\.setHex\(normalized\.hemisphereGroundColor\)/);
  assert.match(viewportSource, /key\.color\.setHex\(normalized\.keyColor\)/);
  assert.match(viewportSource, /fill\.color\.setHex\(normalized\.fillColor\)/);
  assert.match(mainSource, /hemisphereSkyColor: \$\('#lighting-hemisphere-sky-color'\)/);
  assert.match(mainSource, /fillColor: \$\('#lighting-fill-color'\)/);
  assert.match(entrySource, /id="lighting-environment"/);
  assert.match(mainSource, /environmentIntensity: Number\(\$\('#lighting-environment'\)\.value\)/);
  assert.match(viewportSource, /this\.scene\.environment = environment/);
  assert.match(viewportSource, /this\.scene\.environmentIntensity = normalized\.environmentIntensity/);
  assert.match(viewportSource, /this\.scene\.environment = normalized\.environmentIntensity > 0 \? activeEnvironment : null/);
  assert.match(viewportSource, /environment\.mapping = THREE\.EquirectangularReflectionMapping/);
  assert.match(viewportSource, /createStudioEnvironmentPixels\(normalized\)/);
  assert.match(viewportSource, /this\.studioEnvironmentTexture\?\.dispose\(\)/);
  assert.match(viewportSource, /environmentPaletteChanged = Boolean\(previous\)/);
  assert.match(sceneLightingSource, /export function normalizeSceneLighting/);
  assert.match(workerSource, /\.\/src\/core\/SceneLighting\.js/);
});



test('v0.1.143 imports every scene-lighting helper used by the viewport', () => {
  const lightingImport = viewportSource.match(/import\s+\{([^}]+)\}\s+from\s+['"]\.\.\/core\/SceneLighting\.js['"]/);
  assert.ok(lightingImport, 'Viewport.js must import SceneLighting helpers');
  for (const helper of ['DEFAULT_SCENE_LIGHTING', 'normalizeSceneLighting', 'sameSceneLighting']) {
    assert.match(lightingImport[1], new RegExp(`\\b${helper}\\b`));
  }
  assert.match(viewportSource, /this\.setLightingSettings\(DEFAULT_SCENE_LIGHTING\)/);
  assert.match(viewportSource, /normalizeSceneLighting\(settings\)/);
  assert.match(viewportSource, /sameSceneLighting\(normalized, this\.lightingSettings\)/);
});


test('v0.1.145 explains Key Light axes and uses the standard panel heading style', () => {
  assert.match(entrySource, /class="panel-heading section-gap">KEY LIGHT DIRECTION<\/div>/);
  assert.match(entrySource, /These coordinates place the Key Light around the world origin/);
  assert.match(entrySource, /X moves it left\/right, Y front\/back, and Z down\/up/);
  assert.match(entrySource, /<small>LEFT \/ RIGHT<\/small>/);
  assert.match(entrySource, /<small>FRONT \/ BACK<\/small>/);
  assert.match(entrySource, /<small>DOWN \/ UP<\/small>/);
  assert.match(styleSource, /\.lighting-direction-grid label>span/);
  assert.match(styleSource, /\.lighting-direction-grid label>span>small/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.146 provides independent scene cameras with persistent settings and an in-hub help topic', () => {
  assert.match(workerSource, /\.\/src\/core\/CameraObject\.js/);
  assert.match(sceneDocumentSource, /this\.cameras = \[\]/);
  assert.match(sceneDocumentSource, /cameras: this\.cameras\.map\(camera => \(\{[\s\S]*?serializeCameraObject\(camera\)/);
  assert.match(sceneDocumentSource, /this\.activeCamera = this\.cameras\[activeCameraIndex\]/);
  assert.match(sceneDocumentSource, /for \(const cameraRecord of Array\.isArray\(data\.cameras\)/);
  assert.match(mainSource, /commandBus\.register\('scene\.camera\.add'/);
  assert.match(mainSource, /commandBus\.register\('scene\.camera\.set'/);
  assert.match(mainSource, /commandBus\.register\('scene\.camera\.rename'/);
  assert.doesNotMatch(mainSource, /commandBus\.register\('scene\.camera\.set_selection_lock'/);
  assert.doesNotMatch(cameraObjectSource, /selectionLocked/);
  assert.match(mainSource, /commandBus\.register\('view\.camera'/);
  assert.match(mainSource, /commandBus\.register\('view\.camera\.exit'/);
  assert.match(mainSource, /viewport\.exitCameraView\(\)/);
  assert.match(viewportSource, /enterCameraView\(camera\)/);
  assert.match(viewportSource, /exitCameraView\(\)/);
  assert.match(searchSource, /command:'scene\.camera\.add'/);
  assert.match(searchSource, /command:'view\.camera'/);
  assert.doesNotMatch(entrySource, /id="camera-add"/);
  assert.match(entrySource, /data-command="add_camera"/);
  assert.match(entrySource, /id="add-menu-btn"/);
  assert.match(entrySource, /id="mobile-add"/);
  assert.match(entrySource, /data-camera-transform="position"/);
  assert.match(entrySource, /data-camera-transform="rotation"/);
  assert.match(entrySource, /id="camera-fov"/);
  assert.match(entrySource, /CAMERA SETTINGS/);
  assert.doesNotMatch(entrySource, /Add Camera<\/button>/);
  const sceneHelpStart = entrySource.indexOf('id="scene-help-hub"');
  const cameraHelp = entrySource.indexOf('<summary>Camera objects</summary>');
  const sculptPanel = entrySource.indexOf('id="panel-sculpt"');
  assert.ok(sceneHelpStart >= 0 && cameraHelp > sceneHelpStart && cameraHelp < sculptPanel, 'camera help must remain inside Scene → Help & controls');
  assert.match(historyLabelSource, /'scene\.camera\.add': 'Add Camera'/);
  assert.match(historyLabelSource, /'scene\.camera\.set': 'Adjust Camera'/);
  assert.match(historyLabelSource, /'scene\.camera\.rename': 'Rename Camera'/);
  assert.doesNotMatch(historyLabelSource, /scene\.camera\.set_selection_lock/);
  assert.match(historyLabelSource, /'scene\.camera\.remove': 'Delete Camera'/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.148 exposes a confirmed per-camera Delete action in the Scene Explorer', async () => {
  const explorerSource = await readFile(new URL('../src/ui/SceneExplorer.js', import.meta.url), 'utf8');
  assert.match(explorerSource, /dataset\.explorerAction = 'delete-camera'/);
  assert.match(explorerSource, /globalThis\.confirm\(`Delete scene camera/);
  assert.match(explorerSource, /this\.dispatch\?\.\('scene\.camera\.remove', \{ camera \}\)/);
  assert.ok(styleSource.includes('.scene-explorer-camera-row .scene-explorer-select{flex:1;width:auto;min-height:40px}'));
  assert.match(styleSource, /\.scene-explorer-camera-delete:hover/);
});

test('v0.1.148 exposes Camera as a directly clickable Add radial-wheel option on desktop and mobile', () => {
  assert.match(mainSource, /\['Camera','add_camera',3\]/);
  assert.match(mainSource, /if\(command==='add_camera'\) await run\('scene\.camera\.add'\)/);
  assert.match(mainSource, /\$\('#add-menu-btn'\)\.addEventListener\('click',\(\)=>ui\.togglePie\('add'\)\)/);
  assert.match(mainSource, /\$\('#mobile-add'\)\.addEventListener\('click',\(\)=>ui\.togglePie\('add'\)\)/);
  assert.match(mainSource, /const definition=PIE_MENU_DEFINITIONS\[kind\]/);
  assert.match(entrySource, /id="add-menu-btn"/);
  assert.match(entrySource, /id="mobile-add"/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});



test('v0.1.150 replaces the camera-row View button with persisted, undoable frustum-guide visibility', async () => {
  const explorerSource = await readFile(new URL('../src/ui/SceneExplorer.js', import.meta.url), 'utf8');
  const cameraObjectSource = await readFile(new URL('../src/core/CameraObject.js', import.meta.url), 'utf8');
const sceneLightObjectSource = await readFile(new URL('../src/core/SceneLightObject.js', import.meta.url), 'utf8');
  const historySource = await readFile(new URL('../src/core/HistoryLabel.js', import.meta.url), 'utf8');
  assert.match(explorerSource, /dataset\.explorerAction = 'toggle-camera-visibility'/);
  assert.match(explorerSource, /scene\.camera\.set_guide_visibility/);
  assert.match(explorerSource, /visibility\.textContent = visible \? '◉' : '○'/);
  assert.match(explorerSource, /className = 'scene-explorer-visibility'/);
  assert.match(explorerSource, /dataset\.explorerAction = 'toggle-camera-view'/);
  assert.match(explorerSource, /this\.dispatch\?\.\('view\.camera', \{ camera \}\)/);
  assert.match(explorerSource, /view\.innerHTML = row\.viewing/);
  assert.match(explorerSource, /getViewingCamera/);
  assert.match(sceneExplorerModelSource, /viewing: camera === viewingCamera/);
  assert.match(styleSource, /\.scene-explorer-camera-view\.is-viewing/);
  assert.doesNotMatch(explorerSource, /toggle-camera-lock/);
  assert.match(cameraObjectSource, /guideVisible: settings\.guideVisible !== false/);
  assert.match(cameraObjectSource, /guideVisible: camera\.userData\?\.bl3ndCameraGuideVisible !== false/);
  assert.match(sceneDocumentSource, /helper\.visible = settings\.guideVisible !== false/);
  assert.match(sceneDocumentSource, /helper\.visible = next\.guideVisible !== false/);
  assert.match(mainSource, /commandBus\.register\('scene\.camera\.set_guide_visibility'/);
  assert.match(mainSource, /sceneDocument\.setCameraSettings\(\{ guideVisible: visible \}, camera\)/);
  assert.match(historySource, /scene\.camera\.set_guide_visibility/);
  assert.match(styleSource, /\.scene-explorer-camera-row\.is-hidden \.scene-explorer-select/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.150 replaces camera selection Lock with an independent Camera View eye', () => {
  assert.match(sceneExplorerSource, /dataset\.explorerAction = 'toggle-camera-view'/);
  assert.match(sceneExplorerSource, /this\.dispatch\?\.\('view\.camera', \{ camera \}\)/);
  assert.match(sceneExplorerSource, /view\.setAttribute\('aria-pressed', String\(row\.viewing === true\)\)/);
  assert.match(sceneExplorerSource, /view\.innerHTML = row\.viewing\s*\?/);
  assert.match(sceneExplorerSource, /'Exit' : 'Enter'\} Camera View/);
  assert.match(sceneExplorerModelSource, /viewing: camera === viewingCamera/);
  assert.match(mainSource, /getViewingCamera: \(\) => viewport\.cameraView/);
  assert.doesNotMatch(mainSource, /commandBus\.register\('scene\.camera\.set_selection_lock'/);
  assert.doesNotMatch(cameraObjectSource, /selectionLocked/);
  assert.match(entrySource, /open\/closed eye enters or exits that camera’s Camera View/);
  assert.doesNotMatch(entrySource, /unlock it before changing its transform/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.151 light object foundation remains integrated in the v0.1.155 release', () => {
  assert.match(mainSource, /\['Light','add_light_menu',7\]/);
  assert.match(mainSource, /'light-types':\s*\{\s*title:\s*'LIGHT',\s*entries:\s*\[[\s\S]*?\['Point','add_light_point',0\][\s\S]*?\['Spot','add_light_spot',2\][\s\S]*?\['Area','add_light_area',4\]/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.add'/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.select'/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.set'/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.set_visibility'/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.rename'/);
  assert.match(mainSource, /commandBus\.register\('scene\.light\.remove'/);
  assert.match(sceneDocumentSource, /this\.lights = \[\]/);
  assert.match(sceneDocumentSource, /new THREE\.PointLight/);
  assert.match(sceneDocumentSource, /new THREE\.SpotLight/);
  assert.match(sceneDocumentSource, /new THREE\.RectAreaLight/);
  assert.match(sceneDocumentSource, /RectAreaLightUniformsLib\.init\(\)/);
  assert.match(sceneDocumentSource, /light\.visible = settings\.visible !== false/);
  assert.match(sceneDocumentSource, /helper\.visible = settings\.visible !== false/);
  assert.match(sceneDocumentSource, /lights:\s*this\.lights\.map\(light => \(\{[\s\S]*?serializeSceneLight\(light\)/);
  assert.match(sceneDocumentSource, /for \(const lightRecord of Array\.isArray\(data\.lights\)/);
  assert.match(sceneDocumentSource, /lightHelpers/);
  assert.match(sceneDocumentSource, /lightTargets/);
  assert.match(sceneLightObjectSource, /SCENE_LIGHT_TYPES = Object\.freeze\(\['point', 'spot', 'area'\]\)/);
  assert.match(sceneLightObjectSource, /export function normalizeSceneLightSettings/);
  assert.match(sceneLightObjectSource, /export function serializeSceneLight/);
  assert.match(sceneExplorerModelSource, /kind: 'light', light, lightIndex, name, type/);
  assert.match(sceneExplorerSource, /dataset\.explorerAction = 'select-light'/);
  assert.match(sceneExplorerSource, /dataset\.explorerAction = 'toggle-light-visibility'/);
  assert.match(sceneExplorerSource, /dataset\.explorerAction = 'rename-light'/);
  assert.match(sceneExplorerSource, /dataset\.explorerAction = 'delete-light'/);
  assert.match(entrySource, /<details class="help-topic"><summary>Light objects<\/summary>/);
  assert.match(entrySource, /Add → Light, then choose Point, Spot or Area/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /SceneLightObject\.js/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.153 adds viewport light picking and safe modal transforms', () => {
  assert.match(viewportSource, /onSelectLight/);
  assert.match(viewportSource, /resolveViewportScenePick/);
  assert.match(viewportSource, /bl3ndLightHelper/);
  assert.match(viewportSource, /cameraUnitsPerPixel/);
  assert.match(modalTransformSource, /resolveSceneTransformTarget/);
  assert.match(modalTransformSource, /syncLightTransform/);
  assert.match(modalTransformSource, /originalLightSettings/);
  assert.match(modalTransformSource, /original\.type !== 'area'/);
  assert.match(mainSource, /onSelectLight:\s*light\s*=>\s*run\('scene\.light\.select'/);
  assert.match(mainSource, /Exit Camera View before starting a G\/R\/S transform/);
  assert.match(sceneDocumentSource, /activeSelectionKind/);
  assert.match(sceneDocumentSource, /syncLightSelectionAppearance/);
  assert.match(sceneDocumentSource, /this\.activeSelectionKind = 'mesh'/);
  assert.match(workerSource, /ViewportScenePick\.js/);
  assert.match(workerSource, /SceneTransformTarget\.js/);
  assert.match(entrySource, /G moves and R rotates the light/);
  assert.match(entrySource, /S to scale their rectangular Width\/Height/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
});




test('v0.1.155 exposes bounded independent-light shadow quality controls with mobile limits', () => {
  assert.match(entrySource, /<meta name="app-release" content="0\.1\.280">/);
  for (const id of ['light-shadow-quality', 'light-shadow-bias', 'light-shadow-normal-bias', 'light-shadow-radius']) {
    assert.match(entrySource, new RegExp(`id="${id}"`));
  }
  assert.match(mainSource, /resolveSceneLightShadowSettings\(lightSettings, \{ deviceTier: capabilities\.tier \}\)/);
  assert.match(mainSource, /settings: \{ shadowQuality: event\.target\.value \}/);
  assert.match(mainSource, /settings: \{ shadowBias: Number\(event\.target\.value\) \}/);
  assert.match(mainSource, /settings: \{ shadowNormalBias: Number\(event\.target\.value\) \}/);
  assert.match(mainSource, /settings: \{ shadowRadius: Number\(event\.target\.value\) \}/);
  assert.match(sceneLightObjectSource, /SCENE_LIGHT_SHADOW_QUALITIES = Object\.freeze\(\['low', 'standard', 'high'\]\)/);
  assert.match(sceneLightObjectSource, /pointSizes = \[128, 256, 512\]/);
  assert.match(sceneLightObjectSource, /spotSizes = \[256, 512, 1024\]/);
  assert.match(sceneLightObjectSource, /qualityCapped: mapSize < requestedMapSize/);
  assert.match(sceneDocumentSource, /shadowDeviceTier/);
  assert.match(sceneDocumentSource, /light\.shadow\.bias = shadow\.bias/);
  assert.match(sceneDocumentSource, /light\.shadow\.normalBias = shadow\.normalBias/);
  assert.match(sceneDocumentSource, /light\.shadow\.radius = shadow\.radius/);
  assert.match(mainSource, /A receiving floor or surface is still needed to visually confirm a cast shadow/);
});

test('v0.1.153 exposes Point/Spot shadow toggles and explicitly excludes Area shadow maps', () => {
  assert.match(entrySource, /<meta name="app-release" content="0\.1\.280">/);
  assert.match(entrySource, /id="light-cast-shadow" type="checkbox"/);
  assert.match(mainSource, /lightSettings\.type !== 'area'/);
  assert.match(mainSource, /scene\.light\.set', \{ light: sceneDocument\.activeLight, settings: \{ castShadow: event\.target\.checked \} \}/);
  assert.match(sceneDocumentSource, /light\.castShadow = shadow\.enabled/);
  assert.match(sceneDocumentSource, /light\.shadow\.mapSize\.set\(shadow\.mapSize, shadow\.mapSize\)/);
  assert.match(sceneLightObjectSource, /castShadow: type !== 'area'/);
  assert.match(sceneLightObjectSource, /pointSizes = \[128, 256, 512\]/);
  assert.match(sceneLightObjectSource, /spotSizes = \[256, 512, 1024\]/);
  assert.match(sceneExplorerSource, /select-light/);
});


test('v0.1.156 caches the editable Ground receiver module in the current app shell', () => {
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /GroundObject\.js/);
  assert.match(sceneDocumentSource, /from '\.\/GroundObject\.js'/);
});


test('v0.1.157 integrates a separate editable Water environment surface', () => {
  assert.match(entrySource, /app-release" content="0\.1\.280/);
  assert.match(entrySource, /Add → Surface → Water/);
  assert.match(entrySource, /id="water-settings" hidden/);
  assert.match(entrySource, /id="water-size"[^>]+min="4"[^>]+max="200"/);
  assert.match(workerSource, /WaterObject\.js/);
  assert.match(sceneDocumentSource, /from '\.\/WaterObject\.js'/);
  assert.match(sceneDocumentSource, /addWater\(\{/);
  assert.match(sceneDocumentSource, /water\.receiveShadow = true/);
  assert.match(sceneDocumentSource, /environmentType: mesh\.userData\.bl3ndEnvironmentType \|\| null/);
  assert.match(mainSource, /commandBus\.register\('scene\.water\.add'/);
  assert.match(mainSource, /commandBus\.register\('object\.set_water_size'/);
  assert.match(mainSource, /#water-size'\)\.addEventListener\('change'/);
});


test('v0.1.159 keeps the studio Key Light illumination-only to avoid duplicate silhouettes', () => {
  assert.match(viewportSource, /STUDIO_KEY_CASTS_SHADOWS/);
  assert.match(viewportSource, /key\.castShadow = STUDIO_KEY_CASTS_SHADOWS/);
  assert.doesNotMatch(viewportSource, /key\.castShadow\s*=\s*true/);
  assert.doesNotMatch(viewportSource, /key\.shadow\.mapSize/);
  assert.match(viewportVisualPolicySource, /STUDIO_KEY_CASTS_SHADOWS\s*=\s*false/);
  assert.match(entrySource, /studio Directional Key Light no longer casts its own shadow/);
  assert.match(entrySource, /studio Key Light does not cast shadows/);
  assert.match(sceneDocumentSource, /light\.castShadow = shadow\.enabled/);
});

test('v0.1.177 keeps the Smart UV unwrap solver in the versioned app shell', () => {
  assert.match(workerSource, /UVSmartUnwrap\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.177 wires touch-sized gizmo hit targets without changing visible guide styling', () => {
  assert.match(transformGizmoInputSource, /axisStroke: 40, ringStroke: 40, planeStroke: 28, freeRadius: 20/);
  assert.match(transformGizmoInputSource, /axisStroke: 24, ringStroke: 24, planeStroke: 16, freeRadius: 15/);
  assert.match(viewportSource, /resolveTransformGizmoHitTargets/);
  assert.match(viewportSource, /stroke-width="\$\{hitTargets\.axisStroke\}"/);
  assert.match(viewportSource, /stroke-width="\$\{hitTargets\.ringStroke\}"/);
  assert.match(viewportSource, /stroke-width="\$\{hitTargets\.planeStroke\}"/);
  assert.match(viewportSource, /r="\$\{hitTargets\.freeRadius\}"/);
});


test('v0.1.180 caches UV stretch refinement and advances the app release marker', () => {
  assert.match(entrySource, /<meta name="app-release" content="0\.1\.280">/);
  assert.match(entrySource, /const APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /UVIslandPins\.js/);
  assert.match(workerSource, /UVVertexPins\.js/);
  assert.match(workerSource, /UVStretchOptimizer\.js/);
  assert.match(workerSource, /0\.1\.280/);
});

test('v0.1.182 exposes bounded per-chart UV stretch diagnostics and the triangle heatmap', () => {
  assert.match(entrySource, /id="uv-analyze-quality"/);
  assert.match(entrySource, /id="uv-quality-heatmap"/);
  assert.match(entrySource, /id="uv-quality-status"/);
  assert.match(mainSource, /analyzeUVChartQuality\(geometry, state\.islands, corners, \{ maxTriangles: 6000, maxCharts: 4096 \}\)/);
  assert.match(mainSource, /uvStretchHeatColor\(metric\?\.stretchFactor\)/);
  assert.match(mainSource, /uvPreviewQualityGeometry === geometry/);
  assert.match(mainSource, /currentCornerSignature === uvPreviewQualityCornerSignature/);
  assert.match(mainSource, /currentCornerSignature !== uvPreviewQualityCornerSignature/);
  assert.match(mainSource, /uvCornerLayoutSignature\(corners\)/);
  assert.match(workerSource, /UVChartDiagnostics\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /UVChartDiagnostics\.js/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.182 exposes undoable texel-density normalization and caches its bounded helper', () => {
  assert.match(entrySource, /id="uv-normalize-density"/);
  assert.match(mainSource, /normalizeAndPackUVTexelDensity\(corners, state\.islands, uvPreviewQualityAnalysis, fixedTriangles\)/);
  assert.match(mainSource, /object\.normalize_uv_texel_density/);
  assert.match(workerSource, /UVTexelDensity\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /0\.1\.280/);
});


test('v0.1.183 shelf ordering remains documented in the current UV packer', () => {
  assert.match(entrySource, /Pack UV Islands compares six deterministic shelf orderings/);
  assert.match(workerSource, /UVTexelDensity\.js/);
});

test('v0.1.184 adds bounded MaxRects packing and advances the release cache', () => {
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(entrySource, /up to 64 unpinned charts/);
  assert.match(workerSource, /RELEASE_VERSION.*0\.1\.280/);
  assert.match(uvMappingSource, /MaxRects short-side-fit candidate/);
  assert.match(uvMappingSource, /maxRectsIslands = 64/);
});


test('v0.1.185 exposes safe undoable UV island edge alignment and caches its helper', () => {
  assert.match(entrySource, /id="uv-align-island"/);
  assert.match(entrySource, /Align Longest Edge Horizontal/);
  assert.match(mainSource, /alignUVIslandToLongestBoundary\(corners, geometry, island\)/);
  assert.match(mainSource, /object\.align_uv_island/);
  assert.match(mainSource, /fixedIslandIds\.has\(island\.id\)/);
  assert.match(workerSource, /UVIslandAlignment\.js/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
  assert.match(workerSource, /RELEASE_VERSION.*0\.1\.280/);
});


test('v0.1.202 exposes bounded local HDR import and persistent environment rotation', () => {
  assert.match(entrySource, /id="lighting-environment-rotation"/);
  assert.match(entrySource, /Environment Rotation/);
  assert.match(mainSource, /environmentRotation: Number\(\$\('#lighting-environment-rotation'\)\.value\)/);
  assert.match(viewportSource, /this\.scene\.environmentRotation\.set\(0, normalized\.environmentRotation \* Math\.PI \/ 180, 0\)/);
  assert.match(entrySource, /id="lighting-hdr-import"/);
  assert.match(entrySource, /id="lighting-hdr-clear"/);
  assert.match(entrySource, /id="lighting-hdr-file" type="file" accept="\.hdr,\.rgbe,image\/vnd\.radiance"/);
  assert.match(entrySource, /Import HDR accepts local Radiance/);
  assert.match(mainSource, /prepareEnvironmentMapFile\(file\)/);
  assert.match(mainSource, /viewport\.validateEnvironmentMapData\(asset\.data\)/);
  assert.match(mainSource, /environmentMapData: asset\.data/);
  assert.match(mainSource, /environmentMapData: '', environmentMapName: ''/);
  assert.match(sceneLightingSource, /environmentMapData/);
  assert.match(sceneLightingSource, /a\.environmentMapData === b\.environmentMapData/);
  assert.match(viewportSource, /import \{ RGBELoader \} from 'three\/addons\/loaders\/RGBELoader\.js'/);
  assert.match(viewportSource, /new THREE\.DataTexture\(/);
  assert.match(viewportSource, /texture\.mapping = THREE\.EquirectangularReflectionMapping/);
  assert.match(viewportSource, /texture\.flipY = true/);
  assert.match(viewportSource, /texture\.unpackAlignment = 1/);
  assert.match(viewportSource, /this\.customEnvironmentTexture\?\.dispose\(\)/);
  assert.match(environmentMapAssetSource, /maxFileBytes: 1024 \* 1024/);
  assert.match(environmentMapAssetSource, /export async function prepareEnvironmentMapFile/);
  assert.match(workerSource, /\.\/src\/core\/EnvironmentMapAsset\.js/);
  assert.match(workerSource, /'0\.1\.280'/);
  assert.match(entrySource, /APP_RELEASE = '0\.1\.280'/);
});
