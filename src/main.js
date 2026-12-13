import * as THREE from 'three';
import { detectCapabilities } from './core/DeviceCapabilities.js';
import { materialColorInputValue } from './core/MaterialSettings.js';
import { getDefaultRenderOutputPreset, getRenderOutputPresets, resolveRenderOutputPreset, buildRenderOutputFilename } from './core/RenderOutput.js';
import { normalizeTransformKeyframes } from './core/AnimationTimeline.js';
import { BONE_NLA_ENVELOPE_CHANNELS, getBoneAnimationNLAEnvelopeValue } from './core/BoneAnimationNLA.js';
import { ANIMATION_NLA_CHANNELS, getAnimationNLAMetaStripSceneFrame, getAnimationNLAMetaStripSourceFrame, getAnimationNLAMetaStripTimelineEndFrame, getAnimationNLAStripChannelCurveValue, getAnimationNLAStripInfluenceCurveSegmentHandles, getAnimationNLAStripTimelineEndFrame } from './core/AnimationNLA.js';
import { ANIMATION_MOTION_PATH_LIMITS } from './core/AnimationMotionPaths.js';
import { ANIMATION_BAKE_LIMITS } from './core/AnimationBake.js';
import { buildAnimationDopeSheetTracks, filterAnimationDopeSheetTracks, getAnimationDopeSheetMarkerPosition, ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS } from './core/AnimationDopeSheet.js';
import { evaluateAnimationGraphChannel, fitAnimationGraphView, normalizeAnimationGraphView, panAnimationGraphView, zoomAnimationGraphView, getAnimationGraphChannelDefinitions, getAnimationGraphChannelGroup, getAnimationGraphChannelsInGroup, getAnimationGraphChannelKeys, getAnimationGraphOverlayValueRange, getAnimationGraphSegmentHandles, selectAnimationGraphKeysInBox, copyAnimationGraphKeyframes, transformAnimationGraphKeyframeValues, setAnimationGraphCurveHandle as buildAnimationGraphCurveHandle } from './core/AnimationGraphEditor.js';
import { prepareMaterialImageFile } from './core/MaterialImageTexture.js';
import { buildUVPreviewSegments, buildUVIslands, analyzeUVOverlaps, findUVIslandAtPoint, readUVCornerCoordinates, translateUVIslandCorners, transformUVIslandCorners, normalizeUVTransform, isDefaultUVTransform } from './core/UVMapping.js';
import { getPinnedUVIslandIds, packUVIslandsWithPins } from './core/UVIslandPins.js';
import { alignUVIslandToLongestBoundary, alignUVIslandToBoundaryEdge, findUVIslandBoundaryEdgeAtPoint, straightenUVIslandBoundaryChains, circularizeUVIslandBoundaryLoops } from './core/UVIslandAlignment.js';
import { getUVVertexPinTriangleIndices } from './core/UVVertexPins.js';
import { analyzeUVChartQuality, uvStretchHeatColor, uvCornerLayoutSignature } from './core/UVChartDiagnostics.js';
import { normalizeAndPackUVTexelDensity } from './core/UVTexelDensity.js';
import { optimizeExistingUVLayout } from './core/UVAtlasStretchEditing.js';
import { UV_ATLAS_STRETCH_EDIT_LIMITS, UV_ATLAS_STRETCH_LARGE_LIMITS, UV_ATLAS_STRETCH_JOINT_LIMITS } from './core/UVAtlasStretchEditing.js';
import { DEFAULT_SCENE_LIGHTING, normalizeSceneLighting } from './core/SceneLighting.js';
import { resolveCursorSnapTarget } from './core/CursorSnap.js';
import { hasSelectedAncestor, resolveSurfaceNormalAlignment } from './core/SurfaceNormalAlignment.js';
import { hasActiveEvaluatedModifiers } from './core/EditOverlayStyle.js';
import { prepareEnvironmentMapFile } from './core/EnvironmentMapAsset.js';
import { resolveSceneLightShadowSettings } from './core/SceneLightObject.js';
import { getGroundTerrainDefaults, isGroundObject, normalizeGroundSurfaceLayerControls, normalizeGroundSurfaceLayerSettings, normalizeGroundSurfacePreset, normalizeGroundTerrainShape, normalizeGroundTerrainSettings, readGroundSize } from './core/GroundObject.js';
import { normalizeGroundCoverSettings } from './core/GroundCoverInstances.js';
import { isWaterObject, readWaterAnimationSettings, readWaterSize, normalizeWaterWaveSpeed, normalizeWaterWaveChoppiness, normalizeWaterWaveLength, normalizeWaterWaveProfileSharpness, normalizeWaterWaveAmplitude, normalizeWaterWaveTurbulence, normalizeWaterWavePhaseOffset } from './core/WaterObject.js';
import { isStructureObject, readStructureDimensions } from './core/StructureObject.js';
import { isTreeObject, readTreeMaterialColors } from './core/TreeObject.js';
import { isVegetationWindObject, readVegetationWindSettings } from './core/VegetationWind.js';
import { normalizeRockKind } from './core/RockObject.js';
import { normalizeFlowerKind } from './core/FlowerObject.js';
import { BIOME_SCATTER_PRESETS, normalizeBiomeScatterOptions } from './core/BiomeScatter.js';
import { CommandBus } from './core/CommandBus.js';
import { clearEditModeSelections, initializeEditModeSelections, invertEditModeSelections, isEditModeMeshTarget, selectAllEditModeElements, setEditModeSelectionMode } from './core/MultiObjectEditMode.js';
import { isObjectHierarchyVisible } from './core/ObjectParenting.js';
import { SceneDocument } from './core/SceneDocument.js';
import { SceneAutosave } from './core/SceneAutosave.js';
import { InactiveMeshStore } from './core/InactiveMeshStore.js';
import { buildMoveReadout } from './core/TransformReadout.js';
import { cycleTransformSnapTargetMode, getTransformSnapSettingKeys, getTransformSnapStep, normalizeTransformSnapSettings } from './core/TransformSnap.js';
import { normalizeProportionalSettings } from './core/ProportionalEditing.js';
import { getTransformToolFromDataset, loadTransformToolSelection, saveTransformToolSelection } from './core/TransformToolSelection.js';
import { bindProjectionToggleButton, syncProjectionToggleButton } from './core/ProjectionToggle.js';
import { UndoManager } from './core/UndoManager.js';
import { formatHistoryLabel } from './core/HistoryLabel.js';
import { confirmHistoryBranchChange } from './core/HistoryBranchConfirmation.js';
import { MeshOperators } from './operators/MeshOperators.js';
import { SelectionOperators } from './operators/SelectionOperators.js';
import { ModalTransform } from './operators/ModalTransform.js';
import { LoopCutModal } from './operators/LoopCutModal.js';
import { BevelModal } from './operators/BevelModal.js';
import { FaceOperationModal } from './operators/FaceOperationModal.js';
import { ModifierStack } from './modifiers/ModifierStack.js';
import { clampSubdivisionLevel, getSubdivisionLevelOptions } from './modifiers/CatmullClark.js';
import { clampMirrorMergeDistance, normalizeMirrorAxis } from './modifiers/MirrorGeometry.js';
import { clampSolidifyOffset, clampSolidifyThickness } from './modifiers/SolidifyGeometry.js';
import { getModifierBudget } from './modifiers/ModifierBudget.js';
import { moveModifierToIndexAndEvaluate, reorderModifierAndEvaluate, resolveModifierDropIndex, summarizeModifierStack } from './modifiers/ModifierStackOrder.js';
import { Viewport } from './ui/Viewport.js';
import { ModelIO } from './io/ModelIO.js';
import { KeyboardController } from './input/KeyboardController.js';
import { TouchController } from './input/TouchController.js';
import { SelectionGestureController } from './input/SelectionGestureController.js';
import { RadialPieMenu } from './ui/RadialPieMenu.js';
import { SceneExplorer } from './ui/SceneExplorer.js';
import { selectSceneExplorerElement } from './core/SceneExplorerSelection.js';
import { revealHiddenSceneObjects, setSceneObjectVisible } from './core/ObjectVisibility.js';
import { makeUniqueObjectName } from './core/ObjectRename.js';
import { resolveObjectSelectionAction } from './core/ObjectSelection.js';
import { setSceneObjectSelectionLocked, unlockAllSceneObjects } from './core/ObjectSelectionLock.js';
import { buildTopologyDiagnostics } from './core/TopologyDiagnostics.js';
import { HalfEdgeMesh } from './core/HalfEdgeMesh.js';
import { applySculptStroke, DEFAULT_SCULPT_SETTINGS, normalizeSculptSettings } from './sculpt/SculptBrushes.js';
import { refineLocalizedTopology } from './sculpt/LocalizedTopology.js';
import { LocalizedTopologyPreviewScheduler } from './sculpt/LocalizedTopologyPreview.js';

const $ = selector => document.querySelector(selector);
const $$ = selector => [...document.querySelectorAll(selector)];

function renderTopologyDiagnostics(report, repairResult = null, objectName = '') {
  const panel = $('#topology-diagnostics-panel');
  const model = buildTopologyDiagnostics(report, repairResult, { objectName, limit: 24 });
  if (!panel || !model) return false;
  const title = $('#topology-diagnostics-title');
  const summary = $('#topology-diagnostics-summary');
  const repairSummary = $('#topology-repair-summary');
  const issueHost = $('#topology-diagnostics-issues');
  const policyHost = $('#topology-repair-policies');
  if (title) title.textContent = model.title;
  if (summary) {
    const boundaries = Number(model.counts.boundaryEdges) || 0;
    summary.textContent = model.valid
      ? `No topology errors found · ${boundaries} boundary edge(s)${model.objectName ? ` · ${model.objectName}` : ''}. Open boundaries are not automatically errors.`
      : `${model.issueCount} topology issue(s) remain · ${boundaries} boundary edge(s)${model.objectName ? ` · ${model.objectName}` : ''}.`;
  }
  if (repairSummary) {
    repairSummary.hidden = !model.repair;
    repairSummary.replaceChildren();
    if (model.repair) {
      const r = model.repair;
      const applied = document.createElement('p');
      applied.textContent = `Applied: removed ${r.removedInvalidFaces} invalid face(s), ${r.removedDuplicateFaces} duplicate face(s), reoriented ${r.flippedFaces} face(s), and compacted ${r.removedIsolatedVertices} unused vertex/vertices.`;
      const preserved = document.createElement('p');
      const ids = (values, omitted) => values.length ? `${values.join(', ')}${omitted ? ` + ${omitted} more` : ''}` : 'none';
      preserved.textContent = `Preserved: ${r.preservedNonManifoldEdges} non-manifold edge(s) / face IDs [${ids(r.preservedNonManifoldFaceIds, r.omittedNonManifoldFaceIds)}], ${r.preservedWindingConflicts} contradictory winding component(s) / face IDs [${ids(r.preservedWindingConflictFaceIds, r.omittedWindingConflictFaceIds)}], and ${r.preservedAdjacentComponents} component(s) adjacent to non-manifold fans / face IDs [${ids(r.preservedAdjacentFaceIds, r.omittedAdjacentFaceIds)}].`;
      repairSummary.append(applied, preserved);
      for (const mesh of model.meshSummaries || []) {
        const row = document.createElement('p');
        row.className = 'topology-diagnostics-mesh-summary';
        row.textContent = `${mesh.objectName}: ${mesh.changed ? 'repaired' : 'no safe changes'} · ${mesh.beforeIssueCount} → ${mesh.remainingIssueCount} issue(s) · removed ${mesh.removedInvalidFaces} invalid / ${mesh.removedDuplicateFaces} duplicate face(s) · reoriented ${mesh.flippedFaces} · removed ${mesh.removedIsolatedVertices} unused vertex/vertices.`;
        repairSummary.append(row);
      }
    }
  }
  if (issueHost) {
    issueHost.replaceChildren();
    if (!model.sections.length) {
      const clean = document.createElement('p');
      clean.className = 'topology-diagnostics-clean';
      clean.textContent = 'There are no remaining validation issues.';
      issueHost.append(clean);
    }
    for (const section of model.sections) {
      const details = document.createElement('details');
      details.className = 'topology-diagnostic-group';
      const heading = document.createElement('summary');
      heading.textContent = `${section.label} · ${section.count}`;
      details.append(heading);
      const list = document.createElement('ul');
      for (const item of section.items) {
        const row = document.createElement('li');
        row.textContent = item;
        list.append(row);
      }
      if (section.omitted) {
        const row = document.createElement('li');
        row.className = 'topology-diagnostics-more';
        row.textContent = `${section.omitted} more item(s) not shown.`;
        list.append(row);
      }
      details.append(list);
      issueHost.append(details);
    }
  }
  if (policyHost) {
    policyHost.replaceChildren();
    const policyDetails = document.createElement('details');
    policyDetails.className = 'topology-policy-disclosure';
    const policyHeading = document.createElement('summary');
    policyHeading.textContent = 'What Safe Repair changes and preserves';
    policyDetails.append(policyHeading);
    for (const policy of model.policies) {
      const group = document.createElement('section');
      const heading = document.createElement('strong');
      heading.textContent = policy.group;
      const list = document.createElement('ul');
      for (const item of policy.items) {
        const row = document.createElement('li');
        row.textContent = item;
        list.append(row);
      }
      group.append(heading, list);
      policyDetails.append(group);
    }
    policyHost.append(policyDetails);
  }
  panel.hidden = false;
  panel.dataset.valid = String(model.valid);
  return true;
}
const APP_RELEASE = document.querySelector('meta[name="app-release"]')?.content || 'unknown';
let repositoryRelease = 'checking…';
const appVersionBadge = $('#app-version-badge');
const runningVersion = $('#running-version');
const repositoryVersion = $('#repository-version');
if (appVersionBadge) {
  appVersionBadge.textContent = `APP v${APP_RELEASE}`;
  appVersionBadge.title = `Running app v${APP_RELEASE}; checking the deployed repository release…`;
}
if (runningVersion) runningVersion.textContent = `v${APP_RELEASE}`;
if (repositoryVersion) repositoryVersion.textContent = repositoryRelease;

async function refreshRepositoryVersion() {
  try {
    const versionURL = new URL('./version.json', window.location.href);
    versionURL.searchParams.set('check', String(Date.now()));
    const response = await fetch(versionURL, { cache: 'no-store', headers: { Accept: 'application/json' } });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    const version = typeof payload?.version === 'string' ? payload.version.trim() : '';
    if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error('Invalid release marker');
    repositoryRelease = `v${version}`;
    if (repositoryVersion) repositoryVersion.textContent = repositoryRelease;
    if (appVersionBadge) {
      appVersionBadge.title = `Running app v${APP_RELEASE}; latest deployed repository release ${repositoryRelease}`;
      appVersionBadge.classList.toggle('version-outdated', version !== APP_RELEASE);
    }
  } catch {
    repositoryRelease = 'Unavailable · offline';
    if (repositoryVersion) repositoryVersion.textContent = repositoryRelease;
    if (appVersionBadge) appVersionBadge.title = `Running app v${APP_RELEASE}; repository release could not be checked`;
  }
}
void refreshRepositoryVersion();

const numericReadouts = new WeakMap();
function bindNumericReadout(input) {
  if (!(input instanceof HTMLInputElement) || input.type !== 'number') return;
  let binding = numericReadouts.get(input);
  if (!binding) {
    const output = document.createElement('output');
    output.className = 'control-value-readout';
    output.setAttribute('aria-label', 'Current value');
    input.insertAdjacentElement('beforebegin', output);
    const update = () => {
      const raw = input.value.trim();
      const number = Number(raw);
      const value = raw === '' || !Number.isFinite(number)
        ? '—'
        : String(Number(number.toPrecision(6)));
      output.textContent = input.closest('.modifier-card') ? `= ${value}` : `CURRENT · ${value}`;
      output.value = value;
    };
    input.addEventListener('input', update);
    input.addEventListener('change', update);
    binding = { output, update };
    numericReadouts.set(input, binding);
  }
  binding.update();
}
function refreshNumericReadouts(root = document) {
  root.querySelectorAll('input[type="number"]').forEach(bindNumericReadout);
}

let activeTransformTool = loadTransformToolSelection();
function syncTransformToolButtons() {
  $$('[data-transform-tool]').forEach(button => {
    const active = button.dataset.transformTool === activeTransformTool;
    const mobile = Boolean(button.closest('.mobile-actionbar'));
    button.classList.toggle('selected', active && !mobile);
    button.classList.toggle('active', active && mobile);
    button.setAttribute('aria-pressed', String(active));
  });
}
function setActiveTransformTool(tool) {
  if (!['select', 'move', 'rotate', 'scale'].includes(tool)) return false;
  activeTransformTool = saveTransformToolSelection(tool);
  syncTransformToolButtons();
  return true;
}
const statusEl = $('#status-message');
const toastRegion = $('#toast-region');
let activeModifierDragSession = null;
const loading = window.Bl3ndLoading;
function loadingProgress(value, message) { loading?.update(value, message); }

const MOVE_SNAP_STORAGE_KEY = 'bl3nd-move-snap-v1';
const PROPORTIONAL_STORAGE_KEY = 'bl3nd-proportional-edit-v1';
let transformSnapSettingsOpen = false;
const formatSnapStep = (value, type = 'move') => `${Number(Number(value).toPrecision(6)).toString()}${type === 'rotate' ? '°' : type === 'scale' ? '×' : ''}`;
function loadTransformSnapSettings() {
  try { return normalizeTransformSnapSettings(JSON.parse(localStorage.getItem(MOVE_SNAP_STORAGE_KEY) || '{}')); }
  catch { return normalizeTransformSnapSettings(); }
}
function persistTransformSnapSettings(settings) {
  try { localStorage.setItem(MOVE_SNAP_STORAGE_KEY, JSON.stringify(settings)); }
  catch { /* Browser storage may be unavailable; in-memory settings still work. */ }
}
function loadProportionalSettings() {
  try { return normalizeProportionalSettings(JSON.parse(localStorage.getItem(PROPORTIONAL_STORAGE_KEY) || '{}')); }
  catch { return normalizeProportionalSettings(); }
}
function persistProportionalSettings(settings) {
  try { localStorage.setItem(PROPORTIONAL_STORAGE_KEY, JSON.stringify(settings)); }
  catch { /* Browser storage may be unavailable; in-memory settings still work. */ }
}
function syncProportionalFalloffControls() {
  const falloff = modalTransform.proportionalSettings.falloff;
  $$('[data-proportional-falloff]').forEach(select => {
    if (document.activeElement !== select) select.value = falloff;
  });
}

loadingProgress(6, 'Checking device and graphics capabilities…');
const capabilities = await detectCapabilities();
const renderOutputSelect = $('#render-output-resolution');
const renderOutputPresets = getRenderOutputPresets(capabilities.tier);
if (renderOutputSelect) {
  renderOutputSelect.replaceChildren(...renderOutputPresets.map(preset => {
    const option = document.createElement('option');
    option.value = preset.id;
    option.textContent = preset.label;
    return option;
  }));
  renderOutputSelect.value = getDefaultRenderOutputPreset(capabilities.tier);
}
loadingProgress(22, 'Device profile ready · initializing the 3D renderer…');

function status(message) { if (statusEl) statusEl.textContent = message; }
function syncModifierBusyControls() {
  const busy = Boolean(modifierStack?.busy);
  $$('.modifier-add-grid button, .modifier-card input, .modifier-card select').forEach(control => {
    control.disabled = busy;
  });
  $$('.modifier-card button').forEach(control => {
    control.disabled = busy || control.dataset.stackBoundary === 'true' || control.dataset.previewActive === 'true';
  });
  $$('.modifier-drag-handle').forEach(handle => {
    handle.classList.toggle('is-disabled', busy);
    handle.setAttribute('aria-disabled', String(busy));
  });
  const cancel = $('#modifier-cancel-btn');
  if (cancel) cancel.disabled = !busy;
}
function updateModifierProgress(info = {}) {
  const panel = $('#modifier-progress-panel');
  if (!panel) return;
  if (info.state === 'running') {
    panel.hidden = false;
    const label = $('#modifier-progress-label');
    const fill = $('#modifier-progress-fill');
    const bar = $('#modifier-progress-bar');
    const detail = $('#modifier-progress-detail');
    const stage = Math.min(info.stageCount || 1, (info.stageIndex || 0) + 1);
    const count = Math.max(1, info.stageCount || 1);
    const modifierName = String(info.modifierType || 'modifier').replace(/^./, value => value.toUpperCase());
    if (label) label.textContent = `${modifierName} · stage ${stage}/${count}`;
    const isIndeterminate = (info.progress || 0) === 0;
    if (bar) {
      bar.classList.toggle('is-indeterminate', isIndeterminate);
      if (isIndeterminate) { bar.removeAttribute('aria-valuenow'); bar.setAttribute('aria-valuetext', 'Modifier stage is running'); }
      else { bar.setAttribute('aria-valuenow', String(Math.max(0, Math.min(100, info.progress || 0)))); bar.removeAttribute('aria-valuetext'); }
    }
    if (fill) fill.style.width = isIndeterminate ? '32%' : `${Math.max(0, Math.min(100, info.progress || 0))}%`;
    if (detail) {
      const estimate = info.estimate;
      const level = info.level && info.levelCount ? `Level ${info.level}/${info.levelCount} · ` : '';
      const phase = info.phase ? `${info.phase} · ` : '';
      const deviceEstimate = estimate
        ? `Device-safe estimate · ${(estimate.estimatedWorkingBytes / (1024 * 1024)).toFixed(1)} MB · ${estimate.estimatedVertices.toLocaleString()} vertices`
        : 'Processing modifier stage';
      detail.textContent = `${level}${phase}${deviceEstimate}`;
    }
  } else {
    panel.hidden = true;
    const fill = $('#modifier-progress-fill');
    const bar = $('#modifier-progress-bar');
    if (fill) fill.style.width = '0%';
    if (bar) { bar.classList.remove('is-indeterminate'); bar.setAttribute('aria-valuenow', '0'); bar.removeAttribute('aria-valuetext'); }
  }
  syncModifierBusyControls();
}
function notify(message, type = '') {
  const toast = document.createElement('div'); toast.className = `toast ${type}`; toast.textContent = message;
  toastRegion.appendChild(toast); setTimeout(() => toast.remove(), 3000);
}

function minimizeMobilePropertiesPanel() {
  if (window.matchMedia('(max-width: 650px)').matches) {
    $('.properties-panel')?.classList.remove('mobile-open');
  }
}

function openMobilePropertiesTab(name) {
  if (!window.matchMedia('(max-width: 650px)').matches) return false;
  const panel = $('.properties-panel');
  const tab = $(`[data-panel="${name}"]`);
  if (!panel || !tab) return false;
  tab.click();
  panel.classList.add('mobile-open');
  return true;
}

$('#device-tier').textContent = `${capabilities.tier} Tier`;
$('#renderer-profile').textContent = capabilities.rendererPreference;
$('#memory-profile').textContent = capabilities.memory ? `${capabilities.memory} GB hint` : 'Not exposed';
$('#cpu-profile').textContent = String(capabilities.threads);
$('#storage-profile').textContent = capabilities.storage ? 'OPFS available' : 'Memory fallback';

let viewport;
try {
  viewport = await Viewport.create($('#viewport'), { pixelRatio: capabilities.pixelRatioCap, webgpuAvailable: capabilities.webgpu, webgl2Available: capabilities.webgl2, onStatus: status, onSelect: handleViewportSelection, onSelectLight: light => run('scene.light.select', { light }), onSelectBone: (armatureId, boneId) => run('armature.bone.select', { armatureId, boneId }), canSelectBone: () => sceneDocument.mode === 'object' && !viewport?.renderCaptureActive && !viewport?.modalOperationActive && !animationPlaybackActive, onCursor: point => run('cursor.set', { point: point.toArray() }) });
  $('#renderer-profile').textContent = viewport.rendererLabel;
} catch (error) {
  loading?.fail(error);
  throw error;
}
const sceneDocument = new SceneDocument(viewport.scene, { deviceTier: capabilities.tier });
const inactiveMeshStore = capabilities.storage ? new InactiveMeshStore({
  maxObjectBytes: capabilities.tier === 'PC' ? 24 * 1024 * 1024 : 12 * 1024 * 1024,
  maxTotalBytes: capabilities.tier === 'PC' ? 128 * 1024 * 1024 : 48 * 1024 * 1024
}) : null;
sceneDocument.setInactiveMeshStore(inactiveMeshStore);
viewport.setContent(sceneDocument.content);
let activeMaterialObject = null;
let activeMaterialSlotIndex = 0;
let activeMaterialImageChannel = 'color';
let activeVertexGroupId = null;
let vertexGroupArmatureSelection = null;
let vertexGroupBoneSelection = null;
let selectedAnimationDopeKey = null;
let selectedAnimationGraphFrames = new Set();
let selectedAnimationGraphTrackId = null;
let selectedAnimationGraphGroupSelection = [];
let animationGraphClipboard = null;
let selectedAnimationActionId = null;
let selectedAnimationNlaStripKey = null;
let selectedAnimationNlaTransitionKey = null;
let selectedAnimationNlaInfluenceChannel = 'location.x';
let selectedAnimationNlaGraphKeyFrame = null;
let selectedAnimationBoneNlaGraphKeyFrame = null;
let animationBoneNlaGraphKeyDrag = null;
let animationNlaGraphHandleDrag = null;
let animationGraphBoxSelectMode = false;
let animationGraphKeyDrag = null;
let animationGraphBoxDrag = null;
let animationGraphDrag = null;
let animationGraphNavigationDrag = null;
let animationGraphSecondaryNavigationDrag = null;
let animationGraphSplitPanesEnabled = (() => { try { return localStorage.getItem('bl3nd-animation-graph-split') === '1'; } catch { return false; } })();
let uvPreviewOwner = null;
let uvPreviewSelectedIsland = -1;
let uvPreviewSelectedVertex = null;
let uvPreviewEdgeSelectMode = false;
let uvPreviewSelectedBoundaryEdge = null;
let uvPreviewSelectedBoundaryEdges = [];
let uvPreviewGeometryCache = null;
let uvPreviewSeamCacheKey = null;
let uvPreviewIslandCache = null;
let uvPreviewOverlapCache = null;
let uvPreviewQualityAnalysis = null;
let uvPreviewQualityOwner = null;
let uvPreviewQualityGeometry = null;
let uvPreviewQualityCornerSignature = null;
let uvPreviewQualityTriangleMap = null;
let uvPreviewQualityVisible = false;
let uvPreviewDrag = null;
let sculptModeEnabled = false;
let sculptSession = null;
let groundPaintModeEnabled = false;
let groundPaintSession = null;
let groundPaintSettings = { mode: 'paint', radius: 2, strength: 0.65 };
let sculptSettings = normalizeSculptSettings(DEFAULT_SCULPT_SETTINGS);
let activeSculptRemeshJob = null;
let sculptTopologyPreviewScheduler = null;
let sceneAutosaveEnabled = false;
let autosaveFailureNotified = false;
let sceneAutosave = null;
function canPersistScene() {
  return sceneAutosaveEnabled && !modalTransform.active && !loopCutModal.active && !bevelModal.active &&
    !faceOperationModal.active && !viewport.modalOperationActive;
}
function scheduleSceneAutosave() {
  if (!sceneAutosave || !canPersistScene()) return false;
  return sceneAutosave.schedule(() => sceneDocument.serialize(), canPersistScene);
}
let inactiveOffloadScheduled = false;
function scheduleInactiveMeshOffload() {
  if (!inactiveMeshStore || !capabilities.storage || !canPersistScene() || inactiveOffloadScheduled) return false;
  inactiveOffloadScheduled = true;
  const enqueue = typeof globalThis.requestIdleCallback === 'function'
    ? callback => globalThis.requestIdleCallback(callback, { timeout: 1800 })
    : callback => setTimeout(callback, 500);
  enqueue(async () => {
    inactiveOffloadScheduled = false;
    if (!canPersistScene() || modifierStack.busy || modifierStack.isPreviewing || sculptSession || groundPaintSession || activeSculptRemeshJob) return;
    try {
      const count = await sceneDocument.offloadInactiveMeshes({
        maxObjects: capabilities.tier === 'PC' ? 8 : 3,
        isProtected: mesh => sceneExplorer?.isObjectExpanded(mesh) === true
      });
      if (count > 0) scheduleInactiveMeshOffload();
    } catch (error) { console.warn('[Bl3nd inactive mesh cache]', error); }
  });
  return true;
}
async function checkpointCommittedSceneBeforeModal() {
  if (!sceneAutosave || !sceneAutosaveEnabled || !canPersistScene()) return false;
  return sceneAutosave.flush(() => sceneDocument.serialize(), canPersistScene);
}
function updateAutosaveIndicator(state, detail = null) {
  const indicator = $('#autosave-indicator');
  const labels = {
    loading: 'LOCAL · CHECKING', ready: 'LOCAL · READY',
    restored: 'LOCAL · RESTORED', cleared: 'LOCAL · CLEARED', pending: 'LOCAL · PENDING',
    saving: 'LOCAL · SAVING', saved: 'LOCAL · SAVED',
    deferred: 'LOCAL · WAITING', unavailable: 'LOCAL · UNAVAILABLE',
    error: 'LOCAL · SAVE ERROR'
  };
  if (indicator) {
    indicator.textContent = labels[state] || 'LOCAL RECOVERY';
    indicator.dataset.state = state;
    indicator.title = detail instanceof Error ? detail.message : 'The latest committed scene is stored locally on this browser/device. Use Export for a portable copy.';
  }
  if (state === 'error' && !autosaveFailureNotified) {
    autosaveFailureNotified = true;
    notify('Local scene recovery could not save. Use Export to keep a copy of your work.', 'error');
  }
}
function syncProjectionUI(mode = viewport.projectionMode()) {
  const state = syncProjectionToggleButton($('#projection-toggle'), mode);
  syncProjectionToggleButton($('#mobile-projection-toggle'), mode);
  const cameraView = viewport.cameraView;
  const localView = viewport.localViewActive;
  const label = $('#view-label');
  if (label) label.textContent = cameraView
    ? `Camera · ${cameraView.name || 'Camera'}`
    : `${localView ? 'Local · ' : ''}User ${state?.mode === 'orthographic' ? 'Orthographic' : 'Perspective'}`;
  for (const control of $$('[data-view], [data-projection-toggle], #frame-btn, #local-view-btn')) {
    control.disabled = Boolean(cameraView);
  }
  const localViewButton = $('#local-view-btn');
  if (localViewButton) {
    localViewButton.textContent = localView ? 'Exit' : 'Isolate';
    localViewButton.setAttribute('aria-pressed', String(localView));
    localViewButton.title = localView ? 'Exit Local View (Numpad /)' : 'Isolate selected objects · Numpad /';
    localViewButton.classList.toggle('active', localView);
  }
  const viewButton = $('#camera-view');
  const exitButton = $('#camera-exit-view');
  if (viewButton) viewButton.disabled = !sceneDocument.activeCamera || cameraView === sceneDocument.activeCamera;
  if (exitButton) exitButton.hidden = !cameraView;
}
viewport.onProjectionChange = syncProjectionUI;
viewport.onLocalViewChange = () => syncProjectionUI();
viewport.onCameraViewChange = () => { syncProjectionUI(); refresh(); };
syncProjectionUI();
loadingProgress(43, 'Viewport created · preparing the scene document…');

let ui;
let sceneExplorer = null;
let touchController = null;
function formatHistoryBytes(bytes = 0) {
  if (!bytes) return '0 KB';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
function refreshHistoryPanel(info = {}) {
  const host = $('#history-list');
  const summary = $('#history-summary');
  if (!host || !summary || !undoManager) return;
  const timeline = undoManager.getTimeline();
  summary.textContent = `${info.undo ?? undoManager.index + 1} Undo · ${info.redo ?? Math.max(0, timeline.entries.length - timeline.index - 1)} Redo · ${formatHistoryBytes(info.totalBytes)} stored · ${info.persistent ? 'On this device' : 'This session'}`;
  host.replaceChildren();
  if (!timeline.entries.length) {
    const empty = document.createElement('div');
    empty.className = 'empty-state';
    empty.textContent = 'No modeling changes yet. Completed edits will appear here.';
    host.append(empty);
    return;
  }
  const makeRow = ({ index, label, current, direction, createdAt, baseline = false }) => {
    const row = document.createElement('button');
    row.type = 'button';
    row.className = `history-entry${current ? ' is-current' : ''}${baseline ? ' is-baseline' : ''}`;
    row.disabled = current || undoManager.restoring;
    row.dataset.historyIndex = String(index);
    row.setAttribute('aria-current', current ? 'step' : 'false');
    const copy = document.createElement('span');
    copy.className = 'history-entry-copy';
    const title = document.createElement('strong');
    title.className = 'history-entry-title';
    title.textContent = label;
    const time = document.createElement('small');
    time.className = 'history-entry-time';
    time.textContent = createdAt ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(createdAt)) : (baseline ? 'Beginning of retained history' : 'Saved step');
    copy.append(title, time);
    const state = document.createElement('span');
    state.className = 'history-entry-state';
    state.textContent = current ? 'CURRENT' : direction === 'undo' ? 'UNDO TO HERE' : 'REDO TO HERE';
    row.append(copy, state);
    return row;
  };
  host.append(makeRow({
    index: -1,
    label: 'Earliest saved state',
    current: timeline.index === -1,
    direction: 'undo',
    baseline: true
  }));
  for (const entry of timeline.entries) {
    host.append(makeRow({ ...entry, label: `Step ${entry.index + 1} · ${formatHistoryLabel(entry.label)}` }));
  }
}
function refreshUndoControls(info = {}) {
  const undoButton = $('#undo-btn');
  const redoButton = $('#redo-btn');
  const summary = `${info.undo || 0} Undo · ${info.redo || 0} Redo · ${formatHistoryBytes(info.totalBytes)} stored${info.persistent ? ' on this device' : ' for this session'}`;
  if (undoButton) {
    undoButton.disabled = !info.canUndo;
    undoButton.title = `Undo (Ctrl+Z) · ${summary}`;
    undoButton.setAttribute('aria-label', `Undo · ${info.undo || 0} available`);
  }
  if (redoButton) {
    redoButton.disabled = !info.canRedo;
    redoButton.title = `Redo (Ctrl+Shift+Z) · ${summary}`;
    redoButton.setAttribute('aria-label', `Redo · ${info.redo || 0} available`);
  }
  refreshHistoryPanel(info);
}
const undoManager = new UndoManager({
  maxEntries: capabilities.maxUndoEntries,
  maxBytes: capabilities.undoHistoryMaxBytes,
  maxSnapshotBytes: capabilities.undoHistoryMaxSnapshotBytes,
  maxMemoryBytes: capabilities.undoHistoryMaxMemoryBytes,
  status,
  onChange: refreshUndoControls,
  onRestore: async snapshot => { await sceneDocument.restore(snapshot); await reapplyModifiers(); refresh(); scheduleSceneAutosave(); scheduleInactiveMeshOffload(); }
});
loadingProgress(78, 'Restoring compressed local Undo/Redo history…');
await undoManager.initialize();
const modalTransform = new ModalTransform({ document: sceneDocument, undoManager, viewport, status, transformSnapSettings: loadTransformSnapSettings(), proportionalSettings: loadProportionalSettings(),
  getAutoKeyContext: () => ({ enabled: sceneDocument.getAnimationSettings().autoKey, frame: animationCurrentFrame }),
  onChange: () => { viewport.invalidateSelectionOutlines(); ui?.refreshModal(); } });
const loopCutModal = new LoopCutModal({ document: sceneDocument, undoManager, viewport, status, onChange: () => { refresh(); ui?.refreshModal(); } });
const bevelModal = new BevelModal({ document: sceneDocument, undoManager, viewport, status, onChange: () => { refresh(); ui?.refreshModal(); } });
const faceOperationModal = new FaceOperationModal({ document: sceneDocument, undoManager, viewport, status, onChange: () => { refresh(); ui?.refreshModal(); } });
sceneAutosave = new SceneAutosave({ onState: updateAutosaveIndicator });
viewport.onModalPointerStart = event => faceOperationModal.setPointerAnchor({ x: event.clientX, y: event.clientY });
let animationCurrentFrame = 1;
let animationPlaybackActive = false;
let animationPlaybackRaf = 0;
let animationPlaybackTimestamp = 0;
let animationMotionPathStatus = 'No Motion Paths calculated.';

function autoKeyTransformTarget(object, frame = animationCurrentFrame) {
  if (!sceneDocument.getAnimationSettings().autoKey) return null;
  const result = sceneDocument.setTransformKeyframeForObject(object, Math.round(Number(frame)), { autoKey: true });
  status(result.changed
    ? `Auto Key · ${object?.name || 'Scene target'} · frame ${result.frame}${result.storedFrame !== result.frame ? ` (Action frame ${result.storedFrame})` : ''}`
    : `Auto Key skipped · ${result.reason || 'the transform could not be recorded'}`);
  refreshAnimationTimelineUI();
  return result;
}

function autoKeyMaterialTarget(object, slotIndex = activeMaterialSlotIndex, frame = animationCurrentFrame) {
  if (!sceneDocument.getAnimationSettings().autoKey) return null;
  const result = sceneDocument.setMaterialKeyframeForObject(object, Math.round(Number(frame)), Number(slotIndex), { autoKey: true });
  status(result.changed
    ? `Auto Key · ${object?.name || 'Mesh'} material slot ${Number(slotIndex) + 1} · frame ${result.frame}${result.storedFrame !== result.frame ? ` (Action frame ${result.storedFrame})` : ''}`
    : `Auto Key skipped · ${result.reason || 'the material could not be recorded'}`);
  refreshAnimationTimelineUI();
  return result;
}

const commandBus = new CommandBus({
  undoManager,
  status,
  onBeforeCommand: async ({ name, payload, branchSensitive }) => {
    if (viewport.renderCaptureActive) {
      status('Camera render in progress · wait for PNG capture to finish before changing the scene.');
      return false;
    }
    if (animationPlaybackActive && !name.startsWith('view.')) pauseAnimationPlayback();
    if (undoManager.restoring) throw new Error('Wait for History to finish restoring the scene.');
    // A new undoable edit after time-traveling would delete the saved Redo path.
    // Confirm before touching any transient preview or session state. Selection,
    // camera and other non-undoable commands never enter this confirmation gate.
    if (branchSensitive && undoManager.canRedo) {
      const accepted = confirmHistoryBranchChange({
        undoManager,
        action: formatHistoryLabel(name),
        confirm: message => window.confirm(message)
      });
      if (!accepted) {
        status('Change cancelled · restored scene and Redo history kept');
        return false;
      }
    }
    // Cold topology is hydrated before any selection, edit-mode transition or
    // command handler that expects HalfEdgeMesh source data.
    const coldTargets = new Set();
    const addColdTarget = mesh => {
      if (mesh && sceneDocument.objects.includes(mesh) && mesh.userData?.bl3ndColdMeshRef) coldTargets.add(mesh);
    };
    addColdTarget(payload?.mesh);
    addColdTarget(payload?.object);
    if (name.startsWith('mesh.') || name.startsWith('sculpt.') ||
      name === 'mode.toggle_edit' && sceneDocument.mode === 'object' ||
      name === 'mode.set' && payload?.mode === 'edit') addColdTarget(sceneDocument.activeObject);
    if (name === 'object.duplicate') {
      for (const mesh of sceneDocument.getSelectedObjects()) addColdTarget(mesh);
    }
    if (name === 'object.set_origin') {
      for (const mesh of sceneDocument.getSelectedObjects()) addColdTarget(mesh);
      if (!sceneDocument.selectedObjects.size) addColdTarget(sceneDocument.activeObject);
    }
    if (name === 'cursor.to_selection' && sceneDocument.mode === 'edit') addColdTarget(sceneDocument.activeObject);
    if (name === 'object.delete') {
      const targets = sceneDocument.getSelectedObjects();
      if (!targets.length && sceneDocument.activeObject) targets.push(sceneDocument.activeObject);
      addColdTarget(sceneDocument.objects.filter(mesh => !targets.includes(mesh)).at(-1) || null);
    }
    if (['object.select_all', 'object.invert_selection'].includes(name)) {
      const next = resolveObjectSelectionAction({
        objects: sceneDocument.objects, selectedObjects: sceneDocument.selectedObjects,
        activeObject: sceneDocument.activeObject, action: name === 'object.select_all' ? 'select_all' : 'invert_selection'
      });
      addColdTarget(next?.activeObject);
    }
    for (const mesh of coldTargets) {
      const loaded = await sceneDocument.ensureObjectMeshHot(mesh);
      if (!loaded) throw new Error(`Could not restore editable topology for ${mesh.name || 'object'}.`);
    }
    // Restore temporary sculpt geometry before any unrelated command, including
    // keyboard/touch paths that dispatch directly instead of going through run().
    if (!name.startsWith('sculpt.') && sculptSession) cancelSculptStroke();
    if (!name.startsWith('sculpt.') && !name.startsWith('view.') && sculptModeEnabled) setSculptMode(false, { announce: false });
    if (name !== 'object.paint_ground_surface_layer' && groundPaintSession) cancelGroundPaintStroke();
    if (name !== 'object.paint_ground_surface_layer' && !name.startsWith('view.') && groundPaintModeEnabled) void setGroundPaintMode(false, { announce: false });
    // Keyboard/touch controllers can dispatch directly; restore transient stage
    // geometry before every scene command, not only commands routed through run().
    if (!name.startsWith('view.') && modifierStack?.isPreviewing) {
      modifierStack.restoreStagePreview();
      refreshModifiers();
    }
  },
  onCommand: ({ name, recordUndo } = {}) => {
    if (recordUndo && !String(name || '').startsWith('view.') && viewport.animationMotionPathGroup) {
      viewport.clearAnimationMotionPaths();
      animationMotionPathStatus = `Motion Paths cleared after ${String(name || 'scene edit').replaceAll('.', ' ')}. Recalculate to preview the updated animation.`;
      const pathStatus = $('#animation-motion-path-status');
      if (pathStatus) pathStatus.textContent = animationMotionPathStatus;
    }
    scheduleSceneAutosave();
    scheduleInactiveMeshOffload();
  }
});
viewport.onTransformGizmoStart = ({ handle, point, event }) => {
  if (!modalTransform.active) return false;
  const modifier = { shiftKey: event?.shiftKey === true };
  if (handle.kind === 'free') return modalTransform.setFreeConstraint(point, modifier);
  if (handle.kind === 'plane') return (modalTransform.setAxis(handle.axis, true, point, modifier), true);
  return (modalTransform.setAxis(handle.axis, false, point, modifier), true);
};
viewport.onModalTransformPointerStart = (point, event) => modalTransform.reanchorPointer(point, { shiftKey: event?.shiftKey === true });
viewport.onModalTransformPointerEnd = () => modalTransform.clearPointerPrecisionModifier();
viewport.onTransformGizmoPointerEnd = () => modalTransform.clearPointerPrecisionModifier();
viewport.onTransformGestureInterrupted = ({ reason } = {}) => {
  if (!modalTransform.active) return;
  const label = ({
    pointercancel: 'pointer cancelled',
    lostpointercapture: 'pointer capture lost',
    blur: 'window focus lost',
    visibilitychange: 'app hidden'
  })[reason] || 'input interrupted';
  run('transform.modal_cancel').then(() => {
    status('Transform cancelled · ' + label + ' · original state restored');
  });
};
viewport.onModalTransformPointerMove = point => {
  commandBus.dispatch('transform.modal_update', { point });
  ui.refreshModal();
};
viewport.onTransformGizmoMove = point => commandBus.dispatch('transform.modal_update', { point });
viewport.onTransformGizmoEnd = () => run('transform.modal_confirm');
viewport.onTransformGizmoCancel = () => run('transform.modal_cancel');
const modifierStack = new ModifierStack({ onStatus: status, onProgress: updateModifierProgress, budget: getModifierBudget(capabilities) });
viewport.onBeforePick = () => {
  // A preview can change triangle/face indices. Restore the accepted result
  // before any viewport raycast maps a hit back to the editable source cage.
  if (modifierStack.isPreviewing) {
    modifierStack.restoreStagePreview();
    refreshModifiers();
  }
};
$('#modifier-cancel-btn').addEventListener('click', () => modifierStack.cancel('Cancelled by user. The previous evaluated mesh was kept.'));
syncModifierBusyControls();
const modelIO = new ModelIO(sceneDocument, notify, viewport);
loadingProgress(50, 'Scene document, undo history and model I/O are initialized…');

function syncAnimationInterpolationControls() {
  const interactionBlocked = sceneDocument.mode !== 'object' || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  const transformControl = $('#animation-interpolation');
  const materialControl = $('#material-animation-interpolation');
  if (animationPlaybackActive) {
    if (transformControl) transformControl.disabled = true;
    if (materialControl) materialControl.disabled = true;
    return;
  }
  const frame = Math.round(animationCurrentFrame);
  const targets = sceneDocument.getSelectedAnimationTargets();
  const transformKeys = targets.map(object => sceneDocument.getTransformKeyframes(object).find(keyframe => keyframe.frame === frame)).filter(Boolean);
  const modes = [...new Set(transformKeys.map(keyframe => keyframe.interpolation || 'LINEAR'))];
  if (transformControl) {
    if (document.activeElement !== transformControl) transformControl.value = modes.length > 1 ? 'mixed' : modes[0] || 'LINEAR';
    transformControl.disabled = !transformKeys.length || interactionBlocked || animationPlaybackActive;
  }
  const materialMesh = sceneDocument.activeSelectionKind === 'mesh' ? sceneDocument.activeObject : null;
  const materialTrack = materialMesh && sceneDocument.objects.includes(materialMesh)
    ? sceneDocument.getMaterialAnimationTracks(materialMesh).find(track => track.slotIndex === activeMaterialSlotIndex) : null;
  const materialKey = materialTrack?.keyframes.find(keyframe => keyframe.frame === frame) || null;
  if (materialControl) {
    if (document.activeElement !== materialControl) materialControl.value = materialKey?.interpolation || 'LINEAR';
    materialControl.disabled = !materialKey || interactionBlocked || animationPlaybackActive;
  }
}

function syncAnimationPlayheadUI() {
  const settings = sceneDocument.getAnimationSettings();
  const slider = $('#animation-frame');
  if (slider && document.activeElement !== slider) slider.value = String(Math.max(settings.startFrame, Math.min(settings.endFrame, Math.round(animationCurrentFrame))));
  for (const marker of ($('#animation-keyframe-strip')?.querySelectorAll('[data-frame]') || [])) {
    marker.setAttribute('aria-current', String(Number(marker.dataset.frame) === Math.round(animationCurrentFrame)));
  }
  const frameLabel = $('#animation-frame-value');
  if (frameLabel) frameLabel.textContent = `${Math.round(animationCurrentFrame)} / ${settings.endFrame}`;
  const playButton = $('#animation-play-toggle');
  if (playButton) {
    playButton.textContent = animationPlaybackActive ? 'Pause' : 'Play';
    playButton.setAttribute('aria-pressed', String(animationPlaybackActive));
  }
  syncAnimationInterpolationControls();
  syncAnimationDopeSheetPlayhead();
}

function refreshAnimatedMaterialControls() {
  if (sceneDocument.activeSelectionKind !== 'mesh' || !sceneDocument.activeObject || !sceneDocument.objects.includes(sceneDocument.activeObject)) return;
  const settings = sceneDocument.getMaterialSettings(sceneDocument.activeObject, activeMaterialSlotIndex);
  if (!settings) return;
  const color = $('#material-color');
  const roughness = $('#material-roughness');
  const metalness = $('#material-metalness');
  const detail = $('#material-detail-strength');
  if (color && document.activeElement !== color) color.value = materialColorInputValue(settings.color);
  if (roughness && document.activeElement !== roughness) roughness.value = String(settings.roughness);
  if (metalness && document.activeElement !== metalness) metalness.value = String(settings.metalness);
  if (detail && document.activeElement !== detail) detail.value = String(settings.detailStrength);
  if ($('#material-roughness-value')) $('#material-roughness-value').textContent = settings.roughness.toFixed(2);
  if ($('#material-metalness-value')) $('#material-metalness-value').textContent = settings.metalness.toFixed(2);
  if ($('#material-detail-strength-value')) $('#material-detail-strength-value').textContent = settings.detailStrength.toFixed(2);
}

function getAnimationDopeSheetTracks() {
  return buildAnimationDopeSheetTracks({
    meshes: sceneDocument.objects, cameras: sceneDocument.cameras, lights: sceneDocument.lights,
    getTransformKeyframes: object => sceneDocument.getTransformKeyframes(object),
    getMaterialAnimationTracks: mesh => sceneDocument.getMaterialAnimationTracks(mesh),
    getMaterialSlotLabels: mesh => sceneDocument.getMaterialSlotLabels(mesh)
  });
}

const ANIMATION_GRAPH_SVG_NS = 'http://www.w3.org/2000/svg';
const ANIMATION_GRAPH_VIEW = Object.freeze({ width: 720, height: 300, left: 48, right: 704, top: 18, bottom: 258 });

function createAnimationGraphElement(name, attributes = {}, text = null) {
  const element = document.createElementNS(ANIMATION_GRAPH_SVG_NS, name);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  if (text !== null) element.textContent = String(text);
  return element;
}

function getSelectedAnimationGraphTrack() {
  if (!selectedAnimationDopeKey) return null;
  return getAnimationDopeSheetTracks().find(track => track.id === selectedAnimationDopeKey.trackId) || null;
}

function getAnimationGraphKeyframes(track) {
  if (!track) return [];
  if (track.slotIndex !== null) {
    return sceneDocument.getMaterialAnimationTracks(track.object).find(item => item.slotIndex === track.slotIndex)?.keyframes || [];
  }
  return sceneDocument.getTransformKeyframes(track.object);
}

function setAnimationDopeKeyGroupSelection(items, preferredActive = null) {
  const tracks = getAnimationDopeSheetTracks();
  const trackById = new Map(tracks.map(track => [track.id, track]));
  const normalized = [];
  const seen = new Set();
  let family = null;
  for (const item of Array.isArray(items) ? items : []) {
    const track = trackById.get(String(item?.trackId ?? ''));
    const frame = Number(item?.frame);
    if (!track || !Number.isInteger(frame) || !track.keyframes.some(key => key.frame === frame)) continue;
    const trackFamily = getAnimationGraphTrackFamily(track);
    if (family && family !== trackFamily) return false;
    family ||= trackFamily;
    const id = `${track.id}@${frame}`;
    if (seen.has(id)) continue;
    seen.add(id);
    normalized.push({ trackId: track.id, frame });
    if (normalized.length > 120) return false;
  }
  if (!normalized.length) return false;
  const activeId = preferredActive?.trackId;
  const activeFrame = Number(preferredActive?.frame);
  const active = normalized.find(item => item.trackId === activeId && item.frame === activeFrame) || normalized.at(-1);
  const track = trackById.get(active.trackId);
  selectedAnimationGraphGroupSelection = normalized;
  if (new Set(normalized.map(item => item.trackId)).size > 1) {
    animationGraphBoxSelectMode = false;
    $('#animation-graph-canvas')?.classList.remove('is-box-selecting');
  }
  selectedAnimationDopeKey = {
    trackId: track.id, targetKind: track.targetKind, targetUuid: track.targetUuid,
    slotIndex: track.slotIndex, frame: active.frame
  };
  selectedAnimationGraphTrackId = track.id;
  selectedAnimationGraphFrames = new Set(normalized.filter(item => item.trackId === track.id).map(item => item.frame));
  return true;
}

function setAnimationGraphSelection(track, frames, preferredActiveFrame = null) {
  if (!track) return false;
  const keyframes = getAnimationGraphKeyframes(track);
  const available = new Set(keyframes.map(key => key.frame));
  const next = [...new Set((Array.isArray(frames) ? frames : []).map(Number))]
    .filter(frame => Number.isInteger(frame) && available.has(frame))
    .sort((a, b) => a - b);
  if (!next.length) return false;
  const activeFrame = next.includes(Number(preferredActiveFrame)) ? Number(preferredActiveFrame) : next[0];
  return setAnimationDopeKeyGroupSelection(next.map(frame => ({ trackId: track.id, frame })), { trackId: track.id, frame: activeFrame });
}

function getAnimationGraphGroupSelectionStats() {
  const trackIds = new Set(selectedAnimationGraphGroupSelection.map(item => item.trackId));
  return { keyCount: selectedAnimationGraphGroupSelection.length, trackCount: trackIds.size, multiTrack: trackIds.size > 1 };
}

function getAnimationGraphGroupSelectionPlans() {
  const tracks = getAnimationDopeSheetTracks();
  const trackById = new Map(tracks.map(track => [track.id, track]));
  const grouped = new Map();
  for (const item of selectedAnimationGraphGroupSelection) {
    const track = trackById.get(item.trackId);
    if (!track || !track.keyframes.some(key => key.frame === item.frame)) return null;
    if (!grouped.has(track.id)) grouped.set(track.id, { trackId: track.id, object: track.object, slotIndex: track.slotIndex, frames: [] });
    grouped.get(track.id).frames.push(item.frame);
  }
  return [...grouped.values()].map(group => ({ ...group, frames: [...new Set(group.frames)].sort((a, b) => a - b) }));
}

function graphInteractionBlocked() {
  return sceneDocument.mode !== 'object' || animationPlaybackActive || Boolean(
    viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive
  );
}

function graphPointerPoint(event, svg, scale) {
  const bounds = svg.getBoundingClientRect();
  return {
    x: ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * scale.view.width,
    y: ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * scale.view.height
  };
}

async function moveSelectedAnimationGraphKeys(deltaFrames) {
  const track = getSelectedAnimationGraphTrack();
  const stats = getAnimationGraphGroupSelectionStats();
  if (!track || !stats.keyCount || graphInteractionBlocked()) return;
  if (stats.multiTrack) {
    const groups = getAnimationGraphGroupSelectionPlans();
    if (!groups) { notify('One or more selected graph keys are stale. Reselect the keys before moving them.', 'error'); return; }
    await run('animation.graph.keys.move_batch', { groups, deltaFrames });
    return;
  }
  const frames = [...selectedAnimationGraphFrames].sort((a, b) => a - b);
  await run('animation.graph.keys.move', { object: track.object, slotIndex: track.slotIndex, frames, deltaFrames });
}

function getSelectedAnimationGraphValueChannels(svg = $('#animation-graph-canvas')) {
  const active = $('#animation-graph-channel')?.value;
  const track = getSelectedAnimationGraphTrack();
  if (!active || !track) return [];
  const trackType = track.slotIndex === null ? 'transform' : 'material';
  const group = getAnimationGraphChannelGroup(trackType, active);
  const visible = Array.isArray(svg?._visibleChannels) ? svg._visibleChannels : [active];
  const compatible = visible.filter(channel => getAnimationGraphChannelGroup(trackType, channel) === group);
  return compatible.includes(active) ? compatible : [active];
}

async function transformSelectedAnimationGraphKeyValues(valueDelta) {
  const track = getSelectedAnimationGraphTrack();
  const frames = [...selectedAnimationGraphFrames].sort((a, b) => a - b);
  const channels = getSelectedAnimationGraphValueChannels();
  const stats = getAnimationGraphGroupSelectionStats();
  if (!track || !stats.keyCount || !channels.length || graphInteractionBlocked()) return;
  if (stats.multiTrack) {
    const groups = getAnimationGraphGroupSelectionPlans();
    if (!groups) { notify('One or more selected graph keys are stale. Reselect the keys before changing their values.', 'error'); return; }
    await run('animation.graph.keys.value_transform_batch', { groups, channels, valueDelta });
    return;
  }
  if (!frames.length) return;
  await run('animation.graph.keys.value_transform', {
    object: track.object, slotIndex: track.slotIndex, frames, channels, valueDelta
  });
}

async function nudgeSelectedAnimationGraphKeyValues(direction) {
  const scale = $('#animation-graph-canvas')?._graphScale;
  if (!scale || !Number.isFinite(scale.minValue) || !Number.isFinite(scale.maxValue)) return;
  const channels = getSelectedAnimationGraphValueChannels();
  const step = channels.some(channel => channel.startsWith('color.'))
    ? 1 : Math.max(1e-4, (scale.maxValue - scale.minValue) / 200);
  await transformSelectedAnimationGraphKeyValues(Math.sign(Number(direction) || 0) * step);
}

function getAnimationGraphTrackFamily(track) {
  return track?.slotIndex === null ? 'transform' : track ? 'material' : null;
}

function syncAnimationGraphClipboardControls(track = getSelectedAnimationGraphTrack(), blocked = graphInteractionBlocked()) {
  const copyButton = $('#animation-graph-copy');
  const pasteButton = $('#animation-graph-paste');
  const status = $('#animation-graph-clipboard-status');
  const family = getAnimationGraphTrackFamily(track);
  const compatibleDestination = Boolean(animationGraphClipboard && track &&
    animationGraphClipboard.sourceTrackId !== track.id && animationGraphClipboard.trackType === family);
  const groupStats = getAnimationGraphGroupSelectionStats();
  if (copyButton) copyButton.disabled = blocked || !track || selectedAnimationGraphFrames.size === 0 || groupStats.multiTrack;
  if (pasteButton) pasteButton.disabled = blocked || !compatibleDestination || groupStats.multiTrack;
  if (status) {
    status.textContent = animationGraphClipboard
      ? `Clipboard · ${animationGraphClipboard.keyframes.length} ${animationGraphClipboard.trackType} key${animationGraphClipboard.keyframes.length === 1 ? '' : 's'} copied from ${animationGraphClipboard.sourceLabel}. Select a different ${animationGraphClipboard.trackType} track and set the playhead to the first pasted frame.`
      : 'Graph clipboard is empty. Copy selected keys, then select another compatible track.';
  }
}

function copySelectedAnimationGraphKeys() {
  const track = getSelectedAnimationGraphTrack();
  const frames = [...selectedAnimationGraphFrames].sort((a, b) => a - b);
  if (!track || !frames.length || graphInteractionBlocked()) return;
  const result = copyAnimationGraphKeyframes(getAnimationGraphKeyframes(track), frames);
  if (!result.ok) { notify(result.reason || 'The selected graph keys could not be copied.', 'error'); return; }
  animationGraphClipboard = {
    sourceTrackId: track.id,
    trackType: getAnimationGraphTrackFamily(track),
    sourceLabel: `${track.name} · ${track.label}`,
    keyframes: result.keyframes,
    firstSourceFrame: result.firstSourceFrame,
    activeSourceFrame: frames.includes(Number(selectedAnimationDopeKey?.frame))
      ? Number(selectedAnimationDopeKey.frame) : result.firstSourceFrame
  };
  refreshAnimationGraphEditor();
  notify(`Copied ${result.copiedCount} complete ${animationGraphClipboard.trackType} key${result.copiedCount === 1 ? '' : 's'} to the Graph clipboard.`, 'success');
}

async function pasteSelectedAnimationGraphKeys() {
  const track = getSelectedAnimationGraphTrack();
  const clipboard = animationGraphClipboard;
  if (!track || !clipboard || graphInteractionBlocked()) return;
  const family = getAnimationGraphTrackFamily(track);
  if (track.id === clipboard.sourceTrackId) {
    notify('Select a different animation track before pasting these copied keys.', 'error');
    return;
  }
  if (family !== clipboard.trackType) {
    notify('Paste only between compatible Transform tracks or between Material-slot tracks.', 'error');
    return;
  }
  await run('animation.graph.keys.paste', {
    object: track.object, slotIndex: track.slotIndex,
    sourceTrackId: clipboard.sourceTrackId, destinationTrackId: track.id
  });
}

async function duplicateSelectedAnimationGraphKeys() {
  const track = getSelectedAnimationGraphTrack();
  const stats = getAnimationGraphGroupSelectionStats();
  if (!track || !stats.keyCount || graphInteractionBlocked()) return;
  if (stats.multiTrack) {
    const groups = getAnimationGraphGroupSelectionPlans();
    if (!groups) { notify('One or more selected graph keys are stale. Reselect the keys before duplicating them.', 'error'); return; }
    await run('animation.graph.keys.duplicate_batch', { groups });
    return;
  }
  const frames = [...selectedAnimationGraphFrames].sort((a, b) => a - b);
  if (!frames.length) return;
  await run('animation.graph.keys.duplicate', {
    object: track.object, slotIndex: track.slotIndex, frames
  });
}

async function deleteSelectedAnimationGraphKeys() {
  const track = getSelectedAnimationGraphTrack();
  const stats = getAnimationGraphGroupSelectionStats();
  if (!track || !stats.keyCount || graphInteractionBlocked()) return;
  if (stats.multiTrack) {
    const groups = getAnimationGraphGroupSelectionPlans();
    if (!groups) { notify('One or more selected graph keys are stale. Reselect the keys before deleting them.', 'error'); return; }
    await run('animation.graph.keys.delete_batch', { groups });
    return;
  }
  const frames = [...selectedAnimationGraphFrames].sort((a, b) => a - b);
  await run('animation.graph.keys.delete', { object: track.object, slotIndex: track.slotIndex, frames });
}

function beginAnimationGraphBoxSelect(event) {
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  const track = getSelectedAnimationGraphTrack();
  if (!svg || !scale || !track || graphInteractionBlocked() || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const point = graphPointerPoint(event, svg, scale);
  const plot = scale.view;
  const x = Math.max(plot.left, Math.min(plot.right, point.x));
  const y = Math.max(plot.top, Math.min(plot.bottom, point.y));
  const rect = createAnimationGraphElement('rect', {
    x, y, width: 0, height: 0, class: 'animation-graph-selection-box', 'data-graph-selection-box': 'true'
  });
  animationGraphBoxDrag = {
    pointerId: event.pointerId, trackId: track.id, bounds: svg.getBoundingClientRect(),
    scale, startX: x, startY: y, currentX: x, currentY: y, additive: event.shiftKey, rect
  };
  svg.classList.add('is-box-selecting');
  svg.append(rect);
  svg.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function beginAnimationGraphKeyPointer(event, marker) {
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  const track = getSelectedAnimationGraphTrack();
  const frame = Number(marker.dataset.graphKeyFrame);
  if (!svg || !scale || !track || !Number.isInteger(frame) || graphInteractionBlocked() || getAnimationGraphGroupSelectionStats().multiTrack) return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  if (event.shiftKey) {
    const next = new Set(selectedAnimationGraphTrackId === track.id ? selectedAnimationGraphFrames : []);
    if (next.has(frame)) {
      if (next.size > 1) next.delete(frame);
    } else next.add(frame);
    setAnimationGraphSelection(track, [...next], frame);
    refreshAnimationDopeSheet();
    event.preventDefault();
    return;
  }
  if (!selectedAnimationGraphFrames.has(frame) || selectedAnimationGraphTrackId !== track.id) {
    setAnimationGraphSelection(track, [frame], frame);
  } else {
    setAnimationGraphSelection(track, [...selectedAnimationGraphFrames], frame);
  }
  const bounds = svg.getBoundingClientRect();
  animationGraphKeyDrag = {
    pointerId: event.pointerId, trackId: track.id, targetUuid: track.targetUuid,
    targetKind: track.targetKind, slotIndex: track.slotIndex,
    frames: [...selectedAnimationGraphFrames], activeFrame: frame,
    startX: event.clientX, startY: event.clientY, bounds, scale,
    keyframes: getAnimationGraphKeyframes(track),
    channels: getSelectedAnimationGraphValueChannels(svg), mode: null,
    deltaFrames: 0, deltaValue: 0
  };
  svg.setPointerCapture?.(event.pointerId);
  event.preventDefault();
  refreshAnimationDopeSheet();
}


function getAnimationNLAGraphChannelGroup(channel) {
  if (String(channel).startsWith('location.')) return 'Location';
  if (String(channel).startsWith('scale.')) return 'Scale';
  if (channel === 'rotation') return 'Rotation';
  if (String(channel).startsWith('color.')) return 'Base Color';
  return 'PBR';
}

function getAnimationNLAGraphChannelLabel(channel) {
  const labels = {
    'location.x': 'Location X', 'location.y': 'Location Y', 'location.z': 'Location Z',
    rotation: 'Rotation', 'rotation.x': 'Rotation X', 'rotation.y': 'Rotation Y', 'rotation.z': 'Rotation Z',
    'scale.x': 'Scale X', 'scale.y': 'Scale Y', 'scale.z': 'Scale Z',
    'color.r': 'Base Color · Red', 'color.g': 'Base Color · Green', 'color.b': 'Base Color · Blue',
    roughness: 'Roughness', metalness: 'Metalness', detailStrength: 'Normal Detail Strength'
  };
  return labels[channel] || channel;
}

function getAnimationNLAGraphContext() {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return null;
  const { track, strip } = selected;
  const grouped = Boolean(track.metaStrip?.stripIds?.includes(strip.id));
  const toSceneFrame = childFrame => grouped ? getAnimationNLAMetaStripSceneFrame(childFrame, track) : Number(childFrame);
  const toChildFrame = sceneFrame => grouped ? getAnimationNLAMetaStripSourceFrame(sceneFrame, track) : Number(sceneFrame);
  const childStart = Number(strip.startFrame);
  const childEnd = getAnimationNLAStripTimelineEndFrame(strip);
  const sceneStart = toSceneFrame(childStart);
  const sceneEnd = toSceneFrame(childEnd);
  if (![childStart, childEnd, sceneStart, sceneEnd].every(Number.isFinite)) return null;
  return { ...selected, grouped, toSceneFrame, toChildFrame, childStart, childEnd,
    sceneStart: Math.min(sceneStart, sceneEnd), sceneEnd: Math.max(sceneStart, sceneEnd),
    reverse: grouped && track.metaStrip.reverse === true };
}

function getBoneNLAGraphContext() {
  const armature = sceneDocument.getArmature(sceneDocument.activeArmatureId);
  if (!armature) return null;
  const stripId = $('#armature-bone-nla-strip-select')?.value || '';
  const strip = (armature.boneNlaStrips || []).find(item => item.id === stripId) || null;
  if (!strip) return null;
  const boneId = $('#armature-bone-nla-envelope-bone')?.value || '';
  const action = (armature.boneActions || []).find(item => item.id === strip.actionId) || null;
  if (!boneId || !(action?.tracks || []).some(track => track.boneId === boneId)) return null;
  const channel = $('#armature-bone-nla-envelope-channel')?.value || 'location.x';
  if (!BONE_NLA_ENVELOPE_CHANNELS.includes(channel)) return null;
  return { armature, strip, action, boneId, channel, keys: strip.channelEnvelopes?.[boneId]?.[channel] || [] };
}

function getBoneNLAGraphChannelGroup(channel) {
  return String(channel).startsWith('location.') ? 'Location'
    : String(channel).startsWith('rotation.') ? 'Rotation' : 'Scale';
}

function refreshBoneNLAGraphEditor({ draft = null } = {}) {
  const svg = $('#animation-graph-canvas');
  const channelSelect = $('#animation-graph-channel');
  const statusLine = $('#animation-graph-status');
  const handleModeSelect = $('#animation-graph-handle-mode');
  const overlayContainer = $('#animation-graph-overlays');
  const resetButton = $('#animation-graph-reset-handles');
  const splitToggle = $('#animation-graph-split-toggle');
  if (!svg || !channelSelect) return;
  const context = getBoneNLAGraphContext();
  const blocked = graphInteractionBlocked();
  if (splitToggle) splitToggle.disabled = true;
  $('#animation-graph-panes')?.classList.remove('is-split');
  $('#animation-graph-secondary-pane').hidden = true;
  $('#animation-graph-secondary-fit').disabled = true;
  $('#animation-graph-secondary-reset').disabled = true;
  $('#animation-graph-key-tools')?.querySelectorAll('button').forEach(button => { button.disabled = true; });
  $('#animation-graph-box-select')?.setAttribute('aria-pressed', 'false');
  animationGraphBoxSelectMode = false;
  svg.classList.remove('is-box-selecting');
  syncAnimationGraphClipboardControls(null, true);
  if (handleModeSelect) handleModeSelect.disabled = true;
  if (resetButton) resetButton.disabled = true;
  if (!context) {
    channelSelect.replaceChildren();
    overlayContainer?.replaceChildren();
    svg.replaceChildren();
    svg._graphScale = null;
    svg._graphViewState = null;
    if (statusLine) statusLine.textContent = 'Select an armature, Bone NLA strip and Action bone in Scene → Armature & Bones.';
    $('#animation-graph-navigation')?.querySelectorAll('button').forEach(button => { button.disabled = true; });
    $('#animation-graph-selection-status').textContent = 'Bone NLA graph keys are stored in scene-frame space. Drag a key to retime it or change its 0–1 influence.';
    return;
  }
  const channels = BONE_NLA_ENVELOPE_CHANNELS;
  const priorChannel = channelSelect.value;
  channelSelect.replaceChildren(...channels.map(id => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = getAnimationNLAGraphChannelLabel(id);
    return option;
  }));
  const activeChannel = channels.includes(priorChannel) && priorChannel === context.channel ? priorChannel : context.channel;
  channelSelect.value = activeChannel;
  const overlayGroup = getBoneNLAGraphChannelGroup(activeChannel);
  const definitions = channels.filter(channel => getBoneNLAGraphChannelGroup(channel) === overlayGroup);
  const groupChanged = svg._overlayGroup !== `bone-nla:${overlayGroup}`;
  const priorVisible = Array.isArray(svg._visibleChannels) ? svg._visibleChannels : [];
  const allowed = new Set(definitions);
  const visibleChannels = groupChanged || !priorVisible.length
    ? new Set(allowed) : new Set(priorVisible.filter(channel => allowed.has(channel)));
  visibleChannels.add(activeChannel);
  svg._overlayGroup = `bone-nla:${overlayGroup}`;
  svg._visibleChannels = [...visibleChannels];
  if (overlayContainer) {
    overlayContainer.replaceChildren(...definitions.map(channel => {
      const label = document.createElement('label');
      label.className = `animation-graph-overlay-toggle channel-${channel.replaceAll('.', '-')}`;
      const input = document.createElement('input');
      input.type = 'checkbox'; input.checked = visibleChannels.has(channel);
      input.dataset.graphOverlay = channel; input.disabled = channel === activeChannel;
      const text = document.createElement('span');
      text.textContent = getAnimationNLAGraphChannelLabel(channel).replace('Location ', 'Loc ').replace('Rotation ', 'Rot ').replace('Scale ', 'Scale ');
      label.append(input, text); return label;
    }));
  }
  const strip = context.strip;
  let drawStrip = strip;
  let drawFrame = selectedAnimationBoneNlaGraphKeyFrame;
  if (draft?.boneNla) {
    const channelsByBone = Object.assign(Object.create(null), strip.channelEnvelopes || {});
    const boneCurves = Object.assign(Object.create(null), channelsByBone[context.boneId] || {});
    const keys = (boneCurves[activeChannel] || []).filter(key => key.frame !== draft.sourceFrame).map(key => ({ ...key }));
    if (!keys.some(key => key.frame === draft.frame) && draft.frame >= strip.startFrame && draft.frame <= strip.timelineEndFrame) {
      keys.push({ frame: draft.frame, value: draft.value, interpolation: (strip.channelEnvelopes?.[context.boneId]?.[activeChannel] || []).find(key => key.frame === draft.sourceFrame)?.interpolation || 'LINEAR' });
      keys.sort((a, b) => a.frame - b.frame);
      boneCurves[activeChannel] = keys; channelsByBone[context.boneId] = boneCurves;
      drawStrip = { ...strip, channelEnvelopes: channelsByBone };
      drawFrame = draft.frame;
    }
  }
  const activeKeys = drawStrip.channelEnvelopes?.[context.boneId]?.[activeChannel] || [];
  if (!activeKeys.some(key => key.frame === selectedAnimationBoneNlaGraphKeyFrame)) {
    selectedAnimationBoneNlaGraphKeyFrame = activeKeys.length
      ? activeKeys.reduce((best, key) => Math.abs(key.frame - animationCurrentFrame) < Math.abs(best.frame - animationCurrentFrame) ? key : best).frame
      : null;
    drawFrame = selectedAnimationBoneNlaGraphKeyFrame;
  }
  const frameBounds = { startFrame: strip.startFrame, endFrame: Math.max(strip.startFrame + 1, strip.timelineEndFrame) };
  const view = ANIMATION_GRAPH_VIEW;
  const viewContext = `bone-nla::${context.armature.id}::${strip.id}::${context.boneId}::${overlayGroup}`;
  const overlaySignature = [...visibleChannels].sort().join('|');
  const paneViews = svg._graphPaneViews instanceof Map ? svg._graphPaneViews : new Map();
  if (svg._graphViewContext && svg._graphViewState) paneViews.set(svg._graphViewContext, {
    viewState: { ...svg._graphViewState }, overlaySignature: svg._graphViewOverlaySignature,
    visibleChannels: [...(svg._visibleChannels || [])]
  });
  const stored = paneViews.get(viewContext);
  const contextChanged = svg._graphViewContext !== viewContext || !svg._graphViewState;
  let graphView = contextChanged
    ? (stored?.viewState || { frameMin: frameBounds.startFrame, frameMax: frameBounds.endFrame, valueMin: 0, valueMax: 1 })
    : normalizeAnimationGraphView(svg._graphViewState, frameBounds);
  if (!contextChanged && svg._graphViewOverlaySignature !== overlaySignature) graphView = { ...graphView, valueMin: 0, valueMax: 1 };
  graphView = normalizeAnimationGraphView(graphView, frameBounds);
  svg._graphViewContext = viewContext;
  svg._graphViewOverlaySignature = overlaySignature;
  svg._graphViewState = graphView;
  paneViews.set(viewContext, { viewState: { ...graphView }, overlaySignature, visibleChannels: [...visibleChannels] });
  const { frameMin, frameMax, valueMin, valueMax } = graphView;
  const xForFrame = frame => view.left + ((frame - frameMin) / Math.max(1e-9, frameMax - frameMin)) * (view.right - view.left);
  const yForValue = value => view.bottom - ((value - valueMin) / Math.max(1e-9, valueMax - valueMin)) * (view.bottom - view.top);
  const frameForX = x => frameMin + ((x - view.left) / (view.right - view.left)) * (frameMax - frameMin);
  const valueForY = y => valueMin + ((view.bottom - y) / (view.bottom - view.top)) * (valueMax - valueMin);
  svg.replaceChildren();
  svg._graphScale = { xForFrame, yForValue, frameForX, valueForY, view, settings: frameBounds,
    minValue: valueMin, maxValue: valueMax, frameMin, frameMax };
  svg._boneNlaGraphContext = viewContext;
  svg.append(createAnimationGraphElement('rect', { x: 0, y: 0, width: view.width, height: view.height, class: 'animation-graph-background' }));
  const stripLeft = xForFrame(strip.startFrame), stripRight = xForFrame(strip.timelineEndFrame);
  svg.append(createAnimationGraphElement('rect', { x: Math.min(stripLeft, stripRight), y: view.top, width: Math.max(1, Math.abs(stripRight - stripLeft)), height: view.bottom - view.top, class: 'animation-graph-strip-range' }));
  for (let index = 0; index <= 6; index++) {
    const y = view.top + (index / 6) * (view.bottom - view.top);
    const value = valueMax - (index / 6) * (valueMax - valueMin);
    svg.append(createAnimationGraphElement('line', { x1: view.left, y1: y, x2: view.right, y2: y, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x: view.left - 7, y: y + 3, 'text-anchor': 'end', class: 'animation-graph-axis-label' }, Number(value.toFixed(2))));
  }
  for (let index = 0; index <= 8; index++) {
    const frame = frameMin + (index / 8) * (frameMax - frameMin);
    const x = xForFrame(frame);
    svg.append(createAnimationGraphElement('line', { x1: x, y1: view.top, x2: x, y2: view.bottom, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x, y: view.bottom + 18, 'text-anchor': 'middle', class: 'animation-graph-axis-label' }, Number(frame.toFixed(2))));
  }
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.bottom, x2: view.right, y2: view.bottom, class: 'animation-graph-axis' }));
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.top, x2: view.left, y2: view.bottom, class: 'animation-graph-axis' }));
  for (const channel of visibleChannels) {
    const keys = drawStrip.channelEnvelopes?.[context.boneId]?.[channel] || [];
    const points = [];
    for (let sample = 0; sample <= 64; sample++) {
      const frame = strip.startFrame + ((strip.timelineEndFrame - strip.startFrame) * sample / 64);
      const value = getBoneAnimationNLAEnvelopeValue(drawStrip, context.boneId, channel, frame);
      points.push(`${sample ? 'L' : 'M'}${xForFrame(frame).toFixed(2)},${yForValue(value).toFixed(2)}`);
    }
    svg.append(createAnimationGraphElement('path', {
      d: points.join(' '), class: `animation-graph-curve channel-${channel.replaceAll('.', '-')}${channel === activeChannel ? ' is-active' : ''}`
    }));
    for (const key of keys) {
      const selected = channel === activeChannel && key.frame === drawFrame;
      const markerX = xForFrame(key.frame), markerY = yForValue(key.value);
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: 11, fill: 'transparent', stroke: 'transparent',
        class: 'animation-graph-key-hit-target', 'data-bone-nla-graph-key': 'true',
        'data-bone-nla-key-frame': key.frame, 'data-bone-nla-key-channel': channel,
        tabindex: blocked ? -1 : 0, role: 'button',
        'aria-label': `${selected ? 'Selected' : 'Select'} ${channel} Bone NLA envelope key at frame ${key.frame}`
      }));
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: selected ? 5 : 3.2,
        class: `animation-graph-key-marker channel-${channel.replaceAll('.', '-')}${selected ? ' is-selected is-active-key' : ''}`
      }));
    }
  }
  const playheadX = xForFrame(Math.max(frameMin, Math.min(frameMax, animationCurrentFrame)));
  svg.append(createAnimationGraphElement('line', { id: 'animation-graph-playhead', x1: playheadX, y1: view.top, x2: playheadX, y2: view.bottom, class: 'animation-graph-playhead' }));
  const visibleKeys = [...visibleChannels].reduce((sum, channel) => sum + (drawStrip.channelEnvelopes?.[context.boneId]?.[channel]?.length || 0), 0);
  const selectedKey = activeKeys.find(key => key.frame === selectedAnimationBoneNlaGraphKeyFrame);
  if (statusLine) statusLine.textContent = `${context.armature.name} · Bone NLA · ${strip.name} · ${context.boneId} · ${activeChannel} · ${visibleKeys} visible envelope keys · scene-frame space`;
  $('#animation-graph-selection-status').textContent = selectedKey
    ? `Bone NLA envelope key · frame ${selectedKey.frame} · influence ${(selectedKey.value * 100).toFixed(1)}% · drag horizontally to retime or vertically to change influence.`
    : 'Tap an envelope diamond to select it. Drag keys to retime and adjust their 0–1 influence; Insert/Remove Key remain available in Armature & Bones.';
  $('#animation-graph-navigation')?.querySelectorAll('button').forEach(button => { button.disabled = blocked; });
  svg.setAttribute('aria-label', `${context.armature.name} ${strip.name} ${context.boneId} Bone NLA envelope graph`);
}

function beginBoneNLAGraphPointer(event) {
  const context = getBoneNLAGraphContext();
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  if (!context || !svg || !scale || graphInteractionBlocked() || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const marker = event.target.closest?.('[data-bone-nla-graph-key]');
  if (!marker) { beginAnimationGraphNavigationDrag(event); return; }
  const frame = Number(marker.dataset.boneNlaKeyFrame);
  const channel = marker.dataset.boneNlaKeyChannel;
  const key = context.strip.channelEnvelopes?.[context.boneId]?.[channel]?.find(item => item.frame === frame);
  if (!Number.isInteger(frame) || !key) return;
  if (channel !== context.channel) {
    $('#armature-bone-nla-envelope-channel').value = channel;
    $('#animation-graph-channel').value = channel;
  }
  selectedAnimationBoneNlaGraphKeyFrame = frame;
  $('#armature-bone-nla-envelope-frame').value = String(frame);
  $('#armature-bone-nla-envelope-value').value = String(key.value);
  $('#armature-bone-nla-envelope-interpolation').value = key.interpolation;
  setAnimationFrame(frame);
  animationBoneNlaGraphKeyDrag = {
    pointerId: event.pointerId, armatureId: context.armature.id, stripId: context.strip.id,
    boneId: context.boneId, channel, sourceFrame: frame, sourceValue: key.value,
    startX: event.clientX, startY: event.clientY, bounds: svg.getBoundingClientRect(), scale,
    mode: null, frame, value: key.value, valid: true
  };
  svg.setPointerCapture?.(event.pointerId);
  refreshArmatureRigUI();
  refreshAnimationGraphEditor();
  event.preventDefault();
}

function updateBoneNLAGraphKeyDrag(event) {
  const drag = animationBoneNlaGraphKeyDrag;
  if (!drag || drag.pointerId !== event.pointerId) return false;
  const svg = $('#animation-graph-canvas');
  const point = graphPointerPoint(event, svg, drag.scale);
  const deltaX = event.clientX - drag.startX;
  const deltaY = event.clientY - drag.startY;
  if (!drag.mode && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 4) drag.mode = Math.abs(deltaY) > Math.abs(deltaX) ? 'value' : 'time';
  if (!drag.mode) return true;
  const frame = drag.mode === 'time' ? Math.round(drag.scale.frameForX(point.x)) : drag.sourceFrame;
  const value = drag.mode === 'value' ? Math.max(0, Math.min(1, drag.scale.valueForY(point.y))) : drag.sourceValue;
  const context = getBoneNLAGraphContext();
  const curve = context?.strip.channelEnvelopes?.[drag.boneId]?.[drag.channel] || [];
  const collision = frame < (context?.strip.startFrame || 1) || frame > (context?.strip.timelineEndFrame || 1000) ||
    (frame !== drag.sourceFrame && curve.some(key => key.frame === frame));
  drag.valid = !collision;
  drag.frame = frame; drag.value = value;
  if (!collision) refreshAnimationGraphEditor({ draft: { boneNla: true, sourceFrame: drag.sourceFrame, frame, value } });
  $('#animation-graph-selection-status').textContent = collision
    ? `Cannot move key to frame ${frame}: outside the selected strip or occupied by another key.`
    : `Moving envelope key · frame ${frame} · influence ${(value * 100).toFixed(1)}% · release to apply, cancel to restore.`;
  event.preventDefault();
  return true;
}

async function finishBoneNLAGraphKeyDrag(event, cancel = false) {
  const drag = animationBoneNlaGraphKeyDrag;
  if (!drag || drag.pointerId !== event.pointerId) return false;
  animationBoneNlaGraphKeyDrag = null;
  if (!cancel && drag.mode && drag.valid && (drag.frame !== drag.sourceFrame || Math.abs(drag.value - drag.sourceValue) > 1e-6)) {
    const result = await run('armature.bone.nla.envelope_key.move', {
      armatureId: drag.armatureId, stripId: drag.stripId, boneId: drag.boneId,
      channel: drag.channel, sourceFrame: drag.sourceFrame, destinationFrame: drag.frame, value: drag.value
    });
    if (result) selectedAnimationBoneNlaGraphKeyFrame = drag.frame;
  }
  refreshArmatureRigUI();
  refreshAnimationGraphEditor();
  event.preventDefault();
  return true;
}

function refreshAnimationNLAGraphEditor({ draft = null } = {}) {
  const svg = $('#animation-graph-canvas');
  const channelSelect = $('#animation-graph-channel');
  const statusLine = $('#animation-graph-status');
  const handleModeSelect = $('#animation-graph-handle-mode');
  const overlayContainer = $('#animation-graph-overlays');
  const resetButton = $('#animation-graph-reset-handles');
  const splitToggle = $('#animation-graph-split-toggle');
  if (!svg || !channelSelect) return;
  const context = getAnimationNLAGraphContext();
  const settings = sceneDocument.getAnimationSettings();
  const blocked = graphInteractionBlocked();
  if (splitToggle) splitToggle.disabled = true;
  $('#animation-graph-panes')?.classList.remove('is-split');
  $('#animation-graph-secondary-pane').hidden = true;
  $('#animation-graph-secondary-fit').disabled = true;
  $('#animation-graph-secondary-reset').disabled = true;
  $('#animation-graph-key-tools')?.querySelectorAll('button').forEach(button => { button.disabled = true; });
  $('#animation-graph-box-select')?.setAttribute('aria-pressed', 'false');
  animationGraphBoxSelectMode = false;
  svg.classList.remove('is-box-selecting');
  syncAnimationGraphClipboardControls(null, true);
  if (!context) {
    channelSelect.replaceChildren();
    overlayContainer?.replaceChildren();
    svg.replaceChildren();
    svg._graphScale = null;
    svg._graphViewState = null;
    if (statusLine) statusLine.textContent = 'Select an NLA strip in NLA Tracks & Strips to graph its per-channel influence curves.';
    if (handleModeSelect) handleModeSelect.disabled = true;
    if (resetButton) resetButton.disabled = true;
    $('#animation-graph-navigation')?.querySelectorAll('button').forEach(button => { button.disabled = true; });
    $('#animation-graph-selection-status').textContent = 'NLA Graph mode edits influence keys in the selected child strip timeline.';
    return;
  }
  const channels = ANIMATION_NLA_CHANNELS[context.track.kind] || [];
  const priorChannel = channelSelect.value;
  channelSelect.replaceChildren(...channels.map(id => {
    const option = document.createElement('option');
    option.value = id;
    option.textContent = getAnimationNLAGraphChannelLabel(id);
    return option;
  }));
  const activeChannel = channels.includes(priorChannel) ? priorChannel
    : channels.includes(selectedAnimationNlaInfluenceChannel) ? selectedAnimationNlaInfluenceChannel : channels[0];
  if (activeChannel) {
    channelSelect.value = activeChannel;
    selectedAnimationNlaInfluenceChannel = activeChannel;
  }
  const overlayGroup = getAnimationNLAGraphChannelGroup(activeChannel);
  const definitions = channels.filter(channel => getAnimationNLAGraphChannelGroup(channel) === overlayGroup);
  const groupChanged = svg._overlayGroup !== `nla:${overlayGroup}`;
  const priorVisible = Array.isArray(svg._visibleChannels) ? svg._visibleChannels : [];
  const allowed = new Set(definitions);
  const visibleChannels = groupChanged || !priorVisible.length
    ? new Set(allowed) : new Set(priorVisible.filter(channel => allowed.has(channel)));
  if (activeChannel) visibleChannels.add(activeChannel);
  svg._overlayGroup = `nla:${overlayGroup}`;
  svg._visibleChannels = [...visibleChannels];
  if (overlayContainer) {
    overlayContainer.replaceChildren(...definitions.map(channel => {
      const label = document.createElement('label');
      label.className = `animation-graph-overlay-toggle channel-${channel.replaceAll('.', '-')}`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = visibleChannels.has(channel);
      input.dataset.graphOverlay = channel;
      input.disabled = channel === activeChannel;
      const text = document.createElement('span');
      text.textContent = getAnimationNLAGraphChannelLabel(channel).replace('Location ', 'Loc ').replace('Base Color · ', 'Color ');
      label.append(input, text);
      return label;
    }));
  }
  const curveLists = context.strip.channelInfluenceCurves || {};
  const graphKeys = curveLists[activeChannel] || [];
  if (!graphKeys.some(key => key.frame === selectedAnimationNlaGraphKeyFrame)) {
    selectedAnimationNlaGraphKeyFrame = graphKeys.length ? graphKeys.reduce((best, key) =>
      Math.abs(context.toSceneFrame(key.frame) - animationCurrentFrame) < Math.abs(context.toSceneFrame(best.frame) - animationCurrentFrame) ? key : best
    ).frame : null;
  }
  const selectedIndex = graphKeys.findIndex(key => key.frame === selectedAnimationNlaGraphKeyFrame);
  if (handleModeSelect) {
    const selectedKey = selectedIndex >= 0 ? graphKeys[selectedIndex] : null;
    const modes = selectedKey ? Object.values(selectedKey.handleModes || {}) : [];
    const mode = modes.length ? modes[0] : 'FREE';
    handleModeSelect.value = modes.length && new Set(modes).size > 1 ? 'MIXED' : mode;
    handleModeSelect.disabled = blocked || !selectedKey || graphKeys.length < 2;
  }
  if (resetButton) resetButton.disabled = blocked || selectedIndex < 0 || graphKeys.length < 2;
  const navigation = $('#animation-graph-navigation');
  navigation?.querySelectorAll('button').forEach(button => { button.disabled = !context || blocked; });
  const selectionStatus = $('#animation-graph-selection-status');
  if (!channels.length || !activeChannel) {
    svg.replaceChildren();
    if (statusLine) statusLine.textContent = 'This NLA lane has no compatible influence channels.';
    return;
  }
  const frameBounds = {
    startFrame: Math.max(settings.startFrame, context.sceneStart),
    endFrame: Math.min(settings.endFrame, Math.max(context.sceneEnd, context.sceneStart + 0.25))
  };
  if (frameBounds.endFrame <= frameBounds.startFrame) frameBounds.endFrame = Math.min(settings.endFrame, frameBounds.startFrame + 1);
  if (frameBounds.endFrame <= frameBounds.startFrame) {
    frameBounds.startFrame = Math.max(1, frameBounds.endFrame - 1);
  }
  const view = ANIMATION_GRAPH_VIEW;
  const viewContext = `nla::${context.track.id}::${context.strip.id}::${overlayGroup}`;
  const overlaySignature = [...visibleChannels].sort().join('|');
  const paneViews = svg._graphPaneViews instanceof Map ? svg._graphPaneViews : new Map();
  if (svg._graphViewContext && svg._graphViewState) paneViews.set(svg._graphViewContext, {
    viewState: { ...svg._graphViewState }, overlaySignature: svg._graphViewOverlaySignature,
    visibleChannels: [...(svg._visibleChannels || [])]
  });
  const stored = paneViews.get(viewContext);
  const contextChanged = svg._graphViewContext !== viewContext || !svg._graphViewState;
  let graphView = contextChanged
    ? (stored?.viewState || { frameMin: frameBounds.startFrame, frameMax: frameBounds.endFrame, valueMin: 0, valueMax: 1 })
    : normalizeAnimationGraphView(svg._graphViewState, frameBounds);
  if (!contextChanged && svg._graphViewOverlaySignature !== overlaySignature) {
    graphView = { ...graphView, valueMin: 0, valueMax: 1 };
  }
  graphView = normalizeAnimationGraphView(graphView, frameBounds);
  svg._graphViewContext = viewContext;
  svg._graphViewOverlaySignature = overlaySignature;
  svg._graphViewState = graphView;
  paneViews.set(viewContext, { viewState: { ...graphView }, overlaySignature, visibleChannels: [...visibleChannels] });
  const { frameMin, frameMax, valueMin: minValue, valueMax: maxValue } = graphView;
  const xForFrame = frame => view.left + ((frame - frameMin) / Math.max(1e-9, frameMax - frameMin)) * (view.right - view.left);
  const yForValue = value => view.bottom - ((value - minValue) / Math.max(1e-9, maxValue - minValue)) * (view.bottom - view.top);
  const frameForX = x => frameMin + ((x - view.left) / (view.right - view.left)) * (frameMax - frameMin);
  const valueForY = y => minValue + ((view.bottom - y) / (view.bottom - view.top)) * (maxValue - minValue);
  const mapChild = value => context.toSceneFrame(Number(value));
  const mapScene = value => context.toChildFrame(Number(value));
  let drawStrip = context.strip;
  if (draft?.nlaHandle) {
    const curves = structuredClone(context.strip.channelInfluenceCurves || {});
    const keys = (curves[draft.channel] || []).map(key => ({ ...key }));
    const index = keys.findIndex(key => key.frame === draft.frame);
    if (index >= 0) {
      const key = keys[index];
      key.curveHandles = { ...(key.curveHandles || {}), [draft.side]: { ...draft.handle } };
      key.handleModes = { ...(key.handleModes || {}), [draft.side]: 'FREE' };
      if (draft.side === 'out') key.interpolation = 'bezier';
      else if (index > 0) keys[index - 1] = { ...keys[index - 1], interpolation: 'bezier' };
      curves[draft.channel] = keys;
      drawStrip = { ...context.strip, channelInfluenceCurves: curves };
    }
  }
  svg.replaceChildren();
  svg._graphScale = { xForFrame, yForValue, frameForX, valueForY, view, settings: frameBounds,
    minValue, maxValue, frameMin, frameMax };
  svg._nlaGraphContext = viewContext;
  svg.append(createAnimationGraphElement('rect', { x: 0, y: 0, width: view.width, height: view.height, class: 'animation-graph-background' }));
  for (let index = 0; index <= 6; index++) {
    const y = view.top + (index / 6) * (view.bottom - view.top);
    const value = maxValue - (index / 6) * (maxValue - minValue);
    svg.append(createAnimationGraphElement('line', { x1: view.left, y1: y, x2: view.right, y2: y, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x: view.left - 7, y: y + 3, 'text-anchor': 'end', class: 'animation-graph-axis-label' }, Number(value.toFixed(2))));
  }
  for (let index = 0; index <= 8; index++) {
    const frame = frameMin + (index / 8) * (frameMax - frameMin);
    const x = xForFrame(frame);
    svg.append(createAnimationGraphElement('line', { x1: x, y1: view.top, x2: x, y2: view.bottom, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x, y: view.bottom + 18, 'text-anchor': 'middle', class: 'animation-graph-axis-label' }, Number(frame.toFixed(2))));
  }
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.bottom, x2: view.right, y2: view.bottom, class: 'animation-graph-axis' }));
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.top, x2: view.left, y2: view.bottom, class: 'animation-graph-axis' }));
  for (const visibleChannel of visibleChannels) {
    const keys = drawStrip.channelInfluenceCurves?.[visibleChannel] || [];
    for (let index = 0; index < keys.length - 1; index++) {
      const start = keys[index], end = keys[index + 1];
      const points = [];
      for (let sample = 0; sample <= 48; sample++) {
        const childFrame = start.frame + ((end.frame - start.frame) * sample / 48);
        const sceneFrame = mapChild(childFrame);
        const influence = getAnimationNLAStripChannelCurveValue(childFrame, drawStrip, visibleChannel);
        points.push(`${sample ? 'L' : 'M'}${xForFrame(sceneFrame).toFixed(2)},${yForValue(influence).toFixed(2)}`);
      }
      const activeClass = visibleChannel === activeChannel ? ' is-active' : '';
      svg.append(createAnimationGraphElement('path', { d: points.join(' '), class: `animation-graph-curve channel-${visibleChannel.replaceAll('.', '-')} mode-${start.interpolation}${activeClass}` }));
    }
    for (const key of keys) {
      const sceneFrame = mapChild(key.frame);
      const selectedKey = visibleChannel === activeChannel && key.frame === selectedAnimationNlaGraphKeyFrame;
      const markerX = xForFrame(sceneFrame), markerY = yForValue(key.value);
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: 11, fill: 'transparent', stroke: 'transparent',
        class: 'animation-graph-key-hit-target', 'data-nla-graph-key': 'true',
        'data-nla-key-frame': key.frame, 'data-nla-key-channel': visibleChannel,
        tabindex: blocked ? -1 : 0, role: 'button',
        'aria-label': `${selectedKey ? 'Selected' : 'Select'} ${visibleChannel} NLA influence key at child frame ${key.frame}`
      }));
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: selectedKey ? 5 : 3.2,
        class: `animation-graph-key-marker channel-${visibleChannel.replaceAll('.', '-')}${selectedKey ? ' is-selected is-active-key' : ''}`
      }));
    }
  }
  if (selectedIndex >= 0) {
    const selectedKey = graphKeys[selectedIndex];
    const anchorX = xForFrame(mapChild(selectedKey.frame));
    const anchorY = yForValue(selectedKey.value);
    const sideConfigs = [
      { screenSide: 'in', childSide: context.reverse ? 'out' : 'in' },
      { screenSide: 'out', childSide: context.reverse ? 'in' : 'out' }
    ];
    for (const config of sideConfigs) {
      const side = config.childSide;
      const neighborIndex = selectedIndex + (side === 'out' ? 1 : -1);
      if (neighborIndex < 0 || neighborIndex >= graphKeys.length) continue;
      const segmentStart = side === 'out' ? selectedKey : graphKeys[neighborIndex];
      const segment = getAnimationNLAStripInfluenceCurveSegmentHandles(drawStrip, activeChannel, segmentStart.frame);
      if (!segment) continue;
      const handle = side === 'out' ? segment.out : segment.in;
      const span = Math.abs(graphKeys[neighborIndex].frame - selectedKey.frame);
      const childHandleFrame = side === 'out' ? selectedKey.frame + span * handle.time : selectedKey.frame - span * handle.time;
      const sceneHandleFrame = mapChild(childHandleFrame);
      const x = xForFrame(sceneHandleFrame), y = yForValue(handle.value);
      svg.append(createAnimationGraphElement('line', { x1: anchorX, y1: anchorY, x2: x, y2: y, class: `animation-graph-handle-line handle-${config.screenSide}` }));
      const circle = createAnimationGraphElement('circle', {
        cx: x, cy: y, r: 7,
        class: `animation-graph-handle handle-${config.screenSide} handle-mode-${(side === 'out' ? segment.outMode : segment.inMode).toLowerCase()}`,
        'data-nla-graph-handle': 'true', 'data-graph-handle': config.screenSide,
        'data-nla-child-side': side, 'data-anchor-frame': selectedKey.frame, 'data-channel': activeChannel,
        tabindex: blocked ? -1 : 0, role: 'slider',
        'aria-label': `${getAnimationNLAGraphChannelLabel(activeChannel)} ${config.screenSide} Bezier handle`
      });
      circle.dataset.handleTime = String(handle.time);
      circle.dataset.handleValue = String(handle.value);
      circle.setAttribute('aria-valuemin', '0');
      circle.setAttribute('aria-valuemax', '1');
      circle.setAttribute('aria-valuenow', String(handle.value));
      circle.setAttribute('aria-valuetext', `${(handle.time * 100).toFixed(0)}% segment, ${(handle.value * 100).toFixed(0)}% influence`);
      if (blocked) circle.classList.add('is-disabled');
      svg.append(circle);
    }
    svg.append(createAnimationGraphElement('circle', { cx: anchorX, cy: anchorY, r: 5, class: 'animation-graph-key-selected' }));
  }
  const playheadX = xForFrame(Math.max(frameMin, Math.min(frameMax, animationCurrentFrame)));
  const playhead = createAnimationGraphElement('line', { id: 'animation-graph-playhead', x1: playheadX, y1: view.top, x2: playheadX, y2: view.bottom, class: 'animation-graph-playhead' });
  playhead._xForFrame = xForFrame;
  svg.append(playhead);
  const totalKeys = [...visibleChannels].reduce((sum, channel) => sum + (drawStrip.channelInfluenceCurves?.[channel]?.length || 0), 0);
  const metaLabel = context.grouped ? `Meta Strip ${context.track.metaStrip.startFrame}–${getAnimationNLAMetaStripTimelineEndFrame(context.track)}${context.reverse ? ' · reversed' : ''}` : 'child strip timeline';
  if (statusLine) statusLine.textContent = `${context.object.name || 'Target'} · ${context.track.kind} NLA · ${context.strip.name} · ${getAnimationNLAGraphChannelLabel(activeChannel)} · ${totalKeys} visible keys · child keys stored independently · ${metaLabel}`;
  if (selectionStatus) selectionStatus.textContent = selectedIndex >= 0
    ? `NLA influence key · child frame ${selectedAnimationNlaGraphKeyFrame} · scene frame ${mapChild(selectedAnimationNlaGraphKeyFrame).toFixed(2)} · drag handles to edit bezier tangents.`
    : 'Tap a curve key to select it. Insert/update keys from NLA Per-Channel Influence; drag the visible handles to edit Bezier tangents.';
  if (resetButton) resetButton.disabled = true;
  svg.setAttribute('aria-label', `${context.object.name || 'Target'} ${context.strip.name} NLA influence graph, child strip keys mapped through ${metaLabel}.`);
}

function beginAnimationNLAGraphPointer(event) {
  const context = getAnimationNLAGraphContext();
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  if (!context || !svg || !scale || graphInteractionBlocked() || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const handleElement = event.target.closest?.('[data-nla-graph-handle]');
  if (handleElement) {
    const frame = Number(handleElement.dataset.anchorFrame);
    const side = handleElement.dataset.nlaChildSide;
    const channel = handleElement.dataset.channel;
    const keys = context.strip.channelInfluenceCurves?.[channel] || [];
    const index = keys.findIndex(key => key.frame === frame);
    const neighbor = keys[index + (side === 'out' ? 1 : -1)];
    if (index < 0 || !neighbor) return;
    const bounds = svg.getBoundingClientRect();
    const point = graphPointerPoint(event, svg, scale);
    const childFrame = context.toChildFrame(scale.frameForX(point.x));
    const time = Math.abs(childFrame - frame) / Math.max(1e-9, Math.abs(neighbor.frame - frame));
    const value = scale.valueForY(point.y);
    animationNlaGraphHandleDrag = {
      pointerId: event.pointerId, object: context.object, trackId: context.track.id,
      stripId: context.strip.id, channel, frame, side,
      bounds, scale, startX: event.clientX, startY: event.clientY,
      handle: { time: Math.max(0.02, Math.min(0.5, time)), value: Math.max(0, Math.min(1, value)) }
    };
    svg.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    return;
  }
  const marker = event.target.closest?.('[data-nla-graph-key]');
  if (marker) {
    const frame = Number(marker.dataset.nlaKeyFrame);
    const channel = marker.dataset.nlaKeyChannel;
    if (!Number.isInteger(frame) || !context.strip.channelInfluenceCurves?.[channel]?.some(key => key.frame === frame)) return;
    selectedAnimationNlaInfluenceChannel = channel;
    selectedAnimationNlaGraphKeyFrame = frame;
    const sceneFrame = context.toSceneFrame(frame);
    setAnimationFrame(sceneFrame);
    refreshAnimationNlaUI();
    refreshAnimationGraphEditor();
    event.preventDefault();
    return;
  }
  beginAnimationGraphNavigationDrag(event);
}

function updateAnimationNLAGraphHandleDrag(event) {
  const drag = animationNlaGraphHandleDrag;
  if (!drag || drag.pointerId !== event.pointerId) return false;
  const context = getAnimationNLAGraphContext();
  const svg = $('#animation-graph-canvas');
  if (!context || !svg) return true;
  const point = graphPointerPoint(event, svg, drag.scale);
  const childFrame = context.toChildFrame(drag.scale.frameForX(point.x));
  const keys = context.strip.channelInfluenceCurves?.[drag.channel] || [];
  const index = keys.findIndex(key => key.frame === drag.frame);
  const neighbor = keys[index + (drag.side === 'out' ? 1 : -1)];
  if (!neighbor) return true;
  const time = Math.max(0.02, Math.min(0.5, Math.abs(childFrame - drag.frame) / Math.max(1e-9, Math.abs(neighbor.frame - drag.frame))));
  const value = Math.max(0, Math.min(1, drag.scale.valueForY(point.y)));
  drag.handle = { time, value };
  refreshAnimationGraphEditor({ draft: { nlaHandle: true, channel: drag.channel, frame: drag.frame, side: drag.side, handle: drag.handle } });
  event.preventDefault();
  return true;
}

async function finishAnimationNLAGraphHandleDrag(event, cancel = false) {
  const drag = animationNlaGraphHandleDrag;
  if (!drag || drag.pointerId !== event.pointerId) return false;
  animationNlaGraphHandleDrag = null;
  if (!cancel) {
    await run('animation.nla.influence.handle.set', {
      object: drag.object, trackId: drag.trackId, stripId: drag.stripId,
      channel: drag.channel, frame: drag.frame, side: drag.side, handle: drag.handle
    });
  }
  refreshAnimationNlaUI();
  refreshAnimationGraphEditor();
  event.preventDefault();
  return true;
}

async function nudgeAnimationNLAGraphHandle(event) {
  const control = event.target.closest?.('[data-nla-graph-handle]');
  if (!control || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return false;
  const context = getAnimationNLAGraphContext();
  const scale = $('#animation-graph-canvas')?._graphScale;
  if (!context || !scale || graphInteractionBlocked()) return false;
  const frame = Number(control.dataset.anchorFrame);
  const side = control.dataset.nlaChildSide;
  const channel = control.dataset.channel;
  const timeCurrent = Number(control.dataset.handleTime);
  const valueCurrent = Number(control.dataset.handleValue);
  const keys = context.strip.channelInfluenceCurves?.[channel] || [];
  const index = keys.findIndex(key => key.frame === frame);
  const neighbor = keys[index + (side === 'out' ? 1 : -1)];
  if (index < 0 || !neighbor) return false;
  event.preventDefault();
  const time = event.key === 'Home' ? 0.02 : event.key === 'End' ? 0.5
    : Math.max(0.02, Math.min(0.5, timeCurrent + (event.key === 'ArrowRight' ? 0.02 : event.key === 'ArrowLeft' ? -0.02 : 0)));
  const value = Math.max(0, Math.min(1, valueCurrent + (event.key === 'ArrowUp' ? 0.01 : event.key === 'ArrowDown' ? -0.01 : 0)));
  await run('animation.nla.influence.handle.set', {
    object: context.object, trackId: context.track.id, stripId: context.strip.id,
    channel, frame, side, handle: { time, value }
  });
  refreshAnimationGraphEditor();
  return true;
}

function refreshAnimationGraphEditor({ draft = null } = {}) {
  if ($('#animation-graph-source')?.value === 'bone-nla') {
    refreshBoneNLAGraphEditor({ draft });
    return;
  }
  if ($('#animation-graph-source')?.value === 'nla') {
    refreshAnimationNLAGraphEditor({ draft });
    return;
  }

  const svg = $('#animation-graph-canvas');
  const channelSelect = $('#animation-graph-channel');
  const statusLine = $('#animation-graph-status');
  const resetButton = $('#animation-graph-reset-handles');
  const handleModeSelect = $('#animation-graph-handle-mode');
  const overlayContainer = $('#animation-graph-overlays');
  if (!svg || !channelSelect) return;
  const splitToggle = $('#animation-graph-split-toggle');
  if (splitToggle) {
    splitToggle.disabled = false;
    splitToggle.setAttribute('aria-pressed', String(animationGraphSplitPanesEnabled));
    splitToggle.textContent = animationGraphSplitPanesEnabled ? 'Single Pane' : 'Split Panes';
    splitToggle.title = animationGraphSplitPanesEnabled ? 'Return to one editable Graph Editor pane' : 'Show Location and Scale, or Color and PBR, in separate panes';
  }
  $('#animation-graph-panes')?.classList.toggle('is-split', animationGraphSplitPanesEnabled);
  const track = getSelectedAnimationGraphTrack();
  if (track && selectedAnimationGraphTrackId !== track.id) {
    selectedAnimationGraphTrackId = track.id;
    selectedAnimationGraphFrames = selectedAnimationDopeKey?.trackId === track.id ? new Set([selectedAnimationDopeKey.frame]) : new Set();
  }
  const materialTrack = Boolean(track && track.slotIndex !== null);
  const channelType = materialTrack ? 'material' : 'transform';
  const definitions = getAnimationGraphChannelDefinitions(channelType);
  const priorChannel = channelSelect.value;
  channelSelect.replaceChildren(...definitions.map(definition => {
    const option = document.createElement('option');
    option.value = definition.id;
    option.textContent = definition.label;
    return option;
  }));
  const channel = definitions.some(item => item.id === priorChannel) ? priorChannel : definitions[0]?.id;
  if (channel) channelSelect.value = channel;
  const overlayGroup = getAnimationGraphChannelGroup(channelType, channel);
  const overlayDefinitions = getAnimationGraphChannelsInGroup(channelType, channel);
  const groupChanged = svg._overlayGroup !== overlayGroup;
  const priorVisible = Array.isArray(svg._visibleChannels) ? svg._visibleChannels : [];
  const allowedChannels = new Set(overlayDefinitions.map(item => item.id));
  const visibleChannels = groupChanged || !priorVisible.length
    ? new Set(allowedChannels)
    : new Set(priorVisible.filter(id => allowedChannels.has(id)));
  if (channel) visibleChannels.add(channel);
  svg._overlayGroup = overlayGroup;
  svg._visibleChannels = [...visibleChannels];
  if (overlayContainer) {
    overlayContainer.replaceChildren(...overlayDefinitions.map(item => {
      const label = document.createElement('label');
      label.className = `animation-graph-overlay-toggle channel-${item.id.replaceAll('.', '-')}`;
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.checked = visibleChannels.has(item.id);
      input.dataset.graphOverlay = item.id;
      input.disabled = item.id === channel;
      const text = document.createElement('span');
      text.textContent = item.label.replace('Location ', 'Loc ').replace('Scale ', 'Scale ').replace('Base Color · ', 'Color ');
      label.append(input, text);
      return label;
    }));
  }
  const keyframes = track ? (draft?.keyframes || getAnimationGraphKeyframes(track)) : [];
  const graphKeys = getAnimationGraphChannelKeys(keyframes, channel);
  const selectedIndex = graphKeys.findIndex(key => key.frame === selectedAnimationDopeKey?.frame);
  const settings = sceneDocument.getAnimationSettings();
  const frameBounds = { startFrame: settings.startFrame, endFrame: settings.endFrame };
  const view = ANIMATION_GRAPH_VIEW;
  const blocked = !track || sceneDocument.mode !== 'object' || animationPlaybackActive || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  if (handleModeSelect) {
    const selected = selectedIndex >= 0 ? graphKeys[selectedIndex] : null;
    const hasIn = selectedIndex > 0;
    const hasOut = selectedIndex >= 0 && selectedIndex < graphKeys.length - 1;
    const inMode = hasIn ? selected.handleModes.in || 'FREE' : null;
    const outMode = hasOut ? selected.handleModes.out || 'FREE' : null;
    handleModeSelect.value = hasIn && hasOut && inMode !== outMode ? 'MIXED' : (outMode || inMode || 'FREE');
    handleModeSelect.disabled = blocked || !selected || (!hasIn && !hasOut);
  }
  svg.replaceChildren();
  if (!track || graphKeys.length === 0) {
    svg._graphViewContext = track ? `${track.id}::${overlayGroup}` : null;
    svg._graphViewState = null;
    if (statusLine) statusLine.textContent = track ? 'This track has no stored keys.' : 'Select a key in the Dope Sheet to edit its animation curves.';
    if (resetButton) resetButton.disabled = true;
    if (handleModeSelect) handleModeSelect.disabled = true;
    $('#animation-graph-navigation')?.querySelectorAll('button').forEach(button => { button.disabled = true; });
    $('#animation-graph-key-tools')?.querySelectorAll('button:not(#animation-graph-box-select)').forEach(button => { button.disabled = true; });
    animationGraphBoxSelectMode = false;
    svg.classList.remove('is-box-selecting');
    $('#animation-graph-box-select').disabled = true;
    $('#animation-graph-box-select').setAttribute('aria-pressed', 'false');
    $('#animation-graph-selection-status').textContent = 'Select a key in the Dope Sheet to enable graph key editing.';
    syncAnimationGraphClipboardControls(track, true);
    $('#animation-graph-secondary-pane').hidden = true;
    $('#animation-graph-secondary-fit').disabled = true;
    $('#animation-graph-secondary-reset').disabled = true;
    svg.setAttribute('aria-label', 'Animation curve graph. Select a keyed track and key to display its channels.');
    return;
  }
  const definition = definitions.find(item => item.id === channel);
  const range = getAnimationGraphOverlayValueRange(keyframes, [...visibleChannels]);
  const viewContext = `${track.id}::${overlayGroup}`;
  const overlaySignature = [...visibleChannels].sort().join('|');
  const paneViews = svg._graphPaneViews instanceof Map ? svg._graphPaneViews : new Map();
  if (svg._graphViewContext && svg._graphViewState) paneViews.set(svg._graphViewContext, {
    viewState: { ...svg._graphViewState }, overlaySignature: svg._graphViewOverlaySignature,
    visibleChannels: [...(svg._visibleChannels || [])]
  });
  svg._graphPaneViews = paneViews;
  const stored = paneViews.get(viewContext);
  const contextChanged = svg._graphViewContext !== viewContext || !svg._graphViewState;
  let graphView = contextChanged
    ? (stored?.viewState || { frameMin: settings.startFrame, frameMax: settings.endFrame, valueMin: range.minValue, valueMax: range.maxValue })
    : normalizeAnimationGraphView(svg._graphViewState, frameBounds);
  if (!contextChanged && (draft || svg._graphViewOverlaySignature !== overlaySignature)) {
    graphView = {
      ...graphView,
      valueMin: Math.min(graphView.valueMin, range.minValue),
      valueMax: Math.max(graphView.valueMax, range.maxValue)
    };
  }
  graphView = normalizeAnimationGraphView(graphView, frameBounds);
  svg._graphViewContext = viewContext;
  svg._graphViewOverlaySignature = overlaySignature;
  svg._graphViewState = graphView;
  paneViews.set(viewContext, { viewState: { ...graphView }, overlaySignature, visibleChannels: [...visibleChannels] });
  const { frameMin, frameMax, valueMin: minValue, valueMax: maxValue } = graphView;
  $('#animation-graph-navigation')?.querySelectorAll('button').forEach(button => { button.disabled = false; });
  const keyTools = $('#animation-graph-key-tools');
  if (keyTools) {
    const groupStats = getAnimationGraphGroupSelectionStats();
    keyTools.querySelector('#animation-graph-box-select').disabled = blocked || groupStats.multiTrack;
    keyTools.querySelector('#animation-graph-box-select').textContent = animationGraphBoxSelectMode ? 'Box Select · ON' : 'Box Select Keys';
    keyTools.querySelector('#animation-graph-box-select').setAttribute('aria-pressed', String(animationGraphBoxSelectMode));
    keyTools.querySelector('#animation-graph-clear-selection').disabled = blocked || groupStats.keyCount <= 1;
    keyTools.querySelector('#animation-graph-duplicate').disabled = blocked || groupStats.keyCount === 0;
    keyTools.querySelector('#animation-graph-duplicate').textContent = groupStats.multiTrack
      ? `Duplicate Group · ${groupStats.keyCount}` : 'Duplicate Keys';
    keyTools.querySelector('#animation-graph-duplicate').title = groupStats.multiTrack
      ? 'Duplicate every selected key on all compatible selected tracks in one Undo step'
      : 'Duplicate the selected keys into the next available adjacent frame block';
    keyTools.querySelector('#animation-graph-delete').disabled = blocked || groupStats.keyCount === 0;
    keyTools.querySelector('#animation-graph-delete').textContent = groupStats.multiTrack ? `Delete Group · ${groupStats.keyCount}` : 'Delete Keys';
    keyTools.querySelectorAll('[data-graph-key-step]').forEach(button => {
      button.disabled = blocked || groupStats.keyCount === 0;
      const delta = Number(button.dataset.graphKeyStep);
      button.textContent = `${groupStats.multiTrack ? 'Move Group' : 'Move'} ${delta < 0 ? '−' : '+'}${Math.abs(delta)}`;
    });
    keyTools.querySelectorAll('[data-graph-value-step]').forEach(button => {
      button.disabled = blocked || groupStats.keyCount === 0;
      const delta = Number(button.dataset.graphValueStep);
      button.textContent = groupStats.multiTrack
        ? `Value Group ${delta < 0 ? '−' : '+'}` : `Value ${delta < 0 ? '−' : '+'}`;
      button.title = groupStats.multiTrack
        ? 'Apply one shared value adjustment across selected keys and compatible visible channels on every selected track'
        : 'Adjust selected graph key values across visible compatible channels';
    });
  }
  syncAnimationGraphClipboardControls(track, blocked);
  const selectionStatus = $('#animation-graph-selection-status');
  if (selectionStatus) {
    const groupStats = getAnimationGraphGroupSelectionStats();
    selectionStatus.textContent = groupStats.multiTrack
      ? `${groupStats.keyCount} keys across ${groupStats.trackCount} ${getAnimationGraphTrackFamily(track) === 'material' ? 'Material' : 'Transform'} tracks selected · Move Group retimes, Duplicate Group copies, Value Group shifts visible compatible channels and Delete Group removes the full selection; each is one Undo step. Shift-click Dope Sheet keys to add/remove.`
      : `${selectedAnimationGraphFrames.size} key${selectedAnimationGraphFrames.size === 1 ? '' : 's'} selected · drag horizontally to retime or vertically to shift visible compatible channels; use Box Select for a region.`;
  }
  const xForFrame = frame => view.left + ((frame - frameMin) / Math.max(0.25, frameMax - frameMin)) * (view.right - view.left);
  const yForValue = value => view.bottom - ((value - minValue) / Math.max(1e-5, maxValue - minValue)) * (view.bottom - view.top);
  const frameForX = x => frameMin + ((x - view.left) / (view.right - view.left)) * (frameMax - frameMin);
  const valueForY = y => minValue + ((view.bottom - y) / (view.bottom - view.top)) * (maxValue - minValue);
  const background = createAnimationGraphElement('rect', { x: 0, y: 0, width: view.width, height: view.height, class: 'animation-graph-background' });
  svg.append(background);
  for (let index = 0; index <= 6; index++) {
    const y = view.top + (index / 6) * (view.bottom - view.top);
    const value = maxValue - (index / 6) * (maxValue - minValue);
    svg.append(createAnimationGraphElement('line', { x1: view.left, y1: y, x2: view.right, y2: y, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x: view.left - 7, y: y + 3, 'text-anchor': 'end', class: 'animation-graph-axis-label' }, Number(value.toPrecision(4))));
  }
  for (let index = 0; index <= 8; index++) {
    const frame = frameMin + (index / 8) * (frameMax - frameMin);
    const x = xForFrame(frame);
    svg.append(createAnimationGraphElement('line', { x1: x, y1: view.top, x2: x, y2: view.bottom, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', { x, y: view.bottom + 18, 'text-anchor': 'middle', class: 'animation-graph-axis-label' }, Number(frame.toFixed(2))));
  }
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.bottom, x2: view.right, y2: view.bottom, class: 'animation-graph-axis' }));
  svg.append(createAnimationGraphElement('line', { x1: view.left, y1: view.top, x2: view.left, y2: view.bottom, class: 'animation-graph-axis' }));
  // Draw every visible channel in the active unit family. Handle editing remains scoped to the active channel.
  for (const visibleChannel of visibleChannels) {
    const visibleKeys = getAnimationGraphChannelKeys(keyframes, visibleChannel);
    for (let index = 0; index < visibleKeys.length - 1; index++) {
      const start = visibleKeys[index], end = visibleKeys[index + 1];
      const points = [];
      const count = 40;
      for (let sample = 0; sample <= count; sample++) {
        const frame = start.frame + ((end.frame - start.frame) * sample / count);
        const value = evaluateAnimationGraphChannel(keyframes, frame, visibleChannel);
        points.push(`${sample ? 'L' : 'M'}${xForFrame(frame).toFixed(2)},${yForValue(value).toFixed(2)}`);
      }
      const channelClass = visibleChannel.replaceAll('.', '-');
      const activeClass = visibleChannel === channel ? ' is-active' : '';
      svg.append(createAnimationGraphElement('path', { d: points.join(' '), class: `animation-graph-curve channel-${channelClass} mode-${start.interpolation.toLowerCase()}${activeClass}` }));
    }
    for (const key of visibleKeys) {
      const selected = selectedAnimationGraphTrackId === track.id && selectedAnimationGraphFrames.has(key.frame);
      const active = visibleChannel === channel && key.frame === selectedAnimationDopeKey?.frame;
      const markerX = xForFrame(key.frame), markerY = yForValue(key.value);
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: 11, fill: 'transparent', stroke: 'transparent',
        class: 'animation-graph-key-hit-target',
        'data-graph-key-frame': key.frame, 'data-graph-key-channel': visibleChannel,
        tabindex: blocked ? -1 : 0, role: 'button',
        'aria-label': `${selected ? 'Selected' : 'Select'} ${visibleChannel} key at frame ${key.frame}`
      }));
      svg.append(createAnimationGraphElement('circle', {
        cx: markerX, cy: markerY, r: selected ? 4.8 : 3.1,
        class: `animation-graph-key-marker channel-${visibleChannel.replaceAll('.', '-')}${selected ? ' is-group-selected is-selected' : ''}${active ? ' is-active-key' : ''}`
      }));
    }
  }
  if (selectedIndex >= 0) {
    const selected = graphKeys[selectedIndex];
    const keyX = xForFrame(selected.frame), keyY = yForValue(selected.value);
    const drawHandle = (side, segmentIndex) => {
      const segment = getAnimationGraphSegmentHandles(keyframes, segmentIndex, channel);
      if (!segment || segment.interpolation !== 'BEZIER') return;
      const handle = side === 'out' ? segment.out : segment.in;
      const anchorFrame = side === 'out' ? segment.start.frame : segment.end.frame;
      const anchorValue = side === 'out' ? segment.start.value : segment.end.value;
      const span = segment.end.frame - segment.start.frame;
      const frame = side === 'out' ? anchorFrame + span * handle.time : anchorFrame - span * handle.time;
      const x = xForFrame(frame), y = yForValue(handle.value);
      svg.append(createAnimationGraphElement('line', { x1: xForFrame(anchorFrame), y1: yForValue(anchorValue), x2: x, y2: y, class: `animation-graph-handle-line handle-${side}` }));
      const handleMode = segment[side === 'out' ? 'outMode' : 'inMode'] || 'FREE';
      const circle = createAnimationGraphElement('circle', { cx: x, cy: y, r: 7, class: `animation-graph-handle handle-${side} handle-mode-${handleMode.toLowerCase()}`, 'data-graph-handle': side, 'data-anchor-frame': selected.frame, 'data-channel': channel, tabindex: blocked ? -1 : 0, role: 'slider', 'aria-label': `${definition.label} ${side} ${handleMode.toLowerCase().replace('_', ' ')} handle` });
      circle.dataset.handleFrame = String(frame);
      circle.dataset.handleValue = String(handle.value);
      circle.dataset.handleTime = String(handle.time);
      circle.setAttribute('aria-valuemin', String(side === 'out' ? selected.frame + span * 0.02 : selected.frame - span * 0.5));
      circle.setAttribute('aria-valuemax', String(side === 'out' ? selected.frame + span * 0.5 : selected.frame - span * 0.02));
      circle.setAttribute('aria-valuenow', String(frame));
      circle.setAttribute('aria-valuetext', `${frame.toFixed(2)} frames, ${handle.value.toFixed(3)} value`);
      if (blocked) circle.classList.add('is-disabled');
      svg.append(circle);
    };
    if (selectedIndex > 0) drawHandle('in', selectedIndex - 1);
    if (selectedIndex < graphKeys.length - 1) drawHandle('out', selectedIndex);
    svg.append(createAnimationGraphElement('circle', { cx: keyX, cy: keyY, r: 5, class: 'animation-graph-key-selected' }));
  }
  const playheadX = xForFrame(Math.max(settings.startFrame, Math.min(settings.endFrame, animationCurrentFrame)));
  const playhead = createAnimationGraphElement('line', { id: 'animation-graph-playhead', x1: playheadX, y1: view.top, x2: playheadX, y2: view.bottom, class: 'animation-graph-playhead' });
  playhead._xForFrame = xForFrame;
  svg.append(playhead);
  if (statusLine) {
    const selected = selectedIndex >= 0 ? graphKeys[selectedIndex] : null;
    const modes = selected ? [selected.handleModes.in, selected.handleModes.out].filter(Boolean) : [];
    const modeLabel = modes.length ? [...new Set(modes)].join(' / ').toLowerCase().replaceAll('_', ' ') : 'free';
    const hasAdjacentHandle = selectedIndex > 0 || selectedIndex >= 0 && selectedIndex < graphKeys.length - 1;
    const overlayLabels = overlayDefinitions.filter(item => visibleChannels.has(item.id)).map(item => item.label.replace('Location ', 'Loc ')).join(', ');
    const selectionDescription = selected
      ? (hasAdjacentHandle ? `${modeLabel} handles` : 'key selected · no adjacent curve handles')
      : 'select a key in the Dope Sheet';
    statusLine.textContent = `${track.name} · ${track.label} · active ${definition.label} · showing ${visibleChannels.size}: ${overlayLabels} · ${graphKeys.length} keys · ${selectedAnimationGraphFrames.size} selected · Frame ${frameMin.toFixed(1)}–${frameMax.toFixed(1)} · Value ${minValue.toPrecision(4)}–${maxValue.toPrecision(4)} · ${selectionDescription}`;
  }
  if (resetButton) resetButton.disabled = blocked || selectedIndex < 0 || (selectedIndex <= 0 && selectedIndex >= graphKeys.length - 1);
  svg.setAttribute('aria-label', `${track.name} ${visibleChannels.size} overlaid ${overlayGroup} animation curves. Visible frames ${frameMin.toFixed(1)} to ${frameMax.toFixed(1)}. Handle editing is active for ${definition.label}.`);
  svg._graphScale = { xForFrame, yForValue, frameForX, valueForY, view, settings, minValue, maxValue, frameMin, frameMax };
  refreshAnimationGraphSecondaryPane(track, channelType, overlayGroup, draft);
}

function bindAnimationGraphSecondaryInteractions(svg) {
  if (!svg || svg._secondaryInteractionsBound) return;
  svg._secondaryInteractionsBound = true;

  const focusKey = marker => {
    const track = getSelectedAnimationGraphTrack();
    const frame = Number(marker?.dataset.graphKeyFrame);
    const channel = marker?.dataset.graphKeyChannel;
    const channelSelect = $('#animation-graph-channel');
    if (!track || !channelSelect || !Number.isInteger(frame) || !channel) return;
    if (graphInteractionBlocked() || getAnimationGraphGroupSelectionStats().multiTrack) return;
    if (!setAnimationGraphSelection(track, [frame], frame)) return;
    channelSelect.value = channel;
    setAnimationFrame(frame);
    refreshAnimationDopeSheet();
  };

  svg.addEventListener('pointerdown', event => {
    const marker = event.target.closest?.('[data-graph-secondary-key]');
    if (marker) {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      focusKey(marker);
      event.preventDefault();
      return;
    }
    const scale = svg._graphScale;
    if (!scale || animationGraphSecondaryNavigationDrag || graphInteractionBlocked()
      || (event.pointerType === 'mouse' && ![0, 1].includes(event.button))) return;
    const bounds = svg.getBoundingClientRect();
    animationGraphSecondaryNavigationDrag = {
      svg,
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      bounds,
      startView: { ...svg._graphViewState },
      view: scale.view,
      frameBounds: { startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame }
    };
    svg.setPointerCapture?.(event.pointerId);
    event.preventDefault();
  });

  svg.addEventListener('pointermove', event => {
    const drag = animationGraphSecondaryNavigationDrag;
    if (!drag || drag.svg !== svg || drag.pointerId !== event.pointerId) return;
    const width = Math.max(1, drag.bounds.width);
    const height = Math.max(1, drag.bounds.height);
    const frameSpan = drag.startView.frameMax - drag.startView.frameMin;
    const valueSpan = drag.startView.valueMax - drag.startView.valueMin;
    const frames = -((event.clientX - drag.startX) / width)
      * (drag.view.width / (drag.view.right - drag.view.left)) * frameSpan;
    const values = -((event.clientY - drag.startY) / height)
      * (drag.view.height / (drag.view.bottom - drag.view.top)) * valueSpan;
    svg._graphViewState = panAnimationGraphView(drag.startView, { frames, values }, drag.frameBounds);
    refreshAnimationGraphEditor();
    event.preventDefault();
  });

  const finishPan = (event, cancel = false) => {
    const drag = animationGraphSecondaryNavigationDrag;
    if (!drag || drag.svg !== svg || drag.pointerId !== event.pointerId) return;
    animationGraphSecondaryNavigationDrag = null;
    if (cancel) svg._graphViewState = drag.startView;
    refreshAnimationGraphEditor();
    event.preventDefault();
  };
  svg.addEventListener('pointerup', event => finishPan(event));
  svg.addEventListener('pointercancel', event => finishPan(event, true));
  svg.addEventListener('lostpointercapture', event => finishPan(event, true));

  svg.addEventListener('wheel', event => {
    const scale = svg._graphScale;
    if (!scale || animationGraphSecondaryNavigationDrag || graphInteractionBlocked()) return;
    const bounds = svg.getBoundingClientRect();
    const point = {
      x: ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * scale.view.width,
      y: ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * scale.view.height
    };
    const factor = Math.exp(Math.max(-500, Math.min(500, event.deltaY)) * 0.0015);
    const anchor = { frame: scale.frameForX(point.x), value: scale.valueForY(point.y) };
    const factors = event.ctrlKey
      ? { timeFactor: factor, valueFactor: factor }
      : event.shiftKey ? { timeFactor: 1, valueFactor: factor } : { timeFactor: factor, valueFactor: 1 };
    svg._graphViewState = zoomAnimationGraphView(svg._graphViewState, anchor, factors, {
      startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame
    });
    refreshAnimationGraphEditor();
    event.preventDefault();
  }, { passive: false });

  svg.addEventListener('keydown', event => {
    const marker = event.target.closest?.('[data-graph-secondary-key]');
    if (!marker || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    focusKey(marker);
  });
}

function setAnimationGraphSecondaryView(action) {
  const svg = $('#animation-graph-canvas-secondary');
  const scale = svg?._graphScale;
  const track = getSelectedAnimationGraphTrack();
  if (!svg || !scale || !track) return;
  const frameBounds = { startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame };
  const channels = Array.isArray(svg._visibleChannels) ? svg._visibleChannels : [];
  const keyframes = getAnimationGraphKeyframes(track);
  if (action === 'fit') {
    svg._graphViewState = fitAnimationGraphView(keyframes, channels, frameBounds);
  } else {
    const range = getAnimationGraphOverlayValueRange(keyframes, channels);
    svg._graphViewState = normalizeAnimationGraphView({
      frameMin: frameBounds.startFrame,
      frameMax: frameBounds.endFrame,
      valueMin: range.minValue,
      valueMax: range.maxValue
    }, frameBounds);
  }
  refreshAnimationGraphEditor();
}

function refreshAnimationGraphSecondaryPane(track, channelType, primaryGroup, draft = null) {
  const wrapper = $('#animation-graph-secondary-pane');
  const svg = $('#animation-graph-canvas-secondary');
  const panes = $('#animation-graph-panes');
  const fit = $('#animation-graph-secondary-fit');
  const reset = $('#animation-graph-secondary-reset');
  if (!wrapper || !svg) return;
  panes?.classList.toggle('is-split', animationGraphSplitPanesEnabled);
  if (!animationGraphSplitPanesEnabled || !track) {
    wrapper.hidden = true;
    if (fit) fit.disabled = true;
    if (reset) reset.disabled = true;
    return;
  }

  const definitions = getAnimationGraphChannelDefinitions(channelType);
  const groups = [...new Set(definitions.map(item => item.group))];
  const secondaryGroup = groups.find(group => group !== primaryGroup);
  const paneDefinitions = definitions.filter(item => item.group === secondaryGroup);
  const channels = paneDefinitions.map(item => item.id);
  const keyframes = draft?.keyframes || getAnimationGraphKeyframes(track);
  if (!secondaryGroup || !channels.length || !keyframes.length) {
    wrapper.hidden = true;
    if (fit) fit.disabled = true;
    if (reset) reset.disabled = true;
    return;
  }

  wrapper.hidden = false;
  const title = $('#animation-graph-secondary-title');
  if (title) title.textContent = secondaryGroup + ' · ' + paneDefinitions.map(item => item.label.replace('Location ', 'Loc ')).join(' / ');
  if (fit) fit.disabled = false;
  if (reset) reset.disabled = false;
  bindAnimationGraphSecondaryInteractions(svg);

  const settings = sceneDocument.getAnimationSettings();
  const frameBounds = { startFrame: settings.startFrame, endFrame: settings.endFrame };
  const range = getAnimationGraphOverlayValueRange(keyframes, channels);
  const view = ANIMATION_GRAPH_VIEW;
  const viewContext = track.id + '::' + secondaryGroup;
  const paneViews = svg._graphPaneViews instanceof Map ? svg._graphPaneViews : new Map();
  if (svg._graphViewContext && svg._graphViewState) {
    paneViews.set(svg._graphViewContext, {
      viewState: { ...svg._graphViewState },
      overlaySignature: svg._graphViewOverlaySignature,
      visibleChannels: [...(svg._visibleChannels || [])]
    });
  }
  svg._graphPaneViews = paneViews;
  const stored = paneViews.get(viewContext);
  const contextChanged = svg._graphViewContext !== viewContext || !svg._graphViewState;
  let graphView = contextChanged
    ? (stored?.viewState || {
      frameMin: settings.startFrame,
      frameMax: settings.endFrame,
      valueMin: range.minValue,
      valueMax: range.maxValue
    })
    : normalizeAnimationGraphView(svg._graphViewState, frameBounds);
  if (!contextChanged && svg._graphViewOverlaySignature !== channels.join('|')) {
    graphView = {
      ...graphView,
      valueMin: Math.min(graphView.valueMin, range.minValue),
      valueMax: Math.max(graphView.valueMax, range.maxValue)
    };
  }
  graphView = normalizeAnimationGraphView(graphView, frameBounds);
  svg._graphViewContext = viewContext;
  svg._graphViewOverlaySignature = channels.join('|');
  svg._graphViewState = graphView;
  svg._visibleChannels = channels;
  paneViews.set(viewContext, {
    viewState: { ...graphView },
    overlaySignature: channels.join('|'),
    visibleChannels: [...channels]
  });

  const { frameMin, frameMax, valueMin, valueMax } = graphView;
  const xForFrame = frame => view.left + ((frame - frameMin) / Math.max(0.25, frameMax - frameMin)) * (view.right - view.left);
  const yForValue = value => view.bottom - ((value - valueMin) / Math.max(1e-5, valueMax - valueMin)) * (view.bottom - view.top);
  const frameForX = x => frameMin + ((x - view.left) / (view.right - view.left)) * (frameMax - frameMin);
  const valueForY = y => valueMin + ((view.bottom - y) / (view.bottom - view.top)) * (valueMax - valueMin);

  svg.replaceChildren();
  svg.setAttribute('viewBox', '0 0 ' + view.width + ' ' + view.height);
  svg.setAttribute('aria-label', track.name + ' ' + secondaryGroup + ' animation curves in a separate graph pane. Focus a key to make that channel active in the editable pane.');
  svg.append(createAnimationGraphElement('rect', {
    x: 0, y: 0, width: view.width, height: view.height, class: 'animation-graph-background'
  }));
  for (let index = 0; index <= 5; index++) {
    const y = view.top + (index / 5) * (view.bottom - view.top);
    const value = valueMax - (index / 5) * (valueMax - valueMin);
    svg.append(createAnimationGraphElement('line', { x1: view.left, y1: y, x2: view.right, y2: y, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', {
      x: view.left - 7, y: y + 3, 'text-anchor': 'end', class: 'animation-graph-axis-label'
    }, Number(value.toPrecision(4))));
  }
  for (let index = 0; index <= 8; index++) {
    const frame = frameMin + (index / 8) * (frameMax - frameMin);
    const x = xForFrame(frame);
    svg.append(createAnimationGraphElement('line', { x1: x, y1: view.top, x2: x, y2: view.bottom, class: 'animation-graph-grid' }));
    svg.append(createAnimationGraphElement('text', {
      x, y: view.bottom + 18, 'text-anchor': 'middle', class: 'animation-graph-axis-label'
    }, Number(frame.toFixed(2))));
  }
  svg.append(createAnimationGraphElement('line', {
    x1: view.left, y1: view.bottom, x2: view.right, y2: view.bottom, class: 'animation-graph-axis'
  }));
  svg.append(createAnimationGraphElement('line', {
    x1: view.left, y1: view.top, x2: view.left, y2: view.bottom, class: 'animation-graph-axis'
  }));

  for (const channel of channels) {
    const keys = getAnimationGraphChannelKeys(keyframes, channel);
    for (let index = 0; index < keys.length - 1; index++) {
      const start = keys[index];
      const end = keys[index + 1];
      const points = [];
      for (let sample = 0; sample <= 40; sample++) {
        const frame = start.frame + ((end.frame - start.frame) * sample / 40);
        const value = evaluateAnimationGraphChannel(keyframes, frame, channel);
        points.push((sample ? 'L' : 'M') + xForFrame(frame).toFixed(2) + ',' + yForValue(value).toFixed(2));
      }
      svg.append(createAnimationGraphElement('path', {
        d: points.join(' '),
        class: 'animation-graph-curve channel-' + channel.replaceAll('.', '-') + ' mode-' + start.interpolation.toLowerCase()
      }));
    }
    for (const key of keys) {
      const selected = selectedAnimationGraphTrackId === track.id && selectedAnimationGraphFrames.has(key.frame);
      const active = selectedAnimationDopeKey?.trackId === track.id && selectedAnimationDopeKey.frame === key.frame;
      const x = xForFrame(key.frame);
      const y = yForValue(key.value);
      svg.append(createAnimationGraphElement('circle', {
        cx: x, cy: y, r: 11, fill: 'transparent', stroke: 'transparent',
        class: 'animation-graph-key-hit-target',
        'data-graph-secondary-key': 'true',
        'data-graph-key-frame': key.frame,
        'data-graph-key-channel': channel,
        tabindex: graphInteractionBlocked() ? -1 : 0,
        role: 'button',
        'aria-label': 'Focus ' + channel + ' key at frame ' + key.frame + ' in the editable pane'
      }));
      svg.append(createAnimationGraphElement('circle', {
        cx: x, cy: y, r: selected ? 4.8 : 3.1,
        class: 'animation-graph-key-marker channel-' + channel.replaceAll('.', '-')
          + (selected ? ' is-group-selected is-selected' : '') + (active ? ' is-active-key' : '')
      }));
    }
  }
  const playheadX = xForFrame(Math.max(settings.startFrame, Math.min(settings.endFrame, animationCurrentFrame)));
  const playhead = createAnimationGraphElement('line', {
    id: 'animation-graph-secondary-playhead',
    x1: playheadX, y1: view.top, x2: playheadX, y2: view.bottom,
    class: 'animation-graph-playhead'
  });
  playhead._xForFrame = xForFrame;
  svg.append(playhead);
  svg._graphScale = {
    xForFrame, yForValue, frameForX, valueForY, view, settings,
    minValue: valueMin, maxValue: valueMax, frameMin, frameMax
  };
}

function beginAnimationGraphNavigationDrag(event) {
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  if (!svg || !scale || animationGraphNavigationDrag || animationGraphDrag) return;
  if (event.pointerType === 'mouse' && ![0, 1].includes(event.button)) return;
  if (sceneDocument.mode !== 'object' || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive) return;
  const bounds = svg.getBoundingClientRect();
  const startView = { ...svg._graphViewState };
  animationGraphNavigationDrag = {
    pointerId: event.pointerId,
    startX: event.clientX,
    startY: event.clientY,
    bounds,
    startView,
    view: scale.view,
    frameBounds: { startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame }
  };
  svg.setPointerCapture?.(event.pointerId);
  event.preventDefault();
}

function beginAnimationGraphHandleDrag(event) {
  if ($('#animation-graph-source')?.value === 'bone-nla') {
    beginBoneNLAGraphPointer(event);
    return;
  }
  if ($('#animation-graph-source')?.value === 'nla') {
    beginAnimationNLAGraphPointer(event);
    return;
  }
  const svg = $('#animation-graph-canvas');
  const handleElement = event.target.closest?.('[data-graph-handle]');
  const keyMarker = event.target.closest?.('[data-graph-key-frame]');
  if (!svg || animationGraphNavigationDrag || animationGraphDrag || animationGraphKeyDrag || animationGraphBoxDrag) return;
  if (keyMarker) { beginAnimationGraphKeyPointer(event, keyMarker); return; }
  if (!handleElement) {
    if (animationGraphBoxSelectMode) beginAnimationGraphBoxSelect(event);
    else beginAnimationGraphNavigationDrag(event);
    return;
  }
  if (sceneDocument.mode !== 'object' || animationPlaybackActive || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive) return;
  const track = getSelectedAnimationGraphTrack();
  const scale = svg._graphScale;
  if (!track || !scale || !selectedAnimationDopeKey) return;
  const side = handleElement.dataset.graphHandle;
  const channel = $('#animation-graph-channel')?.value;
  const keyframes = getAnimationGraphKeyframes(track);
  const index = keyframes.findIndex(key => key.frame === selectedAnimationDopeKey.frame);
  const neighbor = keyframes[index + (side === 'out' ? 1 : -1)];
  if (index < 0 || !neighbor) return;
  const bounds = svg.getBoundingClientRect();
  const pointerToGraph = pointer => ({ x: ((pointer.clientX - bounds.left) / Math.max(1, bounds.width)) * scale.view.width, y: ((pointer.clientY - bounds.top) / Math.max(1, bounds.height)) * scale.view.height });
  const point = pointerToGraph(event);
  const frameAtPointer = scale.frameForX(point.x);
  const span = Math.abs(neighbor.frame - selectedAnimationDopeKey.frame);
  const time = Math.abs(frameAtPointer - selectedAnimationDopeKey.frame) / span;
  const value = scale.valueForY(point.y);
  const draft = buildAnimationGraphCurveHandle(keyframes, selectedAnimationDopeKey.frame, channel, side, { time, value });
  if (!draft.ok) return;
  animationGraphDrag = {
    pointerId: event.pointerId, trackId: track.id, targetUuid: track.targetUuid,
    targetKind: track.targetKind, slotIndex: track.slotIndex, frame: selectedAnimationDopeKey.frame,
    channel, side, bounds, pointerToGraph, scale, keyframes, draft: { time: draft.handle.time, value: draft.handle.value }
  };
  svg.setPointerCapture?.(event.pointerId);
  event.preventDefault();
  refreshAnimationGraphEditor({ draft });
}

function updateAnimationGraphHandleDrag(event) {
  if (animationBoneNlaGraphKeyDrag) { updateBoneNLAGraphKeyDrag(event); return; }
  if (animationNlaGraphHandleDrag) { updateAnimationNLAGraphHandleDrag(event); return; }
  const boxDrag = animationGraphBoxDrag;
  if (boxDrag && boxDrag.pointerId === event.pointerId) {
    const svg = $('#animation-graph-canvas');
    const point = graphPointerPoint(event, svg, boxDrag.scale);
    const plot = boxDrag.scale.view;
    boxDrag.currentX = Math.max(plot.left, Math.min(plot.right, point.x));
    boxDrag.currentY = Math.max(plot.top, Math.min(plot.bottom, point.y));
    boxDrag.rect.setAttribute('x', String(Math.min(boxDrag.startX, boxDrag.currentX)));
    boxDrag.rect.setAttribute('y', String(Math.min(boxDrag.startY, boxDrag.currentY)));
    boxDrag.rect.setAttribute('width', String(Math.abs(boxDrag.currentX - boxDrag.startX)));
    boxDrag.rect.setAttribute('height', String(Math.abs(boxDrag.currentY - boxDrag.startY)));
    event.preventDefault();
    return;
  }
  const keyDrag = animationGraphKeyDrag;
  if (keyDrag && keyDrag.pointerId === event.pointerId) {
    const deltaX = event.clientX - keyDrag.startX;
    const deltaY = event.clientY - keyDrag.startY;
    if (!keyDrag.mode && Math.max(Math.abs(deltaX), Math.abs(deltaY)) >= 4) {
      keyDrag.mode = Math.abs(deltaY) > Math.abs(deltaX) ? 'value' : 'time';
    }
    const status = $('#animation-graph-selection-status');
    if (keyDrag.mode === 'value') {
      const svg = $('#animation-graph-canvas');
      const point = graphPointerPoint(event, svg, keyDrag.scale);
      const startPoint = graphPointerPoint({ clientX: keyDrag.startX, clientY: keyDrag.startY }, svg, keyDrag.scale);
      keyDrag.deltaValue = keyDrag.scale.valueForY(point.y) - keyDrag.scale.valueForY(startPoint.y);
      const preview = transformAnimationGraphKeyframeValues(keyDrag.keyframes, keyDrag.frames, keyDrag.channels, keyDrag.deltaValue);
      if (preview.ok) refreshAnimationGraphEditor({ draft: { keyframes: preview.keyframes } });
      if (status) status.textContent = preview.ok
        ? `Moving ${keyDrag.frames.length} selected key${keyDrag.frames.length === 1 ? '' : 's'} by ${preview.valueDelta > 0 ? '+' : ''}${Number(preview.valueDelta.toPrecision(4))} across ${keyDrag.channels.length} visible channel${keyDrag.channels.length === 1 ? '' : 's'} · release to apply, cancel to restore.`
        : preview.reason;
    } else if (keyDrag.mode === 'time') {
      const timeSpan = keyDrag.scale.frameMax - keyDrag.scale.frameMin;
      const graphPerPixel = keyDrag.scale.view.width / Math.max(1, keyDrag.bounds.width);
      const plotWidth = keyDrag.scale.view.right - keyDrag.scale.view.left;
      keyDrag.deltaFrames = Math.round((deltaX * graphPerPixel / plotWidth) * timeSpan);
      if (status) status.textContent = `Moving ${keyDrag.frames.length} key${keyDrag.frames.length === 1 ? '' : 's'} by ${keyDrag.deltaFrames > 0 ? '+' : ''}${keyDrag.deltaFrames} frame${Math.abs(keyDrag.deltaFrames) === 1 ? '' : 's'} · release to apply, cancel to restore.`;
    }
    event.preventDefault();
    return;
  }
  const navigation = animationGraphNavigationDrag;
  if (navigation && navigation.pointerId === event.pointerId) {
    const svg = $('#animation-graph-canvas');
    const width = Math.max(1, navigation.bounds.width);
    const height = Math.max(1, navigation.bounds.height);
    const timeSpan = navigation.startView.frameMax - navigation.startView.frameMin;
    const valueSpan = navigation.startView.valueMax - navigation.startView.valueMin;
    const frames = -((event.clientX - navigation.startX) / width) * (navigation.view.width / (navigation.view.right - navigation.view.left)) * timeSpan;
    const values = -((event.clientY - navigation.startY) / height) * (navigation.view.height / (navigation.view.bottom - navigation.view.top)) * valueSpan;
    if (svg) {
      svg._graphViewState = panAnimationGraphView(navigation.startView, { frames, values }, navigation.frameBounds);
      refreshAnimationGraphEditor();
    }
    event.preventDefault();
    return;
  }
  const drag = animationGraphDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  const point = drag.pointerToGraph(event);
  const graphFrame = drag.scale.frameForX(point.x);
  const keyIndex = drag.keyframes.findIndex(key => key.frame === drag.frame);
  const neighbor = drag.keyframes[keyIndex + (drag.side === 'out' ? 1 : -1)];
  const time = Math.abs(graphFrame - drag.frame) / Math.max(1, Math.abs(neighbor.frame - drag.frame));
  drag.draft = { time, value: drag.scale.valueForY(point.y) };
  const draft = buildAnimationGraphCurveHandle(drag.keyframes, drag.frame, drag.channel, drag.side, drag.draft);
  if (draft.ok) refreshAnimationGraphEditor({ draft });
}

async function finishAnimationGraphHandleDrag(event, cancel = false) {
  if (animationBoneNlaGraphKeyDrag) { await finishBoneNLAGraphKeyDrag(event, cancel); return; }
  if (animationNlaGraphHandleDrag) { await finishAnimationNLAGraphHandleDrag(event, cancel); return; }
  const boxDrag = animationGraphBoxDrag;
  if (boxDrag && boxDrag.pointerId === event.pointerId) {
    animationGraphBoxDrag = null;
    const svg = $('#animation-graph-canvas');
    svg?.classList.toggle('is-box-selecting', animationGraphBoxSelectMode);
    boxDrag.rect.remove();
    if (!cancel) {
      const track = getSelectedAnimationGraphTrack();
      if (track && track.id === boxDrag.trackId) {
        const scale = boxDrag.scale;
        const frameA = scale.frameForX(Math.min(boxDrag.startX, boxDrag.currentX));
        const frameB = scale.frameForX(Math.max(boxDrag.startX, boxDrag.currentX));
        const valueA = scale.valueForY(boxDrag.startY);
        const valueB = scale.valueForY(boxDrag.currentY);
        const visibleChannels = Array.isArray(svg?._visibleChannels) ? svg._visibleChannels : [$('#animation-graph-channel')?.value].filter(Boolean);
        const found = selectAnimationGraphKeysInBox(getAnimationGraphKeyframes(track), visibleChannels, {
          frameMin: frameA, frameMax: frameB, valueMin: valueA, valueMax: valueB
        });
        const next = boxDrag.additive ? [...new Set([...selectedAnimationGraphFrames, ...found])] : found;
        if (next.length) setAnimationGraphSelection(track, next, selectedAnimationDopeKey?.frame);
      }
    }
    refreshAnimationDopeSheet();
    event.preventDefault();
    return;
  }
  const keyDrag = animationGraphKeyDrag;
  if (keyDrag && keyDrag.pointerId === event.pointerId) {
    animationGraphKeyDrag = null;
    if (!cancel && keyDrag.mode === 'value' && Math.abs(keyDrag.deltaValue) > 1e-12) {
      const track = getSelectedAnimationGraphTrack();
      if (track && track.id === keyDrag.trackId) await run('animation.graph.keys.value_transform', {
        object: track.object, slotIndex: track.slotIndex, frames: keyDrag.frames,
        channels: keyDrag.channels, valueDelta: keyDrag.deltaValue
      });
    } else if (!cancel && keyDrag.mode === 'time' && keyDrag.deltaFrames) {
      const track = getSelectedAnimationGraphTrack();
      if (track && track.id === keyDrag.trackId) await run('animation.graph.keys.move', {
        object: track.object, slotIndex: track.slotIndex, frames: keyDrag.frames, deltaFrames: keyDrag.deltaFrames
      });
    }
    refreshAnimationGraphEditor();
    event.preventDefault();
    return;
  }
  const navigation = animationGraphNavigationDrag;
  if (navigation && navigation.pointerId === event.pointerId) {
    animationGraphNavigationDrag = null;
    const svg = $('#animation-graph-canvas');
    if (cancel && svg) svg._graphViewState = navigation.startView;
    refreshAnimationGraphEditor();
    return;
  }
  const drag = animationGraphDrag;
  if (!drag || drag.pointerId !== event.pointerId) return;
  animationGraphDrag = null;
  if (!cancel) {
    const object = drag.targetKind === 'camera' ? sceneDocument.cameras.find(item => item.uuid === drag.targetUuid)
      : drag.targetKind === 'light' ? sceneDocument.lights.find(item => item.uuid === drag.targetUuid)
        : sceneDocument.objects.find(item => item.uuid === drag.targetUuid);
    if (object) await run('animation.graph.handle.set', {
      object, slotIndex: drag.slotIndex, frame: drag.frame, channel: drag.channel,
      side: drag.side, handle: drag.draft
    });
  }
  refreshAnimationGraphEditor();
}

async function nudgeAnimationGraphHandle(event) {
  if ($('#animation-graph-source')?.value === 'nla' && await nudgeAnimationNLAGraphHandle(event)) return;
  const control = event.target.closest?.('[data-graph-handle]');
  if (!control || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  const track = getSelectedAnimationGraphTrack();
  if (!scale || !track || sceneDocument.mode !== 'object' || animationPlaybackActive || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive) return;
  const side = control.dataset.graphHandle;
  const frame = Number(control.dataset.anchorFrame);
  const channel = control.dataset.channel;
  const currentTime = Number(control.dataset.handleTime);
  const currentValue = Number(control.dataset.handleValue);
  if (![frame, currentTime, currentValue].every(Number.isFinite)) return;
  event.preventDefault();
  const time = event.key === 'Home' ? 0.02 : event.key === 'End' ? 0.5
    : Math.max(0.02, Math.min(0.5, currentTime + (event.key === 'ArrowRight' ? 0.02 : event.key === 'ArrowLeft' ? -0.02 : 0)));
  const valueStep = (scale.maxValue - scale.minValue) / 100;
  const value = Math.max(scale.minValue, Math.min(scale.maxValue,
    currentValue + (event.key === 'ArrowUp' ? valueStep : event.key === 'ArrowDown' ? -valueStep : 0)));
  await run('animation.graph.handle.set', {
    object: track.object, slotIndex: track.slotIndex, frame, channel, side, handle: { time, value }
  });
}

function refreshAnimationDopeSheet() {
  const container = $('#animation-dope-sheet-tracks');
  if (!container) return;
  const tracks = getAnimationDopeSheetTracks();
  const query = $('#animation-dope-sheet-search')?.value || '';
  const matching = filterAnimationDopeSheetTracks(tracks, query);
  const visible = matching.slice(0, ANIMATION_DOPE_SHEET_MAX_VISIBLE_TRACKS);
  const settings = sceneDocument.getAnimationSettings();
  const currentFrame = Math.round(animationCurrentFrame);
  const activeKind = sceneDocument.activeSelectionKind || 'mesh';
  const activeObject = activeKind === 'camera' ? sceneDocument.activeCamera
    : activeKind === 'light' ? sceneDocument.activeLight : sceneDocument.activeObject;
  container.replaceChildren();
  for (const track of visible) {
    const row = document.createElement('div');
    row.className = 'animation-dope-track';
    row.dataset.trackId = track.id;
    const selectedTarget = activeObject === track.object && activeKind === track.targetKind &&
      (track.slotIndex === null || track.slotIndex === activeMaterialSlotIndex);
    if (selectedTarget) row.classList.add('is-active');
    const target = document.createElement('button');
    target.type = 'button';
    target.className = 'animation-dope-target';
    target.dataset.doOperation = 'select-track';
    target.dataset.trackId = track.id;
    target.disabled = sceneDocument.mode !== 'object' || animationPlaybackActive || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive;
    const kind = document.createElement('span');
    kind.className = 'animation-dope-kind';
    kind.textContent = track.targetKind === 'mesh' ? (track.slotIndex === null ? 'OBJ' : 'MAT') : track.targetKind.toUpperCase();
    const name = document.createElement('span');
    name.className = 'animation-dope-name';
    name.textContent = track.name;
    const channel = document.createElement('span');
    channel.className = 'animation-dope-channel';
    channel.textContent = track.label;
    const count = document.createElement('span');
    count.className = 'animation-dope-count';
    count.textContent = String(track.keyCount);
    target.append(kind, name, channel, count);
    row.append(target);
    const rail = document.createElement('div');
    rail.className = 'animation-dope-keys';
    rail.setAttribute('role', 'group');
    rail.setAttribute('aria-label', `${track.name} ${track.label} keyframes`);
    const playheadPosition = getAnimationDopeSheetMarkerPosition(currentFrame, settings.startFrame, settings.endFrame);
    if (playheadPosition !== null) rail.style.setProperty('--dope-playhead-position', `${playheadPosition}%`);
    let visibleKeys = 0;
    for (const key of track.keyframes) {
      const position = getAnimationDopeSheetMarkerPosition(key.frame, settings.startFrame, settings.endFrame);
      if (position === null) continue;
      visibleKeys++;
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'animation-dope-key';
      marker.dataset.doOperation = 'select-key';
      marker.dataset.trackId = track.id;
      marker.dataset.frame = String(key.frame);
      marker.style.left = `${position}%`;
      marker.title = `${track.name} · ${track.label} · frame ${key.frame} · ${key.interpolation}`;
      marker.setAttribute('aria-label', `Select ${track.name} ${track.label} key at frame ${key.frame}`);
      if (selectedAnimationGraphGroupSelection.some(item => item.trackId === track.id && item.frame === key.frame)) marker.classList.add('is-group-selected');
      if (selectedAnimationDopeKey?.trackId === track.id && selectedAnimationDopeKey.frame === key.frame) marker.classList.add('is-selected');
      if (key.frame === currentFrame) marker.classList.add('at-playhead');
      marker.disabled = sceneDocument.mode !== 'object' || animationPlaybackActive || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive;
      rail.append(marker);
    }
    if (visibleKeys < track.keyCount) {
      const outside = document.createElement('span');
      outside.className = 'animation-dope-outside-count';
      outside.textContent = `+${track.keyCount - visibleKeys}`;
      outside.title = 'Keys outside the current frame range';
      rail.append(outside);
    }
    row.append(rail);
    container.append(row);
  }
  const statusLine = $('#animation-dope-sheet-status');
  if (statusLine) {
    statusLine.textContent = tracks.length
      ? `${tracks.length} animated track${tracks.length === 1 ? '' : 's'} · ${matching.length} match${matching.length === 1 ? '' : 'es'}${matching.length > visible.length ? ` · showing ${visible.length}; refine Search to find more` : ''}`
      : 'No animation keys yet. Insert a transform or material key to create a track.';
  }
  syncAnimationDopeSheetPlayhead();
  refreshAnimationGraphEditor();
}

function syncAnimationDopeSheetPlayhead() {
  const settings = sceneDocument.getAnimationSettings();
  const frame = Math.round(animationCurrentFrame);
  const position = getAnimationDopeSheetMarkerPosition(frame, settings.startFrame, settings.endFrame);
  for (const rail of ($('#animation-dope-sheet-tracks')?.querySelectorAll('.animation-dope-keys') || [])) {
    if (position === null) rail.style.removeProperty('--dope-playhead-position');
    else rail.style.setProperty('--dope-playhead-position', `${position}%`);
    for (const marker of rail.querySelectorAll('[data-frame]')) {
      marker.classList.toggle('at-playhead', Number(marker.dataset.frame) === frame);
    }
  }
  const graphPlayhead = $('#animation-graph-playhead');
  if (graphPlayhead?._xForFrame) {
    const x = graphPlayhead._xForFrame(animationCurrentFrame);
    graphPlayhead.setAttribute('x1', x);
    graphPlayhead.setAttribute('x2', x);
  }
  const secondaryPlayhead = $('#animation-graph-secondary-playhead');
  if (secondaryPlayhead?._xForFrame) {
    const secondaryX = secondaryPlayhead._xForFrame(animationCurrentFrame);
    secondaryPlayhead.setAttribute('x1', secondaryX);
    secondaryPlayhead.setAttribute('x2', secondaryX);
  }
  const moveButton = $('#animation-dope-move-key');
  const selected = selectedAnimationDopeKey;
  const destination = frame;
  const blocked = sceneDocument.mode !== 'object' || animationPlaybackActive || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  const groupStats = getAnimationGraphGroupSelectionStats();
  const hasSelection = Boolean(selected && selected.frame !== destination);
  if (moveButton) {
    moveButton.disabled = !hasSelection || blocked || groupStats.multiTrack;
    moveButton.textContent = groupStats.multiTrack
      ? `Move Group ±1 · ${groupStats.keyCount} keys`
      : selected ? `Move Selected Key · ${selected.frame} → ${destination}` : 'Move Selected Key to Playhead';
  }
  const selectedLabel = $('#animation-dope-selected-key');
  if (selectedLabel) selectedLabel.textContent = selected
    ? groupStats.multiTrack
      ? `${groupStats.keyCount} keys selected across ${groupStats.trackCount} compatible tracks · Shift-click adds/removes keys · Move −1/+1 retimes all selected keys.`
      : `Selected key · frame ${selected.frame}${selected.frame === destination ? ' · choose a new playhead frame' : ` · destination ${destination}`}`
    : 'Tap a key marker to select it. Shift-click keys on compatible tracks to build a multi-track group.';
}

function getSelectedAnimationNlaStripRecord() {
  if (!selectedAnimationNlaStripKey) return null;
  const [uuid, trackId, stripId] = selectedAnimationNlaStripKey.split('::');
  const object = [...sceneDocument.objects, ...sceneDocument.cameras, ...sceneDocument.lights].find(item => item.uuid === uuid);
  if (!object) return null;
  const track = sceneDocument.getAnimationNLATracks(object).find(item => item.id === trackId);
  const strip = track?.strips.find(item => item.id === stripId);
  return track && strip ? { object, track, strip } : null;
}

function getSelectedAnimationNlaTransitionRecord() {
  if (!selectedAnimationNlaTransitionKey) return null;
  const [uuid, trackId, transitionId] = selectedAnimationNlaTransitionKey.split('::');
  const object = [...sceneDocument.objects, ...sceneDocument.cameras, ...sceneDocument.lights].find(item => item.uuid === uuid);
  if (!object) return null;
  const track = sceneDocument.getAnimationNLATracks(object).find(item => item.id === trackId);
  const transition = track?.transitions?.find(item => item.id === transitionId);
  return track && transition ? { object, track, transition } : null;
}

function refreshAnimationNlaUI() {
  const select = $('#animation-nla-strip-select');
  if (!select) return;
  const targets = sceneDocument.getSelectedAnimationTargets();
  const entries = [];
  for (const object of targets) {
    for (const track of sceneDocument.getAnimationNLATracks(object)) {
      for (const strip of track.strips) {
        const action = sceneDocument.getAnimationActions().find(item => item.id === strip.actionId);
        entries.push({ object, track, strip, action, key: `${object.uuid}::${track.id}::${strip.id}` });
      }
    }
  }
  if (!entries.some(entry => entry.key === selectedAnimationNlaStripKey)) selectedAnimationNlaStripKey = entries[0]?.key || null;
  const activeElement = document.activeElement;
  select.replaceChildren();
  if (!entries.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No NLA strips on selected targets';
    select.append(option);
  } else {
    for (const entry of entries) {
      const option = document.createElement('option');
      option.value = entry.key;
      const type = entry.track.kind === 'material' ? `Material ${Number(entry.track.slotIndex) + 1}` : 'Transform';
      const end = Math.min(1000, entry.strip.startFrame + Math.max(1, Math.round((entry.strip.actionEndFrame - entry.strip.actionStartFrame) * entry.strip.scale * entry.strip.repeat)));
      option.textContent = `${entry.object.name || 'Target'} · ${type} · ${entry.action?.name || entry.strip.name} · ${entry.strip.startFrame}–${end}`;
      select.append(option);
    }
  }
  select.value = selectedAnimationNlaStripKey || '';
  const selected = entries.find(entry => entry.key === selectedAnimationNlaStripKey) || null;
  const selectedAction = sceneDocument.getAnimationActions().find(action => action.id === selectedAnimationActionId) || null;
  const blocked = sceneDocument.mode !== 'object' || animationPlaybackActive || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  let canAssign = Boolean(selectedAction && targets.length && !blocked && sceneDocument.getAnimationNLAStripCount() < 512);
  if (canAssign) {
    canAssign = targets.every(target => {
      const kind = sceneDocument.getAnimationTargetKind(target);
      if (!kind || (kind === 'mesh' && (!isObjectHierarchyVisible(target) || target.userData?.selectionLocked === true))) return false;
      if (selectedAction.kind === 'material') {
        if (kind !== 'mesh' || !Number.isInteger(activeMaterialSlotIndex) || activeMaterialSlotIndex < 0) return false;
        const capabilities = sceneDocument.getMaterialCapabilities(target, activeMaterialSlotIndex);
        return activeMaterialSlotIndex < capabilities.slots && capabilities.color && capabilities.pbr;
      }
      return true;
    });
  }
  const assign = $('#animation-nla-assign');
  if (assign) assign.disabled = !canAssign;
  if (assign) assign.title = selectedAction
    ? `Create a non-destructive ${selectedAction.kind} strip on ${targets.length} selected target(s)`
    : 'Select a named Action before adding an NLA strip';
  const inputs = {
    start: $('#animation-nla-start'), scale: $('#animation-nla-scale'), repeat: $('#animation-nla-repeat'),
    influence: $('#animation-nla-influence'), blend: $('#animation-nla-blend'), reverse: $('#animation-nla-reverse'),
    blendIn: $('#animation-nla-blend-in'), blendOut: $('#animation-nla-blend-out'), blendCurve: $('#animation-nla-blend-curve'),
    trackMuted: $('#animation-nla-track-muted'), stripMuted: $('#animation-nla-strip-muted'),
    metaName: $('#animation-nla-meta-name'), metaStart: $('#animation-nla-meta-start'), metaScale: $('#animation-nla-meta-scale'),
    metaReverse: $('#animation-nla-meta-reverse'), metaMuted: $('#animation-nla-meta-muted'),
    transitionFrom: $('#animation-nla-transition-from'), transitionTo: $('#animation-nla-transition-to'),
    transitionStart: $('#animation-nla-transition-start'), transitionEnd: $('#animation-nla-transition-end'),
    transitionCurve: $('#animation-nla-transition-curve'), transitionSelect: $('#animation-nla-transition-select'),
    transitionMuted: $('#animation-nla-transition-muted'),
    influenceChannel: $('#animation-nla-influence-channel'), influenceValue: $('#animation-nla-influence-value'),
    influenceInterpolation: $('#animation-nla-influence-interpolation'), influenceFrame: $('#animation-nla-influence-frame'),
    influenceStatus: $('#animation-nla-influence-status')
  };
  const canEdit = Boolean(selected && !blocked);
  const hasMetaStrip = Boolean(selected?.track.metaStrip);
  const canEditMeta = Boolean(canEdit && (hasMetaStrip || selected.track.strips.length >= 2));
  const metaCreate = $('#animation-nla-meta-create');
  const metaUpdate = $('#animation-nla-meta-update');
  const metaUngroup = $('#animation-nla-meta-ungroup');
  if (metaCreate) metaCreate.disabled = !canEdit || hasMetaStrip || selected.track.strips.length < 2;
  if (metaUpdate) metaUpdate.disabled = !canEdit || !hasMetaStrip;
  if (metaUngroup) metaUngroup.disabled = !canEdit || !hasMetaStrip;
  for (const control of [inputs.trackMuted, inputs.stripMuted, $('#animation-nla-update'), $('#animation-nla-remove')]) {
    if (control) control.disabled = !canEdit;
  }
  for (const control of [inputs.metaName, inputs.metaStart, inputs.metaScale, inputs.metaReverse, inputs.metaMuted]) {
    if (control) control.disabled = !canEditMeta;
  }
  if (selected) {
    if (activeElement !== inputs.start) inputs.start.value = String(selected.strip.startFrame);
    if (activeElement !== inputs.scale) inputs.scale.value = String(selected.strip.scale);
    if (activeElement !== inputs.repeat) inputs.repeat.value = String(selected.strip.repeat);
    if (activeElement !== inputs.influence) inputs.influence.value = String(selected.strip.influence);
    if (activeElement !== inputs.blend) inputs.blend.value = selected.strip.blendMode;
    if (activeElement !== inputs.blendIn) inputs.blendIn.value = String(selected.strip.blendInFrames);
    if (activeElement !== inputs.blendOut) inputs.blendOut.value = String(selected.strip.blendOutFrames);
    if (activeElement !== inputs.blendCurve) inputs.blendCurve.value = selected.strip.blendCurve;
    if (activeElement !== inputs.reverse) inputs.reverse.checked = selected.strip.reverse;
    if (activeElement !== inputs.trackMuted) inputs.trackMuted.checked = selected.track.muted;
    if (activeElement !== inputs.stripMuted) inputs.stripMuted.checked = selected.strip.muted;
    const meta = selected.track.metaStrip;
    if (activeElement !== inputs.metaName) inputs.metaName.value = meta?.name || `${selected.track.name} Meta`;
    if (activeElement !== inputs.metaStart) inputs.metaStart.value = String(meta?.startFrame ?? Math.min(...selected.track.strips.map(strip => strip.startFrame)));
    if (activeElement !== inputs.metaScale) inputs.metaScale.value = String(meta?.scale ?? 1);
    if (activeElement !== inputs.metaReverse) inputs.metaReverse.checked = meta?.reverse === true;
    if (activeElement !== inputs.metaMuted) inputs.metaMuted.checked = meta?.muted === true;
  }
  const transitionOptions = selected?.track.strips || [];
  const transitionLabels = new Map(transitionOptions.map(strip => {
    const action = sceneDocument.getAnimationActions().find(item => item.id === strip.actionId);
    const end = getAnimationNLAStripTimelineEndFrame(strip);
    return [strip.id, `${action?.name || strip.name} · ${strip.startFrame}–${end}`];
  }));
  const transitionOptionsList = selected?.track.transitions || [];
  const transitionChildIds = new Set(transitionOptionsList.flatMap(item => [item.fromStripId, item.toStripId]));
  const defaultTransitionPair = transitionOptions.flatMap(from => transitionOptions
    .filter(to => !transitionChildIds.has(from.id) && !transitionChildIds.has(to.id) &&
      Number(from.startFrame) < Number(to.startFrame) &&
      getAnimationNLAStripTimelineEndFrame(from) > Number(to.startFrame) &&
      getAnimationNLAStripTimelineEndFrame(to) >= getAnimationNLAStripTimelineEndFrame(from))
    .map(to => ({ from, to })))[0] || null;
  for (const control of [inputs.transitionFrom, inputs.transitionTo]) {
    if (!control) continue;
    const current = control.value;
    control.replaceChildren();
    for (const strip of transitionOptions) {
      const option = document.createElement('option');
      option.value = strip.id;
      option.textContent = transitionLabels.get(strip.id) || strip.name;
      control.append(option);
    }
    if (transitionOptions.some(strip => strip.id === current)) control.value = current;
    else if (control === inputs.transitionFrom) control.value = defaultTransitionPair?.from.id || transitionOptions[0]?.id || '';
    else control.value = defaultTransitionPair?.to.id || transitionOptions[1]?.id || transitionOptions[0]?.id || '';
  }
  let fromStrip = transitionOptions.find(strip => strip.id === inputs.transitionFrom?.value) || null;
  let toStrip = transitionOptions.find(strip => strip.id === inputs.transitionTo?.value) || null;
  const pairIsValid = (from, to) => Boolean(from && to && from.id !== to.id &&
    Number(from.startFrame) < Number(to.startFrame) &&
    getAnimationNLAStripTimelineEndFrame(from) > Number(to.startFrame) &&
    getAnimationNLAStripTimelineEndFrame(to) >= getAnimationNLAStripTimelineEndFrame(from) &&
    !transitionChildIds.has(from.id) && !transitionChildIds.has(to.id));
  if (!pairIsValid(fromStrip, toStrip)) {
    if (activeElement !== inputs.transitionFrom) inputs.transitionFrom.value = defaultTransitionPair?.from.id || '';
    if (activeElement !== inputs.transitionTo) inputs.transitionTo.value = defaultTransitionPair?.to.id || '';
    fromStrip = transitionOptions.find(strip => strip.id === inputs.transitionFrom?.value) || null;
    toStrip = transitionOptions.find(strip => strip.id === inputs.transitionTo?.value) || null;
  }
  const defaultOverlapStart = fromStrip && toStrip ? Math.max(fromStrip.startFrame, toStrip.startFrame) : 1;
  const defaultOverlapEnd = fromStrip && toStrip ? Math.min(getAnimationNLAStripTimelineEndFrame(fromStrip), getAnimationNLAStripTimelineEndFrame(toStrip)) : 2;
  if (inputs.transitionSelect) {
    const current = inputs.transitionSelect.value;
    inputs.transitionSelect.replaceChildren();
    for (const transition of transitionOptionsList) {
      const option = document.createElement('option');
      option.value = transition.id;
      option.textContent = `${transitionLabels.get(transition.fromStripId) || transition.fromStripId} → ${transitionLabels.get(transition.toStripId) || transition.toStripId} · ${transition.startFrame}–${transition.endFrame}`;
      inputs.transitionSelect.append(option);
    }
    if (transitionOptionsList.some(item => `${selected?.object.uuid}::${selected?.track.id}::${item.id}` === selectedAnimationNlaTransitionKey)) {
      inputs.transitionSelect.value = selectedAnimationNlaTransitionKey.split('::').at(-1);
    } else if (transitionOptionsList.some(item => item.id === current)) inputs.transitionSelect.value = current;
    else inputs.transitionSelect.value = transitionOptionsList[0]?.id || '';
  }
  const selectedTransition = transitionOptionsList.find(item => item.id === inputs.transitionSelect?.value) || null;
  selectedAnimationNlaTransitionKey = selected && selectedTransition
    ? `${selected.object.uuid}::${selected.track.id}::${selectedTransition.id}` : null;
  const canEditTransition = Boolean(canEdit && transitionOptions.length >= 2);
  const canCreateTransition = Boolean(canEditTransition && pairIsValid(fromStrip, toStrip));
  if (inputs.transitionFrom) inputs.transitionFrom.disabled = !canEditTransition;
  if (inputs.transitionTo) inputs.transitionTo.disabled = !canEditTransition;
  if (inputs.transitionStart) inputs.transitionStart.disabled = !canEditTransition;
  if (inputs.transitionEnd) inputs.transitionEnd.disabled = !canEditTransition;
  if (inputs.transitionCurve) inputs.transitionCurve.disabled = !canEditTransition;
  if (inputs.transitionSelect) inputs.transitionSelect.disabled = !transitionOptionsList.length || !canEdit;
  if (inputs.transitionMuted) inputs.transitionMuted.disabled = !selectedTransition || !canEdit;
  const transitionCreate = $('#animation-nla-transition-create');
  const transitionUpdate = $('#animation-nla-transition-update');
  const transitionRemove = $('#animation-nla-transition-remove');
  if (transitionCreate) transitionCreate.disabled = !canCreateTransition;
  if (transitionUpdate) transitionUpdate.disabled = !selectedTransition || !canEdit;
  if (transitionRemove) transitionRemove.disabled = !selectedTransition || !canEdit;
  if (selectedTransition) {
    if (activeElement !== inputs.transitionStart) inputs.transitionStart.value = String(selectedTransition.startFrame);
    if (activeElement !== inputs.transitionEnd) inputs.transitionEnd.value = String(selectedTransition.endFrame);
    if (activeElement !== inputs.transitionCurve) inputs.transitionCurve.value = selectedTransition.curve;
    if (activeElement !== inputs.transitionMuted) inputs.transitionMuted.checked = selectedTransition.muted === true;
  } else {
    if (activeElement !== inputs.transitionStart) inputs.transitionStart.value = String(Math.max(1, Math.round(defaultOverlapStart)));
    if (activeElement !== inputs.transitionEnd) inputs.transitionEnd.value = String(Math.max(Math.round(defaultOverlapStart) + 1, Math.round(defaultOverlapEnd)));
    if (activeElement !== inputs.transitionCurve) inputs.transitionCurve.value = 'smooth';
    if (activeElement !== inputs.transitionMuted) inputs.transitionMuted.checked = false;
  }
  const influenceChannels = selected ? (ANIMATION_NLA_CHANNELS[selected.track.kind] || []) : [];
  if (!influenceChannels.includes(selectedAnimationNlaInfluenceChannel)) {
    selectedAnimationNlaInfluenceChannel = influenceChannels[0] || 'location.x';
  }
  if (inputs.influenceChannel) {
    const currentChannel = inputs.influenceChannel.value;
    const channelLabels = {
      'location.x': 'Location X', 'location.y': 'Location Y', 'location.z': 'Location Z',
      rotation: 'Rotation', 'scale.x': 'Scale X', 'scale.y': 'Scale Y', 'scale.z': 'Scale Z',
      'color.r': 'Base Color Red', 'color.g': 'Base Color Green', 'color.b': 'Base Color Blue',
      roughness: 'Roughness', metalness: 'Metalness', detailStrength: 'Detail Strength'
    };
    if (inputs.influenceChannel.options.length !== influenceChannels.length ||
        [...inputs.influenceChannel.options].some((option, index) => option.value !== influenceChannels[index])) {
      inputs.influenceChannel.replaceChildren();
      for (const channel of influenceChannels) {
        const option = document.createElement('option');
        option.value = channel;
        option.textContent = channelLabels[channel] || channel;
        inputs.influenceChannel.append(option);
      }
    }
    if (influenceChannels.includes(currentChannel) && document.activeElement === inputs.influenceChannel) {
      selectedAnimationNlaInfluenceChannel = currentChannel;
    }
    inputs.influenceChannel.value = selectedAnimationNlaInfluenceChannel;
  }
  const influenceFrame = selected
    ? (selected.track.metaStrip ? getAnimationNLAMetaStripSourceFrame(animationCurrentFrame, selected.track) : animationCurrentFrame)
    : null;
  const stripEndFrame = selected ? getAnimationNLAStripTimelineEndFrame(selected.strip) : null;
  const influenceFrameValid = Boolean(selected && Number.isInteger(influenceFrame) &&
    influenceFrame >= selected.strip.startFrame && influenceFrame <= stripEndFrame);
  const influenceKeys = selected?.strip.channelInfluenceCurves?.[selectedAnimationNlaInfluenceChannel] || [];
  const influenceKey = influenceKeys.find(key => key.frame === influenceFrame) || null;
  const influenceCanEdit = Boolean(canEdit && influenceFrameValid);
  for (const control of [inputs.influenceChannel, inputs.influenceValue, inputs.influenceInterpolation, $('#animation-nla-influence-key'), $('#animation-nla-influence-remove')]) {
    if (control) control.disabled = !canEdit || !selected || (control !== inputs.influenceChannel && !influenceFrameValid);
  }
  if (inputs.influenceFrame) inputs.influenceFrame.textContent = influenceFrameValid ? `Child timeline frame ${influenceFrame}` : 'Playhead is outside this strip';
  if (selected && inputs.influenceValue && document.activeElement !== inputs.influenceValue) {
    inputs.influenceValue.value = String(getAnimationNLAStripChannelCurveValue(influenceFrameValid ? influenceFrame : selected.strip.startFrame, selected.strip, selectedAnimationNlaInfluenceChannel));
  }
  if (selected && inputs.influenceInterpolation && document.activeElement !== inputs.influenceInterpolation) {
    inputs.influenceInterpolation.value = influenceKey?.interpolation || 'linear';
  }
  const influenceRemove = $('#animation-nla-influence-remove');
  if (influenceRemove) influenceRemove.disabled = !influenceCanEdit || !influenceKey;
  const influenceKeyButton = $('#animation-nla-influence-key');
  if (influenceKeyButton) {
    influenceKeyButton.disabled = !influenceCanEdit;
    influenceKeyButton.textContent = influenceKey ? 'Update Influence Key' : 'Insert Influence Key';
  }
  if (inputs.influenceStatus) {
    inputs.influenceStatus.textContent = selected
      ? `${influenceKeys.length}/${64} ${selectedAnimationNlaInfluenceChannel} influence keys · ${influenceKey ? 'key exists at playhead' : 'no key at playhead'} · unkeyed channels use strip influence.`
      : 'Select an NLA strip to edit per-channel influence.';
  }
  const status = $('#animation-nla-status');
  const laneCount = targets.reduce((sum, target) => sum + sceneDocument.getAnimationNLATracks(target).length, 0);
  const stripCount = entries.length;
  if (status) {
    const meta = selected?.track.metaStrip;
    const metaEnd = meta ? getAnimationNLAMetaStripTimelineEndFrame(selected.track) : null;
    status.textContent = selected
      ? `${laneCount} selected-target NLA track${laneCount === 1 ? '' : 's'} · ${stripCount} strip${stripCount === 1 ? '' : 's'} · ${selected.object.name || 'Target'} / ${selected.track.name} / ${selected.action?.name || 'Missing Action'} · ${selected.strip.blendMode.toUpperCase()} · ${selected.strip.influence * 100}% influence · fade ${selected.strip.blendInFrames}/${selected.strip.blendOutFrames}f ${selected.strip.blendCurve}${selected.strip.muted || selected.track.muted ? ' · muted' : ''}${meta ? ` · Meta “${meta.name}” ${meta.startFrame}–${metaEnd} @ ${meta.scale}×${meta.reverse ? ' reversed' : ''}${meta.muted ? ' · muted' : ''}` : ''}${selectedTransition ? ` · Crossfade ${selectedTransition.startFrame}–${selectedTransition.endFrame} (${selectedTransition.curve})${selectedTransition.muted ? ' · muted' : ''}` : ` · ${transitionOptionsList.length} transition${transitionOptionsList.length === 1 ? '' : 's'}`}.`
      : `${laneCount} selected-target NLA track${laneCount === 1 ? '' : 's'} · ${stripCount} strips. Add a library Action as a non-destructive strip; NLA data is stored separately from keyframe tracks.`;
  }
  if (select) select.disabled = !entries.length || blocked;
  if ($('#animation-graph-source')?.value === 'nla') refreshAnimationGraphEditor();
}

function refreshAnimationActionsUI() {
  const select = $('#animation-action-select');
  if (!select) return;
  const actions = sceneDocument.getAnimationActions();
  if (!actions.some(action => action.id === selectedAnimationActionId)) selectedAnimationActionId = actions[0]?.id || null;
  const activeElement = document.activeElement;
  select.replaceChildren();
  if (!actions.length) {
    const option = document.createElement('option');
    option.value = '';
    option.textContent = 'No named Actions yet';
    select.append(option);
  } else {
    for (const action of actions) {
      const option = document.createElement('option');
      option.value = action.id;
      option.textContent = `${action.name} · ${action.kind === 'material' ? 'Material' : 'Transform'} · ${action.keyframes.length} keys`;
      select.append(option);
    }
  }
  select.value = selectedAnimationActionId || '';
  const selectedAction = actions.find(action => action.id === selectedAnimationActionId) || null;
  const nameInput = $('#animation-action-name');
  if (nameInput && activeElement !== nameInput && selectedAction) nameInput.value = selectedAction.name;
  const track = getSelectedAnimationGraphTrack();
  const groupStats = getAnimationGraphGroupSelectionStats();
  const blocked = sceneDocument.mode !== 'object' || animationPlaybackActive || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  const sourceKind = track?.object ? sceneDocument.getAnimationTargetKind(track.object) : null;
  const sourceEditable = sourceKind !== 'mesh' || (isObjectHierarchyVisible(track.object) && track.object.userData?.selectionLocked !== true);
  const canCreate = Boolean(track && track.keyframes.length && sourceEditable && !groupStats.multiTrack && !blocked);
  const destinations = sceneDocument.getSelectedAnimationTargets();
  const actionSlot = selectedAction?.kind === 'material' ? activeMaterialSlotIndex : null;
  const tracksAvailable = selectedAction && sceneDocument.getAnimationTrackCount() + destinations.length <= 256;
  let canApply = Boolean(selectedAction && destinations.length && tracksAvailable && !blocked);
  if (canApply) {
    canApply = destinations.every(destination => {
      const destinationKind = sceneDocument.getAnimationTargetKind(destination);
      if (!destinationKind) return false;
      if (destinationKind === 'mesh' && (!isObjectHierarchyVisible(destination) || destination.userData?.selectionLocked === true)) return false;
      if (selectedAction.kind === 'transform') return sceneDocument.getTransformKeyframes(destination).length === 0;
      if (destinationKind !== 'mesh' || !Number.isInteger(actionSlot) || actionSlot < 0) return false;
      const capabilities = sceneDocument.getMaterialCapabilities(destination, actionSlot);
      return actionSlot < capabilities.slots && capabilities.color && capabilities.pbr
        && !sceneDocument.getMaterialAnimationTracks(destination).some(trackItem => trackItem.slotIndex === actionSlot);
    });
  }
  $('#animation-action-create').disabled = !canCreate;
  $('#animation-action-apply').disabled = !canApply;
  $('#animation-action-rename').disabled = !selectedAction || blocked;
  $('#animation-action-duplicate').disabled = !selectedAction || blocked || actions.length >= 64;
  $('#animation-action-delete').disabled = !selectedAction || blocked;
  const status = $('#animation-action-status');
  if (status) {
    if (!actions.length) {
      status.textContent = track && !groupStats.multiTrack
        ? `Ready to capture ${track.name} · ${track.label} as a reusable Action.`
        : 'Select one animated Dope Sheet track to create a reusable named Action.';
    } else if (selectedAction) {
      const first = selectedAction.keyframes[0].frame;
      const last = selectedAction.keyframes.at(-1).frame;
      status.textContent = `${actions.length}/64 Actions · ${selectedAction.kind === 'material' ? 'Material slot' : 'Transform'} · ${selectedAction.keyframes.length} keys · frames ${first}–${last} · source ${selectedAction.sourceLabel}. Assign creates independent copies on all ${destinations.length} selected compatible targets; it never overwrites existing keys.`;
    } else {
      status.textContent = `${actions.length}/64 named Actions stored in this scene.`;
    }
  }
  const applyButton = $('#animation-action-apply');
  if (applyButton) applyButton.title = selectedAction?.kind === 'material'
    ? `Assign this Material Action to ${destinations.length} selected mesh target(s), slot ${actionSlot + 1}`
    : `Assign this Transform Action to ${destinations.length} selected target(s)`;

  const playback = track ? sceneDocument.getAnimationActionPlayback(track.object, { slotIndex: track.slotIndex }) : null;
  const playbackEnabled = $('#animation-action-playback-enabled');
  const playbackSpeed = $('#animation-action-playback-speed');
  const playbackOffset = $('#animation-action-playback-offset');
  const playbackLoop = $('#animation-action-playback-loop');
  const playbackApply = $('#animation-action-playback-apply');
  const playbackStatus = $('#animation-action-playback-status');
  const canEditPlayback = Boolean(playback && !blocked);
  for (const control of [playbackEnabled, playbackSpeed, playbackOffset, playbackLoop, playbackApply]) {
    if (control) control.disabled = !canEditPlayback;
  }
  if (playback) {
    if (playbackEnabled && activeElement !== playbackEnabled) playbackEnabled.checked = playback.enabled;
    if (playbackSpeed && activeElement !== playbackSpeed) playbackSpeed.value = String(playback.speed);
    if (playbackOffset && activeElement !== playbackOffset) playbackOffset.value = String(playback.offsetFrames);
    if (playbackLoop && activeElement !== playbackLoop) playbackLoop.checked = playback.loop;
    if (playbackStatus) {
      const sourceAction = actions.find(action => action.id === playback.actionId);
      playbackStatus.textContent = `Assigned ${sourceAction ? `“${sourceAction.name}”` : 'a deleted Action asset'} · ${playback.enabled ? 'enabled' : 'muted'} · ${playback.speed}× · offset ${playback.offsetFrames >= 0 ? '+' : ''}${playback.offsetFrames} frames · ${playback.loop ? 'looping locally' : 'clamped to endpoints'}.`;
    }
  } else if (playbackStatus) {
    playbackStatus.textContent = track
      ? 'The selected track is not an assigned Action instance. Assign a library Action to create independent playback settings.'
      : 'Select an assigned Action track in the Dope Sheet or Graph Editor to configure its independent playback.';
  }
  refreshAnimationNlaUI();
}

function calculateAnimationMotionPaths() {
  if (animationPlaybackActive) pauseAnimationPlayback();
  const targets = sceneDocument.getSelectedAnimationTargets();
  if (!targets.length) {
    notify('Select one or more animated mesh objects, a camera or a light before calculating Motion Paths.', 'error');
    return false;
  }
  if (targets.length > ANIMATION_MOTION_PATH_LIMITS.maxTargets) {
    notify(`Motion Paths are limited to ${ANIMATION_MOTION_PATH_LIMITS.maxTargets} selected targets at a time.`, 'error');
    return false;
  }
  const timeline = sceneDocument.getAnimationSettings();
  const sampleStep = Number($('#animation-motion-path-step')?.value ?? 4);
  const paths = [];
  const skipped = [];
  let totalSamples = 0;
  for (const object of targets) {
    const result = sceneDocument.getAnimationMotionPathSamples(object, {
      startFrame: timeline.startFrame,
      endFrame: timeline.endFrame,
      sampleStep
    });
    if (!result.ok) {
      skipped.push(`${object.name || 'Target'}: ${result.reason}`);
      continue;
    }
    if (totalSamples + result.sampleCount > ANIMATION_MOTION_PATH_LIMITS.maxSamplesTotal) {
      skipped.push(`${object.name || 'Target'}: the ${ANIMATION_MOTION_PATH_LIMITS.maxSamplesTotal}-point scene preview budget was reached`);
      continue;
    }
    totalSamples += result.sampleCount;
    paths.push({ uuid: object.uuid, name: object.name || sceneDocument.getAnimationTargetKind(object), points: result.points });
  }
  const count = viewport.setAnimationMotionPaths(paths);
  const status = $('#animation-motion-path-status');
  if (!count) {
    animationMotionPathStatus = skipped[0] || 'No selected target has a Transform animation path to display.';
    if (status) status.textContent = animationMotionPathStatus;
    notify(animationMotionPathStatus, 'error');
    return false;
  }
  animationMotionPathStatus = `${count} Motion Path${count === 1 ? '' : 's'} · ${totalSamples} sampled positions · frames ${timeline.startFrame}–${timeline.endFrame}. Recalculate after changing keys, Actions, NLA or parenting.`;
  if (skipped.length) animationMotionPathStatus += ` Skipped ${skipped.length}: ${skipped.slice(0, 2).join(' · ')}`;
  if (status) status.textContent = animationMotionPathStatus;
  const clear = $('#animation-motion-path-clear');
  if (clear) clear.disabled = false;
  return true;
}

function clearAnimationMotionPaths() {
  viewport.clearAnimationMotionPaths();
  animationMotionPathStatus = 'Motion Paths cleared. They are temporary viewport guides and are not saved with the scene.';
  const status = $('#animation-motion-path-status');
  if (status) status.textContent = animationMotionPathStatus;
  const clear = $('#animation-motion-path-clear');
  if (clear) clear.disabled = true;
}

function refreshAnimationTimelineUI() {
  const settings = sceneDocument.getAnimationSettings();
  const interactionBlocked = sceneDocument.mode !== 'object' || Boolean(viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive);
  const slider = $('#animation-frame');
  if (slider) {
    slider.min = String(settings.startFrame);
    slider.max = String(settings.endFrame);
    slider.value = String(Math.max(settings.startFrame, Math.min(settings.endFrame, Math.round(animationCurrentFrame))));
  }
  const fps = $('#animation-fps');
  if (fps && document.activeElement !== fps) fps.value = String(settings.fps);
  const end = $('#animation-end-frame');
  if (end && document.activeElement !== end) end.value = String(settings.endFrame);
  const autoKey = $('#animation-auto-key');
  if (autoKey) {
    if (document.activeElement !== autoKey) autoKey.checked = settings.autoKey === true;
    autoKey.disabled = interactionBlocked || animationPlaybackActive;
    autoKey.setAttribute('aria-checked', String(settings.autoKey === true));
  }
  const targets = sceneDocument.getSelectedAnimationTargets();
  const keyframesByFrame = new Map();
  let trackCount = 0;
  for (const object of targets) {
    const keys = sceneDocument.getTransformKeyframes(object);
    if (keys.length) trackCount++;
    for (const keyframe of keys) keyframesByFrame.set(keyframe.frame, (keyframesByFrame.get(keyframe.frame) || 0) + 1);
  }
  const materialMesh = sceneDocument.activeSelectionKind === 'mesh' ? sceneDocument.activeObject : null;
  const materialTracks = materialMesh && sceneDocument.objects.includes(materialMesh)
    ? sceneDocument.getMaterialAnimationTracks(materialMesh) : [];
  const selectedMaterialTrack = materialTracks.find(track => track.slotIndex === activeMaterialSlotIndex) || null;
  if (selectedMaterialTrack) {
    trackCount++;
    for (const keyframe of selectedMaterialTrack.keyframes) {
      keyframesByFrame.set(keyframe.frame, (keyframesByFrame.get(keyframe.frame) || 0) + 1);
    }
  }
  const activeArmature = sceneDocument.getArmature(sceneDocument.activeArmatureId);
  const activeBone = activeArmature?.bones.find(item => item.id === sceneDocument.activeArmatureBoneId) || null;
  const selectedBoneKeys = activeBone?.keyframes || [];
  if (selectedBoneKeys.length) {
    trackCount++;
    for (const keyframe of selectedBoneKeys) keyframesByFrame.set(keyframe.frame, (keyframesByFrame.get(keyframe.frame) || 0) + 1);
  }
  const strip = $('#animation-keyframe-strip');
  if (strip) {
    strip.replaceChildren();
    for (const [frame, count] of [...keyframesByFrame.entries()].sort((a, b) => a[0] - b[0])) {
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'animation-key-marker';
      marker.disabled = interactionBlocked;
      marker.dataset.frame = String(frame);
      marker.style.left = `${((frame - settings.startFrame) / Math.max(1, settings.endFrame - settings.startFrame)) * 100}%`;
      marker.title = `Go to frame ${frame} · ${count} selected track${count === 1 ? '' : 's'}`;
      marker.setAttribute('aria-label', `Go to keyframe ${frame}`);
      marker.setAttribute('aria-current', String(frame === Math.round(animationCurrentFrame)));
      strip.append(marker);
    }
  }
  const statusLine = $('#animation-track-status');
  if (statusLine) {
    const names = targets.slice(0, 2).map(object => object.name || 'Scene object');
    const targetLabel = targets.length > 2 ? `${names.join(', ')} + ${targets.length - 2} more` : names.join(', ');
    const markerCount = keyframesByFrame.size;
    const targetKinds = new Set(targets.map(object => sceneDocument.getAnimationTargetKind(object)));
    const kindLabel = targetKinds.size === 1
      ? ({ mesh: 'mesh object', camera: 'camera', light: 'light' }[targetKinds.values().next().value] || 'scene object')
      : 'scene object';
    const materialLabel = selectedMaterialTrack
      ? ` · ${sceneDocument.getMaterialSlotLabels(materialMesh)[activeMaterialSlotIndex] || `Slot ${activeMaterialSlotIndex + 1}`} material slot` : '';
    const boneLabel = selectedBoneKeys.length ? ` · ${activeArmature?.name || 'Armature'} / ${activeBone?.name || 'Bone'} · ${selectedBoneKeys.length} bone keys` : '';
    statusLine.textContent = targets.length || selectedMaterialTrack || selectedBoneKeys.length
      ? `${targets.length ? `${targets.length} selected ${kindLabel}${targets.length === 1 ? '' : 's'}` : selectedMaterialTrack ? 'Material animation' : 'Bone animation'} · ${trackCount} keyed track${trackCount === 1 ? '' : 's'}${targetLabel ? ` · ${targetLabel}` : ''}${materialLabel}${boneLabel}`
      : 'Select mesh objects, a scene camera or a light to create transform keys, select a mesh material slot to key PBR appearance, or insert keys for the active armature bone.';
    statusLine.dataset.keyCount = String(markerCount);
  }
  const insertButton = $('#animation-keyframe-insert');
  if (insertButton) insertButton.disabled = !targets.length || interactionBlocked || animationPlaybackActive;
  const removeButton = $('#animation-keyframe-remove');
  if (removeButton) removeButton.disabled = !targets.length || interactionBlocked || animationPlaybackActive || !sceneDocument.hasSelectedTransformKeyframe(Math.round(animationCurrentFrame));
  const motionPathButton = $('#animation-motion-path-calculate');
  if (motionPathButton) motionPathButton.disabled = !targets.length || targets.length > ANIMATION_MOTION_PATH_LIMITS.maxTargets || interactionBlocked || animationPlaybackActive;
  const motionPathClear = $('#animation-motion-path-clear');
  if (motionPathClear) motionPathClear.disabled = !viewport.animationMotionPathGroup;
  const motionPathStatus = $('#animation-motion-path-status');
  if (motionPathStatus && !viewport.animationMotionPathGroup) motionPathStatus.textContent = animationMotionPathStatus;
  const bakeButton = $('#animation-bake-transform');
  if (bakeButton) bakeButton.disabled = !targets.length || targets.length > ANIMATION_BAKE_LIMITS.maxTargets || interactionBlocked || animationPlaybackActive;
  const animatedExportButton = $('#animation-export-animated');
  if (animatedExportButton) animatedExportButton.disabled = interactionBlocked || animationPlaybackActive;
  const animatedExportFormat = $('#animation-export-format');
  if (animatedExportFormat) animatedExportFormat.disabled = interactionBlocked || animationPlaybackActive;
  const bakeStep = $('#animation-bake-step');
  if (bakeStep) bakeStep.disabled = interactionBlocked || animationPlaybackActive;
  const materialKeyInsert = $('#material-animation-key-insert');
  const materialKeyRemove = $('#material-animation-key-remove');
  const materialCapabilities = materialMesh && sceneDocument.objects.includes(materialMesh)
    ? sceneDocument.getMaterialCapabilities(materialMesh, activeMaterialSlotIndex) : { color: false, pbr: false };
  const materialKeyEnabled = Boolean(materialMesh && sceneDocument.objects.includes(materialMesh) && sceneDocument.activeSelectionKind === 'mesh' && materialCapabilities.color && materialCapabilities.pbr);
  const materialBakeButton = $('#animation-bake-material');
  const materialBakeTargets = targets.filter(object => sceneDocument.objects.includes(object));
  const materialBakeSelectionValid = materialBakeTargets.length > 0 && materialBakeTargets.length <= ANIMATION_BAKE_LIMITS.maxTargets &&
    materialBakeTargets.every(object => {
      const capabilities = sceneDocument.getMaterialCapabilities(object, activeMaterialSlotIndex);
      return activeMaterialSlotIndex < capabilities.slots && capabilities.color && capabilities.pbr;
    });
  if (materialBakeButton) materialBakeButton.disabled = !materialKeyEnabled || !materialBakeSelectionValid || interactionBlocked || animationPlaybackActive;
  if (materialKeyInsert) materialKeyInsert.disabled = !materialKeyEnabled || interactionBlocked || animationPlaybackActive;
  if (materialKeyRemove) materialKeyRemove.disabled = !materialKeyEnabled || interactionBlocked || animationPlaybackActive || !sceneDocument.hasSelectedMaterialKeyframe(Math.round(animationCurrentFrame), activeMaterialSlotIndex);
  const materialStatus = $('#material-animation-status');
  if (materialStatus) {
    const keyCount = selectedMaterialTrack?.keyframes.length || 0;
    materialStatus.textContent = materialKeyEnabled
      ? `${sceneDocument.getMaterialSlotLabels(materialMesh)[activeMaterialSlotIndex] || `Slot ${activeMaterialSlotIndex + 1}`} · ${keyCount} material key${keyCount === 1 ? '' : 's'} · ${settings.autoKey ? 'Auto Key records supported committed changes.' : 'Explicit keys only; Auto Key is off.'}`
      : 'Select a mesh with a Base Color / Roughness / Metalness material slot in Object Mode to key its PBR appearance.';
  }
  const hasAnyTracks = sceneDocument.hasAnyAnimationTracks();
  const playButton = $('#animation-play-toggle');
  if (playButton) playButton.disabled = !hasAnyTracks || interactionBlocked;
  for (const id of ['animation-fps', 'animation-end-frame', 'animation-frame', 'animation-first-frame', 'animation-previous-frame', 'animation-next-frame', 'animation-last-frame']) {
    const control = $(`#${id}`);
    if (control) control.disabled = interactionBlocked || animationPlaybackActive && id !== 'animation-play-toggle';
  }
  syncAnimationPlayheadUI();
  refreshAnimationDopeSheet();
  refreshAnimationActionsUI();
}

function setAnimationFrame(frame) {
  if (sceneDocument.mode !== 'object' || viewport?.renderCaptureActive) return false;
  const settings = sceneDocument.getAnimationSettings();
  const next = Number(frame);
  if (!Number.isFinite(next)) return false;
  animationCurrentFrame = Math.max(settings.startFrame, Math.min(settings.endFrame, next));
  sceneDocument.applyTransformAnimation(animationCurrentFrame);
  refreshArmatureBoneAnimationUI();
  refreshAnimatedMaterialControls();
  viewport?.invalidateSelectionOutlines?.();
  syncAnimationPlayheadUI();
  return true;
}

function pauseAnimationPlayback() {
  if (!animationPlaybackActive && !animationPlaybackRaf) return false;
  animationPlaybackActive = false;
  if (animationPlaybackRaf) window.cancelAnimationFrame(animationPlaybackRaf);
  animationPlaybackRaf = 0;
  animationPlaybackTimestamp = 0;
  refreshAnimationTimelineUI();
  refreshArmatureBoneAnimationUI();
  return true;
}

function startAnimationPlayback() {
  if (sceneDocument.mode !== 'object' || viewport.renderCaptureActive || modifierStack.busy || modalTransform.active || viewport.modalOperationActive) { notify('Finish the active operation and return to Object Mode before playing the animation.', 'error'); return false; }
  const settings = sceneDocument.getAnimationSettings();
  if (!sceneDocument.hasAnyAnimationTracks()) {
    notify('Insert at least one transform, material or bone pose keyframe before playback.', 'error');
    return false;
  }
  if (animationCurrentFrame >= settings.endFrame) setAnimationFrame(settings.startFrame);
  animationPlaybackActive = true;
  animationPlaybackTimestamp = 0;
  refreshArmatureBoneAnimationUI();
  const tick = timestamp => {
    if (!animationPlaybackActive) return;
    if (!animationPlaybackTimestamp) animationPlaybackTimestamp = timestamp;
    const elapsed = Math.max(0, Math.min(100, timestamp - animationPlaybackTimestamp));
    animationPlaybackTimestamp = timestamp;
    const duration = Math.max(1, settings.endFrame - settings.startFrame);
    const advanced = animationCurrentFrame + elapsed * settings.fps / 1000;
    const next = advanced > settings.endFrame
      ? settings.startFrame + ((advanced - settings.startFrame) % duration)
      : advanced;
    setAnimationFrame(next);
    animationPlaybackRaf = window.requestAnimationFrame(tick);
  };
  refreshAnimationTimelineUI();
  animationPlaybackRaf = window.requestAnimationFrame(tick);
  return true;
}

async function run(name, payload = {}) {
  if (modifierStack.busy && !name.startsWith('view.')) {
    status('Modifier evaluation is running. Cancel or wait before editing the scene.');
    return false;
  }
  try { return await commandBus.dispatch(name, { ...payload, document: sceneDocument }); }
  catch (error) {
    if (error?.name === 'AbortError') { status('Modifier evaluation cancelled · previous result kept'); return false; }
    console.error(`[Bl3nd command: ${name}]`, error);
    notify(error?.message || String(error), 'error');
    status(`Command failed · ${error?.message || name}`);
    return false;
  }
}

function sculptSurfaceSample(event, session) {
  const mesh = session.mesh;
  const preview = mesh.geometry;
  // Always sample against the immutable source cage, never its last preview.
  mesh.geometry = session.sourceGeometry;
  let hit = null;
  try { hit = viewport.raycastMeshAt(event.clientX, event.clientY, mesh); }
  finally { mesh.geometry = preview || session.sourceGeometry; }
  if (!hit?.face || !hit.point) return null;
  const normal = hit.face.normal.clone().applyMatrix3(new THREE.Matrix3().getNormalMatrix(session.matrixWorld)).normalize();
  if (!Number.isFinite(normal.lengthSq()) || normal.lengthSq() < 1e-10) return null;
  return { point: hit.point.toArray(), normal: normal.toArray() };
}

function sculptSymmetryPlanes(matrixWorld) {
  const point = new THREE.Vector3().setFromMatrixPosition(matrixWorld).toArray();
  const normalMatrix = new THREE.Matrix3().getNormalMatrix(matrixWorld);
  const axisNormal = axis => new THREE.Vector3(axis === 'x' ? 1 : 0, axis === 'y' ? 1 : 0, axis === 'z' ? 1 : 0)
    .applyMatrix3(normalMatrix).normalize().toArray();
  return {
    x: { point, normal: axisNormal('x') },
    y: { point, normal: axisNormal('y') },
    z: { point, normal: axisNormal('z') }
  };
}

function sculptBrushLabel(brush = sculptSettings.brush) {
  return ({ draw: 'Draw', smooth: 'Smooth', inflate: 'Inflate', flatten: 'Flatten', pinch: 'Pinch', grab: 'Grab' })[brush] || 'Draw';
}

function syncSculptCancelUI() {
  const visible = Boolean(sculptModeEnabled && (sculptSession || activeSculptRemeshJob));
  for (const selector of ['#sculpt-stroke-cancel', '#mobile-sculpt-cancel']) {
    const button = $(selector);
    if (!button) continue;
    button.hidden = !visible;
    button.disabled = !visible;
  }
}

function syncSculptRemeshUI() {
  const running = Boolean(activeSculptRemeshJob);
  const button = $('#sculpt-voxel-remesh');
  const cancel = $('#sculpt-voxel-remesh-cancel');
  if (button) button.disabled = running;
  if (cancel) cancel.hidden = !running;
  const resolution = $('#sculpt-voxel-resolution');
  const dynamicTopology = $('#sculpt-dynamic-topology');
  if (resolution) resolution.disabled = running;
  if (dynamicTopology) dynamicTopology.disabled = running;
  const readout = $('#sculpt-voxel-resolution-value');
  if (resolution && readout && document.activeElement !== resolution) readout.textContent = resolution.value;
  syncSculptCancelUI();
}

function cancelSculptRemesh() {
  const job = activeSculptRemeshJob;
  if (!job) return false;
  activeSculptRemeshJob = null;
  job.cancel();
  syncSculptRemeshUI();
  return true;
}

function runSculptRemeshWorker(payload) {
  if (typeof Worker !== 'function') return import('./sculpt/VoxelRemesh.js').then(module => module.voxelRemesh(payload));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./workers/sculpt-remesh.worker.js', import.meta.url), { type: 'module' });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      if (activeSculptRemeshJob?.worker === worker) activeSculptRemeshJob = null;
      syncSculptRemeshUI();
      callback(value);
    };
    activeSculptRemeshJob = {
      worker,
      cancel: () => finish(reject, new DOMException('Voxel Remesh cancelled. The source mesh was kept.', 'AbortError'))
    };
    syncSculptRemeshUI();
    worker.onmessage = event => {
      const message = event.data || {};
      if (message.error) finish(reject, new Error(message.error));
      else finish(resolve, message.result);
    };
    worker.onerror = event => finish(reject, new Error(event.message || 'Voxel Remesh worker failed. The source mesh was kept.'));
    worker.postMessage({ id: 1, payload });
  });
}

function runSculptTopologyWorker(payload) {
  if (typeof Worker !== 'function') return Promise.resolve(refineLocalizedTopology({ ...payload, allowEdgeCollapse: false }));
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('./workers/sculpt-topology.worker.js', import.meta.url), { type: 'module' });
    let settled = false;
    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      if (activeSculptRemeshJob?.worker === worker) activeSculptRemeshJob = null;
      syncSculptRemeshUI();
      callback(value);
    };
    activeSculptRemeshJob = {
      worker,
      cancel: () => finish(reject, new DOMException('Localized detail cancelled. The source mesh was kept.', 'AbortError'))
    };
    syncSculptRemeshUI();
    worker.onmessage = event => {
      const message = event.data || {};
      if (message.error) finish(reject, new Error(message.error));
      else finish(resolve, message.result);
    };
    worker.onerror = event => finish(reject, new Error(event.message || 'Localized detail worker failed. The source mesh was kept.'));
    worker.postMessage({ id: 2, payload });
  });
}

function buildSculptCandidate(session) {
  const source = session.sourceHem;
  const worldPositions = source.positions.map(position => new THREE.Vector3(...position).applyMatrix4(session.matrixWorld).toArray());
  const result = applySculptStroke({
    positions: worldPositions, faces: source.faces, samples: session.samples,
    settings: session.settings, symmetryPlanes: session.symmetryPlanes
  });
  if (!result.changed) return { result, previewHem: null, previewGeometry: null };
  const localPositions = result.positions.map(position => new THREE.Vector3(...position).applyMatrix4(session.inverseWorld).toArray());
  const previewHem = new HalfEdgeMesh(localPositions, source.faces);
  previewHem.selectionMode = source.selectionMode;
  previewHem.vertexSelection = new Set(source.vertexSelection);
  previewHem.edgeSelection = new Set(source.edgeSelection);
  previewHem.faceSelection = new Set(source.faceSelection);
  return { result, previewHem, previewGeometry: sceneDocument.geometryFromHem(previewHem) };
}

function buildLocalizedTopologyPreviewPayload(session) {
  const result = session?.previewResult;
  const previewHem = session?.previewHem;
  if (!result?.changed || !previewHem || !session.settings.localizedDetail) return null;
  const triangles = [], triangleFaceIds = [];
  for (let faceId = 0; faceId < previewHem.faces.length; faceId++) {
    const faceTriangles = previewHem.triangulateFace(faceId);
    if (!faceTriangles.length) return null;
    for (const triangle of faceTriangles) {
      triangles.push(triangle);
      triangleFaceIds.push(faceId);
    }
  }
  if (!triangles.length) return null;
  return {
    positions: result.positions,
    faces: session.sourceHem.faces,
    triangles,
    triangleFaceIds,
    samples: session.samples.map(sample => ({ point: [...sample.point], normal: [...sample.normal] })),
    radius: session.settings.radius,
    symmetry: { ...session.settings.symmetry },
    symmetryPlanes: session.symmetryPlanes
  };
}

function createSculptTopologyPreviewRequest(payload) {
  if (typeof Worker !== 'function') return { promise: Promise.resolve(null), cancel() {} };
  const worker = new Worker(new URL('./workers/sculpt-topology.worker.js', import.meta.url), { type: 'module' });
  let settled = false;
  let resolvePromise, rejectPromise;
  const promise = new Promise((resolve, reject) => { resolvePromise = resolve; rejectPromise = reject; });
  const finish = (callback, value) => {
    if (settled) return;
    settled = true;
    worker.terminate();
    callback(value);
  };
  worker.onmessage = event => {
    const message = event.data || {};
    if (message.error) finish(rejectPromise, new Error(message.error));
    else finish(resolvePromise, message.result);
  };
  worker.onerror = event => finish(rejectPromise, new Error(event.message || 'Localized detail preview worker failed.'));
  try {
    worker.postMessage({ id: 3, payload });
  } catch (error) {
    finish(rejectPromise, error);
  }
  return {
    promise,
    cancel: () => finish(rejectPromise, new DOMException('Localized detail preview superseded.', 'AbortError'))
  };
}

function applyLocalizedTopologyPreview(result, session) {
  if (sculptSession !== session || !session.settings.localizedDetail || !result?.changed) return false;
  try {
    const localPositions = result.positions.map(position => new THREE.Vector3(...position).applyMatrix4(session.inverseWorld).toArray());
    const candidate = new HalfEdgeMesh(localPositions, result.faces);
    const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
    if (!report.valid) return false;
    const geometry = sceneDocument.geometryFromHem(candidate);
    const previousPreview = session.previewGeometry;
    session.mesh.geometry = geometry;
    session.previewGeometry = geometry;
    session.topologyPreviewVisible = true;
    if (previousPreview && previousPreview !== geometry) previousPreview.dispose?.();
    status('Local Detail preview · move to continue · release to apply');
    return true;
  } catch {
    return false;
  }
}

function scheduleLocalizedTopologyPreview(session) {
  if (!session?.settings.localizedDetail || typeof Worker !== 'function') return false;
  if (!sculptTopologyPreviewScheduler) {
    sculptTopologyPreviewScheduler = new LocalizedTopologyPreviewScheduler({
      delayMs: 180,
      run: value => createSculptTopologyPreviewRequest(value),
      onResult: (result, context) => applyLocalizedTopologyPreview(result, context?.session)
    });
  }
  // Build the triangulated payload only when the bounded cadence starts, so
  // rapid pointer samples coalesce before doing extra main-thread work.
  sculptTopologyPreviewScheduler.schedule(() => buildLocalizedTopologyPreviewPayload(session), { session });
  return true;
}

function restoreSculptPreview(session) {
  if (!session) return;
  sculptTopologyPreviewScheduler?.cancel();
  const mesh = session.mesh;
  if (mesh) {
    mesh.geometry = session.sourceGeometry;
    session.previewGeometry?.dispose?.();
    session.previewGeometry = null;
    session.previewHem = null;
    session.previewResult = null;
  }
}

function updateSculptPreview() {
  const session = sculptSession;
  if (!session) return false;
  try {
    const { result, previewHem, previewGeometry } = buildSculptCandidate(session);
    const previousPreview = session.previewGeometry;
    session.previewResult = result;
    session.previewHem = previewHem;
    session.mesh.geometry = previewGeometry || session.sourceGeometry;
    session.previewGeometry = previewGeometry;
    session.topologyPreviewVisible = false;
    if (previousPreview && previousPreview !== previewGeometry) previousPreview.dispose?.();
    return result.changed;
  } catch (error) {
    cancelSculptStroke();
    notify(`Sculpt preview stopped safely: ${error?.message || String(error)}`, 'error');
    return false;
  }
}

function beginSculptStroke(event) {
  if (!sculptModeEnabled || sceneDocument.mode !== 'object') return false;
  if (activeSculptRemeshJob) { status('Sculpt topology job is running · cancel it before starting another stroke'); return false; }
  if (modifierStack.busy || modifierStack.isPreviewing || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
    notify('Finish the current modeling operation before sculpting.', 'error');
    return false;
  }
  const mesh = sceneDocument.activeObject;
  if (!mesh?.userData?.hem || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) {
    notify('Select an unlocked, visible mesh before sculpting.', 'error');
    return false;
  }
  if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
    notify('Disable active modifiers before sculpting the editable base mesh.', 'error');
    return false;
  }
  mesh.updateWorldMatrix(true, false);
  const sample = sculptSurfaceSample(event, { mesh, sourceGeometry: mesh.geometry, matrixWorld: mesh.matrixWorld });
  if (!sample) {
    notify('Start the stroke directly on the active mesh.', 'error');
    return false;
  }
  const matrixWorld = mesh.matrixWorld.clone();
  sculptSession = {
    mesh,
    sourceHem: mesh.userData.hem,
    sourceGeometry: mesh.geometry,
    previewGeometry: null,
    matrixWorld,
    inverseWorld: matrixWorld.clone().invert(),
    symmetryPlanes: sculptSymmetryPlanes(matrixWorld),
    samples: [sample],
    settings: {
      ...sculptSettings,
      symmetry: { ...sculptSettings.symmetry },
      localizedDetail: Boolean($('#sculpt-dynamic-topology')?.checked)
    }
  };
  updateSculptPreview();
  if (!sculptSession) return false;
  syncSculptCancelUI();
  scheduleLocalizedTopologyPreview(sculptSession);
  status(`${sculptBrushLabel()} preview · release to apply · Cancel or Esc to discard`);
  return true;
}

function moveSculptStroke(event) {
  const session = sculptSession;
  if (!session || event.pointerId !== viewport.sculptPointerId) return false;
  const sample = sculptSurfaceSample(event, session);
  if (!sample) return false;
  const previous = session.samples.at(-1);
  const spacing = Math.max(0.015, session.settings.radius * 0.06);
  if (Math.hypot(sample.point[0] - previous.point[0], sample.point[1] - previous.point[1], sample.point[2] - previous.point[2]) < spacing) return false;
  session.samples.push(sample);
  if (session.samples.length > 96) session.samples = session.samples.filter((_, index) => index % 2 === 0).concat(session.samples.at(-1));
  updateSculptPreview();
  scheduleLocalizedTopologyPreview(session);
  return true;
}

function cancelSculptStroke() {
  const session = sculptSession;
  if (!session) return false;
  sculptSession = null;
  restoreSculptPreview(session);
  syncSculptCancelUI();
  status('Sculpt stroke cancelled · source kept');
  return true;
}

function cancelSculptOperation() {
  const cancelledStroke = cancelSculptStroke();
  const cancelledWorker = activeSculptRemeshJob ? cancelSculptRemesh() : false;
  const cancelled = cancelledStroke || cancelledWorker;
  syncSculptCancelUI();
  if (cancelled) status('Sculpt cancelled · uncommitted changes discarded');
  return cancelled;
}

async function finishSculptStroke() {
  const session = sculptSession;
  if (!session) return false;
  sculptSession = null;
  restoreSculptPreview(session);
  syncSculptCancelUI();
  if (!session.samples.length) return false;
  return run('sculpt.stroke', { mesh: session.mesh, samples: session.samples, settings: session.settings, symmetryPlanes: session.symmetryPlanes });
}

function groundPaintBounds(mesh) {
  const positions = mesh?.userData?.hem?.positions;
  if (!Array.isArray(positions) || positions.length < 3) return null;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const position of positions) {
    const x = Number(position?.[0]), y = Number(position?.[1]);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (maxX - minX <= 1e-6 || maxY - minY <= 1e-6) return null;
  return { minX, maxX, minY, maxY, spanX: maxX - minX, spanY: maxY - minY };
}

function groundPaintSurfaceSample(event, session) {
  const hit = sculptSurfaceSample(event, session);
  if (!hit?.point) return null;
  const local = new THREE.Vector3(...hit.point).applyMatrix4(session.inverseWorld);
  const { minX, minY, spanX, spanY } = session.bounds;
  const u = (local.x - minX) / spanX;
  const v = (local.y - minY) / spanY;
  if (!Number.isFinite(u) || !Number.isFinite(v) || u < -1e-4 || u > 1.0001 || v < -1e-4 || v > 1.0001) return null;
  return { u: Math.max(0, Math.min(1, u)), v: Math.max(0, Math.min(1, v)), localPoint: local };
}

function beginGroundPaintStroke(event) {
  if (!groundPaintModeEnabled || sceneDocument.mode !== 'object') return false;
  if (modifierStack.busy || modifierStack.isPreviewing || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || sculptModeEnabled) {
    notify('Finish the current operation before painting Ground.', 'error');
    return false;
  }
  const mesh = sceneDocument.activeObject;
  const layerSettings = mesh && normalizeGroundSurfaceLayerSettings(
    mesh.userData?.bl3ndGroundSurfaceLayerProfile, mesh.userData?.bl3ndGroundSurfaceLayerStrength
  );
  if (!mesh || sceneDocument.activeSelectionKind !== 'mesh' || !isGroundObject(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) {
    notify('Select a visible, unlocked Ground before painting its layer mask.', 'error');
    return false;
  }
  if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
    notify('Disable active modifiers before painting the editable Ground surface.', 'error');
    return false;
  }
  if (layerSettings?.profile === 'off' || layerSettings?.strength <= 0) {
    notify('Enable Natural, Alpine, Arid or Rocky under Terrain Surface Layers before painting.', 'error');
    return false;
  }
  const bounds = groundPaintBounds(mesh);
  if (!bounds) return false;
  mesh.updateWorldMatrix(true, false);
  const matrixWorld = mesh.matrixWorld.clone();
  const session = {
    mesh, sourceGeometry: mesh.geometry, matrixWorld, inverseWorld: matrixWorld.clone().invert(), bounds,
    samples: [], settings: { ...groundPaintSettings, profile: layerSettings.profile }
  };
  const sample = groundPaintSurfaceSample(event, session);
  if (!sample) {
    status('Paint stroke not started · press directly on the active Ground surface');
    return false;
  }
  session.samples.push({ u: sample.u, v: sample.v });
  groundPaintSession = session;
  viewport.updateGroundPaintCursor(mesh, sample.localPoint, session.settings.radius, session.settings.mode);
  status(`${session.settings.mode === 'erase' ? 'Erase' : 'Paint'} Ground layer · drag across Ground · release applies one Undo step`);
  return true;
}

function moveGroundPaintStroke(event) {
  const session = groundPaintSession;
  if (!session || event.pointerId !== viewport.groundPaintPointerId) return false;
  const sample = groundPaintSurfaceSample(event, session);
  if (!sample) { viewport.hideGroundPaintCursor(); return false; }
  const previous = session.samples.at(-1);
  const spacing = Math.max(0.025, session.settings.radius * 0.10);
  const distance = Math.hypot((sample.u - previous.u) * session.bounds.spanX, (sample.v - previous.v) * session.bounds.spanY);
  viewport.updateGroundPaintCursor(session.mesh, sample.localPoint, session.settings.radius, session.settings.mode);
  if (distance < spacing) return false;
  session.samples.push({ u: sample.u, v: sample.v });
  if (session.samples.length > 512) {
    session.samples = session.samples.filter((_, index) => index % 2 === 0).concat(session.samples.at(-1));
  }
  return true;
}

function cancelGroundPaintStroke() {
  if (!groundPaintSession) return false;
  groundPaintSession = null;
  viewport.hideGroundPaintCursor();
  status('Ground layer paint cancelled · mask unchanged');
  return true;
}

async function finishGroundPaintStroke() {
  const session = groundPaintSession;
  if (!session) return false;
  groundPaintSession = null;
  viewport.hideGroundPaintCursor();
  if (!session.samples.length) return false;
  return run('object.paint_ground_surface_layer', {
    object: session.mesh, points: session.samples, radius: session.settings.radius,
    strength: session.settings.strength, mode: session.settings.mode, profile: session.settings.profile
  });
}

async function setGroundPaintMode(enabled, { announce = true } = {}) {
  const next = Boolean(enabled);
  if (next === groundPaintModeEnabled) return true;
  if (next) {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the current operation before painting Ground.', 'error');
      return false;
    }
    const mesh = sceneDocument.activeObject;
    if (!mesh || sceneDocument.activeSelectionKind !== 'mesh' || !isGroundObject(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) {
      notify('Select a visible, unlocked Ground in the List or viewport first.', 'error');
      return false;
    }
    const layers = normalizeGroundSurfaceLayerSettings(mesh.userData.bl3ndGroundSurfaceLayerProfile, mesh.userData.bl3ndGroundSurfaceLayerStrength);
    if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
      notify('Disable active modifiers before painting the editable Ground surface.', 'error');
      return false;
    }
    if (layers.profile === 'off' || layers.strength <= 0) {
      notify('Choose a Terrain Surface Layer profile before enabling painting.', 'error');
      return false;
    }
    if (sceneDocument.mode !== 'object') {
      const changed = await run('mode.set', { mode: 'object' });
      if (changed === false) return false;
    }
    if (sculptModeEnabled) await setSculptMode(false, { announce: false });
  } else {
    cancelGroundPaintStroke();
  }
  groundPaintModeEnabled = next;
  viewport.setGroundPaintModeEnabled(next);
  syncGroundPaintUI();
  if (announce) notify(next ? 'Ground Paint on · drag to paint or erase layer coverage · Esc exits.' : 'Ground Paint off · viewport navigation restored.', 'success');
  status(next ? 'Ground Paint · drag on the selected Ground · each stroke is one Undo step' : 'Ground Paint off · navigation restored');
  return true;
}

function syncGroundPaintUI() {
  const button = $('#ground-paint-mode-btn');
  const action = $('#ground-paint-action');
  const radius = $('#ground-paint-radius');
  const radiusValue = $('#ground-paint-radius-value');
  const strength = $('#ground-paint-strength');
  const strengthValue = $('#ground-paint-strength-value');
  const activeGround = sceneDocument.activeSelectionKind === 'mesh' && isGroundObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const layers = activeGround ? normalizeGroundSurfaceLayerSettings(activeGround.userData.bl3ndGroundSurfaceLayerProfile, activeGround.userData.bl3ndGroundSurfaceLayerStrength) : null;
  const canPaint = Boolean(activeGround && isObjectHierarchyVisible(activeGround) && activeGround.userData.selectionLocked !== true
    && !(activeGround.userData.modifiers || []).some(modifier => modifier?.enabled !== false)
    && layers?.profile !== 'off' && layers?.strength > 0);
  if (button) {
    button.disabled = !canPaint;
    button.classList.toggle('active', groundPaintModeEnabled);
    button.setAttribute('aria-pressed', String(groundPaintModeEnabled));
    button.textContent = groundPaintModeEnabled ? 'Stop Painting' : 'Paint Layer Mask';
  }
  if (action) { if (document.activeElement !== action) action.value = groundPaintSettings.mode; action.disabled = !canPaint; }
  if (radius) { if (document.activeElement !== radius) radius.value = String(groundPaintSettings.radius); radius.disabled = !canPaint; }
  if (radiusValue) radiusValue.textContent = `${groundPaintSettings.radius.toFixed(2)} units`;
  if (strength) { if (document.activeElement !== strength) strength.value = String(groundPaintSettings.strength); strength.disabled = !canPaint; }
  if (strengthValue) strengthValue.textContent = `${Math.round(groundPaintSettings.strength * 100)}%`;
}

async function setSculptMode(enabled, { announce = true } = {}) {
  const next = Boolean(enabled);
  if (next === sculptModeEnabled) return true;
  if (next) {
    if (groundPaintModeEnabled) await setGroundPaintMode(false, { announce: false });
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the current operation before entering Sculpt Mode.', 'error');
      return false;
    }
    if (sceneDocument.mode !== 'object') {
      const changed = await run('mode.set', { mode: 'object' });
      if (changed === false) return false;
    }
    const mesh = sceneDocument.activeObject;
    if (!mesh?.userData?.hem || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) {
      notify('Select an unlocked, visible mesh before entering Sculpt Mode.', 'error');
      return false;
    }
    if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
      notify('Disable active modifiers before entering Sculpt Mode.', 'error');
      return false;
    }
  } else {
    cancelSculptStroke();
    cancelSculptRemesh();
  }
  sculptModeEnabled = next;
  viewport.setSculptModeEnabled(next);
  syncSculptUI();
  if (next) openMobilePropertiesTab('sculpt');
  if (announce) notify(next ? `Sculpt Mode on · ${sculptBrushLabel()} brush ready.` : 'Sculpt Mode off · viewport navigation restored.', 'success');
  status(next ? 'Sculpt Mode · drag on the active mesh · release applies one undoable stroke' : 'Object Mode · viewport navigation');
  return true;
}

function syncSculptUI() {
  const enabled = Boolean(sculptModeEnabled);
  const modeButton = $('#sculpt-mode-btn');
  const enableButton = $('#sculpt-enable-btn');
  const mobileButton = $('#mobile-sculpt-mode');
  const mobileActionbar = $('.mobile-actionbar');
  if (mobileActionbar) mobileActionbar.classList.toggle('sculpt-mode-active', enabled);
  if (modeButton) {
    modeButton.classList.toggle('active', enabled);
    modeButton.setAttribute('aria-pressed', String(enabled));
    modeButton.textContent = enabled ? 'Sculpt ON' : 'Sculpt';
    modeButton.title = enabled ? 'Sculpt Mode is active · tap to return to navigation' : 'Enter Sculpt Mode';
  }
  if (enableButton) {
    enableButton.classList.toggle('active', enabled);
    enableButton.setAttribute('aria-pressed', String(enabled));
    enableButton.textContent = enabled ? 'Exit Sculpt Mode' : 'Enable Sculpting';
  }
  if (mobileButton) {
    mobileButton.classList.toggle('active', enabled);
    mobileButton.setAttribute('aria-pressed', String(enabled));
    mobileButton.setAttribute('aria-label', enabled ? 'Exit Sculpt Mode' : 'Enter Sculpt Mode');
    mobileButton.title = enabled ? 'Sculpt Mode is active · tap to return to navigation' : 'Sculpt Mode · drag the active mesh';
  }
  for (const button of $$('[data-sculpt-brush]')) {
    const active = button.dataset.sculptBrush === sculptSettings.brush;
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  for (const button of $$('[data-sculpt-symmetry]')) {
    const active = Boolean(sculptSettings.symmetry[button.dataset.sculptSymmetry]);
    button.classList.toggle('active', active);
    button.setAttribute('aria-pressed', String(active));
  }
  const radius = $('#sculpt-radius'), strength = $('#sculpt-strength');
  if (radius && document.activeElement !== radius) radius.value = String(sculptSettings.radius);
  if (strength && document.activeElement !== strength) strength.value = String(sculptSettings.strength);
  $('#sculpt-radius-value').textContent = sculptSettings.radius.toFixed(2);
  $('#sculpt-strength-value').textContent = sculptSettings.strength.toFixed(2);
  syncSculptCancelUI();
  const desktopHint = $('.hint-desktop'), mobileHint = $('.hint-mobile');
  if (desktopHint) desktopHint.textContent = enabled
    ? 'Drag on the mesh to sculpt · Release applies one Undo step · Esc cancels · Sculpt OFF to orbit'
    : 'Drag to orbit · Right-drag to pan · Scroll to zoom · Click to select · G/R/S then drag to transform';
  if (mobileHint) mobileHint.textContent = enabled
    ? 'Drag the mesh to sculpt · Release applies one Undo step · Sculpt OFF to navigate'
    : 'One finger: orbit · Two fingers: pan/zoom · Long press: 3D Cursor · G/R/S: transform';
}

viewport.onSculptPointerStart = event => beginSculptStroke(event);
viewport.onSculptPointerMove = event => moveSculptStroke(event);
viewport.onSculptPointerEnd = () => { void finishSculptStroke(); };
viewport.onSculptPointerCancel = () => cancelSculptStroke();
viewport.onGroundPaintPointerStart = event => beginGroundPaintStroke(event);
viewport.onGroundPaintPointerMove = event => moveGroundPaintStroke(event);
viewport.onGroundPaintPointerEnd = () => { void finishGroundPaintStroke(); };
viewport.onGroundPaintPointerCancel = () => cancelGroundPaintStroke();
const cancelSculptOnEscape = event => {
  if (event.key !== 'Escape' || (!sculptSession && !(sculptModeEnabled && activeSculptRemeshJob))) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  cancelSculptOperation();
};
window.addEventListener('keydown', cancelSculptOnEscape, true);
const cancelGroundPaintOnEscape = event => {
  if (event.key !== 'Escape' || !groundPaintModeEnabled) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  if (groundPaintSession) cancelGroundPaintStroke();
  else void setGroundPaintMode(false);
};
window.addEventListener('keydown', cancelGroundPaintOnEscape, true);

sceneExplorer = new SceneExplorer($('#panel-explorer'), {
  getDocument: () => sceneDocument,
  getViewingCamera: () => viewport.cameraView,
  dispatch: (name, payload) => run(name, payload),
  isAdditive: kind => kind === 'object'
    ? Boolean(touchController?.objectSelectionAddMode?.enabled)
    : Boolean(touchController?.selectionAddMode?.enabled),
  onExpansionChange: () => scheduleInactiveMeshOffload()
});

async function reapplyModifiers() {
  for (const mesh of sceneDocument.objects) if (mesh.userData.modifiers?.length) {
    try { await modifierStack.evaluate(mesh); } catch (error) { notify(error.message, 'error'); }
  }
}
async function reapplyActiveModifiers() {
  const mesh=sceneDocument.activeObject;
  if(mesh?.userData.modifiers?.length) { try { await modifierStack.evaluate(mesh); } catch(error) { notify(error.message,'error'); } }
}
async function reapplyModifiersForMeshes(meshes = []) {
  const targets = [...new Set(meshes)].filter(mesh => sceneDocument.objects.includes(mesh) && mesh.userData?.modifiers?.length);
  for (const mesh of targets) {
    try { await modifierStack.evaluate(mesh); }
    catch (error) { notify(`${mesh.name || 'Mesh'} · ${error.message}`, 'error'); }
  }
}

function frameCurrentBevelTarget() {
  if (!bevelModal.active || bevelModal.mode !== 'face-region' || !bevelModal.mesh || bevelModal.meshes.length > 1) return false;
  const sourceTopology = { positions: bevelModal.basePositions, faces: bevelModal.baseFaces };
  if (bevelModal.faceBevelMode === 'individual') {
    const faceId = bevelModal.seedFaceIds?.[bevelModal.activeFaceIndex];
    if (!Number.isInteger(faceId)) return false;
    const framed = viewport.frameSelection(bevelModal.mesh, sourceTopology, { focusFaceId: faceId });
    if (framed) bevelModal.startPointer = null;
    return framed;
  }
  const framed = viewport.frameSelection(bevelModal.mesh, sourceTopology, { faceIds: bevelModal.seedFaceIds || [] });
  if (framed) bevelModal.startPointer = null;
  return framed;
}

async function startFaceOperation(operation) {
  if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active) {
    notify('Confirm or cancel the current operation before starting Extrude or Inset.');
    return false;
  }
  const editMeshes = sceneDocument.getEditModeMeshes();
  const selectedFaceMeshes = editMeshes.filter(mesh => mesh?.userData?.hem?.faceSelection?.size);
  const selectedObject = selectedFaceMeshes.includes(sceneDocument.activeObject)
    ? sceneDocument.activeObject : selectedFaceMeshes[0] || sceneDocument.activeObject;
  const sourceTopology = selectedObject?.userData?.hem;
  const selectedFaceIds = [...(sourceTopology?.faceSelection || [])];
  await checkpointCommittedSceneBeforeModal();
  const started = await faceOperationModal.begin(operation);
  if (!started) {
    notify(`${operation === 'extrude' ? 'Extrude' : 'Inset'} skipped · ${faceOperationModal.lastError || 'Unable to start the face operation.'}`, 'error');
    return false;
  }
  minimizeMobilePropertiesPanel();
  // Avoid repeated camera jumps when several independent objects participate;
  // each selected mesh already remains visible with its own edit cage.
  if (faceOperationModal.meshes.length === 1) {
    viewport.frameSelection(selectedObject, sourceTopology, { faceIds: selectedFaceIds });
  }
  viewport.controls.enabled = false;
  viewport.selectionTool = 'tap';
  viewport.modalOperationActive = true;
  ui.refreshSelectionTool();
  ui?.closePie();
  document.body.classList.add('face-operation-modal-active');
  refresh();
  ui.refreshModal();
  return true;
}

function initializeEditSelection(hem) {
  if (!hem || hem.vertexSelection.size || hem.edgeSelection.size || hem.faceSelection.size) return;
  if (sceneDocument.selectionMode === 'vertex') hem.vertexSelection = new Set(hem.vertices.map((_, id) => id));
  else if (sceneDocument.selectionMode === 'edge') hem.edgeSelection = new Set(hem.edges.map((_, id) => id));
  else hem.faceSelection = new Set(hem.faces.map((_, id) => id));
}
async function transitionEditMode(mode) {
  const nextMode = mode === 'edit' ? 'edit' : 'object';
  if (nextMode !== 'edit') {
    sceneDocument.setMode('object');
    refresh();
    return true;
  }
  let candidates = sceneDocument.getSelectedObjects().filter(mesh => isObjectHierarchyVisible(mesh));
  if (!candidates.length && sceneDocument.activeObject) candidates = [sceneDocument.activeObject];
  candidates = [...new Set(candidates)].filter(mesh => sceneDocument.objects.includes(mesh) && isObjectHierarchyVisible(mesh));
  if (!candidates.length) {
    notify('Select one or more editable meshes before entering Edit Mode.');
    return false;
  }
  for (const mesh of candidates) {
    if (!await sceneDocument.ensureObjectMeshHot(mesh)) {
      notify(`Could not load editable topology for ${mesh.name || 'a selected mesh'}.`);
      return false;
    }
  }
  sceneDocument.setMode('edit');
  const targets = sceneDocument.getEditModeMeshes();
  setEditModeSelectionMode(targets, sceneDocument.selectionMode);
  initializeEditModeSelections(targets, sceneDocument.selectionMode);
  refresh();
  status(targets.length > 1 ? `Edit Mode · ${targets.length} independent meshes` : 'Edit Mode');
  return targets.length > 0;
}

function assertStableModelForModifiers() {
  if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
    throw new Error('Apply or cancel the active modeling operation before evaluating modifiers.');
  }
}

async function beginTransformModal(type, pointer, { beforeSnapshot = null, checkpoint = true, undoLabel = null } = {}) {
  transformSnapSettingsOpen = false;
  if (viewport.cameraView) {
    notify('Exit Camera View before starting a G/R/S transform.');
    return false;
  }
  if (loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
    notify('Apply or cancel the current modeling operation before starting a transform.');
    return false;
  }
  if (checkpoint) await checkpointCommittedSceneBeforeModal();
  const started = await modalTransform.begin(type, pointer || ui.pointerOrigin(), { beforeSnapshot, undoLabel });
  viewport.modalOperationActive = Boolean(started);
  document.body.classList.toggle('transform-modal-active', Boolean(started));
  if (!started) ui.refreshModal();
  else minimizeMobilePropertiesPanel();
  viewport.controls.enabled = !started;
  ui.refreshModal();
  return started;
}

function registerCommands() {
  commandBus.register('transform.tool.select', ({ tool }) => {
    if (!setActiveTransformTool(tool)) return false;
    if (tool === 'select') {
      viewport.selectionTool = 'tap';
      ui?.refreshSelectionTool();
    }
    return true;
  }, { recordUndo: false });
  commandBus.register('animation.action.create', ({ object, slotIndex = null, name = 'Action' } = {}) => {
    const result = sceneDocument.createAnimationAction({ object, slotIndex, name });
    if (!result.changed) { notify(result.reason || 'The named Animation Action could not be created.', 'error'); return false; }
    selectedAnimationActionId = result.action.id;
    refreshAnimationActionsUI();
    notify(`Created Animation Action “${result.action.name}” · ${result.action.keyframes.length} ${result.action.kind} keys.`, 'success');
    return true;
  });
  commandBus.register('animation.action.rename', ({ actionId, name } = {}) => {
    const result = sceneDocument.renameAnimationAction(actionId, name);
    if (!result.changed) { notify(result.reason || 'The Animation Action could not be renamed.', 'error'); return false; }
    selectedAnimationActionId = result.action.id;
    refreshAnimationActionsUI();
    notify(`Renamed Animation Action to “${result.action.name}”.`, 'success');
    return true;
  });
  commandBus.register('animation.action.duplicate', ({ actionId } = {}) => {
    const result = sceneDocument.duplicateAnimationAction(actionId);
    if (!result.changed) { notify(result.reason || 'The Animation Action could not be duplicated.', 'error'); return false; }
    selectedAnimationActionId = result.action.id;
    refreshAnimationActionsUI();
    notify(`Duplicated Animation Action as “${result.action.name}”.`, 'success');
    return true;
  });
  commandBus.register('animation.action.delete', ({ actionId } = {}) => {
    const result = sceneDocument.deleteAnimationAction(actionId);
    if (!result.changed) { notify(result.reason || 'The Animation Action could not be deleted.', 'error'); return false; }
    if (selectedAnimationActionId === String(actionId)) selectedAnimationActionId = null;
    refreshAnimationActionsUI();
    notify('Deleted the selected Animation Action. Live scene keyframes were not changed.', 'success');
    return true;
  });
  commandBus.register('animation.action.apply', ({ actionId, objects = [], object, slotIndex = null } = {}) => {
    const targets = Array.isArray(objects) && objects.length ? objects : object ? [object] : sceneDocument.getSelectedAnimationTargets();
    const result = sceneDocument.applyAnimationAction(actionId, { objects: targets, slotIndex });
    if (!result.changed) { notify(result.reason || 'The Animation Action could not be assigned.', 'error'); return false; }
    if (result.kind === 'material') activeMaterialSlotIndex = result.slotIndex;
    const firstObject = result.object;
    const targetKind = sceneDocument.getAnimationTargetKind(firstObject);
    const trackId = result.kind === 'material' ? `mesh:${firstObject.uuid}:material:${result.slotIndex}` : `${targetKind}:${firstObject.uuid}:transform`;
    const firstFrame = result.firstFrame;
    setAnimationDopeKeyGroupSelection([{ trackId, frame: firstFrame }], { trackId, frame: firstFrame });
    setAnimationFrame(firstFrame);
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refresh();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Assigned “${sceneDocument.getAnimationActions().find(action => action.id === actionId)?.name || 'Animation Action'}” · ${result.keyCount} keys copied independently to ${result.objectCount} target${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });
  commandBus.register('animation.action.playback.set', ({ object, slotIndex = null, settings = {} } = {}) => {
    const result = sceneDocument.setAnimationActionPlayback(object, settings, { slotIndex });
    if (!result.changed) { notify(result.reason || 'The assigned Action playback settings could not be updated.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationActionsUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Updated ${object.name || 'target'} Action playback · ${result.playback.enabled ? 'enabled' : 'muted'} · ${result.playback.speed}×.`, 'success');
    return true;
  });

  commandBus.register('animation.nla.strip.assign', ({ actionId, objects = [], slotIndex = null, settings = {} } = {}) => {
    const result = sceneDocument.assignAnimationActionAsNlaStrip(actionId, {
      objects: objects.length ? objects : sceneDocument.getSelectedAnimationTargets(), slotIndex, ...settings
    });
    if (!result.changed) { notify(result.reason || 'The NLA strip could not be created.', 'error'); return false; }
    const first = result.strips[0];
    selectedAnimationNlaStripKey = first ? `${first.object.uuid}::${first.trackId}::${first.strip.id}` : null;
    setAnimationFrame(result.startFrame);
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refresh();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Added ${result.stripCount} non-destructive NLA strip${result.stripCount === 1 ? '' : 's'} from “${sceneDocument.getAnimationActions().find(action => action.id === actionId)?.name || 'Action'}” · ${result.objectCount} target${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.strip.update', ({ object, trackId, stripId, settings = {} } = {}) => {
    const result = sceneDocument.updateAnimationNLAStrip(object, trackId, stripId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA strip could not be updated.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationActionsUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Updated NLA strip on ${object.name || 'target'}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.strip.remove', ({ object, trackId, stripId } = {}) => {
    const result = sceneDocument.removeAnimationNLAStrip(object, trackId, stripId);
    if (!result.changed) { notify(result.reason || 'The NLA strip could not be removed.', 'error'); return false; }
    selectedAnimationNlaStripKey = null;
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationActionsUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Removed NLA strip from ${object.name || 'target'}${result.removedTrack ? ' · empty NLA track removed' : ''}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.track.set', ({ object, trackId, settings = {} } = {}) => {
    const result = sceneDocument.setAnimationNLATrackSettings(object, trackId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA track could not be updated.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationActionsUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Updated NLA track on ${object.name || 'target'}.`, 'success');
    return true;
  });

  commandBus.register('animation.nla.meta.create', ({ object, trackId, settings = {} } = {}) => {
    const result = sceneDocument.createAnimationNLAMetaStrip(object, trackId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA Meta Strip could not be created.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Grouped ${result.metaStrip.stripIds.length} child strips as “${result.metaStrip.name}”.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.meta.update', ({ object, trackId, settings = {} } = {}) => {
    const result = sceneDocument.updateAnimationNLAMetaStrip(object, trackId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA Meta Strip could not be updated.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Updated Meta Strip “${result.metaStrip.name}”.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.meta.ungroup', ({ object, trackId } = {}) => {
    const result = sceneDocument.ungroupAnimationNLAMetaStrip(object, trackId);
    if (!result.changed) { notify(result.reason || 'The NLA Meta Strip could not be ungrouped.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Ungrouped Meta Strip · restored ${result.stripCount} editable child strips.`, 'success');
    return true;
  });

  commandBus.register('animation.nla.transition.create', ({ object, trackId, settings = {} } = {}) => {
    const result = sceneDocument.createAnimationNLATransition(object, trackId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA transition could not be created.', 'error'); return false; }
    selectedAnimationNlaTransitionKey = `${object.uuid}::${trackId}::${result.transition.id}`;
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Created ${result.transition.curve} NLA crossfade · frames ${result.transition.startFrame}–${result.transition.endFrame}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.transition.update', ({ object, trackId, transitionId, settings = {} } = {}) => {
    const result = sceneDocument.updateAnimationNLATransition(object, trackId, transitionId, settings);
    if (!result.changed) { notify(result.reason || 'The NLA transition could not be updated.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Updated NLA crossfade · ${result.transition.curve}${result.transition.muted ? ' · muted' : ''}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.transition.remove', ({ object, trackId, transitionId } = {}) => {
    const result = sceneDocument.removeAnimationNLATransition(object, trackId, transitionId);
    if (!result.changed) { notify(result.reason || 'The NLA transition could not be removed.', 'error'); return false; }
    selectedAnimationNlaTransitionKey = null;
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify('Removed NLA crossfade. Both child Action strips remain intact.', 'success');
    return true;
  });
  commandBus.register('animation.nla.influence.key.set', ({ object, trackId, stripId, channel, frame, value, interpolation = 'linear' } = {}) => {
    const result = sceneDocument.setAnimationNLAStripInfluenceKey(object, trackId, stripId, channel, frame, value, interpolation);
    if (!result.changed) { notify(result.reason || 'The NLA channel influence key could not be saved.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`${result.updatedKey ? 'Updated' : 'Inserted'} ${channel} NLA influence key · frame ${result.key.frame} · ${(result.key.value * 100).toFixed(0)}%.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.influence.handle.set', ({ object, trackId, stripId, channel, frame, side, handle } = {}) => {
    const result = sceneDocument.setAnimationNLAStripInfluenceHandle(object, trackId, stripId, channel, frame, side, handle);
    if (!result.changed) { notify(result.reason || 'The NLA influence handle could not be saved.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    refreshAnimationGraphEditor();
    notify(`Updated ${channel} NLA ${side} Bezier handle at child frame ${frame}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.influence.handle_mode.set', ({ object, trackId, stripId, channel, frame, mode } = {}) => {
    const result = sceneDocument.setAnimationNLAStripInfluenceHandleMode(object, trackId, stripId, channel, frame, mode);
    if (!result.changed) { notify(result.reason || 'The NLA influence handle mode could not be changed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationGraphEditor();
    notify(`Set ${channel} NLA influence handles to ${String(mode).toLowerCase().replaceAll('_', ' ')}.`, 'success');
    return true;
  });
  commandBus.register('animation.nla.influence.key.remove', ({ object, trackId, stripId, channel, frame } = {}) => {
    const result = sceneDocument.removeAnimationNLAStripInfluenceKey(object, trackId, stripId, channel, frame);
    if (!result.changed) { notify(result.reason || 'The NLA channel influence key could not be removed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationNlaUI();
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Removed ${channel} NLA influence key at frame ${frame}.`, 'success');
    return true;
  });

  commandBus.register('animation.bake.transform', ({ objects = [], sampleStep = 4 } = {}) => {
    const targets = objects.length ? objects : sceneDocument.getSelectedAnimationTargets();
    const result = sceneDocument.bakeSelectedAnimationToKeyframes(targets, {
      ...sceneDocument.getAnimationSettings(), sampleStep
    });
    if (!result.changed) { notify(result.reason || 'The selected Transform animation could not be baked.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refresh();
    refreshAnimationTimelineUI();
    refreshAnimationActionsUI();
    const status = $('#animation-bake-status');
    let message = `Baked ${result.keyCount} Transform keys across ${result.objectCount} target${result.objectCount === 1 ? '' : 's'} · frames ${result.startFrame}–${result.endFrame} · every ${result.sampleStep} frame${result.sampleStep === 1 ? '' : 's'}. Transform Action playback and NLA lanes were converted; reusable Actions remain.`;
    if (result.thinnedCount) message += ` ${result.thinnedCount} target schedule${result.thinnedCount === 1 ? ' was' : 's were'} thinned to fit the per-track key limit.`;
    if (result.skipped?.length) message += ` Skipped ${result.skipped.length}: ${result.skipped.slice(0, 2).join(' · ')}`;
    if (status) status.textContent = message;
    notify(`Baked ${result.keyCount} Transform keys · ${result.objectCount} target${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });

  commandBus.register('animation.bake.material', ({ objects = [], slotIndex = activeMaterialSlotIndex, sampleStep = 4 } = {}) => {
    const targets = (objects.length ? objects : sceneDocument.getSelectedAnimationTargets()).filter(object => sceneDocument.objects.includes(object));
    const result = sceneDocument.bakeSelectedMaterialAnimationToKeyframes(targets, Number(slotIndex), {
      ...sceneDocument.getAnimationSettings(), sampleStep
    });
    if (!result.changed) { notify(result.reason || 'The selected Material animation could not be baked.', 'error'); return false; }
    sceneDocument.applyMaterialAnimation(animationCurrentFrame);
    refresh();
    refreshAnimationTimelineUI();
    refreshAnimationActionsUI();
    refreshAnimatedMaterialControls();
    const status = $('#animation-bake-material-status');
    let message = `Baked ${result.keyCount} Material keys across ${result.objectCount} mesh${result.objectCount === 1 ? '' : 'es'} · slot ${result.slotIndex + 1} · frames ${result.startFrame}–${result.endFrame} · every ${result.sampleStep} frame${result.sampleStep === 1 ? '' : 's'}. Material Action playback and matching NLA lanes were converted; Transform playback and other slots remain.`;
    if (result.thinnedCount) message += ` ${result.thinnedCount} target schedule${result.thinnedCount === 1 ? ' was' : 's were'} thinned to fit the per-track key limit.`;
    if (result.skipped?.length) message += ` Skipped ${result.skipped.length}: ${result.skipped.slice(0, 2).join(' · ')}`;
    if (status) status.textContent = message;
    notify(`Baked ${result.keyCount} Material keys · ${result.objectCount} mesh${result.objectCount === 1 ? '' : 'es'}.`, 'success');
    return true;
  });

  commandBus.register('animation.settings.set', ({ settings = {} } = {}) => {
    const previous = sceneDocument.getAnimationSettings();
    const next = sceneDocument.setAnimationSettings(settings);
    if (!next) return false;
    const clampedFrame = Math.max(next.startFrame, Math.min(next.endFrame, animationCurrentFrame));
    if (clampedFrame !== animationCurrentFrame) {
      animationCurrentFrame = clampedFrame;
      sceneDocument.applyTransformAnimation(animationCurrentFrame);
    }
    refreshAnimationTimelineUI();
    if (previous.autoKey !== next.autoKey) status(`Auto Key ${next.autoKey ? 'enabled' : 'disabled'} · ${next.autoKey ? 'committed Transform and supported Material edits will insert keys' : 'edits will not be recorded automatically'}`);
    return next;
  });
  commandBus.register('animation.keyframe.insert', () => {
    const result = sceneDocument.setSelectedTransformKeyframe(animationCurrentFrame);
    if (!result.changed) { notify(result.reason || 'The transform keyframe could not be inserted.', 'error'); return false; }
    refreshAnimationTimelineUI();
    notify(`${result.updatedCount ? 'Updated' : 'Inserted'} keyframe · frame ${result.frame} · ${result.objectCount} scene item${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });
  commandBus.register('animation.keyframe.remove', () => {
    const result = sceneDocument.removeSelectedTransformKeyframe(animationCurrentFrame);
    if (!result.changed) { notify(result.reason || 'No keyframe exists at the current frame.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    notify(`Removed frame ${result.frame} keyframe from ${result.objectCount} scene item${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });
  commandBus.register('animation.keyframe.interpolation.set', ({ interpolation } = {}) => {
    const result = sceneDocument.setSelectedTransformKeyframeInterpolation(animationCurrentFrame, interpolation);
    if (!result.changed) { notify(result.reason || 'The transform key interpolation could not be changed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    notify(`Set ${result.interpolation.toLowerCase()} interpolation · frame ${result.frame} · ${result.objectCount} scene item${result.objectCount === 1 ? '' : 's'}.`, 'success');
    return true;
  });
  commandBus.register('animation.material_keyframe.insert', () => {
    const result = sceneDocument.setSelectedMaterialKeyframe(animationCurrentFrame, activeMaterialSlotIndex);
    if (!result.changed) { notify(result.reason || 'The material keyframe could not be inserted.', 'error'); return false; }
    refreshAnimationTimelineUI();
    notify(`${result.updated ? 'Updated' : 'Inserted'} material keyframe · frame ${result.frame} · slot ${result.slotIndex + 1}.`, 'success');
    return true;
  });
  commandBus.register('animation.material_keyframe.remove', () => {
    const result = sceneDocument.removeSelectedMaterialKeyframe(animationCurrentFrame, activeMaterialSlotIndex);
    if (!result.changed) { notify(result.reason || 'No material key exists at the current frame.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimatedMaterialControls();
    refreshAnimationTimelineUI();
    notify(`Removed material keyframe · frame ${result.frame} · slot ${result.slotIndex + 1}.`, 'success');
    return true;
  });
  commandBus.register('animation.material_keyframe.interpolation.set', ({ interpolation } = {}) => {
    const result = sceneDocument.setSelectedMaterialKeyframeInterpolation(animationCurrentFrame, activeMaterialSlotIndex, interpolation);
    if (!result.changed) { notify(result.reason || 'The material key interpolation could not be changed.', 'error'); return false; }
    sceneDocument.applyMaterialAnimation(animationCurrentFrame);
    refreshAnimatedMaterialControls();
    refreshAnimationTimelineUI();
    notify(`Set material ${result.interpolation.toLowerCase()} interpolation · frame ${result.frame} · slot ${result.slotIndex + 1}.`, 'success');
    return true;
  });
  commandBus.register('animation.dope_key.move_transform', ({ object, sourceFrame, destinationFrame } = {}) => {
    const result = sceneDocument.moveAnimationKeyframe(object, sourceFrame, destinationFrame);
    if (!result.changed) { notify(result.reason || 'The animation key could not be moved.', 'error'); return false; }
    const movedTrackId = `${result.kind}:${object.uuid}:transform`;
    if (selectedAnimationDopeKey?.trackId === movedTrackId) {
      setAnimationDopeKeyGroupSelection([{ trackId: movedTrackId, frame: result.frame }], { trackId: movedTrackId, frame: result.frame });
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refresh();
    notify(`Moved ${result.kind} key · frame ${result.sourceFrame} → ${result.frame}.`, 'success');
    return true;
  });
  commandBus.register('animation.dope_key.move_material', ({ mesh, slotIndex, sourceFrame, destinationFrame } = {}) => {
    const result = sceneDocument.moveMaterialAnimationKeyframe(mesh, slotIndex, sourceFrame, destinationFrame);
    if (!result.changed) { notify(result.reason || 'The material key could not be moved.', 'error'); return false; }
    const trackId = `mesh:${mesh.uuid}:material:${slotIndex}`;
    if (selectedAnimationDopeKey?.trackId === trackId) {
      setAnimationDopeKeyGroupSelection([{ trackId, frame: result.frame }], { trackId, frame: result.frame });
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refresh();
    refreshAnimatedMaterialControls();
    notify(`Moved material key · slot ${slotIndex + 1} · frame ${result.sourceFrame} → ${result.frame}.`, 'success');
    return true;
  });
  commandBus.register('animation.graph.keys.paste', ({ object, slotIndex = null, sourceTrackId = null, destinationTrackId = null } = {}) => {
    const clipboard = animationGraphClipboard;
    const track = getSelectedAnimationGraphTrack();
    if (!clipboard) { notify('Copy graph keys before using Paste Keys.', 'error'); return false; }
    if (!track || track.object !== object || track.slotIndex !== slotIndex || track.id !== destinationTrackId) {
      notify('Select a valid destination animation track before pasting keys.', 'error'); return false;
    }
    if (sourceTrackId !== clipboard.sourceTrackId || sourceTrackId === destinationTrackId) {
      notify('Choose a different destination track from the copied source.', 'error'); return false;
    }
    const destinationTrackType = getAnimationGraphTrackFamily(track);
    if (clipboard.trackType !== destinationTrackType) {
      notify('Paste only between compatible Transform tracks or between Material-slot tracks.', 'error'); return false;
    }
    const anchorFrame = Math.round(animationCurrentFrame);
    const result = sceneDocument.pasteAnimationGraphKeys(object, {
      sourceTrackType: clipboard.trackType, slotIndex, keyframes: clipboard.keyframes, anchorFrame
    });
    if (!result.changed) { notify(result.reason || 'The copied graph keys could not be pasted.', 'error'); return false; }
    const activeOffset = clipboard.activeSourceFrame - clipboard.firstSourceFrame;
    const preferredActive = anchorFrame + activeOffset;
    const pastedTrackId = result.kind === 'material' ? `mesh:${object.uuid}:material:${slotIndex}`
      : `${result.kind}:${object.uuid}:transform`;
    const refreshedTrack = getAnimationDopeSheetTracks().find(item => item.id === pastedTrackId);
    if (refreshedTrack) setAnimationGraphSelection(refreshedTrack, result.destinationFrames, preferredActive);
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Pasted ${result.pastedCount} ${result.kind === 'material' ? 'material ' : ''}key${result.pastedCount === 1 ? '' : 's'} at frame ${anchorFrame} · new keys selected.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.duplicate', ({ object, slotIndex = null, frames = [] } = {}) => {
    const previousActiveFrame = selectedAnimationDopeKey?.frame;
    const result = sceneDocument.duplicateAnimationGraphKeys(object, { slotIndex, frames });
    if (!result.changed) { notify(result.reason || 'The selected graph keys could not be duplicated.', 'error'); return false; }
    const trackId = result.kind === 'material' ? `mesh:${object.uuid}:material:${slotIndex}`
      : `${result.kind}:${object.uuid}:transform`;
    if (selectedAnimationDopeKey?.trackId === trackId) {
      selectedAnimationGraphFrames = new Set(result.destinationFrames);
      selectedAnimationGraphTrackId = trackId;
      const duplicateActiveFrame = Number(previousActiveFrame) + result.frameDelta;
      const activeFrame = result.destinationFrames.includes(duplicateActiveFrame)
        ? duplicateActiveFrame : result.destinationFrames[0];
      setAnimationDopeKeyGroupSelection(result.destinationFrames.map(frame => ({ trackId, frame })), { trackId, frame: activeFrame });
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.frameDelta > 0 ? '+' : '';
    notify(`Duplicated ${result.duplicatedCount} ${result.kind === 'material' ? 'material ' : ''}keys ${sign}${result.frameDelta} frames · new keys selected.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.delete', ({ object, slotIndex = null, frames = [] } = {}) => {
    const previousActiveFrame = Number(selectedAnimationDopeKey?.frame);
    const result = sceneDocument.deleteAnimationGraphKeys(object, { slotIndex, frames });
    if (!result.changed) { notify(result.reason || 'The selected graph keys could not be deleted.', 'error'); return false; }
    const trackId = result.kind === 'material' ? `mesh:${object.uuid}:material:${slotIndex}`
      : `${result.kind}:${object.uuid}:transform`;
    if (selectedAnimationDopeKey?.trackId === trackId) {
      if (result.remainingFrames.length) {
        const nextFrame = [...result.remainingFrames].sort((a, b) =>
          Math.abs(a - previousActiveFrame) - Math.abs(b - previousActiveFrame) || a - b
        )[0];
        const track = getAnimationDopeSheetTracks().find(item => item.id === trackId);
        if (track) setAnimationGraphSelection(track, [nextFrame], nextFrame);
      } else {
        selectedAnimationDopeKey = null;
        selectedAnimationGraphTrackId = null;
        selectedAnimationGraphFrames = new Set();
        selectedAnimationGraphGroupSelection = [];
      }
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const label = result.kind === 'material' ? 'material ' : '';
    notify(result.remainingCount
      ? `Deleted ${result.deletedCount} ${label}graph key${result.deletedCount === 1 ? '' : 's'} · ${result.remainingCount} remain.`
      : `Deleted all ${result.deletedCount} ${label}graph keys · animation track removed.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.move', ({ object, slotIndex = null, frames = [], deltaFrames = 0 } = {}) => {
    const previousActiveFrame = selectedAnimationDopeKey?.frame;
    const result = sceneDocument.moveAnimationGraphKeys(object, { slotIndex, frames, deltaFrames });
    if (!result.changed) { notify(result.reason || 'The selected graph keys could not be moved.', 'error'); return false; }
    const trackId = result.kind === 'material' ? `mesh:${object.uuid}:material:${slotIndex}`
      : `${result.kind}:${object.uuid}:transform`;
    if (selectedAnimationDopeKey?.trackId === trackId) {
      const activeFrame = result.destinationFrames.includes(previousActiveFrame + result.frameDelta)
        ? previousActiveFrame + result.frameDelta : result.destinationFrames[0];
      setAnimationDopeKeyGroupSelection(result.destinationFrames.map(frame => ({ trackId, frame })), { trackId, frame: activeFrame });
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.frameDelta > 0 ? '+' : '';
    notify(`Moved ${result.sourceFrames.length} ${result.kind === 'material' ? 'material ' : ''}keys by ${sign}${result.frameDelta} frame${Math.abs(result.frameDelta) === 1 ? '' : 's'}.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.move_batch', ({ groups = [], deltaFrames = 0 } = {}) => {
    const result = sceneDocument.moveAnimationGraphKeyGroups(groups, deltaFrames);
    if (!result.changed) { notify(result.reason || 'The selected graph key groups could not be moved.', 'error'); return false; }
    const nextSelection = selectedAnimationGraphGroupSelection.map(item => ({ trackId: item.trackId, frame: item.frame + result.frameDelta }));
    const active = selectedAnimationDopeKey ? { trackId: selectedAnimationDopeKey.trackId, frame: selectedAnimationDopeKey.frame + result.frameDelta } : null;
    setAnimationDopeKeyGroupSelection(nextSelection, active);
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.frameDelta > 0 ? '+' : '';
    notify(`Moved ${result.selectedCount} keys across ${result.groups.length} ${result.family === 'material' ? 'Material' : 'Transform'} tracks by ${sign}${result.frameDelta} frame${Math.abs(result.frameDelta) === 1 ? '' : 's'} · one Undo step.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.delete_batch', ({ groups = [] } = {}) => {
    const previousActive = selectedAnimationDopeKey ? { ...selectedAnimationDopeKey } : null;
    const result = sceneDocument.deleteAnimationGraphKeyGroups(groups);
    if (!result.changed) { notify(result.reason || 'The selected graph key groups could not be deleted.', 'error'); return false; }
    const activeResult = previousActive ? result.groups.find(item => item.trackId === previousActive.trackId) : null;
    const reanchor = activeResult?.remainingFrames?.length ? activeResult
      : result.groups.find(item => item.remainingFrames?.length);
    selectedAnimationGraphGroupSelection = [];
    selectedAnimationDopeKey = null;
    selectedAnimationGraphTrackId = null;
    selectedAnimationGraphFrames = new Set();
    if (reanchor?.remainingFrames?.length) {
      const track = getAnimationDopeSheetTracks().find(item => item.id === reanchor.trackId);
      const anchorFrame = reanchor === activeResult ? previousActive.frame : reanchor.remainingFrames[0];
      const nearest = [...reanchor.remainingFrames].sort((a, b) => Math.abs(a - anchorFrame) - Math.abs(b - anchorFrame) || a - b)[0];
      if (track) setAnimationDopeKeyGroupSelection([{ trackId: track.id, frame: nearest }], { trackId: track.id, frame: nearest });
    }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    notify(`Deleted ${result.selectedCount} keys across ${result.groups.length} ${result.family === 'material' ? 'Material' : 'Transform'} tracks · one Undo step.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.duplicate_batch', ({ groups = [] } = {}) => {
    const previousActive = selectedAnimationDopeKey ? { ...selectedAnimationDopeKey } : null;
    const result = sceneDocument.duplicateAnimationGraphKeyGroups(groups);
    if (!result.changed) { notify(result.reason || 'The selected graph key groups could not be duplicated.', 'error'); return false; }
    const nextSelection = result.groups.flatMap(item => item.destinationFrames.map(frame => ({ trackId: item.trackId, frame })));
    const activeGroup = previousActive ? result.groups.find(item => item.trackId === previousActive.trackId) : null;
    const preferredFrame = previousActive ? previousActive.frame + result.frameDelta : null;
    const preferredActive = activeGroup?.destinationFrames.includes(preferredFrame)
      ? { trackId: activeGroup.trackId, frame: preferredFrame } : null;
    setAnimationDopeKeyGroupSelection(nextSelection, preferredActive);
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.frameDelta > 0 ? '+' : '';
    notify(`Duplicated ${result.selectedCount} keys across ${result.groups.length} ${result.family === 'material' ? 'Material' : 'Transform'} tracks ${sign}${result.frameDelta} frames · copies selected · one Undo step.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.value_transform', ({ object, slotIndex = null, frames = [], channels = [], valueDelta = 0 } = {}) => {
    const result = sceneDocument.transformAnimationGraphKeyValues(object, { slotIndex, frames, channels, valueDelta });
    if (!result.changed) { notify(result.reason || 'The selected graph key values could not be changed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.valueDelta > 0 ? '+' : '';
    const delta = Number(result.valueDelta.toPrecision(4));
    notify(`Shifted ${result.changedCount} selected key${result.changedCount === 1 ? '' : 's'} by ${sign}${delta} across ${result.channels.length} ${result.kind === 'material' ? 'material ' : ''}channel${result.channels.length === 1 ? '' : 's'}.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.keys.value_transform_batch', ({ groups = [], channels = [], valueDelta = 0 } = {}) => {
    const result = sceneDocument.transformAnimationGraphKeyValueGroups(groups, { channels, valueDelta });
    if (!result.changed) { notify(result.reason || 'The selected graph key groups could not be adjusted.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimationTimelineUI();
    refreshAnimatedMaterialControls();
    const sign = result.valueDelta > 0 ? '+' : '';
    const delta = Number(result.valueDelta.toPrecision(4));
    notify(`Shifted ${result.selectedCount} keys across ${result.groups.length} ${result.family === 'material' ? 'Material' : 'Transform'} tracks by ${sign}${delta} across ${result.channels.length} compatible channels · one Undo step.`, 'success');
    return true;
  });

  commandBus.register('animation.graph.handle.set', ({ object, slotIndex = null, frame, channel, side, handle } = {}) => {
    const result = sceneDocument.setAnimationGraphHandle(object, { slotIndex, frame, channel, side, handle });
    if (!result.changed) { notify(result.reason || 'The animation graph handle could not be changed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimatedMaterialControls();
    refreshAnimationTimelineUI();
    notify(`Updated ${channel} ${side} Bezier handle · frame ${frame}.`, 'success');
    return true;
  });
  commandBus.register('animation.graph.handle_mode.set', ({ mode } = {}) => {
    const track = getSelectedAnimationGraphTrack();
    const selected = selectedAnimationDopeKey;
    if (!track || !selected) { notify('Select an animated key in the Dope Sheet first.', 'error'); return false; }
    const result = sceneDocument.setAnimationGraphHandleMode(track.object, {
      slotIndex: track.slotIndex, frame: selected.frame, channel: $('#animation-graph-channel')?.value, mode
    });
    if (!result.changed) { notify(result.reason || 'The selected key handle mode could not be changed.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimatedMaterialControls();
    refreshAnimationTimelineUI();
    notify(`Set ${result.channel} ${String(result.mode).toLowerCase().replaceAll('_', ' ')} handle mode.`, 'success');
    return true;
  });
  commandBus.register('animation.graph.handles.reset', ({ object, slotIndex = null, frame, channel, side = 'both' } = {}) => {
    const result = sceneDocument.resetAnimationGraphHandles(object, { slotIndex, frame, channel, side });
    if (!result.changed) { notify(result.reason || 'The selected curve handles could not be reset.', 'error'); return false; }
    sceneDocument.applyTransformAnimation(animationCurrentFrame);
    refreshAnimatedMaterialControls();
    refreshAnimationTimelineUI();
    notify(`Reset ${channel} curve handles to automatic Bezier positions.`, 'success');
    return true;
  });
  commandBus.register('sculpt.stroke', async ({ mesh, samples, settings, symmetryPlanes } = {}) => {
    if (sceneDocument.mode !== 'object' || !mesh || mesh !== sceneDocument.activeObject || !mesh.userData?.hem || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) return false;
    if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
      notify('Disable active modifiers before sculpting the editable base mesh.', 'error');
      return false;
    }
    if (activeSculptRemeshJob) return false;
    mesh.updateWorldMatrix(true, false);
    const source = mesh.userData.hem;
    const worldPositions = source.positions.map(position => new THREE.Vector3(...position).applyMatrix4(mesh.matrixWorld).toArray());
    const result = applySculptStroke({ positions: worldPositions, faces: source.faces, samples, settings, symmetryPlanes });
    if (!result.changed) {
      if (result.reason) notify(result.reason, 'error');
      return false;
    }

    const inverseWorld = mesh.matrixWorld.clone().invert();
    const strokedLocalPositions = result.positions.map(position => new THREE.Vector3(...position).applyMatrix4(inverseWorld).toArray());
    let committedMesh = source;
    let localizedDetailResult = null;
    let localizedDetailApplied = false;
    if (settings?.localizedDetail === true) {
      // Build the triangulated stroke candidate privately. Only edges close to
      // the brush path are refined; the rest of each untouched source polygon
      // remains as-is. The worker result is validated before scene mutation.
      const strokedHem = new HalfEdgeMesh(strokedLocalPositions, source.faces);
      const triangles = [], triangleFaceIds = [];
      for (let faceId = 0; faceId < strokedHem.faces.length; faceId++) {
        const faceTriangles = strokedHem.triangulateFace(faceId);
        if (!faceTriangles.length) {
          localizedDetailResult = { changed: false, reason: 'A source face could not be triangulated safely; the brush movement was kept without adding topology.' };
          break;
        }
        for (const triangle of faceTriangles) {
          triangles.push(triangle);
          triangleFaceIds.push(faceId);
        }
      }
      if (!localizedDetailResult) {
        status('Localized Detail · refining nearby oversized edges in the background…');
        try {
          localizedDetailResult = await runSculptTopologyWorker({
            positions: result.positions,
            faces: source.faces,
            triangles,
            triangleFaceIds,
            samples,
            radius: settings.radius,
            symmetry: settings.symmetry,
            symmetryPlanes
          });
        } catch (error) {
          if (error?.name === 'AbortError') {
            status('Localized Detail cancelled · original mesh kept');
            return false;
          }
          localizedDetailResult = { changed: false, reason: `Localized detail worker failed: ${error?.message || String(error)}. The brush movement was kept without extra topology.` };
        }
      }
      if (localizedDetailResult?.changed) {
        const refinedLocalPositions = localizedDetailResult.positions.map(position => new THREE.Vector3(...position).applyMatrix4(inverseWorld).toArray());
        const candidate = new HalfEdgeMesh(refinedLocalPositions, localizedDetailResult.faces);
        const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
        if (report.valid) {
          committedMesh = candidate;
          committedMesh.selectionMode = 'face';
          committedMesh.vertexSelection.clear();
          committedMesh.edgeSelection.clear();
          committedMesh.faceSelection.clear();
          localizedDetailApplied = true;
        } else {
          localizedDetailResult = { changed: false, reason: 'Localized detail candidate failed topology validation; the brush movement was kept without adding topology.' };
        }
      }
      if (!localizedDetailApplied) source.positions = strokedLocalPositions;
    } else {
      source.positions = strokedLocalPositions;
    }

    // This is the only live-scene mutation. CommandBus captures one before
    // snapshot and one after snapshot, so brush + remesh undo as a single edit.
    mesh.userData.hem = committedMesh;
    sceneDocument.updateMesh(mesh);
    refresh();
    const brushName = ({ draw: 'Draw', smooth: 'Smooth', inflate: 'Inflate', flatten: 'Flatten', pinch: 'Pinch', grab: 'Grab' })[result.settings.brush] || 'Sculpt';
    if (localizedDetailApplied) {
      notify(`${brushName} + Local Detail · ${localizedDetailResult.refinedEdges} edges refined · ${localizedDetailResult.addedVertices} new vertices · one Undo step`, 'success');
      status('Localized Detail complete · distant mesh regions unchanged');
    } else if (settings?.localizedDetail === true) {
      notify(`${brushName} stroke · ${result.affectedVertices} vertices · no extra topology`, 'success');
      if (localizedDetailResult?.reason) status(localizedDetailResult.reason);
    } else {
      notify(`${brushName} stroke · ${result.affectedVertices} vertices`, 'success');
    }
    return true;
  });
  commandBus.register('sculpt.voxel_remesh', async ({ mesh, resolution = 32 } = {}) => {
    if (sceneDocument.mode !== 'object' || !mesh || mesh !== sceneDocument.activeObject || !mesh.userData?.hem || !isObjectHierarchyVisible(mesh) || mesh.userData.selectionLocked === true || !sceneDocument.selectedObjects.has(mesh)) {
      notify('Select one visible, unlocked mesh in Object Mode before voxel remeshing.', 'error');
      return false;
    }
    if ((mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false)) {
      notify('Disable active modifiers before voxel remeshing the editable base mesh.', 'error');
      return false;
    }
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the current operation before voxel remeshing.', 'error');
      return false;
    }
    if (activeSculptRemeshJob) return false;
    if (sculptSession) cancelSculptStroke();
    const source = mesh.userData.hem;
    const triangles = source.faces.flatMap((_, faceId) => source.triangulateFace(faceId));
    if (triangles.length < 4) {
      notify('Voxel Remesh needs a closed mesh with valid triangulated faces.', 'error');
      return false;
    }
    status('Voxel Remesh · building a watertight voxel surface in the background…');
    try {
      const result = await runSculptRemeshWorker({ positions: source.positions, triangles, settings: { resolution } });
      if (!result?.changed) {
        notify(result?.reason || 'Voxel Remesh could not rebuild this mesh.', 'error');
        status('Voxel Remesh rejected · source mesh kept');
        return false;
      }
      const candidate = new HalfEdgeMesh(result.positions, result.faces);
      const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
      if (!report.valid) {
        notify('Voxel Remesh output failed topology validation. The original mesh was kept.', 'error');
        return false;
      }
      candidate.selectionMode = 'face';
      candidate.vertexSelection.clear();
      candidate.edgeSelection.clear();
      candidate.faceSelection.clear();
      mesh.userData.hem = candidate;
      sceneDocument.updateMesh(mesh);
      refresh();
      notify(`Voxel Remesh · ${result.outputVertices.toLocaleString()} vertices · ${result.outputFaces.toLocaleString()} triangles · one Undo step`, 'success');
      status(`Voxel Remesh complete · ${result.settings.resolution} resolution · ${result.voxelSize.toFixed(4)} voxel size`);
      return true;
    } catch (error) {
      if (error?.name === 'AbortError') {
        status('Voxel Remesh cancelled · original mesh kept');
        return false;
      }
      throw error;
    }
  });
  commandBus.register('object.add_primitive', ({ primitive = 'cube' }) => { const mesh = sceneDocument.addPrimitive(primitive); refresh(); viewport.frame(mesh); return mesh; });
  commandBus.register('vertex_group.add', ({ mesh = sceneDocument.activeObject, name = '' } = {}) => {
    const result = sceneDocument.createVertexGroup(mesh, name || 'Vertex Group');
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    activeVertexGroupId = result.group.id;
    refresh();
    status(`Added vertex group · ${result.group.name}`);
    return result;
  });
  commandBus.register('vertex_group.update', ({ mesh = sceneDocument.activeObject, groupId = activeVertexGroupId, settings = {} } = {}) => {
    const result = sceneDocument.updateVertexGroup(mesh, groupId, settings);
    if (!result.changed) { if (result.reason && !/already has those settings/i.test(result.reason)) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Updated vertex group · ${result.group.name}`);
    return result;
  });
  commandBus.register('vertex_group.remove', ({ mesh = sceneDocument.activeObject, groupId = activeVertexGroupId } = {}) => {
    const result = sceneDocument.removeVertexGroup(mesh, groupId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    if (activeVertexGroupId === result.removedGroupId) activeVertexGroupId = null;
    refresh();
    status('Removed vertex group and its weights');
    return result;
  });
  commandBus.register('vertex_group.assign', ({ mesh = sceneDocument.activeObject, groupId = activeVertexGroupId, weight = 1 } = {}) => {
    const result = sceneDocument.assignVertexGroupWeight(mesh, groupId, weight);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    status(weight <= 0
      ? `Removed ${result.assignedCount} vertex weight assignment(s)`
      : `Assigned ${result.weight.toFixed(2)} to ${result.assignedCount} selected vertex/vertices`);
    return result;
  });
  commandBus.register('vertex_group.select_vertices', ({ mesh = sceneDocument.activeObject, groupId = activeVertexGroupId, minimumWeight = 0.001 } = {}) => {
    const result = sceneDocument.selectVertexGroupVertices(mesh, groupId, minimumWeight);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Selected ${result.count} weighted vertices · Vertex Select`);
    return result;
  }, { recordUndo: false });

  commandBus.register('armature.add', ({ name = 'Armature' } = {}) => {
    const result = sceneDocument.addArmature({ name });
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status(`Added ${result.armature.name} · editable rig guide`);
    return result;
  });
  commandBus.register('armature.rename', ({ armatureId = sceneDocument.activeArmatureId, name = '' } = {}) => {
    const result = sceneDocument.updateArmature(armatureId, { name });
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Renamed armature · ${result.armature.name}`);
    return result;
  });
  commandBus.register('armature.remove', ({ armatureId = sceneDocument.activeArmatureId } = {}) => {
    const result = sceneDocument.removeArmature(armatureId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status(`Removed ${result.armature.name}`);
    return result;
  });
  commandBus.register('armature.bone.select', ({ armatureId = sceneDocument.activeArmatureId, boneId = null } = {}) => {
    if (sceneDocument.mode !== 'object' || viewport.renderCaptureActive || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || animationPlaybackActive) return false;
    const selected = sceneDocument.setActiveArmature(armatureId, boneId);
    if (!selected) return false;
    refreshArmatureRigUI();
    const bone = selected.bones.find(item => item.id === sceneDocument.activeArmatureBoneId);
    status(`Selected ${selected.name} · ${bone?.name || 'No active bone'}`);
    return { armatureId: selected.id, boneId: sceneDocument.activeArmatureBoneId };
  }, { recordUndo: false });
  commandBus.register('armature.bone.add', ({ armatureId = sceneDocument.activeArmatureId, parentId = null, connected = false, name = '' } = {}) => {
    const result = sceneDocument.addArmatureBone(armatureId, parentId, { connected, name });
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status(`Added bone ${result.bone.name}`);
    return result;
  });
  commandBus.register('armature.bone.update', ({ armatureId = sceneDocument.activeArmatureId, boneId = sceneDocument.activeArmatureBoneId, settings = {} } = {}) => {
    const result = sceneDocument.updateArmatureBone(armatureId, boneId, settings, {
      frame: animationCurrentFrame,
      autoKey: sceneDocument.getAnimationSettings().autoKey
    });
    if (!result.changed) { if (result.reason && !/already has those settings/i.test(result.reason)) notify(result.reason, 'error'); return false; }
    refresh();
    status(result.keyed
      ? `Updated ${result.bone.name} · bone key at frame ${Math.round(animationCurrentFrame)}`
      : `Updated bone ${result.bone.name} · pose guide rebuilt`);
    return result;
  });
  commandBus.register('armature.bone.key_insert', ({ armatureId = sceneDocument.activeArmatureId, boneId = sceneDocument.activeArmatureBoneId, frame = animationCurrentFrame } = {}) => {
    const result = sceneDocument.setArmatureBoneKeyframe(armatureId, boneId, frame);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Inserted ${result.bone.name} pose key · frame ${result.keyframe.frame}`);
    return result;
  });
  commandBus.register('armature.bone.key_remove', ({ armatureId = sceneDocument.activeArmatureId, boneId = sceneDocument.activeArmatureBoneId, frame = animationCurrentFrame } = {}) => {
    const result = sceneDocument.removeArmatureBoneKeyframe(armatureId, boneId, frame);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Removed ${result.bone.name} pose key · frame ${result.frame}`);
    return result;
  });
  commandBus.register('armature.bone.action.create', ({ armatureId = sceneDocument.activeArmatureId, name = 'Bone Action' } = {}) => {
    const result = sceneDocument.createArmatureBoneAction(armatureId, name);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-action-select');
    if (selector) selector.value = result.action.id;
    refreshArmatureRigUI();
    status(`Created Bone Action · ${result.action.name} · ${result.action.tracks.length} bone tracks`);
    return result;
  });
  commandBus.register('armature.bone.action.rename', ({ armatureId = sceneDocument.activeArmatureId, actionId, name } = {}) => {
    const result = sceneDocument.renameArmatureBoneAction(armatureId, actionId, name);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-action-select');
    if (selector) selector.value = result.action.id;
    refreshArmatureRigUI();
    status(`Renamed Bone Action · ${result.action.name}`);
    return result;
  });
  commandBus.register('armature.bone.action.delete', ({ armatureId = sceneDocument.activeArmatureId, actionId } = {}) => {
    const result = sceneDocument.deleteArmatureBoneAction(armatureId, actionId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status('Deleted Bone Action');
    return result;
  });
  commandBus.register('armature.bone.nla.add', ({ armatureId = sceneDocument.activeArmatureId, actionId, settings = {} } = {}) => {
    const result = sceneDocument.appendArmatureBoneNLAStrip(armatureId, actionId, settings);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-nla-strip-select');
    if (selector) selector.value = result.strip.id;
    refreshArmatureRigUI();
    status(`Added Bone NLA strip · ${result.strip.name}`);
    return result;
  });
  commandBus.register('armature.bone.nla.update', ({ armatureId = sceneDocument.activeArmatureId, stripId, settings = {} } = {}) => {
    const result = sceneDocument.updateArmatureBoneNLAStrip(armatureId, stripId, settings);
    if (!result.changed) { if (result.reason && !/already has those settings/i.test(result.reason)) notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-nla-strip-select');
    if (selector) selector.value = result.strip.id;
    refreshArmatureRigUI();
    status(`Updated Bone NLA strip · ${result.strip.name}`);
    return result;
  });
  commandBus.register('armature.bone.nla.envelope_key.set', ({ armatureId = sceneDocument.activeArmatureId, stripId, boneId, channel, frame = animationCurrentFrame, value = 1, interpolation = 'LINEAR' } = {}) => {
    const result = sceneDocument.setArmatureBoneNLAEnvelopeKey(armatureId, stripId, boneId, channel, frame, value, interpolation);
    if (!result.changed) { if (result.reason && !/already has those settings/i.test(result.reason)) notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-nla-strip-select');
    if (selector) selector.value = result.strip.id;
    refreshArmatureRigUI();
    status(`Set Bone NLA envelope · ${boneId} · ${channel} · frame ${result.key.frame}`);
    return result;
  });
  commandBus.register('armature.bone.nla.envelope_key.move', ({ armatureId = sceneDocument.activeArmatureId, stripId, boneId, channel, sourceFrame, destinationFrame, value } = {}) => {
    const result = sceneDocument.moveArmatureBoneNLAEnvelopeKey(armatureId, stripId, boneId, channel, sourceFrame, destinationFrame, value);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    selectedAnimationBoneNlaGraphKeyFrame = result.key.frame;
    sceneDocument.applyArmatureBoneAnimation(animationCurrentFrame);
    refresh();
    const selector = $('#armature-bone-nla-strip-select');
    if (selector) selector.value = result.strip.id;
    refreshArmatureRigUI();
    refreshAnimationGraphEditor();
    status(`Moved Bone NLA envelope key · ${channel} · frame ${result.key.frame} · ${(result.key.value * 100).toFixed(1)}%`);
    return result;
  });
  commandBus.register('armature.bone.nla.envelope_key.remove', ({ armatureId = sceneDocument.activeArmatureId, stripId, boneId, channel, frame = animationCurrentFrame } = {}) => {
    const result = sceneDocument.removeArmatureBoneNLAEnvelopeKey(armatureId, stripId, boneId, channel, frame);
    if (!result.changed) { if (result.reason) notify(result.reason, 'error'); return false; }
    refresh();
    const selector = $('#armature-bone-nla-strip-select');
    if (selector) selector.value = result.strip.id;
    refreshArmatureRigUI();
    status(`Removed Bone NLA envelope key · frame ${result.frame}`);
    return result;
  });
  commandBus.register('armature.bone.nla.remove', ({ armatureId = sceneDocument.activeArmatureId, stripId } = {}) => {
    const result = sceneDocument.removeArmatureBoneNLAStrip(armatureId, stripId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status('Removed Bone NLA strip');
    return result;
  });
  commandBus.register('armature.ik.select', ({ armatureId = sceneDocument.activeArmatureId, constraintId = null } = {}) => {
    if (sceneDocument.mode !== 'object' || viewport.renderCaptureActive || animationPlaybackActive) return false;
    const selected = sceneDocument.setActiveArmatureIKConstraint(armatureId, constraintId);
    refreshArmatureRigUI();
    return selected || false;
  }, { recordUndo: false });
  commandBus.register('armature.ik.add', ({ armatureId = sceneDocument.activeArmatureId, endBoneId = sceneDocument.activeArmatureBoneId } = {}) => {
    const result = sceneDocument.addArmatureTwoBoneIK(armatureId, endBoneId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status(`Added two-bone IK · ${result.constraint.name}`);
    return result;
  });
  commandBus.register('armature.ik.update', ({ armatureId = sceneDocument.activeArmatureId, constraintId = sceneDocument.activeArmatureIKConstraintId, settings = {} } = {}) => {
    const result = sceneDocument.updateArmatureIKConstraint(armatureId, constraintId, settings);
    if (!result.changed) { if (result.reason && !/already has those settings/i.test(result.reason)) notify(result.reason, 'error'); return false; }
    refresh();
    status(`Updated two-bone IK · ${result.constraint.name}`);
    return result;
  });
  commandBus.register('armature.ik.remove', ({ armatureId = sceneDocument.activeArmatureId, constraintId = sceneDocument.activeArmatureIKConstraintId } = {}) => {
    const result = sceneDocument.removeArmatureIKConstraint(armatureId, constraintId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status('Removed two-bone IK constraint');
    return result;
  });
  commandBus.register('armature.bone.reparent', ({ armatureId = sceneDocument.activeArmatureId, boneId = sceneDocument.activeArmatureBoneId, parentId = null, connected = false } = {}) => {
    const result = sceneDocument.reparentArmatureBone(armatureId, boneId, parentId, connected);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status(`Updated hierarchy for ${result.bone.name}`);
    return result;
  });
  commandBus.register('armature.bone.remove', ({ armatureId = sceneDocument.activeArmatureId, boneId = sceneDocument.activeArmatureBoneId } = {}) => {
    const result = sceneDocument.removeArmatureBone(armatureId, boneId);
    if (!result.changed) { notify(result.reason, 'error'); return false; }
    refresh();
    status('Removed bone · remaining hierarchy preserved');
    return result;
  });
  commandBus.register('scene.ground.add', ({ size } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a Ground surface.', 'error');
      return false;
    }
    const ground = sceneDocument.addGround({ size });
    refresh();
    status(`Added ${ground.name} · editable shadow-receiving surface`);
    return ground;
  });
  commandBus.register('object.set_ground_size', ({ object = sceneDocument.activeObject, size } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setGroundSize(object, size);
    if (!updated) return false;
    refresh();
    status(`Ground size · ${updated.size.toFixed(0)} × ${updated.size.toFixed(0)} units`);
    return updated;
  });
  commandBus.register('object.set_ground_cover', ({ object = sceneDocument.activeObject, settings = {} } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setGroundCoverSettings(settings, object);
    if (!updated) return false;
    viewport.invalidateGroundCoverRegistry();
    refresh();
    status(`Ground cover · ${updated.enabled ? `${updated.style} · ${updated.density.toFixed(2)}× density` : 'Off'}`);
    return updated;
  });
  commandBus.register('object.set_ground_terrain', ({ object = sceneDocument.activeObject, shape = 'flat', height } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setGroundTerrain(shape, height, object);
    if (!updated) return false;
    refresh();
    status(`Ground terrain · ${updated.label} · ${updated.shape === 'flat' ? 'micro-relief' : `${updated.height.toFixed(2)} local-unit relief setting`}`);
    return updated;
  });
  commandBus.register('scene.ground.reground_environment', ({ ground = sceneDocument.activeObject, alignToSurface = false } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.regroundEnvironmentOnGround(ground, { alignToSurface });
    if (!updated) return false;
    refresh();
    return updated;
  });
  commandBus.register('object.set_ground_surface_preset', ({ object = sceneDocument.activeObject, preset = 'neutral' } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setGroundSurfacePreset(preset, object);
    if (!updated) return false;
    refresh();
    status(`Ground preset · ${updated.label} · Base Color / Roughness only`);
    return updated;
  });
  commandBus.register('object.set_ground_surface_layers', ({ object = sceneDocument.activeObject, profile = 'off', strength = 1, controls = null } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setGroundSurfaceLayers(profile, strength, object, controls);
    if (!updated) return false;
    refresh();
    status(`Ground terrain layers · ${updated.label} · ${updated.strength.toFixed(2)}× blend`);
    return updated;
  });

  commandBus.register('object.paint_ground_surface_layer', ({ object = sceneDocument.activeObject, points = [], radius = 2, strength = 0.65, mode = 'paint', profile } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const result = sceneDocument.paintGroundSurfaceLayer(object, points, { radius, strength, mode });
    if (!result) return false;
    refresh();
    const action = result.mode === 'erase' ? 'Erased' : 'Painted';
    status(`${action} Ground layer coverage · ${result.changedPixels.toLocaleString()} mask pixels · one Undo step`);
    return result;
  });
  commandBus.register('scene.water.add', ({ size } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a Water surface.', 'error');
      return false;
    }
    const water = sceneDocument.addWater({ size });
    refresh();
    status(`Added ${water.name} · glossy water surface preview`);
    return water;
  });
  commandBus.register('object.set_water_size', ({ object = sceneDocument.activeObject, size } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterSize(object, size);
    if (!updated) return false;
    refresh();
    status(`Water size · ${updated.size.toFixed(0)} × ${updated.size.toFixed(0)} units`);
    return updated;
  });
  commandBus.register('object.set_water_animation', ({ object = sceneDocument.activeObject, enabled, speed } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const previousSettings = readWaterAnimationSettings(object);
    if (previousSettings && viewport.waterAnimationMeshes.includes(object)) {
      viewport.advanceAnimatedWaterClock(object, performance.now(), previousSettings.enabled, previousSettings.speed);
    }
    const updated = sceneDocument.setWaterAnimation(object, { enabled, speed });
    if (!updated) return false;
    if (!updated.enabled) viewport.resetAnimatedWaterSurface(object);
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(updated.enabled ? `Water waves · animated at ${updated.speed.toFixed(2)}× speed` : 'Water waves · paused');
    return updated;
  });

  commandBus.register('object.set_water_foam_strength', ({ object = sceneDocument.activeObject, strength } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { foamStrength: strength });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water crest foam · ${Math.round(updated.foamStrength * 100)}% strength`);
    return updated;
  });

  commandBus.register('object.set_water_shoreline_foam_strength', ({ object = sceneDocument.activeObject, strength } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { shorelineFoamStrength: strength });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water shoreline foam · ${Math.round(updated.shorelineFoamStrength * 100)}% strength`);
    return updated;
  });

  commandBus.register('object.set_water_shoreline_foam_width', ({ object = sceneDocument.activeObject, width } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { shorelineFoamWidth: width });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water shoreline foam width · ${Math.round(updated.shorelineFoamWidth * 100)}%`);
    return updated;
  });

  commandBus.register('object.set_water_shoreline_foam_patch_scale', ({ object = sceneDocument.activeObject, scale } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { shorelineFoamPatchScale: scale });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water shoreline foam patch size · ${Math.round(updated.shorelineFoamPatchScale * 100)}%`);
    return updated;
  });

  commandBus.register('object.set_water_current', ({ object = sceneDocument.activeObject, direction, strength } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { currentDirection: direction, currentStrength: strength });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water current · ${Math.round(updated.currentDirection)}° · ${updated.currentStrength.toFixed(2)}×`);
    return updated;
  });

  commandBus.register('object.set_water_wave_choppiness', ({ object = sceneDocument.activeObject, choppiness } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveChoppiness: choppiness });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave choppiness · ${updated.waveChoppiness.toFixed(2)}×`);
    return updated;
  });

  commandBus.register('object.set_water_wave_length', ({ object = sceneDocument.activeObject, waveLength } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveLength });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave length · ${updated.waveLength.toFixed(2)}×`);
    return updated;
  });

  commandBus.register('object.set_water_wave_profile_sharpness', ({ object = sceneDocument.activeObject, sharpness } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveProfileSharpness: sharpness });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water profile sharpness · ${Math.round(updated.waveProfileSharpness * 100)}%`);
    return updated;
  });

  commandBus.register('object.set_water_wave_direction', ({ object = sceneDocument.activeObject, direction } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveDirection: direction });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave direction · ${Math.round(updated.waveDirection)}°`);
    return updated;
  });

  commandBus.register('object.set_water_wave_amplitude', ({ object = sceneDocument.activeObject, amplitude } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveAmplitude: amplitude });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave amplitude · ${updated.waveAmplitude.toFixed(2)}×`);
    return updated;
  });

  commandBus.register('object.set_water_wave_turbulence', ({ object = sceneDocument.activeObject, turbulence } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { waveTurbulence: turbulence });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave turbulence · ${Math.round(updated.waveTurbulence * 100)}%`);
    return updated;
  });

  commandBus.register('object.set_water_wave_phase_offset', ({ object = sceneDocument.activeObject, phaseOffset } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setWaterAnimation(object, { wavePhaseOffset: phaseOffset });
    if (!updated) return false;
    viewport.invalidateAnimatedWaterSurfaces();
    refresh();
    status(`Water wave phase offset · ${Math.round(updated.wavePhaseOffset)}°`);
    return updated;
  });

  commandBus.register('object.set_vegetation_wind', ({ object = sceneDocument.activeObject, enabled, speed, strength } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const previousSettings = readVegetationWindSettings(object);
    if (previousSettings && viewport.vegetationWindMeshes.includes(object)) {
      viewport.advanceVegetationWindClock(object, performance.now(), previousSettings.enabled, previousSettings.speed);
    }
    const updated = sceneDocument.setVegetationWind(object, { enabled, speed, strength });
    if (!updated) return false;
    if (!updated.enabled) viewport.resetAnimatedVegetationMesh(object);
    viewport.invalidateVegetationWindRegistry();
    refresh();
    status(updated.enabled ? `Vegetation wind · ${updated.strength.toFixed(2)} strength · ${updated.speed.toFixed(2)}× speed` : 'Vegetation wind · paused');
    return updated;
  });
  commandBus.register('scene.structure.add', ({ kind = 'wall', dimensions } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a Structure.', 'error');
      return false;
    }
    const structure = sceneDocument.addStructure(kind, { dimensions });
    refresh();
    viewport.frame(structure);
    status(`Added ${structure.name} · editable ${kind} blockout`);
    return structure;
  });
  commandBus.register('scene.rock.add', ({ kind = 'boulder', seed = Date.now() } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a rock.', 'error');
      return false;
    }
    const rock = sceneDocument.addRock(kind, { seed });
    refresh();
    viewport.frame(rock);
    status(`Added ${rock.name} · editable low-poly stone`);
    return rock;
  });
  commandBus.register('scene.rock.scatter', (payload = {}) => {
    const { count = 10, radius = 18, kind = 'mixed', seed = Date.now() } = payload;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before scattering rocks.', 'error');
      return false;
    }
    const scatter = sceneDocument.addRockScatter({ count, radius, kind, seed });
    if (!scatter?.rocks?.length) {
      if (scatter?.skippedOutsideGround) notify('No rock scatter points landed inside a visible Ground surface.', 'error');
      return false;
    }
    payload.count = scatter.count;
    refresh();
    viewport.frameObjects(scatter.rocks);
    status(`Scattered ${scatter.count} ${scatter.kind === 'mixed' ? 'mixed' : scatter.kind} rocks${scatter.skippedOutsideGround ? ` · ${scatter.skippedOutsideGround} outside Ground omitted` : ''} · individually editable · one Undo step`);
    return scatter;
  });

  commandBus.register('scene.flower.add', ({ kind = 'daisy', seed = Date.now() } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a flower.', 'error');
      return false;
    }
    const flower = sceneDocument.addFlower(kind, { seed });
    refresh();
    viewport.frame(flower);
    status(`Added ${flower.name} · editable wildflower with three material slots`);
    return flower;
  });
  commandBus.register('scene.flower.scatter', (payload = {}) => {
    const { count = 16, radius = 18, kind = 'mixed', seed = Date.now() } = payload;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before scattering flowers.', 'error');
      return false;
    }
    const scatter = sceneDocument.addFlowerScatter({ count, radius, kind, seed });
    if (!scatter?.flowers?.length) {
      if (scatter?.skippedOutsideGround) notify('No flower scatter points landed inside a visible Ground surface.', 'error');
      return false;
    }
    payload.count = scatter.count;
    refresh();
    viewport.frameObjects(scatter.flowers);
    status(`Scattered ${scatter.count} ${scatter.kind === 'mixed' ? 'mixed' : scatter.kind} flowers${scatter.skippedOutsideGround ? ` · ${scatter.skippedOutsideGround} outside Ground omitted` : ''} · petals sway in wind · one Undo step`);
    return scatter;
  });

  commandBus.register('scene.tree.add', ({ kind = 'pine' } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a tree.', 'error');
      return false;
    }
    const tree = sceneDocument.addTree(kind);
    refresh();
    viewport.frame(tree);
    status(`Added ${tree.name} · low-poly editable tree`);
    return tree;
  });

  commandBus.register('scene.grass.add', ({ seed = Date.now() } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding grass.', 'error');
      return false;
    }
    const grass = sceneDocument.addGrass({ seed });
    refresh();
    viewport.frame(grass);
    status(`Added ${grass.name} · editable grass clump`);
    return grass;
  });
  commandBus.register('scene.grass.scatter', (payload = {}) => {
    const { count = 16, radius = 18, seed = Date.now() } = payload;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before scattering grass.', 'error');
      return false;
    }
    const scatter = sceneDocument.addGrassScatter({ count, radius, seed });
    if (!scatter?.tufts?.length) {
      if (scatter?.skippedOutsideGround) notify('No grass scatter points landed inside a visible Ground surface.', 'error');
      return false;
    }
    payload.count = scatter.count;
    refresh();
    viewport.frameObjects(scatter.tufts);
    status(`Scattered ${scatter.count} editable grass tufts${scatter.skippedOutsideGround ? ` · ${scatter.skippedOutsideGround} outside Ground omitted` : ''} · one Undo step`);
    return scatter;
  });

  commandBus.register('scene.biome.scatter', (payload = {}) => {
    const settings = normalizeBiomeScatterOptions(payload);
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before creating a biome.', 'error');
      return false;
    }
    const biome = sceneDocument.addBiomeScatter(settings);
    if (!biome?.objects?.length) {
      if (biome?.skippedOutsideGround) notify('No biome scatter points landed inside a visible Ground surface.', 'error');
      return false;
    }
    Object.assign(payload, {
      biome: biome.biome,
      count: biome.count,
      counts: biome.counts,
      density: biome.density,
      radius: biome.radius,
      seed: biome.seed
    });
    const summary = Object.entries(biome.counts)
      .filter(([, count]) => count > 0)
      .map(([type, count]) => `${count} ${type}`)
      .join(' · ');
    refresh();
    viewport.frameObjects(biome.objects);
    status(`Created ${BIOME_SCATTER_PRESETS[biome.biome].label} biome · ${summary}${biome.skippedOutsideGround ? ` · ${biome.skippedOutsideGround} outside Ground omitted` : ''} · individually editable · one Undo step`);
    return biome;
  });

  commandBus.register('scene.tree.scatter', (payload = {}) => {
    const { count = 12, radius = 18, kind = 'mixed', seed = Date.now() } = payload;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before scattering trees.', 'error');
      return false;
    }
    const grove = sceneDocument.addTreeScatter({ count, radius, kind, seed });
    if (!grove?.trees?.length) {
      if (grove?.skippedOutsideGround) notify('No tree scatter points landed inside a visible Ground surface.', 'error');
      return false;
    }
    payload.count = grove.count;
    refresh();
    viewport.frameObjects(grove.trees);
    status(`Scattered ${grove.count} ${grove.kind === 'mixed' ? 'mixed' : grove.kind} trees${grove.skippedOutsideGround ? ` · ${grove.skippedOutsideGround} outside Ground omitted` : ''} · individually editable · one Undo step`);
    return grove;
  });
  commandBus.register('object.set_tree_material_color', ({ object = sceneDocument.activeObject, slot, color } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing tree colors.', 'error');
      return false;
    }
    const updated = sceneDocument.setTreeMaterialColor(slot, color, object);
    if (!updated) return false;
    refresh();
    status(`Tree ${slot === 'bark' ? 'bark' : 'foliage'} color updated`);
    return updated;
  });
  commandBus.register('object.set_structure_dimensions', ({ object = sceneDocument.activeObject, dimensions } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) return false;
    const updated = sceneDocument.setStructureDimensions(object, dimensions);
    if (!updated) return false;
    refresh();
    status(`Structure dimensions · ${updated.width.toFixed(2)} × ${updated.depth.toFixed(2)} × ${updated.height.toFixed(2)} units`);
    return updated;
  });
  commandBus.register('scene.camera.add', ({ settings = {} } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a camera.', 'error');
      return false;
    }
    const sourceView = viewport.camera;
    const camera = sceneDocument.addCamera({
      position: sourceView.position.toArray(),
      rotation: sourceView.rotation.toArray().slice(0, 3),
      fov: sourceView.fov || viewport.perspectiveFov,
      ...settings
    });
    refresh();
    status(`Added ${camera.name} · independent scene camera`);
    return camera;
  });
  commandBus.register('scene.camera.select', ({ camera } = {}) => {
    if (sceneDocument.mode === 'edit') sceneDocument.setMode('object');
    const selected = sceneDocument.setActiveCamera(camera);
    if (!selected) return false;
    refresh();
    return selected;
  }, { recordUndo: false });
  commandBus.register('scene.camera.set', ({ settings = {}, camera = sceneDocument.activeCamera } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before changing camera settings.', 'error');
      return false;
    }
    const updated = sceneDocument.setCameraSettings(settings, camera);
    if (!updated) return false;
    if (['position', 'rotation', 'scale', 'quaternion'].some(key => Object.prototype.hasOwnProperty.call(settings, key))) {
      autoKeyTransformTarget(camera);
    }
    camera.userData?.bl3ndCameraHelper?.update?.();
    refresh();
    return updated;
  });
  commandBus.register('scene.camera.set_guide_visibility', ({ camera = sceneDocument.activeCamera, visible } = {}) => {
    if (!sceneDocument.cameras.includes(camera) || typeof visible !== 'boolean') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing camera visibility.', 'error');
      return false;
    }
    const updated = sceneDocument.setCameraSettings({ guideVisible: visible }, camera);
    if (!updated) return false;
    refresh();
    status(`${visible ? 'Showing' : 'Hiding'} ${camera.name} camera guide`);
    return updated;
  });
  commandBus.register('scene.camera.rename', ({ camera = sceneDocument.activeCamera, name } = {}) => {
    if (!sceneDocument.cameras.includes(camera)) return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before renaming a camera.', 'error');
      return false;
    }
    let requestedName = name;
    if (requestedName === undefined) {
      if (typeof globalThis.prompt !== 'function') return false;
      try { requestedName = globalThis.prompt('Rename Camera', camera.name); }
      catch { return false; }
    }
    if (requestedName === null || requestedName === undefined) return false;
    const previousName = camera.name;
    const updated = sceneDocument.setCameraSettings({ name: requestedName }, camera);
    if (!updated) return false;
    refresh();
    notify(`Renamed ${previousName} to ${updated.name}.`, 'success');
    return updated;
  });
  commandBus.register('scene.camera.remove', ({ camera = sceneDocument.activeCamera } = {}) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before deleting a camera.', 'error');
      return false;
    }
    if (viewport.cameraView === camera) viewport.exitCameraView();
    const removed = sceneDocument.removeCamera(camera);
    if (!removed) return false;
    refresh();
    return true;
  });
  commandBus.register('scene.light.add', ({ type = 'point', settings = {} } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before adding a light.', 'error');
      return false;
    }
    if (sceneDocument.mode === 'edit') sceneDocument.setMode('object');
    const sourceView = viewport.camera;
    const light = sceneDocument.addLight({
      type,
      position: sourceView.position.toArray(),
      rotation: sourceView.rotation.toArray().slice(0, 3),
      ...settings
    });
    refresh();
    status(`Added ${light.name} · independent ${type} light`);
    return light;
  });
  commandBus.register('scene.light.select', ({ light } = {}) => {
    if (sceneDocument.mode === 'edit') sceneDocument.setMode('object');
    const selected = sceneDocument.setActiveLight(light);
    if (!selected) return false;
    refresh();
    return selected;
  }, { recordUndo: false });
  commandBus.register('scene.light.set', ({ settings = {}, light = sceneDocument.activeLight } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before changing light settings.', 'error');
      return false;
    }
    const updated = sceneDocument.setLightSettings(settings, light);
    if (!updated) return false;
    if (['position', 'rotation', 'scale', 'quaternion'].some(key => Object.prototype.hasOwnProperty.call(settings, key))) {
      autoKeyTransformTarget(light);
    }
    refresh();
    return updated;
  });
  commandBus.register('scene.light.set_visibility', ({ light = sceneDocument.activeLight, visible } = {}) => {
    if (!sceneDocument.lights.includes(light) || typeof visible !== 'boolean') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing light visibility.', 'error');
      return false;
    }
    const updated = sceneDocument.setLightSettings({ visible }, light);
    if (!updated) return false;
    refresh();
    status(`${visible ? 'Showing' : 'Hiding'} ${light.name}`);
    return updated;
  });
  commandBus.register('scene.light.rename', ({ light = sceneDocument.activeLight, name } = {}) => {
    if (!sceneDocument.lights.includes(light)) return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before renaming a light.', 'error');
      return false;
    }
    let requestedName = name;
    if (requestedName === undefined) {
      if (typeof globalThis.prompt !== 'function') return false;
      try { requestedName = globalThis.prompt('Rename Light', light.name); }
      catch { return false; }
    }
    if (requestedName === null || requestedName === undefined) return false;
    const previousName = light.name;
    const updated = sceneDocument.setLightSettings({ name: requestedName }, light);
    if (!updated) return false;
    refresh();
    notify(`Renamed ${previousName} to ${updated.name}.`, 'success');
    return updated;
  });
  commandBus.register('scene.light.remove', ({ light = sceneDocument.activeLight } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before deleting a light.', 'error');
      return false;
    }
    const removed = sceneDocument.removeLight(light);
    if (!removed) return false;
    refresh();
    return true;
  });
  commandBus.register('model.import', async ({ file } = {}) => {
    if (!file) return false;
    const meshes = await modelIO.importFile(file);
    const issues = meshes.reduce((sum, mesh) => sum + (mesh.userData.hem?.validateTopology().issueCount || 0), 0);
    if (issues) notify(`Imported mesh validation found ${issues} topology issue(s). Use Validate Mesh for details.`, 'error');
    refresh();
    viewport.frame(meshes[0]);
    return meshes;
  });
  commandBus.register('object.duplicate', async ({ pointer = null } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    if (modifierStack.busy) {
      notify('Cancel or finish modifier evaluation before duplicating objects.', 'error');
      return false;
    }
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before duplicating objects.', 'error');
      return false;
    }
    await checkpointCommittedSceneBeforeModal();
    const beforeSnapshot = await sceneDocument.serialize();
    const duplicates = sceneDocument.duplicateSelectedObjects();
    if (!duplicates.length) {
      const selectedSources = sceneDocument.getSelectedObjects();
      const copiedTracks = selectedSources.filter(object => normalizeTransformKeyframes(object.userData?.bl3ndTransformKeyframes).length).length;
      if (copiedTracks && sceneDocument.getAnimationTrackCount() + copiedTracks > 256) {
        notify('Duplication would exceed the 256 animated-object track limit. Remove unused animation tracks first.', 'error');
      } else notify('Select at least one visible object to duplicate.', 'error');
      return false;
    }
    setActiveTransformTool('move');
    const started = await beginTransformModal('move', pointer || viewport.getPointerOrigin?.() || ui.pointerCenter(), {
      beforeSnapshot, checkpoint: false, undoLabel: `Duplicate ${duplicates.length} Object${duplicates.length === 1 ? '' : 's'}`
    });
    if (!started) {
      await sceneDocument.restore(beforeSnapshot);
      refresh();
      return false;
    }
    ui?.closePie();
    refresh();
    status(`Duplicating ${duplicates.length} object${duplicates.length === 1 ? '' : 's'} · drag to place · X/Y/Z constrain · Enter apply · Esc cancel`);
    return true;
  }, { recordUndo: false });
  commandBus.register('scene.set_lighting', ({ settings } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before changing scene lighting.', 'error');
      return false;
    }
    const updated = sceneDocument.setLightingSettings(settings);
    if (!updated) return false;
    viewport.setLightingSettings(updated);
    refresh();
    return true;
  });
  commandBus.register('object.add_material_slot', ({ object = sceneDocument.activeObject, slotIndex = activeMaterialSlotIndex } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing material slots.', 'error');
      return false;
    }
    const result = sceneDocument.addMaterialSlot(object, slotIndex);
    if (!result?.changed) { notify(result?.reason || 'The material slot could not be duplicated.', 'error'); refresh(); return false; }
    activeMaterialSlotIndex = result.slotIndex;
    notify(`Duplicated ${result.label} on ${object.name || 'Mesh'}. Edit its Base Color or image maps to create a new material variant.`, 'success');
    refresh();
    return true;
  });
  commandBus.register('object.remove_material_slot', ({ object = sceneDocument.activeObject, slotIndex = activeMaterialSlotIndex } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing material slots.', 'error');
      return false;
    }
    const result = sceneDocument.removeMaterialSlot(object, slotIndex);
    if (!result?.changed) { notify(result?.reason || 'The material slot could not be removed.', 'error'); refresh(); return false; }
    activeMaterialSlotIndex = result.slotIndex;
    notify(`Removed material slot ${result.removedSlotIndex + 1}. Faces using it were reassigned to the nearest remaining slot.`, 'success');
    refresh();
    return true;
  });
  commandBus.register('object.move_material_slot', ({ object = sceneDocument.activeObject, slotIndex = activeMaterialSlotIndex, direction = 0 } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing material slots.', 'error');
      return false;
    }
    const result = sceneDocument.moveMaterialSlot(object, slotIndex, direction);
    if (!result?.changed) { notify(result?.reason || 'The material slot could not be moved.', 'error'); refresh(); return false; }
    activeMaterialSlotIndex = result.slotIndex;
    notify(`Moved material slot to position ${result.slotIndex + 1}. Face assignments were preserved.`, 'success');
    refresh();
    return true;
  });
  commandBus.register('object.set_material', ({ settings, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing material settings.', 'error');
      return false;
    }
    const updated = sceneDocument.setMaterialSettings(settings, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_material_slot', ({ settings, slotIndex = 0, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing material settings.', 'error');
      return false;
    }
    const updated = sceneDocument.setMaterialSlotSettings(settings, slotIndex, object);
    if (!updated) return false;
    autoKeyMaterialTarget(object, slotIndex);
    refresh();
    return true;
  });
  commandBus.register('object.set_texture_scale', ({ textureScale, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing texture scale.', 'error');
      return false;
    }
    const updated = sceneDocument.setMaterialTextureScale(textureScale, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_material_image', async ({ imageRecord = null, slotIndex = 0, channel = 'color', object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing a material image.', 'error');
      return false;
    }
    const updated = await sceneDocument.setMaterialImageTexture(imageRecord, slotIndex, object, channel);
    if (!updated) {
      notify('The image was not applied. Check the image limits and selected material slot.', 'error');
      refresh();
      return false;
    }
    refresh();
    return true;
  });
  commandBus.register('object.smart_uv_unwrap', ({ angleThreshold = 45, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before running Smart UV Unwrap.', 'error');
      return false;
    }
    const result = sceneDocument.smartUVUnwrap({ angleThreshold, maxTriangles: capabilities.tier === 'mobile' ? 6000 : 12000, maxCharts: 2048 }, object);
    if (!result?.ok) {
      notify(result?.reason || 'Smart UV Unwrap could not create a layout.', 'error');
      refresh();
      return false;
    }
    const stretchScope = result.stretchOptimizationMode === 'atlas-global' ? 'atlas-global' : 'per-chart';
    notify(`Smart UV Unwrap · ${result.chartCount.toLocaleString()} charts · ${result.stretchOptimizedCharts || 0} ${stretchScope} refinements · ${(result.stretchReductionPercent || 0).toFixed(1)}% less stretch · ${result.fallbackCharts.toLocaleString()} fallback projection(s)`);
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_mapping', ({ mapping = 'planar', object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing UV mapping.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVMapping(mapping, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_transform', ({ settings, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing UV coordinates.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVTransform(settings, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_corner_overrides', ({ cornerUVs = null, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before editing UV islands.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVCornerOverrides(cornerUVs, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.align_uv_island', ({ cornerUVs, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before aligning a UV island.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVCornerOverrides(cornerUVs, object);
    if (!updated) return false;
    notify('UV chart aligned · chosen boundary edge is horizontal.');
    refresh();
    return true;
  });
  commandBus.register('object.straighten_uv_boundary', ({ cornerUVs, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before straightening a UV boundary.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVCornerOverrides(cornerUVs, object);
    if (!updated) return false;
    notify('UV boundary straightened · interior relaxed without changing mesh topology.');
    refresh();
    return true;
  });
  commandBus.register('object.circularize_uv_boundary', ({ cornerUVs, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before circularizing a UV boundary.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVCornerOverrides(cornerUVs, object);
    if (!updated) return false;
    notify('UV boundary circularized · perimeter preserved and interior relaxed.');
    refresh();
    return true;
  });
  commandBus.register('object.normalize_uv_texel_density', ({ cornerUVs, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before normalizing UV texel density.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVCornerOverrides(cornerUVs, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_island_pin', ({ triangleIndices = [], pinned = true, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before pinning UV islands.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVIslandPin(triangleIndices, pinned, object);
    if (!updated) return false;
    notify(pinned ? 'UV island pinned · packing will keep its current position.' : 'UV island unpinned.');
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_vertex_pin', ({ cornerIndex, vertex, pinned = true, object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before pinning UV vertices.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVVertexPin(cornerIndex, vertex, pinned, object);
    if (!updated) {
      notify('That UV point could not be pinned to its source mesh corner.', 'error');
      return false;
    }
    notify(pinned ? 'UV vertex pinned · Smart UV Unwrap will keep this point fixed.' : 'UV vertex pin removed.');
    refresh();
    return true;
  });
  commandBus.register('object.set_uv_seams', ({ edgePairs = [], action = 'mark', object = sceneDocument.activeObject } = {}) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before editing UV seams.', 'error');
      return false;
    }
    if (object !== sceneDocument.activeObject || sceneDocument.mode !== 'edit' || object?.userData?.hem?.selectionMode !== 'edge') {
      notify('Select mesh edges in Edit Mode before changing UV seams.', 'error');
      return false;
    }
    const updated = sceneDocument.setUVSeams(edgePairs, action, object);
    if (!updated) return false;
    refresh();
    return true;
  });
  commandBus.register('object.set_origin', ({ mode = 'geometry' } = {}) => {
    if (sceneDocument.mode !== 'object') {
      notify('Switch to Object Mode before changing object origins.', 'error');
      return false;
    }
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing object origins.', 'error');
      return false;
    }
    const result = sceneDocument.setObjectOrigin(mode);
    if (!result?.changed) {
      notify(result?.reason || 'Object origins were not changed.', 'error');
      return false;
    }
    refresh();
    const label = mode === 'cursor' ? '3D Cursor' : 'Geometry Center';
    notify(`Set ${result.count} object origin${result.count === 1 ? '' : 's'} to ${label}. Visible geometry stayed in place.`, 'success');
    return result;
  });
  const collectionOperationBlocked = () => {
    const blocked = modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive;
    if (blocked) notify('Finish or cancel the active operation before changing collections.', 'error');
    return blocked;
  };
  const objectParentingOperationBlocked = () => {
    const blocked = modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive;
    if (blocked) notify('Finish or cancel the active operation before changing object parenting.', 'error');
    return blocked;
  };
  const objectConstraintOperationBlocked = () => {
    const blocked = modifierStack.busy || modifierStack.isPreviewing || viewport.renderCaptureActive || modalTransform.active ||
      loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || animationPlaybackActive;
    if (blocked) notify('Finish playback, rendering or the active operation before changing object constraints.', 'error');
    return blocked;
  };
  commandBus.register('object.constraint.add', ({ object = sceneDocument.activeObject, targetObjectId = '', type = 'copy_transforms', space = 'world', influence = 1, axes = null, maintainOffset = false, trackAxis = '-z', upAxis = 'y' } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before adding an object constraint.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const target = targetObjectId ? sceneDocument.objects.find(mesh => sceneDocument.getConstraintObjectId(mesh) === String(targetObjectId)) : null;
    const result = sceneDocument.addObjectConstraint({ object, target, type, space, influence, axes, maintainOffset, trackAxis, upAxis });
    if (!result.changed) { notify(result.reason || 'The object constraint could not be added.', 'error'); return false; }
    refresh();
    notify(result.target
      ? `Added ${result.constraint.name} · ${result.target.name || 'target mesh'} evaluates before ${result.object.name || 'the constrained mesh'}.`
      : `Added ${result.constraint.name} to ${result.object.name || 'the constrained mesh'}.`, 'success');
    return true;
  });
  commandBus.register('object.constraint.update', ({ object = sceneDocument.activeObject, constraintId, settings = {} } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before editing object constraints.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.updateObjectConstraint(object, constraintId, settings);
    if (!result.changed) { notify(result.reason || 'The object constraint was not changed.', 'info'); return false; }
    refresh();
    return true;
  });
  commandBus.register('object.constraint.move', ({ object = sceneDocument.activeObject, constraintId, direction } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before reordering object constraints.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.moveObjectConstraint(object, constraintId, direction);
    if (!result.changed) { notify(result.reason || 'The constraint was not reordered.', 'info'); return false; }
    refresh();
    notify(`Moved ${result.constraint.name} ${direction}.`, 'success');
    return true;
  });
  commandBus.register('object.constraint.remove', ({ object = sceneDocument.activeObject, constraintId } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before removing object constraints.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.removeObjectConstraint(object, constraintId);
    if (!result.changed) { notify(result.reason || 'The object constraint was not removed.', 'error'); return false; }
    refresh();
    notify(result.count ? 'Constraint removed.' : 'Constraint stack cleared · the captured base pose was restored.', 'success');
    return true;
  });
  commandBus.register('object.constraint.set_inverse', ({ object = sceneDocument.activeObject, constraintId } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before setting a Child Of inverse.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.setObjectConstraintInverse(object, constraintId);
    if (!result.changed) { notify(result.reason || 'The Child Of inverse was not updated.', 'error'); return false; }
    refresh();
    notify('Child Of inverse captured · the current owner pose is preserved.', 'success');
    return true;
  });
  commandBus.register('object.constraint.capture_base', ({ object = sceneDocument.activeObject } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before capturing a constraint base pose.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.captureObjectConstraintBase(object);
    if (!result.changed) { notify(result.reason || 'The base pose was not captured.', 'error'); return false; }
    refresh();
    notify('Constraint base pose captured.', 'success');
    return true;
  });
  commandBus.register('object.driver.add', ({ object = sceneDocument.activeObject, sourceObjectId = '', sourceProperty = 'location_x', sourceSlotIndex = 0, targetProperty = 'location_x', targetSlotIndex = 0, multiplier = 1, offset = 0, influence = 1, clampEnabled = false, min = -1e7, max = 1e7, name = '' } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before adding a property driver.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.addObjectPropertyDriver({ object, sourceObjectId, sourceProperty, sourceSlotIndex, targetProperty, targetSlotIndex, multiplier, offset, influence, clampEnabled, min, max, name });
    if (!result.changed) { notify(result.reason || 'The property driver could not be added.', 'error'); return false; }
    refresh();
    notify(`Added ${result.driver.name} · ${result.source.name || 'Source mesh'} evaluates before ${result.object.name || 'Driven mesh'}.`, 'success');
    return true;
  });
  commandBus.register('object.driver.update', ({ object = sceneDocument.activeObject, driverId, settings = {} } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before editing property drivers.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.updateObjectPropertyDriver(object, driverId, settings);
    if (!result.changed) { notify(result.reason || 'The property driver was not changed.', 'info'); return false; }
    refresh();
    return true;
  });
  commandBus.register('object.driver.move', ({ object = sceneDocument.activeObject, driverId, direction } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before reordering property drivers.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.moveObjectPropertyDriver(object, driverId, direction);
    if (!result.changed) { notify(result.reason || 'The property driver was not reordered.', 'info'); return false; }
    refresh();
    notify(`Moved ${result.driver.name} ${direction}.`, 'success');
    return true;
  });
  commandBus.register('object.driver.remove', ({ object = sceneDocument.activeObject, driverId } = {}) => {
    if (sceneDocument.mode !== 'object') { notify('Switch to Object Mode before removing property drivers.', 'error'); return false; }
    if (objectConstraintOperationBlocked()) return false;
    const result = sceneDocument.removeObjectPropertyDriver(object, driverId);
    if (!result.changed) { notify(result.reason || 'The property driver was not removed.', 'error'); return false; }
    refresh();
    notify('Property driver removed · its original driven value was restored where unchanged.', 'success');
    return true;
  });
  commandBus.register('object.parent_to_active', () => {
    if (sceneDocument.mode !== 'object') {
      notify('Switch to Object Mode before parenting objects.', 'error');
      return false;
    }
    if (objectParentingOperationBlocked()) return false;
    const result = sceneDocument.parentSelectedToActive();
    if (!result.changed) {
      notify(result.reason || 'The objects could not be parented.', 'error');
      return false;
    }
    refresh();
    notify(`Parented ${result.count} object${result.count === 1 ? '' : 's'} to “${result.parent.name || 'Object'}” · world transforms preserved.`, 'success');
    return true;
  });
  commandBus.register('object.clear_parent', () => {
    if (sceneDocument.mode !== 'object') {
      notify('Switch to Object Mode before clearing object parents.', 'error');
      return false;
    }
    if (objectParentingOperationBlocked()) return false;
    const result = sceneDocument.clearSelectedParent();
    if (!result.changed) {
      notify(result.reason || 'No selected object parent links could be cleared.', 'info');
      return false;
    }
    refresh();
    notify(`Cleared ${result.count} object parent link${result.count === 1 ? '' : 's'} · world transforms preserved.`, 'success');
    return true;
  });
  commandBus.register('object.join', () => {
    if (sceneDocument.mode !== 'object') {
      notify('Switch to Object Mode before joining objects.', 'error');
      return false;
    }
    const blocked = modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive;
    if (blocked) {
      notify('Finish or cancel the active operation before joining objects.', 'error');
      return false;
    }
    const result = sceneDocument.joinSelectedObjects();
    if (!result.changed) {
      notify(result.reason || 'Join Objects was rejected. No source object was changed.', 'error');
      return false;
    }
    refresh();
    const childDetail = result.childCount ? ` · preserved ${result.childCount} child object${result.childCount === 1 ? '' : 's'}` : '';
    notify(`Joined ${result.objectCount} objects into “${result.object.name || 'Mesh'}” · ${result.vertexCount.toLocaleString()} vertices · ${result.faceCount.toLocaleString()} faces · ${result.materialSlotCount} material slots${childDetail}.`, 'success');
    return true;
  });

  commandBus.register('scene.collection.create', ({ name = null, parentId = null } = {}) => {
    if (sceneDocument.mode !== 'object') {
      notify('Switch to Object Mode to create a collection.', 'error');
      return false;
    }
    if (collectionOperationBlocked()) return false;
    const collection = sceneDocument.createCollection(name, parentId);
    if (!collection) {
      notify('Could not create a collection. The collection limit may have been reached.', 'error');
      return false;
    }
    refresh();
    notify(`Created collection “${collection.name}”.`, 'success');
    return collection;
  });
  commandBus.register('scene.collection.set_active', ({ collectionId } = {}) => {
    const changed = sceneDocument.setActiveCollection(collectionId);
    if (changed) refresh();
    return changed;
  }, { recordUndo: false });
  commandBus.register('scene.collection.rename', ({ collection, name } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    if (collectionOperationBlocked()) return false;
    const target = sceneDocument.collections.includes(collection) ? collection : null;
    if (!target) return false;
    let requestedName = name;
    if (requestedName === undefined) {
      if (typeof globalThis.prompt !== 'function') return false;
      try { requestedName = globalThis.prompt('Rename Collection', target.name); }
      catch { return false; }
    }
    if (requestedName === null || requestedName === undefined) return false;
    if (!sceneDocument.renameCollection(target.id, requestedName)) return false;
    refresh();
    notify(`Renamed collection to “${target.name}”.`, 'success');
    return true;
  });
  commandBus.register('scene.collection.reparent', ({ collectionId, parentId = null } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    if (collectionOperationBlocked()) return false;
    const result = sceneDocument.reparentCollection(collectionId, parentId);
    if (!result.changed) {
      notify(result.reason || 'The collection was not moved.', 'info');
      return false;
    }
    refresh();
    notify(result.parent ? `Nested “${result.collection.name}” inside “${result.parent.name}”.` : `Moved “${result.collection.name}” to the root level.`, 'success');
    return true;
  });
  commandBus.register('scene.collection.move_selection', ({ collectionId } = {}) => {
    if (collectionOperationBlocked()) return false;
    const result = sceneDocument.moveSelectedObjectsToCollection(collectionId);
    if (!result.changed) {
      notify(result.reason || 'The selected objects were not moved.', 'info');
      return false;
    }
    refresh();
    notify(`Moved ${result.count} object${result.count === 1 ? '' : 's'} to “${result.collection.name}”.`, 'success');
    return true;
  });
  commandBus.register('scene.collection.delete', ({ collectionId } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    if (collectionOperationBlocked()) return false;
    const collection = sceneDocument.getSceneCollection(collectionId);
    if (!collection) return false;
    if (sceneDocument.collections.length <= 1) {
      notify('A scene must keep at least one collection.', 'error');
      return false;
    }
    const memberCount = sceneDocument.objects.filter(object => object.userData?.bl3ndCollectionId === collection.id).length;
    const childCount = sceneDocument.collections.filter(item => item.parentId === collection.id).length;
    if (memberCount || childCount) {
      let accepted = true;
      try { accepted = typeof globalThis.confirm !== 'function' || globalThis.confirm(`Delete “${collection.name}”? Its ${memberCount} direct object${memberCount === 1 ? '' : 's'} will move to a remaining collection, and ${childCount} child collection${childCount === 1 ? '' : 's'} will be promoted one level.`); }
      catch { accepted = false; }
      if (!accepted) return false;
    }
    const result = sceneDocument.deleteCollection(collection.id);
    if (!result.changed) {
      notify(result.reason || 'The collection could not be deleted.', 'error');
      return false;
    }
    refresh();
    notify(`Deleted “${result.collection.name}”. ${result.movedCount ? `${result.movedCount} object${result.movedCount === 1 ? '' : 's'} moved to “${result.target.name}”.` : ''} ${result.promotedCount ? `${result.promotedCount} child collection${result.promotedCount === 1 ? '' : 's'} promoted.` : ''}`, 'success');
    return true;
  });
  commandBus.register('object.rename', ({ object = sceneDocument.activeObject, name } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before renaming an object.', 'error');
      return false;
    }
    const target = sceneDocument.objects.includes(object) ? object : sceneDocument.activeObject;
    if (!target) {
      notify('Choose an object before renaming.', 'error');
      return false;
    }
    let requestedName = name;
    if (requestedName === undefined) {
      if (typeof globalThis.prompt !== 'function') return false;
      try { requestedName = globalThis.prompt('Rename Object', target.name); }
      catch { return false; }
    }
    if (requestedName === null || requestedName === undefined) return false;
    const nextName = makeUniqueObjectName(requestedName, sceneDocument.objects, target);
    if (!nextName) {
      notify('Object names cannot be empty.', 'error');
      return false;
    }
    if (nextName === target.name) return false;
    const previousName = target.name;
    target.name = nextName;
    refresh();
    notify(`Renamed ${previousName} to ${nextName}.`, 'success');
    return true;
  });
  const changeObjectSelectionLock = (object, locked) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before changing object selection locks.', 'error');
      return false;
    }
    const changed = setSceneObjectSelectionLocked(sceneDocument, object, locked);
    if (changed) {
      touchController?.syncObjectSelectionButton();
      refresh();
      notify(locked ? `Locked selection for ${object.name}.` : `Unlocked ${object.name}.`, 'success');
    }
    return changed;
  };
  commandBus.register('object.set_selection_lock', async ({ object = sceneDocument.activeObject, locked } = {}) => {
    if (sceneDocument.mode !== 'object') return false;
    const changed = changeObjectSelectionLock(object, locked);
    if (changed && sceneDocument.activeObject) await sceneDocument.ensureObjectMeshHot(sceneDocument.activeObject);
    return changed;
  });
  commandBus.register('object.lock_active', async () => {
    if (sceneDocument.mode !== 'object' || !sceneDocument.activeObject) return false;
    const changed = changeObjectSelectionLock(sceneDocument.activeObject, true);
    if (changed && sceneDocument.activeObject) await sceneDocument.ensureObjectMeshHot(sceneDocument.activeObject);
    return changed;
  });
  commandBus.register('object.unlock_all', () => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before unlocking objects.', 'error');
      return false;
    }
    const unlocked = unlockAllSceneObjects(sceneDocument);
    if (unlocked) {
      refresh();
      notify(`Unlocked ${unlocked} object${unlocked === 1 ? '' : 's'}.`, 'success');
    } else notify('No locked objects.', 'info');
    return unlocked > 0;
  });
  commandBus.register('object.ensure_mesh_hot', async ({ object } = {}) => {
    if (!object || !sceneDocument.objects.includes(object)) return false;
    const loaded = await sceneDocument.ensureObjectMeshHot(object);
    if (loaded) refresh();
    return loaded;
  }, { recordUndo: false });
  commandBus.register('object.delete', async () => {
    const targets = sceneDocument.getSelectedObjects();
    if (!targets.length && sceneDocument.activeObject) targets.push(sceneDocument.activeObject);
    const animationGuard = sceneDocument.getDeleteAnimationBlockReason(targets);
    if (animationGuard) { notify(animationGuard, 'error'); return false; }
    const nextActive = sceneDocument.objects.filter(mesh => !targets.includes(mesh)).at(-1) || null;
    if (nextActive && !await sceneDocument.ensureObjectMeshHot(nextActive)) return false;
    const ok = sceneDocument.deleteActiveObject(); refresh(); return ok;
  });
  commandBus.register('object.select', ({ mesh = null, additive = false, toggle = false }) => {
    sceneDocument.setActive(mesh, { additive, toggle });
    touchController?.syncObjectSelectionButton();
    if (additive) {
      const count = sceneDocument.selectedObjects.size;
      const activeName = sceneDocument.activeObject?.name;
      status(`${count} object${count === 1 ? '' : 's'} selected${activeName ? ` · Active: ${activeName}` : ''}`);
    }
    refresh();
  }, { recordUndo: false });
  const runObjectSelectionAction = async action => {
    if (sceneDocument.mode !== 'object') return false;
    const next = resolveObjectSelectionAction({
      objects: sceneDocument.objects,
      selectedObjects: sceneDocument.selectedObjects,
      activeObject: sceneDocument.activeObject,
      action
    });
    if (!next) return false;

    const current = sceneDocument.selectedObjects;
    const changed = current.size !== next.selectedObjects.length ||
      next.selectedObjects.some(object => !current.has(object)) ||
      sceneDocument.activeObject !== next.activeObject;
    if (!changed) return false;
    if (next.activeObject && !await sceneDocument.ensureObjectMeshHot(next.activeObject)) return false;

    sceneDocument.selectedObjects = new Set(next.selectedObjects);
    sceneDocument.setActive(next.activeObject, { preserveSelection: true });
    touchController?.syncObjectSelectionButton();
    const count = next.selectedObjects.length;
    status(action === 'deselect_all' ? 'Object selection cleared.' : `${count} object${count === 1 ? '' : 's'} selected.`);
    refresh();
    return true;
  };
  commandBus.register('object.select_all', () => runObjectSelectionAction('select_all'), { recordUndo: false });
  commandBus.register('object.invert_selection', () => runObjectSelectionAction('invert_selection'), { recordUndo: false });
  commandBus.register('object.deselect_all', () => runObjectSelectionAction('deselect_all'), { recordUndo: false });

  commandBus.register('explorer.select_object', ({ object, additive = false }) => {
    if (!sceneDocument.objects.includes(object) || !isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true) return false;
    if (sceneDocument.mode === 'edit') sceneDocument.setMode('object');
    sceneDocument.setActive(object, { additive, toggle: additive });
    touchController?.syncObjectSelectionButton();
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('explorer.toggle_visibility', ({ object, visible }) => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before changing object visibility.', 'error');
      return false;
    }
    const changed = setSceneObjectVisible(sceneDocument, object, visible);
    if (changed) {
      touchController?.syncObjectSelectionButton();
      refresh();
    }
    return changed;
  });
  commandBus.register('object.reveal_all', () => {
    if (modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before revealing hidden objects.', 'error');
      return false;
    }
    const revealed = revealHiddenSceneObjects(sceneDocument);
    if (revealed) refresh();
    status(revealed ? `Revealed ${revealed} hidden object${revealed === 1 ? '' : 's'}` : 'No hidden objects');
    return revealed > 0;
  });
  const registerExplorerElementSelection = (elementMode, idKey) => {
    commandBus.register(`explorer.select_${elementMode}`, ({ object, elementId, additive = false, ...payload }) => {
      const id = Number.isInteger(elementId) ? elementId : payload[idKey];
      const selected = selectSceneExplorerElement(sceneDocument, {
        object, elementMode, elementId: id, additive
      });
      if (selected) refresh();
      return selected;
    }, { recordUndo: false });
  };
  registerExplorerElementSelection('vertex', 'vertexId');
  registerExplorerElementSelection('edge', 'edgeId');
  registerExplorerElementSelection('face', 'faceId');
  commandBus.register('mesh.select_from_hit', ({ mesh, faceId, event = null }) => {
    if (!mesh?.userData?.hem || faceId < 0) return false;
    if (sceneDocument.mode === 'edit' && !isEditModeMeshTarget(sceneDocument.getEditModeMeshes(), mesh)) return false;
    if (sceneDocument.activeObject !== mesh) sceneDocument.setActive(mesh, { preserveSelection: sceneDocument.mode === 'edit' });
    const hem = mesh.userData.hem, face = hem.faces[faceId] || [], additive = Boolean(event?.shiftKey);
    mesh.updateMatrixWorld(true); viewport.camera.updateMatrixWorld(true);
    const rect = viewport.renderer.domElement.getBoundingClientRect();
    const screenPoint = id => {
      const projected = new THREE.Vector3(...hem.positions[id]).applyMatrix4(mesh.matrixWorld).project(viewport.camera);
      if (projected.z < -1 || projected.z > 1) return null;
      return { x: rect.left + (projected.x + 1) * rect.width / 2, y: rect.top + (1 - projected.y) * rect.height / 2 };
    };
    const pxDistance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
    const pointer = { x: event?.clientX ?? rect.left + rect.width / 2, y: event?.clientY ?? rect.top + rect.height / 2 };
    if (sceneDocument.selectionMode === 'vertex') {
      let closest = -1, distance = Infinity;
      for (const id of face) { const point = screenPoint(id); if (!point) continue; const d = pxDistance(point, pointer); if (d < distance) { distance = d; closest = id; } }
      if (closest >= 0 && distance <= (matchMedia('(pointer: coarse)').matches ? 24 : 17)) hem.selectVertex(closest, additive);
    } else if (sceneDocument.selectionMode === 'edge') {
      const edgeIds = new Map(hem.edges.map(edge => [`${Math.min(...edge.vertices)}:${Math.max(...edge.vertices)}`, edge.id]));
      let closest = -1, distance = Infinity;
      for (let i = 0; i < face.length; i++) {
        const a = face[i], b = face[(i + 1) % face.length], pa = screenPoint(a), pb = screenPoint(b);
        if (!pa || !pb) continue;
        const dx = pb.x - pa.x, dy = pb.y - pa.y, length2 = dx*dx + dy*dy || 1;
        const t = Math.max(0, Math.min(1, ((pointer.x - pa.x)*dx + (pointer.y - pa.y)*dy) / length2));
        const d = Math.hypot(pointer.x - (pa.x + t*dx), pointer.y - (pa.y + t*dy));
        const edgeId = edgeIds.get(`${Math.min(a,b)}:${Math.max(a,b)}`);
        if (edgeId !== undefined && d < distance) { distance = d; closest = edgeId; }
      }
      if (closest >= 0 && distance <= (matchMedia('(pointer: coarse)').matches ? 20 : 13)) hem.selectEdge(closest, additive);
    } else hem.selectFace(faceId, additive);
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.clear_selection', () => {
    const targets = sceneDocument.mode === 'edit' ? sceneDocument.getEditModeMeshes() : [sceneDocument.activeObject].filter(Boolean);
    if (!targets.length) return false;
    clearEditModeSelections(targets);
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.select_all', () => {
    const targets = sceneDocument.mode === 'edit' ? sceneDocument.getEditModeMeshes() : [sceneDocument.activeObject].filter(Boolean);
    if (!targets.length) return false;
    selectAllEditModeElements(targets, sceneDocument.selectionMode);
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.invert_selection', () => {
    const targets = sceneDocument.mode === 'edit' ? sceneDocument.getEditModeMeshes() : [sceneDocument.activeObject].filter(Boolean);
    if (!targets.length) return false;
    invertEditModeSelections(targets, sceneDocument.selectionMode);
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('view.camera', ({ camera = sceneDocument.activeCamera } = {}) => {
    if (!camera || !sceneDocument.cameras.includes(camera)) {
      status('Add or select a scene camera before entering Camera View.');
      return false;
    }
    if (viewport.cameraView === camera) return viewport.exitCameraView();
    return viewport.enterCameraView(camera);
  }, { recordUndo: false });
  commandBus.register('view.camera.exit', () => viewport.exitCameraView(), { recordUndo: false });
  commandBus.register('view.set', ({ view }) => viewport.setView(view), { recordUndo: false });
  commandBus.register('view.toggle_projection', () => viewport.toggleProjection(), { recordUndo: false });
  commandBus.register('view.orbit_step', ({ horizontalSteps = 0, verticalSteps = 0 } = {}) =>
    viewport.orbitStep({ horizontalSteps, verticalSteps }), { recordUndo: false });
  commandBus.register('view.frame', () => viewport.frame(sceneDocument.activeObject), { recordUndo: false });
  commandBus.register('view.local_view.toggle', () => {
    const changed = viewport.localViewActive
      ? viewport.exitLocalView()
      : viewport.enterLocalView(sceneDocument.objects, sceneDocument.selectedObjects);
    if (changed) refresh();
    return changed;
  }, { recordUndo: false });
  commandBus.register('view.frame_selection', () => {
    const object = sceneDocument.activeObject;
    const hem = object?.userData?.hem;
    if (sceneDocument.mode !== 'edit' || !hem) return viewport.frame(object);
    const framed = viewport.frameSelection(object, hem, {
      faceIds: [...hem.faceSelection],
      edgeIds: [...hem.edgeSelection],
      vertexIds: [...hem.vertexSelection],
      force: true
    });
    if (!framed) viewport.frame(object);
    return framed;
  }, { recordUndo: false });
  commandBus.register('shading.set', ({ mode }) => {
    sceneDocument.objects.forEach(mesh=>{mesh.material.wireframe=mode==='wire';mesh.material.needsUpdate=true;});
    notify(`${mode} shading`);
  }, { recordUndo: false });
  commandBus.register('object.set_transform', ({ kind, axis, value }) => {
    const mesh = sceneDocument.activeObject; if (!mesh || !['position','rotation','scale'].includes(kind) || !['x','y','z'].includes(axis)) return false;
    mesh[kind][axis] = kind === 'rotation' ? THREE.MathUtils.degToRad(Number(value) || 0) : Number(value);
    autoKeyTransformTarget(mesh);
    viewport.invalidateSelectionOutlines();
    refresh(); return true;
  });
  commandBus.register('mode.toggle_edit', async () => transitionEditMode(sceneDocument.mode === 'object' ? 'edit' : 'object'), { recordUndo: false });
  commandBus.register('mode.set', async ({ mode }) => transitionEditMode(mode), { recordUndo: false });
  commandBus.register('mesh.selection_mode', ({ mode }) => {
    if (!['vertex', 'edge', 'face'].includes(mode)) return false;
    sceneDocument.selectionMode = mode;
    if (sceneDocument.mode === 'edit') setEditModeSelectionMode(sceneDocument.getEditModeMeshes(), mode);
    else sceneDocument.activeObject?.userData?.hem?.setSelectionMode(mode);
    refresh();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.extrude_region', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    return startFaceOperation('extrude');
  }, { recordUndo: false });
  commandBus.register('mesh.inset', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    return startFaceOperation('inset');
  }, { recordUndo: false });
  commandBus.register('mesh.face_operation_pointer', ({ point, fine = false }) => {
    faceOperationModal.pointerMove(point, fine);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.face_operation_input', ({ value }) => {
    faceOperationModal.appendNumeric(value);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.face_operation_nudge', ({ direction, fine = false }) => {
    const changed = faceOperationModal.nudge(direction, fine);
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.face_operation_confirm', async () => {
    const result = await faceOperationModal.confirm();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Modal completion returns to click selection so touch drags immediately orbit.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('face-operation-modal-active');
    if (result) {
      await reapplyModifiersForMeshes(result.meshes || [sceneDocument.activeObject]);
      const insetDistance = result.operation === 'inset' && Number.isFinite(result.distance)
        ? ` · offset ${result.distance.toFixed(3)}` : '';
      const meshDetail = result.meshCount > 1 ? ` · ${result.meshCount} meshes` : '';
      notify(`${result.operation === 'extrude' ? 'Extrude' : 'Inset'} applied · ${result.selectedFaces} face(s)${meshDetail} · ${result.insertedVertices} vertices · ${result.createdFaces} added faces · value ${result.value.toFixed(3)}${insetDistance}.`, 'success');
    }
    refresh(); ui.refreshModal();
    return Boolean(result);
  }, { recordUndo: false, branchSensitive: true });
  commandBus.register('mesh.face_operation_cancel', async () => {
    const result = await faceOperationModal.cancel();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Modal completion returns to click selection so touch drags immediately orbit.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('face-operation-modal-active');
    if (result) await reapplyModifiers();
    refresh(); ui.refreshModal();
    return result;
  }, { recordUndo: false });
  commandBus.register('mesh.separate_faces', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before separating faces.', 'error');
      return false;
    }
    const result = MeshOperators.separateSelectedFaces(sceneDocument);
    if (!result?.changed) {
      notify(result?.reason || 'Select faces to separate.', 'error');
      return false;
    }
    await reapplyModifiersForMeshes(result.meshes || [result.sourceObject, result.object]);
    touchController?.syncObjectSelectionButton();
    refresh();
    const separatedObjects = result.separatedObjects || [result.object].filter(Boolean);
    viewport.frameObjects(separatedObjects);
    const meshSummary = result.meshCount > 1 ? ` from ${result.meshCount} source meshes` : '';
    const objectSummary = result.objectCount > 1 ? `${result.objectCount} new objects are` : 'the new object is';
    notify(`Separated ${result.selectedFaceCount} face(s)${meshSummary} into ${result.objectCount || separatedObjects.length} independent object(s). ${objectSummary} selected.`, 'success');
    return result;
  });
  commandBus.register('mesh.delete', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    const targets = sceneDocument.getEditModeMeshes();
    const result = MeshOperators.deleteSelected(sceneDocument);
    if (!result) notify(sceneDocument.lastMeshOperationError || `Select ${sceneDocument.selectionMode} elements before deleting.`, sceneDocument.lastMeshOperationError ? 'error' : 'info');
    else await reapplyModifiersForMeshes(sceneDocument.lastMeshOperationMeshes || targets);
    refresh(); return result;
  });
  commandBus.register('mesh.merge_by_distance', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before merging vertices.', 'error');
      return false;
    }
    const targets = sceneDocument.getEditModeMeshes();
    const distance = $('#merge-distance')?.value ?? 0.001;
    const result = MeshOperators.mergeByDistance(sceneDocument, distance);
    if (!result) {
      notify(sceneDocument.lastMeshOperationError || 'Merge by Distance was rejected. No mesh was changed.', 'error');
    } else {
      await reapplyModifiersForMeshes(sceneDocument.lastMeshOperationMeshes || targets);
      const summary = sceneDocument.lastMergeByDistanceSummary || {};
      const meshDetail = summary.meshCount > 1 ? ` across ${summary.meshCount} meshes` : '';
      const cleanup = summary.removedDegenerateFaces || summary.removedDuplicateFaces
        ? ` · removed ${summary.removedDegenerateFaces || 0} collapsed / ${summary.removedDuplicateFaces || 0} duplicate faces` : '';
      notify(`Merged ${summary.mergedVertexCount || 0} vertex${summary.mergedVertexCount === 1 ? '' : 'es'} in ${summary.mergedGroupCount || 0} group${summary.mergedGroupCount === 1 ? '' : 's'}${meshDetail}${cleanup}.`, 'success');
    }
    refresh();
    return result;
  });
  commandBus.register('mesh.assign_material_slot', async ({ slotIndex = activeMaterialSlotIndex } = {}) => {
    if (sceneDocument.mode !== 'edit') return false;
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active modeling operation before assigning face materials.', 'error');
      return false;
    }
    const result = sceneDocument.assignSelectedFacesToMaterialSlot(slotIndex);
    if (!result?.changed) {
      notify(result?.reason || 'Select faces before assigning a material slot.', result?.reason?.includes('already use') ? 'info' : 'error');
      refresh();
      return false;
    }
    await reapplyModifiersForMeshes(result.meshes);
    refresh();
    notify(`Assigned ${result.faceCount} face${result.faceCount === 1 ? '' : 's'} across ${result.meshCount} mesh${result.meshCount === 1 ? '' : 'es'} to ${sceneDocument.getMaterialSlotLabels(sceneDocument.activeObject)[slotIndex] || `Material ${slotIndex + 1}`}.`, 'success');
    return true;
  });
  commandBus.register('mesh.select_material_slot', ({ slotIndex = activeMaterialSlotIndex } = {}) => {
    const result = sceneDocument.selectFacesByMaterialSlot(slotIndex);
    if (result?.changed) {
      refresh();
      notify(`Selected ${result.faceCount} face${result.faceCount === 1 ? '' : 's'} using the active material slot.`);
    }
    return Boolean(result?.changed);
  }, { recordUndo: false });
  commandBus.register('mesh.deselect_material_slot', ({ slotIndex = activeMaterialSlotIndex } = {}) => {
    const result = sceneDocument.selectFacesByMaterialSlot(slotIndex, { deselect: true });
    if (result?.changed) {
      refresh();
      notify(`Deselected ${result.faceCount} face${result.faceCount === 1 ? '' : 's'} using the active material slot.`);
    }
    return Boolean(result?.changed);
  }, { recordUndo: false });
  commandBus.register('mesh.dissolve', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    const targets = sceneDocument.getEditModeMeshes();
    const result = MeshOperators.dissolveSelected(sceneDocument);
    if (!result) notify(sceneDocument.lastMeshOperationError || 'This selection cannot be safely dissolved. Nothing was changed.', 'error');
    else await reapplyModifiersForMeshes(sceneDocument.lastMeshOperationMeshes || targets);
    refresh(); return result;
  });
  commandBus.register('mesh.select_region', ({ tool, points, radius, additive }) => {
    if (sceneDocument.mode !== 'edit') return false;
    const targets = sceneDocument.getEditModeMeshes();
    if (!targets.length) return false;
    if (!additive) clearEditModeSelections(targets);
    let selected = 0;
    for (const mesh of targets) {
      const result = SelectionOperators.selectRegion(mesh, viewport.camera, viewport.renderer.domElement,
        { tool, points, radius, additive: true });
      if (Number.isFinite(result?.selected)) selected += result.selected;
      else if (result === true) selected++;
    }
    refresh();
    return selected > 0;
  }, { recordUndo: false });
  commandBus.register('selection.tool.set', ({ tool = 'tap' }) => {
    if (!['tap', 'box', 'circle', 'lasso'].includes(tool)) return false;
    if (tool !== 'tap' && sceneDocument.mode !== 'edit') {
      notify('Region selection tools require Edit Mode.'); return false;
    }
    viewport.selectionTool = tool;
    ui?.refreshSelectionTool();
    status(tool === 'tap' ? 'Click selection active' : `${tool[0].toUpperCase() + tool.slice(1)} selection active · Esc returns to click selection`);
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.validate_topology', () => {
    const report = MeshOperators.validateTopology(sceneDocument);
    if (!report) { notify('Select a mesh before validating topology.'); return false; }
    console.info('[Bl3nd topology validation]', report);
    renderTopologyDiagnostics(report, null, sceneDocument.activeObject?.name || 'Active mesh');
    const c = report.counts;
    if (report.issueCount === 0) notify(`Topology check passed · ${c.boundaryEdges} boundary edges`, 'success');
    else notify(`Topology warnings · ${c.invalidPositions} invalid positions · ${c.invalidFaces} invalid faces · ${c.duplicateFaces} duplicates · ${c.nonManifoldEdges} non-manifold · ${c.inconsistentWinding} winding · ${c.nonPlanarFaces} non-planar · ${c.selfIntersectingFaces} self-intersecting · ${c.triangulationFailures} triangulation failures`, 'error');
    status(report.issueCount === 0 ? 'Topology validation passed' : `Topology validation found ${report.issueCount} issue(s)`);
    return report;
  }, { recordUndo: false });
  commandBus.register('mesh.repair_topology', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    const result = MeshOperators.repairTopology(sceneDocument);
    if (!result) {
      notify(sceneDocument.lastMeshOperationError || 'Select an editable mesh before repairing topology.', 'error');
      return false;
    }
    if (result.changed) await reapplyModifiersForMeshes(result.changedMeshes || [sceneDocument.activeObject]);
    const remaining = result.remaining;
    const reportName = result.meshCount > 1 ? `${result.meshCount} selected meshes` : result.meshes?.[0]?.objectName || sceneDocument.activeObject?.name || 'Active mesh';
    renderTopologyDiagnostics(remaining, result, reportName);
    const meshSummary = result.meshCount > 1 ? ` across ${result.meshCount} meshes (${result.changedMeshCount} changed)` : '';
    const preservedNonManifold = result.skippedNonManifoldEdges?.length || 0;
    const preservedOrientation = result.skippedWindingConflictComponents?.length || 0;
    notify(`Safe repair${meshSummary} · removed ${result.removedInvalidFaces} invalid / ${result.removedDuplicateFaces} duplicate face(s), reoriented ${result.flippedFaces}, and compacted ${result.removedIsolatedVertices} unused vertex/vertices; preserved ${preservedNonManifold} non-manifold edge(s) and ${preservedOrientation} winding-conflict component(s). ${remaining.issueCount} issue(s) remain.`, remaining.issueCount ? 'error' : 'success');
    console.info('[Bl3nd topology repair]', result);
    refresh(); return result.changed ? result : false;
  });
  commandBus.register('mesh.select_edge_loop', () => {
    const hem = sceneDocument.activeObject?.userData?.hem;
    if (sceneDocument.mode !== 'edit' || sceneDocument.selectionMode !== 'edge' || !hem) {
      notify('Switch to Edge Select and select at least one edge first.'); return false;
    }
    const before = hem.edgeSelection.size;
    const count = hem.expandEdgeLoopSelection();
    if (!count || hem.edgeSelection.size === before) notify('No quad continuation was found from the selected edge(s).');
    else status(`Edge loop selected · ${hem.edgeSelection.size} edge(s)`);
    refresh(); return count > 0;
  }, { recordUndo: false });
  commandBus.register('mesh.select_edge_ring', () => {
    const hem = sceneDocument.activeObject?.userData?.hem;
    if (sceneDocument.mode !== 'edit' || sceneDocument.selectionMode !== 'edge' || !hem) {
      notify('Switch to Edge Select and select at least one edge first.'); return false;
    }
    const before = hem.edgeSelection.size;
    const count = hem.expandEdgeRingSelection();
    const traversal = hem.lastRingTraversal || {};
    if (!count || hem.edgeSelection.size === before) notify('No unambiguous ring continuation was found. Extraordinary poles require a closed all-quad fan and one clearly opposite edge.');
    else status(`Edge ring selected · ${hem.edgeSelection.size} edge(s)${traversal.extraordinaryVertices ? ` · ${traversal.extraordinaryVertices} pole continuation(s)` : ''}`);
    refresh(); return count > 0;
  }, { recordUndo: false });
  commandBus.register('mesh.subdivide', async () => {
    if (sceneDocument.mode !== 'edit') return false;
    const targets = sceneDocument.getEditModeMeshes();
    const result = MeshOperators.subdivide(sceneDocument);
    if (!result) notify(sceneDocument.lastMeshOperationError || 'Subdivide was rejected. No mesh was changed.', 'error');
    else await reapplyModifiersForMeshes(sceneDocument.lastMeshOperationMeshes || targets);
    refresh(); return result;
  });
  commandBus.register('mesh.bevel', async () => {
    if (modalTransform.active || loopCutModal.active || faceOperationModal.active) { notify('Confirm or cancel the current operation before starting Bevel.'); return false; }
    await checkpointCommittedSceneBeforeModal();
    const started = await bevelModal.begin();
    if (!started) { notify(`Bevel skipped · ${bevelModal.lastError || 'Unable to start Bevel.'}`, 'error'); return false; }
    minimizeMobilePropertiesPanel();
    let framed = false;
    if (bevelModal.meshes.length === 1) {
      const record = bevelModal.meshRecords[0];
      const sourceTopology = { positions: record.basePositions, faces: record.baseFaces };
      const selection = {
        faceIds: record.seedFaceIds,
        edgeIds: record.seedEdgeIds,
        vertexIds: record.seedVertexIds
      };
      framed = bevelModal.mode === 'face-region'
        ? frameCurrentBevelTarget()
        : viewport.frameSelection(record.mesh, sourceTopology, selection);
    }
    if (framed) bevelModal.startPointer = null;
    viewport.controls.enabled = false;
    viewport.selectionTool = 'tap';
    viewport.modalOperationActive = true;
    ui.refreshSelectionTool();
    ui?.closePie();
    document.body.classList.add('bevel-modal-active');
    refresh();
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_pointer', ({ point, fine = false }) => {
    bevelModal.pointerMove(point, fine);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_input', ({ value }) => {
    bevelModal.appendNumeric(value);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_nudge', ({ direction, fine = false }) => {
    const changed = bevelModal.nudge(direction, fine);
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_height', ({ delta }) => {
    const changed = bevelModal.setHeightAmount(bevelModal.heightAmount + Number(delta || 0));
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_dimension_toggle', () => {
    const changed = bevelModal.toggleActiveDimension();
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_face_mode_toggle', () => {
    const changed = bevelModal.toggleFaceBevelMode();
    if (changed) frameCurrentBevelTarget();
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_face_target', ({ delta }) => {
    const changed = bevelModal.selectFaceTarget(delta);
    if (changed) frameCurrentBevelTarget();
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_segments', ({ delta }) => {
    const changed = bevelModal.changeSegments(delta);
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_profile', ({ delta, fine = false }) => {
    const changed = bevelModal.changeProfile(delta, fine);
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.bevel_confirm', async () => {
    const result = await bevelModal.confirm();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Return to click selection so the next touch drag is camera navigation,
    // not the previously armed Box/Circle/Lasso selection gesture.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('bevel-modal-active');
    if (result) {
      await reapplyModifiersForMeshes(result.meshes || [sceneDocument.activeObject]);
      const meshSummary = Number(result.meshCount) > 1 ? ` · ${result.meshCount} meshes` : '';
      if (String(result.operation || '').startsWith('face-')) {
        notify(`Face Bevel applied${meshSummary} · ${result.selectedFaces} face(s) · ${result.reflexCorners || 0} reflex corner(s) · ${result.boundaryEdges} boundary edges · ${result.insertedVertices} vertices · width ${result.width.toFixed(3)} · height ${result.height.toFixed(3)}.`, 'success');
      } else if (result.mode === 'vertex') {
        notify(`Vertex Bevel applied${meshSummary} · ${result.bevelCount || 1} corner(s) · ${result.insertedVertices} vertices · ${result.createdFaces} faces · avg width ${result.width.toFixed(3)}.`, 'success');
      } else {
        const chainCount = Number(result.chainCount) || 0;
        const miterPairCount = Number(result.miterPairCount) || 0;
        const singleEdgeCount = Number(result.singleEdgeCount) || 0;
        const batchParts = [];
        if (chainCount > 0) batchParts.push(chainCount === 1 ? '1 chain' : `${chainCount} chains`);
        if (miterPairCount > 0) batchParts.push(miterPairCount === 1 ? '1 miter pair' : `${miterPairCount} miter pairs`);
        if (singleEdgeCount > 0) batchParts.push(`${singleEdgeCount} single edge(s)`);
        const batchSummary = batchParts.length ? ` · ${batchParts.join(' + ')}` : '';
        notify(`Bevel applied${meshSummary}${batchSummary} · ${result.bevelCount || 1} edge(s) · ${result.insertedVertices} vertices · ${result.createdFaces} faces · avg width ${result.width.toFixed(3)}.`, 'success');
      }
    }
    refresh(); ui.refreshModal();
    return Boolean(result);
  }, { recordUndo: false, branchSensitive: true });
  commandBus.register('mesh.bevel_cancel', async () => {
    const result = await bevelModal.cancel();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Return to click selection so the next touch drag is camera navigation,
    // not the previously armed Box/Circle/Lasso selection gesture.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('bevel-modal-active');
    if (result) await reapplyModifiers();
    refresh(); ui.refreshModal();
    return result;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut', async () => {
    if (modalTransform.active || bevelModal.active || faceOperationModal.active) { notify('Confirm or cancel the current operation before starting Loop Cut.'); return false; }
    const editMeshes = sceneDocument.getEditModeMeshes();
    const selectedObject = editMeshes.find(mesh => mesh?.userData?.hem?.edgeSelection?.size) || sceneDocument.activeObject;
    const sourceTopology = selectedObject?.userData?.hem;
    const selection = { edgeIds: [...(sourceTopology?.edgeSelection || [])] };
    await checkpointCommittedSceneBeforeModal();
    const started = await loopCutModal.begin();
    if (!started) { notify(`Loop Cut skipped · ${loopCutModal.lastError || 'Unable to start the cut.'}`, 'error'); return false; }
    minimizeMobilePropertiesPanel();
    // Do not repeatedly reframe a multi-object edit group; a single participant
    // can retain the established seed-edge framing behavior.
    if (loopCutModal.meshes.length === 1 && viewport.frameSelection(loopCutModal.mesh, sourceTopology, selection)) loopCutModal.startPointer = null;
    viewport.controls.enabled = false;
    viewport.selectionTool = 'tap';
    viewport.modalOperationActive = true;
    ui.refreshSelectionTool();
    ui?.closePie();
    document.body.classList.add('loop-cut-modal-active');
    refresh();
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut_pointer', ({ point, fine = false }) => {
    loopCutModal.pointerMove(point, fine);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut_input', ({ value }) => {
    loopCutModal.appendNumeric(value);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut_nudge', ({ direction, fine = false }) => {
    loopCutModal.nudge(direction, fine);
    ui.refreshModal();
    return true;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut_count', ({ delta }) => {
    const changed = loopCutModal.adjustCuts(delta);
    ui.refreshModal();
    return changed;
  }, { recordUndo: false });
  commandBus.register('mesh.loop_cut_confirm', async () => {
    const result = await loopCutModal.confirm();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Modal completion returns to click selection so touch drags immediately orbit.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('loop-cut-modal-active');
    if (result) {
      await reapplyModifiersForMeshes(result.meshes || [sceneDocument.activeObject]);
      const meshSummary = Number(result.meshCount) > 1 ? ` · ${result.meshCount} meshes` : '';
      const loopSummary = Number(result.loopCount) > 1 ? ` · ${result.loopCount} loops` : '';
      notify(`Loop Cut applied${meshSummary}${loopSummary} · ${result.cuts} cut(s) per loop · ${result.insertedVertices} vertices · ${result.splitFaces} quads · slide ${result.offset.toFixed(2)}.`, 'success');
    }
    refresh(); ui.refreshModal();
    return Boolean(result);
  }, { recordUndo: false, branchSensitive: true });
  commandBus.register('mesh.loop_cut_cancel', async () => {
    const result = await loopCutModal.cancel();
    viewport.controls.enabled = true;
    viewport.modalOperationActive = false;
    // Modal completion returns to click selection so touch drags immediately orbit.
    viewport.selectionTool = 'tap';
    ui.refreshSelectionTool();
    document.body.classList.remove('loop-cut-modal-active');
    if (result) await reapplyModifiers();
    refresh(); ui.refreshModal();
    return result;
  }, { recordUndo: false });
  commandBus.register('transform.modal_start', async ({ type, pointer }) =>
    beginTransformModal(type, pointer), { recordUndo: false });
  commandBus.register('transform.modal_confirm', async () => {
    viewport.resetTransformPointerOwners();
    const targetKind = modalTransform.targetKind;
    const editTargets = sceneDocument.mode === 'edit' ? sceneDocument.getEditModeMeshes() : [];
    const result = await modalTransform.commit();
    viewport.modalOperationActive = false;
    document.body.classList.remove('transform-modal-active');
    viewport.controls.enabled = true;
    if (targetKind !== 'light') {
      if (editTargets.length > 1) await reapplyModifiersForMeshes(editTargets);
      else await reapplyActiveModifiers();
    }
    refresh();
    return result;
  }, { recordUndo: false, branchSensitive: true });
  commandBus.register('transform.modal_cancel', async () => {
    viewport.resetTransformPointerOwners();
    const targetKind = modalTransform.targetKind;
    const result = await modalTransform.cancel();
    viewport.modalOperationActive = false;
    document.body.classList.remove('transform-modal-active');
    viewport.controls.enabled = true;
    if (targetKind !== 'light') await reapplyModifiers();
    refresh();
    return result;
  }, { recordUndo: false });
  commandBus.register('transform.modal_update', ({ point }) => { modalTransform.pointerMove(point); }, { recordUndo: false });
  commandBus.register('transform.modal_axis', ({ axis, plane = false }) => { modalTransform.setAxis(axis, plane); ui.refreshModal(); }, { recordUndo: false });
  commandBus.register('transform.modal_orientation_toggle', () => modalTransform.toggleOrientation(), { recordUndo: false });
  commandBus.register('transform.modal_precision_toggle', () => modalTransform.togglePrecisionMode(), { recordUndo: false });
  commandBus.register('transform.modal_input', ({ value }) => { modalTransform.appendNumeric(value); ui.refreshModal(); }, { recordUndo: false });
  commandBus.register('transform.snap_settings', ({ settings }) => {
    const next = modalTransform.setTransformSnapSettings(settings);
    persistTransformSnapSettings(next);
    return next;
  }, { recordUndo: false });
  commandBus.register('transform.proportional_settings', ({ settings }) => {
    const next = modalTransform.setProportionalSettings(settings);
    persistProportionalSettings(next);
    refresh();
    return next;
  }, { recordUndo: false });
  commandBus.register('transform.proportional_toggle', () => {
    const next = modalTransform.setProportionalSettings({ enabled: !modalTransform.proportionalSettings.enabled });
    persistProportionalSettings(next);
    refresh();
    return next.enabled;
  }, { recordUndo: false });
  commandBus.register('cursor.set', ({ point }) => { sceneDocument.cursor.fromArray(point); refreshCursor(); return true; }, { recordUndo: false });
  commandBus.register('cursor.snap', ({ point, kind = 'surface' }) => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before snapping the 3D Cursor.', 'error');
      return false;
    }
    if (!Array.isArray(point) || point.length < 3 || !point.slice(0, 3).every(Number.isFinite) || !['surface', 'face', 'edge', 'vertex'].includes(kind)) return false;
    sceneDocument.cursor.fromArray(point.slice(0, 3));
    refreshCursor();
    refresh();
    notify(`3D Cursor snapped to ${kind === 'surface' ? 'the visible surface' : `the nearest ${kind}`}.`, 'success');
    return { changed: true, point: point.slice(0, 3), kind };
  });
  commandBus.register('cursor.snap_mode.toggle', () => viewport.setCursorSnapMode(!viewport.cursorSnapMode), { recordUndo: false });
  commandBus.register('object.surface_align_mode.toggle', () => {
    if (viewport.surfaceAlignMode) return viewport.setSurfaceAlignModeEnabled(false);
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish the active operation before enabling Surface Align.', 'error');
      return false;
    }
    if (sceneDocument.mode !== 'object' || sceneDocument.activeSelectionKind && sceneDocument.activeSelectionKind !== 'mesh' || !sceneDocument.activeObject || !sceneDocument.objects.includes(sceneDocument.activeObject)) {
      notify('Select one or more mesh objects in Object Mode before aligning rotation.', 'error');
      return false;
    }
    return viewport.setSurfaceAlignModeEnabled(true);
  }, { recordUndo: false });
  commandBus.register('object.align_rotation_to_surface', ({ normal, axis = 'z' } = {}) => {
    if (sceneDocument.mode !== 'object' || sceneDocument.activeSelectionKind && sceneDocument.activeSelectionKind !== 'mesh') {
      notify('Surface rotation alignment requires Object Mode mesh selection.', 'error');
      return false;
    }
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before aligning rotation.', 'error');
      return false;
    }
    const active = sceneDocument.activeObject;
    if (!active || !sceneDocument.objects.includes(active)) {
      notify('Select a mesh object before aligning rotation.', 'error');
      return false;
    }
    const targets = sceneDocument.getSelectedObjects();
    if (!targets.length) targets.push(active);
    if (!targets.includes(active)) targets.push(active);
    if (targets.length > 64 || targets.some(object => !object?.isMesh || !sceneDocument.objects.includes(object) ||
        !isObjectHierarchyVisible(object) || !viewport.isViewportObjectVisible(object))) {
      notify('Surface alignment requires at most 64 visible selected mesh objects.', 'error');
      return false;
    }
    if (hasSelectedAncestor(targets)) {
      notify('Select either a mesh parent or any of its descendants, not both, before aligning rotation.', 'error');
      return false;
    }
    const activeWorld = active.getWorldQuaternion(new THREE.Quaternion());
    const alignment = resolveSurfaceNormalAlignment({
      worldQuaternion: activeWorld.toArray(),
      normal,
      localAxis: axis
    });
    if (!alignment) {
      notify('The picked surface normal or alignment axis is invalid.', 'error');
      return false;
    }
    const delta = new THREE.Quaternion(...alignment.deltaQuaternion).normalize();
    const updates = [];
    for (const object of targets) {
      object.updateWorldMatrix(true, false);
      const currentWorld = object.getWorldQuaternion(new THREE.Quaternion());
      const nextWorld = delta.clone().multiply(currentWorld).normalize();
      const parentWorld = object.parent
        ? object.parent.getWorldQuaternion(new THREE.Quaternion()).normalize()
        : new THREE.Quaternion();
      const local = parentWorld.invert().multiply(nextWorld).normalize();
      if (![...nextWorld.toArray(), ...local.toArray()].every(Number.isFinite)) {
        notify('A selected object has an invalid transform; no rotations were changed.', 'error');
        return false;
      }
      updates.push({ object, local });
    }
    for (const { object, local } of updates) {
      object.quaternion.copy(local);
      object.updateMatrixWorld(true);
    }
    viewport.invalidateSelectionOutlines();
    refresh();
    notify(`Aligned ${targets.length} object${targets.length === 1 ? '' : 's'} · local ${axis.toUpperCase()} to surface normal.`, 'success');
    return { changed: true, count: targets.length, axis, normal: alignment.targetNormal };
  });
  commandBus.register('cursor.to_selection', () => {
    if (modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive) {
      notify('Finish or cancel the active operation before moving the 3D Cursor.', 'error');
      return false;
    }
    const point = sceneDocument.getSelectionCenterWorld();
    if (!point) {
      notify(sceneDocument.mode === 'edit'
        ? 'Select vertices, edges or faces before moving the 3D Cursor.'
        : 'Select one or more mesh objects before moving the 3D Cursor.', 'error');
      return false;
    }
    sceneDocument.cursor.fromArray(point);
    refreshCursor();
    refresh();
    notify('3D Cursor moved to the selection center.', 'success');
    return { changed: true, point };
  });
  commandBus.register('pivot.set', ({ pivot }) => {
    if (!['median', 'bounds', 'individual', 'cursor'].includes(pivot)) return false;
    sceneDocument.pivot = pivot; refresh(); return true;
  }, { recordUndo: false });
  commandBus.register('modifier.add', async ({ type }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject; if (!mesh) return notify('Select a mesh before adding a modifier.');
    const modifier = modifierStack.add(mesh, type);
    try {
      await modifierStack.evaluate(mesh);
    } catch (error) {
      mesh.userData.modifiers = (mesh.userData.modifiers || []).filter(item => item.id !== modifier.id);
      refreshModifiers();
      throw error;
    }
    refreshModifiers();
  });
  commandBus.register('modifier.remove', async ({ id }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject; if (!mesh) return;
    const modifiers = mesh.userData.modifiers || [];
    const index = modifiers.findIndex(item => item.id === id);
    if (index < 0) return;
    const [removed] = modifiers.splice(index, 1);
    try {
      if (modifiers.length) await modifierStack.evaluate(mesh);
      else { modifierStack.clearEvaluation(mesh); sceneDocument.updateMesh(mesh); }
    } catch (error) {
      modifiers.splice(index, 0, removed);
      refreshModifiers();
      throw error;
    }
    refreshModifiers();
  });
  commandBus.register('modifier.move', async ({ id, direction }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject;
    if (!mesh) return false;
    let reordered;
    try {
      reordered = await reorderModifierAndEvaluate(
        mesh, id, direction, target => modifierStack.evaluate(target)
      );
    } catch (error) {
      refreshModifiers();
      throw error;
    }
    if (!reordered) return false;
    refreshModifiers();
    return true;
  });
  commandBus.register('modifier.move_to', async ({ id, targetIndex }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject;
    if (!mesh) return false;
    let moved;
    try {
      moved = await moveModifierToIndexAndEvaluate(
        mesh, id, targetIndex, target => modifierStack.evaluate(target)
      );
    } catch (error) {
      refreshModifiers();
      throw error;
    }
    if (!moved) return false;
    refreshModifiers();
    return true;
  });
  commandBus.register('modifier.toggle', async ({ id }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject; const item = mesh?.userData?.modifiers?.find(m => m.id === id); if (!item) return;
    const previousValue = item.enabled;
    item.enabled = !previousValue;
    try {
      await modifierStack.evaluate(mesh);
    } catch (error) {
      item.enabled = previousValue;
      refreshModifiers();
      throw error;
    }
    refreshModifiers();
  });
  commandBus.register('modifier.update', async ({ id, field, value }) => {
    assertStableModelForModifiers();
    const mesh = sceneDocument.activeObject; const item = mesh?.userData.modifiers?.find(m => m.id === id); if (!item) return;
    const previousValue = item[field];
    item[field] = field === 'level'
      ? clampSubdivisionLevel(value)
      : field === 'mergeDistance' ? clampMirrorMergeDistance(value)
      : field === 'axis' ? normalizeMirrorAxis(value)
      : field === 'bisect' || field === 'bisectFlip' ? Boolean(value)
      : field === 'thickness' ? clampSolidifyThickness(value)
      : field === 'offset' ? clampSolidifyOffset(value)
      : field === 'count' ? Number(value) : value;
    try {
      await modifierStack.evaluate(mesh);
    } catch (error) {
      // A failed worker evaluation must not leave a new setting paired with the old mesh.
      item[field] = previousValue;
      refreshModifiers();
      throw error;
    }
    refreshModifiers();
  });
}
registerCommands();
loadingProgress(61, 'Modeling commands registered · preparing workspace controls…');

function faceIdForTriangle(hem, triangleIndex) {
  return hem.triangleFaceMap()[triangleIndex] ?? -1;
}
async function handleViewportCursorSnap(hit, pointer) {
  if (!hit?.point?.isVector3) return false;
  const mesh = hit.object;
  if (!mesh?.isMesh || !isObjectHierarchyVisible(mesh)) return false;
  let worldPoint = hit.point.clone();
  let kind = 'surface';
  if (sceneDocument.mode === 'edit') {
    if (mesh !== sceneDocument.activeObject) {
      notify('Cursor Snap in Edit Mode uses the active editable mesh.', 'error');
      return false;
    }
    if (!await sceneDocument.ensureObjectMeshHot(mesh)) return false;
    const hem = mesh.userData?.hem;
    if (!hem) {
      notify('Editable topology is unavailable for this mesh.', 'error');
      return false;
    }
    if (!hasActiveEvaluatedModifiers(mesh)) {
      const faceId = faceIdForTriangle(hem, hit.faceIndex ?? 0);
      mesh.updateWorldMatrix(true, false);
      viewport.camera.updateMatrixWorld(true);
      const rect = viewport.renderer.domElement.getBoundingClientRect();
      const project = localPoint => {
        const world = new THREE.Vector3(...localPoint).applyMatrix4(mesh.matrixWorld);
        const cameraPoint = world.clone().applyMatrix4(viewport.camera.matrixWorldInverse);
        const projection = viewport.camera.projectionMatrix.elements;
        const clipW = projection[3] * cameraPoint.x + projection[7] * cameraPoint.y +
          projection[11] * cameraPoint.z + projection[15];
        const projected = world.project(viewport.camera);
        if (!Number.isFinite(projected.z) || !Number.isFinite(clipW) || clipW <= 1e-8) return null;
        return {
          x: rect.left + (projected.x + 1) * rect.width * 0.5,
          y: rect.top + (1 - projected.y) * rect.height * 0.5,
          z: projected.z,
          w: clipW
        };
      };
      const hitLocal = mesh.worldToLocal(hit.point.clone()).toArray();
      const target = resolveCursorSnapTarget({
        hem,
        faceId,
        selectionMode: sceneDocument.selectionMode,
        hitPoint: hitLocal,
        pointer,
        project,
        maxDistance: matchMedia('(pointer: coarse)').matches ? 27 : 18
      });
      if (!target) {
        const label = sceneDocument.selectionMode === 'vertex' ? 'vertex' : 'edge';
        notify(`Tap closer to a visible ${label} to snap the cursor.`, 'error');
        return false;
      }
      worldPoint = mesh.localToWorld(new THREE.Vector3(...target.localPoint));
      kind = target.kind;
    }
  }
  const result = await run('cursor.snap', { point: worldPoint.toArray(), kind });
  return Boolean(result?.changed);
}
viewport.onCursorSnap = handleViewportCursorSnap;
viewport.onSurfaceAlign = async (hit, normal) => {
  if (sceneDocument.mode !== 'object') {
    notify('Switch to Object Mode before aligning rotation to a surface.', 'error');
    return false;
  }
  if (!hit?.object?.isMesh || !sceneDocument.objects.includes(hit.object)) {
    notify('Choose a visible scene mesh face as the alignment target.', 'error');
    return false;
  }
  const selected = sceneDocument.getSelectedObjects();
  if (!selected.includes(sceneDocument.activeObject) && sceneDocument.activeObject) selected.push(sceneDocument.activeObject);
  if (selected.includes(hit.object)) {
    notify('The alignment target must be an unselected mesh; select a different visible surface.', 'error');
    return false;
  }
  const axis = $('#surface-align-axis')?.value || 'z';
  const result = await run('object.align_rotation_to_surface', { normal: normal.toArray(), axis });
  return Boolean(result?.changed);
};
viewport.onSurfaceAlignModeChange = active => {
  const button = $('#surface-align-rotation-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(active));
  button.classList.toggle('active', active);
  button.textContent = active ? 'Cancel Align' : 'Align Rotation to Surface';
  button.title = active
    ? 'Cancel one-shot surface-normal rotation alignment'
    : 'Tap an unselected visible mesh face to align the selected objects';
};
viewport.onCursorSnapModeChange = active => {
  const button = $('#cursor-snap-toggle');
  if (!button) return;
  button.setAttribute('aria-pressed', String(active));
  button.classList.toggle('active', active);
  button.textContent = active ? 'Cancel Snap' : 'Snap to Element';
  button.title = active ? 'Cancel one-shot cursor snap' : 'Tap a visible mesh vertex, edge, face or surface to place the 3D Cursor';
};
async function handleViewportSelection(hit, pointer, event) {
  if (modalTransform.active || loopCutModal.active || bevelModal.active) return;
  if (!hit) {
    if (sceneDocument.mode === 'object') {
      const additive = Boolean(event?.shiftKey);
      run('object.select',{mesh:null,additive,toggle:additive});
    } else run('mesh.clear_selection');
    return;
  }
  if (sceneDocument.mode === 'object') {
    const additive = Boolean(event?.shiftKey);
    run('object.select',{mesh:hit.object,additive,toggle:additive});
    return;
  }
  if (!isEditModeMeshTarget(sceneDocument.getEditModeMeshes(), hit.object)) {
    status('Edit Mode selection is limited to the meshes selected when Edit Mode began. Return to Object Mode to change the mesh selection.');
    return;
  }
  try {
    if (!await sceneDocument.ensureObjectMeshHot(hit.object)) return;
    const faceId = faceIdForTriangle(hit.object.userData?.hem, hit.faceIndex ?? 0);
    run('mesh.select_from_hit', { mesh: hit.object, faceId, event: event ? { clientX: event.clientX, clientY: event.clientY, shiftKey: event.shiftKey } : null });
  } catch (error) {
    notify(`Could not load mesh topology: ${error?.message || String(error)}`, 'error');
  }
}

function refreshCursor() {
  const p = sceneDocument.cursor;
  $('#cursor-coords').textContent = `X ${p.x.toFixed(2)} · Y ${p.y.toFixed(2)} · Z ${p.z.toFixed(2)}`;
  const projected = p.clone().project(viewport.camera), rect = $('#viewport').getBoundingClientRect();
  const el = $('#cursor-reticle'); el.style.left = `${(projected.x+1)*rect.width/2}px`; el.style.top = `${(-projected.y+1)*rect.height/2}px`; el.hidden = projected.z > 1;
}
function bindModifierDragHandle(handle, card, modifierId, modifierType, listHost) {
  handle.addEventListener('pointerdown', event => {
    if (event.button !== 0 || modifierStack.busy || activeModifierDragSession) return;
    event.preventDefault();
    const session = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      modifierId,
      modifierType,
      sourceCard: card,
      handle,
      listHost,
      moved: false,
      targetIndex: null
    };
    activeModifierDragSession = session;
    try { handle.setPointerCapture(event.pointerId); } catch {}

    const clearTargets = () => {
      listHost.querySelectorAll('.modifier-card.is-drop-before,.modifier-card.is-drop-after')
        .forEach(target => target.classList.remove('is-drop-before', 'is-drop-after'));
    };
    const setAnnouncedPosition = () => {
      const output = listHost.querySelector('.modifier-drag-announcer');
      if (output && session.targetIndex !== null) {
        output.textContent = `${modifierType} moved preview · position ${session.targetIndex + 1} of ${sceneDocument.activeObject?.userData?.modifiers?.length || 0}`;
      }
    };
    const chooseDropTarget = pointerEvent => {
      const cards = [...listHost.querySelectorAll('.modifier-card[data-modifier-id]')];
      if (!cards.length) return null;
      const hostRect = listHost.getBoundingClientRect();
      if (pointerEvent.clientX < hostRect.left || pointerEvent.clientX > hostRect.right) return null;
      let target = document.elementFromPoint(pointerEvent.clientX, pointerEvent.clientY)?.closest?.('.modifier-card[data-modifier-id]');
      if (!target || target.parentElement !== listHost) {
        const firstRect = cards[0].getBoundingClientRect();
        const lastRect = cards[cards.length - 1].getBoundingClientRect();
        if (pointerEvent.clientY <= firstRect.top) target = cards[0];
        else if (pointerEvent.clientY >= lastRect.bottom) target = cards[cards.length - 1];
        else {
          target = cards.reduce((nearest, candidate) => {
            const rect = candidate.getBoundingClientRect();
            const distance = Math.abs(pointerEvent.clientY - (rect.top + rect.height / 2));
            return !nearest || distance < nearest.distance ? { card: candidate, distance } : nearest;
          }, null)?.card || null;
        }
      }
      if (!target) return null;
      const rect = target.getBoundingClientRect();
      const after = pointerEvent.clientY >= rect.top + rect.height / 2;
      const modifiers = sceneDocument.activeObject?.userData?.modifiers || [];
      const targetIndex = resolveModifierDropIndex(modifiers, modifierId, target.dataset.modifierId, after);
      return targetIndex === null ? null : { card: target, after, targetIndex };
    };
    const onMove = pointerEvent => {
      if (pointerEvent.pointerId !== session.pointerId) return;
      const distance = Math.hypot(pointerEvent.clientX - session.startX, pointerEvent.clientY - session.startY);
      if (!session.moved && distance < 7) return;
      session.moved = true;
      pointerEvent.preventDefault();
      card.classList.add('is-dragging');
      handle.setAttribute('aria-grabbed', 'true');
      const target = chooseDropTarget(pointerEvent);
      clearTargets();
      session.targetIndex = target?.targetIndex ?? null;
      if (target) target.card.classList.add(target.after ? 'is-drop-after' : 'is-drop-before');
      setAnnouncedPosition();
      if (session.targetIndex !== null) status(`Reordering ${modifierType} · release to place at ${session.targetIndex + 1}`);
    };
    const cleanup = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('keydown', onKeyDown, true);
      window.removeEventListener('blur', onBlur);
      clearTargets();
      card.classList.remove('is-dragging');
      handle.setAttribute('aria-grabbed', 'false');
      if (activeModifierDragSession === session) activeModifierDragSession = null;
    };
    const onUp = async pointerEvent => {
      if (pointerEvent.pointerId !== session.pointerId) return;
      cleanup();
      if (!session.moved) return;
      if (session.targetIndex === null) {
        status('Modifier reorder cancelled · drop inside the modifier list');
        return;
      }
      const originalIndex = (sceneDocument.activeObject?.userData?.modifiers || []).findIndex(item => item?.id === modifierId);
      if (originalIndex < 0 || originalIndex === session.targetIndex) {
        status('Modifier order unchanged');
        return;
      }
      const accepted = await run('modifier.move_to', { id: modifierId, targetIndex: session.targetIndex });
      if (accepted) notify(`${modifierType} moved to stage ${session.targetIndex + 1}.`, 'success');
    };
    const onCancel = pointerEvent => {
      if (pointerEvent.pointerId !== session.pointerId) return;
      cleanup();
      status('Modifier reorder cancelled · original order kept');
    };
    const onKeyDown = keyEvent => {
      if (keyEvent.key !== 'Escape') return;
      keyEvent.preventDefault();
      cleanup();
      status('Modifier reorder cancelled · original order kept');
    };
    const onBlur = () => {
      cleanup();
      status('Modifier reorder cancelled · original order kept');
    };
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('keydown', onKeyDown, true);
    window.addEventListener('blur', onBlur);
  });
}

function refreshModifiers() {
  const host = $('#modifier-list'), mesh = sceneDocument.activeObject, modifiers = mesh?.userData.modifiers || [];
  host.replaceChildren();
  if (!mesh) { host.innerHTML = '<div class="empty-state">Select a mesh to manage its modifiers.</div>'; return; }
  if (!modifiers.length) { host.innerHTML = '<div class="empty-state">No modifiers yet. Add one above.</div>'; return; }

  const summary = summarizeModifierStack(modifiers);
  const lastStageDiagnostics = new Map(modifierStack.getLastDiagnostics(mesh).map(item => [item.modifierId, item]));
  const stagePreview = modifierStack.getStagePreviewInfo(mesh);
  const displayedGeometry = stagePreview ? mesh.geometry : (mesh.userData.evaluatedGeometry || mesh.geometry);
  const displayedVertices = displayedGeometry?.getAttribute?.('position')?.count ?? displayedGeometry?.attributes?.position?.count ?? 0;
  const displayedIndices = displayedGeometry?.index?.count ?? displayedGeometry?.index?.array?.length ?? 0;
  const diagnostics = document.createElement('section');
  diagnostics.className = 'modifier-stack-summary';
  diagnostics.setAttribute('aria-label', 'Modifier stack diagnostics');
  const diagnosticsHeading = document.createElement('strong');
  diagnosticsHeading.textContent = 'STACK DIAGNOSTICS';
  const diagnosticsCounts = document.createElement('div');
  diagnosticsCounts.className = 'modifier-stack-counts';
  diagnosticsCounts.textContent = `${summary.enabledCount} enabled · ${summary.disabledCount} bypassed · ${summary.totalCount} total`;
  const diagnosticsOrder = document.createElement('div');
  diagnosticsOrder.className = 'modifier-stack-order';
  diagnosticsOrder.textContent = `ORDER · ${summary.order.map(item => `${item.type[0].toUpperCase()}${item.type.slice(1)}${item.enabled ? '' : ' (off)'}`).join(' → ')}`;
  const diagnosticsOutput = document.createElement('div');
  diagnosticsOutput.className = 'modifier-stack-output';
  diagnosticsOutput.textContent = displayedGeometry
    ? `${stagePreview ? 'Temporary stage preview' : 'Displayed mesh'} · ${displayedVertices.toLocaleString()} vertices · ${Math.floor(displayedIndices / 3).toLocaleString()} triangles`
    : 'Displayed mesh statistics unavailable';
  diagnostics.append(diagnosticsHeading, diagnosticsCounts, diagnosticsOrder, diagnosticsOutput);
  if (stagePreview) {
    const previewBanner = document.createElement('div');
    previewBanner.className = 'modifier-stage-preview-banner';
    const previewLabel = document.createElement('span');
    const previewName = String(stagePreview.modifierType || 'modifier').replace(/^./, value => value.toUpperCase());
    previewLabel.textContent = `PREVIEW · output after stage ${stagePreview.stageIndex + 1} (${previewName})`;
    const restoreButton = document.createElement('button');
    restoreButton.type = 'button';
    restoreButton.textContent = 'Return to final result';
    restoreButton.addEventListener('click', () => {
      modifierStack.restoreStagePreview(mesh);
      status('Final modifier stack result restored');
      refreshModifiers();
    });
    previewBanner.append(previewLabel, restoreButton);
    diagnostics.append(previewBanner);
  }
  host.append(diagnostics);
  const dragAnnouncer = document.createElement('div');
  dragAnnouncer.className = 'modifier-drag-announcer visually-hidden';
  dragAnnouncer.setAttribute('role', 'status');
  dragAnnouncer.setAttribute('aria-live', 'polite');
  host.append(dragAnnouncer);

  for (const [index, mod] of modifiers.entries()) {
    const card = document.createElement('div');
    card.className = 'modifier-card';
    card.dataset.modifierId = mod.id;
    card.dataset.stackPosition = String(index + 1);
    const title = document.createElement('header');
    const titleGroup = document.createElement('span');
    titleGroup.className = 'modifier-card-title';
    const dragHandle = document.createElement('span');
    dragHandle.className = 'modifier-drag-handle';
    dragHandle.textContent = '⠿';
    dragHandle.title = 'Drag to move this modifier to any stack position';
    dragHandle.setAttribute('aria-hidden', 'true');
    const titleText = document.createElement('span');
    titleText.textContent = mod.type[0].toUpperCase()+mod.type.slice(1);
    titleGroup.append(dragHandle, titleText);
    const actions = document.createElement('span');
    actions.className = 'modifier-card-actions';
    const moveUp = document.createElement('button');
    moveUp.type = 'button';
    moveUp.className = 'modifier-order-button';
    moveUp.textContent = '↑';
    moveUp.title = `Move ${mod.type} earlier in the stack`;
    moveUp.setAttribute('aria-label', `Move ${mod.type} modifier ${index + 1} up`);
    moveUp.dataset.stackBoundary = String(index === 0);
    moveUp.disabled = index === 0;
    moveUp.addEventListener('click', () => run('modifier.move', { id: mod.id, direction: 'up' }));
    const moveDown = document.createElement('button');
    moveDown.type = 'button';
    moveDown.className = 'modifier-order-button';
    moveDown.textContent = '↓';
    moveDown.title = `Move ${mod.type} later in the stack`;
    moveDown.setAttribute('aria-label', `Move ${mod.type} modifier ${index + 1} down`);
    moveDown.dataset.stackBoundary = String(index === modifiers.length - 1);
    moveDown.disabled = index === modifiers.length - 1;
    moveDown.addEventListener('click', () => run('modifier.move', { id: mod.id, direction: 'down' }));
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.textContent = mod.enabled ? 'On' : 'Off';
    toggle.setAttribute('aria-label', `${mod.enabled ? 'Disable' : 'Enable'} ${mod.type} modifier`);
    toggle.addEventListener('click', () => run('modifier.toggle', { id: mod.id }));
    const remove = document.createElement('button');
    remove.type = 'button';
    remove.textContent = '×';
    remove.title = 'Remove modifier';
    remove.setAttribute('aria-label', `Remove ${mod.type} modifier`);
    remove.addEventListener('click', () => run('modifier.remove', { id: mod.id }));
    actions.append(moveUp, moveDown, toggle, remove);
    title.append(titleGroup, actions);
    bindModifierDragHandle(dragHandle, card, mod.id, titleText.textContent, host);
    card.append(title);

    const stage = document.createElement('div');
    stage.className = 'modifier-stage-meta';
    stage.textContent = `STAGE ${String(index + 1).padStart(2, '0')} · ${mod.enabled ? 'ENABLED' : 'DISABLED · BYPASSED'}`;
    card.append(stage);

    const stageDiagnostic = lastStageDiagnostics.get(mod.id);
    const inspector = document.createElement('details');
    inspector.className = 'modifier-stage-inspector';
    inspector.setAttribute('aria-label', `${mod.type} stage output inspection`);
    const inspectorSummary = document.createElement('summary');
    inspectorSummary.textContent = stageDiagnostic
      ? 'Inspect last accepted stage output'
      : 'Inspect stage details';
    inspector.append(inspectorSummary);
    const inspectorBody = document.createElement('div');
    inspectorBody.className = 'modifier-stage-inspector-body';
    if (stageDiagnostic) {
      const state = document.createElement('strong');
      state.className = `modifier-stage-result-state ${stageDiagnostic.state}`;
      state.textContent = stageDiagnostic.state === 'bypassed' ? 'BYPASSED · NO GEOMETRY CHANGE' : 'COMPLETED';
      inspectorBody.append(state);
      const addInspectionRow = (label, value) => {
        const row = document.createElement('div');
        row.className = 'modifier-stage-inspector-row';
        const key = document.createElement('span'); key.textContent = label;
        const detail = document.createElement('b'); detail.textContent = value;
        row.append(key, detail); inspectorBody.append(row);
      };
      const formatCounts = counts => `${counts.vertices.toLocaleString()} vertices · ${counts.triangles.toLocaleString()} triangles`;
      const formatDelta = delta => `${delta.vertices > 0 ? '+' : ''}${delta.vertices.toLocaleString()} vertices · ${delta.triangles > 0 ? '+' : ''}${delta.triangles.toLocaleString()} triangles`;
      addInspectionRow('INPUT', formatCounts(stageDiagnostic.input));
      addInspectionRow('OUTPUT', formatCounts(stageDiagnostic.output));
      addInspectionRow('CHANGE', formatDelta(stageDiagnostic.delta));
      addInspectionRow('STAGE TIME', `${stageDiagnostic.elapsedMs.toFixed(1)} ms · worker round-trip`);
      addInspectionRow('SETTINGS', stageDiagnostic.settings);
    } else {
      const empty = document.createElement('p');
      empty.className = 'modifier-stage-inspector-empty';
      empty.textContent = 'No successful stage result is recorded yet. Details appear after the complete modifier stack finishes.';
      inspectorBody.append(empty);
    }
    const previewButton = document.createElement('button');
    previewButton.type = 'button';
    previewButton.className = 'modifier-stage-preview-button';
    const isCurrentPreview = stagePreview?.modifierId === mod.id;
    previewButton.textContent = isCurrentPreview ? 'Currently previewing this stage' : 'Preview output after this stage';
    previewButton.disabled = isCurrentPreview;
    previewButton.dataset.previewActive = String(isCurrentPreview);
    previewButton.setAttribute('aria-label', `Preview output after ${mod.type} stage ${index + 1}`);
    previewButton.addEventListener('click', async () => {
      if (modifierStack.busy) return;
      previewButton.disabled = true;
      try {
        await modifierStack.previewStage(mesh, index);
        status(`Previewing output after ${mod.type} stage ${index + 1}`);
        refreshModifiers();
      } catch (error) {
        notify(error?.message || String(error), 'error');
        status(`Stage preview failed · ${error?.message || 'unknown error'}`);
        refreshModifiers();
      } finally {
        syncModifierBusyControls();
      }
    });
    inspectorBody.append(previewButton);
    const retentionNote = document.createElement('small');
    retentionNote.textContent = 'Stage previews re-run only the stack prefix and temporarily display one output. Intermediate geometry buffers are discarded when you return to the final result.';
    inspectorBody.append(retentionNote);
    inspector.append(inspectorBody);
    card.append(inspector);

    const addField=(label,field,value,limits={})=>{
      const row=document.createElement('label'); row.textContent=label; const input=document.createElement('input'); input.type='number';
      if(Number.isFinite(limits.min)) input.min=String(limits.min);
      if(Number.isFinite(limits.max)) input.max=String(limits.max);
      if(Number.isFinite(limits.step)) input.step=String(limits.step);
      input.value=value; input.addEventListener('change',()=>run('modifier.update',{id:mod.id,field,value:input.value})); row.append(input); card.append(row); bindNumericReadout(input);
    };
      if(mod.type==='mirror'){
      const row=document.createElement('label'); row.textContent='Axis'; const select=document.createElement('select');
      for(const axis of ['x','y','z']){const option=document.createElement('option');option.value=axis;option.textContent=axis.toUpperCase();select.append(option);} select.value=mod.axis;
      select.addEventListener('change',()=>run('modifier.update',{id:mod.id,field:'axis',value:select.value}));row.append(select);card.append(row);
      const addToggleField=(label,field,value)=>{
        const toggleRow=document.createElement('label'); toggleRow.textContent=label;
        const input=document.createElement('input'); input.type='checkbox'; input.checked=value===true;
        input.addEventListener('change',()=>run('modifier.update',{id:mod.id,field,value:input.checked}));
        toggleRow.append(input); card.append(toggleRow); return toggleRow;
      };
      const bisectEnabled=mod.bisect!==false;
      addToggleField('Bisect at center plane','bisect',bisectEnabled);
      const flipRow=addToggleField('Flip retained side','bisectFlip',mod.bisectFlip===true);
      flipRow.hidden=!bisectEnabled;
      addField('Merge Distance','mergeDistance',clampMirrorMergeDistance(mod.mergeDistance),{min:0,max:1,step:0.001});
    }
    if(mod.type==='array') addField('Copies','count',mod.count);
    if(mod.type==='solidify') {
      addField('Thickness','thickness',clampSolidifyThickness(mod.thickness),{min:0.0001,max:1000,step:0.001});
      const positionControl=document.createElement('section');
      positionControl.className='solidify-position-control';
      positionControl.setAttribute('aria-label','Solidify shell position');
      const positionHeading=document.createElement('div');
      positionHeading.className='solidify-position-heading';
      positionHeading.textContent='SHELL POSITION';
      const positionButtons=document.createElement('div');
      positionButtons.className='solidify-position-buttons';
      positionButtons.setAttribute('role','group');
      positionButtons.setAttribute('aria-label','Choose shell position');
      const activeOffset=clampSolidifyOffset(mod.offset);
      for(const option of [{value:-1,label:'INSIDE'},{value:0,label:'CENTER'},{value:1,label:'OUTSIDE'}]) {
        const choice=document.createElement('button');
        choice.type='button';
        choice.className='solidify-position-button';
        choice.textContent=option.label;
        choice.setAttribute('aria-pressed',String(activeOffset===option.value));
        choice.addEventListener('click',()=>run('modifier.update',{id:mod.id,field:'offset',value:option.value}));
        positionButtons.append(choice);
      }
      positionControl.append(positionHeading,positionButtons);
      card.append(positionControl);
    }
    if(mod.type==='subdivision') {
      const activeLevel = clampSubdivisionLevel(mod.level);
      const levelControl=document.createElement('section');
      levelControl.className='modifier-level-control';
      levelControl.setAttribute('aria-label','Catmull-Clark subdivision level');
      const levelHeading=document.createElement('div');
      levelHeading.className='modifier-level-heading';
      const levelLabel=document.createElement('span');
      levelLabel.textContent='SUBDIVISION LEVEL';
      const currentLevel=document.createElement('strong');
      currentLevel.textContent=`LEVEL ${activeLevel}`;
      currentLevel.setAttribute('aria-live','polite');
      levelHeading.append(levelLabel,currentLevel);
      const levelButtons=document.createElement('div');
      levelButtons.className='modifier-level-buttons';
      levelButtons.setAttribute('role','group');
      levelButtons.setAttribute('aria-label','Choose subdivision level');
      for(const option of getSubdivisionLevelOptions(activeLevel)) {
        const choice=document.createElement('button');
        choice.type='button';
        choice.className='modifier-level-button';
        choice.textContent=option.label;
        choice.setAttribute('aria-pressed',String(option.selected));
        choice.title=`Set Catmull–Clark subdivision to level ${option.level}`;
        choice.addEventListener('click',async()=>{
          if(option.selected || levelButtons.dataset.busy==='true')return;
          levelButtons.dataset.busy='true';
          levelButtons.setAttribute('aria-busy','true');
          levelButtons.querySelectorAll('button').forEach(button=>button.disabled=true);
          await run('modifier.update',{id:mod.id,field:'level',value:option.level});
          // A successful update rebuilds the card in refreshModifiers(). On failure,
          // restore the current level choices and leave the last good geometry intact.
          if(levelButtons.isConnected)refreshModifiers();
        });
        levelButtons.append(choice);
      }
      levelControl.append(levelHeading,levelButtons);
      card.append(levelControl);
    }
    host.append(card);
  }
  syncModifierBusyControls();
}

function getUVSeamCoordinates(mesh) {
  const positions = mesh?.userData?.hem?.positions;
  const seams = mesh?.userData?.bl3ndUVSeamEdges;
  if (!Array.isArray(positions) || !Array.isArray(seams)) return [];
  return seams.map(pair => {
    if (!Array.isArray(pair) || pair.length !== 2) return null;
    const first = positions[pair[0]], second = positions[pair[1]];
    if (!first || !second || first.length < 3 || second.length < 3) return null;
    const coordinates = [first.slice(0, 3), second.slice(0, 3)];
    return coordinates.every(point => point.every(Number.isFinite)) ? coordinates : null;
  }).filter(Boolean);
}

function getSelectedUVSeamEdges(mesh = sceneDocument.activeObject) {
  const hem = mesh?.userData?.hem;
  if (!hem?.edgeSelection?.size) return [];
  return [...hem.edgeSelection].map(id => hem.edges[id]?.vertices ? [...hem.edges[id].vertices] : null).filter(Boolean);
}

function uvSeamCoordinateKey(first, second) {
  const key = point => point.slice(0, 3).map(value => Math.round(Number(value) * 100000)).join(',');
  const a = key(first), b = key(second);
  return a < b ? `${a}~${b}` : `${b}~${a}`;
}

function findUVSeamSegments(geometry, cornerUVs, seamCoordinates) {
  const position = geometry?.getAttribute?.('position');
  const index = geometry?.getIndex?.() || geometry?.index;
  const indices = index?.array || index;
  if (!position?.array || position.itemSize !== 3 || !indices?.length || !cornerUVs || !seamCoordinates?.length) return [];
  const seamKeys = new Set(seamCoordinates.map(pair => uvSeamCoordinateKey(pair[0], pair[1])));
  const segments = [];
  const keyAt = vertex => [0, 1, 2].map(axis => Math.round(position.array[vertex * 3 + axis] * 100000)).join(',');
  for (let triangle = 0; triangle < indices.length / 3; triangle++) {
    const ids = [0, 1, 2].map(corner => Number(indices[triangle * 3 + corner]));
    if (ids.some(id => !Number.isInteger(id) || id < 0 || id >= position.count)) continue;
    for (let edge = 0; edge < 3; edge++) {
      const firstCorner = edge, secondCorner = (edge + 1) % 3;
      const firstKey = keyAt(ids[firstCorner]), secondKey = keyAt(ids[secondCorner]);
      const key = firstKey < secondKey ? `${firstKey}~${secondKey}` : `${secondKey}~${firstKey}`;
      if (!seamKeys.has(key)) continue;
      const a = (triangle * 3 + firstCorner) * 2, b = (triangle * 3 + secondCorner) * 2;
      segments.push([cornerUVs[a], cornerUVs[a + 1], cornerUVs[b], cornerUVs[b + 1]]);
    }
  }
  return segments;
}

function refreshUVPreview(cornerOverrides = null) {
  const canvas = $('#uv-preview');
  if (!canvas) return;
  const context = canvas.getContext?.('2d');
  if (!context) return;
  const width = canvas.width, height = canvas.height;
  const inset = 16;
  context.clearRect(0, 0, width, height);
  context.fillStyle = '#171b21';
  context.fillRect(0, 0, width, height);
  const x0 = inset, y0 = inset, size = Math.min(width - inset * 2, height - inset * 2);
  const x = value => x0 + value * size;
  const y = value => y0 + (1 - value) * size;
  context.save();
  context.strokeStyle = '#3c4652';
  context.lineWidth = 1;
  for (let step = 0; step <= 4; step++) {
    const value = step / 4;
    context.beginPath(); context.moveTo(x(value), y(0)); context.lineTo(x(value), y(1)); context.stroke();
    context.beginPath(); context.moveTo(x(0), y(value)); context.lineTo(x(1), y(value)); context.stroke();
  }
  context.strokeStyle = '#8d9aaa';
  context.lineWidth = 1.5;
  context.strokeRect(x0, y0, size, size);
  const owner = sceneDocument.activeObject;
  const geometry = owner?.geometry;
  if (owner !== uvPreviewOwner) {
    uvPreviewOwner = owner;
    uvPreviewSelectedIsland = -1;
    uvPreviewSelectedVertex = null;
    uvPreviewEdgeSelectMode = false;
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    uvPreviewDrag = null;
    $('#uv-island-scale') && ($('#uv-island-scale').value = '1');
    $('#uv-island-scale-value') && ($('#uv-island-scale-value').textContent = '1.00×');
    $('#uv-island-rotation') && ($('#uv-island-rotation').value = '0');
    $('#uv-island-rotation-value') && ($('#uv-island-rotation-value').textContent = '0°');
    uvPreviewGeometryCache = null;
    uvPreviewIslandCache = null;
    uvPreviewOverlapCache = null;
    uvPreviewQualityAnalysis = null;
    uvPreviewQualityOwner = null;
    uvPreviewQualityGeometry = null;
    uvPreviewQualityCornerSignature = null;
    uvPreviewQualityTriangleMap = null;
    uvPreviewQualityVisible = false;
  }
  const seamCoordinates = getUVSeamCoordinates(owner);
  const seamCacheKey = (owner?.userData?.bl3ndUVSeamEdges || []).map(pair => `${pair[0]}:${pair[1]}`).join('|');
  if (geometry !== uvPreviewGeometryCache || seamCacheKey !== uvPreviewSeamCacheKey) {
    uvPreviewSelectedVertex = null;
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    if (seamCacheKey !== uvPreviewSeamCacheKey) {
      uvPreviewSelectedIsland = -1;
      $('#uv-island-scale') && ($('#uv-island-scale').value = '1');
      $('#uv-island-scale-value') && ($('#uv-island-scale-value').textContent = '1.00×');
      $('#uv-island-rotation') && ($('#uv-island-rotation').value = '0');
      $('#uv-island-rotation-value') && ($('#uv-island-rotation-value').textContent = '0°');
    }
    uvPreviewGeometryCache = geometry;
    uvPreviewSeamCacheKey = seamCacheKey;
    uvPreviewIslandCache = buildUVIslands(geometry, 25000, seamCoordinates);
    uvPreviewOverlapCache = uvPreviewIslandCache?.truncated
      ? null
      : analyzeUVOverlaps(geometry, uvPreviewIslandCache?.islands || [], { maxTriangles: 6000, maxComparisons: 120000 });
    uvPreviewQualityAnalysis = null;
    uvPreviewQualityOwner = null;
    uvPreviewQualityGeometry = null;
    uvPreviewQualityCornerSignature = null;
    uvPreviewQualityTriangleMap = null;
    uvPreviewQualityVisible = false;
    if (uvPreviewSelectedIsland >= (uvPreviewIslandCache?.islands?.length || 0)) uvPreviewSelectedIsland = -1;
  }
  const preview = buildUVPreviewSegments(geometry, 3500);
  const islands = uvPreviewIslandCache?.islands || [];
  const overlapIslandIds = new Set(uvPreviewOverlapCache?.islandIds || []);
  const pinnedTriangleIds = owner?.userData?.bl3ndUVPinnedTriangles || [];
  const pinnedIslandIds = getPinnedUVIslandIds(islands, pinnedTriangleIds);
  const vertexPins = Array.isArray(owner?.userData?.bl3ndUVVertexPins) ? owner.userData.bl3ndUVVertexPins : [];
  const vertexPinnedTriangles = getUVVertexPinTriangleIndices(vertexPins);
  const vertexPinnedIslandIds = getPinnedUVIslandIds(islands, vertexPinnedTriangles);
  const fixedIslandIds = new Set([...pinnedIslandIds, ...vertexPinnedIslandIds]);
  const currentCorners = cornerOverrides || readUVCornerCoordinates(geometry);
  const currentCornerSignature = cornerOverrides ? null : uvCornerLayoutSignature(currentCorners);
  if (!cornerOverrides && uvPreviewQualityAnalysis?.ok && uvPreviewQualityCornerSignature
    && currentCornerSignature !== uvPreviewQualityCornerSignature) {
    uvPreviewQualityAnalysis = null;
    uvPreviewQualityOwner = null;
    uvPreviewQualityGeometry = null;
    uvPreviewQualityCornerSignature = null;
    uvPreviewQualityTriangleMap = null;
    uvPreviewQualityVisible = false;
  }
  const qualityCurrent = Boolean(!cornerOverrides && uvPreviewQualityAnalysis?.ok
    && uvPreviewQualityOwner === owner && uvPreviewQualityGeometry === geometry
    && currentCornerSignature === uvPreviewQualityCornerSignature);
  const qualityTriangleMap = qualityCurrent ? uvPreviewQualityTriangleMap : null;
  const showQualityHeatmap = Boolean(qualityCurrent && uvPreviewQualityVisible && qualityTriangleMap);
  context.save();
  context.beginPath(); context.rect(x0, y0, size, size); context.clip();
  if (!uvPreviewIslandCache?.truncated && islands.length && currentCorners) {
    const sampleStep = Math.max(1, Math.ceil((uvPreviewIslandCache.triangleCount || 0) / 3500));
    for (let islandIndex = 0; islandIndex < islands.length; islandIndex++) {
      const island = islands[islandIndex];
      const selected = islandIndex === uvPreviewSelectedIsland;
      const overlapping = overlapIslandIds.has(islandIndex);
      const pinned = pinnedIslandIds.has(island.id);
      context.beginPath();
      for (const triangle of island.triangleIndices) {
        if (triangle % sampleStep !== 0) continue;
        const a = triangle * 3;
        context.moveTo(x(currentCorners[(a + 0) * 2]), y(currentCorners[(a + 0) * 2 + 1]));
        context.lineTo(x(currentCorners[(a + 1) * 2]), y(currentCorners[(a + 1) * 2 + 1]));
        context.lineTo(x(currentCorners[(a + 2) * 2]), y(currentCorners[(a + 2) * 2 + 1]));
        context.closePath();
      }
      if (showQualityHeatmap) {
        for (const triangle of island.triangleIndices) {
          if (triangle % sampleStep !== 0) continue;
          const metric = qualityTriangleMap.get(triangle);
          const corner = triangle * 3;
          context.beginPath();
          context.moveTo(x(currentCorners[corner * 2]), y(currentCorners[corner * 2 + 1]));
          context.lineTo(x(currentCorners[(corner + 1) * 2]), y(currentCorners[(corner + 1) * 2 + 1]));
          context.lineTo(x(currentCorners[(corner + 2) * 2]), y(currentCorners[(corner + 2) * 2 + 1]));
          context.closePath();
          context.fillStyle = uvStretchHeatColor(metric?.stretchFactor);
          context.fill();
        }
        if (selected || pinned) {
          context.fillStyle = selected ? 'rgba(255, 164, 78, 0.24)' : 'rgba(83, 215, 237, 0.14)';
          context.fill();
        }
      } else {
        context.fillStyle = selected ? 'rgba(255, 164, 78, 0.22)' : overlapping ? 'rgba(235, 91, 99, 0.22)' : pinned ? 'rgba(83, 215, 237, 0.13)' : `hsla(${(islandIndex * 137.508) % 360}, 45%, 68%, 0.09)`;
        context.fill();
      }
      context.strokeStyle = selected ? '#ffc17d' : pinned ? '#53d7ed' : overlapping ? '#f06c75' : '#d8a77f';
      context.lineWidth = selected || pinned ? 1.8 : overlapping ? 1.35 : 0.75;
      context.setLineDash(pinned ? [3, 2] : []);
      context.stroke();
      context.setLineDash([]);
      if (pinned && currentCorners) {
        const centerU = (island.minU + island.maxU) * 0.5;
        const centerV = (island.minV + island.maxV) * 0.5;
        context.fillStyle = '#53d7ed';
        context.font = 'bold 8px system-ui, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('PIN', x(centerU), y(centerV));
      } else if (vertexPinnedIslandIds.has(island.id)) {
        context.fillStyle = '#53d7ed';
        context.font = 'bold 8px system-ui, sans-serif';
        context.textAlign = 'center';
        context.textBaseline = 'middle';
        context.fillText('V-PIN', x((island.minU + island.maxU) * 0.5), y((island.minV + island.maxV) * 0.5));
      }
    }
    // Draw UV corner handles only for the selected island. A small cap keeps dense
    // mobile previews responsive while still making individual vertices targetable.
    const selectedIslandForHandles = islands[uvPreviewSelectedIsland];
    if (selectedIslandForHandles) {
      const seenHandles = new Set();
      let drawnHandles = 0;
      const geometryIndex = geometry?.getIndex?.() || geometry?.index;
      const indexValues = geometryIndex?.array || geometryIndex;
      const sourceVertices = geometry?.userData?.bl3ndUVSourceVertices;
      for (const cornerIndex of selectedIslandForHandles.cornerIndices) {
        if (drawnHandles >= 1200) break;
        const renderVertex = Number(indexValues?.[cornerIndex]);
        if (!Number.isInteger(renderVertex)) continue;
        const sourceVertexValue = sourceVertices?.[renderVertex];
        const sourceVertex = Number.isInteger(Number(sourceVertexValue)) && Number(sourceVertexValue) >= 0 ? Number(sourceVertexValue) : renderVertex;
        const u = Number(currentCorners[cornerIndex * 2]), v = Number(currentCorners[cornerIndex * 2 + 1]);
        if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
        const key = `${sourceVertex}:${Math.round(u * 100000)}:${Math.round(v * 100000)}`;
        if (seenHandles.has(key)) continue;
        seenHandles.add(key);
        const pin = vertexPins.find(item => item.cornerIndex === cornerIndex);
        const selected = uvPreviewSelectedVertex?.cornerIndex === cornerIndex;
        context.beginPath(); context.arc(x(u), y(v), selected ? 4.6 : pin ? 4 : 2.4, 0, Math.PI * 2);
        context.fillStyle = selected ? '#ffc17d' : pin ? '#53d7ed' : 'rgba(235,242,250,0.82)';
        context.fill();
        if (pin || selected) { context.strokeStyle = '#10151b'; context.lineWidth = 1.2; context.stroke(); }
        drawnHandles++;
      }
    }
    // Pinned points remain visible even when their island is not selected.
    for (const pin of vertexPins) {
      const u = Number(pin.u), v = Number(pin.v);
      if (!Number.isFinite(u) || !Number.isFinite(v)) continue;
      context.beginPath(); context.arc(x(u), y(v), 4, 0, Math.PI * 2);
      context.fillStyle = '#53d7ed'; context.fill();
      context.strokeStyle = '#10151b'; context.lineWidth = 1.1; context.stroke();
    }
    const selectedBoundaryEdges = uvPreviewSelectedBoundaryEdges.filter(edge => edge.islandIndex === uvPreviewSelectedIsland);
    if (selectedBoundaryEdges.length) {
      context.save();
      context.lineCap = 'round';
      for (const selectedBoundaryEdge of selectedBoundaryEdges) {
        const first = selectedBoundaryEdge.firstCorner * 2;
        const second = selectedBoundaryEdge.secondCorner * 2;
        const u1 = Number(currentCorners[first]), v1 = Number(currentCorners[first + 1]);
        const u2 = Number(currentCorners[second]), v2 = Number(currentCorners[second + 1]);
        if (![u1, v1, u2, v2].every(Number.isFinite)) continue;
        context.beginPath(); context.moveTo(x(u1), y(v1)); context.lineTo(x(u2), y(v2));
        context.strokeStyle = '#10151b'; context.lineWidth = 7; context.stroke();
        context.strokeStyle = '#62e8ff'; context.lineWidth = 4; context.stroke();
        for (const [u, v] of [[u1, v1], [u2, v2]]) {
          context.beginPath(); context.arc(x(u), y(v), 3.5, 0, Math.PI * 2);
          context.fillStyle = '#e4fbff'; context.fill();
          context.strokeStyle = '#087b9b'; context.lineWidth = 1.4; context.stroke();
        }
      }
      context.restore();
    }
  } else {
    const segments = preview.segments;
    context.beginPath();
    for (let index = 0; index + 3 < segments.length; index += 4) {
      context.moveTo(x(segments[index]), y(segments[index + 1]));
      context.lineTo(x(segments[index + 2]), y(segments[index + 3]));
    }
    context.strokeStyle = '#f0b27e';
    context.lineWidth = 0.8;
    context.stroke();
  }
  if (currentCorners && seamCoordinates.length) {
    const markedSegments = findUVSeamSegments(geometry, currentCorners, seamCoordinates);
    context.beginPath();
    for (const segment of markedSegments) {
      context.moveTo(x(segment[0]), y(segment[1]));
      context.lineTo(x(segment[2]), y(segment[3]));
    }
    context.strokeStyle = '#53d7ed';
    context.lineWidth = 2.2;
    context.setLineDash([4, 2]);
    context.stroke();
    context.setLineDash([]);
  }
  context.restore();
  context.restore();
  const status = $('#uv-preview-status');
  if (status) status.textContent = uvPreviewIslandCache?.truncated
    ? `0–1 tile · ${preview.triangles.toLocaleString()} triangles · island editing is limited to 25,000 triangles on this device`
    : preview.triangles
      ? `0–1 tile · ${preview.triangles.toLocaleString()} triangles${preview.sampledTriangles < preview.triangles ? ` · preview sampled ${preview.sampledTriangles.toLocaleString()}` : ''}`
      : 'Generate a UV projection to preview image placement.';
  const islandStatus = $('#uv-island-status');
  const overlapStatus = $('#uv-overlap-status');
  const islandEditBlocked = Boolean(owner?.userData?.evaluatedGeometry || modifierStack?.isPreviewing);
  const selectedIsland = islands[uvPreviewSelectedIsland] || null;
  const selectedIslandPinned = Boolean(selectedIsland && pinnedIslandIds.has(selectedIsland.id));
  const selectedIslandVertexPinned = Boolean(selectedIsland && vertexPinnedIslandIds.has(selectedIsland.id));
  const pinCount = pinnedIslandIds.size;
  if (islandStatus) islandStatus.textContent = islandEditBlocked
    ? 'UV island editing is unavailable while modifier output is active. Return to the base mesh first.'
    : uvPreviewIslandCache?.truncated
      ? 'Island selection and packing are disabled above 25,000 triangles to protect responsiveness.'
      : islands.length > 4096
        ? `${islands.length.toLocaleString()} islands detected · packing is limited to 4,096 islands.`
        : islands.length
          ? `${islands.length.toLocaleString()} UV island${islands.length === 1 ? '' : 's'} · ${pinCount} island pin(s) · ${vertexPins.length} vertex pin(s)${selectedIsland ? ` · Island ${uvPreviewSelectedIsland + 1}${selectedIslandPinned ? ' · PINNED' : selectedIslandVertexPinned ? ' · VERTEX-PINNED' : ' selected'}` : ''}${selectedIslandPinned ? ' · This island stays fixed during packing; unpin it to edit.' : selectedIslandVertexPinned ? ' · This chart stays anchored during Smart Unwrap and packing; remove its vertex pins to move or transform it.' : ' · Tap an island to select/move it, or tap a vertex dot to pin that UV point.'}`
          : 'No UV islands to select yet.';
  const selectedBoundaryEdges = uvPreviewSelectedBoundaryEdges.filter(edge => edge.islandIndex === uvPreviewSelectedIsland);
  const selectedBoundaryEdge = uvPreviewSelectedBoundaryEdge?.islandIndex === uvPreviewSelectedIsland
    ? uvPreviewSelectedBoundaryEdge
    : null;
  if (uvPreviewEdgeSelectMode && islandStatus) {
    islandStatus.textContent = selectedBoundaryEdges.length
      ? `${selectedBoundaryEdges.length} boundary edge${selectedBoundaryEdges.length === 1 ? '' : 's'} selected on Island ${uvPreviewSelectedIsland + 1} · Align applies to the last edge; Straighten handles open chains and Circularize handles one closed loop. UV vertex pins stay fixed.`
      : selectedIsland
        ? 'EDGE SELECT ON · Select one or more open chains or one complete closed boundary loop. Straighten handles open chains; Circularize handles a single closed loop. Interior vertex pins stay fixed, but a pinned vertex on the circularized loop is rejected. Tap selected segments again to remove them; internal diagonals are ignored.'
        : 'EDGE SELECT ON · Tap an island to select it, then tap successive boundary segments.';
  }
  if (overlapStatus) {
    if (cornerOverrides) overlapStatus.textContent = 'Overlap diagnostics update after the island drag is released.';
    else if (!uvPreviewOverlapCache) overlapStatus.textContent = uvPreviewIslandCache?.truncated ? 'Overlap diagnostics are unavailable above the 25,000-triangle island limit.' : 'No UV overlap data available.';
    else if (uvPreviewOverlapCache.overlappingTrianglePairs > 0) overlapStatus.textContent = `${uvPreviewOverlapCache.pairs.length.toLocaleString()} overlap relationship(s) · ${uvPreviewOverlapCache.overlappingTrianglePairs.toLocaleString()} triangle pair(s) · affected islands are highlighted red${uvPreviewOverlapCache.truncated ? ' · partial check due to safety cap' : ''}.`;
    else overlapStatus.textContent = `No positive-area UV overlaps detected${uvPreviewOverlapCache.truncated ? ' in the sampled triangles' : ''}.`;
  }
  const qualityStatus = $('#uv-quality-status');
  const qualityDetails = $('#uv-quality-details');
  const qualityAnalysisButton = $('#uv-analyze-quality');
  const qualityHeatmapButton = $('#uv-quality-heatmap');
  if (qualityStatus) {
    if (cornerOverrides && uvPreviewQualityAnalysis) qualityStatus.textContent = 'UV layout preview is moving; release the drag and analyze again to refresh quality metrics.';
    else if (!qualityCurrent) qualityStatus.textContent = 'Analyze the current UV charts to measure stretch and identify the charts that need the most attention.';
    else {
      const q = uvPreviewQualityAnalysis;
      const grades = q.gradeCounts;
      const selectedQuality = q.charts.find(chart => chart.id === selectedIsland?.id);
      const partial = q.partial ? ` · sampled ${q.sampledTriangles.toLocaleString()} / ${q.triangleCount.toLocaleString()} triangles` : '';
      qualityStatus.textContent = `${q.chartCount.toLocaleString()} chart(s) analyzed · ${grades.Good} good · ${grades.Moderate} moderate · ${grades.High} high · ${grades.Severe} severe · ${grades.Invalid} invalid · ${grades['Not sampled']} not sampled · atlas average ×${q.meanStretchFactor.toFixed(2)}${partial}${selectedQuality ? ` · selected #${selectedQuality.id + 1}: ${selectedQuality.sampled ? `${selectedQuality.grade} ×${selectedQuality.meanStretchFactor.toFixed(2)} · density ×${selectedQuality.densityFactor.toFixed(2)}` : 'not sampled'}` : ''}.`;
    }
  }
  if (qualityDetails) {
    if (!qualityCurrent) qualityDetails.textContent = '';
    else qualityDetails.textContent = `Worst charts: ${uvPreviewQualityAnalysis.worstCharts.slice(0, 3).map(chart => `#${chart.id + 1} ${chart.grade} ×${chart.meanStretchFactor.toFixed(2)} · P95 ×${chart.p95StretchFactor.toFixed(2)}`).join('  |  ') || 'none'}. Stretch is normalized to the atlas-wide average texel density; red is greater distortion, green is lower.`;
  }
  if (qualityAnalysisButton) qualityAnalysisButton.disabled = !owner || !islands.length || uvPreviewIslandCache?.truncated || islands.length > 4096 || islandEditBlocked;
  if (qualityHeatmapButton) {
    qualityHeatmapButton.disabled = !qualityCurrent;
    qualityHeatmapButton.textContent = uvPreviewQualityVisible ? 'Hide Stretch Heatmap' : 'Show Stretch Heatmap';
    qualityHeatmapButton.title = qualityCurrent ? 'Color each UV triangle by normalized stretch; green is lower and red is higher.' : 'Analyze the current UV charts first.';
  }
  const completeQuality = qualityCurrent && !uvPreviewQualityAnalysis.partial && uvPreviewQualityAnalysis.invalidTriangles === 0;
  const normalizeDensityButton = $('#uv-normalize-density');
  if (normalizeDensityButton) {
    normalizeDensityButton.disabled = !completeQuality || islandEditBlocked || fixedIslandIds.size >= islands.length;
    normalizeDensityButton.title = completeQuality
      ? 'Scale movable charts toward one shared texel density, then pack them around pinned charts.'
      : 'Run a complete UV quality analysis first; partial or invalid analyses cannot be normalized.';
  }
  const optimizeJointButton = $('#uv-optimize-joint');
  if (optimizeJointButton) {
    const atlasTriangles = uvPreviewIslandCache?.triangleCount || 0;
    const indexAttribute = geometry?.getIndex?.() || geometry?.index;
    const indexArray = indexAttribute?.array || indexAttribute;
    const usedVertexCount = atlasTriangles <= UV_ATLAS_STRETCH_JOINT_LIMITS.maxTriangles && indexArray?.length
      ? new Set(Array.from(indexArray, Number)).size : Infinity;
    const withinJointLimits = islands.length <= UV_ATLAS_STRETCH_JOINT_LIMITS.maxCharts
      && atlasTriangles <= UV_ATLAS_STRETCH_JOINT_LIMITS.maxTriangles
      && usedVertexCount <= UV_ATLAS_STRETCH_JOINT_LIMITS.maxVertices;
    optimizeJointButton.disabled = !completeQuality || !withinJointLimits || islandEditBlocked;
    optimizeJointButton.title = !completeQuality
      ? 'Run a complete UV quality analysis of the current layout first.'
      : withinJointLimits
        ? 'Jointly refine every eligible chart in one atlas-wide gradient solve. Pinned and unsupported charts remain exact fixed contributors.'
        : 'Joint atlas refinement supports at most 16 charts, 1,200 triangles and 6,000 used vertices.';
  }
  const optimizeStretchButton = $('#uv-optimize-stretch');
  if (optimizeStretchButton) {
    const atlasTriangles = uvPreviewIslandCache?.triangleCount || 0;
    const indexAttribute = geometry?.getIndex?.() || geometry?.index;
    const indexArray = indexAttribute?.array || indexAttribute;
    const usedVertexCount = atlasTriangles <= UV_ATLAS_STRETCH_LARGE_LIMITS.maxTriangles && indexArray?.length
      ? new Set(Array.from(indexArray, Number)).size : Infinity;
    const withinSmallStretchLimits = islands.length <= UV_ATLAS_STRETCH_EDIT_LIMITS.maxCharts
      && atlasTriangles <= UV_ATLAS_STRETCH_EDIT_LIMITS.maxTriangles
      && usedVertexCount <= UV_ATLAS_STRETCH_EDIT_LIMITS.maxVertices;
    const withinLargeStretchLimits = islands.length <= UV_ATLAS_STRETCH_LARGE_LIMITS.maxCharts
      && atlasTriangles <= UV_ATLAS_STRETCH_LARGE_LIMITS.maxTriangles
      && usedVertexCount <= UV_ATLAS_STRETCH_LARGE_LIMITS.maxVertices;
    optimizeStretchButton.textContent = withinSmallStretchLimits
      ? 'Optimize Existing UV Stretch' : 'Optimize Larger UV Atlas';
    optimizeStretchButton.disabled = !completeQuality || !withinLargeStretchLimits || islandEditBlocked;
    optimizeStretchButton.title = !completeQuality
      ? 'Run a complete UV quality analysis of the current layout first.'
      : withinSmallStretchLimits
        ? 'Refine the current chart shapes, preserve pinned/unsupported charts, and repack only when the complete atlas stretch improves.'
        : withinLargeStretchLimits
          ? 'Larger-atlas mode supports 16 charts, 1,200 triangles and 6,000 used vertices. It refines the three largest distortion contributors per run under a 540,000-evaluation cap.'
          : 'Existing-layout refinement supports at most 16 charts, 1,200 triangles and 6,000 used vertices.';
  }
  const selectedIslandAvailable = Boolean(owner && selectedIsland && !selectedIslandPinned && !selectedIslandVertexPinned && !islandEditBlocked && !uvPreviewIslandCache?.truncated);
  const selectedIslandBoundaryAvailable = Boolean(owner && selectedIsland && !selectedIslandPinned && !islandEditBlocked && !uvPreviewIslandCache?.truncated);
  const pinButton = $('#uv-pin-island');
  if (pinButton) {
    pinButton.disabled = !owner || !selectedIsland || (!selectedIslandPinned && selectedIslandVertexPinned) || islandEditBlocked || Boolean(uvPreviewIslandCache?.truncated);
    pinButton.textContent = selectedIslandPinned ? 'Unpin Selected Island' : 'Pin Selected Island';
    pinButton.title = selectedIslandPinned ? 'Allow this island to move and be repacked.' : selectedIslandVertexPinned ? 'Remove vertex pins first to pin this complete island.' : 'Keep this island fixed when packing the other islands.';
  }
  const vertexPinButton = $('#uv-pin-vertex');
  const selectedVertex = uvPreviewSelectedVertex;
  const selectedVertexPinned = Boolean(selectedVertex && vertexPins.some(pin => pin.cornerIndex === selectedVertex.cornerIndex));
  if (vertexPinButton) {
    vertexPinButton.disabled = !owner || !selectedIsland || !selectedVertex || (selectedIslandPinned && !selectedVertexPinned) || islandEditBlocked || Boolean(uvPreviewIslandCache?.truncated);
    vertexPinButton.textContent = selectedVertexPinned ? 'Unpin Selected UV Vertex' : 'Pin Selected UV Vertex';
    vertexPinButton.title = selectedVertexPinned ? 'Release this UV anchor for the next Smart UV Unwrap.' : 'Keep this UV point fixed while Smart UV Unwrap relaxes the rest of its chart.';
  }
  const islandScale = $('#uv-island-scale');
  const islandRotation = $('#uv-island-rotation');
  const islandApply = $('#uv-apply-transform');
  if (islandScale) islandScale.disabled = !selectedIslandAvailable;
  if (islandRotation) islandRotation.disabled = !selectedIslandAvailable;
  if (islandApply) islandApply.disabled = !selectedIslandAvailable;
  const edgeSelectButton = $('#uv-edge-select');
  if (edgeSelectButton) {
    edgeSelectButton.disabled = !uvPreviewEdgeSelectMode && !selectedIslandBoundaryAvailable;
    edgeSelectButton.setAttribute('aria-pressed', String(uvPreviewEdgeSelectMode));
    edgeSelectButton.textContent = uvPreviewEdgeSelectMode ? 'Edge Select · ON' : 'Select Boundary Edge';
    edgeSelectButton.title = uvPreviewEdgeSelectMode
      ? 'Tap a true chart boundary segment; tap again to leave edge selection.'
      : 'Choose a specific chart boundary segment to align horizontally.';
  }
  const alignIslandButton = $('#uv-align-island');
  if (alignIslandButton) alignIslandButton.disabled = !selectedIslandAvailable;
  const alignSelectedEdgeButton = $('#uv-align-selected-edge');
  if (alignSelectedEdgeButton) alignSelectedEdgeButton.disabled = !selectedIslandAvailable || !selectedBoundaryEdge;
  const straightenBoundaryButton = $('#uv-straighten-boundary');
  if (straightenBoundaryButton) {
    straightenBoundaryButton.disabled = !selectedIslandBoundaryAvailable || selectedBoundaryEdges.length < 2;
    straightenBoundaryButton.title = 'Straighten multiple separate open chains together. Existing UV vertex pins remain fixed anchors during interior relaxation; a pinned corner cannot be an intermediate point of a selected chain. Whole-island pins still block the operation.';
  }
  const circularizeBoundaryButton = $('#uv-circularize-boundary');
  if (circularizeBoundaryButton) {
    circularizeBoundaryButton.disabled = !selectedIslandBoundaryAvailable || selectedBoundaryEdges.length < 4;
    circularizeBoundaryButton.title = 'Circularize one or more complete, separate closed chart-boundary loops of at least four edges each. Each loop keeps its own perimeter and winding; nesting must remain valid. Interior UV vertex pins remain exact anchors; pins on selected loops are rejected.';
  }
  const packButton = $('#uv-pack-islands');
  if (packButton) packButton.disabled = !owner || islandEditBlocked || !islands.length || islands.length > 4096 || fixedIslandIds.size >= islands.length || Boolean(uvPreviewIslandCache?.truncated);
  const resetButton = $('#uv-reset-island-edits');
  if (resetButton) resetButton.disabled = (!owner?.userData?.bl3ndUVCornerOverrides && !pinnedTriangleIds.length && !vertexPins.length) || islandEditBlocked;
  const seamStatus = $('#uv-seam-status');
  const selectedSeams = getSelectedUVSeamEdges(owner);
  const seamKeys = new Set((owner?.userData?.bl3ndUVSeamEdges || []).map(pair => `${Math.min(pair[0], pair[1])}:${Math.max(pair[0], pair[1])}`));
  const selectedMarkedSeams = selectedSeams.filter(pair => seamKeys.has(`${Math.min(pair[0], pair[1])}:${Math.max(pair[0], pair[1])}`));
  const seamEditingAvailable = Boolean(owner && uvSettingsForSeams(owner) && !islandEditBlocked && owner.userData?.hem);
  const canMarkSeams = seamEditingAvailable && sceneDocument.mode === 'edit' && owner.userData.hem.selectionMode === 'edge' && selectedSeams.length > 0;
  const markSeamsButton = $('#uv-mark-seams');
  const clearSeamsButton = $('#uv-clear-seams');
  const cutSeamsButton = $('#uv-cut-pack-seams');
  if (markSeamsButton) markSeamsButton.disabled = !canMarkSeams;
  if (clearSeamsButton) clearSeamsButton.disabled = !canMarkSeams || selectedMarkedSeams.length === 0;
  if (cutSeamsButton) cutSeamsButton.disabled = !seamEditingAvailable || seamCoordinates.length === 0 || !islands.length || islands.length > 4096 || Boolean(uvPreviewIslandCache?.truncated);
  if (seamStatus) seamStatus.textContent = !owner
    ? 'Select a mesh to mark UV seams.'
    : `${seamCoordinates.length} seam edge(s) marked · ${selectedSeams.length} edge(s) selected${canMarkSeams ? ' · mark or clear the selected edges, then cut & pack' : ' · use Edit Mode → Edge Select to mark seams'}.`;
}

function pinnedIslandIdsForObject(islands, object) {
  return getPinnedUVIslandIds(islands, object?.userData?.bl3ndUVPinnedTriangles || []);
}

function findUVVertexAtPoint(geometry, islands, u, v, cornerUVs, radius = 13) {
  if (!geometry || !Array.isArray(islands) || !cornerUVs) return null;
  const index = geometry.getIndex?.() || geometry.index;
  const indices = index?.array || index;
  const sourceVertices = geometry.userData?.bl3ndUVSourceVertices;
  if (!indices?.length || indices.length % 3 !== 0) return null;
  const triangleIsland = new Int32Array(indices.length / 3);
  triangleIsland.fill(-1);
  for (let islandIndex = 0; islandIndex < islands.length; islandIndex++) {
    for (const triangle of islands[islandIndex].triangleIndices || []) triangleIsland[triangle] = islandIndex;
  }
  const canvas = $('#uv-preview');
  const tileSize = canvas ? Math.min(canvas.width - 32, canvas.height - 32) : 176;
  const maxDistance = radius * radius;
  let best = null;
  for (let cornerIndex = 0; cornerIndex < indices.length; cornerIndex++) {
    const triangle = Math.floor(cornerIndex / 3);
    const islandIndex = triangleIsland[triangle];
    if (islandIndex < 0) continue;
    const uvU = Number(cornerUVs[cornerIndex * 2]), uvV = Number(cornerUVs[cornerIndex * 2 + 1]);
    if (!Number.isFinite(uvU) || !Number.isFinite(uvV)) continue;
    const dx = (uvU - u) * tileSize, dy = (uvV - v) * tileSize;
    const distance = dx * dx + dy * dy;
    if (distance > maxDistance || (best && distance >= best.distance)) continue;
    const renderVertex = Number(indices[cornerIndex]);
    const mapped = sourceVertices?.[renderVertex];
    const vertex = Number.isInteger(Number(mapped)) && Number(mapped) >= 0 ? Number(mapped) : renderVertex;
    best = { cornerIndex, vertex, islandIndex, distance };
  }
  return best;
}

function uvSettingsForSeams(owner) {
  return Boolean(owner?.geometry?.getAttribute?.('uv') && owner?.userData?.hem && !owner.userData.evaluatedGeometry);
}

function uvPreviewPoint(event) {
  const canvas = $('#uv-preview');
  const rect = canvas?.getBoundingClientRect?.();
  if (!canvas || !rect?.width || !rect?.height) return null;
  const px = (event.clientX - rect.left) * canvas.width / rect.width;
  const py = (event.clientY - rect.top) * canvas.height / rect.height;
  const inset = 16;
  const size = Math.min(canvas.width - inset * 2, canvas.height - inset * 2);
  return { u: (px - inset) / size, v: 1 - (py - inset) / size };
}

function refreshArmatureBoneAnimationUI() {
  const armature = sceneDocument.getArmature(sceneDocument.activeArmatureId);
  const bone = armature?.bones.find(item => item.id === sceneDocument.activeArmatureBoneId) || null;
  const pose = bone ? sceneDocument.getArmatureBonePoseAtFrame(armature.id, bone.id, animationCurrentFrame) : null;
  const write = (selector, values, angleDegrees = false) => {
    for (const input of $$(selector)) {
      if (document.activeElement === input) continue;
      const axis = input.dataset.armaturePoseLocation || input.dataset.armaturePoseRotation || input.dataset.armaturePoseScale;
      const index = ['x', 'y', 'z'].indexOf(axis);
      const raw = values?.[index];
      input.value = Number.isFinite(raw) ? (angleDegrees ? (raw * 180 / Math.PI).toFixed(2) : raw.toFixed(3)) : '';
    }
  };
  write('[data-armature-pose-location]', pose?.location);
  write('[data-armature-pose-rotation]', pose?.rotation, true);
  write('[data-armature-pose-scale]', pose?.scale);
  const blocked = sceneDocument.mode !== 'object' || viewport.renderCaptureActive || modifierStack.busy ||
    modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active ||
    viewport.modalOperationActive || animationPlaybackActive;
  const keyframes = bone?.keyframes || [];
  const currentKey = keyframes.some(keyframe => keyframe.frame === Math.round(animationCurrentFrame));
  const insert = $('#armature-bone-key-insert');
  const remove = $('#armature-bone-key-remove');
  if (insert) insert.disabled = blocked || !bone;
  if (remove) remove.disabled = blocked || !currentKey;
  const statusNode = $('#armature-bone-animation-status');
  if (statusNode) statusNode.textContent = bone
    ? `${keyframes.length}/120 pose keys · frame ${Math.round(animationCurrentFrame)}${currentKey ? ' · key at playhead' : ''} · keys interpolate Location, Rotation and Scale; Auto Key inserts when enabled.`
    : 'Select an armature bone to animate its local pose on the shared timeline.';
}

function refreshArmatureRigUI() {
  const armatureSelect = $('#armature-select');
  const boneSelect = $('#armature-bone-select');
  const parentSelect = $('#armature-parent-select');
  if (!armatureSelect || !boneSelect || !parentSelect) return;
  const blocked = sceneDocument.mode !== 'object' || viewport.renderCaptureActive || modifierStack.busy ||
    modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active ||
    viewport.modalOperationActive || animationPlaybackActive;
  const armatures = sceneDocument.armatures || [];
  const previousArmature = armatureSelect.value;
  armatureSelect.replaceChildren();
  const noArmature = document.createElement('option');
  noArmature.value = ''; noArmature.textContent = armatures.length ? 'Choose armature…' : 'No armatures';
  armatureSelect.append(noArmature);
  for (const armature of armatures) {
    const option = document.createElement('option'); option.value = armature.id; option.textContent = armature.name; armatureSelect.append(option);
  }
  const selectedArmatureId = armatures.some(item => item.id === sceneDocument.activeArmatureId)
    ? sceneDocument.activeArmatureId
    : armatures.some(item => item.id === previousArmature) ? previousArmature : (armatures[0]?.id || '');
  if (selectedArmatureId) sceneDocument.setActiveArmature(selectedArmatureId);
  armatureSelect.value = selectedArmatureId;
  const armature = sceneDocument.getArmature(selectedArmatureId);
  const boneOptions = armature?.bones || [];
  const previousBone = boneSelect.value;
  boneSelect.replaceChildren();
  const noBone = document.createElement('option'); noBone.value = ''; noBone.textContent = boneOptions.length ? 'Choose bone…' : 'No bones'; boneSelect.append(noBone);
  for (const bone of boneOptions) {
    const depth = bone.parentId ? (() => { let d=1, current=bone, seen=new Set(); while(current?.parentId&&!seen.has(current.id)){seen.add(current.id);d++;current=boneOptions.find(item=>item.id===current.parentId);}return d; })() : 1;
    const option = document.createElement('option'); option.value = bone.id; option.textContent = `${'　'.repeat(Math.min(8,depth-1))}${bone.name}`; boneSelect.append(option);
  }
  const selectedBoneId = boneOptions.some(item => item.id === sceneDocument.activeArmatureBoneId)
    ? sceneDocument.activeArmatureBoneId : boneOptions.some(item => item.id === previousBone) ? previousBone : (boneOptions[0]?.id || '');
  sceneDocument.activeArmatureBoneId = selectedBoneId || null;
  boneSelect.value = selectedBoneId;
  const bone = boneOptions.find(item => item.id === selectedBoneId) || null;
  const ikSelect = $('#armature-ik-select');
  const ikConstraints = armature?.ikConstraints || [];
  if (ikSelect) {
    const previousIK = ikSelect.value;
    ikSelect.replaceChildren();
    const noIK = document.createElement('option'); noIK.value = ''; noIK.textContent = ikConstraints.length ? 'Choose IK constraint…' : 'No IK constraints'; ikSelect.append(noIK);
    for (const item of ikConstraints) {
      const rootName = boneOptions.find(candidate => candidate.id === item.rootBoneId)?.name || 'Root';
      const endName = boneOptions.find(candidate => candidate.id === item.endBoneId)?.name || 'End';
      const option = document.createElement('option'); option.value = item.id; option.textContent = `${rootName} → ${endName}`; ikSelect.append(option);
    }
    const selectedIKId = ikConstraints.some(item => item.id === sceneDocument.activeArmatureIKConstraintId)
      ? sceneDocument.activeArmatureIKConstraintId
      : ikConstraints.some(item => item.id === previousIK) ? previousIK : (ikConstraints[0]?.id || '');
    sceneDocument.activeArmatureIKConstraintId = selectedIKId || null;
    ikSelect.value = selectedIKId;
    ikSelect.disabled = blocked || !ikConstraints.length;
  }
  const activeIK = ikConstraints.find(item => item.id === sceneDocument.activeArmatureIKConstraintId) || null;
  const populateIKController = (selector, selectedId) => {
    const select = $(selector);
    if (!select) return null;
    const previous = select.value;
    select.replaceChildren();
    const fixed = document.createElement('option'); fixed.value = ''; fixed.textContent = 'Fixed armature-local point'; select.append(fixed);
    const controllers = sceneDocument.objects.map(object => ({ object, id: sceneDocument.getConstraintObjectId(object) }));
    for (const { object, id } of controllers) {
      const option = document.createElement('option'); option.value = id; option.textContent = object.name || 'Mesh Controller'; select.append(option);
    }
    const resolved = controllers.some(item => item.id === selectedId) ? selectedId
      : controllers.some(item => item.id === previous) ? previous : '';
    select.value = resolved;
    select.disabled = blocked || !activeIK;
    return controllers.find(item => item.id === resolved)?.object || null;
  };
  const targetController = populateIKController('#armature-ik-target-object', activeIK?.targetObjectId || null);
  const poleController = populateIKController('#armature-ik-pole-object', activeIK?.poleObjectId || null);
  const writeIKVector = (selector, values) => {
    for (const input of $$(selector)) {
      const axis = input.dataset.armatureIkTarget || input.dataset.armatureIkPole;
      const index = ['x', 'y', 'z'].indexOf(axis);
      if (document.activeElement !== input) input.value = Number.isFinite(values?.[index]) ? values[index].toFixed(3) : '';
      input.disabled = blocked || !activeIK;
    }
  };
  writeIKVector('[data-armature-ik-target]', activeIK?.target);
  writeIKVector('[data-armature-ik-pole]', activeIK?.pole);
  const ikInfluence = $('#armature-ik-influence');
  if (ikInfluence) { if (document.activeElement !== ikInfluence) ikInfluence.value = activeIK?.influence ?? 1; ikInfluence.disabled = blocked || !activeIK; }
  const ikEnabled = $('#armature-ik-enabled');
  if (ikEnabled) { ikEnabled.checked = activeIK?.enabled !== false; ikEnabled.disabled = blocked || !activeIK; }
  $('#armature-ik-add').disabled = blocked || !bone?.parentId || ikConstraints.length >= 16;
  $('#armature-ik-remove').disabled = blocked || !activeIK;
  $('#armature-ik-apply').disabled = blocked || !activeIK;
  const ikStatus = $('#armature-ik-status');
  if (ikStatus) {
    const rootName = activeIK ? boneOptions.find(item => item.id === activeIK.rootBoneId)?.name || 'Root' : '';
    const endName = activeIK ? boneOptions.find(item => item.id === activeIK.endBoneId)?.name || 'End' : '';
    ikStatus.textContent = activeIK
      ? `${activeIK.name} · ${rootName} → ${endName} · ${activeIK.enabled ? 'Enabled' : 'Muted'} · Influence ${activeIK.influence.toFixed(2)} · Target: ${targetController?.name || 'fixed point'} · Pole: ${poleController?.name || 'fixed point'}. Controller object origins are sampled after object animation.`
      : 'Choose an active child bone to add a two-bone IK constraint. Each bone may belong to only one IK chain.';
  }
  parentSelect.replaceChildren();
  const rootOption = document.createElement('option'); rootOption.value = ''; rootOption.textContent = 'No Parent (Root)'; parentSelect.append(rootOption);
  for (const candidate of boneOptions) {
    if (candidate.id === selectedBoneId) continue;
    const option = document.createElement('option'); option.value = candidate.id; option.textContent = candidate.name; parentSelect.append(option);
  }
  if (parentSelect !== document.activeElement) parentSelect.value = bone?.parentId || '';
  const nameInput = $('#armature-name');
  if (nameInput) { if (document.activeElement !== nameInput) nameInput.value = armature?.name || 'Armature'; nameInput.disabled = blocked || !armature; }
  const boneName = $('#armature-bone-name');
  if (boneName) { if (document.activeElement !== boneName) boneName.value = bone?.name || ''; boneName.disabled = blocked || !bone; }
  const connected = $('#armature-connected');
  if (connected) { connected.checked = bone?.connected === true; connected.disabled = blocked || !bone || !parentSelect.value; }
  const parentField = $('#armature-parent-select');
  if (parentField) parentField.disabled = blocked || !bone;
  const writeVector = (selector, values, angleDegrees = false) => {
    for (const input of $$(selector)) {
      const axis = input.dataset.armatureHead || input.dataset.armatureTail || input.dataset.armaturePoseLocation || input.dataset.armaturePoseRotation || input.dataset.armaturePoseScale;
      const index = ['x','y','z'].indexOf(axis);
      if (document.activeElement !== input) {
        const raw = values?.[index];
        input.value = Number.isFinite(raw) ? (angleDegrees ? (raw * 180 / Math.PI).toFixed(2) : raw.toFixed(3)) : '';
      }
      input.disabled = blocked || !bone;
    }
  };
  const displayedPose = bone ? sceneDocument.getArmatureBonePoseAtFrame(armature.id, bone.id, animationCurrentFrame) : null;
  writeVector('[data-armature-head]', bone?.head);
  writeVector('[data-armature-tail]', bone?.tail);
  writeVector('[data-armature-pose-location]', displayedPose?.location || bone?.pose?.location);
  writeVector('[data-armature-pose-rotation]', displayedPose?.rotation || bone?.pose?.rotation, true);
  writeVector('[data-armature-pose-scale]', displayedPose?.scale || bone?.pose?.scale);
  const roll = $('#armature-bone-roll');
  if (roll) { if (document.activeElement !== roll) roll.value = bone ? (bone.roll * 180 / Math.PI).toFixed(2) : '0'; roll.disabled = blocked || !bone; }
  armatureSelect.disabled = blocked || !armatures.length;
  boneSelect.disabled = blocked || !armature || !boneOptions.length;
  $('#armature-add').disabled = blocked || armatures.length >= 16;
  $('#armature-remove').disabled = blocked || !armature;
  $('#armature-rename').disabled = blocked || !armature;
  $('#armature-add-root-bone').disabled = blocked || !armature || boneOptions.length >= 64;
  $('#armature-add-child-bone').disabled = blocked || !armature || !bone || boneOptions.length >= 64;
  $('#armature-remove-bone').disabled = blocked || !bone || boneOptions.some(item => item.parentId === bone.id);
  $('#armature-reparent-bone').disabled = blocked || !bone || parentSelect.value === bone.id;
  $('#armature-apply-bone').disabled = blocked || !bone;
  const status = $('#armature-rig-status');
  if (status) status.textContent = !armature
    ? 'Add an armature to begin. Armature guides are visible in the viewport but are not exported.'
    : `${armature.name} · ${armature.bones.length}/64 bones · ${armatures.length}/16 armatures · ${bone ? `Active: ${bone.name}` : 'No active bone'}. Pose transforms are hierarchical; two-bone IK solves before eligible weighted meshes deform with CPU skinning.`;
  const actionSelect = $('#armature-bone-action-select');
  const actionName = $('#armature-bone-action-name');
  const actionRecords = armature?.boneActions || [];
  const previousActionId = actionSelect?.value || '';
  if (actionSelect) {
    actionSelect.replaceChildren();
    const empty = document.createElement('option'); empty.value = ''; empty.textContent = actionRecords.length ? 'Choose Bone Action…' : 'No Bone Actions'; actionSelect.append(empty);
    for (const action of actionRecords) { const option = document.createElement('option'); option.value = action.id; option.textContent = `${action.name} · ${action.tracks.length} bones`; actionSelect.append(option); }
    const chosen = actionRecords.some(item => item.id === previousActionId) ? previousActionId : (actionRecords[0]?.id || '');
    actionSelect.value = chosen;
  }
  const selectedAction = actionRecords.find(item => item.id === actionSelect?.value) || null;
  if (actionName && document.activeElement !== actionName) actionName.value = selectedAction?.name || '';
  if (actionSelect) actionSelect.disabled = blocked || !armature || !actionRecords.length;
  if (actionName) actionName.disabled = blocked || !armature;
  const captureReady = Boolean(armature?.bones.some(item => (item.keyframes || []).length));
  $('#armature-bone-action-create').disabled = blocked || !armature || !captureReady || actionRecords.length >= 32;
  $('#armature-bone-action-rename').disabled = blocked || !selectedAction;
  $('#armature-bone-action-delete').disabled = blocked || !selectedAction || (armature?.boneNlaStrips || []).some(strip => strip.actionId === selectedAction.id);

  const stripSelect = $('#armature-bone-nla-strip-select');
  const strips = armature?.boneNlaStrips || [];
  const previousStripId = stripSelect?.value || '';
  if (stripSelect) {
    stripSelect.replaceChildren();
    const empty = document.createElement('option'); empty.value = ''; empty.textContent = strips.length ? 'Choose NLA Strip…' : 'No NLA strips'; stripSelect.append(empty);
    for (const strip of strips) { const action = actionRecords.find(item => item.id === strip.actionId); const option = document.createElement('option'); option.value = strip.id; option.textContent = `${strip.name} · ${action?.name || 'Missing Action'}`; stripSelect.append(option); }
    stripSelect.value = strips.some(item => item.id === previousStripId) ? previousStripId : (strips[0]?.id || '');
  }
  const selectedStrip = strips.find(item => item.id === stripSelect?.value) || null;
  const setField = (selector, value) => { const field = $(selector); if (field && document.activeElement !== field) field.value = value; if (field) field.disabled = blocked || !selectedAction; };
  setField('#armature-bone-nla-start', selectedStrip?.startFrame ?? Math.round(animationCurrentFrame));
  setField('#armature-bone-nla-scale', selectedStrip?.scale ?? 1);
  setField('#armature-bone-nla-repeat', selectedStrip?.repeat ?? 1);
  setField('#armature-bone-nla-influence', selectedStrip?.influence ?? 1);
  setField('#armature-bone-nla-blend-in', selectedStrip?.blendInFrames ?? 0);
  setField('#armature-bone-nla-blend-out', selectedStrip?.blendOutFrames ?? 0);
  const blendSelect = $('#armature-bone-nla-blend');
  if (blendSelect) { if (document.activeElement !== blendSelect) blendSelect.value = selectedStrip?.blendMode || 'replace'; blendSelect.disabled = blocked || !selectedAction; }
  const reverse = $('#armature-bone-nla-reverse');
  if (reverse) { reverse.checked = selectedStrip?.reverse === true; reverse.disabled = blocked || !selectedAction; }
  const muted = $('#armature-bone-nla-muted');
  if (muted) { muted.checked = selectedStrip?.muted === true; muted.disabled = blocked || !selectedAction; }
  if (stripSelect) stripSelect.disabled = blocked || !strips.length;
  $('#armature-bone-nla-add').disabled = blocked || !selectedAction || strips.length >= 64 || sceneDocument.getArmatureBoneNLAStripCount() >= 512;
  $('#armature-bone-nla-update').disabled = blocked || !selectedStrip;
  $('#armature-bone-nla-remove').disabled = blocked || !selectedStrip;
  const envelopeBoneSelect = $('#armature-bone-nla-envelope-bone');
  const envelopeBonePrevious = envelopeBoneSelect?.value || '';
  const envelopeAction = actionRecords.find(item => item.id === selectedStrip?.actionId) || null;
  const envelopeBoneOptions = envelopeAction?.tracks || [];
  if (envelopeBoneSelect) {
    envelopeBoneSelect.replaceChildren();
    const empty = document.createElement('option'); empty.value = ''; empty.textContent = envelopeBoneOptions.length ? 'Choose Action Bone…' : 'No Action Bones'; envelopeBoneSelect.append(empty);
    for (const track of envelopeBoneOptions) {
      const sourceBone = boneOptions.find(item => item.id === track.boneId);
      const option = document.createElement('option'); option.value = track.boneId; option.textContent = sourceBone?.name || track.boneId; envelopeBoneSelect.append(option);
    }
    const chosenBone = envelopeBoneOptions.some(item => item.boneId === envelopeBonePrevious) ? envelopeBonePrevious
      : envelopeBoneOptions.some(item => item.boneId === selectedBoneId) ? selectedBoneId : (envelopeBoneOptions[0]?.boneId || '');
    envelopeBoneSelect.value = chosenBone;
    envelopeBoneSelect.disabled = blocked || !selectedStrip || !envelopeBoneOptions.length;
  }
  const envelopeChannelSelect = $('#armature-bone-nla-envelope-channel');
  if (envelopeChannelSelect) envelopeChannelSelect.disabled = blocked || !selectedStrip || !envelopeBoneSelect?.value;
  const envelopeBoneId = envelopeBoneSelect?.value || '';
  const envelopeChannel = envelopeChannelSelect?.value || 'location.x';
  const envelopeKeys = selectedStrip?.channelEnvelopes?.[envelopeBoneId]?.[envelopeChannel] || [];
  const envelopeFrame = Math.round(Number($('#armature-bone-nla-envelope-frame')?.value || animationCurrentFrame));
  const envelopeValue = selectedStrip ? getBoneAnimationNLAEnvelopeValue(selectedStrip, envelopeBoneId, envelopeChannel, envelopeFrame) : 1;
  const setEnvelopeField = (selector, value) => {
    const field = $(selector);
    if (field && document.activeElement !== field) field.value = value;
    if (field) field.disabled = blocked || !selectedStrip || !envelopeBoneId;
  };
  setEnvelopeField('#armature-bone-nla-envelope-frame', Math.max(selectedStrip?.startFrame || 1, Math.min(selectedStrip?.timelineEndFrame || 1000, envelopeFrame)));
  setEnvelopeField('#armature-bone-nla-envelope-value', envelopeValue.toFixed(3));
  const interpolationField = $('#armature-bone-nla-envelope-interpolation');
  if (interpolationField) {
    const exactKey = envelopeKeys.find(item => item.frame === envelopeFrame);
    if (document.activeElement !== interpolationField) interpolationField.value = exactKey?.interpolation || 'LINEAR';
    interpolationField.disabled = blocked || !selectedStrip || !envelopeBoneId;
  }
  $('#armature-bone-nla-envelope-key-set').disabled = blocked || !selectedStrip || !envelopeBoneId || !BONE_NLA_ENVELOPE_CHANNELS.includes(envelopeChannel);
  $('#armature-bone-nla-envelope-key-remove').disabled = blocked || !selectedStrip || !envelopeBoneId || !envelopeKeys.some(item => item.frame === envelopeFrame);
  const envelopeStatus = $('#armature-bone-nla-envelope-status');
  if (envelopeStatus) envelopeStatus.textContent = selectedStrip && envelopeBoneId
    ? `${envelopeKeys.length}/64 keys on ${envelopeBoneId} · ${envelopeChannel}. No curve means full strip influence (1.0); keys are evaluated in scene-frame space.`
    : 'Choose a strip and one of its Action bones to edit channel influence envelopes.';
  const nlaStatus = $('#armature-bone-nla-status');
  if (nlaStatus) nlaStatus.textContent = armature
    ? `${actionRecords.length}/32 Actions · ${strips.length}/64 NLA strips · ${sceneDocument.getArmatureBoneNLAStripCount()}/512 scene strips. Original Dope Sheet keys remain untouched; enabled strips evaluate before IK and skinning.`
    : 'Create an Action from keyed bones, then add it as an NLA strip.';
  refreshArmatureBoneAnimationUI();
  if ($('#animation-graph-source')?.value === 'bone-nla') refreshAnimationGraphEditor();
}

function refreshVertexGroupUI() {
  const groupSelect = $('#vertex-group-select');
  if (!groupSelect) return;
  const mesh = sceneDocument.activeSelectionKind === 'mesh' ? sceneDocument.activeObject : null;
  const validMesh = Boolean(mesh && sceneDocument.objects.includes(mesh) && mesh.userData?.hem && !mesh.userData?.bl3ndColdMeshRef);
  const state = validMesh ? sceneDocument.getVertexGroupState(mesh) : null;
  const groups = state?.groups || [];
  if (!groups.some(group => group.id === activeVertexGroupId)) activeVertexGroupId = groups[0]?.id || null;
  const group = groups.find(item => item.id === activeVertexGroupId) || null;
  const busy = viewport.renderCaptureActive || modifierStack.busy || modifierStack.isPreviewing ||
    modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active ||
    viewport.modalOperationActive || animationPlaybackActive;
  const inEdit = sceneDocument.mode === 'edit';
  const selectedVertexCount = validMesh && inEdit ? sceneDocument.getSelectedEditVertexIds(mesh).length : 0;

  groupSelect.replaceChildren();
  const placeholder = document.createElement('option');
  placeholder.value = '';
  placeholder.textContent = groups.length ? 'Choose vertex group…' : 'No vertex groups';
  groupSelect.append(placeholder);
  for (const item of groups) {
    const option = document.createElement('option');
    option.value = item.id;
    option.textContent = `${item.name} · ${item.weights.length} weighted`;
    groupSelect.append(option);
  }
  groupSelect.value = activeVertexGroupId || '';
  groupSelect.disabled = busy || !validMesh || !groups.length;

  const nameInput = $('#vertex-group-name');
  if (nameInput) {
    if (document.activeElement !== nameInput) nameInput.value = group?.name || '';
    nameInput.disabled = busy || !validMesh;
    nameInput.placeholder = group ? 'Rename selected group' : 'New vertex group name';
  }
  $('#vertex-group-add').disabled = busy || !validMesh || groups.length >= 64;
  $('#vertex-group-rename').disabled = busy || !group;
  $('#vertex-group-remove').disabled = busy || !group;

  const armatureSelect = $('#vertex-group-armature');
  const previousArmature = armatureSelect.value;
  armatureSelect.replaceChildren();
  const unbound = document.createElement('option');
  unbound.value = ''; unbound.textContent = 'Unbound'; armatureSelect.append(unbound);
  for (const armature of sceneDocument.armatures || []) {
    const option = document.createElement('option');
    option.value = armature.id; option.textContent = armature.name; armatureSelect.append(option);
  }
  const selectedArmatureId = vertexGroupArmatureSelection !== null &&
    (sceneDocument.armatures || []).some(item => item.id === vertexGroupArmatureSelection)
    ? vertexGroupArmatureSelection
    : (group?.armatureId || ((sceneDocument.armatures || []).some(item => item.id === previousArmature) ? previousArmature : (sceneDocument.activeArmatureId || '')));
  if (vertexGroupArmatureSelection === null) vertexGroupArmatureSelection = selectedArmatureId;
  armatureSelect.value = selectedArmatureId;
  const selectedArmature = sceneDocument.getArmature(selectedArmatureId);
  armatureSelect.disabled = busy || !group || !(sceneDocument.armatures || []).length;

  const boneSelect = $('#vertex-group-bone');
  const previousBone = boneSelect.value;
  boneSelect.replaceChildren();
  const noBone = document.createElement('option');
  noBone.value = ''; noBone.textContent = selectedArmature?.bones.length ? 'Choose bone…' : 'No bones'; boneSelect.append(noBone);
  for (const bone of selectedArmature?.bones || []) {
    const option = document.createElement('option');
    option.value = bone.id; option.textContent = bone.name; boneSelect.append(option);
  }
  const selectedBoneId = vertexGroupBoneSelection !== null &&
    (selectedArmature?.bones || []).some(item => item.id === vertexGroupBoneSelection)
    ? vertexGroupBoneSelection
    : (group?.boneId || ((selectedArmature?.bones || []).some(item => item.id === previousBone) ? previousBone : (selectedArmature?.bones[0]?.id || '')));
  if (vertexGroupBoneSelection === null) vertexGroupBoneSelection = selectedBoneId;
  boneSelect.value = selectedBoneId;
  boneSelect.disabled = busy || !group || !selectedArmature || !selectedArmature.bones.length;
  $('#vertex-group-bind').disabled = busy || !group || !selectedArmature || !selectedBoneId;
  $('#vertex-group-unbind').disabled = busy || !group || !group.armatureId;

  const weightInput = $('#vertex-group-weight');
  if (weightInput) {
    if (document.activeElement !== weightInput && !Number.isFinite(Number(weightInput.value))) weightInput.value = '1';
    weightInput.disabled = busy || !group;
  }
  $('#vertex-group-assign').disabled = busy || !inEdit || !group || !selectedVertexCount;
  $('#vertex-group-remove-weight').disabled = busy || !inEdit || !group || !selectedVertexCount;
  $('#vertex-group-select-vertices').disabled = busy || !inEdit || !group || !group.weights.length;

  const statusNode = $('#vertex-group-status');
  if (statusNode) {
    if (!validMesh) statusNode.textContent = 'Select a loaded editable mesh to create vertex groups.';
    else if (!groups.length) statusNode.textContent = 'No groups on this mesh. Add a group, then optionally link it to an armature bone.';
    else if (state?.invalidated) statusNode.textContent = `${groups.length}/64 groups · Topology changed; previous vertex weights were safely cleared. Reassign weights to the new topology.`;
    else statusNode.textContent = `${groups.length}/64 groups · ${group?.weights.length || 0} weighted vertices · ${group?.armatureId ? `Bound to ${selectedArmature?.name || 'Armature'} / ${selectedArmature?.bones.find(item => item.id === group.boneId)?.name || 'Bone'}` : 'Not bone-bound'} · ${inEdit ? `${selectedVertexCount} selected vertices from current component selection` : 'Enter Edit Mode to assign/select weights'}. Object Mode applies CPU bone skinning; Edit Mode shows rest geometry. Evaluated or active modifier meshes are skipped; bone animation, IK and glTF skin export are not included yet.`;
  }
}

function refreshObjectConstraintsUI() {
  const owner = sceneDocument.activeSelectionKind === 'mesh' ? sceneDocument.activeObject : null;
  const validOwner = Boolean(owner && sceneDocument.objects.includes(owner));
  const blocked = sceneDocument.mode !== 'object' || !validOwner || (validOwner && (!isObjectHierarchyVisible(owner) || owner.userData?.selectionLocked === true)) ||
    modifierStack.busy || modifierStack.isPreviewing || viewport.renderCaptureActive || modalTransform.active ||
    loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || animationPlaybackActive;
  const targetSelect = $('#object-constraint-target');
  const targets = validOwner ? sceneDocument.getObjectConstraintTargets(owner) : [];
  const selectedType = $('#object-constraint-type')?.value || 'copy_transforms';
  const createIsLimit = ['limit_location', 'limit_rotation', 'limit_scale'].includes(selectedType);
  const createNeedsTarget = !createIsLimit;
  const createIsWorldOnly = ['track_to', 'child_of'].includes(selectedType);
  const createIsCopy = ['copy_location', 'copy_rotation', 'copy_scale', 'copy_transforms'].includes(selectedType);
  const previousTarget = targetSelect?.value || '';
  if (targetSelect) {
    targetSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = targets.length ? 'Choose target mesh…' : 'No other mesh targets';
    targetSelect.append(placeholder);
    for (const target of targets) {
      const option = document.createElement('option');
      option.value = target.id; option.textContent = target.name;
      targetSelect.append(option);
    }
    targetSelect.value = !createNeedsTarget ? '' : (targets.some(target => target.id === previousTarget) ? previousTarget : (targets[0]?.id || ''));
    targetSelect.disabled = blocked || !createNeedsTarget || !targets.length;
  }
  const addButton = $('#object-constraint-add');
  if (addButton) addButton.disabled = blocked || (createNeedsTarget && !targets.length);
  const captureButton = $('#object-constraint-capture-base');
  const constraints = validOwner ? sceneDocument.getObjectConstraints(owner) : [];
  if (captureButton) captureButton.disabled = blocked || constraints.length === 0;
  for (const selector of ['#object-constraint-type', '#object-constraint-space', '#object-constraint-influence', '#object-constraint-track-axis', '#object-constraint-up-axis', '#object-constraint-maintain-offset', '[data-object-constraint-new-axis]']) {
    for (const element of $$(selector)) element.disabled = blocked;
  }
  const createTrackTo = selectedType === 'track_to';
  const createTrackFields = $('#object-constraint-track-fields');
  if (createTrackFields) createTrackFields.hidden = !createTrackTo;
  const createCopyAxes = $('#object-constraint-copy-axes');
  if (createCopyAxes) createCopyAxes.hidden = !createIsCopy;
  const createOffset = $('#object-constraint-maintain-offset');
  const offsetRow = $('#object-constraint-maintain-offset-row');
  if (offsetRow) offsetRow.hidden = !createIsCopy;
  if (createOffset) createOffset.disabled = blocked || !createIsCopy;
  const createSpace = $('#object-constraint-space');
  if (createSpace) { if (createIsWorldOnly) createSpace.value = 'world'; createSpace.disabled = blocked || createIsWorldOnly; }
  const addInfluence = $('#object-constraint-influence');
  const addInfluenceValue = $('#object-constraint-influence-value');
  if (addInfluenceValue && addInfluence && document.activeElement !== addInfluence) addInfluenceValue.textContent = Number(addInfluence.value).toFixed(2);
  const status = $('#object-constraint-status');
  if (status) {
    if (!validOwner) status.textContent = 'Select an editable mesh in Object Mode to inspect its constraint stack.';
    else if (blocked) status.textContent = 'Constraints are locked during playback, rendering and modal operations.';
    else status.textContent = `${constraints.length}/8 constraints · Copy supports Maintain Offset; Track To aims a local axis; Limit clamps enabled bounds; Child Of follows a target through its inverse.`;
  }
  const list = $('#object-constraint-list');
  if (!list) return;
  list.replaceChildren();
  if (!constraints.length) {
    const empty = document.createElement('div'); empty.className = 'empty-state';
    empty.textContent = 'No object constraints.'; list.append(empty); return;
  }
  const targetNames = new Map(targets.map(target => [target.id, target.name]));
  for (const [index, constraint] of constraints.entries()) {
    const card = document.createElement('article'); card.className = 'object-constraint-card'; card.dataset.constraintId = constraint.id;
    const header = document.createElement('header');
    const title = document.createElement('strong'); title.textContent = constraint.name;
    const target = document.createElement('span'); target.className = 'object-constraint-target-name';
    target.textContent = constraint.targetObjectId ? `→ ${targetNames.get(constraint.targetObjectId) || 'Target mesh'}` : 'Owner transform · no target';
    const moveUp = document.createElement('button'); moveUp.type = 'button'; moveUp.dataset.constraintMove = 'up'; moveUp.textContent = '↑'; moveUp.title = 'Move constraint up'; moveUp.setAttribute('aria-label', `Move ${constraint.name} up`); moveUp.disabled = blocked || index === 0;
    const moveDown = document.createElement('button'); moveDown.type = 'button'; moveDown.dataset.constraintMove = 'down'; moveDown.textContent = '↓'; moveDown.title = 'Move constraint down'; moveDown.setAttribute('aria-label', `Move ${constraint.name} down`); moveDown.disabled = blocked || index === constraints.length - 1;
    const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.constraintRemove = 'true'; remove.textContent = 'Remove'; remove.disabled = blocked;
    header.append(title, target, moveUp, moveDown, remove); card.append(header);
    const enabledLabel = document.createElement('label'); enabledLabel.className = 'object-constraint-enabled';
    const enabled = document.createElement('input'); enabled.type = 'checkbox'; enabled.checked = constraint.enabled; enabled.dataset.constraintEnabled = 'true'; enabled.disabled = blocked;
    enabledLabel.append(enabled, document.createTextNode('Enabled')); card.append(enabledLabel);
    const offsetLabel = document.createElement('label'); offsetLabel.className = 'object-constraint-option-row';
    const offsetInput = document.createElement('input'); offsetInput.type = 'checkbox'; offsetInput.checked = constraint.maintainOffset; offsetInput.dataset.constraintMaintainOffset = 'true';
    offsetInput.disabled = blocked || constraint.type === 'track_to';
    offsetLabel.append(offsetInput, document.createTextNode('Maintain Offset · preserve current relationship'));
    if (['copy_location', 'copy_rotation', 'copy_scale', 'copy_transforms'].includes(constraint.type)) card.append(offsetLabel);
    const trackFields = document.createElement('div'); trackFields.className = 'object-constraint-track-fields'; trackFields.hidden = constraint.type !== 'track_to';
    for (const [kind, selected, choices] of [
      ['trackAxis', constraint.trackAxis, [['-z', '−Z'], ['z', '+Z'], ['-x', '−X'], ['x', '+X'], ['-y', '−Y'], ['y', '+Y']]],
      ['upAxis', constraint.upAxis, [['y', '+Y'], ['z', '+Z'], ['x', '+X']]]
    ]) {
      const label = document.createElement('label'); label.className = 'object-constraint-field'; label.append(document.createTextNode(kind === 'trackAxis' ? 'Track Axis' : 'Up Axis'));
      const select = document.createElement('select'); select.dataset.constraintTrack = kind; select.disabled = blocked;
      for (const [value, text] of choices) { const option = document.createElement('option'); option.value = value; option.textContent = text; select.append(option); }
      select.value = selected; label.append(select); trackFields.append(label);
    }
    if (constraint.type === 'track_to') card.append(trackFields);
    if (constraint.type === 'child_of') {
      const inverseButton = document.createElement('button'); inverseButton.type = 'button'; inverseButton.dataset.constraintSetInverse = 'true'; inverseButton.textContent = 'Set Inverse'; inverseButton.title = 'Capture the current owner pose relative to the target'; inverseButton.disabled = blocked; card.append(inverseButton);
    }
    const spaceLabel = document.createElement('label'); spaceLabel.className = 'object-constraint-inline-field';
    spaceLabel.append(document.createTextNode('Space'));
    const space = document.createElement('select'); space.dataset.constraintSpace = 'true'; space.disabled = blocked;
    for (const [value, label] of [['world', 'World'], ['local', 'Local']]) { const option = document.createElement('option'); option.value = value; option.textContent = label; space.append(option); }
    space.value = constraint.space; space.disabled = blocked || ['track_to', 'child_of'].includes(constraint.type); spaceLabel.append(space); if (constraint.type !== 'child_of') card.append(spaceLabel);
    const influenceLabel = document.createElement('label'); influenceLabel.className = 'object-constraint-influence';
    const influenceText = document.createElement('span'); influenceText.textContent = `Influence · ${constraint.influence.toFixed(2)}`;
    const influence = document.createElement('input'); influence.type = 'range'; influence.min = '0'; influence.max = '1'; influence.step = '0.01'; influence.value = String(constraint.influence); influence.dataset.constraintInfluence = 'true'; influence.disabled = blocked;
    influence.addEventListener('input', () => { influenceText.textContent = `Influence · ${Number(influence.value).toFixed(2)}`; });
    influenceLabel.append(influenceText, influence); card.append(influenceLabel);
    const axes = document.createElement('div'); axes.className = 'object-constraint-axis-row';
    for (const axis of ['x', 'y', 'z']) {
      const label = document.createElement('label');
      const input = document.createElement('input'); input.type = 'checkbox'; input.checked = constraint.axes[axis]; input.dataset.constraintAxis = axis; input.disabled = blocked;
      label.append(input, document.createTextNode(axis.toUpperCase())); axes.append(label);
    }
    if (['copy_location', 'copy_rotation', 'copy_scale', 'copy_transforms'].includes(constraint.type)) card.append(axes);
    if (['limit_location', 'limit_rotation', 'limit_scale'].includes(constraint.type)) {
      const grid = document.createElement('div'); grid.className = 'object-constraint-limit-grid';
      for (const [axisIndex, axis] of ['x', 'y', 'z'].entries()) {
        const row = document.createElement('div'); row.className = 'object-constraint-limit-row';
        const axisLabel = document.createElement('strong'); axisLabel.textContent = axis.toUpperCase(); row.append(axisLabel);
        for (const kind of ['min', 'max']) {
          const toggleLabel = document.createElement('label'); toggleLabel.className = 'object-constraint-limit-toggle';
          const toggle = document.createElement('input'); toggle.type = 'checkbox'; toggle.checked = constraint.limits[kind === 'min' ? 'useMin' : 'useMax'][axis]; toggle.dataset.constraintLimitToggle = kind === 'min' ? 'useMin' : 'useMax'; toggle.dataset.constraintLimitAxis = axis; toggle.disabled = blocked;
          toggleLabel.append(toggle, document.createTextNode(kind === 'min' ? 'Min' : 'Max')); row.append(toggleLabel);
          const value = document.createElement('input'); value.type = 'number'; value.step = constraint.type === 'limit_rotation' ? '0.1' : '0.01'; value.dataset.constraintLimitValue = kind; value.dataset.constraintLimitAxis = axis;
          const raw = constraint.limits[kind][axisIndex]; value.value = constraint.type === 'limit_rotation' ? (raw * 180 / Math.PI).toFixed(1) : String(raw); value.disabled = blocked || !toggle.checked; value.setAttribute('aria-label', `${axis.toUpperCase()} ${kind} ${constraint.type === 'limit_rotation' ? 'degrees' : 'value'}`); row.append(value);
        }
        grid.append(row);
      }
      const unit = document.createElement('small'); unit.className = 'object-constraint-limit-unit'; unit.textContent = constraint.type === 'limit_rotation' ? 'Rotation bounds in degrees (XYZ Euler).' : 'Bounds use the selected constraint space.'; grid.append(unit); card.append(grid);
    }
    list.append(card);
  }
}

function refreshObjectPropertyDriversUI() {
  const owner = sceneDocument.activeSelectionKind === 'mesh' ? sceneDocument.activeObject : null;
  const validOwner = Boolean(owner && sceneDocument.objects.includes(owner));
  const blocked = sceneDocument.mode !== 'object' || !validOwner || (validOwner && (!isObjectHierarchyVisible(owner) || owner.userData?.selectionLocked === true)) ||
    modifierStack.busy || modifierStack.isPreviewing || viewport.renderCaptureActive || modalTransform.active ||
    loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || animationPlaybackActive;
  const targets = validOwner ? sceneDocument.getPropertyDriverSources(owner) : [];
  const sourceSelect = $('#property-driver-source');
  const previousSource = sourceSelect?.value || '';
  if (sourceSelect) {
    sourceSelect.replaceChildren();
    const placeholder = document.createElement('option');
    placeholder.value = ''; placeholder.textContent = targets.length ? 'Choose source object…' : 'No other scene sources';
    sourceSelect.append(placeholder);
    for (const target of targets) {
      const option = document.createElement('option'); option.value = target.id; option.textContent = `${target.kind} · ${target.name}`;
      sourceSelect.append(option);
    }
    sourceSelect.value = targets.some(item => item.id === previousSource) ? previousSource : (targets[0]?.id || '');
  }
  const source = targets.find(item => item.id === sourceSelect?.value)?.object || null;
  const sourceProperty = $('#property-driver-source-property');
  const targetProperty = $('#property-driver-target-property');
  const sourceIsMesh = Boolean(source && sceneDocument.objects.includes(source));
  const materialSourceGroup = sourceProperty?.querySelector('optgroup[label="Material Slot"]');
  if (materialSourceGroup) materialSourceGroup.disabled = !sourceIsMesh;
  if (!sourceIsMesh && ['roughness', 'metalness', 'detail_strength'].includes(sourceProperty?.value)) sourceProperty.value = 'location_x';
  const sourceMaterial = sourceIsMesh && ['roughness', 'metalness', 'detail_strength'].includes(sourceProperty?.value);
  const targetMaterial = ['roughness', 'metalness', 'detail_strength'].includes(targetProperty?.value);
  const fillSlots = (select, mesh, previous) => {
    if (!select) return;
    const materials = Array.isArray(mesh?.material) ? mesh.material : (mesh?.material ? [mesh.material] : []);
    const labels = validOwner && mesh ? sceneDocument.getMaterialSlotLabels(mesh) : [];
    select.replaceChildren();
    for (let index = 0; index < materials.length; index++) {
      const option = document.createElement('option'); option.value = String(index); option.textContent = labels[index] || `Material ${index + 1}`; select.append(option);
    }
    if (!materials.length) { const option = document.createElement('option'); option.value = '0'; option.textContent = 'No material slots'; select.append(option); }
    select.value = String(Math.min(Math.max(0, Number(previous) || 0), Math.max(0, materials.length - 1)));
    select.disabled = blocked || !materials.length;
  };
  const sourceSlot = $('#property-driver-source-slot');
  const targetSlot = $('#property-driver-target-slot');
  fillSlots(sourceSlot, source, sourceSlot?.value);
  fillSlots(targetSlot, owner, targetSlot?.value);
  const sourceSlotRow = $('#property-driver-source-slot-row');
  const targetSlotRow = $('#property-driver-target-slot-row');
  if (sourceSlotRow) sourceSlotRow.hidden = !sourceMaterial;
  if (targetSlotRow) targetSlotRow.hidden = !targetMaterial;
  const clampToggle = $('#property-driver-clamp');
  const clampRange = $('#property-driver-clamp-range');
  if (clampRange) clampRange.hidden = !clampToggle?.checked;
  for (const selector of ['#property-driver-source', '#property-driver-source-property', '#property-driver-target-property', '#property-driver-multiplier', '#property-driver-offset', '#property-driver-influence', '#property-driver-clamp', '#property-driver-min', '#property-driver-max']) {
    for (const element of $$(selector)) element.disabled = blocked;
  }
  if (sourceSlot) sourceSlot.disabled = blocked || !sourceMaterial || !source;
  if (targetSlot) targetSlot.disabled = blocked || !targetMaterial;
  const add = $('#property-driver-add');
  if (add) add.disabled = blocked || !source;
  const status = $('#property-driver-status');
  const drivers = validOwner ? sceneDocument.getObjectPropertyDrivers(owner) : [];
  if (status) status.textContent = !validOwner
    ? 'Select an editable mesh in Object Mode to inspect its property drivers.'
    : blocked ? 'Property drivers are locked during playback, rendering and modal operations.'
      : `${drivers.length}/8 drivers · sources: mesh/camera/light local TRS or mesh PBR material slots; destinations: this mesh’s local TRS or PBR material slots. One driver per destination property.`;
  const list = $('#property-driver-list');
  if (!list) return;
  list.replaceChildren();
  if (!drivers.length) { const empty = document.createElement('div'); empty.className = 'empty-state'; empty.textContent = 'No property drivers.'; list.append(empty); return; }
  const names = new Map(targets.map(item => [item.id, `${item.kind} · ${item.name}`]));
  const propertyLabels = {
    location_x:'Location X', location_y:'Location Y', location_z:'Location Z',
    rotation_x:'Rotation X · rad', rotation_y:'Rotation Y · rad', rotation_z:'Rotation Z · rad',
    scale_x:'Scale X', scale_y:'Scale Y', scale_z:'Scale Z',
    roughness:'Roughness', metalness:'Metalness', detail_strength:'Normal Detail Strength'
  };
  for (const [index, driver] of drivers.entries()) {
    const card = document.createElement('article'); card.className = 'property-driver-card'; card.dataset.driverId = driver.id;
    const header = document.createElement('header');
    const title = document.createElement('strong'); title.textContent = driver.name;
    const sourceLabel = document.createElement('span'); sourceLabel.className = 'property-driver-source-name';
    sourceLabel.textContent = `${names.get(driver.sourceObjectId) || 'Source mesh'} · ${propertyLabels[driver.sourceProperty] || driver.sourceProperty} → ${propertyLabels[driver.targetProperty] || driver.targetProperty}`;
    const moveUp = document.createElement('button'); moveUp.type = 'button'; moveUp.dataset.driverMove = 'up'; moveUp.textContent = '↑'; moveUp.title = 'Move driver up'; moveUp.disabled = blocked || index === 0;
    const moveDown = document.createElement('button'); moveDown.type = 'button'; moveDown.dataset.driverMove = 'down'; moveDown.textContent = '↓'; moveDown.title = 'Move driver down'; moveDown.disabled = blocked || index === drivers.length - 1;
    const remove = document.createElement('button'); remove.type = 'button'; remove.dataset.driverRemove = 'true'; remove.textContent = 'Remove'; remove.disabled = blocked;
    header.append(title, sourceLabel, moveUp, moveDown, remove); card.append(header);
    const enabledLabel = document.createElement('label'); enabledLabel.className = 'object-constraint-enabled';
    const enabled = document.createElement('input'); enabled.type = 'checkbox'; enabled.checked = driver.enabled; enabled.dataset.driverEnabled = 'true'; enabled.disabled = blocked;
    enabledLabel.append(enabled, document.createTextNode('Enabled')); card.append(enabledLabel);
    const formula = document.createElement('div'); formula.className = 'property-driver-card-formula';
    for (const [field, label, step, min, max] of [
      ['multiplier','×', '0.01', -10000, 10000], ['offset','Offset','0.01', -1e7, 1e7], ['influence','Influence','0.01',0,1]
    ]) {
      const wrap = document.createElement('label'); wrap.textContent = label;
      const input = document.createElement('input'); input.type = 'number'; input.step = step; input.min = String(min); input.max = String(max); input.value = String(driver[field]); input.dataset.driverNumber = field; input.disabled = blocked; wrap.append(input); formula.append(wrap);
    }
    card.append(formula);
    const clampLabel = document.createElement('label'); clampLabel.className = 'object-constraint-option-row';
    const clampInput = document.createElement('input'); clampInput.type = 'checkbox'; clampInput.checked = driver.clampEnabled; clampInput.dataset.driverClamp = 'true'; clampInput.disabled = blocked;
    clampLabel.append(clampInput, document.createTextNode('Clamp output')); card.append(clampLabel);
    const range = document.createElement('div'); range.className = 'property-driver-card-formula'; range.hidden = !driver.clampEnabled;
    for (const [field, label] of [['min','Minimum'],['max','Maximum']]) {
      const wrap = document.createElement('label'); wrap.textContent = label;
      const input = document.createElement('input'); input.type = 'number'; input.step = '0.01'; input.value = String(driver[field]); input.dataset.driverNumber = field; input.disabled = blocked || !driver.clampEnabled; wrap.append(input); range.append(wrap);
    }
    card.append(range);
    list.append(card);
  }
}

function refresh() {
  sceneDocument.applyTransformConstraints();
  refreshArmatureRigUI();
  refreshVertexGroupUI();
  refreshObjectConstraintsUI();
  refreshObjectPropertyDriversUI();
  viewport.syncLocalView(sceneDocument.objects, sceneDocument.selectedObjects);
  refreshAnimationTimelineUI();
  if (viewport.cameraView && !sceneDocument.cameras.includes(viewport.cameraView)) viewport.exitCameraView();
  const activeCamera = sceneDocument.activeCamera;
  const cameraSettings = sceneDocument.getCameraSettings(activeCamera);
  const cameraName = $('#camera-name');
  if (cameraName) {
    if (document.activeElement !== cameraName) cameraName.value = cameraSettings?.name || '';
    cameraName.disabled = !cameraSettings;
  }
  for (const input of $$('[data-camera-transform]')) {
    const kind = input.dataset.cameraTransform;
    const axis = input.dataset.axis;
    if (document.activeElement !== input && cameraSettings) {
      const source = cameraSettings[kind];
      const raw = source[['x', 'y', 'z'].indexOf(axis)];
      input.value = (kind === 'rotation' ? THREE.MathUtils.radToDeg(raw) : raw).toFixed(2);
    }
    input.disabled = !cameraSettings;
  }
  const cameraFov = $('#camera-fov');
  if (cameraFov) {
    if (document.activeElement !== cameraFov && cameraSettings) cameraFov.value = String(cameraSettings.fov);
    cameraFov.disabled = !cameraSettings;
  }
  const cameraFovValue = $('#camera-fov-value');
  if (cameraFovValue) cameraFovValue.textContent = cameraSettings ? `${cameraSettings.fov.toFixed(0)}°` : '—';
  const cameraViewButton = $('#camera-view');
  const cameraDeleteButton = $('#camera-delete');
  if (cameraViewButton) {
    cameraViewButton.disabled = !cameraSettings || viewport.cameraView === activeCamera;
    cameraViewButton.textContent = viewport.cameraView === activeCamera ? 'In Camera View' : 'Camera View';
  }
  if (cameraDeleteButton) cameraDeleteButton.disabled = !cameraSettings;
  const renderOutputButton = $('#render-output-create');
  const renderOutputBusy = Boolean(viewport.renderCaptureActive || modifierStack.busy || modifierStack.isPreviewing || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive || viewport.sculptModeEnabled || viewport.groundPaintModeEnabled);
  if (renderOutputButton) renderOutputButton.disabled = !cameraSettings || sceneDocument.mode !== 'object' || renderOutputBusy;
  if (renderOutputSelect) renderOutputSelect.disabled = !cameraSettings || renderOutputBusy;
  const renderOutputStatus = $('#render-output-status');
  if (renderOutputStatus && !cameraSettings) renderOutputStatus.textContent = 'Add or select a scene camera in List before creating a still render.';
  else if (renderOutputStatus && sceneDocument.mode !== 'object') renderOutputStatus.textContent = 'Return to Object Mode to render the complete scene without edit overlays.';
  const cameraExitButton = $('#camera-exit-view');
  if (cameraExitButton) cameraExitButton.hidden = !viewport.cameraView;
  const activeLight = sceneDocument.activeLight;
  const lightSettings = sceneDocument.getLightSettings(activeLight);
  const lightName = $('#light-name');
  if (lightName) {
    if (document.activeElement !== lightName) lightName.value = lightSettings?.name || '';
    lightName.disabled = !lightSettings;
  }
  const lightType = $('#light-type-value');
  if (lightType) lightType.textContent = lightSettings ? lightSettings.type.toUpperCase() : '—';
  const lightColor = $('#light-color');
  if (lightColor) {
    if (document.activeElement !== lightColor && lightSettings) lightColor.value = lightSettings.color;
    lightColor.disabled = !lightSettings;
  }
  const lightIntensity = $('#light-intensity');
  if (lightIntensity) {
    if (document.activeElement !== lightIntensity && lightSettings) lightIntensity.value = String(lightSettings.intensity);
    lightIntensity.disabled = !lightSettings;
  }
  $('#light-intensity-value').textContent = lightSettings ? lightSettings.intensity.toFixed(1) : '—';
  const lightShadowControl = $('#light-shadow-control');
  const lightCastShadow = $('#light-cast-shadow');
  const lightShadowAdvanced = $('#light-shadow-advanced');
  const lightShadowNote = $('#light-shadow-note');
  const supportsLightShadows = Boolean(lightSettings && lightSettings.type !== 'area');
  const shadowSettings = supportsLightShadows ? resolveSceneLightShadowSettings(lightSettings, { deviceTier: capabilities.tier }) : null;
  if (lightShadowControl) lightShadowControl.hidden = !supportsLightShadows;
  if (lightCastShadow) {
    if (document.activeElement !== lightCastShadow) lightCastShadow.checked = lightSettings?.castShadow === true;
    lightCastShadow.disabled = !supportsLightShadows;
  }
  if (lightShadowAdvanced) lightShadowAdvanced.hidden = !supportsLightShadows;
  const shadowQuality = $('#light-shadow-quality');
  if (shadowQuality) {
    if (document.activeElement !== shadowQuality && lightSettings) shadowQuality.value = lightSettings.shadowQuality;
    shadowQuality.disabled = !supportsLightShadows;
  }
  for (const [selector, value] of [
    ['#light-shadow-bias', lightSettings?.shadowBias],
    ['#light-shadow-normal-bias', lightSettings?.shadowNormalBias],
    ['#light-shadow-radius', lightSettings?.shadowRadius]
  ]) {
    const control = $(selector);
    if (control) {
      if (document.activeElement !== control && value !== undefined) control.value = String(value);
      control.disabled = !supportsLightShadows;
    }
  }
  $('#light-shadow-bias-value').textContent = lightSettings ? lightSettings.shadowBias.toFixed(4) : '—';
  $('#light-shadow-normal-bias-value').textContent = lightSettings ? lightSettings.shadowNormalBias.toFixed(3) : '—';
  $('#light-shadow-radius-value').textContent = lightSettings ? lightSettings.shadowRadius.toFixed(1) : '—';
  if (lightShadowNote) {
    lightShadowNote.hidden = !lightSettings;
    if (!lightSettings) lightShadowNote.textContent = '';
    else if (lightSettings.type === 'area') lightShadowNote.textContent = 'Area lights do not support shadow maps in this first pass.';
    else {
      const faces = lightSettings.type === 'point' ? 'six cube faces' : 'one cone map';
      const cap = shadowSettings.qualityCapped ? ` High is capped at ${shadowSettings.mapSize}px on this device.` : '';
      lightShadowNote.textContent = `${shadowSettings.quality.toUpperCase()} · ${shadowSettings.mapSize}px · ${faces}.${cap} Shadow controls add GPU cost only while Cast Shadows is on. A receiving floor or surface is still needed to visually confirm a cast shadow.`;
    }
  }
  for (const input of $$('[data-light-transform]')) {
    const kind = input.dataset.lightTransform;
    const axis = input.dataset.axis;
    if (document.activeElement !== input && lightSettings) {
      const raw = lightSettings[kind][['x', 'y', 'z'].indexOf(axis)];
      input.value = (kind === 'rotation' ? THREE.MathUtils.radToDeg(raw) : raw).toFixed(2);
    }
    input.disabled = !lightSettings;
  }
  const lightDistance = $('#light-distance');
  const lightDecay = $('#light-decay');
  const lightAngle = $('#light-angle');
  const lightPenumbra = $('#light-penumbra');
  const lightWidth = $('#light-width');
  const lightHeight = $('#light-height');
  for (const [control, value] of [
    [lightDistance, lightSettings?.distance], [lightDecay, lightSettings?.decay],
    [lightAngle, lightSettings ? THREE.MathUtils.radToDeg(lightSettings.angle) : null],
    [lightPenumbra, lightSettings?.penumbra], [lightWidth, lightSettings?.width], [lightHeight, lightSettings?.height]
  ]) {
    if (control) {
      if (document.activeElement !== control && value !== null && value !== undefined) control.value = String(value);
      control.disabled = !lightSettings;
    }
  }
  const activeGround = sceneDocument.activeSelectionKind === 'mesh' && isGroundObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const groundSettings = $('#ground-settings');
  const groundSize = $('#ground-size');
  const groundSizeValue = $('#ground-size-value');
  if (groundSettings) groundSettings.hidden = !activeGround;
  if (groundSize) {
    if (document.activeElement !== groundSize && activeGround) groundSize.value = String(Math.round(readGroundSize(activeGround)));
    groundSize.disabled = !activeGround;
  }
  if (groundSizeValue) groundSizeValue.textContent = activeGround ? `${readGroundSize(activeGround).toFixed(0)} × ${readGroundSize(activeGround).toFixed(0)}` : '—';
  const groundPreset = $('#ground-surface-preset');
  if (groundPreset) {
    const presetId = activeGround ? normalizeGroundSurfacePreset(activeGround.userData.bl3ndGroundSurfacePreset) : 'neutral';
    if (document.activeElement !== groundPreset) groundPreset.value = presetId;
    groundPreset.disabled = !activeGround;
  }
  const groundCoverSettings = activeGround ? normalizeGroundCoverSettings(activeGround.userData.bl3ndGroundCoverSettings) : null;
  const groundCoverEnabled = $('#ground-cover-enabled');
  const groundCoverStyle = $('#ground-cover-style');
  const groundCoverAccents = $('#ground-cover-accents-enabled');
  const groundCoverDensity = $('#ground-cover-density');
  const groundCoverDensityValue = $('#ground-cover-density-value');
  const groundCoverWind = $('#ground-cover-wind');
  const groundCoverWindValue = $('#ground-cover-wind-value');
  if (groundCoverEnabled) {
    if (document.activeElement !== groundCoverEnabled && groundCoverSettings) groundCoverEnabled.checked = groundCoverSettings.enabled;
    groundCoverEnabled.disabled = !activeGround;
  }
  if (groundCoverStyle) {
    if (document.activeElement !== groundCoverStyle && groundCoverSettings) groundCoverStyle.value = groundCoverSettings.style;
    groundCoverStyle.disabled = !activeGround;
  }
  if (groundCoverAccents) {
    if (document.activeElement !== groundCoverAccents && groundCoverSettings) groundCoverAccents.checked = groundCoverSettings.accentsEnabled;
    groundCoverAccents.disabled = !activeGround || !groundCoverSettings?.enabled;
  }
  if (groundCoverDensity) {
    if (document.activeElement !== groundCoverDensity && groundCoverSettings) groundCoverDensity.value = String(groundCoverSettings.density);
    groundCoverDensity.disabled = !activeGround || !groundCoverSettings?.enabled;
  }
  if (groundCoverDensityValue) groundCoverDensityValue.textContent = groundCoverSettings
    ? `${groundCoverSettings.density.toFixed(2)}×` : '—';
  if (groundCoverWind) {
    if (document.activeElement !== groundCoverWind && groundCoverSettings) groundCoverWind.value = String(groundCoverSettings.windStrength);
    groundCoverWind.disabled = !activeGround || !groundCoverSettings?.enabled;
  }
  if (groundCoverWindValue) groundCoverWindValue.textContent = groundCoverSettings
    ? `${groundCoverSettings.windStrength.toFixed(2)}×` : '—';
  const groundLayerProfile = $('#ground-surface-layer-profile');
  const groundLayerStrength = $('#ground-surface-layer-strength');
  const groundLayerStrengthValue = $('#ground-surface-layer-strength-value');
  const groundLayerSettings = activeGround ? {
    ...normalizeGroundSurfaceLayerSettings(
      activeGround.userData.bl3ndGroundSurfaceLayerProfile,
      activeGround.userData.bl3ndGroundSurfaceLayerStrength
    ),
    ...normalizeGroundSurfaceLayerControls(activeGround.userData.bl3ndGroundSurfaceLayerControls)
  } : null;
  if (groundLayerProfile) {
    if (document.activeElement !== groundLayerProfile && groundLayerSettings) groundLayerProfile.value = groundLayerSettings.profile;
    groundLayerProfile.disabled = !activeGround;
  }
  if (groundLayerStrength) {
    if (document.activeElement !== groundLayerStrength && groundLayerSettings) groundLayerStrength.value = String(groundLayerSettings.strength);
    groundLayerStrength.disabled = !activeGround || groundLayerSettings?.profile === 'off';
  }
  if (groundLayerStrengthValue) groundLayerStrengthValue.textContent = groundLayerSettings
    ? `${groundLayerSettings.strength.toFixed(2)}×` : '—';
  const layerControlRows = [
    ['rock-exposure', 'rockExposure', value => value.toFixed(2), true],
    ['snow-line', 'snowLine', value => `${Math.round(value * 100)}%`, groundLayerSettings?.profile === 'alpine'],
    ['layer-softness', 'transitionSoftness', value => `${value.toFixed(2)}×`, true],
    ['layer-detail-scale', 'detailScale', value => `${value.toFixed(2)}×`, true]
  ];
  for (const [id, key, format, profileAllowed] of layerControlRows) {
    const input = $(`#ground-${id}`);
    const readout = $(`#ground-${id}-value`);
    const value = groundLayerSettings?.[key];
    if (input) {
      if (document.activeElement !== input && value !== undefined) input.value = String(value);
      input.disabled = !activeGround || groundLayerSettings?.profile === 'off' || (key === 'snowLine' && !profileAllowed);
    }
    if (readout) readout.textContent = value !== undefined ? format(value) : '—';
  }
  syncGroundPaintUI();
  const groundTerrainShape = $('#ground-terrain-shape');
  const groundTerrainHeight = $('#ground-terrain-height');
  const groundTerrainHeightValue = $('#ground-terrain-height-value');
  const terrainSettings = activeGround ? normalizeGroundTerrainSettings(
    activeGround.userData.bl3ndGroundTerrainShape, activeGround.userData.bl3ndGroundTerrainHeight
  ) : null;
  if (groundTerrainShape) {
    if (document.activeElement !== groundTerrainShape && terrainSettings) groundTerrainShape.value = terrainSettings.shape;
    groundTerrainShape.disabled = !activeGround;
  }
  if (groundTerrainHeight) {
    if (document.activeElement !== groundTerrainHeight && terrainSettings) groundTerrainHeight.value = String(terrainSettings.height);
    groundTerrainHeight.disabled = !activeGround || terrainSettings?.shape === 'flat';
  }
  if (groundTerrainHeightValue) groundTerrainHeightValue.textContent = terrainSettings
    ? (terrainSettings.shape === 'flat' ? 'micro-relief' : `${terrainSettings.height.toFixed(2)} units`) : '—';
  const groundRegroundButton = $('#ground-reground-environment');
  if (groundRegroundButton) groundRegroundButton.disabled = !activeGround || !isObjectHierarchyVisible(activeGround);
  const groundAlignSlope = $('#ground-reground-align-slope');
  if (groundAlignSlope) groundAlignSlope.disabled = !activeGround || !isObjectHierarchyVisible(activeGround);
  const activeWater = sceneDocument.activeSelectionKind === 'mesh' && isWaterObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const waterSettings = $('#water-settings');
  const waterSize = $('#water-size');
  const waterSizeValue = $('#water-size-value');
  if (waterSettings) waterSettings.hidden = !activeWater;
  if (waterSize) {
    if (document.activeElement !== waterSize && activeWater) waterSize.value = String(Math.round(readWaterSize(activeWater)));
    waterSize.disabled = !activeWater;
  }
  if (waterSizeValue) waterSizeValue.textContent = activeWater ? `${readWaterSize(activeWater).toFixed(0)} × ${readWaterSize(activeWater).toFixed(0)}` : '—';
  const waterAnimation = activeWater ? readWaterAnimationSettings(activeWater) : null;
  const waterAnimated = $('#water-animate');
  const waterWaveSpeed = $('#water-wave-speed');
  const waterWaveSpeedValue = $('#water-wave-speed-value');
  if (waterAnimated) {
    waterAnimated.checked = waterAnimation?.enabled === true;
    waterAnimated.disabled = !activeWater;
  }
  if (waterWaveSpeed) {
    if (document.activeElement !== waterWaveSpeed && waterAnimation) waterWaveSpeed.value = String(waterAnimation.speed);
    waterWaveSpeed.disabled = !activeWater;
  }
  if (waterWaveSpeedValue) waterWaveSpeedValue.textContent = waterAnimation ? `${waterAnimation.speed.toFixed(2)}×` : '—';
  const waterWavePhaseOffset = $('#water-wave-phase-offset');
  const waterWavePhaseOffsetValue = $('#water-wave-phase-offset-value');
  if (waterWavePhaseOffset) {
    if (document.activeElement !== waterWavePhaseOffset && waterAnimation) waterWavePhaseOffset.value = String(waterAnimation.wavePhaseOffset);
    waterWavePhaseOffset.disabled = !activeWater;
  }
  if (waterWavePhaseOffsetValue) waterWavePhaseOffsetValue.textContent = waterAnimation ? `${Math.round(waterAnimation.wavePhaseOffset)}°` : '—';
  const waterWaveChoppiness = $('#water-wave-choppiness');
  const waterWaveChoppinessValue = $('#water-wave-choppiness-value');
  if (waterWaveChoppiness) {
    if (document.activeElement !== waterWaveChoppiness && waterAnimation) waterWaveChoppiness.value = String(waterAnimation.waveChoppiness);
    waterWaveChoppiness.disabled = !activeWater;
  }
  if (waterWaveChoppinessValue) waterWaveChoppinessValue.textContent = waterAnimation ? `${waterAnimation.waveChoppiness.toFixed(2)}×` : '—';
  const waterWaveLength = $('#water-wave-length');
  const waterWaveLengthValue = $('#water-wave-length-value');
  if (waterWaveLength) {
    if (document.activeElement !== waterWaveLength && waterAnimation) waterWaveLength.value = String(waterAnimation.waveLength);
    waterWaveLength.disabled = !activeWater;
  }
  if (waterWaveLengthValue) waterWaveLengthValue.textContent = waterAnimation ? `${waterAnimation.waveLength.toFixed(2)}×` : '—';
  const waterWaveDirection = $('#water-wave-direction');
  const waterWaveDirectionValue = $('#water-wave-direction-value');
  if (waterWaveDirection) {
    if (document.activeElement !== waterWaveDirection && waterAnimation) waterWaveDirection.value = String(waterAnimation.waveDirection);
    waterWaveDirection.disabled = !activeWater;
  }
  if (waterWaveDirectionValue) waterWaveDirectionValue.textContent = waterAnimation ? `${Math.round(waterAnimation.waveDirection)}°` : '—';
  const waterWaveAmplitude = $('#water-wave-amplitude');
  const waterWaveAmplitudeValue = $('#water-wave-amplitude-value');
  if (waterWaveAmplitude) {
    if (document.activeElement !== waterWaveAmplitude && waterAnimation) waterWaveAmplitude.value = String(waterAnimation.waveAmplitude);
    waterWaveAmplitude.disabled = !activeWater;
  }
  if (waterWaveAmplitudeValue) waterWaveAmplitudeValue.textContent = waterAnimation ? `${waterAnimation.waveAmplitude.toFixed(2)}×` : '—';
  const waterWaveTurbulence = $('#water-wave-turbulence');
  const waterWaveTurbulenceValue = $('#water-wave-turbulence-value');
  if (waterWaveTurbulence) {
    if (document.activeElement !== waterWaveTurbulence && waterAnimation) waterWaveTurbulence.value = String(waterAnimation.waveTurbulence);
    waterWaveTurbulence.disabled = !activeWater;
  }
  if (waterWaveTurbulenceValue) waterWaveTurbulenceValue.textContent = waterAnimation ? `${Math.round(waterAnimation.waveTurbulence * 100)}%` : '—';
  const waterWaveProfileSharpness = $('#water-wave-profile-sharpness');
  const waterWaveProfileSharpnessValue = $('#water-wave-profile-sharpness-value');
  if (waterWaveProfileSharpness) {
    if (document.activeElement !== waterWaveProfileSharpness && waterAnimation) waterWaveProfileSharpness.value = String(waterAnimation.waveProfileSharpness);
    waterWaveProfileSharpness.disabled = !activeWater;
  }
  if (waterWaveProfileSharpnessValue) waterWaveProfileSharpnessValue.textContent = waterAnimation ? `${Math.round(waterAnimation.waveProfileSharpness * 100)}%` : '—';
  const waterFoamStrength = $('#water-foam-strength');
  const waterFoamStrengthValue = $('#water-foam-strength-value');
  if (waterFoamStrength) {
    if (document.activeElement !== waterFoamStrength && waterAnimation) waterFoamStrength.value = String(waterAnimation.foamStrength);
    waterFoamStrength.disabled = !activeWater;
  }
  if (waterFoamStrengthValue) waterFoamStrengthValue.textContent = waterAnimation ? `${Math.round(waterAnimation.foamStrength * 100)}%` : '—';
  const waterShorelineFoamStrength = $('#water-shoreline-foam-strength');
  const waterShorelineFoamStrengthValue = $('#water-shoreline-foam-strength-value');
  if (waterShorelineFoamStrength) {
    if (document.activeElement !== waterShorelineFoamStrength && waterAnimation) waterShorelineFoamStrength.value = String(waterAnimation.shorelineFoamStrength);
    waterShorelineFoamStrength.disabled = !activeWater;
  }
  if (waterShorelineFoamStrengthValue) waterShorelineFoamStrengthValue.textContent = waterAnimation ? `${Math.round(waterAnimation.shorelineFoamStrength * 100)}%` : '—';
  const waterShorelineFoamWidth = $('#water-shoreline-foam-width');
  const waterShorelineFoamWidthValue = $('#water-shoreline-foam-width-value');
  if (waterShorelineFoamWidth) {
    if (document.activeElement !== waterShorelineFoamWidth && waterAnimation) waterShorelineFoamWidth.value = String(waterAnimation.shorelineFoamWidth);
    waterShorelineFoamWidth.disabled = !activeWater;
  }
  if (waterShorelineFoamWidthValue) waterShorelineFoamWidthValue.textContent = waterAnimation ? `${Math.round(waterAnimation.shorelineFoamWidth * 100)}%` : '—';
  const waterShorelineFoamPatchScale = $('#water-shoreline-foam-patch-scale');
  const waterShorelineFoamPatchScaleValue = $('#water-shoreline-foam-patch-scale-value');
  if (waterShorelineFoamPatchScale) {
    if (document.activeElement !== waterShorelineFoamPatchScale && waterAnimation) waterShorelineFoamPatchScale.value = String(waterAnimation.shorelineFoamPatchScale);
    waterShorelineFoamPatchScale.disabled = !activeWater;
  }
  if (waterShorelineFoamPatchScaleValue) waterShorelineFoamPatchScaleValue.textContent = waterAnimation ? `${Math.round(waterAnimation.shorelineFoamPatchScale * 100)}%` : '—';
  const waterCurrentDirection = $('#water-current-direction');
  const waterCurrentDirectionValue = $('#water-current-direction-value');
  if (waterCurrentDirection) {
    if (document.activeElement !== waterCurrentDirection && waterAnimation) waterCurrentDirection.value = String(waterAnimation.currentDirection);
    waterCurrentDirection.disabled = !activeWater;
  }
  if (waterCurrentDirectionValue) waterCurrentDirectionValue.textContent = waterAnimation ? `${Math.round(waterAnimation.currentDirection)}°` : '—';
  const waterCurrentStrength = $('#water-current-strength');
  const waterCurrentStrengthValue = $('#water-current-strength-value');
  if (waterCurrentStrength) {
    if (document.activeElement !== waterCurrentStrength && waterAnimation) waterCurrentStrength.value = String(waterAnimation.currentStrength);
    waterCurrentStrength.disabled = !activeWater;
  }
  if (waterCurrentStrengthValue) waterCurrentStrengthValue.textContent = waterAnimation ? `${waterAnimation.currentStrength.toFixed(2)}×` : '—';
  const activeStructure = sceneDocument.activeSelectionKind === 'mesh'  && isStructureObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const structureSettings = $('#structure-settings');
  const structureDimensions = activeStructure ? readStructureDimensions(activeStructure) : null;
  if (structureSettings) structureSettings.hidden = !activeStructure;
  for (const dimension of ['width', 'depth', 'height']) {
    const control = $(`#structure-${dimension}`);
    const value = $(`#structure-${dimension}-value`);
    if (control) {
      if (document.activeElement !== control && structureDimensions) control.value = String(structureDimensions[dimension]);
      control.disabled = !activeStructure;
    }
    if (value) value.textContent = structureDimensions ? `${structureDimensions[dimension].toFixed(2)} units` : '—';
  }
  const structureType = $('#structure-type-value');
  if (structureType) structureType.textContent = activeStructure?.userData?.bl3ndStructureKind
    ? activeStructure.userData.bl3ndStructureKind[0].toUpperCase() + activeStructure.userData.bl3ndStructureKind.slice(1)
    : '—';
  const activeTree = sceneDocument.activeSelectionKind === 'mesh' && isTreeObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const treeSettings = $('#tree-settings');
  if (treeSettings) treeSettings.hidden = false;
  const treeAppearance = $('#tree-appearance-settings');
  if (treeAppearance) treeAppearance.hidden = !activeTree;
  const treeColors = activeTree ? readTreeMaterialColors(activeTree) : null;
  const activeVegetation = sceneDocument.activeSelectionKind === 'mesh' && isVegetationWindObject(sceneDocument.activeObject) ? sceneDocument.activeObject : null;
  const vegetationWind = readVegetationWindSettings(activeVegetation);
  const vegetationWindSettings = $('#vegetation-wind-settings');
  const vegetationWindEnabled = $('#vegetation-wind-enabled');
  const vegetationWindSpeed = $('#vegetation-wind-speed');
  const vegetationWindStrength = $('#vegetation-wind-strength');
  if (vegetationWindSettings) vegetationWindSettings.hidden = !activeVegetation;
  if (vegetationWindEnabled) {
    vegetationWindEnabled.checked = vegetationWind?.enabled === true;
    vegetationWindEnabled.disabled = !activeVegetation;
  }
  if (vegetationWindSpeed) {
    if (document.activeElement !== vegetationWindSpeed && vegetationWind) vegetationWindSpeed.value = String(vegetationWind.speed);
    vegetationWindSpeed.disabled = !activeVegetation;
  }
  if (vegetationWindStrength) {
    if (document.activeElement !== vegetationWindStrength && vegetationWind) vegetationWindStrength.value = String(vegetationWind.strength);
    vegetationWindStrength.disabled = !activeVegetation;
  }
  $('#vegetation-wind-speed-value').textContent = vegetationWind ? `${vegetationWind.speed.toFixed(2)}×` : '—';
  $('#vegetation-wind-strength-value').textContent = vegetationWind ? vegetationWind.strength.toFixed(2) : '—';
  for (const slot of ['bark', 'foliage']) {
    const control = $(`#tree-${slot}-color`);
    if (control) {
      if (document.activeElement !== control && treeColors) control.value = `#${treeColors[slot].toString(16).padStart(6, '0')}`;
      control.disabled = !activeTree;
    }
  }
  const scatterBusy = modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive;
  $('#tree-scatter-create').disabled = scatterBusy;
  $('#tree-scatter-count-value').textContent = `${Number($('#tree-scatter-count').value) || 12} trees`;
  $('#tree-scatter-radius-value').textContent = `${Number($('#tree-scatter-radius').value) || 18} units`;
  $('#grass-scatter-create').disabled = scatterBusy;
  $('#grass-scatter-count-value').textContent = `${Number($('#grass-scatter-count').value) || 16} clumps`;
  $('#grass-scatter-radius-value').textContent = `${Number($('#grass-scatter-radius').value) || 18} units`;
  $('#grass-tuft-create').disabled = scatterBusy;
  $('#rock-scatter-create').disabled = scatterBusy;
  $('#rock-create').disabled = scatterBusy;
  $('#rock-scatter-count-value').textContent = `${Number($('#rock-scatter-count').value) || 10} rocks`;
  $('#rock-scatter-radius-value').textContent = `${Number($('#rock-scatter-radius').value) || 18} units`;
  $('#biome-scatter-create').disabled = scatterBusy;
  const biomeSettings = normalizeBiomeScatterOptions({ biome: $('#biome-scatter-kind').value, density: Number($('#biome-scatter-density').value), radius: Number($('#biome-scatter-radius').value) });
  $('#biome-scatter-density-value').textContent = `${biomeSettings.density.toFixed(1)}×`;
  $('#biome-scatter-radius-value').textContent = `${biomeSettings.radius} units`;
  $('#biome-scatter-count-value').textContent = `${Object.values(biomeSettings.counts).reduce((sum, count) => sum + count, 0)} objects`;
  $('#light-distance-value').textContent = lightSettings ? (lightSettings.distance ? lightSettings.distance.toFixed(1) : 'Unlimited') : '—';
  $('#light-decay-value').textContent = lightSettings ? lightSettings.decay.toFixed(2) : '—';
  $('#light-angle-value').textContent = lightSettings ? `${THREE.MathUtils.radToDeg(lightSettings.angle).toFixed(0)}°` : '—';
  $('#light-penumbra-value').textContent = lightSettings ? lightSettings.penumbra.toFixed(2) : '—';
  $('#light-range-controls').hidden = !lightSettings || lightSettings.type === 'area';
  $('#light-spot-controls').hidden = !lightSettings || lightSettings.type !== 'spot';
  $('#light-area-controls').hidden = !lightSettings || lightSettings.type !== 'area';
  const lightSettingsNote = $('#light-settings-note');
  if (lightSettingsNote) lightSettingsNote.textContent = !lightSettings
    ? 'Select a Point, Spot or Area light in List, or tap its visible guide in the viewport. These lights are separate from the studio lighting controls below.'
    : `${lightSettings.type.toUpperCase()} light · tap its viewport guide to select it; G moves, R rotates${lightSettings.type === 'area' ? ', S scales its rectangular size' : ''}.`;
  syncProjectionUI();
  $('#pivot-select').value = ['median', 'bounds', 'individual', 'cursor'].includes(sceneDocument.pivot) ? sceneDocument.pivot : 'median';
  const originTargets = sceneDocument.getSelectedObjects();
  if (!originTargets.length && sceneDocument.activeObject) originTargets.push(sceneDocument.activeObject);
  const canSetOrigin = sceneDocument.mode === 'object' && (!sceneDocument.activeSelectionKind || sceneDocument.activeSelectionKind === 'mesh') && originTargets.length > 0 && originTargets.every(mesh =>
    !mesh.userData?.bl3ndEnvironmentType && !(mesh.userData?.modifiers || []).length && !mesh.userData?.evaluatedGeometry && !(mesh.children?.length) &&
    [mesh.scale.x, mesh.scale.y, mesh.scale.z].every(value => Number.isFinite(value) && Math.abs(value) > 1e-9));
  $('#origin-to-geometry').disabled = !canSetOrigin;
  $('#origin-to-cursor').disabled = !canSetOrigin;
  $('#cursor-to-selected').disabled = !sceneDocument.hasCursorSelection();
  const cursorSnapButton = $('#cursor-snap-toggle');
  if (cursorSnapButton) cursorSnapButton.disabled = Boolean(modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.cameraView || viewport.sculptModeEnabled || viewport.groundPaintModeEnabled);
  const surfaceAlignButton = $('#surface-align-rotation-toggle');
  if (surfaceAlignButton) surfaceAlignButton.disabled = Boolean(!viewport.surfaceAlignMode &&
    (sceneDocument.mode !== 'object' || !sceneDocument.activeObject || sceneDocument.activeSelectionKind && sceneDocument.activeSelectionKind !== 'mesh' ||
     modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active ||
     viewport.cameraView || viewport.sculptModeEnabled || viewport.groundPaintModeEnabled || viewport.cursorSnapMode));
  const lightingSettings = sceneDocument.getLightingSettings();
  viewport.setLightingSettings(lightingSettings);
  const lightingControls = {
    hemisphereIntensity: $('#lighting-hemisphere'), keyIntensity: $('#lighting-key'), fillIntensity: $('#lighting-fill'), environmentIntensity: $('#lighting-environment'), environmentRotation: $('#lighting-environment-rotation'),
    keyX: $('#lighting-key-x'), keyY: $('#lighting-key-y'), keyZ: $('#lighting-key-z'),
    hemisphereSkyColor: $('#lighting-hemisphere-sky-color'), hemisphereGroundColor: $('#lighting-hemisphere-ground-color'),
    keyColor: $('#lighting-key-color'), fillColor: $('#lighting-fill-color')
  };
  const lightingValues = {
    hemisphereIntensity: lightingSettings.hemisphereIntensity, keyIntensity: lightingSettings.keyIntensity,
    fillIntensity: lightingSettings.fillIntensity, environmentIntensity: lightingSettings.environmentIntensity, environmentRotation: lightingSettings.environmentRotation, keyX: lightingSettings.keyPosition[0],
    keyY: lightingSettings.keyPosition[1], keyZ: lightingSettings.keyPosition[2],
    hemisphereSkyColor: colorInputValue(lightingSettings.hemisphereSkyColor),
    hemisphereGroundColor: colorInputValue(lightingSettings.hemisphereGroundColor),
    keyColor: colorInputValue(lightingSettings.keyColor), fillColor: colorInputValue(lightingSettings.fillColor)
  };
  for (const [key, control] of Object.entries(lightingControls)) {
    if (control && document.activeElement !== control) control.value = String(lightingValues[key]);
  }
  $('#lighting-hemisphere-value').textContent = lightingSettings.hemisphereIntensity.toFixed(2);
  $('#lighting-key-value').textContent = lightingSettings.keyIntensity.toFixed(2);
  $('#lighting-fill-value').textContent = lightingSettings.fillIntensity.toFixed(2);
  $('#lighting-environment-value').textContent = lightingSettings.environmentIntensity.toFixed(2);
  $('#lighting-environment-rotation-value').textContent = `${Math.round(lightingSettings.environmentRotation)}°`;
  const environmentHDRStatus = $('#lighting-hdr-status');
  const environmentHDRClear = $('#lighting-hdr-clear');
  if (environmentHDRStatus) environmentHDRStatus.textContent = lightingSettings.environmentMapData
    ? `${lightingSettings.environmentMapName || 'Local HDR'} · ${lightingSettings.environmentMapWidth} × ${lightingSettings.environmentMapHeight} · stored with this scene`
    : 'Using the built-in procedural studio environment.';
  if (environmentHDRClear) environmentHDRClear.disabled = !lightingSettings.environmentMapData;
  const proportionalEnabled = $('#proportional-editing-enabled');
  const proportionalRadius = $('#proportional-editing-radius');
  if (proportionalEnabled) { proportionalEnabled.checked = modalTransform.proportionalSettings.enabled; proportionalEnabled.disabled = sceneDocument.mode !== 'edit'; }
  if (proportionalRadius) { proportionalRadius.value = String(Math.min(25, Math.max(0.1, modalTransform.proportionalSettings.radius))); proportionalRadius.disabled = sceneDocument.mode !== 'edit'; }
  const proportionalRadiusLabel = $('#proportional-editing-radius-value');
  if (proportionalRadiusLabel) proportionalRadiusLabel.textContent = modalTransform.proportionalSettings.radius.toFixed(2);
  const proportionalFalloff = $('#proportional-editing-falloff');
  if (proportionalFalloff) proportionalFalloff.disabled = sceneDocument.mode !== 'edit';
  syncProportionalFalloffControls();
  $('#object-mode-btn').classList.toggle('active',sceneDocument.mode==='object');
  $('#edit-mode-btn').classList.toggle('active',sceneDocument.mode==='edit');
  syncSculptUI();
  $('#selection-vertex').classList.toggle('active',sceneDocument.selectionMode==='vertex');
  $('#selection-edge').classList.toggle('active',sceneDocument.selectionMode==='edge');
  $('#selection-face').classList.toggle('active',sceneDocument.selectionMode==='face');
  const editing = sceneDocument.mode === 'edit';
  const mobileSculptButton = $('#mobile-sculpt-mode');
  if (mobileSculptButton) mobileSculptButton.hidden = editing;
  const mobileProportionalButton = $('#mobile-proportional');
  const mobileProportionalPanel = $('#mobile-proportional-panel');
  const mobileProportionalRadius = $('#mobile-proportional-radius');
  const mobileProportionalRadiusValue = $('#mobile-proportional-radius-value');
  const proportionalEnabledState = modalTransform.proportionalSettings.enabled;
  if (mobileProportionalButton) {
    mobileProportionalButton.hidden = !editing;
    mobileProportionalButton.classList.toggle('active', proportionalEnabledState);
    mobileProportionalButton.setAttribute('aria-pressed', String(proportionalEnabledState));
    mobileProportionalButton.setAttribute('aria-label', `Proportional Editing ${proportionalEnabledState ? 'on' : 'off'}`);
    mobileProportionalButton.title = `Proportional Editing · ${proportionalEnabledState ? 'ON' : 'OFF'} · tap to toggle`;
    const smallLabel = mobileProportionalButton.querySelector('small');
    if (smallLabel) smallLabel.textContent = proportionalEnabledState ? 'Prop ON' : 'Prop OFF';
  }
  if (mobileProportionalPanel) mobileProportionalPanel.hidden = !editing || !proportionalEnabledState || modalTransform.active || viewport.modalOperationActive;
  if (mobileProportionalRadius) {
    if (document.activeElement !== mobileProportionalRadius) {
      mobileProportionalRadius.value = String(Math.min(25, Math.max(0.1, modalTransform.proportionalSettings.radius)));
    }
  }
  if (mobileProportionalRadiusValue) mobileProportionalRadiusValue.textContent = modalTransform.proportionalSettings.radius.toFixed(2);
  if (!editing && viewport.selectionTool !== 'tap') viewport.selectionTool = 'tap';
  ['selection-vertex','selection-edge','selection-face','select-all-btn','deselect-btn','selection-menu-btn','dissolve-panel-btn','validate-topology-btn','repair-topology-btn','loop-cut-btn'].forEach(id => { const control = document.getElementById(id); if (control) control.disabled = !editing; });
  const separationSelectionKey = sceneDocument.selectionMode === 'vertex' ? 'vertexSelection'
    : sceneDocument.selectionMode === 'edge' ? 'edgeSelection'
      : sceneDocument.selectionMode === 'face' ? 'faceSelection' : null;
  const canSeparateFaces = editing && Boolean(separationSelectionKey) &&
    sceneDocument.getEditModeMeshes().some(mesh => mesh?.userData?.hem?.[separationSelectionKey]?.size);
  const canMergeByDistance = editing && Boolean(separationSelectionKey) &&
    sceneDocument.getEditModeMeshes().some(mesh => mesh?.userData?.hem?.[separationSelectionKey]?.size);
  const mergeByDistanceButton = $('#merge-by-distance-btn');
  if (mergeByDistanceButton) mergeByDistanceButton.disabled = !canMergeByDistance;
  const mobileMergeByDistanceButton = $('#mobile-merge-by-distance');
  if (mobileMergeByDistanceButton) mobileMergeByDistanceButton.hidden = !canMergeByDistance;
  const activeMaterialSlotCount = sceneDocument.getMaterialSlotLabels(sceneDocument.activeObject).length;
  const selectedFaceMeshes = editing && sceneDocument.selectionMode === 'face'
    ? sceneDocument.getEditModeMeshes().filter(mesh => mesh?.userData?.hem?.faceSelection?.size)
    : [];
  const canAssignFaceMaterial = selectedFaceMeshes.length > 0 && activeMaterialSlotCount > 1 &&
    selectedFaceMeshes.every(mesh => activeMaterialSlotIndex < sceneDocument.getMaterialSlotLabels(mesh).length &&
      !mesh.userData?.bl3ndColdMeshRef && !mesh.userData?.evaluatedGeometry && !(mesh.userData?.modifiers || []).length &&
      !mesh.userData?.bl3ndTreeKind && !mesh.userData?.bl3ndFlowerKind);
  const hasFaceMaterialTools = editing && activeMaterialSlotCount > 1 && !sceneDocument.activeObject?.userData?.bl3ndTreeKind && !sceneDocument.activeObject?.userData?.bl3ndFlowerKind;
  const assignMaterialButton = $('#assign-material-slot-btn');
  if (assignMaterialButton) { assignMaterialButton.hidden = !hasFaceMaterialTools; assignMaterialButton.disabled = !canAssignFaceMaterial; }
  const selectMaterialButton = $('#select-material-slot-btn');
  if (selectMaterialButton) { selectMaterialButton.hidden = !hasFaceMaterialTools; selectMaterialButton.disabled = !hasFaceMaterialTools; }
  const deselectMaterialButton = $('#deselect-material-slot-btn');
  if (deselectMaterialButton) { deselectMaterialButton.hidden = !hasFaceMaterialTools; deselectMaterialButton.disabled = !hasFaceMaterialTools; }
  const mobileAssignMaterialButton = $('#mobile-assign-face-material');
  if (mobileAssignMaterialButton) mobileAssignMaterialButton.hidden = !canAssignFaceMaterial;
  const separateFacesPanelButton = $('#separate-faces-panel-btn');
  if (separateFacesPanelButton) {
    separateFacesPanelButton.disabled = !canSeparateFaces;
    separateFacesPanelButton.title = canSeparateFaces
      ? 'Separate complete selected faces from every participating Edit Mode mesh (P)'
      : 'Enter Edit Mode and select complete face geometry in Vertex, Edge or Face Select';
  }
  const mobileSeparateFacesButton = $('#mobile-separate-faces');
  if (mobileSeparateFacesButton) mobileSeparateFacesButton.hidden = !canSeparateFaces;
  $('#selection-vertex').setAttribute('aria-pressed', String(sceneDocument.selectionMode==='vertex'));
  $('#selection-edge').setAttribute('aria-pressed', String(sceneDocument.selectionMode==='edge'));
  $('#selection-face').setAttribute('aria-pressed', String(sceneDocument.selectionMode==='face'));
  viewport.updateEditOverlays(editing ? sceneDocument.getEditModeMeshes() : [], sceneDocument.activeObject, sceneDocument.selectionMode);
  const hintDesktop = $('.hint-desktop'), hintMobile = $('.hint-mobile');
  if (editing) {
    hintDesktop.textContent = 'Edit: Click topology · Separate Faces button or P · O proportional · Alt+L loop · Ctrl+Alt+L ring · Ctrl+B bevel · Ctrl+R loop cut · X delete · Numpad: views/orbit/frame/projection';
    hintMobile.textContent = 'Edit: Tap topology · Separate action or P · Prop toggles proportional G/R/S · P/O View button switches projection · Select ▾ for selection tools';
  } else {
    hintDesktop.textContent = 'Drag to orbit · Right-drag to pan · Scroll to zoom · Numpad 2/4/6/8 orbit · Numpad 5 / P-O projection · G/R/S: drag colored handles or center';
    hintMobile.textContent = 'One finger: orbit · Two fingers: pan/zoom · Multi adds/toggles objects · G/R/S: drag axis handles or center; release applies · P/O View: projection';
  }
  const stats=sceneDocument.stats(); $('#object-count').textContent=`Objects: ${stats.objects} · Selected: ${sceneDocument.selectedObjects?.size || 0}`;
  touchController?.syncObjectSelectionButton();
  $('#mesh-stats').textContent=`Verts ${stats.vertices} · Edges ${stats.edges} · Faces ${stats.faces}`;
  $$('[data-transform]').forEach(input=>{
    const mesh=sceneDocument.activeObject,kind=input.dataset.transform,axis=input.dataset.axis;
    input.value=mesh ? (kind==='rotation'?THREE.MathUtils.radToDeg(mesh.rotation[axis]):mesh[kind][axis]).toFixed(2) : '';
    input.disabled=!mesh;
  });
  const materialMesh = sceneDocument.activeObject;
  if (materialMesh !== activeMaterialObject) { activeMaterialObject = materialMesh; activeMaterialSlotIndex = 0; activeMaterialImageChannel = 'color'; }
  const materialSlotLabels = sceneDocument.getMaterialSlotLabels(materialMesh);
  if (activeMaterialSlotIndex >= materialSlotLabels.length) activeMaterialSlotIndex = 0;
  const materialSlotSelect = $('#material-slot');
  if (materialSlotSelect) {
    const materialSlotRow = $('#material-slot-row');
    if (materialSlotRow) materialSlotRow.hidden = materialSlotLabels.length <= 1;
    const signature = materialSlotLabels.join('\u0000');
    if (materialSlotSelect.dataset.signature !== signature) {
      materialSlotSelect.replaceChildren();
      materialSlotLabels.forEach((label, index) => {
        const option = document.createElement('option');
        option.value = String(index); option.textContent = label; materialSlotSelect.append(option);
      });
      materialSlotSelect.dataset.signature = signature;
    }
    materialSlotSelect.hidden = materialSlotLabels.length <= 1;
    materialSlotSelect.disabled = materialSlotLabels.length <= 1;
    if (document.activeElement !== materialSlotSelect) materialSlotSelect.value = String(activeMaterialSlotIndex);
  }
  const slotManagement = sceneDocument.getMaterialSlotManagementStatus(materialMesh);
  const slotManagementRow = $('#material-slot-management');
  if (slotManagementRow) slotManagementRow.hidden = !slotManagement.enabled;
  const addMaterialSlotButton = $('#material-slot-add');
  if (addMaterialSlotButton) addMaterialSlotButton.disabled = !slotManagement.enabled || slotManagement.slotCount >= slotManagement.maxSlots;
  const removeMaterialSlotButton = $('#material-slot-remove');
  if (removeMaterialSlotButton) removeMaterialSlotButton.disabled = !slotManagement.enabled || slotManagement.slotCount <= 1;
  const moveMaterialSlotUpButton = $('#material-slot-up');
  if (moveMaterialSlotUpButton) moveMaterialSlotUpButton.disabled = !slotManagement.enabled || activeMaterialSlotIndex <= 0;
  const moveMaterialSlotDownButton = $('#material-slot-down');
  if (moveMaterialSlotDownButton) moveMaterialSlotDownButton.disabled = !slotManagement.enabled || activeMaterialSlotIndex >= slotManagement.slotCount - 1;
  const materialSettings = sceneDocument.getMaterialSettings(materialMesh, activeMaterialSlotIndex);
  const materialCapabilities = sceneDocument.getMaterialCapabilities(materialMesh, activeMaterialSlotIndex);
  const hasMaterial = Boolean(materialSettings && materialCapabilities.color);
  const imageChannelLabels = { color: 'Base Color', normal: 'Normal', roughness: 'Roughness', metalness: 'Metallic' };
  const imageChannelLabel = imageChannelLabels[activeMaterialImageChannel] || imageChannelLabels.color;
  const imageChannelSelect = $('#material-image-channel');
  if (imageChannelSelect) {
    imageChannelSelect.disabled = !hasMaterial || !materialCapabilities.imageTexture;
    if (document.activeElement !== imageChannelSelect) imageChannelSelect.value = activeMaterialImageChannel;
  }
  const materialImage = sceneDocument.getMaterialImageTexture(materialMesh, activeMaterialSlotIndex, activeMaterialImageChannel);
  const imageImportButton = $('#material-image-import');
  const imageClearButton = $('#material-image-clear');
  if (imageImportButton) {
    imageImportButton.disabled = !hasMaterial || !materialCapabilities.imageTexture;
    imageImportButton.textContent = `Import ${imageChannelLabel} Image`;
  }
  if (imageClearButton) imageClearButton.disabled = !materialImage;
  const imageStatus = $('#material-image-status');
  if (imageStatus) imageStatus.textContent = materialImage
    ? `${imageChannelLabel} image: ${materialImage.name} · ${materialImage.width} × ${materialImage.height}`
    : materialCapabilities.imageTexture
      ? `No ${imageChannelLabel} image assigned. The generated or default map remains active.`
      : 'This mesh has no UV coordinates for image placement.';
  const materialColor = $('#material-color');
  const materialRoughness = $('#material-roughness');
  const materialMetalness = $('#material-metalness');
  const materialTextureScale = $('#material-texture-scale');
  const materialDetailStrength = $('#material-detail-strength');
  if (materialColor) {
    if (document.activeElement !== materialColor && materialSettings) materialColor.value = materialColorInputValue(materialSettings.color);
    materialColor.disabled = !hasMaterial;
  }
  if (materialRoughness) {
    if (document.activeElement !== materialRoughness && materialSettings) materialRoughness.value = String(materialSettings.roughness);
    materialRoughness.disabled = !hasMaterial || !materialCapabilities.pbr;
  }
  if (materialMetalness) {
    if (document.activeElement !== materialMetalness && materialSettings) materialMetalness.value = String(materialSettings.metalness);
    materialMetalness.disabled = !hasMaterial || !materialCapabilities.pbr;
  }
  if (materialTextureScale) {
    if (document.activeElement !== materialTextureScale && materialSettings) materialTextureScale.value = String(materialSettings.textureScale);
    materialTextureScale.disabled = !hasMaterial || !materialCapabilities.texture;
  }
  if (materialDetailStrength) {
    if (document.activeElement !== materialDetailStrength && materialSettings) materialDetailStrength.value = String(materialSettings.detailStrength);
    materialDetailStrength.disabled = !hasMaterial || !materialCapabilities.texture;
  }
  if (materialSettings && materialCapabilities.pbr) {
    $('#material-roughness-value').textContent = materialSettings.roughness.toFixed(2);
    $('#material-metalness-value').textContent = materialSettings.metalness.toFixed(2);
  } else {
    $('#material-roughness-value').textContent = '—';
    $('#material-metalness-value').textContent = '—';
  }
  $('#material-texture-scale-value').textContent = materialSettings && materialCapabilities.texture ? `${materialSettings.textureScale.toFixed(2)}×` : '—';
  $('#material-detail-strength-value').textContent = materialSettings && materialCapabilities.texture ? materialSettings.detailStrength.toFixed(2) : '—';
  const materialNote = $('#material-settings-note');
  if (materialNote) materialNote.textContent = !hasMaterial
    ? 'Select a mesh with an editable material to change its appearance.'
    : `${materialCapabilities.slots > 1 ? `${materialSlotLabels[activeMaterialSlotIndex]} · editing this slot only.` : 'Active object material.'} ${materialCapabilities.pbr ? 'Base Color, Roughness, Metalness and Detail Strength affect only this slot.' : 'This material supports Base Color only.'}${materialCapabilities.texture ? ' Texture Scale changes UV repetition across the whole object.' : ''}${materialCapabilities.imageTexture ? ' Choose Base Color, Normal, Roughness or Metallic under Image Map; imports replace only that map on this material slot.' : ''}`;
  const uvSettings = sceneDocument.getUVEditorSettings(materialMesh);
  const uvStatus = $('#uv-mapping-status');
  if (uvStatus) uvStatus.textContent = uvSettings.mapping === 'smart'
    ? `Smart unwrap · ${uvSettings.smartStats?.chartCount?.toLocaleString?.() || 'custom'} charts · ${uvSettings.smartStats?.angleThreshold ?? 45}° seam angle`
    : uvSettings.mapping === 'planar'
    ? `Planar projection · ${uvSettings.vertices.toLocaleString()} UV vertices`
    : uvSettings.mapping === 'box'
      ? `Box projection · per-face seams · ${uvSettings.vertices.toLocaleString()} UV vertices`
      : uvSettings.mapping === 'cylinder'
        ? `Cylinder projection · side strip + cap islands · ${uvSettings.vertices.toLocaleString()} UV vertices`
        : uvSettings.mapping === 'sphere'
          ? `Sphere projection · longitude/latitude seams · ${uvSettings.vertices.toLocaleString()} UV vertices`
          : uvSettings.hasUV
            ? `Generated environment UVs · ${uvSettings.vertices.toLocaleString()} UV vertices`
            : 'No UV map yet. Generate Planar, Box, Cylinder or Sphere UVs to place images on this mesh.';
  const smartUnwrapButton = $('#uv-smart-unwrap');
  const uvEditBlocked = Boolean(materialMesh?.userData?.evaluatedGeometry || modifierStack?.isPreviewing);
  if (smartUnwrapButton) {
    smartUnwrapButton.disabled = !materialMesh || uvEditBlocked || uvSettings.triangles > (capabilities.tier === 'mobile' ? 6000 : 12000) || uvSettings.pinnedTriangleCount > 0;
    smartUnwrapButton.title = uvSettings.pinnedTriangleCount > 0
      ? 'Unpin all UV islands before regenerating the complete layout.' : 'Generate a new Smart UV layout from the current mesh and seams.';
  }
  const smartAngleInput = $('#uv-smart-angle');
  if (smartAngleInput) smartAngleInput.disabled = !materialMesh || uvEditBlocked;
  const smartAngleValue = $('#uv-smart-angle-value');
  if (smartAngleValue && smartAngleInput && document.activeElement !== smartAngleInput) smartAngleValue.textContent = `${Number(smartAngleInput.value).toFixed(0)}°`;
  const uvGenerate = $('#uv-generate-planar');
  const uvGenerateBox = $('#uv-generate-box');
  const uvGenerateCylinder = $('#uv-generate-cylinder');
  const uvGenerateSphere = $('#uv-generate-sphere');
  const uvResetMapping = $('#uv-reset-mapping');
  const uvResetTransform = $('#uv-reset-transform');
  if (uvGenerate) uvGenerate.disabled = !materialMesh || uvSettings.mapping === 'planar';
  if (uvGenerateBox) uvGenerateBox.disabled = !materialMesh || uvSettings.mapping === 'box';
  if (uvGenerateCylinder) uvGenerateCylinder.disabled = !materialMesh || uvSettings.mapping === 'cylinder';
  if (uvGenerateSphere) uvGenerateSphere.disabled = !materialMesh || uvSettings.mapping === 'sphere';
  if (uvResetMapping) uvResetMapping.disabled = !materialMesh || !['planar', 'box', 'cylinder', 'sphere', 'smart'].includes(uvSettings.mapping);
  if (uvResetTransform) uvResetTransform.disabled = !uvSettings.hasUV || isDefaultUVTransform(uvSettings.transform);
  $$('[data-uv-setting]').forEach(input => {
    const key = input.dataset.uvSetting;
    const value = uvSettings.transform[key];
    if (document.activeElement !== input) input.value = String(value);
    input.disabled = !uvSettings.hasUV;
    const output = $(`#${input.id}-value`);
    if (output) output.textContent = key === 'rotation' ? `${value.toFixed(1)}°` : value.toFixed(2);
  });
  refreshUVPreview();
  refreshCursor(); refreshModifiers(); sceneExplorer?.refresh(); ui?.refreshModal(); ui?.refreshSelectionTool(); refreshNumericReadouts();
}

const radialPieMenu = new RadialPieMenu($('#pie-menu'));
const PIE_MENU_DEFINITIONS = {
  add: { title: 'ADD', entries: [
    ['Cube','add_cube',0], ['UV Sphere','add_sphere',1], ['Cylinder','add_cylinder',2],
    ['Camera','add_camera',3], ['Surface','add_surface_menu',4], ['Edit Mode','toggle_mode',5], ['3D Cursor','cursor_center',6], ['Light','add_light_menu',7]
  ] },
  'surface-types': { title: 'SURFACE', entries: [
    ['Plane','add_plane',0], ['Water','add_water',2], ['Ground','add_ground',4], ['Structure','add_structure_menu',6], ['Trees','add_tree_menu',7], ['Grass','add_grass_menu',1], ['Rocks','add_rock_menu',3], ['Flowers','add_flower_menu',5]
  ] },
  'structure-types': { title: 'STRUCTURE', entries: [
    ['Wall','add_structure_wall',0], ['Platform','add_structure_platform',2], ['Pillar','add_structure_pillar',4]
  ] },
  'tree-types': { title: 'TREES', entries: [
    ['Pine','add_tree_pine',0], ['Oak','add_tree_oak',2], ['Cluster','add_tree_cluster',4], ['Scatter','add_tree_scatter',6]
  ] },
  'grass-types': { title: 'GRASS', entries: [
    ['Tuft','add_grass_tuft',0], ['Scatter','add_grass_scatter',2]
  ] },
  'rock-types': { title: 'ROCKS', entries: [
    ['Boulder','add_rock_boulder',0], ['Slab','add_rock_slab',2], ['Pebble','add_rock_pebble',4], ['Scatter','add_rock_scatter',6]
  ] },
  'flower-types': { title: 'FLOWERS', entries: [
    ['Daisy','add_flower_daisy',0], ['Tulip','add_flower_tulip',2], ['Poppy','add_flower_poppy',4], ['Scatter','add_flower_scatter',6]
  ] },
  'light-types': { title: 'LIGHT', entries: [
    ['Point','add_light_point',0], ['Spot','add_light_spot',2], ['Area','add_light_area',4]
  ] },
  shading: { title: 'SHADING', entries: [
    ['Solid','shade_solid',0], ['Wireframe','shade_wire',2], ['Material','shade_material',4], ['Rendered','shade_render',6]
  ] },
  selection: { title: 'SELECT', entries: [
    ['Select Tools','select_tools',0],
    ['Proportional · '+(modalTransform.proportionalSettings.enabled?'ON':'OFF'),'toggle_proportional',1],
    ['Edge Loop','edge_loop',2], ['Edge Ring','edge_ring',3],
    ['Select All','select_all',4], ['Deselect','clear_selection',5], ['Invert','invert_selection',6],
    ['More Actions','selection_actions',7]
  ] },
  'selection-tools': { title: 'SELECT TOOLS', entries: [
    ['Click Select','tool_tap',0], ['Box Select','tool_box',2], ['Circle Select','tool_circle',4], ['Lasso Select','tool_lasso',6]
  ] },
  'selection-actions': { title: 'ACTIONS', entries: [
    ['Validate Mesh','validate_topology',0], ['Safe Repair','repair_topology',2],
    ['Delete Selected','delete_selected',4], ['Dissolve Selected','dissolve_selected',6]
  ] }
};

ui = {
  async undo(){if(commandBus.running || undoManager.restoring){notify('Wait for the current scene change or History restore to finish before Undo.');return;}if(modifierStack.busy){notify('Cancel or finish modifier evaluation before Undo.');return;}if(loopCutModal.active || bevelModal.active || faceOperationModal.active || modalTransform.active || viewport.modalOperationActive || sculptSession || activeSculptRemeshJob){notify('Apply or cancel the active operation before undoing.');return;}if(!undoManager.canUndo){notify('Nothing to undo.');return;} await undoManager.undo();refresh();},
  async redo(){if(commandBus.running || undoManager.restoring){notify('Wait for the current scene change or History restore to finish before Redo.');return;}if(modifierStack.busy){notify('Cancel or finish modifier evaluation before Redo.');return;}if(loopCutModal.active || bevelModal.active || faceOperationModal.active || modalTransform.active || viewport.modalOperationActive || sculptSession || activeSculptRemeshJob){notify('Apply or cancel the active operation before redoing.');return;}if(!undoManager.canRedo){notify('Nothing to redo.');return;} await undoManager.redo();refresh();},
  async jumpHistory(index){if(commandBus.running || undoManager.restoring){notify('Wait for the current scene change or History restore to finish before changing history.');return false;}if(modifierStack.busy || loopCutModal.active || bevelModal.active || faceOperationModal.active || modalTransform.active || viewport.modalOperationActive || sculptSession || activeSculptRemeshJob){notify('Apply or cancel the active operation before changing history.');return false;}const changed=await undoManager.jumpTo(index);if(changed)refresh();return changed;},
  get pieMenuOpen(){return radialPieMenu.isOpen;},
  openPie(kind, options={}){
    const definition=PIE_MENU_DEFINITIONS[kind];
    if(!definition)return false;
    const viewportRect=$('#viewport').getBoundingClientRect();
    const pointer=viewport.lastPointer;
    const wheelRadius=Math.min(168,Math.max(112,Math.min(viewportRect.width,viewportRect.height)*0.43));
    const canAnchorAtPointer=Boolean(options.gestureKey && pointer &&
      pointer.x>=viewportRect.left+wheelRadius && pointer.x<=viewportRect.right-wheelRadius &&
      pointer.y>=viewportRect.top+wheelRadius && pointer.y<=viewportRect.bottom-wheelRadius);
    const anchor=canAnchorAtPointer ? pointer : {
      x:viewportRect.left+viewportRect.width/2,
      y:viewportRect.top+viewportRect.height/2
    };
    const entries=definition.entries.map(([label,command,slot])=>({
      label:command==='toggle_proportional' ? `Proportional · ${modalTransform.proportionalSettings.enabled?'ON':'OFF'}` : label,
      command,slot,enabled:command==='toggle_proportional' && modalTransform.proportionalSettings.enabled
    }));
    radialPieMenu.open({
      kind,title:definition.title,entries,
      center:{x:anchor.x-viewportRect.left,y:anchor.y-viewportRect.top},
      screenAnchor:anchor,
      gestureKey:canAnchorAtPointer ? options.gestureKey : null
    });
    return true;
  },
  togglePie(kind,options={}){
    if(radialPieMenu.isOpen && radialPieMenu.kind===kind){radialPieMenu.close();return;}
    this.openPie(kind,options);
  },
  closePie(){radialPieMenu.close();},
  movePieSelection(direction){return radialPieMenu.moveSelection(direction);},
  activatePieSelection(){return radialPieMenu.activateSelected();},
  finishPieGesture(key){return radialPieMenu.finishGesture(key);},
  pointerCenter(){const rect=$('#viewport').getBoundingClientRect();return{x:rect.left+rect.width/2,y:rect.top+rect.height/2};},
  pointerOrigin(){return this.pointerCenter();},
  refreshSelectionTool(){
    const button=$('#selection-menu-btn'),tool=viewport.selectionTool||'tap';
    button.textContent=tool==='tap'?'Select ▾':`${tool[0].toUpperCase()+tool.slice(1)} ▾`;
    button.dataset.tool=tool;
    button.setAttribute('aria-label',`Selection tools · active: ${tool}`);
    button.setAttribute('aria-pressed',String(tool!=='tap'));
  },
  refreshModal(){
    viewport.updateTransformGuide(modalTransform.active ? modalTransform.getGuideState() : null);
    const readout=$('#modal-readout'),pad=$('#numeric-pad'),padTitle=pad.querySelector('.pad-title');
    const mobilePrecisionButton=$('#pad-transform-precision-toggle');
    const desktopPrecisionButton=$('#desktop-transform-precision-toggle');
    const mobileTargetSnapButton=$('#pad-transform-snap-target-toggle');
    const desktopTargetSnapButton=$('#desktop-transform-snap-target-toggle');
    const precisionLabel=modalTransform.precisionMode?'FINE 10% ON · F':'FINE 10% OFF · F';
    for(const button of [mobilePrecisionButton,desktopPrecisionButton]){
      button.textContent=precisionLabel;
      button.classList.toggle('is-enabled',modalTransform.precisionMode);
      button.setAttribute('aria-pressed',String(modalTransform.precisionMode));
      button.title=modalTransform.precisionMode?'Pointer-driven G/R/S sensitivity is 10%; typed numeric values remain exact.':'Enable 10% pointer-driven G/R/S sensitivity. Typed numeric values remain exact.';
    }
    mobilePrecisionButton.hidden=!modalTransform.active || !capabilities.tier.includes('Mobile');
    desktopPrecisionButton.hidden=!modalTransform.active || capabilities.tier.includes('Mobile');
    const axisButtons=pad.querySelectorAll('[data-axis]');
    const orientationButton=$('#pad-transform-orientation');
    const proportionalControls=$('#pad-proportional-controls');
    const proportionalToggle=$('#pad-proportional-toggle');
    const proportionalRadius=$('#pad-proportional-radius');
    const proportionalRadiusValue=$('#pad-proportional-radius-value');
    syncProportionalFalloffControls();
    proportionalControls.hidden=true;
    const mobileProportionalPanel=$('#mobile-proportional-panel');
    if(mobileProportionalPanel) mobileProportionalPanel.hidden=sceneDocument.mode!=='edit' || !modalTransform.proportionalSettings.enabled || modalTransform.active || viewport.modalOperationActive;
    const snapControls=$('#pad-transform-snap-controls');
    const snapButton=$('#pad-transform-snap-toggle');
    const snapSettingsButton=$('#pad-transform-snap-settings-toggle');
    const snapSettingsPanel=$('#pad-transform-snap-settings');
    const snapSettings=modalTransform.transformSnapSettings;
    const scaleTargetModeInput=$('#transform-scale-target-mode');
    if(document.activeElement!==scaleTargetModeInput) scaleTargetModeInput.value=snapSettings.scaleTargetMode || 'off';
    scaleTargetModeInput.disabled=modalTransform.active;
    const scaleTargetElementInput=$('#transform-scale-target-element');
    if(document.activeElement!==scaleTargetElementInput) scaleTargetElementInput.value=snapSettings.scaleTargetElement || 'vertex';
    scaleTargetElementInput.disabled=modalTransform.active;
    const snapEnabledInput=$('#transform-snap-enabled');
    const snapType=modalTransform.active ? modalTransform.type : 'move';
    const snapKeys=getTransformSnapSettingKeys(snapType);
    const snapStepInputs=$$('[data-snap-setting]').map(input=>[input,input.dataset.snapSetting]);
    const mobileGlobalInput=$('#pad-transform-snap-global-step');
    const mobileLocalInput=$('#pad-transform-snap-local-step');
    if(document.activeElement!==snapEnabledInput) snapEnabledInput.checked=snapSettings.enabled;
    for(const [input,key] of snapStepInputs) if(document.activeElement!==input) input.value=String(snapSettings[key]);
    if(document.activeElement!==mobileGlobalInput) mobileGlobalInput.value=String(snapSettings[snapKeys.global]);
    if(document.activeElement!==mobileLocalInput) mobileLocalInput.value=String(snapSettings[snapKeys.local]);
    const labelType=snapType==='rotate'?'ROTATION':snapType.toUpperCase();
    $('#pad-snap-global-label').textContent=`GLOBAL ${labelType}`;
    $('#pad-snap-local-label').textContent=`LOCAL ${labelType}`;
    $('#pad-snap-help').textContent=snapType==='rotate'
      ? 'Axis drags snap in degrees. Typed rotation values stay exact.'
      : snapType==='scale'
        ? 'Axis drags snap by factor steps around 1.0. Typed scale values stay exact.'
        : 'Axis drags snap in world units. Typed Move values stay exact.';
    const canMove=modalTransform.active && modalTransform.type==='move';
    const targetMode=snapSettings.targetMode || 'off';
    const gridTarget=canMove && targetMode==='grid';
    const canConfigureSnap=modalTransform.active && ['move','rotate','scale'].includes(modalTransform.type) &&
      (Boolean(modalTransform.axis) || gridTarget);
    const canShowSnapControls=canMove || canConfigureSnap;
    snapControls.hidden=!canShowSnapControls;
    snapButton.hidden=!canConfigureSnap || gridTarget;
    snapSettingsButton.hidden=!canConfigureSnap;
    snapSettingsPanel.hidden=!canConfigureSnap || !transformSnapSettingsOpen;
    const activeSnapStep=getTransformSnapStep(snapSettings,snapType,modalTransform.orientation);
    const activeSnapLabel=formatSnapStep(activeSnapStep,snapType);
    snapButton.textContent=snapSettings.enabled?`SNAP ON · ${activeSnapLabel}`:'SNAP OFF';
    snapButton.classList.toggle('is-enabled',snapSettings.enabled);
    snapButton.setAttribute('aria-pressed',String(snapSettings.enabled));
    snapButton.title=snapSettings.enabled
      ? `Pointer-driven ${snapType} on the ${modalTransform.orientation} axis snaps in ${activeSnapLabel}. Numeric input stays exact.`
      : `Snapping is off. Tap to enable axis-constrained ${snapType}.`;
    snapSettingsButton.textContent=transformSnapSettingsOpen?'HIDE STEPS ▴':'STEP SIZE ▾';
    snapSettingsButton.setAttribute('aria-expanded',String(transformSnapSettingsOpen));
    const targetLabels={off:'TARGET · OFF',vertex:'TARGET · VERTEX',edge:'TARGET · EDGE', 'edge-midpoint':'TARGET · EDGE MID', 'face-center':'TARGET · FACE CENTER',grid:'TARGET · GRID'};
    for(const button of [mobileTargetSnapButton,desktopTargetSnapButton]){
      button.hidden=!canMove || (button===desktopTargetSnapButton && capabilities.tier.includes('Mobile'));
      button.textContent=targetLabels[targetMode] || targetLabels.off;
      button.classList.toggle('is-enabled',targetMode!=='off');
      button.setAttribute('aria-pressed',String(targetMode!=='off'));
      button.title=['vertex','edge','edge-midpoint','face-center'].includes(targetMode)
        ? `${({vertex:'Vertex',edge:'Nearest point on edge','edge-midpoint':'Edge midpoint','face-center':'Face center'})[targetMode]} target snapping aligns the moving pivot to a nearby visible element during free Move drags. Tap to change target mode.`
        : targetMode==='grid'
          ? `Move snaps across the current movement plane in ${activeSnapLabel} increments. Tap to change target mode.`
          : 'Cycle Move snapping targets: Off, Vertex, Edge, Edge Midpoint, Face Center, Grid.';
    }
    const padDetail=$('#pad-detail');
    orientationButton.hidden=true;
    padDetail.hidden=true;
    const negativeKey=pad.querySelector('[data-key="-"]');
    if(faceOperationModal.active){
      negativeKey.hidden=faceOperationModal.operation!=='extrude';
      const label=faceOperationModal.operation==='extrude'?'EXTRUDE':'INSET';
      const unit=faceOperationModal.operation==='extrude'?'distance':'amount';
      readout.hidden=false;
      const offsetDetail = faceOperationModal.operation==='inset' && Number.isFinite(faceOperationModal.lastResult?.distance)
        ? ` · offset ${faceOperationModal.lastResult.distance.toFixed(3)}` : '';
      const boundaryDetail = faceOperationModal.operation==='extrude' && Number.isFinite(faceOperationModal.lastResult?.boundaryEdges)
        ? ` · ${faceOperationModal.lastResult.boundaryEdges} boundary edges` : '';
      readout.textContent=`${label} · ${faceOperationModal.seedFaceIds.length} face(s)${boundaryDetail} · ${unit} ${faceOperationModal.value.toFixed(3)}${offsetDetail} · drag up/down or arrows · Enter apply / Esc cancel`;
      pad.hidden=!capabilities.tier.includes('Mobile');
      pad.classList.remove('loop-cut-mode','bevel-mode');
      pad.classList.add('face-operation-mode');
      padTitle.textContent=faceOperationModal.operation==='extrude'?'EXTRUDE DISTANCE · ±100':'INSET AMOUNT · 0.005–0.9';
      axisButtons.forEach(button=>button.hidden=true);
      $('#pad-value').textContent=faceOperationModal.numeric || faceOperationModal.value.toFixed(3);
      $('#pad-count-row').hidden=true;
      $('#pad-bevel-segments-row').hidden=true;
      $('#pad-bevel-profile-row').hidden=true;
      $('#pad-bevel-height-row').hidden=true;
      $('#pad-bevel-dimension-toggle').hidden=true;
      $('#pad-bevel-face-target-row').hidden=true;
      $('#pad-bevel-mode-toggle').hidden=true;
      return;
    }
    if(bevelModal.active){
      negativeKey.hidden=true;
      const faceRegion = bevelModal.mode === 'face-region';
      const vertexBevel = bevelModal.mode === 'vertex';
      readout.hidden=false;
      const individualFace = faceRegion && bevelModal.faceBevelMode === 'individual';
      const curvedSurface = faceRegion && bevelModal.faceBevelMode === 'curved-region';
      const multiRegion = faceRegion && bevelModal.faceBevelMode === 'multi-region';
      const activeFaceId = individualFace ? bevelModal.seedFaceIds[bevelModal.activeFaceIndex] : null;
      const activeFaceResult = individualFace
        ? bevelModal.lastResult?.perFace?.find(item => item.faceId === activeFaceId)
        : bevelModal.lastResult;
      const meshSummary = bevelModal.meshes.length > 1 ? ` · ${bevelModal.meshes.length} meshes` : '';
      readout.textContent=faceRegion
        ? `FACE BEVEL${meshSummary} · ${bevelModal.meshes.length > 1 ? 'SHARED SETTINGS' : individualFace ? `INDIVIDUAL ${bevelModal.activeFaceIndex + 1}/${bevelModal.seedFaceIds.length}` : curvedSurface ? 'CONTINUOUS SURFACE' : multiRegion ? `MULTI-REGION ${bevelModal.lastResult?.regionCount || 0}` : 'CONNECTED REGION'} · ${bevelModal.lastResult?.selectedFaces || bevelModal.seedFaceIds.length} face(s) · ${bevelModal.segments} segment(s) · Profile ${bevelModal.profile.toFixed(2)} · Width ${activeFaceResult?.width?.toFixed(3) || '—'} · Height ${activeFaceResult?.height?.toFixed(3) || '—'} · Drag / arrows / type: ${bevelModal.activeDimension} · H switches${bevelModal.meshes.length > 1 ? '' : ' · I changes mode'}${individualFace && bevelModal.meshes.length === 1 ? ' · PageUp/PageDown changes face' : ''} · Enter apply / Esc cancel`
        : vertexBevel
          ? `VERTEX BEVEL${meshSummary} · ${bevelModal.lastResult?.bevelCount || bevelModal.seedVertexIds.length} corner(s) · Closed fan valence ${bevelModal.lastResult?.maxFanValence || '—'} · Amount ${bevelModal.amount.toFixed(2)} · Width ${bevelModal.lastResult?.width?.toFixed(3) || '—'} · Drag / arrows / type amount · Enter apply / Esc cancel`
        : `BEVEL${meshSummary}${bevelModal.chainSummary()} · ${bevelModal.lastResult?.bevelCount || bevelModal.seedEdgeIds.length} edge(s) · ${bevelModal.segments} segment(s) · Profile ${bevelModal.profile.toFixed(2)} · Amount ${bevelModal.amount.toFixed(2)} · Drag / arrows: width · +/-: segments · [ ]: profile · Enter apply / Esc cancel`;
      pad.hidden=!capabilities.tier.includes('Mobile');
      pad.classList.remove('loop-cut-mode','bevel-mode');
      pad.classList.add('bevel-mode');
      padTitle.textContent=faceRegion?`FACE BEVEL ${bevelModal.activeDimension.toUpperCase()} · 0.01–0.95`:vertexBevel?'VERTEX BEVEL AMOUNT · 0.01–0.95':'BEVEL WIDTH · 0.01–0.95';
      axisButtons.forEach(button=>button.hidden=true);
      $('#pad-value').textContent=bevelModal.numeric || (faceRegion && bevelModal.activeDimension==='height' ? bevelModal.heightAmount : bevelModal.amount).toFixed(2);
      $('#pad-count-row').hidden=true;
      $('#pad-bevel-segments-row').hidden=vertexBevel;
      $('#pad-bevel-profile-row').hidden=vertexBevel;
      $('#pad-bevel-height-row').hidden=!faceRegion;
      $('#pad-bevel-dimension-toggle').hidden=!faceRegion;
      $('#pad-bevel-height').textContent=bevelModal.heightAmount.toFixed(2);
      $('#pad-bevel-dimension-toggle').textContent=`EDIT ${bevelModal.activeDimension==='width'?'HEIGHT':'WIDTH'}`;
      $('#pad-bevel-face-target-row').hidden=!individualFace || bevelModal.seedFaceIds.length < 2 || bevelModal.meshes.length > 1;
      $('#pad-bevel-face-index').textContent=String(bevelModal.activeFaceIndex + 1);
      $('#pad-bevel-face-count').textContent=String(bevelModal.seedFaceIds.length);
      const hasMultiRegionAlternative = bevelModal.hasMultiRegionCandidate();
      const hasSharedAlternative = bevelModal.hasContinuousCurvedRegionCandidate() || bevelModal.hasPlanarRegionCandidate() || hasMultiRegionAlternative;
      $('#pad-bevel-mode-toggle').hidden=!faceRegion || bevelModal.meshes.length > 1 || bevelModal.seedFaceIds.length < 2 || (individualFace && !hasSharedAlternative);
      $('#pad-bevel-mode-toggle').textContent=individualFace
        ? (bevelModal.hasContinuousCurvedRegionCandidate()?'CONTINUOUS SURFACE':hasMultiRegionAlternative?'MULTI-REGION':'USE REGION MODE')
        : 'INDIVIDUAL FACES';
      $('#pad-bevel-segments').textContent=String(bevelModal.segments);
      $('#pad-bevel-profile').textContent=bevelModal.profile.toFixed(2);
      return;
    }
    if(loopCutModal.active){
      negativeKey.hidden=true;
      readout.hidden=false;
      readout.textContent=`LOOP CUT${loopCutModal.loopSummary()} · ${loopCutModal.cuts} cut(s) · Offset ${loopCutModal.offset.toFixed(2)} · Wheel / +/- count · Enter apply / Esc cancel`;
      pad.hidden=!capabilities.tier.includes('Mobile');
      pad.classList.remove('bevel-mode');
      pad.classList.add('loop-cut-mode');
      padTitle.textContent='CUT OFFSET · TYPE 0–1';
      axisButtons.forEach(button=>button.hidden=true);
      $('#pad-value').textContent=loopCutModal.numeric || loopCutModal.offset.toFixed(2);
      $('#pad-count-row').hidden=false;
      $('#pad-cuts').textContent=String(loopCutModal.cuts);
      $('#pad-bevel-segments-row').hidden=true;
      $('#pad-bevel-profile-row').hidden=true;
      $('#pad-bevel-height-row').hidden=true;
      $('#pad-bevel-dimension-toggle').hidden=true;
      $('#pad-bevel-face-target-row').hidden=true;
      $('#pad-bevel-mode-toggle').hidden=true;
      return;
    }
    pad.classList.remove('loop-cut-mode','bevel-mode','face-operation-mode');
    $('#pad-count-row').hidden=true;
    $('#pad-bevel-segments-row').hidden=true;
    $('#pad-bevel-profile-row').hidden=true;
    $('#pad-bevel-height-row').hidden=true;
    $('#pad-bevel-dimension-toggle').hidden=true;
    $('#pad-bevel-face-target-row').hidden=true;
    $('#pad-bevel-mode-toggle').hidden=true;
    padTitle.textContent='TRANSFORM VALUE';
    axisButtons.forEach(button=>button.hidden=false);
    negativeKey.hidden=false;
    if(!modalTransform.active){readout.hidden=true;pad.hidden=true;snapControls.hidden=true;snapSettingsPanel.hidden=true;transformSnapSettingsOpen=false;return;}
    const axis=modalTransform.axis?` · ${modalTransform.orientation.toUpperCase()} ${modalTransform.axis.toUpperCase()} axis`:modalTransform.planeNormal?` · ${modalTransform.orientation.toUpperCase()} ${modalTransform.planeNormal.toUpperCase()} plane`:` · ${modalTransform.orientation.toUpperCase()} orientation`;
    const proportionalReadout = sceneDocument.mode === 'edit' && modalTransform.proportionalSettings.enabled
      ? ` · PROP ${modalTransform.proportionalSettings.falloff.toUpperCase()} r ${modalTransform.proportionalSettings.radius.toFixed(2)} · ${modalTransform.proportionalInfluencedCount} influenced`
      : '';
    const precisionReadout = modalTransform.finePrecisionEnabled
      ? modalTransform.pointerPrecisionModifier && !modalTransform.precisionMode ? ' · SHIFT FINE 10%' : ' · FINE 10%'
      : '';
    let moveReadout=null;
    let transformPadValue='0';
    if(modalTransform.type==='move'){
      const numeric=modalTransform.numeric.trim()!=='' && Number.isFinite(Number(modalTransform.numeric));
      const previewDelta=modalTransform.getMoveWorldDelta(numeric);
      const startPosition=sceneDocument.mode==='edit'
        ? modalTransform.worldPivot.toArray()
        : modalTransform.original?.worldPosition?.toArray() || [0,0,0];
      const previewTarget=sceneDocument.mode==='edit'
        ? startPosition.map((value,index)=>value+previewDelta.getComponent(index))
        : modalTransform.object?.getWorldPosition(new THREE.Vector3()).toArray()
          || startPosition.map((value,index)=>value+previewDelta.getComponent(index));
      const liveDelta=previewTarget.map((value,index)=>value-startPosition[index]);
      moveReadout=buildMoveReadout({
        delta:liveDelta,
        startPosition,
        axisVector:modalTransform.axis ? modalTransform.axisVector(modalTransform.axis).toArray() : null,
        targetLabel:sceneDocument.mode==='edit'?'PIVOT':'TO'
      });
      const positionKind=sceneDocument.mode==='edit'?'PIVOT':'WORLD';
      const primaryPosition=moveReadout.positionAxis ? `${moveReadout.positionAxis} ${moveReadout.positionValue}` : null;
      const primaryLabel=primaryPosition ? `${positionKind} ${primaryPosition}` : `DIST ${moveReadout.value}`;
      const snapFeedback=modalTransform.axis && snapSettings.targetMode!=='grid'
        ? numeric ? (snapSettings.enabled?' · EXACT INPUT (SNAP BYPASSED)':' · EXACT INPUT')
          : snapSettings.enabled ? ` · SNAP ${formatSnapStep(activeSnapStep)}` : ' · SNAP OFF'
        : '';
      const targetSnapFeedback=modalTransform.activeTargetSnap
        ? modalTransform.activeTargetSnap.kind==='grid'
          ? ` · GRID ${activeSnapLabel}`
          : ` · ${{vertex:'VERTEX',edge:'EDGE','edge-midpoint':'EDGE MIDPOINT','face-center':'FACE CENTER'}[modalTransform.activeTargetSnap.kind] || modalTransform.activeTargetSnap.kind.toUpperCase()}${modalTransform.activeTargetSnap.object?.name ? ` · ${modalTransform.activeTargetSnap.object.name}` : ''} #${Number(modalTransform.activeTargetSnap.elementId)+1}`
        : ['vertex','edge','edge-midpoint','face-center'].includes(snapSettings.targetMode)
          ? ` · ${snapSettings.targetMode.toUpperCase()} TARGET${modalTransform.axis || modalTransform.planeNormal ? ' · FREE MOVE ONLY' : ''}`
          : snapSettings.targetMode==='grid' ? ` · GRID ${activeSnapLabel}` : '';
      readout.textContent=`MOVE${axis} · ${numeric?`VALUE ${modalTransform.numeric}`:primaryLabel}${snapFeedback}${targetSnapFeedback}${precisionReadout}${proportionalReadout} · ${moveReadout.targetText} · Enter apply / Esc cancel`;
      padTitle.textContent=!numeric && primaryPosition
        ? `${positionKind} ${moveReadout.positionAxis} POSITION`
        : numeric ? 'MOVE INPUT · WORLD UNITS' : 'MOVE DISTANCE · WORLD UNITS';
      transformPadValue=modalTransform.numeric || moveReadout.positionValue || moveReadout.value || '0';
      padDetail.hidden=false;
      const [dx,dy,dz]=moveReadout.delta;
      const [tx,ty,tz]=moveReadout.target;
      const signed=(value)=>`${value< -0.0005?'−':'+'}${Math.abs(value)<0.0005?'0.000':Math.abs(value).toFixed(3)}`;
      $('#pad-delta-x').textContent=`X ${signed(dx)}`;
      $('#pad-delta-y').textContent=`Y ${signed(dy)}`;
      $('#pad-delta-z').textContent=`Z ${signed(dz)}`;
      $('#pad-target-label').textContent=sceneDocument.mode==='edit'?'PIVOT':'TO';
      $('#pad-target-x').textContent=`X ${signed(tx)}`;
      $('#pad-target-y').textContent=`Y ${signed(ty)}`;
      $('#pad-target-z').textContent=`Z ${signed(tz)}`;
    }else{
      const numeric=modalTransform.numeric.trim()!=='' && Number.isFinite(Number(modalTransform.numeric));
      const snapFeedback=modalTransform.axis
        ? numeric ? (snapSettings.enabled?' · EXACT INPUT (SNAP BYPASSED)':' · EXACT INPUT')
          : snapSettings.enabled ? ` · SNAP ${activeSnapLabel}` : ' · SNAP OFF'
        : '';
      if(modalTransform.type==='rotate'){
        const angle=modalTransform.rotationPointerDegrees();
        transformPadValue=modalTransform.numeric || (angle===null?'TRACKBALL':`${angle.toFixed(2)}°`);
        const angleReadout=modalTransform.numeric ? `VALUE ${modalTransform.numeric}` : angle===null ? 'TRACKBALL' : `ANGLE ${angle.toFixed(2)}°`;
        readout.textContent=`ROTATE${axis} · ${angleReadout}${snapFeedback}${precisionReadout}${proportionalReadout} · F fine · , Global/Local · Enter apply / Esc cancel`;
        padTitle.textContent='ROTATION · DEGREES';
      }else{
        const factor=modalTransform.scaleFactor(numeric);
        transformPadValue=modalTransform.numeric || `${factor.toFixed(3)}×`;
        const scaleTargetFeedback=modalTransform.activeScaleTargetMode!=='off'
          ? numeric ? ' · EXACT INPUT (TARGET BYPASSED)'
            : modalTransform.activeTargetSnap
              ? ` · TARGET VERTEX #${Number(modalTransform.activeTargetSnap.elementId)+1} · DISTANCE MATCH`
              : ' · MOVE TO VISIBLE TARGET VERTEX'
          : '';
        readout.textContent=`SCALE${axis} · ${numeric?`VALUE ${modalTransform.numeric}`:`FACTOR ${factor.toFixed(3)}×`}${snapFeedback}${scaleTargetFeedback}${precisionReadout}${proportionalReadout} · F fine · , Global/Local · Enter apply / Esc cancel`;
        padTitle.textContent=modalTransform.activeScaleTargetMode!=='off'?'SCALE TO TARGET DISTANCE':'SCALE FACTOR';
      }
    }
    pad.hidden=!capabilities.tier.includes('Mobile');
    proportionalControls.hidden=!capabilities.tier.includes('Mobile') || sceneDocument.mode!=='edit';
    proportionalToggle.textContent=modalTransform.proportionalSettings.enabled?'PROPORTIONAL · ON':'PROPORTIONAL · OFF';
    proportionalToggle.classList.toggle('is-enabled',modalTransform.proportionalSettings.enabled);
    proportionalToggle.setAttribute('aria-pressed',String(modalTransform.proportionalSettings.enabled));
    proportionalRadius.hidden=!modalTransform.proportionalSettings.enabled;
    proportionalRadius.value=String(Math.min(25,Math.max(0.1,modalTransform.proportionalSettings.radius)));
    proportionalRadiusValue.textContent=modalTransform.proportionalSettings.radius.toFixed(2);
    orientationButton.hidden=false; orientationButton.textContent=`${modalTransform.orientation.toUpperCase()} AXES · SWITCH TO ${modalTransform.orientation==='global'?'LOCAL':'GLOBAL'}`; orientationButton.setAttribute('aria-label',`Current orientation: ${modalTransform.orientation}. Switch to ${modalTransform.orientation==='global'?'Local':'Global'}.`); orientationButton.setAttribute('aria-pressed',String(modalTransform.orientation==='local')); $('#pad-value').textContent=transformPadValue;
  }
};
loadingProgress(73, 'Building the workspace panels and editing controls…');

// Header, panels, tools and mobile quick actions all route into the command bus.
$('#undo-btn').addEventListener('click',()=>ui.undo()); $('#redo-btn').addEventListener('click',()=>ui.redo());
$('#history-list').addEventListener('click', event => {
  const row = event.target.closest('button[data-history-index]');
  if (!row || row.disabled) return;
  const index = Number(row.dataset.historyIndex);
  if (Number.isInteger(index)) ui.jumpHistory(index);
});
$('#reset-workspace-panel-btn').addEventListener('click',()=>$('#reset-workspace-btn').click());
$('#clear-saved-work-btn').addEventListener('click',async()=>{
  if(undoManager.restoring || modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive){
    notify('Wait for History to finish or apply/cancel the current operation before clearing saved work.','error');
    return;
  }
  const accepted=window.confirm('Clear saved work and start a new scene?\n\nThis deletes the current scene from this browser, clears its local recovery copy and removes its Undo/Redo history. A fresh cube will be created. Downloaded GLB exports are not affected.');
  if(!accepted)return;
  sceneAutosaveEnabled=false;
  sceneAutosave.cancel();
  try{
    await sceneAutosave.clear();
    await undoManager.clear();
    await sceneDocument.restore({version:1,cursor:[0,0,0],mode:'object',pivot:'median',selectionMode:'face',nameCounter:1,activeIndex:-1,selectedIndices:[],objects:[]});
    const starter=sceneDocument.addPrimitive('cube');
    starter.position.set(0,0,0);
    touchController?.setAddSelectionEnabled(false,{notify:false});
    touchController?.objectSelectionAddMode.reset();
    touchController?.syncObjectSelectionButton();
    sceneExplorer?.resetView();
    setActiveTransformTool('select');
    viewport.selectionTool='tap';
    viewport.resetDefaultView(sceneDocument.objects);
    refresh();
    sceneAutosaveEnabled=true;
    scheduleSceneAutosave();
    notify('Saved work cleared. A fresh scene is ready; your downloaded exports were kept.','success');
  }catch(error){
    sceneAutosaveEnabled=true;
    scheduleSceneAutosave();
    notify(`Could not clear saved work: ${error?.message||String(error)}`,'error');
  }
});
$('#reset-workspace-btn').addEventListener('click',async()=>{
  if(undoManager.restoring || modifierStack.busy || modalTransform.active || loopCutModal.active || bevelModal.active || faceOperationModal.active || viewport.modalOperationActive){
    notify('Wait for History to finish or apply/cancel the current operation before resetting the workspace.','error');
    return;
  }
  const accepted=window.confirm('Reset Bl3nd to its default workspace?\n\nThis restores the default view, panel, tool and editing preferences. Your current scene and model are kept.');
  if(!accepted)return;
  ui.closePie();
  transformSnapSettingsOpen=false;
  modalTransform.orientation='global';
  touchController?.setAddSelectionEnabled(false,{notify:false});
  touchController?.objectSelectionAddMode.reset();
  touchController?.syncObjectSelectionButton();
  await run('transform.snap_settings',{settings:normalizeTransformSnapSettings({})});
  await run('transform.proportional_settings',{settings:normalizeProportionalSettings({})});
  await run('mode.set',{mode:'object'});
  if(sceneDocument.activeObject) sceneDocument.setActive(sceneDocument.activeObject);
  await run('mesh.selection_mode',{mode:'face'});
  await run('mesh.clear_selection');
  await run('cursor.set',{point:[0,0,0]});
  await run('pivot.set',{pivot:'median'});
  await run('transform.tool.select',{tool:'select'});
  await run('shading.set',{mode:'solid'});
  viewport.selectionTool='tap';
  sceneExplorer?.resetView();
  const listTab=$('[data-panel="explorer"]');
  listTab?.click();
  $('.properties-panel')?.classList.remove('mobile-open');
  viewport.resetDefaultView(sceneDocument.objects);
  refresh();
  notify('Default workspace restored. Your scene and model were kept.');
});
syncTransformToolButtons();
syncSculptRemeshUI();
$('#object-mode-btn').addEventListener('click',()=>run('mode.set',{mode:'object'}));
$('#edit-mode-btn').addEventListener('click',()=>run('mode.set',{mode:'edit'}));
$('#sculpt-mode-btn').addEventListener('click',()=>setSculptMode(!sculptModeEnabled));
$('#mobile-sculpt-mode').addEventListener('click',()=>setSculptMode(!sculptModeEnabled));
$('#sculpt-enable-btn').addEventListener('click',()=>setSculptMode(!sculptModeEnabled));
$('#sculpt-stroke-cancel').addEventListener('click', cancelSculptOperation);
$('#mobile-sculpt-cancel').addEventListener('click', cancelSculptOperation);
$$('[data-sculpt-brush]').forEach(button=>button.addEventListener('click',()=>{
  cancelSculptStroke();
  sculptSettings=normalizeSculptSettings({brush:button.dataset.sculptBrush},sculptSettings);
  syncSculptUI();
  status(`Sculpt brush · ${sculptBrushLabel()}`);
}));
$$('[data-sculpt-symmetry]').forEach(button=>button.addEventListener('click',()=>{
  cancelSculptStroke();
  const axis=button.dataset.sculptSymmetry;
  if(!['x','y','z'].includes(axis))return;
  sculptSettings=normalizeSculptSettings({symmetry:{...sculptSettings.symmetry,[axis]:!sculptSettings.symmetry[axis]}},sculptSettings);
  syncSculptUI();
  const enabledAxes=['x','y','z'].filter(key=>sculptSettings.symmetry[key]).map(key=>key.toUpperCase());
  status(enabledAxes.length?`Sculpt symmetry · ${enabledAxes.join(' + ')}`:'Sculpt symmetry off');
}));
$('#sculpt-radius').addEventListener('input',event=>{
  sculptSettings=normalizeSculptSettings({radius:event.target.value},sculptSettings);
  syncSculptUI();
});
$('#sculpt-strength').addEventListener('input',event=>{
  sculptSettings=normalizeSculptSettings({strength:event.target.value},sculptSettings);
  syncSculptUI();
});
$('#sculpt-voxel-resolution').addEventListener('input', event => {
  $('#sculpt-voxel-resolution-value').textContent = event.target.value;
});
$('#sculpt-dynamic-topology').addEventListener('change', event => {
  if (activeSculptRemeshJob) { event.target.checked = false; return; }
  status(event.target.checked
    ? 'Localized Detail ON · only nearby oversized edges are split after each released stroke'
    : 'Localized Detail OFF · brush strokes keep the current topology');
});
$('#sculpt-voxel-remesh').addEventListener('click', () => {
  const mesh = sceneDocument.activeObject;
  void run('sculpt.voxel_remesh', { mesh, resolution: Number($('#sculpt-voxel-resolution').value) });
});
$('#sculpt-voxel-remesh-cancel').addEventListener('click', () => cancelSculptRemesh());
$('#save-btn').addEventListener('click',async()=>{if(modifierStack.busy){notify('Cancel or finish modifier evaluation before Export.');return;}if(modifierStack.isPreviewing){modifierStack.restoreStagePreview();refreshModifiers();}try{await modelIO.exportFile('glb');}catch(e){notify(e.message,'error');}});
$('#open-btn').addEventListener('click',()=>{if(modifierStack.busy){notify('Cancel or finish modifier evaluation before Import.');return;}$('#file-input').click();});
$('#file-input').addEventListener('change',async event=>{const file=event.target.files?.[0];if(!file)return;if(modifierStack.busy){notify('Cancel or finish modifier evaluation before Import.');event.target.value='';return;}try{await run('model.import',{file});}catch(e){notify(e.message,'error');}finally{event.target.value='';}});
$('#add-menu-btn').addEventListener('click',()=>ui.togglePie('add'));
$('#mobile-add').addEventListener('click',()=>ui.togglePie('add'));
$('#mobile-proportional').addEventListener('click',()=>run('transform.proportional_toggle'));
$('#mobile-proportional-radius').addEventListener('input',event=>{
  const radius=Number(event.target.value);
  $('#mobile-proportional-radius-value').textContent=radius.toFixed(2);
  run('transform.proportional_settings',{settings:{radius}});
});
$('#mobile-edit').addEventListener('click',()=>run('mode.toggle_edit'));
$('#mobile-more').addEventListener('click',()=>{
  const panel=$('.properties-panel');
  if(panel.classList.contains('mobile-open')){panel.classList.remove('mobile-open');return;}
  openMobilePropertiesTab(sculptModeEnabled ? 'sculpt' : 'explorer');
});
$$('[data-transform-tool]').forEach(button=>button.addEventListener('click',async()=>{
  const tool=getTransformToolFromDataset(button.dataset);
  if(!tool || !await run('transform.tool.select',{tool}))return;
  if(['move','rotate','scale'].includes(tool))await run('transform.modal_start',{type:tool,pointer:ui.pointerOrigin()});
}));
$('#extrude-btn').addEventListener('click',()=>run('mesh.extrude_region')); $('#extrude-panel-btn').addEventListener('click',()=>run('mesh.extrude_region')); $('#mobile-extrude').addEventListener('click',()=>run('mesh.extrude_region'));
$('#inset-btn').addEventListener('click',()=>run('mesh.inset')); $('#inset-panel-btn').addEventListener('click',()=>run('mesh.inset'));
$('#separate-faces-panel-btn').addEventListener('click',()=>run('mesh.separate_faces'));
$('#mobile-separate-faces').addEventListener('click',()=>run('mesh.separate_faces'));
$('#delete-btn').addEventListener('click',()=>sceneDocument.mode==='edit'?run('mesh.delete'):run('object.delete'));
$('#delete-panel-btn').addEventListener('click',()=>run('mesh.delete')); $('#subdivide-btn').addEventListener('click',()=>run('mesh.subdivide'));
$('#selection-vertex').addEventListener('click',()=>run('mesh.selection_mode',{mode:'vertex'}));
$('#selection-edge').addEventListener('click',()=>run('mesh.selection_mode',{mode:'edge'}));
$('#selection-face').addEventListener('click',()=>run('mesh.selection_mode',{mode:'face'}));
$('#select-all-btn').addEventListener('click',()=>run('mesh.select_all'));
$('#deselect-btn').addEventListener('click',()=>run('mesh.clear_selection'));
$('#selection-menu-btn').addEventListener('click',()=>ui.togglePie('selection'));
$('#dissolve-panel-btn').addEventListener('click',()=>run('mesh.dissolve'));
$('#merge-by-distance-btn').addEventListener('click',()=>run('mesh.merge_by_distance'));
$('#mobile-merge-by-distance').addEventListener('click',()=>run('mesh.merge_by_distance'));
$('#assign-material-slot-btn').addEventListener('click',()=>run('mesh.assign_material_slot'));
$('#mobile-assign-face-material').addEventListener('click',()=>run('mesh.assign_material_slot'));
$('#select-material-slot-btn').addEventListener('click',()=>run('mesh.select_material_slot'));
$('#deselect-material-slot-btn').addEventListener('click',()=>run('mesh.deselect_material_slot'));
$('#bevel-panel-btn').addEventListener('click',()=>run('mesh.bevel'));
$('#validate-topology-btn').addEventListener('click',()=>run('mesh.validate_topology'));
$('#topology-diagnostics-close-btn').addEventListener('click',()=>{ $('#topology-diagnostics-panel').hidden = true; });
$('#repair-topology-btn').addEventListener('click',()=>run('mesh.repair_topology')); $('#loop-cut-btn').addEventListener('click',()=>run('mesh.loop_cut'));
$('#frame-btn').addEventListener('click',()=>run('view.frame'));
$('#local-view-btn').addEventListener('click',()=>run('view.local_view.toggle'));
$('#proportional-editing-enabled').addEventListener('change',event=>run('transform.proportional_settings',{settings:{enabled:event.target.checked}}));
$('#proportional-editing-radius').addEventListener('input',event=>{
  const radius=Number(event.target.value);$('#proportional-editing-radius-value').textContent=radius.toFixed(2);
  run('transform.proportional_settings',{settings:{radius}});
});
$('#pad-proportional-radius').addEventListener('input',event=>{
  const radius=Number(event.target.value);$('#pad-proportional-radius-value').textContent=radius.toFixed(2);
  run('transform.proportional_settings',{settings:{radius}});
});
$$('[data-proportional-falloff]').forEach(select=>select.addEventListener('change',event=>{
  run('transform.proportional_settings',{settings:{falloff:event.target.value}});
}));
$('#pivot-select').addEventListener('change',event=>run('pivot.set',{pivot:event.target.value}));
$('#cursor-to-selected').addEventListener('click',()=>run('cursor.to_selection'));
$('#cursor-snap-toggle').addEventListener('click',()=>run('cursor.snap_mode.toggle'));
$('#surface-align-rotation-toggle').addEventListener('click',()=>run('object.surface_align_mode.toggle'));
$('#origin-to-geometry').addEventListener('click',()=>run('object.set_origin',{mode:'geometry'}));
$('#origin-to-cursor').addEventListener('click',()=>run('object.set_origin',{mode:'cursor'}));
$('#camera-view').addEventListener('click', () => run('view.camera'));
$('#camera-exit-view').addEventListener('click', () => run('view.camera.exit'));
$('#camera-delete').addEventListener('click', async () => {
  const camera = sceneDocument.activeCamera;
  if (!camera) return;
  let accepted = true;
  try { accepted = typeof globalThis.confirm !== 'function' || globalThis.confirm(`Delete scene camera “${camera.name}”?`); }
  catch { accepted = false; }
  if (accepted) await run('scene.camera.remove', { camera });
});
$('#render-output-create').addEventListener('click', async () => {
  pauseAnimationPlayback();
  const camera = sceneDocument.activeCamera;
  if (!camera) { notify('Add or select a scene camera before rendering.', 'error'); return; }
  if (sceneDocument.mode !== 'object') { notify('Return to Object Mode before rendering.', 'error'); return; }
  const output = resolveRenderOutputPreset(renderOutputSelect?.value, capabilities.tier);
  if (!output.ok) { notify(output.reason, 'error'); return; }
  const button = $('#render-output-create');
  const statusLine = $('#render-output-status');
  if (button) button.disabled = true;
  if (renderOutputSelect) renderOutputSelect.disabled = true;
  if (statusLine) statusLine.textContent = `Rendering ${output.width} × ${output.height} from ${camera.name || 'Camera'}…`;
  try {
    const renderPromise = viewport.renderStill(camera, output);
    refreshAnimationTimelineUI();
    const blob = await renderPromise;
    const url = URL.createObjectURL(blob);
    const download = document.createElement('a');
    download.href = url;
    download.download = buildRenderOutputFilename(camera.name);
    download.hidden = true;
    document.body.append(download);
    download.click();
    download.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    if (statusLine) statusLine.textContent = `PNG ready · ${output.width} × ${output.height} · ${Math.max(1, Math.round(blob.size / 1024))} KB`;
    notify(`Camera render exported · ${output.width} × ${output.height} PNG.`, 'success');
  } catch (error) {
    const message = error?.message || 'The camera render could not be created.';
    if (statusLine) statusLine.textContent = `Render failed · ${message}`;
    notify(message, 'error');
  } finally {
    refresh();
  }
});
$('#animation-first-frame').addEventListener('click', () => setAnimationFrame(sceneDocument.getAnimationSettings().startFrame));
$('#animation-previous-frame').addEventListener('click', () => setAnimationFrame(Math.round(animationCurrentFrame) - 1));
$('#animation-next-frame').addEventListener('click', () => setAnimationFrame(Math.round(animationCurrentFrame) + 1));
$('#animation-last-frame').addEventListener('click', () => setAnimationFrame(sceneDocument.getAnimationSettings().endFrame));
$('#animation-play-toggle').addEventListener('click', () => animationPlaybackActive ? pauseAnimationPlayback() : startAnimationPlayback());
$('#animation-frame').addEventListener('input', event => {
  if (animationPlaybackActive) pauseAnimationPlayback();
  setAnimationFrame(Number(event.target.value));
});
$('#animation-fps').addEventListener('change', event => run('animation.settings.set', { settings: { fps: Number(event.target.value) } }));
$('#animation-end-frame').addEventListener('change', event => run('animation.settings.set', { settings: { endFrame: Number(event.target.value) } }));
$('#animation-auto-key').addEventListener('change', event => run('animation.settings.set', { settings: { autoKey: event.target.checked } }));
$('#animation-keyframe-insert').addEventListener('click', () => run('animation.keyframe.insert'));
$('#animation-keyframe-remove').addEventListener('click', () => run('animation.keyframe.remove'));
$('#animation-motion-path-calculate').addEventListener('click', () => calculateAnimationMotionPaths());
$('#animation-motion-path-clear').addEventListener('click', () => clearAnimationMotionPaths());
$('#animation-bake-transform').addEventListener('click', () => {
  const targets = sceneDocument.getSelectedAnimationTargets();
  if (!targets.length) return;
  void run('animation.bake.transform', { objects: targets, sampleStep: Number($('#animation-bake-step')?.value ?? 4) });
});
$('#animation-bake-material').addEventListener('click', () => {
  const targets = sceneDocument.getSelectedAnimationTargets().filter(object => sceneDocument.objects.includes(object));
  if (!targets.length) return;
  void run('animation.bake.material', { objects: targets, slotIndex: activeMaterialSlotIndex, sampleStep: Number($('#animation-bake-step')?.value ?? 4) });
});
$('#animation-export-animated').addEventListener('click', async () => {
  if (modifierStack.busy || viewport.renderCaptureActive || modalTransform.active || viewport.modalOperationActive || animationPlaybackActive) {
    notify('Finish playback, rendering, modifier evaluation or the active tool before exporting animation.');
    return;
  }
  if (modifierStack.isPreviewing) { modifierStack.restoreStagePreview(); refreshModifiers(); }
  const button = $('#animation-export-animated');
  const format = $('#animation-export-format')?.value === 'gltf' ? 'gltf' : 'glb';
  const status = $('#animation-export-status');
  if (button) button.disabled = true;
  const formatControl = $('#animation-export-format');
  const sampleControl = $('#animation-bake-step');
  if (formatControl) formatControl.disabled = true;
  if (sampleControl) sampleControl.disabled = true;
  if (status) status.textContent = `Sampling scene animation for ${format.toUpperCase()} export…`;
  try {
    const result = await modelIO.exportAnimatedFile({ format, sampleStep: Number($('#animation-bake-step')?.value ?? 4) });
    if (status) status.textContent = `${result.filename} exported · ${result.frameCount} samples · ${result.transformTargets} Transform targets · ${result.materialChannels} Material channels${result.thinned ? ' · optional samples reduced to stay within the 120-frame limit' : ''}.`;
  } catch (error) {
    if (status) status.textContent = error?.message || 'Animated model export failed.';
    notify(error?.message || 'Animated model export failed.', 'error');
  } finally {
    refreshAnimationTimelineUI();
  }
});
$('#animation-interpolation').addEventListener('change', event => run('animation.keyframe.interpolation.set', { interpolation: event.target.value }));
$('#material-animation-interpolation').addEventListener('change', event => run('animation.material_keyframe.interpolation.set', { interpolation: event.target.value }));
$('#material-animation-key-insert').addEventListener('click', () => run('animation.material_keyframe.insert'));
$('#material-animation-key-remove').addEventListener('click', () => run('animation.material_keyframe.remove'));
$('#animation-keyframe-strip').addEventListener('click', event => {
  const marker = event.target.closest('[data-frame]');
  if (marker) setAnimationFrame(Number(marker.dataset.frame));
});
$('#animation-dope-sheet-search').addEventListener('input', () => refreshAnimationDopeSheet());
$('#animation-action-select').addEventListener('change', event => {
  selectedAnimationActionId = event.target.value || null;
  const action = sceneDocument.getAnimationActions().find(item => item.id === selectedAnimationActionId);
  const nameInput = $('#animation-action-name');
  if (nameInput) nameInput.value = action?.name || '';
  refreshAnimationActionsUI();
});
$('#animation-action-create').addEventListener('click', () => {
  const track = getSelectedAnimationGraphTrack();
  if (!track || getAnimationGraphGroupSelectionStats().multiTrack) {
    notify('Select one Dope Sheet track before creating a named Action.', 'error');
    return;
  }
  const requested = $('#animation-action-name')?.value.trim() || `${track.name} Action`;
  void run('animation.action.create', { object: track.object, slotIndex: track.slotIndex, name: requested });
});
$('#animation-action-apply').addEventListener('click', () => {
  const actionId = selectedAnimationActionId;
  const action = sceneDocument.getAnimationActions().find(item => item.id === actionId);
  const objects = sceneDocument.getSelectedAnimationTargets();
  if (!actionId || !action || !objects.length) return;
  void run('animation.action.apply', { actionId, objects, slotIndex: action.kind === 'material' ? activeMaterialSlotIndex : null });
});
$('#animation-action-playback-apply').addEventListener('click', () => {
  const track = getSelectedAnimationGraphTrack();
  if (!track || !sceneDocument.getAnimationActionPlayback(track.object, { slotIndex: track.slotIndex })) return;
  const enabled = $('#animation-action-playback-enabled')?.checked === true;
  const speed = Number($('#animation-action-playback-speed')?.value);
  const offsetFrames = Number($('#animation-action-playback-offset')?.value);
  const loop = $('#animation-action-playback-loop')?.checked === true;
  void run('animation.action.playback.set', {
    object: track.object, slotIndex: track.slotIndex,
    settings: { enabled, speed, offsetFrames, loop }
  });
});
$('#animation-nla-assign').addEventListener('click', () => {
  const actionId = selectedAnimationActionId;
  const action = sceneDocument.getAnimationActions().find(item => item.id === actionId);
  const objects = sceneDocument.getSelectedAnimationTargets();
  if (!action || !objects.length) return;
  const settings = {
    startFrame: Number($('#animation-nla-start')?.value ?? animationCurrentFrame),
    scale: Number($('#animation-nla-scale')?.value ?? 1),
    repeat: Number($('#animation-nla-repeat')?.value ?? 1),
    influence: Number($('#animation-nla-influence')?.value ?? 1),
    blendMode: $('#animation-nla-blend')?.value || 'replace',
    blendInFrames: Number($('#animation-nla-blend-in')?.value ?? 0),
    blendOutFrames: Number($('#animation-nla-blend-out')?.value ?? 0),
    blendCurve: $('#animation-nla-blend-curve')?.value || 'smooth',
    reverse: $('#animation-nla-reverse')?.checked === true
  };
  void run('animation.nla.strip.assign', { actionId, objects, slotIndex: action.kind === 'material' ? activeMaterialSlotIndex : null, settings });
});
$('#animation-nla-strip-select').addEventListener('change', event => {
  selectedAnimationNlaStripKey = event.target.value || null;
  selectedAnimationNlaGraphKeyFrame = null;
  const context = getAnimationNLAGraphContext();
  if (context) selectedAnimationNlaInfluenceChannel = (ANIMATION_NLA_CHANNELS[context.track.kind] || [])[0] || 'location.x';
  refreshAnimationNlaUI();
  if ($('#animation-graph-source')?.value === 'nla') refreshAnimationGraphEditor();
});
$('#animation-nla-update').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const settings = {
    startFrame: Number($('#animation-nla-start')?.value),
    scale: Number($('#animation-nla-scale')?.value),
    repeat: Number($('#animation-nla-repeat')?.value),
    influence: Number($('#animation-nla-influence')?.value),
    blendMode: $('#animation-nla-blend')?.value || 'replace',
    blendInFrames: Number($('#animation-nla-blend-in')?.value ?? 0),
    blendOutFrames: Number($('#animation-nla-blend-out')?.value ?? 0),
    blendCurve: $('#animation-nla-blend-curve')?.value || 'smooth',
    reverse: $('#animation-nla-reverse')?.checked === true,
    muted: $('#animation-nla-strip-muted')?.checked === true,
    trackMuted: $('#animation-nla-track-muted')?.checked === true
  };
  void run('animation.nla.strip.update', { object: selected.object, trackId: selected.track.id, stripId: selected.strip.id, settings });
});
$('#animation-nla-remove').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  void run('animation.nla.strip.remove', { object: selected.object, trackId: selected.track.id, stripId: selected.strip.id });
});

$('#animation-nla-meta-create').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const settings = {
    name: $('#animation-nla-meta-name')?.value || `${selected.track.name} Meta`,
    startFrame: Number($('#animation-nla-meta-start')?.value ?? animationCurrentFrame),
    scale: Number($('#animation-nla-meta-scale')?.value ?? 1),
    reverse: $('#animation-nla-meta-reverse')?.checked === true,
    muted: $('#animation-nla-meta-muted')?.checked === true
  };
  void run('animation.nla.meta.create', { object: selected.object, trackId: selected.track.id, settings });
});
$('#animation-nla-meta-update').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const settings = {
    name: $('#animation-nla-meta-name')?.value || `${selected.track.name} Meta`,
    startFrame: Number($('#animation-nla-meta-start')?.value),
    scale: Number($('#animation-nla-meta-scale')?.value),
    reverse: $('#animation-nla-meta-reverse')?.checked === true,
    muted: $('#animation-nla-meta-muted')?.checked === true
  };
  void run('animation.nla.meta.update', { object: selected.object, trackId: selected.track.id, settings });
});
$('#animation-nla-meta-ungroup').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  void run('animation.nla.meta.ungroup', { object: selected.object, trackId: selected.track.id });
});
$('#animation-nla-transition-select').addEventListener('change', event => {
  const selected = getSelectedAnimationNlaStripRecord();
  const transitionId = event.target.value || null;
  selectedAnimationNlaTransitionKey = selected && transitionId
    ? `${selected.object.uuid}::${selected.track.id}::${transitionId}` : null;
  refreshAnimationNlaUI();
});
$('#animation-nla-transition-create').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const settings = {
    fromStripId: $('#animation-nla-transition-from')?.value,
    toStripId: $('#animation-nla-transition-to')?.value,
    startFrame: Number($('#animation-nla-transition-start')?.value),
    endFrame: Number($('#animation-nla-transition-end')?.value),
    curve: $('#animation-nla-transition-curve')?.value || 'smooth'
  };
  void run('animation.nla.transition.create', { object: selected.object, trackId: selected.track.id, settings });
});
$('#animation-nla-transition-update').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaTransitionRecord();
  if (!selected) return;
  const settings = {
    startFrame: Number($('#animation-nla-transition-start')?.value),
    endFrame: Number($('#animation-nla-transition-end')?.value),
    curve: $('#animation-nla-transition-curve')?.value || 'smooth',
    muted: $('#animation-nla-transition-muted')?.checked === true
  };
  void run('animation.nla.transition.update', { object: selected.object, trackId: selected.track.id, transitionId: selected.transition.id, settings });
});
$('#animation-nla-transition-remove').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaTransitionRecord();
  if (!selected) return;
  void run('animation.nla.transition.remove', { object: selected.object, trackId: selected.track.id, transitionId: selected.transition.id });
});
$('#animation-nla-influence-channel').addEventListener('change', event => {
  selectedAnimationNlaInfluenceChannel = event.target.value || 'location.x';
  selectedAnimationNlaGraphKeyFrame = null;
  if ($('#animation-graph-source')?.value === 'nla') $('#animation-graph-channel').value = selectedAnimationNlaInfluenceChannel;
  refreshAnimationNlaUI();
  if ($('#animation-graph-source')?.value === 'nla') refreshAnimationGraphEditor();
});
$('#animation-nla-influence-key').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const frame = selected.track.metaStrip ? getAnimationNLAMetaStripSourceFrame(animationCurrentFrame, selected.track) : animationCurrentFrame;
  void run('animation.nla.influence.key.set', {
    object: selected.object, trackId: selected.track.id, stripId: selected.strip.id,
    channel: selectedAnimationNlaInfluenceChannel, frame,
    value: Number($('#animation-nla-influence-value')?.value),
    interpolation: $('#animation-nla-influence-interpolation')?.value || 'linear'
  });
});
$('#animation-nla-influence-remove').addEventListener('click', () => {
  const selected = getSelectedAnimationNlaStripRecord();
  if (!selected) return;
  const frame = selected.track.metaStrip ? getAnimationNLAMetaStripSourceFrame(animationCurrentFrame, selected.track) : animationCurrentFrame;
  void run('animation.nla.influence.key.remove', {
    object: selected.object, trackId: selected.track.id, stripId: selected.strip.id,
    channel: selectedAnimationNlaInfluenceChannel, frame
  });
});
$('#animation-action-rename').addEventListener('click', () => {
  if (!selectedAnimationActionId) return;
  void run('animation.action.rename', { actionId: selectedAnimationActionId, name: $('#animation-action-name')?.value || '' });
});
$('#animation-action-duplicate').addEventListener('click', () => {
  if (!selectedAnimationActionId) return;
  void run('animation.action.duplicate', { actionId: selectedAnimationActionId });
});
$('#animation-action-delete').addEventListener('click', () => {
  if (!selectedAnimationActionId) return;
  void run('animation.action.delete', { actionId: selectedAnimationActionId });
});
$('#animation-graph-source').addEventListener('change', () => {
  animationNlaGraphHandleDrag = null;
  animationBoneNlaGraphKeyDrag = null;
  animationGraphBoxSelectMode = false;
  const svg = $('#animation-graph-canvas');
  if (svg) { svg._graphViewState = null; svg._graphViewContext = null; }
  if ($('#animation-graph-source').value === 'bone-nla') {
    const context = getBoneNLAGraphContext();
    if (context) selectedAnimationBoneNlaGraphKeyFrame = null;
  } else if ($('#animation-graph-source').value === 'nla') {
    const context = getAnimationNLAGraphContext();
    if (context) selectedAnimationNlaInfluenceChannel = (ANIMATION_NLA_CHANNELS[context.track.kind] || [])[0] || 'location.x';
  }
  refreshAnimationGraphEditor();
  refreshAnimationNlaUI();
});
$('#animation-graph-channel').addEventListener('change', event => {
  if ($('#animation-graph-source')?.value === 'bone-nla') {
    const channel = event.target.value;
    const envelopeChannel = $('#armature-bone-nla-envelope-channel');
    if (envelopeChannel) envelopeChannel.value = channel;
    selectedAnimationBoneNlaGraphKeyFrame = null;
    refreshArmatureRigUI();
  }
  if ($('#animation-graph-source')?.value === 'nla') {
    selectedAnimationNlaInfluenceChannel = event.target.value;
    selectedAnimationNlaGraphKeyFrame = null;
    refreshAnimationNlaUI();
  }
  refreshAnimationGraphEditor();
});
$('#animation-graph-split-toggle').addEventListener('click', () => {
  animationGraphSplitPanesEnabled = !animationGraphSplitPanesEnabled;
  try { localStorage.setItem('bl3nd-animation-graph-split', animationGraphSplitPanesEnabled ? '1' : '0'); } catch {}
  refreshAnimationGraphEditor();
});
$('#animation-graph-secondary-fit').addEventListener('click', () => setAnimationGraphSecondaryView('fit'));
$('#animation-graph-secondary-reset').addEventListener('click', () => setAnimationGraphSecondaryView('reset'));
$('#animation-graph-overlays').addEventListener('change', event => {
  const toggle = event.target.closest?.('[data-graph-overlay]');
  const svg = $('#animation-graph-canvas');
  if (!toggle || !svg) return;
  const channels = new Set(Array.isArray(svg._visibleChannels) ? svg._visibleChannels : []);
  if (toggle.checked) channels.add(toggle.dataset.graphOverlay);
  else channels.delete(toggle.dataset.graphOverlay);
  const activeChannel = $('#animation-graph-channel')?.value;
  if (activeChannel) channels.add(activeChannel);
  svg._visibleChannels = [...channels];
  refreshAnimationGraphEditor();
});
$('#animation-graph-navigation').addEventListener('click', event => {
  const control = event.target.closest?.('[data-graph-view-action]');
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  if (['nla', 'bone-nla'].includes($('#animation-graph-source')?.value)) {
    const boneNla = $('#animation-graph-source')?.value === 'bone-nla';
    const context = boneNla ? getBoneNLAGraphContext() : getAnimationNLAGraphContext();
    if (!control || control.disabled || !svg || !scale || !context) return;
    const action = control.dataset.graphViewAction;
    const bounds = { startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame };
    const current = svg._graphViewState;
    const anchor = { frame: (current.frameMin + current.frameMax) / 2, value: 0.5 };
    if (action === 'fit' || action === 'reset') {
      svg._graphViewState = normalizeAnimationGraphView({
        frameMin: bounds.startFrame, frameMax: bounds.endFrame, valueMin: 0, valueMax: 1
      }, bounds);
    } else {
      const timeFactor = action === 'time-in' ? 0.8 : action === 'time-out' ? 1.25 : 1;
      const valueFactor = action === 'value-in' ? 0.8 : action === 'value-out' ? 1.25 : 1;
      svg._graphViewState = zoomAnimationGraphView(current, anchor, { timeFactor, valueFactor }, bounds);
    }
    refreshAnimationGraphEditor();
    return;
  }
  const track = getSelectedAnimationGraphTrack();
  if (!control || control.disabled || !svg || !scale || !track) return;
  const action = control.dataset.graphViewAction;
  const bounds = { startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame };
  const current = svg._graphViewState;
  const anchor = { frame: (current.frameMin + current.frameMax) / 2, value: (current.valueMin + current.valueMax) / 2 };
  const visibleChannels = Array.isArray(svg._visibleChannels) ? svg._visibleChannels : [$('#animation-graph-channel')?.value].filter(Boolean);
  const keyframes = getAnimationGraphKeyframes(track);
  if (action === 'fit') {
    svg._graphViewState = fitAnimationGraphView(keyframes, visibleChannels, bounds);
  } else if (action === 'reset') {
    const range = getAnimationGraphOverlayValueRange(keyframes, visibleChannels);
    svg._graphViewState = normalizeAnimationGraphView({
      frameMin: bounds.startFrame, frameMax: bounds.endFrame,
      valueMin: range.minValue, valueMax: range.maxValue
    }, bounds);
  } else {
    const timeFactor = action === 'time-in' ? 0.8 : action === 'time-out' ? 1.25 : 1;
    const valueFactor = action === 'value-in' ? 0.8 : action === 'value-out' ? 1.25 : 1;
    svg._graphViewState = zoomAnimationGraphView(current, anchor, { timeFactor, valueFactor }, bounds);
  }
  refreshAnimationGraphEditor();
});

$('#animation-graph-canvas').addEventListener('wheel', event => {
  const svg = $('#animation-graph-canvas');
  const scale = svg?._graphScale;
  if (!svg || !scale || animationGraphNavigationDrag || animationGraphDrag) return;
  const bounds = svg.getBoundingClientRect();
  const point = {
    x: ((event.clientX - bounds.left) / Math.max(1, bounds.width)) * scale.view.width,
    y: ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * scale.view.height
  };
  const factor = Math.exp(Math.max(-500, Math.min(500, event.deltaY)) * 0.0015);
  const anchor = { frame: scale.frameForX(point.x), value: scale.valueForY(point.y) };
  const factors = event.ctrlKey
    ? { timeFactor: factor, valueFactor: factor }
    : event.shiftKey ? { timeFactor: 1, valueFactor: factor } : { timeFactor: factor, valueFactor: 1 };
  svg._graphViewState = zoomAnimationGraphView(svg._graphViewState, anchor, factors, {
    startFrame: scale.settings.startFrame, endFrame: scale.settings.endFrame
  });
  event.preventDefault();
  refreshAnimationGraphEditor();
}, { passive: false });

$('#animation-graph-box-select').addEventListener('click', () => {
  animationGraphBoxSelectMode = !animationGraphBoxSelectMode;
  const svg = $('#animation-graph-canvas');
  if (svg) svg.classList.toggle('is-box-selecting', animationGraphBoxSelectMode);
  $('#animation-graph-box-select').setAttribute('aria-pressed', String(animationGraphBoxSelectMode));
  $('#animation-graph-box-select').textContent = animationGraphBoxSelectMode ? 'Box Select · ON' : 'Box Select Keys';
});
$('#animation-graph-clear-selection').addEventListener('click', () => {
  const track = getSelectedAnimationGraphTrack();
  if (!track || !selectedAnimationDopeKey) return;
  setAnimationGraphSelection(track, [selectedAnimationDopeKey.frame], selectedAnimationDopeKey.frame);
  refreshAnimationGraphEditor();
});
$('#animation-graph-key-tools').addEventListener('click', event => {
  const copy = event.target.closest?.('#animation-graph-copy');
  if (copy && !copy.disabled) { copySelectedAnimationGraphKeys(); return; }
  const paste = event.target.closest?.('#animation-graph-paste');
  if (paste && !paste.disabled) { void pasteSelectedAnimationGraphKeys(); return; }
  const duplicate = event.target.closest?.('#animation-graph-duplicate');
  if (duplicate && !duplicate.disabled) { void duplicateSelectedAnimationGraphKeys(); return; }
  const remove = event.target.closest?.('#animation-graph-delete');
  if (remove && !remove.disabled) { void deleteSelectedAnimationGraphKeys(); return; }
  const valueControl = event.target.closest?.('[data-graph-value-step]');
  if (valueControl && !valueControl.disabled) { void nudgeSelectedAnimationGraphKeyValues(Number(valueControl.dataset.graphValueStep)); return; }
  const control = event.target.closest?.('[data-graph-key-step]');
  if (!control || control.disabled) return;
  void moveSelectedAnimationGraphKeys(Number(control.dataset.graphKeyStep));
});
$('#animation-graph-handle-mode').addEventListener('change', event => {
  if ($('#animation-graph-source')?.value === 'nla') {
    const context = getAnimationNLAGraphContext();
    if (!context || !Number.isInteger(selectedAnimationNlaGraphKeyFrame)) return;
    void run('animation.nla.influence.handle_mode.set', {
      object: context.object, trackId: context.track.id, stripId: context.strip.id,
      channel: selectedAnimationNlaInfluenceChannel, frame: selectedAnimationNlaGraphKeyFrame, mode: event.target.value
    });
    return;
  }
  void run('animation.graph.handle_mode.set', { mode: event.target.value });
});
$('#animation-graph-reset-handles').addEventListener('click', () => {
  if ($('#animation-graph-source')?.value === 'nla') {
    const context = getAnimationNLAGraphContext();
    if (!context || !Number.isInteger(selectedAnimationNlaGraphKeyFrame)) return;
    void run('animation.nla.influence.handle_mode.set', {
      object: context.object, trackId: context.track.id, stripId: context.strip.id,
      channel: selectedAnimationNlaInfluenceChannel, frame: selectedAnimationNlaGraphKeyFrame, mode: 'AUTO'
    });
    return;
  }
  const track = getSelectedAnimationGraphTrack();
  if (!track || !selectedAnimationDopeKey) return;
  const object = track.object;
  const channel = $('#animation-graph-channel').value;
  run('animation.graph.handles.reset', { object, slotIndex: track.slotIndex, frame: selectedAnimationDopeKey.frame, channel, side: 'both' });
});
$('#animation-graph-canvas').addEventListener('pointerdown', beginAnimationGraphHandleDrag);
$('#animation-graph-canvas').addEventListener('keydown', event => {
  if ($('#animation-graph-source')?.value === 'bone-nla') {
    const marker = event.target.closest?.('[data-bone-nla-graph-key]');
    const context = getBoneNLAGraphContext();
    if (marker && context && ['Enter', ' '].includes(event.key)) {
      const frame = Number(marker.dataset.boneNlaKeyFrame);
      const channel = marker.dataset.boneNlaKeyChannel;
      const key = context.strip.channelEnvelopes?.[context.boneId]?.[channel]?.find(item => item.frame === frame);
      if (key && BONE_NLA_ENVELOPE_CHANNELS.includes(channel)) {
        event.preventDefault();
        $('#armature-bone-nla-envelope-channel').value = channel;
        $('#animation-graph-channel').value = channel;
        selectedAnimationBoneNlaGraphKeyFrame = frame;
        $('#armature-bone-nla-envelope-frame').value = String(frame);
        $('#armature-bone-nla-envelope-value').value = String(key.value);
        $('#armature-bone-nla-envelope-interpolation').value = key.interpolation;
        setAnimationFrame(frame);
        refreshArmatureRigUI();
        refreshAnimationGraphEditor();
      }
      return;
    }
    if (marker && context && ['Delete', 'Backspace'].includes(event.key)) {
      const frame = Number(marker.dataset.boneNlaKeyFrame);
      const channel = marker.dataset.boneNlaKeyChannel;
      const key = context.strip.channelEnvelopes?.[context.boneId]?.[channel]?.find(item => item.frame === frame);
      if (key && BONE_NLA_ENVELOPE_CHANNELS.includes(channel)) {
        event.preventDefault();
        $('#armature-bone-nla-envelope-channel').value = channel;
        $('#animation-graph-channel').value = channel;
        selectedAnimationBoneNlaGraphKeyFrame = frame;
        void run('armature.bone.nla.envelope_key.remove', {
          armatureId: context.armature.id, stripId: context.strip.id, boneId: context.boneId, channel, frame
        });
      }
      return;
    }
    return;
  }
  if ($('#animation-graph-source')?.value === 'nla') {
    const marker = event.target.closest?.('[data-nla-graph-key]');
    if (marker && ['Enter', ' '].includes(event.key)) {
      const frame = Number(marker.dataset.nlaKeyFrame);
      const channel = marker.dataset.nlaKeyChannel;
      const context = getAnimationNLAGraphContext();
      if (context && Number.isInteger(frame)) {
        event.preventDefault();
        selectedAnimationNlaInfluenceChannel = channel;
        selectedAnimationNlaGraphKeyFrame = frame;
        setAnimationFrame(context.toSceneFrame(frame));
        refreshAnimationNlaUI();
        refreshAnimationGraphEditor();
      }
      return;
    }
    void nudgeAnimationGraphHandle(event);
    return;
  }
  const marker = event.target.closest?.('[data-graph-key-frame]');
  if (marker && ['Enter', ' '].includes(event.key)) {
    const track = getSelectedAnimationGraphTrack();
    const frame = Number(marker.dataset.graphKeyFrame);
    if (track && Number.isInteger(frame)) {
      event.preventDefault();
      const next = new Set(selectedAnimationGraphFrames);
      if (event.shiftKey && next.has(frame) && next.size > 1) next.delete(frame);
      else if (event.shiftKey) next.add(frame);
      else { next.clear(); next.add(frame); }
      setAnimationGraphSelection(track, [...next], frame);
      refreshAnimationDopeSheet();
    }
    return;
  }
  void nudgeAnimationGraphHandle(event);
});
$('#animation-graph-canvas').addEventListener('pointermove', updateAnimationGraphHandleDrag);
$('#animation-graph-canvas').addEventListener('pointerup', event => { void finishAnimationGraphHandleDrag(event); });
$('#animation-graph-canvas').addEventListener('pointercancel', event => { void finishAnimationGraphHandleDrag(event, true); });
$('#animation-graph-canvas').addEventListener('lostpointercapture', event => { void finishAnimationGraphHandleDrag(event, true); });
$('#animation-dope-sheet-tracks').addEventListener('click', async event => {
  const control = event.target.closest('[data-do-operation][data-track-id]');
  if (!control || control.disabled) return;
  const track = getAnimationDopeSheetTracks().find(item => item.id === control.dataset.trackId);
  if (!track) { refreshAnimationDopeSheet(); return; }
  const operation = control.dataset.doOperation;
  const keyFrame = operation === 'select-key' ? Number(control.dataset.frame) : null;
  if (operation === 'select-key' && (!Number.isInteger(keyFrame) || !track.keyframes.some(key => key.frame === keyFrame))) return;
  if (animationPlaybackActive) pauseAnimationPlayback();
  if (operation === 'select-key') {
    const clicked = { trackId: track.id, frame: keyFrame };
    let next = [clicked];
    if (event.shiftKey && selectedAnimationGraphGroupSelection.length) {
      const selectedFamily = getAnimationGraphTrackFamily(getAnimationDopeSheetTracks().find(item => item.id === selectedAnimationGraphGroupSelection[0].trackId));
      const clickedFamily = getAnimationGraphTrackFamily(track);
      if (selectedFamily !== clickedFamily) {
        notify('Keep one multi-track selection within Transform tracks or Material-slot tracks; mixed families are not supported.', 'error');
        return;
      }
      next = [...selectedAnimationGraphGroupSelection];
      const existingIndex = next.findIndex(item => item.trackId === track.id && item.frame === keyFrame);
      if (existingIndex >= 0) { if (next.length > 1) next.splice(existingIndex, 1); }
      else next.push(clicked);
    }
    if (!setAnimationDopeKeyGroupSelection(next, clicked)) {
      notify('A cross-track selection is limited to 120 keys from one compatible track family.', 'error');
      return;
    }
  } else {
    selectedAnimationDopeKey = null;
    selectedAnimationGraphTrackId = null;
    selectedAnimationGraphFrames = new Set();
    selectedAnimationGraphGroupSelection = [];
  }
  const activeTrack = operation === 'select-key'
    ? (getAnimationDopeSheetTracks().find(item => item.id === selectedAnimationDopeKey?.trackId) || track)
    : track;
  let selected = false;
  if (activeTrack.targetKind === 'mesh') selected = await run('explorer.select_object', { object: activeTrack.object });
  else if (activeTrack.targetKind === 'camera') selected = await run('scene.camera.select', { camera: activeTrack.object });
  else if (activeTrack.targetKind === 'light') selected = await run('scene.light.select', { light: activeTrack.object });
  if (!selected) { selectedAnimationDopeKey = null; selectedAnimationGraphGroupSelection = []; selectedAnimationGraphFrames = new Set(); selectedAnimationGraphTrackId = null; refreshAnimationDopeSheet(); return; }
  if (activeTrack.slotIndex !== null) { activeMaterialSlotIndex = activeTrack.slotIndex; refresh(); }
  if (keyFrame !== null) {
    setAnimationFrame(selectedAnimationDopeKey?.frame ?? keyFrame);
    const graphPanel = $('#animation-graph-editor-panel');
    if (graphPanel) graphPanel.open = true;
  }
  refreshAnimationTimelineUI();
});
$('#animation-dope-move-key').addEventListener('click', () => {
  const selection = selectedAnimationDopeKey;
  if (!selection || selection.frame === Math.round(animationCurrentFrame)) return;
  const object = selection.targetKind === 'camera' ? sceneDocument.cameras.find(item => item.uuid === selection.targetUuid)
    : selection.targetKind === 'light' ? sceneDocument.lights.find(item => item.uuid === selection.targetUuid)
      : sceneDocument.objects.find(item => item.uuid === selection.targetUuid);
  if (!object) { selectedAnimationDopeKey = null; refreshAnimationTimelineUI(); return; }
  const payload = { sourceFrame: selection.frame, destinationFrame: Math.round(animationCurrentFrame) };
  if (selection.slotIndex !== null) run('animation.dope_key.move_material', { mesh: object, slotIndex: selection.slotIndex, ...payload });
  else run('animation.dope_key.move_transform', { object, ...payload });
});
document.addEventListener('visibilitychange', () => { if (document.hidden) pauseAnimationPlayback(); });
$('#object-constraint-add').addEventListener('click', () => {
  const axes = Object.fromEntries($$('[data-object-constraint-new-axis]').map(input => [input.dataset.objectConstraintNewAxis, input.checked]));
  void run('object.constraint.add', {
    object: sceneDocument.activeObject,
    targetObjectId: $('#object-constraint-target')?.value,
    type: $('#object-constraint-type')?.value,
    space: $('#object-constraint-space')?.value,
    influence: Number($('#object-constraint-influence')?.value ?? 1),
    axes,
    maintainOffset: Boolean($('#object-constraint-maintain-offset')?.checked),
    trackAxis: $('#object-constraint-track-axis')?.value || '-z',
    upAxis: $('#object-constraint-up-axis')?.value || 'y'
  });
});
$('#object-constraint-type').addEventListener('change', () => {
  const type = $('#object-constraint-type').value;
  const isWorldOnly = ['track_to', 'child_of'].includes(type);
  const isCopy = ['copy_location', 'copy_rotation', 'copy_scale', 'copy_transforms'].includes(type);
  const isLimit = ['limit_location', 'limit_rotation', 'limit_scale'].includes(type);
  const trackFields = $('#object-constraint-track-fields');
  const maintainOffset = $('#object-constraint-maintain-offset');
  const offsetRow = $('#object-constraint-maintain-offset-row');
  const copyAxes = $('#object-constraint-copy-axes');
  const target = $('#object-constraint-target');
  const space = $('#object-constraint-space');
  if (trackFields) trackFields.hidden = type !== 'track_to';
  if (offsetRow) offsetRow.hidden = !isCopy;
  if (maintainOffset) maintainOffset.disabled = !isCopy;
  if (copyAxes) copyAxes.hidden = !isCopy;
  if (target && isLimit) target.value = '';
  if (space) {
    if (isWorldOnly) space.value = 'world';
    space.disabled = isWorldOnly || sceneDocument.mode !== 'object';
  }
  refreshObjectConstraintsUI();
});
$('#object-constraint-up-axis').addEventListener('change', () => {
  const track = $('#object-constraint-track-axis');
  const up = $('#object-constraint-up-axis');
  if (track && up && track.value.replace('-', '') === up.value) up.value = up.value === 'y' ? 'z' : 'y';
});
$('#object-constraint-track-axis').addEventListener('change', () => {
  const track = $('#object-constraint-track-axis');
  const up = $('#object-constraint-up-axis');
  if (track && up && track.value.replace('-', '') === up.value) up.value = up.value === 'y' ? 'z' : 'y';
});
$('#object-constraint-capture-base').addEventListener('click', () => run('object.constraint.capture_base'));
$('#object-constraint-influence').addEventListener('input', event => {
  const output = $('#object-constraint-influence-value');
  if (output) output.textContent = Number(event.target.value).toFixed(2);
});
$('#object-constraint-list').addEventListener('click', event => {
  const card = event.target.closest('[data-constraint-id]');
  if (!card) return;
  const moveButton = event.target.closest('[data-constraint-move]');
  if (moveButton) {
    void run('object.constraint.move', { object: sceneDocument.activeObject, constraintId: card.dataset.constraintId, direction: moveButton.dataset.constraintMove });
    return;
  }
  const inverseButton = event.target.closest('[data-constraint-set-inverse]');
  if (inverseButton) { void run('object.constraint.set_inverse', { object: sceneDocument.activeObject, constraintId: card.dataset.constraintId }); return; }
  const removeButton = event.target.closest('[data-constraint-remove]');
  if (removeButton) void run('object.constraint.remove', { object: sceneDocument.activeObject, constraintId: card.dataset.constraintId });
});
$('#object-constraint-list').addEventListener('change', event => {
  const card = event.target.closest('[data-constraint-id]');
  if (!card) return;
  const constraintId = card.dataset.constraintId;
  const current = sceneDocument.getObjectConstraints(sceneDocument.activeObject).find(item => item.id === constraintId);
  if (!current) return;
  let settings = null;
  if (event.target.matches('[data-constraint-enabled]')) settings = { enabled: event.target.checked };
  else if (event.target.matches('[data-constraint-space]')) settings = { space: event.target.value };
  else if (event.target.matches('[data-constraint-influence]')) settings = { influence: Number(event.target.value) };
  else if (event.target.matches('[data-constraint-axis]')) settings = { axes: { ...current.axes, [event.target.dataset.constraintAxis]: event.target.checked } };
  else if (event.target.matches('[data-constraint-maintain-offset]')) settings = { maintainOffset: event.target.checked };
  else if (event.target.matches('[data-constraint-track]')) settings = { [event.target.dataset.constraintTrack]: event.target.value };
  else if (event.target.matches('[data-constraint-limit-toggle]')) {
    const field = event.target.dataset.constraintLimitToggle; const axis = event.target.dataset.constraintLimitAxis;
    settings = { limits: { ...current.limits, [field]: { ...current.limits[field], [axis]: event.target.checked } } };
  } else if (event.target.matches('[data-constraint-limit-value]')) {
    const field = event.target.dataset.constraintLimitValue; const axis = event.target.dataset.constraintLimitAxis;
    const index = ['x', 'y', 'z'].indexOf(axis); let value = Number(event.target.value);
    if (!Number.isFinite(value)) return;
    if (current.type === 'limit_rotation') value *= Math.PI / 180;
    const values = current.limits[field].slice(); values[index] = value;
    settings = { limits: { ...current.limits, [field]: values } };
  }
  if (settings) void run('object.constraint.update', { object: sceneDocument.activeObject, constraintId, settings });
});
$('#property-driver-source').addEventListener('change', refreshObjectPropertyDriversUI);
$('#property-driver-source-property').addEventListener('change', refreshObjectPropertyDriversUI);
$('#property-driver-target-property').addEventListener('change', refreshObjectPropertyDriversUI);
$('#property-driver-clamp').addEventListener('change', refreshObjectPropertyDriversUI);
$('#property-driver-add').addEventListener('click', () => {
  const number = selector => Number($(selector)?.value ?? 0);
  const owner = sceneDocument.activeObject;
  void run('object.driver.add', {
    object: owner,
    sourceObjectId: $('#property-driver-source')?.value || '',
    sourceProperty: $('#property-driver-source-property')?.value || 'location_x',
    sourceSlotIndex: number('#property-driver-source-slot'),
    targetProperty: $('#property-driver-target-property')?.value || 'location_x',
    targetSlotIndex: number('#property-driver-target-slot'),
    multiplier: number('#property-driver-multiplier'),
    offset: number('#property-driver-offset'),
    influence: number('#property-driver-influence'),
    clampEnabled: Boolean($('#property-driver-clamp')?.checked),
    min: number('#property-driver-min'),
    max: number('#property-driver-max')
  });
});
$('#property-driver-list').addEventListener('click', event => {
  const card = event.target.closest('[data-driver-id]');
  if (!card) return;
  const move = event.target.closest('[data-driver-move]');
  if (move) { void run('object.driver.move', { object: sceneDocument.activeObject, driverId: card.dataset.driverId, direction: move.dataset.driverMove }); return; }
  if (event.target.closest('[data-driver-remove]')) void run('object.driver.remove', { object: sceneDocument.activeObject, driverId: card.dataset.driverId });
});
$('#property-driver-list').addEventListener('change', event => {
  const card = event.target.closest('[data-driver-id]');
  if (!card) return;
  const driverId = card.dataset.driverId;
  let settings = null;
  if (event.target.matches('[data-driver-enabled]')) settings = { enabled: event.target.checked };
  else if (event.target.matches('[data-driver-clamp]')) settings = { clampEnabled: event.target.checked };
  else if (event.target.matches('[data-driver-number]')) {
    const field = event.target.dataset.driverNumber;
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) { refreshObjectPropertyDriversUI(); return; }
    settings = { [field]: value };
  }
  if (settings) void run('object.driver.update', { object: sceneDocument.activeObject, driverId, settings });
});
$('#vertex-group-select').addEventListener('change', event => {
  activeVertexGroupId = event.target.value || null;
  vertexGroupArmatureSelection = null;
  vertexGroupBoneSelection = null;
  refreshVertexGroupUI();
});
$('#vertex-group-add').addEventListener('click', () => run('vertex_group.add', { name: $('#vertex-group-name')?.value || 'Vertex Group' }));
$('#vertex-group-rename').addEventListener('click', () => run('vertex_group.update', {
  groupId: activeVertexGroupId, settings: { name: $('#vertex-group-name')?.value || '' }
}));
$('#vertex-group-remove').addEventListener('click', () => run('vertex_group.remove', { groupId: activeVertexGroupId }));
$('#vertex-group-armature').addEventListener('change', event => {
  vertexGroupArmatureSelection = event.target.value || '';
  const rig = sceneDocument.getArmature(vertexGroupArmatureSelection);
  vertexGroupBoneSelection = rig?.bones[0]?.id || '';
  refreshVertexGroupUI();
});
$('#vertex-group-bone').addEventListener('change', event => {
  vertexGroupBoneSelection = event.target.value || '';
  refreshVertexGroupUI();
});
$('#vertex-group-bind').addEventListener('click', () => run('vertex_group.update', {
  groupId: activeVertexGroupId,
  settings: { armatureId: $('#vertex-group-armature')?.value || null, boneId: $('#vertex-group-bone')?.value || null }
}));
$('#vertex-group-unbind').addEventListener('click', () => run('vertex_group.update', {
  groupId: activeVertexGroupId, settings: { armatureId: null, boneId: null }
}));
$('#vertex-group-assign').addEventListener('click', () => run('vertex_group.assign', {
  groupId: activeVertexGroupId, weight: Number($('#vertex-group-weight')?.value ?? 1)
}));
$('#vertex-group-remove-weight').addEventListener('click', () => run('vertex_group.assign', { groupId: activeVertexGroupId, weight: 0 }));
$('#vertex-group-select-vertices').addEventListener('click', () => run('vertex_group.select_vertices', {
  groupId: activeVertexGroupId, minimumWeight: Number($('#vertex-group-weight')?.value ?? 0.001)
}));

$('#armature-add').addEventListener('click', () => run('armature.add'));
$('#armature-remove').addEventListener('click', () => run('armature.remove', { armatureId: sceneDocument.activeArmatureId }));
$('#armature-rename').addEventListener('click', () => run('armature.rename', { armatureId: sceneDocument.activeArmatureId, name: $('#armature-name')?.value || '' }));
$('#armature-select').addEventListener('change', event => {
  if (event.target.value) sceneDocument.setActiveArmature(event.target.value);
  else { sceneDocument.activeArmatureId = null; sceneDocument.activeArmatureBoneId = null; sceneDocument.activeArmatureIKConstraintId = null; sceneDocument.syncArmatureSelectionAppearance(); }
  refreshArmatureRigUI();
});
$('#armature-bone-select').addEventListener('change', event => {
  sceneDocument.setActiveArmature(sceneDocument.activeArmatureId, event.target.value || null);
  refreshArmatureRigUI();
});
$('#armature-add-root-bone').addEventListener('click', () => run('armature.bone.add', { armatureId: sceneDocument.activeArmatureId, parentId: null }));
$('#armature-add-child-bone').addEventListener('click', () => run('armature.bone.add', { armatureId: sceneDocument.activeArmatureId, parentId: sceneDocument.activeArmatureBoneId, connected: true }));
$('#armature-remove-bone').addEventListener('click', () => run('armature.bone.remove', { armatureId: sceneDocument.activeArmatureId, boneId: sceneDocument.activeArmatureBoneId }));
$('#armature-reparent-bone').addEventListener('click', () => run('armature.bone.reparent', {
  armatureId: sceneDocument.activeArmatureId, boneId: sceneDocument.activeArmatureBoneId,
  parentId: $('#armature-parent-select')?.value || null, connected: Boolean($('#armature-connected')?.checked)
}));
$('#armature-parent-select').addEventListener('change', refreshArmatureRigUI);
$('#armature-bone-key-insert').addEventListener('click', () => run('armature.bone.key_insert', {
  armatureId: sceneDocument.activeArmatureId, boneId: sceneDocument.activeArmatureBoneId, frame: animationCurrentFrame
}));
$('#armature-bone-key-remove').addEventListener('click', () => run('armature.bone.key_remove', {
  armatureId: sceneDocument.activeArmatureId, boneId: sceneDocument.activeArmatureBoneId, frame: animationCurrentFrame
}));
$('#armature-bone-action-select').addEventListener('change', refreshArmatureRigUI);
$('#armature-bone-action-create').addEventListener('click', () => run('armature.bone.action.create', {
  armatureId: sceneDocument.activeArmatureId, name: $('#armature-bone-action-name')?.value || 'Bone Action'
}));
$('#armature-bone-action-rename').addEventListener('click', () => run('armature.bone.action.rename', {
  armatureId: sceneDocument.activeArmatureId, actionId: $('#armature-bone-action-select')?.value || null,
  name: $('#armature-bone-action-name')?.value || ''
}));
$('#armature-bone-action-delete').addEventListener('click', () => run('armature.bone.action.delete', {
  armatureId: sceneDocument.activeArmatureId, actionId: $('#armature-bone-action-select')?.value || null
}));
$('#armature-bone-nla-strip-select').addEventListener('change', () => {
  selectedAnimationBoneNlaGraphKeyFrame = null;
  refreshArmatureRigUI();
  if ($('#animation-graph-source')?.value === 'bone-nla') refreshAnimationGraphEditor();
});
$('#armature-bone-nla-add').addEventListener('click', () => run('armature.bone.nla.add', {
  armatureId: sceneDocument.activeArmatureId, actionId: $('#armature-bone-action-select')?.value || null,
  settings: {
    startFrame: Number($('#armature-bone-nla-start')?.value ?? animationCurrentFrame),
    scale: Number($('#armature-bone-nla-scale')?.value ?? 1),
    repeat: Number($('#armature-bone-nla-repeat')?.value ?? 1),
    influence: Number($('#armature-bone-nla-influence')?.value ?? 1),
    blendInFrames: Number($('#armature-bone-nla-blend-in')?.value ?? 0),
    blendOutFrames: Number($('#armature-bone-nla-blend-out')?.value ?? 0),
    blendMode: $('#armature-bone-nla-blend')?.value || 'replace',
    reverse: Boolean($('#armature-bone-nla-reverse')?.checked),
    muted: Boolean($('#armature-bone-nla-muted')?.checked)
  }
}));
$('#armature-bone-nla-update').addEventListener('click', () => run('armature.bone.nla.update', {
  armatureId: sceneDocument.activeArmatureId, stripId: $('#armature-bone-nla-strip-select')?.value || null,
  settings: {
    startFrame: Number($('#armature-bone-nla-start')?.value),
    scale: Number($('#armature-bone-nla-scale')?.value),
    repeat: Number($('#armature-bone-nla-repeat')?.value),
    influence: Number($('#armature-bone-nla-influence')?.value),
    blendInFrames: Number($('#armature-bone-nla-blend-in')?.value),
    blendOutFrames: Number($('#armature-bone-nla-blend-out')?.value),
    blendMode: $('#armature-bone-nla-blend')?.value || 'replace',
    reverse: Boolean($('#armature-bone-nla-reverse')?.checked),
    muted: Boolean($('#armature-bone-nla-muted')?.checked)
  }
}));
$('#armature-bone-nla-remove').addEventListener('click', () => run('armature.bone.nla.remove', {
  armatureId: sceneDocument.activeArmatureId, stripId: $('#armature-bone-nla-strip-select')?.value || null
}));
$('#armature-bone-nla-envelope-bone').addEventListener('change', () => {
  selectedAnimationBoneNlaGraphKeyFrame = null; refreshArmatureRigUI();
  if ($('#animation-graph-source')?.value === 'bone-nla') refreshAnimationGraphEditor();
});
$('#armature-bone-nla-envelope-channel').addEventListener('change', () => {
  selectedAnimationBoneNlaGraphKeyFrame = null;
  if ($('#animation-graph-source')?.value === 'bone-nla') $('#animation-graph-channel').value = $('#armature-bone-nla-envelope-channel').value;
  refreshArmatureRigUI();
  if ($('#animation-graph-source')?.value === 'bone-nla') refreshAnimationGraphEditor();
});
$('#armature-bone-nla-envelope-frame').addEventListener('change', () => { refreshArmatureRigUI(); if ($('#animation-graph-source')?.value === 'bone-nla') refreshAnimationGraphEditor(); });
$('#armature-bone-nla-envelope-key-set').addEventListener('click', () => run('armature.bone.nla.envelope_key.set', {
  armatureId: sceneDocument.activeArmatureId, stripId: $('#armature-bone-nla-strip-select')?.value || null,
  boneId: $('#armature-bone-nla-envelope-bone')?.value || null,
  channel: $('#armature-bone-nla-envelope-channel')?.value || 'location.x',
  frame: Number($('#armature-bone-nla-envelope-frame')?.value ?? animationCurrentFrame),
  value: Number($('#armature-bone-nla-envelope-value')?.value ?? 1),
  interpolation: $('#armature-bone-nla-envelope-interpolation')?.value || 'LINEAR'
}));
$('#armature-bone-nla-envelope-key-remove').addEventListener('click', () => run('armature.bone.nla.envelope_key.remove', {
  armatureId: sceneDocument.activeArmatureId, stripId: $('#armature-bone-nla-strip-select')?.value || null,
  boneId: $('#armature-bone-nla-envelope-bone')?.value || null,
  channel: $('#armature-bone-nla-envelope-channel')?.value || 'location.x',
  frame: Number($('#armature-bone-nla-envelope-frame')?.value ?? animationCurrentFrame)
}));
$('#armature-ik-select').addEventListener('change', event => run('armature.ik.select', {
  armatureId: sceneDocument.activeArmatureId, constraintId: event.target.value || null
}));
$('#armature-ik-add').addEventListener('click', () => run('armature.ik.add', {
  armatureId: sceneDocument.activeArmatureId, endBoneId: sceneDocument.activeArmatureBoneId
}));
$('#armature-ik-remove').addEventListener('click', () => run('armature.ik.remove', {
  armatureId: sceneDocument.activeArmatureId, constraintId: sceneDocument.activeArmatureIKConstraintId
}));
$('#armature-ik-apply').addEventListener('click', () => {
  const current = sceneDocument.getArmature(sceneDocument.activeArmatureId)?.ikConstraints || [];
  const constraint = current.find(item => item.id === sceneDocument.activeArmatureIKConstraintId);
  if (!constraint) { refreshArmatureRigUI(); return; }
  const readVector = selector => ['x', 'y', 'z'].map((axis, index) => {
    const input = $$(selector).find(item => item.dataset.armatureIkTarget === axis || item.dataset.armatureIkPole === axis);
    const value = Number(input?.value);
    return Number.isFinite(value) ? value : (selector.includes('target') ? constraint.target[index] : constraint.pole[index]);
  });
  const influence = Number($('#armature-ik-influence')?.value);
  void run('armature.ik.update', {
    armatureId: sceneDocument.activeArmatureId,
    constraintId: constraint.id,
    settings: {
      target: readVector('[data-armature-ik-target]'),
      pole: readVector('[data-armature-ik-pole]'),
      targetObjectId: $('#armature-ik-target-object')?.value || null,
      poleObjectId: $('#armature-ik-pole-object')?.value || null,
      influence: Number.isFinite(influence) ? influence : constraint.influence,
      enabled: Boolean($('#armature-ik-enabled')?.checked)
    }
  });
});
$('#armature-apply-bone').addEventListener('click', () => {
  const armature = sceneDocument.getArmature(sceneDocument.activeArmatureId);
  const bone = armature?.bones.find(item => item.id === sceneDocument.activeArmatureBoneId);
  if (!bone) { refreshArmatureRigUI(); return; }
  const readTriplet = (attribute, fallback, degrees = false) => ['x','y','z'].map((axis,index) => {
    const input = $(`[${attribute}="${axis}"]`); const value = Number(input?.value);
    return Number.isFinite(value) ? (degrees ? value * Math.PI / 180 : value) : fallback[index];
  });
  const head = readTriplet('data-armature-head', bone.head);
  const tail = readTriplet('data-armature-tail', bone.tail);
  const pose = {
    location: readTriplet('data-armature-pose-location', bone.pose.location),
    rotation: readTriplet('data-armature-pose-rotation', bone.pose.rotation, true),
    scale: readTriplet('data-armature-pose-scale', bone.pose.scale)
  };
  const rollDegrees = Number($('#armature-bone-roll')?.value);
  const settings = { name: $('#armature-bone-name')?.value || bone.name, head, tail, pose, roll: Number.isFinite(rollDegrees) ? rollDegrees * Math.PI / 180 : bone.roll };
  void run('armature.bone.update', { armatureId: armature.id, boneId: bone.id, settings });
});

$('#camera-name').addEventListener('change', event => {
  if (!sceneDocument.activeCamera) { refresh(); return; }
  run('scene.camera.set', { settings: { name: event.target.value } });
});
$$('[data-camera-transform]').forEach(input => input.addEventListener('change', event => {
  const camera = sceneDocument.activeCamera;
  const current = sceneDocument.getCameraSettings(camera);
  if (!current) { refresh(); return; }
  const kind = event.target.dataset.cameraTransform;
  const axis = event.target.dataset.axis;
  const index = ['x', 'y', 'z'].indexOf(axis);
  const value = Number(event.target.value);
  if (index < 0 || !Number.isFinite(value)) { refresh(); return; }
  const vector = [...current[kind]];
  vector[index] = kind === 'rotation' ? THREE.MathUtils.degToRad(value) : value;
  run('scene.camera.set', { camera, settings: { [kind]: vector } });
}));
$('#camera-fov').addEventListener('input', event => {
  $('#camera-fov-value').textContent = `${Number(event.target.value).toFixed(0)}°`;
});
$('#camera-fov').addEventListener('change', event => {
  run('scene.camera.set', { settings: { fov: Number(event.target.value) } });
});
$('#light-name').addEventListener('change', event => {
  if (!sceneDocument.activeLight) { refresh(); return; }
  run('scene.light.set', { settings: { name: event.target.value } });
});
$('#light-color').addEventListener('change', event => run('scene.light.set', { settings: { color: event.target.value } }));
$('#light-intensity').addEventListener('input', event => { $('#light-intensity-value').textContent = Number(event.target.value).toFixed(1); });
$('#light-intensity').addEventListener('change', event => run('scene.light.set', { settings: { intensity: Number(event.target.value) } }));
$('#light-cast-shadow').addEventListener('change', event => run('scene.light.set', { light: sceneDocument.activeLight, settings: { castShadow: event.target.checked } }));
$('#light-shadow-quality').addEventListener('change', event => run('scene.light.set', { light: sceneDocument.activeLight, settings: { shadowQuality: event.target.value } }));
$('#light-shadow-bias').addEventListener('change', event => run('scene.light.set', { light: sceneDocument.activeLight, settings: { shadowBias: Number(event.target.value) } }));
$('#light-shadow-normal-bias').addEventListener('change', event => run('scene.light.set', { light: sceneDocument.activeLight, settings: { shadowNormalBias: Number(event.target.value) } }));
$('#light-shadow-radius').addEventListener('change', event => run('scene.light.set', { light: sceneDocument.activeLight, settings: { shadowRadius: Number(event.target.value) } }));
$('#ground-size').addEventListener('change', event => run('object.set_ground_size', { object: sceneDocument.activeObject, size: Number(event.target.value) }));
$('#ground-surface-preset').addEventListener('change', event => run('object.set_ground_surface_preset', { object: sceneDocument.activeObject, preset: event.target.value }));
$('#ground-cover-enabled').addEventListener('change', event => run('object.set_ground_cover', {
  object: sceneDocument.activeObject, settings: { enabled: event.target.checked }
}));
$('#ground-cover-style').addEventListener('change', event => run('object.set_ground_cover', {
  object: sceneDocument.activeObject, settings: { style: event.target.value }
}));
$('#ground-cover-accents-enabled').addEventListener('change', event => run('object.set_ground_cover', {
  object: sceneDocument.activeObject, settings: { accentsEnabled: event.target.checked }
}));
$('#ground-cover-density').addEventListener('input', event => {
  const settings = normalizeGroundCoverSettings({ density: event.target.value });
  $('#ground-cover-density-value').textContent = `${settings.density.toFixed(2)}×`;
});
$('#ground-cover-density').addEventListener('change', event => run('object.set_ground_cover', {
  object: sceneDocument.activeObject, settings: { density: Number(event.target.value) }
}));
$('#ground-cover-wind').addEventListener('input', event => {
  $('#ground-cover-wind-value').textContent = `${Number(event.target.value).toFixed(2)}×`;
});
$('#ground-cover-wind').addEventListener('change', event => run('object.set_ground_cover', {
  object: sceneDocument.activeObject, settings: { windStrength: Number(event.target.value) }
}));
function readGroundSurfaceLayerControls() {
  return {
    rockExposure: Number($('#ground-rock-exposure').value),
    snowLine: Number($('#ground-snow-line').value),
    transitionSoftness: Number($('#ground-layer-softness').value),
    detailScale: Number($('#ground-layer-detail-scale').value)
  };
}
function updateGroundSurfaceLayers(profile, strength) {
  return run('object.set_ground_surface_layers', {
    object: sceneDocument.activeObject, profile, strength, controls: readGroundSurfaceLayerControls()
  });
}
$('#ground-surface-layer-profile').addEventListener('change', event => updateGroundSurfaceLayers(
  event.target.value, Number($('#ground-surface-layer-strength').value)
));
$('#ground-surface-layer-strength').addEventListener('input', event => {
  const settings = normalizeGroundSurfaceLayerSettings($('#ground-surface-layer-profile').value, event.target.value);
  $('#ground-surface-layer-strength-value').textContent = `${settings.strength.toFixed(2)}×`;
});
$('#ground-surface-layer-strength').addEventListener('change', event => updateGroundSurfaceLayers(
  $('#ground-surface-layer-profile').value, Number(event.target.value)
));
for (const [id, key, format] of [
  ['ground-rock-exposure', 'rockExposure', value => value.toFixed(2)],
  ['ground-snow-line', 'snowLine', value => `${Math.round(value * 100)}%`],
  ['ground-layer-softness', 'transitionSoftness', value => `${value.toFixed(2)}×`],
  ['ground-layer-detail-scale', 'detailScale', value => `${value.toFixed(2)}×`]
]) {
  const input = $(`#${id}`);
  input?.addEventListener('input', event => {
    const normalized = normalizeGroundSurfaceLayerControls({ [key]: event.target.value });
    const readout = $(`#${id}-value`);
    if (readout) readout.textContent = format(normalized[key]);
  });
  input?.addEventListener('change', () => {
    updateGroundSurfaceLayers($('#ground-surface-layer-profile').value, Number($('#ground-surface-layer-strength').value));
  });
}

$('#ground-paint-mode-btn').addEventListener('click', () => { void setGroundPaintMode(!groundPaintModeEnabled); });
$('#ground-paint-action').addEventListener('change', event => {
  groundPaintSettings = { ...groundPaintSettings, mode: event.target.value === 'erase' ? 'erase' : 'paint' };
  syncGroundPaintUI();
  status(`Ground brush · ${groundPaintSettings.mode === 'erase' ? 'Erase' : 'Paint'}`);
});
$('#ground-paint-radius').addEventListener('input', event => {
  const value = Math.max(0.15, Math.min(8, Number(event.target.value) || 2));
  groundPaintSettings = { ...groundPaintSettings, radius: value };
  syncGroundPaintUI();
});
$('#ground-paint-strength').addEventListener('input', event => {
  const value = Math.max(0.05, Math.min(1, Number(event.target.value) || 0.65));
  groundPaintSettings = { ...groundPaintSettings, strength: value };
  syncGroundPaintUI();
});
$('#ground-terrain-shape').addEventListener('change', event => {
  const defaults = getGroundTerrainDefaults(normalizeGroundTerrainShape(event.target.value));
  const height = $('#ground-terrain-height');
  if (height) height.value = String(defaults.height);
  const readout = $('#ground-terrain-height-value');
  if (readout) readout.textContent = defaults.shape === 'flat' ? 'micro-relief' : `${defaults.height.toFixed(2)} units`;
  run('object.set_ground_terrain', { object: sceneDocument.activeObject, shape: defaults.shape, height: defaults.height });
});
$('#ground-terrain-height').addEventListener('input', event => {
  const settings = normalizeGroundTerrainSettings($('#ground-terrain-shape').value, event.target.value);
  $('#ground-terrain-height-value').textContent = `${settings.height.toFixed(2)} units`;
});
$('#ground-terrain-height').addEventListener('change', event => run('object.set_ground_terrain', {
  object: sceneDocument.activeObject, shape: $('#ground-terrain-shape').value, height: Number(event.target.value)
}));
$('#ground-reground-environment').addEventListener('click', async () => {
  const alignToSurface = $('#ground-reground-align-slope').checked;
  const result = await run('scene.ground.reground_environment', { ground: sceneDocument.activeObject, alignToSurface });
  if (!result || typeof result !== 'object') return;
  const skipped = result.skippedOutsideGround ? ` · ${result.skippedOutsideGround} outside Ground skipped` : '';
  const unchanged = result.unchanged ? ` · ${result.unchanged} already aligned` : '';
  const aligned = result.aligned ? ` · ${result.aligned} slope-aligned` : '';
  status(`Regrounded ${result.moved} of ${result.eligible} vegetation / rock objects${aligned}${skipped}${unchanged}`);
});
$('#water-size').addEventListener('change', event => run('object.set_water_size', { object: sceneDocument.activeObject, size: Number(event.target.value) }));
$('#water-animate').addEventListener('change', event => run('object.set_water_animation', { object: sceneDocument.activeObject, enabled: event.target.checked }));
$('#water-wave-speed').addEventListener('input', event => { $('#water-wave-speed-value').textContent = `${normalizeWaterWaveSpeed(event.target.value).toFixed(2)}×`; });
$('#water-wave-speed').addEventListener('change', event => run('object.set_water_animation', { object: sceneDocument.activeObject, speed: Number(event.target.value) }));
$('#water-wave-phase-offset').addEventListener('input', event => { $('#water-wave-phase-offset-value').textContent = `${Math.round(normalizeWaterWavePhaseOffset(event.target.value))}°`; });
$('#water-wave-phase-offset').addEventListener('change', event => run('object.set_water_wave_phase_offset', { object: sceneDocument.activeObject, phaseOffset: Number(event.target.value) }));
$('#water-wave-choppiness').addEventListener('input', event => { $('#water-wave-choppiness-value').textContent = `${normalizeWaterWaveChoppiness(event.target.value).toFixed(2)}×`; });
$('#water-wave-choppiness').addEventListener('change', event => run('object.set_water_wave_choppiness', { object: sceneDocument.activeObject, choppiness: Number(event.target.value) }));
$('#water-wave-length').addEventListener('input', event => { $('#water-wave-length-value').textContent = `${normalizeWaterWaveLength(event.target.value).toFixed(2)}×`; });
$('#water-wave-length').addEventListener('change', event => run('object.set_water_wave_length', { object: sceneDocument.activeObject, waveLength: Number(event.target.value) }));
$('#water-wave-profile-sharpness').addEventListener('input', event => { $('#water-wave-profile-sharpness-value').textContent = `${Math.round(Number(event.target.value) * 100)}%`; });
$('#water-wave-profile-sharpness').addEventListener('change', event => run('object.set_water_wave_profile_sharpness', { object: sceneDocument.activeObject, sharpness: Number(event.target.value) }));
$('#water-wave-direction').addEventListener('input', event => { $('#water-wave-direction-value').textContent = `${Math.round(Number(event.target.value))}°`; });
$('#water-wave-direction').addEventListener('change', event => run('object.set_water_wave_direction', { object: sceneDocument.activeObject, direction: Number(event.target.value) }));
$('#water-wave-amplitude').addEventListener('input', event => { $('#water-wave-amplitude-value').textContent = `${normalizeWaterWaveAmplitude(event.target.value).toFixed(2)}×`; });
$('#water-wave-amplitude').addEventListener('change', event => run('object.set_water_wave_amplitude', { object: sceneDocument.activeObject, amplitude: Number(event.target.value) }));
$('#water-wave-turbulence').addEventListener('input', event => { $('#water-wave-turbulence-value').textContent = `${Math.round(normalizeWaterWaveTurbulence(event.target.value) * 100)}%`; });
$('#water-wave-turbulence').addEventListener('change', event => run('object.set_water_wave_turbulence', { object: sceneDocument.activeObject, turbulence: Number(event.target.value) }));
$('#water-foam-strength').addEventListener('input', event => { $('#water-foam-strength-value').textContent = `${Math.round(Number(event.target.value) * 100)}%`; });
$('#water-foam-strength').addEventListener('change', event => run('object.set_water_foam_strength', { object: sceneDocument.activeObject, strength: Number(event.target.value) }));
$('#water-shoreline-foam-strength').addEventListener('input', event => { $('#water-shoreline-foam-strength-value').textContent = `${Math.round(Number(event.target.value) * 100)}%`; });
$('#water-shoreline-foam-strength').addEventListener('change', event => run('object.set_water_shoreline_foam_strength', { object: sceneDocument.activeObject, strength: Number(event.target.value) }));
$('#water-shoreline-foam-width').addEventListener('input', event => { $('#water-shoreline-foam-width-value').textContent = `${Math.round(Number(event.target.value) * 100)}%`; });
$('#water-shoreline-foam-width').addEventListener('change', event => run('object.set_water_shoreline_foam_width', { object: sceneDocument.activeObject, width: Number(event.target.value) }));
$('#water-shoreline-foam-patch-scale').addEventListener('input', event => { $('#water-shoreline-foam-patch-scale-value').textContent = `${Math.round(Number(event.target.value) * 100)}%`; });
$('#water-shoreline-foam-patch-scale').addEventListener('change', event => run('object.set_water_shoreline_foam_patch_scale', { object: sceneDocument.activeObject, scale: Number(event.target.value) }));
$('#water-current-direction').addEventListener('input', event => { $('#water-current-direction-value').textContent = `${Math.round(Number(event.target.value))}°`; });
$('#water-current-direction').addEventListener('change', event => run('object.set_water_current', { object: sceneDocument.activeObject, direction: Number(event.target.value) }));
$('#water-current-strength').addEventListener('input', event => { $('#water-current-strength-value').textContent = `${Number(event.target.value).toFixed(2)}×`; });
$('#water-current-strength').addEventListener('change', event => run('object.set_water_current', { object: sceneDocument.activeObject, strength: Number(event.target.value) }));
$('#vegetation-wind-enabled').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, enabled: event.target.checked }));
$('#vegetation-wind-speed').addEventListener('input', event => { $('#vegetation-wind-speed-value').textContent = `${Number(event.target.value).toFixed(2)}×`; });
$('#vegetation-wind-speed').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, speed: Number(event.target.value) }));
$('#vegetation-wind-strength').addEventListener('input', event => { $('#vegetation-wind-strength-value').textContent = Number(event.target.value).toFixed(2); });
$('#vegetation-wind-strength').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, strength: Number(event.target.value) }));
$('#vegetation-wind-enabled').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, enabled: event.target.checked }));
$('#vegetation-wind-speed').addEventListener('input', event => { $('#vegetation-wind-speed-value').textContent = `${Number(event.target.value).toFixed(2)}×`; });
$('#vegetation-wind-speed').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, speed: Number(event.target.value) }));
$('#vegetation-wind-strength').addEventListener('input', event => { $('#vegetation-wind-strength-value').textContent = Number(event.target.value).toFixed(2); });
$('#vegetation-wind-strength').addEventListener('change', event => run('object.set_vegetation_wind', { object: sceneDocument.activeObject, strength: Number(event.target.value) }));
const readTreeScatterOptions = () => ({
  count: Number($('#tree-scatter-count').value),
  radius: Number($('#tree-scatter-radius').value),
  kind: $('#tree-scatter-kind').value,
  seed: Math.floor(Math.random() * 0xffffffff)
});
for (const [id, valueId, suffix] of [
  ['tree-scatter-count', 'tree-scatter-count-value', ' trees'],
  ['tree-scatter-radius', 'tree-scatter-radius-value', ' units']
]) {
  $(`#${id}`).addEventListener('input', event => { $(`#${valueId}`).textContent = `${Number(event.target.value)}${suffix}`; });
}
$('#tree-scatter-create').addEventListener('click', () => run('scene.tree.scatter', readTreeScatterOptions()));
const readGrassScatterOptions = () => ({
  count: Number($('#grass-scatter-count').value),
  radius: Number($('#grass-scatter-radius').value),
  seed: Math.floor(Math.random() * 0xffffffff)
});
for (const [id, valueId, suffix] of [
  ['grass-scatter-count', 'grass-scatter-count-value', ' clumps'],
  ['grass-scatter-radius', 'grass-scatter-radius-value', ' units']
]) {
  $(`#${id}`).addEventListener('input', event => { $(`#${valueId}`).textContent = `${Number(event.target.value)}${suffix}`; });
}
$('#grass-scatter-create').addEventListener('click', () => run('scene.grass.scatter', readGrassScatterOptions()));
$('#grass-tuft-create').addEventListener('click', () => run('scene.grass.add', { seed: Math.floor(Math.random() * 0xffffffff) }));
const readRockScatterOptions = () => ({
  count: Number($('#rock-scatter-count').value),
  radius: Number($('#rock-scatter-radius').value),
  kind: normalizeRockKind($('#rock-scatter-kind').value, 'boulder') === $('#rock-scatter-kind').value ? $('#rock-scatter-kind').value : 'mixed',
  seed: Math.floor(Math.random() * 0xffffffff)
});
for (const [id, valueId, suffix] of [
  ['rock-scatter-count', 'rock-scatter-count-value', ' rocks'],
  ['rock-scatter-radius', 'rock-scatter-radius-value', ' units']
]) {
  $(`#${id}`).addEventListener('input', event => { $(`#${valueId}`).textContent = `${Number(event.target.value)}${suffix}`; });
}
$('#rock-create').addEventListener('click', () => run('scene.rock.add', {
  kind: $('#rock-scatter-kind').value === 'mixed' ? 'boulder' : $('#rock-scatter-kind').value,
  seed: Math.floor(Math.random() * 0xffffffff)
}));
$('#rock-scatter-create').addEventListener('click', () => run('scene.rock.scatter', readRockScatterOptions()));
const readFlowerScatterOptions = () => ({
  count: Number($('#flower-scatter-count').value),
  radius: Number($('#flower-scatter-radius').value),
  kind: normalizeFlowerKind($('#flower-scatter-kind').value, 'daisy') === $('#flower-scatter-kind').value ? $('#flower-scatter-kind').value : 'mixed',
  seed: Math.floor(Math.random() * 0xffffffff)
});
for (const [id, valueId, suffix] of [
  ['flower-scatter-count', 'flower-scatter-count-value', ' flowers'],
  ['flower-scatter-radius', 'flower-scatter-radius-value', ' units']
]) {
  $(`#${id}`).addEventListener('input', event => { $(`#${valueId}`).textContent = `${Number(event.target.value)}${suffix}`; });
}
$('#flower-create').addEventListener('click', () => run('scene.flower.add', {
  kind: $('#flower-scatter-kind').value === 'mixed' ? 'daisy' : $('#flower-scatter-kind').value,
  seed: Math.floor(Math.random() * 0xffffffff)
}));
$('#flower-scatter-create').addEventListener('click', () => run('scene.flower.scatter', readFlowerScatterOptions()));
const readBiomeScatterOptions = () => normalizeBiomeScatterOptions({
  biome: $('#biome-scatter-kind').value,
  density: Number($('#biome-scatter-density').value),
  radius: Number($('#biome-scatter-radius').value),
  seed: Math.floor(Math.random() * 0xffffffff)
});
const refreshBiomeScatterSummary = () => {
  const settings = readBiomeScatterOptions();
  $('#biome-scatter-density-value').textContent = `${settings.density.toFixed(1)}×`;
  $('#biome-scatter-radius-value').textContent = `${settings.radius} units`;
  $('#biome-scatter-count-value').textContent = `${Object.values(settings.counts).reduce((sum, count) => sum + count, 0)} objects`;
};
$('#biome-scatter-kind').addEventListener('change', refreshBiomeScatterSummary);
$('#biome-scatter-density').addEventListener('input', refreshBiomeScatterSummary);
$('#biome-scatter-radius').addEventListener('input', refreshBiomeScatterSummary);
$('#biome-scatter-create').addEventListener('click', () => run('scene.biome.scatter', readBiomeScatterOptions()));
for (const slot of ['bark', 'foliage']) {
  $(`#tree-${slot}-color`).addEventListener('change', event => run('object.set_tree_material_color', {
    object: sceneDocument.activeObject, slot, color: event.target.value
  }));
}
for (const dimension of ['width', 'depth', 'height']) {
  $(`#structure-${dimension}`).addEventListener('change', event => {
    const value = Number(event.target.value);
    if (!Number.isFinite(value)) { refresh(); return; }
    run('object.set_structure_dimensions', { object: sceneDocument.activeObject, dimensions: { [dimension]: value } });
  });
}
$$('[data-light-transform]').forEach(input => input.addEventListener('change', event => {
  const light = sceneDocument.activeLight;
  const current = sceneDocument.getLightSettings(light);
  if (!current) { refresh(); return; }
  const kind = event.target.dataset.lightTransform;
  const axis = event.target.dataset.axis;
  const index = ['x', 'y', 'z'].indexOf(axis);
  const value = Number(event.target.value);
  if (index < 0 || !Number.isFinite(value)) { refresh(); return; }
  const vector = [...current[kind]];
  vector[index] = kind === 'rotation' ? THREE.MathUtils.degToRad(value) : value;
  run('scene.light.set', { light, settings: { [kind]: vector } });
}));
$('#light-distance').addEventListener('input', event => { $('#light-distance-value').textContent = Number(event.target.value) ? Number(event.target.value).toFixed(1) : 'Unlimited'; });
$('#light-distance').addEventListener('change', event => run('scene.light.set', { settings: { distance: Number(event.target.value) } }));
$('#light-decay').addEventListener('input', event => { $('#light-decay-value').textContent = Number(event.target.value).toFixed(2); });
$('#light-decay').addEventListener('change', event => run('scene.light.set', { settings: { decay: Number(event.target.value) } }));
$('#light-angle').addEventListener('input', event => { $('#light-angle-value').textContent = `${Number(event.target.value).toFixed(0)}°`; });
$('#light-angle').addEventListener('change', event => run('scene.light.set', { settings: { angle: THREE.MathUtils.degToRad(Number(event.target.value)) } }));
$('#light-penumbra').addEventListener('input', event => { $('#light-penumbra-value').textContent = Number(event.target.value).toFixed(2); });
$('#light-penumbra').addEventListener('change', event => run('scene.light.set', { settings: { penumbra: Number(event.target.value) } }));
$('#light-width').addEventListener('change', event => run('scene.light.set', { settings: { width: Number(event.target.value) } }));
$('#light-height').addEventListener('change', event => run('scene.light.set', { settings: { height: Number(event.target.value) } }));

function colorInputValue(value) {
  return `#${Number(value).toString(16).padStart(6, '0').slice(-6)}`;
}

function readLightingControls() {
  return normalizeSceneLighting({
    hemisphereIntensity: Number($('#lighting-hemisphere').value),
    keyIntensity: Number($('#lighting-key').value),
    fillIntensity: Number($('#lighting-fill').value),
    environmentIntensity: Number($('#lighting-environment').value),
    environmentRotation: Number($('#lighting-environment-rotation').value),
    hemisphereSkyColor: $('#lighting-hemisphere-sky-color').value,
    hemisphereGroundColor: $('#lighting-hemisphere-ground-color').value,
    keyColor: $('#lighting-key-color').value, fillColor: $('#lighting-fill-color').value,
    keyPosition: [Number($('#lighting-key-x').value), Number($('#lighting-key-y').value), Number($('#lighting-key-z').value)]
  }, sceneDocument.getLightingSettings());
}
const lightingInputs = ['#lighting-hemisphere', '#lighting-key', '#lighting-fill', '#lighting-environment', '#lighting-environment-rotation', '#lighting-key-x', '#lighting-key-y', '#lighting-key-z', '#lighting-hemisphere-sky-color', '#lighting-hemisphere-ground-color', '#lighting-key-color', '#lighting-fill-color'];
function syncLightingInput(selector) {
  const settings = sceneDocument.getLightingSettings();
  const values = {
    '#lighting-hemisphere': settings.hemisphereIntensity,
    '#lighting-key': settings.keyIntensity,
    '#lighting-fill': settings.fillIntensity,
    '#lighting-environment': settings.environmentIntensity,
    '#lighting-environment-rotation': settings.environmentRotation,
    '#lighting-key-x': settings.keyPosition[0],
    '#lighting-key-y': settings.keyPosition[1],
    '#lighting-key-z': settings.keyPosition[2],
    '#lighting-hemisphere-sky-color': colorInputValue(settings.hemisphereSkyColor),
    '#lighting-hemisphere-ground-color': colorInputValue(settings.hemisphereGroundColor),
    '#lighting-key-color': colorInputValue(settings.keyColor),
    '#lighting-fill-color': colorInputValue(settings.fillColor)
  };
  const control = $(selector);
  if (control) control.value = String(values[selector]);
}
for (const selector of lightingInputs) {
  $(selector).addEventListener('change', async () => {
    const accepted = await run('scene.set_lighting', { settings: readLightingControls() });
    if (!accepted) refresh();
    syncLightingInput(selector);
  });
}
$('#lighting-reset').addEventListener('click', async () => {
  const accepted = await run('scene.set_lighting', { settings: DEFAULT_SCENE_LIGHTING });
  if (!accepted) refresh();
});
$('#lighting-hdr-import').addEventListener('click', () => $('#lighting-hdr-file').click());
$('#lighting-hdr-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  const importButton = $('#lighting-hdr-import');
  importButton.disabled = true;
  try {
    const asset = await prepareEnvironmentMapFile(file);
    // Decode once before making a history entry so a damaged/unsupported HDR
    // never replaces the current environment or enters local scene recovery.
    viewport.validateEnvironmentMapData(asset.data);
    const current = sceneDocument.getLightingSettings();
    const accepted = await run('scene.set_lighting', {
      settings: {
        ...current,
        environmentMapData: asset.data,
        environmentMapName: asset.name,
        environmentMapWidth: asset.width,
        environmentMapHeight: asset.height
      }
    });
    if (!accepted) notify('HDR environment was not changed. Finish the active operation and try again.', 'error');
    else notify(`Imported ${asset.name} · ${asset.width} × ${asset.height}`);
  } catch (error) {
    notify(error?.message || 'HDR environment import failed.', 'error');
  } finally {
    importButton.disabled = false;
    event.target.value = '';
    refresh();
  }
});
$('#lighting-hdr-clear').addEventListener('click', async () => {
  const current = sceneDocument.getLightingSettings();
  const accepted = await run('scene.set_lighting', {
    settings: { ...current, environmentMapData: '', environmentMapName: '', environmentMapWidth: 0, environmentMapHeight: 0 }
  });
  if (!accepted) refresh();
});

$('#material-slot').addEventListener('change', event => {
  const next = Number(event.target.value);
  activeMaterialSlotIndex = Number.isInteger(next) && next >= 0 ? next : 0;
  refresh();
});
$('#material-slot-add').addEventListener('click', () => run('object.add_material_slot'));
$('#material-slot-remove').addEventListener('click', () => run('object.remove_material_slot'));
$('#material-slot-up').addEventListener('click', () => run('object.move_material_slot', { direction: -1 }));
$('#material-slot-down').addEventListener('click', () => run('object.move_material_slot', { direction: 1 }));
$('#material-image-channel').addEventListener('change', event => {
  activeMaterialImageChannel = event.target.value || 'color';
  refresh();
});
$('#material-image-import').addEventListener('click', () => {
  const picker = $('#material-image-file');
  if (!picker?.disabled) { picker.value = ''; picker.click(); }
});
$('#material-image-file').addEventListener('change', async event => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const imageRecord = await prepareMaterialImageFile(file, { channel: activeMaterialImageChannel });
    const accepted = await run('object.set_material_image', { imageRecord, slotIndex: activeMaterialSlotIndex, channel: activeMaterialImageChannel });
    if (accepted) status(`Imported ${imageRecord.name} · resized to ${imageRecord.width} × ${imageRecord.height}`);
  } catch (error) {
    notify(error?.message || 'The selected image could not be imported.', 'error');
  } finally {
    event.target.value = '';
  }
});
$('#material-image-clear').addEventListener('click', async () => {
  await run('object.set_material_image', { imageRecord: null, slotIndex: activeMaterialSlotIndex, channel: activeMaterialImageChannel });
});
const uvPreviewCanvas = $('#uv-preview');
if (uvPreviewCanvas) {
  uvPreviewCanvas.style.touchAction = 'none';
  uvPreviewCanvas.style.cursor = 'crosshair';
  uvPreviewCanvas.tabIndex = 0;
  uvPreviewCanvas.addEventListener('pointerdown', event => {
    const state = uvPreviewIslandCache;
    const geometry = sceneDocument.activeObject?.geometry;
    const point = uvPreviewPoint(event);
    if (!state || state.truncated || !geometry || !point || sceneDocument.activeObject?.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
    const corners = readUVCornerCoordinates(geometry);
    if (uvPreviewEdgeSelectMode) {
      const selectedIsland = state.islands[uvPreviewSelectedIsland];
      if (selectedIsland && corners) {
        const tileSize = Math.min(uvPreviewCanvas.width - 32, uvPreviewCanvas.height - 32);
        const edgeHit = findUVIslandBoundaryEdgeAtPoint(corners, geometry, selectedIsland, point, { tileSize, radius: 12 });
        if (edgeHit) {
          const selectedEdge = {
            islandIndex: uvPreviewSelectedIsland,
            firstCorner: edgeHit.firstCorner,
            secondCorner: edgeHit.secondCorner
          };
          const keyFor = edge => `${Math.min(edge.firstCorner, edge.secondCorner)}:${Math.max(edge.firstCorner, edge.secondCorner)}`;
          const selectedKey = keyFor(selectedEdge);
          const existingIndex = uvPreviewSelectedBoundaryEdges.findIndex(edge => edge.islandIndex === selectedEdge.islandIndex && keyFor(edge) === selectedKey);
          if (existingIndex >= 0) uvPreviewSelectedBoundaryEdges.splice(existingIndex, 1);
          else uvPreviewSelectedBoundaryEdges.push(selectedEdge);
          uvPreviewSelectedBoundaryEdge = uvPreviewSelectedBoundaryEdges.at(-1) || null;
          uvPreviewSelectedVertex = null;
          refreshUVPreview();
          event.preventDefault();
          return;
        }
      }
      const islandIndex = findUVIslandAtPoint(geometry, state.islands, point.u, point.v);
      if (islandIndex !== uvPreviewSelectedIsland) {
        $('#uv-island-scale').value = '1';
        $('#uv-island-scale-value').textContent = '1.00×';
        $('#uv-island-rotation').value = '0';
        $('#uv-island-rotation-value').textContent = '0°';
      }
      uvPreviewSelectedIsland = islandIndex;
      uvPreviewSelectedVertex = null;
      uvPreviewSelectedBoundaryEdge = null;
      uvPreviewSelectedBoundaryEdges = [];
      refreshUVPreview();
      event.preventDefault();
      return;
    }
    const vertexHit = findUVVertexAtPoint(geometry, state.islands, point.u, point.v, corners);
    if (vertexHit) {
      uvPreviewSelectedIsland = vertexHit.islandIndex;
      uvPreviewSelectedVertex = { cornerIndex: vertexHit.cornerIndex, vertex: vertexHit.vertex };
      uvPreviewSelectedBoundaryEdge = null;
      uvPreviewSelectedBoundaryEdges = [];
      refreshUVPreview();
      event.preventDefault();
      return;
    }
    uvPreviewSelectedVertex = null;
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    const islandIndex = findUVIslandAtPoint(geometry, state.islands, point.u, point.v);
    if (islandIndex !== uvPreviewSelectedIsland) {
      $('#uv-island-scale').value = '1';
      $('#uv-island-scale-value').textContent = '1.00×';
      $('#uv-island-rotation').value = '0';
      $('#uv-island-rotation-value').textContent = '0°';
    }
    uvPreviewSelectedIsland = islandIndex;
    refreshUVPreview();
    if (islandIndex < 0) return;
    if (pinnedIslandIdsForObject(state.islands, sceneDocument.activeObject).has(state.islands[islandIndex]?.id)) {
      event.preventDefault();
      return;
    }
    if (!corners) return;
    const vertexPinnedTriangles = getUVVertexPinTriangleIndices(sceneDocument.activeObject?.userData?.bl3ndUVVertexPins || []);
    const vertexPinnedIslandIds = getPinnedUVIslandIds(state.islands, vertexPinnedTriangles);
    if (vertexPinnedIslandIds.has(state.islands[islandIndex]?.id)) { event.preventDefault(); return; }
    uvPreviewDrag = {
      pointerId: event.pointerId,
      object: sceneDocument.activeObject,
      island: state.islands[islandIndex],
      startU: point.u,
      startV: point.v,
      corners,
      preview: corners,
      moved: false
    };
    try { uvPreviewCanvas.setPointerCapture(event.pointerId); } catch { /* Pointer capture is an optional browser capability. */ }
    event.preventDefault();
  });
  uvPreviewCanvas.addEventListener('pointermove', event => {
    const drag = uvPreviewDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const point = uvPreviewPoint(event);
    if (!point) return;
    const deltaU = point.u - drag.startU;
    const deltaV = point.v - drag.startV;
    drag.moved = drag.moved || Math.hypot(deltaU, deltaV) > 0.001;
    if (!drag.moved) return;
    drag.preview = translateUVIslandCorners(drag.corners, drag.island, deltaU, deltaV);
    if (drag.preview) refreshUVPreview(drag.preview);
    event.preventDefault();
  });
  const finishUVPointer = async event => {
    const drag = uvPreviewDrag;
    if (!drag || drag.pointerId !== event.pointerId) return;
    uvPreviewDrag = null;
    try { uvPreviewCanvas.releasePointerCapture(event.pointerId); } catch { /* Pointer capture may already be released. */ }
    if (drag.moved && drag.preview && drag.object === sceneDocument.activeObject) {
      const accepted = await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(drag.preview), object: drag.object });
      if (!accepted) refresh();
    } else refreshUVPreview();
  };
  uvPreviewCanvas.addEventListener('pointerup', finishUVPointer);
  uvPreviewCanvas.addEventListener('pointercancel', event => {
    if (uvPreviewDrag?.pointerId === event.pointerId) {
      uvPreviewDrag = null;
      refreshUVPreview();
    }
  });
}
for (const [id, outputId, suffix, digits] of [
  ['uv-island-scale', 'uv-island-scale-value', '×', 2],
  ['uv-island-rotation', 'uv-island-rotation-value', '°', 0]
]) {
  const input = $(`#${id}`);
  input?.addEventListener('input', () => {
    const output = $(`#${outputId}`);
    if (output) output.textContent = `${Number(input.value).toFixed(digits)}${suffix}`;
  });
}
$('#uv-apply-transform').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  const island = state?.islands?.[uvPreviewSelectedIsland];
  if (!object || !geometry || !island || state.truncated || pinnedIslandIdsForObject(state.islands, object).has(island.id) || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const corners = readUVCornerCoordinates(geometry);
  const scale = Number($('#uv-island-scale')?.value ?? 1);
  const rotation = Number($('#uv-island-rotation')?.value ?? 0);
  if (Math.abs(scale - 1) < 1e-6 && Math.abs(rotation) < 1e-6) return;
  const transformed = transformUVIslandCorners(corners, island, { scale, rotation });
  if (!transformed) {
    notify('The selected UV island could not be transformed.', 'error');
    return;
  }
  const accepted = await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(transformed), object });
  if (accepted) {
    $('#uv-island-scale').value = '1';
    $('#uv-island-scale-value').textContent = '1.00×';
    $('#uv-island-rotation').value = '0';
    $('#uv-island-rotation-value').textContent = '0°';
  }
});
$('#uv-edge-select').addEventListener('click', () => {
  const selectedIsland = uvPreviewIslandCache?.islands?.[uvPreviewSelectedIsland];
  if (!selectedIsland || uvPreviewIslandCache?.truncated) return;
  uvPreviewEdgeSelectMode = !uvPreviewEdgeSelectMode;
  uvPreviewSelectedBoundaryEdge = null;
  uvPreviewSelectedBoundaryEdges = [];
  uvPreviewSelectedVertex = null;
  refreshUVPreview();
});
$('#uv-align-selected-edge').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  const edge = uvPreviewSelectedBoundaryEdge;
  const island = state?.islands?.[edge?.islandIndex] || null;
  if (!object || !geometry || !island || edge.islandIndex !== uvPreviewSelectedIsland || state.truncated
    || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const fixedTriangles = [
    ...(object.userData?.bl3ndUVPinnedTriangles || []),
    ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])
  ];
  const fixedIslandIds = getPinnedUVIslandIds(state.islands, fixedTriangles);
  if (fixedIslandIds.has(island.id)) {
    notify('Unpin this UV island or remove its vertex pins before aligning it.', 'error');
    return;
  }
  const corners = readUVCornerCoordinates(geometry);
  const aligned = alignUVIslandToBoundaryEdge(corners, geometry, island, [edge.firstCorner, edge.secondCorner]);
  if (!aligned) {
    notify('The selected chart edge is no longer a valid boundary. Select it again.', 'error');
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    refreshUVPreview();
    return;
  }
  await run('object.align_uv_island', { cornerUVs: Array.from(aligned.cornerUVs), object });
});
$('#uv-straighten-boundary').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  const selectedEdges = uvPreviewSelectedBoundaryEdges.filter(edge => edge.islandIndex === uvPreviewSelectedIsland);
  const island = state?.islands?.[uvPreviewSelectedIsland];
  if (!object || !geometry || !island || state.truncated || !uvPreviewEdgeSelectMode || selectedEdges.length < 2
    || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const fixedIslandIds = getPinnedUVIslandIds(state.islands, object.userData?.bl3ndUVPinnedTriangles || []);
  if (fixedIslandIds.has(island.id)) {
    notify('Unpin this complete UV island before straightening its boundary.', 'error');
    return;
  }
  const corners = readUVCornerCoordinates(geometry);
  const pinnedCornerIndices = (object.userData?.bl3ndUVVertexPins || []).map(pin => Number(pin.cornerIndex));
  const straightened = straightenUVIslandBoundaryChains(corners, geometry, island,
    selectedEdges.map(edge => [edge.firstCorner, edge.secondCorner]), { pinnedCornerIndices });
  if (!straightened) {
    notify('Select separate open boundary chains with at least two edges each. Existing vertex pins stay fixed; a pinned corner cannot be an intermediate chain point. Branches, closed loops and unsafe or flipped UV triangles are rejected.', 'error');
    return;
  }
  if (straightened.maxDisplacement <= 1e-6) {
    notify('The selected UV boundary is already straight; no changes were made.');
    return;
  }
  const accepted = await run('object.straighten_uv_boundary', { cornerUVs: Array.from(straightened.cornerUVs), object });
  if (accepted) {
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    uvPreviewSelectedVertex = null;
    refreshUVPreview();
  }
});
$('#uv-circularize-boundary').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  const selectedEdges = uvPreviewSelectedBoundaryEdges.filter(edge => edge.islandIndex === uvPreviewSelectedIsland);
  const island = state?.islands?.[uvPreviewSelectedIsland];
  if (!object || !geometry || !island || state.truncated || !uvPreviewEdgeSelectMode || selectedEdges.length < 4
    || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const fixedIslandIds = getPinnedUVIslandIds(state.islands, object.userData?.bl3ndUVPinnedTriangles || []);
  if (fixedIslandIds.has(island.id)) {
    notify('Unpin this complete UV island before circularizing its boundaries.', 'error');
    return;
  }
  const corners = readUVCornerCoordinates(geometry);
  const pinnedCornerIndices = (object.userData?.bl3ndUVVertexPins || []).map(pin => Number(pin.cornerIndex));
  const circularized = circularizeUVIslandBoundaryLoops(corners, geometry, island,
    selectedEdges.map(edge => [edge.firstCorner, edge.secondCorner]), { pinnedCornerIndices });
  if (!circularized) {
    notify('Select one or more complete, separate closed UV boundary loops with at least four edges each. Loop crossings, changed nesting, pins on selected loops, and unsafe or collapsed UV triangles are rejected.', 'error');
    return;
  }
  if (circularized.maxDisplacement <= 1e-6) {
    notify('The selected UV boundary loops are already circular; no changes were made.');
    return;
  }
  const accepted = await run('object.circularize_uv_boundary', { cornerUVs: Array.from(circularized.cornerUVs), object });
  if (accepted) {
    uvPreviewSelectedBoundaryEdge = null;
    uvPreviewSelectedBoundaryEdges = [];
    uvPreviewSelectedVertex = null;
    refreshUVPreview();
  }
});
$('#uv-align-island').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  const island = state?.islands?.[uvPreviewSelectedIsland];
  if (!object || !geometry || !island || state.truncated || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const fixedTriangles = [
    ...(object.userData?.bl3ndUVPinnedTriangles || []),
    ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])
  ];
  const fixedIslandIds = getPinnedUVIslandIds(state.islands, fixedTriangles);
  if (fixedIslandIds.has(island.id)) {
    notify('Unpin this UV island or remove its vertex pins before aligning it.', 'error');
    return;
  }
  const corners = readUVCornerCoordinates(geometry);
  const aligned = alignUVIslandToLongestBoundary(corners, geometry, island);
  if (!aligned) {
    notify('The selected UV island has no safe, unambiguous boundary edge to align.', 'error');
    return;
  }
  await run('object.align_uv_island', { cornerUVs: Array.from(aligned.cornerUVs), object });
});
$('#uv-pack-islands').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  if (!object || !geometry || !state?.islands?.length || state.truncated || state.islands.length > 4096 || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const corners = readUVCornerCoordinates(geometry);
  const fixedTriangles = [...(object.userData?.bl3ndUVPinnedTriangles || []), ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])];
  const packed = packUVIslandsWithPins(corners, state.islands, fixedTriangles);
  if (!packed) {
    notify('The remaining UV islands could not fit around the pinned islands. Move or unpin an island, then pack again.', 'error');
    return;
  }
  await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(packed), object });
});
$('#uv-pin-island').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const state = uvPreviewIslandCache;
  const island = state?.islands?.[uvPreviewSelectedIsland];
  if (!object || !island || state.truncated || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const pinnedIds = pinnedIslandIdsForObject(state.islands, object);
  await run('object.set_uv_island_pin', {
    triangleIndices: island.triangleIndices,
    pinned: !pinnedIds.has(island.id),
    object
  });
});
$('#uv-pin-vertex').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const state = uvPreviewIslandCache;
  const selected = uvPreviewSelectedVertex;
  if (!object || !selected || !state || state.truncated || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const currentPins = object.userData?.bl3ndUVVertexPins || [];
  const pinned = currentPins.some(pin => pin.cornerIndex === selected.cornerIndex);
  await run('object.set_uv_vertex_pin', {
    cornerIndex: selected.cornerIndex,
    vertex: selected.vertex,
    pinned: !pinned,
    object
  });
});
$('#uv-reset-island-edits').addEventListener('click', async () => {
  await run('object.set_uv_corner_overrides', { cornerUVs: null });
});

$('#uv-analyze-quality').addEventListener('click', () => {
  const owner = sceneDocument.activeObject;
  const geometry = owner?.geometry;
  const state = uvPreviewIslandCache;
  if (!owner || !geometry || !state?.islands?.length || state.truncated || state.islands.length > 4096
    || owner.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const corners = readUVCornerCoordinates(geometry);
  const result = analyzeUVChartQuality(geometry, state.islands, corners, { maxTriangles: 6000, maxCharts: 4096 });
  if (!result.ok) {
    notify(result.reason || 'UV chart quality could not be analyzed.', 'error');
    return;
  }
  uvPreviewQualityAnalysis = result;
  uvPreviewQualityOwner = owner;
  uvPreviewQualityGeometry = geometry;
  uvPreviewQualityCornerSignature = uvCornerLayoutSignature(corners);
  uvPreviewQualityTriangleMap = new Map(result.triangles.map(item => [item.triangle, item]));
  uvPreviewQualityVisible = true;
  refreshUVPreview();
  const worst = result.worstCharts[0];
  notify(`UV quality · ${result.chartCount} chart(s) · average stretch ×${result.meanStretchFactor.toFixed(2)}${worst ? ` · worst #${worst.id + 1} ×${worst.meanStretchFactor.toFixed(2)}` : ''}${result.partial ? ' · partial sample' : ''}`);
});
$('#uv-quality-heatmap').addEventListener('click', () => {
  if (!uvPreviewQualityAnalysis?.ok || uvPreviewQualityGeometry !== sceneDocument.activeObject?.geometry) return;
  uvPreviewQualityVisible = !uvPreviewQualityVisible;
  refreshUVPreview();
});

$('#uv-normalize-density').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  if (!object || !geometry || !state?.islands?.length || state.truncated || state.islands.length > 4096
    || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const corners = readUVCornerCoordinates(geometry);
  const signature = uvCornerLayoutSignature(corners);
  if (!uvPreviewQualityAnalysis?.ok || uvPreviewQualityAnalysis.partial || uvPreviewQualityAnalysis.invalidTriangles !== 0
    || uvPreviewQualityOwner !== object || uvPreviewQualityGeometry !== geometry
    || signature !== uvPreviewQualityCornerSignature) {
    notify('Analyze the complete current UV layout before normalizing texel density.', 'error');
    return;
  }
  const fixedTriangles = [
    ...(object.userData?.bl3ndUVPinnedTriangles || []),
    ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])
  ];
  const result = normalizeAndPackUVTexelDensity(corners, state.islands, uvPreviewQualityAnalysis, fixedTriangles);
  if (!result.ok) {
    notify(result.reason || 'UV texel density could not be normalized safely.', 'error');
    return;
  }
  const accepted = await run('object.normalize_uv_texel_density', { cornerUVs: Array.from(result.cornerUVs), object });
  if (accepted) notify(`Texel density normalized · ${result.changedCharts} chart(s) scaled · ${result.fixedCharts} pinned chart(s) kept fixed.`);
});

$('#uv-optimize-stretch').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  if (!object || !geometry || !state?.islands?.length || state.truncated || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const indexAttribute = geometry.getIndex?.() || geometry.index;
  const indexArray = indexAttribute?.array || indexAttribute;
  const usedVertexCount = indexArray?.length ? new Set(Array.from(indexArray, Number)).size : Infinity;
  const largeAtlas = state.islands.length > UV_ATLAS_STRETCH_EDIT_LIMITS.maxCharts
    || (state.triangleCount || 0) > UV_ATLAS_STRETCH_EDIT_LIMITS.maxTriangles
    || usedVertexCount > UV_ATLAS_STRETCH_EDIT_LIMITS.maxVertices;
  const limits = largeAtlas ? UV_ATLAS_STRETCH_LARGE_LIMITS : UV_ATLAS_STRETCH_EDIT_LIMITS;
  if (state.islands.length > limits.maxCharts || (state.triangleCount || 0) > limits.maxTriangles
    || usedVertexCount > limits.maxVertices) return;
  const corners = readUVCornerCoordinates(geometry);
  const signature = uvCornerLayoutSignature(corners);
  if (!uvPreviewQualityAnalysis?.ok || uvPreviewQualityAnalysis.partial || uvPreviewQualityAnalysis.invalidTriangles !== 0
    || uvPreviewQualityOwner !== object || uvPreviewQualityGeometry !== geometry
    || signature !== uvPreviewQualityCornerSignature) {
    notify('Analyze the complete current UV layout before optimizing existing stretch.', 'error');
    return;
  }
  const fixedTriangles = [
    ...(object.userData?.bl3ndUVPinnedTriangles || []),
    ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])
  ];
  const result = optimizeExistingUVLayout(geometry, state.islands, corners, fixedTriangles, limits);
  if (!result.ok) {
    notify(result.reason || 'Existing UV stretch could not be improved safely.', 'error');
    return;
  }
  const accepted = await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(result.cornerUVs), object });
  if (accepted) notify(`UV stretch optimized · ${result.improvedCharts} chart(s) improved · ${result.reductionPercent.toFixed(1)}% atlas stretch reduction · ${result.fixedCharts} fixed · ${result.deferredCandidateCharts || 0} eligible chart(s) deferred.`);
});

$('#uv-optimize-joint').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const geometry = object?.geometry;
  const state = uvPreviewIslandCache;
  if (!object || !geometry || !state?.islands?.length || state.truncated
    || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const indexAttribute = geometry.getIndex?.() || geometry.index;
  const indexArray = indexAttribute?.array || indexAttribute;
  const usedVertexCount = indexArray?.length ? new Set(Array.from(indexArray, Number)).size : Infinity;
  const limits = UV_ATLAS_STRETCH_JOINT_LIMITS;
  if (state.islands.length > limits.maxCharts || (state.triangleCount || 0) > limits.maxTriangles
    || usedVertexCount > limits.maxVertices) return;
  const corners = readUVCornerCoordinates(geometry);
  const signature = uvCornerLayoutSignature(corners);
  if (!uvPreviewQualityAnalysis?.ok || uvPreviewQualityAnalysis.partial || uvPreviewQualityAnalysis.invalidTriangles !== 0
    || uvPreviewQualityOwner !== object || uvPreviewQualityGeometry !== geometry
    || signature !== uvPreviewQualityCornerSignature) {
    notify('Analyze the complete current UV layout before using joint atlas optimization.', 'error');
    return;
  }
  const fixedTriangles = [
    ...(object.userData?.bl3ndUVPinnedTriangles || []),
    ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])
  ];
  const result = optimizeExistingUVLayout(geometry, state.islands, corners, fixedTriangles, limits);
  if (!result.ok) {
    notify(result.reason || 'Joint atlas stretch optimization could not improve the layout safely.', 'error');
    return;
  }
  const accepted = await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(result.cornerUVs), object });
  if (accepted) notify(`Joint atlas stretch improved ${result.improvedCharts} chart(s) together · ${result.reductionPercent.toFixed(1)}% complete-atlas reduction · ${result.fixedCharts} fixed chart(s).`);
});

$('#uv-mark-seams').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const edgePairs = getSelectedUVSeamEdges(object);
  if (!edgePairs.length || sceneDocument.mode !== 'edit' || object?.userData?.hem?.selectionMode !== 'edge') return;
  await run('object.set_uv_seams', { action: 'mark', edgePairs, object });
});
$('#uv-clear-seams').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const marked = new Set((object?.userData?.bl3ndUVSeamEdges || []).map(pair => `${Math.min(pair[0], pair[1])}:${Math.max(pair[0], pair[1])}`));
  const edgePairs = getSelectedUVSeamEdges(object).filter(pair => marked.has(`${Math.min(pair[0], pair[1])}:${Math.max(pair[0], pair[1])}`));
  if (!edgePairs.length || sceneDocument.mode !== 'edit' || object?.userData?.hem?.selectionMode !== 'edge') return;
  await run('object.set_uv_seams', { action: 'unmark', edgePairs, object });
});
$('#uv-cut-pack-seams').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  const state = uvPreviewIslandCache;
  const geometry = object?.geometry;
  if (!object || !geometry || !state?.islands?.length || !object.userData?.bl3ndUVSeamEdges?.length || state.truncated || state.islands.length > 4096 || object.userData?.evaluatedGeometry || modifierStack?.isPreviewing) return;
  const corners = readUVCornerCoordinates(geometry);
  const fixedTriangles = [...(object.userData?.bl3ndUVPinnedTriangles || []), ...getUVVertexPinTriangleIndices(object.userData?.bl3ndUVVertexPins || [])];
  const packed = packUVIslandsWithPins(corners, state.islands, fixedTriangles);
  if (!packed) {
    notify('Marked seam islands could not fit around the pinned islands. Move or unpin an island, then cut & pack again.', 'error');
    return;
  }
  await run('object.set_uv_corner_overrides', { cornerUVs: Array.from(packed), object });
});

$('#uv-smart-angle').addEventListener('input', event => {
  const output = $('#uv-smart-angle-value');
  if (output) output.textContent = `${Number(event.target.value).toFixed(0)}°`;
});
$('#uv-smart-unwrap').addEventListener('click', async () => {
  const object = sceneDocument.activeObject;
  if (object?.userData?.bl3ndUVPinnedTriangles?.length) {
    notify('Unpin all UV islands before Smart UV Unwrap; the solver creates a complete new layout.', 'error');
    return;
  }
  const angleThreshold = Number($('#uv-smart-angle')?.value ?? 45);
  await run('object.smart_uv_unwrap', { angleThreshold });
});

$('#uv-generate-planar').addEventListener('click', async () => {
  await run('object.set_uv_mapping', { mapping: 'planar' });
});
$('#uv-generate-box').addEventListener('click', async () => {
  await run('object.set_uv_mapping', { mapping: 'box' });
});
$('#uv-generate-cylinder').addEventListener('click', async () => {
  await run('object.set_uv_mapping', { mapping: 'cylinder' });
});
$('#uv-generate-sphere').addEventListener('click', async () => {
  await run('object.set_uv_mapping', { mapping: 'sphere' });
});
$('#uv-reset-mapping').addEventListener('click', async () => {
  await run('object.set_uv_mapping', { mapping: 'generated' });
});
$('#uv-reset-transform').addEventListener('click', async () => {
  await run('object.set_uv_transform', { settings: normalizeUVTransform() });
});
$$('[data-uv-setting]').forEach(input => {
  input.addEventListener('input', event => {
    const key = event.target.dataset.uvSetting;
    const value = Number(event.target.value);
    const output = $(`#${event.target.id}-value`);
    if (output && Number.isFinite(value)) output.textContent = key === 'rotation' ? `${value.toFixed(1)}°` : value.toFixed(2);
  });
  input.addEventListener('change', async event => {
    const current = sceneDocument.getUVEditorSettings(sceneDocument.activeObject);
    if (!current.hasUV) { refresh(); return; }
    const key = event.target.dataset.uvSetting;
    const next = { ...current.transform, [key]: Number(event.target.value) };
    const accepted = await run('object.set_uv_transform', { settings: next });
    if (!accepted) refresh();
  });
});
$$('[data-material-setting]').forEach(input=>{
  input.addEventListener('input', event => {
    const key = event.target.dataset.materialSetting;
    const value = key === 'color' ? event.target.value : Number(event.target.value);
    const outputs = {
      roughness: $('#material-roughness-value'),
      metalness: $('#material-metalness-value'),
      textureScale: $('#material-texture-scale-value'),
      detailStrength: $('#material-detail-strength-value')
    };
    const output = outputs[key];
    if (output && Number.isFinite(value)) output.textContent = key === 'textureScale' ? `${value.toFixed(2)}×` : value.toFixed(2);
  });
  input.addEventListener('change', async event => {
    const key = event.target.dataset.materialSetting;
    const current = sceneDocument.getMaterialSettings(sceneDocument.activeObject, activeMaterialSlotIndex);
    if (!current) { refresh(); return; }
    const value = key === 'color' ? event.target.value : Number(event.target.value);
    let changed;
    if (key === 'textureScale') {
      changed = await run('object.set_texture_scale', { textureScale: value });
    } else {
      current[key] = value;
      changed = await run('object.set_material_slot', { settings: current, slotIndex: activeMaterialSlotIndex });
    }
    if (!changed) {
      const restored = sceneDocument.getMaterialSettings(sceneDocument.activeObject, activeMaterialSlotIndex);
      if (restored) event.target.value = key === 'color'
        ? materialColorInputValue(restored.color)
        : String(restored[key]);
      refresh();
    }
  });
});
$('#transform-snap-enabled').addEventListener('change',event=>run('transform.snap_settings',{settings:{enabled:event.target.checked}}));
$('#transform-scale-target-mode').addEventListener('change',event=>run('transform.snap_settings',{settings:{scaleTargetMode:event.target.value}}));
$('#transform-scale-target-element').addEventListener('change',event=>run('transform.snap_settings',{settings:{scaleTargetElement:event.target.value}}));
const mobileSnapInputRoles=[
  [$('#pad-transform-snap-global-step'),'global'],
  [$('#pad-transform-snap-local-step'),'local']
];
const snapStepBindings=[
  ...$$('[data-snap-setting]').map(input=>[input,input.dataset.snapSetting]),
  ...mobileSnapInputRoles
];
for (const [input,setting] of snapStepBindings) {
  input.addEventListener('change',event=>{
    const key=setting==='global' || setting==='local'
      ? getTransformSnapSettingKeys(modalTransform.active ? modalTransform.type : 'move')[setting]
      : setting;
    const value=Number(event.target.value);
    if(!Number.isFinite(value) || value<=0){
      event.target.value=String(modalTransform.transformSnapSettings[key]);
      notify('Snap step must be a number greater than zero.','error');
      return;
    }
    const normalized=normalizeTransformSnapSettings({[key]:value},modalTransform.transformSnapSettings);
    event.target.value=String(normalized[key]);
    run('transform.snap_settings',{settings:{[key]:normalized[key]}});
  });
}
$$('[data-view]').forEach(button=>button.addEventListener('click',()=>run('view.set',{view:button.dataset.view})));
$$('[data-projection-toggle]').forEach(button => bindProjectionToggleButton(button, () => run('view.toggle_projection')));

$$('[data-modifier]').forEach(button=>button.addEventListener('click',()=>run('modifier.add',{type:button.dataset.modifier})));
$$('[data-panel]').forEach(button=>button.addEventListener('click',()=>{
  $$('.panel-tab').forEach(item=>item.classList.toggle('active',item===button));
  $$('.panel-content').forEach(item=>item.hidden=item.id!==`panel-${button.dataset.panel}`);
  if(matchMedia('(max-width:650px)').matches) $('.properties-panel').classList.add('mobile-open');
}));
$$('[data-transform]').forEach(input=>input.addEventListener('change',()=>run('object.set_transform',{kind:input.dataset.transform,axis:input.dataset.axis,value:input.value})));
$('#pie-menu').addEventListener('click',async event=>{
  const button=event.target.closest('button[data-command]');if(!button)return;
  const command=button.dataset.command;
  if(command==='select_tools'){ui.openPie('selection-tools');return;}
  if(command==='selection_actions'){ui.openPie('selection-actions');return;}
  if(command==='pie_back'){ui.openPie(['structure-types','tree-types','grass-types','rock-types','flower-types'].includes(radialPieMenu.kind)?'surface-types':(['light-types','surface-types'].includes(radialPieMenu.kind)?'add':'selection'));return;}
  if(command==='add_light_menu'){ui.openPie('light-types');return;}
  if(command==='add_surface_menu'){ui.openPie('surface-types');return;}
  if(command==='add_structure_menu'){ui.openPie('structure-types');return;}
  if(command==='add_tree_menu'){ui.openPie('tree-types');return;}
  if(command==='add_grass_menu'){ui.openPie('grass-types');return;}
  if(command==='add_rock_menu'){ui.openPie('rock-types');return;}
  if(command==='add_flower_menu'){ui.openPie('flower-types');return;}
  ui.closePie();
  if(command==='add_camera') await run('scene.camera.add');
  else if(command==='add_ground') await run('scene.ground.add');
  else if(command==='add_water') await run('scene.water.add');
  else if(command.startsWith('add_structure_')) await run('scene.structure.add',{kind:command.slice('add_structure_'.length)});
  else if(command==='add_tree_scatter') await run('scene.tree.scatter', readTreeScatterOptions());
  else if(command==='add_grass_scatter') await run('scene.grass.scatter', readGrassScatterOptions());
  else if(command==='add_grass_tuft') await run('scene.grass.add', { seed: Math.floor(Math.random() * 0xffffffff) });
  else if(command==='add_rock_scatter') await run('scene.rock.scatter', readRockScatterOptions());
  else if(command==='add_flower_scatter') await run('scene.flower.scatter', readFlowerScatterOptions());
  else if(command.startsWith('add_flower_')) await run('scene.flower.add', { kind: command.slice('add_flower_'.length), seed: Math.floor(Math.random() * 0xffffffff) });
  else if(command.startsWith('add_rock_')) await run('scene.rock.add', { kind: command.slice('add_rock_'.length), seed: Math.floor(Math.random() * 0xffffffff) });
  else if(command.startsWith('add_tree_')) await run('scene.tree.add',{kind:command.slice('add_tree_'.length)});
  else if(command.startsWith('add_light_')) await run('scene.light.add',{type:command.slice('add_light_'.length)});
  else if(command.startsWith('add_')) await run('object.add_primitive',{primitive:command.slice(4)});
  else if(command==='toggle_mode') await run('mode.toggle_edit');
  else if(command==='cursor_center') await run('cursor.set',{point:viewport.controls.target.toArray()});
  else if(command==='select_all') await run('mesh.select_all');
  else if(command==='clear_selection') await run('mesh.clear_selection');
  else if(command==='invert_selection') await run('mesh.invert_selection');
  else if(command.startsWith('tool_')) await run('selection.tool.set',{tool:command.slice(5)});
  else if(command==='delete_selected') await run('mesh.delete');
  else if(command==='dissolve_selected') await run('mesh.dissolve');
  else if(command==='edge_loop') await run('mesh.select_edge_loop');
  else if(command==='edge_ring') await run('mesh.select_edge_ring');
  else if(command==='toggle_proportional') await run('transform.proportional_toggle');
  else if(command==='validate_topology') await run('mesh.validate_topology');
  else if(command==='repair_topology') await run('mesh.repair_topology');
  else if(command.startsWith('shade_')) await run('shading.set',{mode:command.slice(6)});
});
$('#shading-btn').addEventListener('click',()=>ui.togglePie('shading'));
$('#desktop-transform-precision-toggle').addEventListener('click',()=>run('transform.modal_precision_toggle'));
$('#desktop-transform-snap-target-toggle').addEventListener('click',()=>run('transform.snap_settings',{settings:{targetMode:cycleTransformSnapTargetMode(modalTransform.transformSnapSettings.targetMode)}}));
$('#numeric-pad').addEventListener('click',async event=>{
  if(modalTransform.active && event.target.closest('#pad-transform-snap-target-toggle')){await run('transform.snap_settings',{settings:{targetMode:cycleTransformSnapTargetMode(modalTransform.transformSnapSettings.targetMode)}});return;}
  if(modalTransform.active && event.target.closest('#pad-transform-precision-toggle')){await run('transform.modal_precision_toggle');return;}
  if(modalTransform.active && event.target.closest('#pad-transform-snap-settings-toggle')){
    transformSnapSettingsOpen=!transformSnapSettingsOpen;
    ui.refreshModal();
    return;
  }
  if(modalTransform.active && event.target.closest('#pad-transform-snap-toggle')){
    await run('transform.snap_settings',{settings:{enabled:!modalTransform.transformSnapSettings.enabled}});
    return;
  }
  if(modalTransform.active && event.target.closest('#pad-transform-orientation')){await run('transform.modal_orientation_toggle');return;}
  if(modalTransform.active && event.target.closest('#pad-proportional-toggle')){await run('transform.proportional_toggle');return;}
  if(faceOperationModal.active){
    const faceKeyButton=event.target.closest('button[data-key]');if(!faceKeyButton)return;const faceKey=faceKeyButton.dataset.key;
    if(faceKey==='enter'){await run('mesh.face_operation_confirm');return;}
    if(faceKey==='escape'){await run('mesh.face_operation_cancel');return;}
    await run('mesh.face_operation_input',{value:faceKey});return;
  }
  if(bevelModal.active){
    const segmentButton=event.target.closest('button[data-bevel-segments]');
    if(segmentButton){await run('mesh.bevel_segments',{delta:Number(segmentButton.dataset.bevelSegments)});return;}
    const profileButton=event.target.closest('button[data-bevel-profile]');
    if(profileButton){await run('mesh.bevel_profile',{delta:Number(profileButton.dataset.bevelProfile)});return;}
    const heightButton=event.target.closest('button[data-bevel-height]');
    if(heightButton){await run('mesh.bevel_height',{delta:Number(heightButton.dataset.bevelHeight)});return;}
    const faceTargetButton=event.target.closest('button[data-bevel-face-target]');
    if(faceTargetButton){await run('mesh.bevel_face_target',{delta:Number(faceTargetButton.dataset.bevelFaceTarget)});return;}
    if(event.target.closest('#pad-bevel-dimension-toggle')){await run('mesh.bevel_dimension_toggle');return;}
    if(event.target.closest('#pad-bevel-mode-toggle')){await run('mesh.bevel_face_mode_toggle');return;}
    const bevelKey=event.target.closest('button[data-key]');if(!bevelKey)return;const key=bevelKey.dataset.key;
    if(key==='enter'){await run('mesh.bevel_confirm');return;}
    if(key==='escape'){await run('mesh.bevel_cancel');return;}
    if(key==='-'){await run('mesh.bevel_segments',{delta:-1});return;}
    await run('mesh.bevel_input',{value:key});return;
  }
  if(loopCutModal.active){
    const countButton=event.target.closest('button[data-cuts]');if(countButton){await run('mesh.loop_cut_count',{delta:Number(countButton.dataset.cuts)});return;}
    const cutButton=event.target.closest('button[data-key]');if(!cutButton)return;const cutKey=cutButton.dataset.key;
    if(cutKey==='enter'){await run('mesh.loop_cut_confirm');return;}
    if(cutKey==='escape'){await run('mesh.loop_cut_cancel');return;}
    if(cutKey==='-'){await run('mesh.loop_cut_nudge',{direction:-1});return;}
    await run('mesh.loop_cut_input',{value:cutKey});return;
  }
  const axisButton=event.target.closest('button[data-axis]');
  if(axisButton){
    await run('transform.modal_axis',{axis:axisButton.dataset.axis,plane:axisButton.dataset.plane==='true'});
    return;
  }
  const button=event.target.closest('button[data-key]');if(!button)return;const key=button.dataset.key;
  if(key==='enter'){await run('transform.modal_confirm');return;}
  if(key==='escape'){await run('transform.modal_cancel');return;}
  await commandBus.dispatch('transform.modal_input',{value:key});
});

const viewportCanvas=viewport.renderer.domElement;
viewportCanvas.addEventListener('wheel',event=>{
  if(faceOperationModal.active){event.preventDefault();commandBus.dispatch('mesh.face_operation_nudge',{direction:event.deltaY<0?1:-1});ui.refreshModal();return;}
  if(bevelModal.active){event.preventDefault();commandBus.dispatch('mesh.bevel_nudge',{direction:event.deltaY<0?1:-1});ui.refreshModal();return;}
  if(modalTransform.active && sceneDocument.mode==='edit' && modalTransform.proportionalSettings.enabled){
    event.preventDefault();
    const current=modalTransform.proportionalSettings.radius;
    const radius=Math.max(0.1,Math.min(25,current*(event.deltaY<0?1.1:1/1.1)));
    commandBus.dispatch('transform.proportional_settings',{settings:{radius}});return;
  }
  if(!loopCutModal.active)return;
  event.preventDefault();
  commandBus.dispatch('mesh.loop_cut_count',{delta:event.deltaY<0?1:-1});
  ui.refreshModal();
},{passive:false});
window.addEventListener('pointermove',event=>{
  if(faceOperationModal.active && (event.target===viewportCanvas || viewportCanvas.contains(event.target))){commandBus.dispatch('mesh.face_operation_pointer',{point:{x:event.clientX,y:event.clientY},fine:event.shiftKey});ui.refreshModal();return;}
  if(bevelModal.active && (event.target===viewportCanvas || viewportCanvas.contains(event.target))){commandBus.dispatch('mesh.bevel_pointer',{point:{x:event.clientX,y:event.clientY},fine:event.shiftKey});ui.refreshModal();return;}
  if(loopCutModal.active && (event.target===viewportCanvas || viewportCanvas.contains(event.target))){commandBus.dispatch('mesh.loop_cut_pointer',{point:{x:event.clientX,y:event.clientY},fine:event.shiftKey});ui.refreshModal();return;}
});
viewportCanvas.addEventListener('contextmenu',event=>{
  if(faceOperationModal.active){event.preventDefault();run('mesh.face_operation_cancel');return;}
  if(bevelModal.active){event.preventDefault();run('mesh.bevel_cancel');return;}
  if(loopCutModal.active){event.preventDefault();run('mesh.loop_cut_cancel');return;}
  if(modalTransform.active){event.preventDefault();run('transform.modal_cancel');}
});
touchController = new TouchController(viewport, notify, () => sceneDocument.getSelectedObjects().length);
touchController.syncObjectSelectionButton();
new SelectionGestureController({viewport,dispatch:(name,payload)=>run(name,payload),getDocument:()=>sceneDocument,notify});
new KeyboardController({viewport,commandBus,modalTransform,loopCutModal,bevelModal,faceOperationModal,getDocument:()=>sceneDocument,ui,notify});
loadingProgress(88, 'Keyboard, pointer and touch controls are ready…');
$('#sw-profile').textContent='Registering…';
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js',{scope:'./'}).then(()=>$('#sw-profile').textContent='Registered').catch(()=>$('#sw-profile').textContent='Unavailable');
} else $('#sw-profile').textContent='Unsupported';

// Recover the last committed scene from this browser before creating the starter cube.
// Scene recovery is separate from OPFS undo snapshots and from the manual GLB export.
loadingProgress(94, 'Checking for your last locally saved scene…');
let recoveredLocalScene = false;
let starterObject = null;
try {
  const recoveryRecord = await sceneAutosave.load();
  if (recoveryRecord?.snapshot) {
    await sceneDocument.restore(recoveryRecord.snapshot);
    await reapplyModifiers();
    recoveredLocalScene = true;
    const target = sceneDocument.activeObject || sceneDocument.objects[0] || null;
    if (target) viewport.frame(target);
    notify(`Recovered your scene · ${sceneDocument.objects.length} object(s)`, 'success');
  }
} catch (error) {
  console.warn('[Bl3nd local scene recovery]', error);
  notify(`Local scene recovery was unavailable: ${error?.message || String(error)}. Starting a new scene.`, 'error');
  try { await sceneDocument.restore({ version: 1, cursor: [0, 0, 0], mode: 'object', pivot: 'median', selectionMode: 'face', nameCounter: 1, activeIndex: -1, selectedIndices: [], objects: [] }); }
  catch (restoreError) { console.error('[Bl3nd recovery cleanup]', restoreError); }
}

if (!recoveredLocalScene) {
  loadingProgress(95, 'Creating the starter object…');
  try {
    starterObject = sceneDocument.addPrimitive('cube');
  } catch (error) {
    console.error('[Bl3nd startup: starter cube creation]', error);
    loading?.fail(error);
    throw new Error(`Starter cube creation failed: ${error?.message || String(error)}`, { cause: error });
  }

  if (!starterObject?.isMesh || !starterObject.userData?.hem) {
    const error = new Error('SceneDocument did not return a valid editable cube mesh.');
    loading?.fail(error);
    throw error;
  }

  starterObject.position.set(0, 0, 0);
  try {
    viewport.frame(starterObject);
  } catch (error) {
    console.error('[Bl3nd startup: starter cube framing]', error);
    notify(`Starter cube created, but auto-framing failed: ${error?.message || String(error)}`, 'error');
  }
}
// The current frame is deliberately session-transient; always evaluate the restored scene at its range start.
const startupAnimationSettings = sceneDocument.getAnimationSettings();
animationCurrentFrame = startupAnimationSettings.startFrame;
sceneDocument.applyTransformAnimation(animationCurrentFrame);
try {
  refresh();
} catch (error) {
  console.error('[Bl3nd startup: initial UI refresh]', error);
  notify(`Scene loaded, but some status panels could not refresh: ${error?.message || String(error)}`, 'error');
}
sceneAutosaveEnabled = true;
scheduleSceneAutosave();
scheduleInactiveMeshOffload();
const flushSceneRecovery = () => {
  if (canPersistScene()) void sceneAutosave.flush(() => sceneDocument.serialize(), canPersistScene);
};
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') flushSceneRecovery();
});
window.addEventListener('pagehide', flushSceneRecovery);
loadingProgress(98, 'Finalizing the workspace and browser storage…');
status(`Ready · ${capabilities.tier} tier · ${viewport.rendererLabel}`);
if(capabilities.storage){
  try{await navigator.storage.persist?.();}catch{/* persistence is browser-managed */}
}
loadingProgress(99, 'All systems initialized…');
loading?.finish();
