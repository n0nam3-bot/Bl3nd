import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { EditModeOverlay } from './EditModeOverlay.js';
import { hasActiveEvaluatedModifiers } from '../core/EditOverlayStyle.js';
import { chooseSelectionViewDirection } from '../core/SelectionView.js';
import { buildTransformGuideGeometry } from '../core/TransformGuideGeometry.js';
import { canStartTransformGesture, isTransformGizmoDrag, isTransformPointerOwner, isTransformGizmoHoverPointer, resolveTransformGestureInterruption, resolveTransformGizmoHandle, resolveTransformGizmoVisualKey, resolveTransformGizmoHitTargets, resolveTransformGuidePointerEvents } from '../core/TransformGizmoInput.js';
import { orbitOffsetBySteps, rotateViewUpByHorizontalSteps } from '../core/ViewportNavigation.js';
import { LocalViewState } from '../core/LocalViewState.js';
import { cameraUnitsPerPixel, orthographicFrustum, orthographicViewHeight, perspectiveDistanceForViewHeight, perspectiveViewHeight } from '../core/CameraProjection.js';
import { createRendererWithFallback } from '../core/RendererSelection.js';
import { chooseGroundGridDetail, STUDIO_KEY_CASTS_SHADOWS, VIEWPORT_STUDIO_LIGHTING } from '../core/ViewportVisualPolicy.js';
import { isGroundObject } from '../core/GroundObject.js';
import { isObjectHierarchyVisible } from '../core/ObjectParenting.js';
import { buildGroundHeightField, buildWaterShorelineAppearanceSamples } from '../core/WaterShorelineFoam.js';
import { GROUND_COVER_LIMITS, createGroundCoverGeometry, generateGroundCoverLayout, normalizeGroundCoverSettings } from '../core/GroundCoverInstances.js';
import { GROUND_COVER_WIND_LIMITS, computeGroundCoverWindAngle, normalizeGroundCoverWindStrength } from '../core/GroundCoverWind.js';
import { GROUND_COVER_ACCENT_LIMITS, generateGroundCoverAccentLayout, createGroundCoverAccentGeometry } from '../core/GroundCoverAccents.js';
import { DEFAULT_SCENE_LIGHTING, STUDIO_ENVIRONMENT_WIDTH, STUDIO_ENVIRONMENT_HEIGHT, createStudioEnvironmentPixels, normalizeSceneLighting, sameSceneLighting } from '../core/SceneLighting.js';
import { resolveViewportScenePick } from '../core/ViewportScenePick.js';
import { computePlanarPolygonCentroid, resolveTransformTargetSnap } from '../core/TransformTargetSnap.js';
import { decodeEnvironmentMapData, inspectRadianceHDRHeader } from '../core/EnvironmentMapAsset.js';
import { WATER_ANIMATION_BOUND_PADDING, WATER_ANIMATION_DEFAULT_SPEED, WATER_ANIMATION_FRAME_INTERVAL_MS, WATER_ANIMATION_MAX_SURFACES, WATER_ANIMATION_VERTEX_BUDGET, advanceWaterAnimationClockState, applyAnimatedWaterFoamColors, applyAnimatedWaterWaveDisplacement, captureWaterSurfaceBaseColors, captureWaterSurfaceBaseHeights, isWaterObject, readWaterAnimationSettings, restoreWaterSurfaceBaseColors, restoreWaterSurfaceBaseHeights, selectAnimatedWaterMeshes } from '../core/WaterObject.js';
import { VEGETATION_WIND_LIMITS, advanceVegetationWindClockState, deriveVegetationWindSeed, applyVegetationWind, captureVegetationWindBaseline, isVegetationWindObject, readVegetationWindSettings, restoreVegetationWindBaseline, selectVegetationWindMeshes } from '../core/VegetationWind.js';

function createRadianceEnvironmentTexture(data) {
  const buffer = decodeEnvironmentMapData(data);
  const dimensions = inspectRadianceHDRHeader(buffer);
  const loader = new RGBELoader();
  loader.setDataType(THREE.HalfFloatType);
  const parsed = loader.parse(buffer);
  if (!parsed || parsed.width !== dimensions.width || parsed.height !== dimensions.height
      || !parsed.data || parsed.data.length !== parsed.width * parsed.height * 4) {
    throw new Error('The HDR decoder returned an invalid environment texture.');
  }
  const texture = new THREE.DataTexture(
    parsed.data,
    parsed.width,
    parsed.height,
    parsed.format || THREE.RGBAFormat,
    parsed.type || THREE.HalfFloatType
  );
  texture.colorSpace = parsed.colorSpace || THREE.LinearSRGBColorSpace;
  texture.mapping = THREE.EquirectangularReflectionMapping;
  texture.flipY = true;
  texture.unpackAlignment = 1;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

function configureRenderer(renderer, pixelRatio, { webgpu = false } = {}) {
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, pixelRatio));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.toneMappingExposure = 1;
  if (renderer.shadowMap) {
    renderer.shadowMap.enabled = true;
    // PCFSoftShadowMap is the existing WebGL2 choice; WebGPU supplies its own
    // shadow filtering path and should retain that backend's default type.
    if (!webgpu) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  return renderer;
}

export class Viewport {
  static async create(container, options = {}) {
    const { pixelRatio = 1.5, webgpuAvailable = false, webgl2Available = true } = options;
    if (!webgpuAvailable && !webgl2Available) {
      throw new Error('This browser does not expose a supported WebGPU or WebGL2 renderer.');
    }

    const selection = await createRendererWithFallback({
      webgpuAvailable,
      createWebGPU: async () => {
        const webgpuModule = await import('three/webgpu');
        const WebGPURenderer = webgpuModule.WebGPURenderer || webgpuModule.default?.WebGPURenderer || webgpuModule.default;
        if (typeof WebGPURenderer !== 'function') throw new Error('The pinned Three.js WebGPU entry does not export WebGPURenderer.');
        const renderer = configureRenderer(new WebGPURenderer({
          antialias: pixelRatio > 1.1,
          alpha: false,
          powerPreference: 'high-performance'
        }), pixelRatio, { webgpu: true });
        try {
          await renderer.init();
          return renderer;
        } catch (error) {
          renderer.dispose?.();
          throw error;
        }
      },
      createWebGL: () => {
        if (!webgl2Available) throw new Error('WebGPU initialization failed and WebGL2 is unavailable.');
        return configureRenderer(new THREE.WebGLRenderer({
          antialias: pixelRatio > 1.1,
          alpha: false,
          powerPreference: 'high-performance'
        }), pixelRatio);
      }
    });

    return new Viewport(container, { ...options, ...selection });
  }

  constructor(container, { pixelRatio = 1.5, onSelect, onSelectLight, onSelectBone, canSelectBone, onCursor, onStatus, onProjectionChange, renderer, backend = 'WebGL2', fallbackReason = null } = {}) {
    this.container = container; this.onSelect = onSelect; this.onSelectLight = onSelectLight; this.onSelectBone = onSelectBone; this.canSelectBone = canSelectBone; this.onCursor = onCursor; this.onStatus = onStatus; this.onProjectionChange = onProjectionChange;
    this.cursorSnapMode = false;
    this.cursorSnapPointerId = null;
    this.onCursorSnap = null;
    this.onCursorSnapModeChange = null;
    this.surfaceAlignMode = false;
    this.surfaceAlignPointerId = null;
    this.onSurfaceAlign = null;
    this.onSurfaceAlignModeChange = null;
    this.perspectiveFov = 48;
    this.editOverlay = null;
    this.editOverlays = new Map();
    this.selectionTool = 'tap';
    this.sculptModeEnabled = false;
    this.groundPaintModeEnabled = false;
    this.groundPaintPointerId = null;
    this.onGroundPaintPointerStart = null;
    this.onGroundPaintPointerMove = null;
    this.onGroundPaintPointerEnd = null;
    this.onGroundPaintPointerCancel = null;
    this.groundPaintCursor = document.createElement('div');
    this.groundPaintCursor.className = 'ground-paint-cursor';
    this.groundPaintCursor.hidden = true;
    this.container.appendChild(this.groundPaintCursor);
    this.groundPaintPointerMove = event => {
      if (this.groundPaintPointerId === null || event.pointerId !== this.groundPaintPointerId) return;
      event.preventDefault();
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.onGroundPaintPointerMove?.(event);
    };
    this.groundPaintPointerEnd = event => {
      if (this.groundPaintPointerId === null || event.pointerId !== this.groundPaintPointerId) return;
      const pointerId = this.groundPaintPointerId;
      this.groundPaintPointerId = null;
      this.hideGroundPaintCursor();
      this.onGroundPaintPointerEnd?.(event, pointerId);
    };
    this.groundPaintPointerCancel = event => {
      if (this.groundPaintPointerId === null || event.pointerId !== this.groundPaintPointerId) return;
      const pointerId = this.groundPaintPointerId;
      this.groundPaintPointerId = null;
      this.hideGroundPaintCursor();
      this.onGroundPaintPointerCancel?.(event, pointerId);
    };
    window.addEventListener('pointermove', this.groundPaintPointerMove, { capture: true, passive: false });
    window.addEventListener('pointerup', this.groundPaintPointerEnd, true);
    window.addEventListener('pointercancel', this.groundPaintPointerCancel, true);
    this.sculptPointerId = null;
    this.onSculptPointerStart = null;
    this.onSculptPointerMove = null;
    this.onSculptPointerEnd = null;
    this.onSculptPointerCancel = null;
    this.sculptPointerMove = event => {
      if (this.sculptPointerId === null || event.pointerId !== this.sculptPointerId) return;
      event.preventDefault();
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.onSculptPointerMove?.(event);
    };
    this.sculptPointerEnd = event => {
      if (this.sculptPointerId === null || event.pointerId !== this.sculptPointerId) return;
      const pointerId = this.sculptPointerId;
      this.sculptPointerId = null;
      this.onSculptPointerEnd?.(event, pointerId);
    };
    this.sculptPointerCancel = event => {
      if (this.sculptPointerId === null || event.pointerId !== this.sculptPointerId) return;
      const pointerId = this.sculptPointerId;
      this.sculptPointerId = null;
      this.onSculptPointerCancel?.(event, pointerId);
    };
    window.addEventListener('pointermove', this.sculptPointerMove, { capture: true, passive: false });
    window.addEventListener('pointerup', this.sculptPointerEnd, true);
    window.addEventListener('pointercancel', this.sculptPointerCancel, true);
    this.onSelectionGestureStart = null;
    this.onBeforePick = null;
    this.scene = new THREE.Scene(); this.scene.background = new THREE.Color(0x252a33);
    this.animationMotionPathGroup = null;
    this.camera = new THREE.PerspectiveCamera(this.perspectiveFov, 1, 0.05, 2000); this.camera.up.set(0,0,1); this.camera.position.set(7, -9, 7);
    this.cameraView = null;
    this.cameraNavigationState = null;
    this.onCameraViewChange = null;
    this.localViewState = new LocalViewState();
    this.onLocalViewChange = null;
    if (!renderer) throw new Error('Viewport must be created through Viewport.create() so renderer initialization completes before startup.');
    this.renderer = renderer;
    this.transformGizmoHitTargets = resolveTransformGizmoHitTargets({
      coarsePointer: window.matchMedia?.('(pointer: coarse)')?.matches === true,
      maxTouchPoints: navigator.maxTouchPoints || 0
    });
    // Bounding BoxHelpers depend on object transforms/geometry, not the camera.
    // Recompute only after an explicit scene-transform invalidation.
    this.selectionOutlinesDirty = true;
    this.rendererBackend = backend;
    this.rendererFallbackReason = fallbackReason;
    this.rendererLabel = backend === 'WebGPU' ? 'WebGPU' : fallbackReason ? 'WebGL2 · WebGPU fallback' : 'WebGL2';
    this.container.appendChild(this.renderer.domElement);
    this.transformGuideSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    this.transformGuideSvg.classList.add('transform-guide');
    this.transformGuideSvg.setAttribute('aria-hidden', 'true');
    this.transformGuideSvg.setAttribute('hidden', '');
    this.transformGuideSvg.style.pointerEvents = 'none';
    this.transformGuideSvg.addEventListener('pointerdown', event => this.onTransformGuidePointerDown(event));
    this.transformGuideSvg.addEventListener('pointerleave', event => this.onTransformGuidePointerLeave(event));
    this.transformGizmoHoverKey = null;
    this.transformGuidePointerMove = event => this.onTransformGuidePointerMove(event);
    this.transformGuidePointerUp = event => this.onTransformGuidePointerUp(event);
    this.transformGuidePointerCancel = event => this.onTransformGuidePointerCancel(event);
    this.modalTransformPointerId = null;
    this.gizmoPointer = null;
    this.modalTransformPointerMove = event => {
      if (!this.modalOperationActive || !isTransformPointerOwner(this.modalTransformPointerId, event)) return;
      event.preventDefault();
      this.onModalTransformPointerMove?.({ x: event.clientX, y: event.clientY }, event);
    };
    this.modalTransformPointerEnd = event => {
      if (!isTransformPointerOwner(this.modalTransformPointerId, event)) return;
      this.modalTransformPointerId = null;
      this.onModalTransformPointerEnd?.({ x: event.clientX, y: event.clientY }, event);
    };
    this.transformGestureInterrupted = event => {
      const interruption = resolveTransformGestureInterruption(event, {
        modalPointerId: this.modalTransformPointerId,
        gizmoPointerId: this.gizmoPointer?.pointerId ?? null,
        visibilityState: document.visibilityState
      });
      if (!interruption) return;
      if (interruption.reason === 'blur' || interruption.reason === 'visibilitychange') {
        this.resetTransformPointerOwners();
        for (const pointerId of interruption.pointerIds) this.activeTouchPointers?.delete(pointerId);
        if (interruption.pointerIds.some(pointerId => this.downPoint?.pointerId === pointerId)) this.downPoint = null;
      } else {
        const pointerId = interruption.pointerIds[0];
        this.resetTransformPointerOwners(pointerId);
        this.activeTouchPointers?.delete(pointerId);
        if (this.downPoint?.pointerId === pointerId) this.downPoint = null;
      }
      this.onTransformGestureInterrupted?.(interruption);
    };
    window.addEventListener('pointermove', this.transformGuidePointerMove, { passive: false });
    // Capture at window level so another overlay cannot swallow a viewport drag.
    window.addEventListener('pointermove', this.modalTransformPointerMove, { capture: true, passive: false });
    window.addEventListener('pointerup', this.transformGuidePointerUp);
    window.addEventListener('pointerup', this.modalTransformPointerEnd, true);
    window.addEventListener('pointercancel', this.transformGuidePointerCancel);
    // Route cancelled/lost captures from either gesture path through one rollback handler.
    window.addEventListener('pointercancel', this.transformGestureInterrupted, true);
    window.addEventListener('lostpointercapture', this.transformGestureInterrupted, true);
    window.addEventListener('blur', this.transformGestureInterrupted);
    document.addEventListener('visibilitychange', this.transformGestureInterrupted);
    this.container.appendChild(this.transformGuideSvg);
    this.transformGuideState = null;
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.075;
    this.controls.addEventListener('change', () => {
      if (this.transformGuideState) this.updateTransformGuide(this.transformGuideState);
    });
    this.controls.target.set(0, 0, 0);
    this.controls.enableRotate = true;
    this.controls.enableZoom = true;
    this.controls.enablePan = true;
    this.controls.rotateSpeed = 0.85;
    this.controls.zoomSpeed = 0.9;
    this.controls.panSpeed = 0.9;
    this.controls.screenSpacePanning = true;
    this.controls.minDistance = 0.15;
    this.controls.maxDistance = 2500;
    this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;
    this.controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
    this.controls.touches.ONE = THREE.TOUCH.ROTATE;
    this.controls.touches.TWO = THREE.TOUCH.DOLLY_PAN;
    this.activeTouchPointers = new Set();
    this.lastPointer = null;
    this.raycaster = new THREE.Raycaster(); this.pointer = new THREE.Vector2();
    this.clock = new THREE.Clock();
    this.waterAnimationMeshes = [];
    this.waterShorelineGrounds = [];
    this.waterAnimationLastScan = -Infinity;
    this.waterAnimationLastUpdate = -Infinity;
    this.waterAnimationExportPaused = false;
    this.waterAnimationExpandedGeometries = new WeakSet();
    this.waterAnimationBasePositions = new WeakMap();
    this.waterAnimationBaseColors = new WeakMap();
    this.waterAnimationOriginalVertexColors = new WeakMap();
    this.waterAnimationDeformedGeometries = new WeakSet();
    this.waterAnimationClocks = new WeakMap();
    this.groundCoverLastScan = -Infinity;
    this.groundCoverWindLastUpdate = -Infinity;
    this.groundCoverWindExportPaused = false;
    this.groundCoverWindScratch = null;
    this.groundCoverInstances = new Map();
    this.groundCoverResources = new Map();
    this.groundCoverAccentResources = new Map();
    this.vegetationWindMeshes = [];
    this.vegetationWindLastScan = -Infinity;
    this.vegetationWindLastUpdate = -Infinity;
    this.vegetationWindExportPaused = false;
    this.vegetationWindBaseGeometry = new WeakMap();
    this.vegetationWindDeformedGeometries = new WeakSet();
    this.vegetationWindClocks = new WeakMap();
    this.running = true;
    this.renderCaptureActive = false;
    this.renderCaptureResizePending = false;
    this.setupStage(); this.resizeObserver = new ResizeObserver(() => this.resize()); this.resizeObserver.observe(container); this.resize();
    this.trackPointer = event => {
      // During a transform modal, only its initiating pointer may update
      // the remembered position; extra touches cannot overwrite its origin.
      if (this.modalOperationActive && !isTransformPointerOwner(this.modalTransformPointerId, event)) return;
      this.lastPointer = { x: event.clientX, y: event.clientY };
    };
    window.addEventListener('pointermove', this.trackPointer, { passive: true });
    this.renderer.domElement.addEventListener('pointerdown', e => this.onPointerDown(e), { capture: true });
    this.renderer.domElement.addEventListener('pointerup', e => this.onPointerUp(e));
    this.viewportPickPointerInterrupted = event => {
      this.activeTouchPointers.delete(event.pointerId);
      if (this.cursorSnapPointerId === event.pointerId) this.cursorSnapPointerId = null;
      if (this.surfaceAlignPointerId === event.pointerId) this.surfaceAlignPointerId = null;
      if (this.downPoint?.pointerId === event.pointerId) this.downPoint = null;
    };
    this.renderer.domElement.addEventListener('pointercancel', this.viewportPickPointerInterrupted);
    this.renderer.domElement.addEventListener('lostpointercapture', this.viewportPickPointerInterrupted);
    this.renderer.domElement.addEventListener('contextmenu', e => e.preventDefault());
    this.animate();
  }

  setupStage() {
    const lighting = VIEWPORT_STUDIO_LIGHTING;
    const hemi = new THREE.HemisphereLight(lighting.hemisphere.skyColor, lighting.hemisphere.groundColor, lighting.hemisphere.intensity); hemi.position.set(0,0,1); this.scene.add(hemi);
    const key = new THREE.DirectionalLight(lighting.key.color, lighting.key.intensity); key.position.set(6,-5,9); key.castShadow = STUDIO_KEY_CASTS_SHADOWS; this.scene.add(key);
    const fill = new THREE.DirectionalLight(lighting.fill.color, lighting.fill.intensity); fill.position.set(-7,4,5); this.scene.add(fill);
    this.stageLights = { hemisphere: hemi, key, fill };
    this.customEnvironmentTexture = null;
    const environment = new THREE.DataTexture(
      createStudioEnvironmentPixels(DEFAULT_SCENE_LIGHTING),
      STUDIO_ENVIRONMENT_WIDTH,
      STUDIO_ENVIRONMENT_HEIGHT,
      THREE.RGBAFormat,
      THREE.UnsignedByteType
    );
    environment.mapping = THREE.EquirectangularReflectionMapping;
    environment.colorSpace = THREE.SRGBColorSpace;
    environment.wrapS = THREE.RepeatWrapping;
    environment.wrapT = THREE.ClampToEdgeWrapping;
    environment.magFilter = THREE.LinearFilter;
    environment.minFilter = THREE.LinearFilter;
    environment.generateMipmaps = false;
    environment.flipY = true;
    environment.needsUpdate = true;
    this.studioEnvironmentTexture = environment;
    this.scene.environment = environment;
    this.scene.environmentIntensity = DEFAULT_SCENE_LIGHTING.environmentIntensity;
    this.setLightingSettings(DEFAULT_SCENE_LIGHTING);
    // Keep the work-plane reference visible from both sides, but use a coarse
    // underside grid so the floor does not dominate the viewport when viewed
    // from below. Both LODs cover the same world area; only line density changes.
    const configureGrid = grid => {
      grid.rotation.x = Math.PI / 2;
      grid.position.z = -0.002;
      grid.frustumCulled = true;
      for (const material of Array.isArray(grid.material) ? grid.material : [grid.material]) {
        material.depthWrite = false;
        material.toneMapped = false;
      }
      return grid;
    };
    this.gridFine = configureGrid(new THREE.GridHelper(100, 50, 0x6d7785, 0x424a56));
    this.gridCoarse = configureGrid(new THREE.GridHelper(100, 10, 0x7f8b9b, 0x515c6b));
    this.gridFine.name = 'XY Work Grid · Fine';
    this.gridCoarse.name = 'XY Work Grid · Coarse';
    this.grid = this.gridFine;
    this.gridDetail = null;
    this.scene.add(this.gridFine, this.gridCoarse);
    this.updateGroundGridDetail(true);
    this.axes = new THREE.AxesHelper(2.5); this.scene.add(this.axes);
  }

  setLightingSettings(settings) {
    const normalized = normalizeSceneLighting(settings);
    if (!this.stageLights) return normalized;
    if (this.lightingSettings && sameSceneLighting(normalized, this.lightingSettings)) return normalized;
    const previous = this.lightingSettings;
    const previousEnvironmentData = previous?.environmentMapData || '';
    if (normalized.environmentMapData !== previousEnvironmentData) {
      const nextEnvironment = normalized.environmentMapData
        ? createRadianceEnvironmentTexture(normalized.environmentMapData)
        : null;
      const oldEnvironment = this.customEnvironmentTexture;
      this.customEnvironmentTexture = nextEnvironment;
      oldEnvironment?.dispose();
    }
    const environmentPaletteChanged = Boolean(previous) && (
      previous.hemisphereSkyColor !== normalized.hemisphereSkyColor
      || previous.hemisphereGroundColor !== normalized.hemisphereGroundColor
      || previous.keyColor !== normalized.keyColor
      || previous.fillColor !== normalized.fillColor
    );
    if (environmentPaletteChanged && this.studioEnvironmentTexture?.image?.data) {
      const pixels = createStudioEnvironmentPixels(normalized);
      const target = this.studioEnvironmentTexture.image.data;
      if (target.length === pixels.length) {
        target.set(pixels);
        this.studioEnvironmentTexture.needsUpdate = true;
      }
    }
    const activeEnvironment = this.customEnvironmentTexture || this.studioEnvironmentTexture;
    this.scene.environment = normalized.environmentIntensity > 0 ? activeEnvironment : null;
    this.scene.environmentIntensity = normalized.environmentIntensity;
    this.scene.environmentRotation.set(0, normalized.environmentRotation * Math.PI / 180, 0);
    this.stageLights.hemisphere.intensity = normalized.hemisphereIntensity;
    this.stageLights.hemisphere.color.setHex(normalized.hemisphereSkyColor);
    this.stageLights.hemisphere.groundColor.setHex(normalized.hemisphereGroundColor);
    this.stageLights.key.intensity = normalized.keyIntensity;
    this.stageLights.key.color.setHex(normalized.keyColor);
    this.stageLights.key.position.set(...normalized.keyPosition);
    this.stageLights.fill.intensity = normalized.fillIntensity;
    this.stageLights.fill.color.setHex(normalized.fillColor);
    this.stageLights.key.updateMatrixWorld(true);
    this.renderer.shadowMap && (this.renderer.shadowMap.needsUpdate = true);
    this.lightingSettings = normalized;
    return normalized;
  }

  validateEnvironmentMapData(data) {
    const texture = createRadianceEnvironmentTexture(data);
    texture.dispose();
    return true;
  }

  advanceAnimatedWaterClock(mesh, timestamp, enabled, speed) {
    const next = advanceWaterAnimationClockState(this.waterAnimationClocks.get(mesh), timestamp, enabled, speed);
    this.waterAnimationClocks.set(mesh, next);
    return next.phaseSeconds;
  }

  resetAnimatedWaterClockTimestamps(timestamp = performance.now()) {
    for (const mesh of this.waterAnimationMeshes) {
      const clock = this.waterAnimationClocks.get(mesh);
      if (clock) this.waterAnimationClocks.set(mesh, { ...clock, lastTimestamp: timestamp });
    }
  }

  prepareAnimatedWaterSurface(mesh) {
    const geometry = mesh?.geometry;
    if (!geometry || !this.captureAnimatedWaterBaseline(mesh)) return false;
    let colors = geometry.getAttribute?.('color');
    const positions = geometry.getAttribute?.('position');
    if (!colors && positions?.count >= 3) {
      const values = new Float32Array(positions.count * 3);
      values.fill(1);
      colors = new THREE.Float32BufferAttribute(values, 3);
      geometry.setAttribute('color', colors);
    }
    if (!colors || colors.itemSize !== 3 || colors.count !== positions?.count) return false;
    if (!this.waterAnimationBaseColors.has(geometry)) {
      const baselineColors = captureWaterSurfaceBaseColors(colors);
      if (!baselineColors) return false;
      this.waterAnimationBaseColors.set(geometry, baselineColors);
    }
    const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    let originalVertexColors = this.waterAnimationOriginalVertexColors.get(geometry);
    if (!originalVertexColors) {
      originalVertexColors = new Map();
      this.waterAnimationOriginalVertexColors.set(geometry, originalVertexColors);
    }
    for (const material of materials) {
      if (!material) continue;
      if (!originalVertexColors.has(material)) originalVertexColors.set(material, material.vertexColors === true);
      if (material.vertexColors !== true) {
        material.vertexColors = true;
        material.needsUpdate = true;
      }
    }
    if (!this.waterAnimationExpandedGeometries.has(geometry)) {
      if (!geometry.boundingSphere) geometry.computeBoundingSphere?.();
      if (geometry.boundingSphere) geometry.boundingSphere.radius += WATER_ANIMATION_BOUND_PADDING;
      this.waterAnimationExpandedGeometries.add(geometry);
    }
    return true;
  }

  getGroundCoverResources(style) {
    const key = String(style || 'meadow');
    let resources = this.groundCoverResources.get(key);
    if (resources) return resources;
    const geometry = createGroundCoverGeometry(THREE, key);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.94,
      metalness: 0,
      side: THREE.DoubleSide,
      vertexColors: true
    });
    resources = { geometry, material };
    this.groundCoverResources.set(key, resources);
    return resources;
  }

  getGroundCoverAccentResources(style, kind) {
    const key = `${String(style || 'meadow')}:${String(kind || 'flower')}`;
    let resources = this.groundCoverAccentResources.get(key);
    if (resources) return resources;
    const geometry = createGroundCoverAccentGeometry(THREE, kind, style);
    const material = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: kind === 'stone' ? 0.88 : 0.9,
      metalness: 0,
      side: THREE.DoubleSide,
      vertexColors: kind === 'flower'
    });
    resources = { geometry, material };
    this.groundCoverAccentResources.set(key, resources);
    return resources;
  }

  removeGroundCoverVisual(ground) {
    const record = this.groundCoverInstances.get(ground);
    if (!record) return false;
    if (record.mesh) {
      this.scene.remove(record.mesh);
      record.mesh.count = 0;
      record.mesh.dispose?.();
    }
    for (const mesh of record.accentMeshes || []) {
      this.scene.remove(mesh);
      mesh.count = 0;
      mesh.dispose?.();
    }
    this.groundCoverInstances.delete(ground);
    return true;
  }

  buildGroundCoverVisual(ground, field, settings, signature, maxInstances = GROUND_COVER_LIMITS.maxInstancesPerGround) {
    const safeMaximum = Math.max(0, Math.min(GROUND_COVER_LIMITS.maxInstancesPerGround, Math.trunc(Number(maxInstances) || 0)));
    if (!safeMaximum) return null;
    const accentMaximum = settings.accentsEnabled
      ? Math.min(GROUND_COVER_ACCENT_LIMITS.maxPerGround, Math.floor(safeMaximum * GROUND_COVER_ACCENT_LIMITS.maxFraction))
      : 0;
    const accents = accentMaximum ? generateGroundCoverAccentLayout(field, settings, { maxInstances: accentMaximum }) : [];
    const layout = generateGroundCoverLayout(field, settings, { maxInstances: Math.max(0, safeMaximum - accents.length) });
    if (!layout.length && !accents.length) return null;
    const determinant = ground.matrixWorld.determinant();
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-10) return null;
    const normalMatrix = new THREE.Matrix3().getNormalMatrix(ground.matrixWorld);
    const worldScale = ground.getWorldScale?.(new THREE.Vector3()) || new THREE.Vector3(1, 1, 1);
    if (![worldScale.x, worldScale.y, worldScale.z].every(value => Number.isFinite(value) && Math.abs(value) >= 1e-5)) return null;
    const scaleX = Math.max(0.08, Math.min(6, Math.abs(worldScale.x)));
    const scaleY = Math.max(0.08, Math.min(6, Math.abs(worldScale.y)));
    const scaleZ = Math.max(0.08, Math.min(6, Math.abs(worldScale.z)));
    const up = new THREE.Vector3(0, 0, 1);
    const yawRotation = new THREE.Quaternion();
    const orientation = new THREE.Quaternion();
    const worldNormal = new THREE.Vector3();
    const worldPosition = new THREE.Vector3();
    const dummy = new THREE.Object3D();
    const instanceColor = new THREE.Color();
    let instances = null;
    let placedCount = 0;
    if (layout.length) {
      const resources = this.getGroundCoverResources(settings.style);
      instances = new THREE.InstancedMesh(resources.geometry, resources.material, layout.length);
      instances.name = `Ground Cover · ${ground.name || 'Ground'}`;
      instances.castShadow = false;
      instances.receiveShadow = false;
      instances.frustumCulled = true;
      instances.userData.bl3ndRenderOnlyGroundCover = true;
      instances.raycast = () => {};
      for (let index = 0; index < layout.length; index++) {
        const item = layout[index];
        worldPosition.set(item.x, item.y, item.z).applyMatrix4(ground.matrixWorld);
        worldNormal.set(item.nx, item.ny, item.nz).applyMatrix3(normalMatrix).normalize();
        if (!Number.isFinite(worldNormal.lengthSq()) || worldNormal.lengthSq() < 1e-8
            || ![worldPosition.x, worldPosition.y, worldPosition.z].every(Number.isFinite)) continue;
        worldPosition.addScaledVector(worldNormal, GROUND_COVER_LIMITS.surfaceOffset);
        orientation.setFromUnitVectors(up, worldNormal);
        yawRotation.setFromAxisAngle(up, item.yaw);
        orientation.multiply(yawRotation);
        dummy.position.copy(worldPosition);
        dummy.quaternion.copy(orientation);
        const width = item.widthScale;
        dummy.scale.set(scaleX * width, scaleY * width, scaleZ * item.heightScale);
        dummy.updateMatrix();
        instances.setMatrixAt(placedCount, dummy.matrix);
        instanceColor.setHex(item.color, THREE.SRGBColorSpace);
        instances.setColorAt(placedCount, instanceColor);
        placedCount++;
      }
      instances.count = placedCount;
      if (!placedCount) {
        instances.dispose?.();
        instances = null;
      } else {
        instances.instanceMatrix.needsUpdate = true;
        if (instances.instanceColor) instances.instanceColor.needsUpdate = true;
        instances.computeBoundingSphere?.();
        if (instances.boundingSphere) instances.boundingSphere.radius += 0.22;
        this.scene.add(instances);
      }
    }

    const accentMeshes = [];
    for (const kind of ['flower', 'stone']) {
      const items = accents.filter(item => item.kind === kind);
      if (!items.length) continue;
      const resources = this.getGroundCoverAccentResources(settings.style, kind);
      const accentMesh = new THREE.InstancedMesh(resources.geometry, resources.material, items.length);
      accentMesh.name = `Ground Cover ${kind === 'flower' ? 'Flowers' : 'Stones'} · ${ground.name || 'Ground'}`;
      accentMesh.castShadow = false;
      accentMesh.receiveShadow = false;
      accentMesh.frustumCulled = true;
      accentMesh.userData.bl3ndRenderOnlyGroundCoverAccent = kind;
      accentMesh.raycast = () => {};
      let accentPlaced = 0;
      for (const item of items) {
        worldPosition.set(item.x, item.y, item.z).applyMatrix4(ground.matrixWorld);
        worldNormal.set(item.nx, item.ny, item.nz).applyMatrix3(normalMatrix).normalize();
        if (!Number.isFinite(worldNormal.lengthSq()) || worldNormal.lengthSq() < 1e-8
            || ![worldPosition.x, worldPosition.y, worldPosition.z].every(Number.isFinite)) continue;
        worldPosition.addScaledVector(worldNormal, GROUND_COVER_ACCENT_LIMITS.surfaceOffset);
        orientation.setFromUnitVectors(up, worldNormal);
        yawRotation.setFromAxisAngle(up, item.yaw);
        orientation.multiply(yawRotation);
        dummy.position.copy(worldPosition);
        dummy.quaternion.copy(orientation);
        if (kind === 'flower') {
          const flowerScale = item.scale;
          dummy.scale.set(scaleX * flowerScale, scaleY * flowerScale, scaleZ * flowerScale);
        } else {
          const stoneScale = item.scale * GROUND_COVER_ACCENT_LIMITS.stoneRadius;
          dummy.scale.set(scaleX * stoneScale, scaleY * stoneScale, scaleZ * stoneScale);
        }
        dummy.updateMatrix();
        accentMesh.setMatrixAt(accentPlaced, dummy.matrix);
        instanceColor.setHex(item.color, THREE.SRGBColorSpace);
        accentMesh.setColorAt(accentPlaced, instanceColor);
        accentPlaced++;
      }
      accentMesh.count = accentPlaced;
      if (!accentPlaced) {
        accentMesh.dispose?.();
        continue;
      }
      accentMesh.instanceMatrix.needsUpdate = true;
      if (accentMesh.instanceColor) accentMesh.instanceColor.needsUpdate = true;
      accentMesh.computeBoundingSphere?.();
      if (accentMesh.boundingSphere) accentMesh.boundingSphere.radius += 0.12;
      this.scene.add(accentMesh);
      accentMeshes.push(accentMesh);
    }
    const grassCount = instances?.count || 0;
    const accentCount = accentMeshes.reduce((sum, mesh) => sum + (mesh.count || 0), 0);
    if (!grassCount && !accentCount) return null;
    return {
      mesh: instances, accentMeshes, signature, count: grassCount + accentCount, ground,
      baseMatrices: instances ? Float32Array.from(instances.instanceMatrix.array) : new Float32Array(),
      windActive: false
    };
  }

  invalidateGroundCoverRegistry() {
    this.groundCoverLastScan = -Infinity;
  }

  refreshGroundCoverRegistry(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    if (now - this.groundCoverLastScan < 400) return this.groundCoverInstances;
    this.groundCoverLastScan = now;
    const visibleGrounds = new Set();
    let eligibleGroundCount = 0;
    let totalInstances = 0;
    this.scene.traverse(ground => {
      if (!ground?.isMesh || !isGroundObject(ground) || !this.isViewportObjectVisible(ground)) return;
      const settings = normalizeGroundCoverSettings(ground.userData?.bl3ndGroundCoverSettings);
      if (!settings.enabled || eligibleGroundCount >= GROUND_COVER_LIMITS.maxGrounds) return;
      const positions = ground.userData?.hem?.positions;
      if (!Array.isArray(positions) || positions.length < 9 || positions.length > 2500) return;
      const field = buildGroundHeightField(positions, { maxVertices: 2500, maxAxis: 65 });
      if (!field) return;
      ground.updateWorldMatrix?.(true, false);
      const elements = ground.matrixWorld?.elements;
      if (!elements || elements.length !== 16 || !elements.every(Number.isFinite)) return;
      eligibleGroundCount++;
      const transformKey = elements.map(value => Number(value).toFixed(5)).join(',');
      // Ground terrain profiles edit the existing Half-Edge position array in
      // place, so geometry UUID/vertex count alone cannot invalidate the cover.
      let terrainHash = 2166136261;
      for (const point of positions) {
        for (let axis = 0; axis < 3; axis++) {
          terrainHash ^= Math.round(Number(point?.[axis]) * 10000) | 0;
          terrainHash = Math.imul(terrainHash, 16777619);
        }
      }
      const signature = `${ground.geometry?.uuid || ''}|${settings.style}|${settings.density}|${settings.seed}|${settings.accentsEnabled ? 1 : 0}|${transformKey}|${positions.length}|${terrainHash >>> 0}`;
      const current = this.groundCoverInstances.get(ground);
      if (current?.signature === signature) {
        visibleGrounds.add(ground);
        totalInstances += current.count;
        return;
      }
      this.removeGroundCoverVisual(ground);
      const remaining = Math.max(0, GROUND_COVER_LIMITS.maxTotalInstances - totalInstances);
      if (!remaining) return;
      const next = this.buildGroundCoverVisual(ground, field, settings, signature, remaining);
      if (next) {
        this.groundCoverInstances.set(ground, next);
        visibleGrounds.add(ground);
        totalInstances += next.count;
      }
    });
    for (const ground of [...this.groundCoverInstances.keys()]) {
      if (!visibleGrounds.has(ground)) this.removeGroundCoverVisual(ground);
    }
    return this.groundCoverInstances;
  }

  updateAnimatedGroundCoverWind(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    if (now - this.groundCoverWindLastUpdate < GROUND_COVER_WIND_LIMITS.frameIntervalMs) return 0;
    this.groundCoverWindLastUpdate = now;
    if (!this.groundCoverWindScratch) {
      this.groundCoverWindScratch = {
        matrix: new THREE.Matrix4(),
        position: new THREE.Vector3(),
        baseQuaternion: new THREE.Quaternion(),
        finalQuaternion: new THREE.Quaternion(),
        scale: new THREE.Vector3(),
        leanQuaternion: new THREE.Quaternion(),
        windAxis: new THREE.Vector3(0, 1, 0),
        compose: new THREE.Matrix4()
      };
    }
    const scratch = this.groundCoverWindScratch;
    const canAnimate = this.running && !this.editOverlay && !this.groundCoverWindExportPaused;
    let updated = 0;
    for (const record of this.groundCoverInstances.values()) {
      const mesh = record?.mesh;
      if (!mesh?.parent || !record.baseMatrices || !mesh.instanceMatrix?.array) continue;
      const settings = normalizeGroundCoverSettings(record.ground?.userData?.bl3ndGroundCoverSettings);
      const strength = canAnimate ? normalizeGroundCoverWindStrength(settings.windStrength) : 0;
      if (strength <= 0) {
        if (record.windActive) {
          mesh.instanceMatrix.array.set(record.baseMatrices);
          mesh.instanceMatrix.needsUpdate = true;
          record.windActive = false;
          updated += mesh.count || 0;
        }
        continue;
      }
      const base = record.baseMatrices;
      for (let index = 0; index < mesh.count; index++) {
        scratch.matrix.fromArray(base, index * 16);
        scratch.matrix.decompose(scratch.position, scratch.baseQuaternion, scratch.scale);
        const angle = computeGroundCoverWindAngle({
          x: scratch.position.x, y: scratch.position.y, index,
          timeSeconds: now * 0.001, strength
        });
        scratch.leanQuaternion.setFromAxisAngle(scratch.windAxis, angle);
        scratch.finalQuaternion.copy(scratch.baseQuaternion).premultiply(scratch.leanQuaternion);
        scratch.compose.compose(scratch.position, scratch.finalQuaternion, scratch.scale);
        mesh.setMatrixAt(index, scratch.compose);
      }
      mesh.instanceMatrix.needsUpdate = true;
      record.windActive = true;
      updated += mesh.count || 0;
    }
    return updated;
  }

  refreshAnimatedWaterSurfaceRegistry(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    if (now - this.waterAnimationLastScan < 500) return this.waterAnimationMeshes;
    this.waterAnimationLastScan = now;
    const candidates = [];
    const groundCandidates = [];
    let groundVertexBudget = 0;
    this.scene.traverse(object => {
      if (!object?.isMesh) return;
      if (!this.isViewportObjectVisible(object)) return;
      if (isWaterObject(object)) {
        candidates.push(object);
        return;
      }
      if (!isGroundObject(object) || groundCandidates.length >= 4) return;
      const positions = object.userData?.hem?.positions;
      const count = Array.isArray(positions) ? positions.length : 0;
      if (count < 9 || groundVertexBudget + count > 10000) return;
      const field = buildGroundHeightField(positions);
      if (!field) return;
      groundVertexBudget += count;
      groundCandidates.push({ mesh: object, field });
    });
    this.waterShorelineGrounds = groundCandidates;
    const previousMeshes = new Set(this.waterAnimationMeshes);
    this.waterAnimationMeshes = selectAnimatedWaterMeshes(candidates, {
      maxSurfaces: WATER_ANIMATION_MAX_SURFACES,
      vertexBudget: WATER_ANIMATION_VERTEX_BUDGET
    });
    for (const mesh of this.waterAnimationMeshes) {
      if (!previousMeshes.has(mesh)) {
        const clock = this.waterAnimationClocks.get(mesh);
        if (clock) this.waterAnimationClocks.set(mesh, { ...clock, lastTimestamp: now });
      }
      this.prepareAnimatedWaterSurface(mesh);
    }
    return this.waterAnimationMeshes;
  }

  getWaterShorelineGroundEntries(waterMesh) {
    if (!waterMesh || !this.waterShorelineGrounds?.length) return [];
    waterMesh.updateWorldMatrix?.(true, false);
    const waterQuaternion = waterMesh.getWorldQuaternion?.(new THREE.Quaternion());
    if (!waterQuaternion) return [];
    const worldUp = new THREE.Vector3(0, 0, 1);
    const waterUp = worldUp.clone().applyQuaternion(waterQuaternion).normalize();
    if (!Number.isFinite(waterUp.z) || waterUp.z < 0.995) return [];
    const waterScale = waterMesh.getWorldScale?.(new THREE.Vector3());
    if (!waterScale || Math.abs(waterScale.x) <= 1e-5 || Math.abs(waterScale.y) <= 1e-5) return [];
    const entries = [];
    for (const item of this.waterShorelineGrounds) {
      const ground = item?.mesh;
      if (!ground?.parent || !ground.matrixWorld) continue;
      ground.updateWorldMatrix?.(true, false);
      const groundQuaternion = ground.getWorldQuaternion?.(new THREE.Quaternion());
      if (!groundQuaternion) continue;
      const groundUp = worldUp.clone().applyQuaternion(groundQuaternion).normalize();
      if (!Number.isFinite(groundUp.z) || groundUp.z < 0.995) continue;
      const groundScale = ground.getWorldScale?.(new THREE.Vector3());
      if (!groundScale || groundScale.z <= 1e-5 || Math.abs(groundScale.x) <= 1e-5 || Math.abs(groundScale.y) <= 1e-5) continue;
      const inverse = ground.matrixWorld.clone();
      const determinant = inverse.determinant?.();
      if (Number.isFinite(determinant) && Math.abs(determinant) <= 1e-10) continue;
      inverse.invert().multiply(waterMesh.matrixWorld);
      const matrixElements = inverse.elements?.slice?.();
      if (!matrixElements || matrixElements.length !== 16 || !matrixElements.every(Number.isFinite)) continue;
      entries.push({
        field: item.field,
        matrixElements,
        verticalScale: groundScale.z,
        horizontalScaleX: Math.abs(groundScale.x),
        horizontalScaleY: Math.abs(groundScale.y)
      });
    }
    return entries;
  }

  captureAnimatedWaterBaseline(mesh) {
    if (!isWaterObject(mesh)) return null;
    const geometry = mesh.geometry;
    if (!geometry || this.waterAnimationBasePositions.has(geometry)) return this.waterAnimationBasePositions.get(geometry) || null;
    const positions = geometry.getAttribute?.('position');
    if (!positions || positions.itemSize !== 3 || !positions.array) return null;
    const baseline = captureWaterSurfaceBaseHeights(positions);
    if (!baseline) return null;
    this.waterAnimationBasePositions.set(geometry, baseline);
    return baseline;
  }

  resetAnimatedWaterSurface(mesh) {
    if (!isWaterObject(mesh)) return false;
    const geometry = mesh.geometry;
    if (!geometry) return false;
    let restored = false;
    if (this.waterAnimationDeformedGeometries.has(geometry)) {
      const positions = geometry.getAttribute?.('position');
      const baseline = this.waterAnimationBasePositions.get(geometry);
      const result = positions && baseline && baseline.length === positions.count
        ? restoreWaterSurfaceBaseHeights(positions, baseline) : false;
      if (result) {
        restored = true;
        geometry.computeVertexNormals?.();
      }
      const colors = geometry.getAttribute?.('color');
      const baselineColors = this.waterAnimationBaseColors.get(geometry);
      if (colors && baselineColors && restoreWaterSurfaceBaseColors(colors, baselineColors)) restored = true;
      this.waterAnimationDeformedGeometries.delete(geometry);
    }
    const originalVertexColors = this.waterAnimationOriginalVertexColors.get(geometry);
    if (originalVertexColors) {
      for (const [material, enabled] of originalVertexColors) {
        if (material.vertexColors === enabled) continue;
        material.vertexColors = enabled;
        material.needsUpdate = true;
        restored = true;
      }
      this.waterAnimationOriginalVertexColors.delete(geometry);
    }
    return restored;
  }

  invalidateAnimatedWaterSurfaces() {
    this.waterAnimationLastScan = -Infinity;
  }

  resetAllWaterSurfacesToSourcePose(timestamp = performance.now()) {
    for (const mesh of this.waterAnimationMeshes) {
      const settings = readWaterAnimationSettings(mesh);
      this.advanceAnimatedWaterClock(mesh, timestamp, settings?.enabled === true, settings?.speed ?? WATER_ANIMATION_DEFAULT_SPEED);
    }
    let restored = 0;
    this.scene.traverse(object => {
      if (object?.isMesh && isWaterObject(object) && this.resetAnimatedWaterSurface(object)) restored++;
    });
    return restored;
  }

  pauseWaterAnimationsForExport() {
    const wasPaused = this.waterAnimationExportPaused;
    const wasVegetationPaused = this.vegetationWindExportPaused;
    this.waterAnimationExportPaused = true;
    this.vegetationWindExportPaused = true;
    // Exporters may traverse objects outside the currently budgeted/visible preview sets.
    // Restore every dynamic environment mesh so export uses its exact saved source pose.
    this.resetAllWaterSurfacesToSourcePose();
    this.resetAllVegetationWindToSourcePose();
    return () => {
      this.waterAnimationExportPaused = wasPaused;
      this.vegetationWindExportPaused = wasVegetationPaused;
      this.waterAnimationLastUpdate = -Infinity;
      this.vegetationWindLastUpdate = -Infinity;
      this.resetAnimatedWaterClockTimestamps();
      this.resetVegetationWindClockTimestamps();
    };
  }

  updateAnimatedWaterSurfaces(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    this.refreshAnimatedWaterSurfaceRegistry(now);
    if (!this.running || this.waterAnimationExportPaused || this.editOverlay
        || now - this.waterAnimationLastUpdate < WATER_ANIMATION_FRAME_INTERVAL_MS) return 0;
    this.waterAnimationLastUpdate = now;
    let updated = 0;
    for (const mesh of this.waterAnimationMeshes) {
      if (!mesh.parent || !isWaterObject(mesh)) continue;
      const settings = readWaterAnimationSettings(mesh);
      const visible = this.isViewportObjectVisible(mesh);
      const phaseSeconds = this.advanceAnimatedWaterClock(mesh, now, visible && settings?.enabled === true, settings?.speed ?? WATER_ANIMATION_DEFAULT_SPEED);
      if (!visible || !settings?.enabled) continue;
      const geometry = mesh.geometry;
      const positions = geometry?.getAttribute?.('position');
      if (!positions || updated + positions.count > WATER_ANIMATION_VERTEX_BUDGET) continue;
      const size = Number(mesh.userData?.bl3ndWaterBaseSize) || 20;
      // A geometry rebuild can replace the buffer between the 500ms registry scans.
      // Prepare its saved source profile and culling bounds before the first deformation.
      if (!this.prepareAnimatedWaterSurface(mesh)) continue;
      const result = applyAnimatedWaterWaveDisplacement(positions, size, phaseSeconds, 1, settings.currentDirection, settings.currentStrength, settings.waveChoppiness, settings.waveLength, settings.waveProfileSharpness, settings.waveDirection, settings.waveAmplitude, settings.waveTurbulence, settings.wavePhaseOffset);
      if (!result) continue;
      const colors = geometry.getAttribute?.('color');
      const baselineColors = this.waterAnimationBaseColors.get(geometry);
      const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
      const materialColor = material?.color || [1, 1, 1];
      const shorelineEntries = this.getWaterShorelineGroundEntries(mesh);
      const worldScale = mesh.getWorldScale?.(new THREE.Vector3()) || new THREE.Vector3(1, 1, 1);
      const shorelineAppearance = shorelineEntries.length ? buildWaterShorelineAppearanceSamples(positions, shorelineEntries, {
        waterSize: size,
        timeSeconds: phaseSeconds,
        waterScaleX: worldScale.x,
        waterScaleY: worldScale.y,
        foamWidth: settings.shorelineFoamWidth,
        foamPatchScale: settings.shorelineFoamPatchScale,
        currentDirection: settings.currentDirection,
        currentStrength: settings.currentStrength,
        referenceHeights: this.waterAnimationBasePositions.get(geometry)
      }) : null;
      if (colors && baselineColors) applyAnimatedWaterFoamColors(positions, colors, size, phaseSeconds, 1, baselineColors, materialColor, settings.foamStrength, shorelineAppearance?.foam ?? null, settings.shorelineFoamStrength, settings.currentDirection, settings.currentStrength, settings.waveChoppiness, settings.waveLength, settings.waveProfileSharpness, settings.waveDirection, settings.waveAmplitude, settings.waveTurbulence, settings.wavePhaseOffset, shorelineAppearance?.shallowTint ?? null);
      this.waterAnimationDeformedGeometries.add(geometry);
      geometry.computeVertexNormals?.();
      updated += result.vertexCount;
    }
    return updated;
  }

  advanceVegetationWindClock(mesh, timestamp, enabled, speed) {
    const next = advanceVegetationWindClockState(this.vegetationWindClocks.get(mesh), timestamp, enabled, speed);
    this.vegetationWindClocks.set(mesh, next);
    return next.phaseSeconds;
  }

  resetVegetationWindClockTimestamps(timestamp = performance.now()) {
    for (const mesh of this.vegetationWindMeshes) {
      const clock = this.vegetationWindClocks.get(mesh);
      if (clock) this.vegetationWindClocks.set(mesh, { ...clock, lastTimestamp: timestamp });
    }
  }

  captureVegetationWindSurface(mesh) {
    if (!isVegetationWindObject(mesh)) return null;
    const geometry = mesh.geometry;
    if (!geometry || this.vegetationWindBaseGeometry.has(geometry)) return this.vegetationWindBaseGeometry.get(geometry) || null;
    const baseline = captureVegetationWindBaseline(mesh);
    if (!baseline) return null;
    this.vegetationWindBaseGeometry.set(geometry, baseline);
    if (!geometry.boundingSphere) geometry.computeBoundingSphere?.();
    if (geometry.boundingSphere) geometry.boundingSphere.radius += VEGETATION_WIND_LIMITS.maxDisplacement;
    return baseline;
  }

  resetAnimatedVegetationMesh(mesh) {
    if (!isVegetationWindObject(mesh)) return false;
    const geometry = mesh.geometry;
    if (!geometry || !this.vegetationWindDeformedGeometries.has(geometry)) return false;
    const positions = geometry.getAttribute?.('position');
    const baseline = this.vegetationWindBaseGeometry.get(geometry);
    const result = restoreVegetationWindBaseline(positions, baseline);
    if (!result) return false;
    this.vegetationWindDeformedGeometries.delete(geometry);
    geometry.computeVertexNormals?.();
    return result;
  }

  invalidateVegetationWindRegistry() {
    this.vegetationWindLastScan = -Infinity;
  }

  refreshVegetationWindRegistry(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    if (now - this.vegetationWindLastScan < 500) return this.vegetationWindMeshes;
    this.vegetationWindLastScan = now;
    const candidates = [];
    this.scene.traverse(object => {
      if (!object?.isMesh || !isVegetationWindObject(object)) return;
      if (this.isViewportObjectVisible(object)) candidates.push(object);
    });
    const previous = new Set(this.vegetationWindMeshes);
    this.vegetationWindMeshes = selectVegetationWindMeshes(candidates, {
      maxObjects: VEGETATION_WIND_LIMITS.maxObjects,
      vertexBudget: VEGETATION_WIND_LIMITS.vertexBudget
    });
    for (const mesh of this.vegetationWindMeshes) {
      if (!previous.has(mesh)) {
        const clock = this.vegetationWindClocks.get(mesh);
        if (clock) this.vegetationWindClocks.set(mesh, { ...clock, lastTimestamp: now });
      }
      this.captureVegetationWindSurface(mesh);
    }
    return this.vegetationWindMeshes;
  }

  resetAllVegetationWindToSourcePose(timestamp = performance.now()) {
    for (const mesh of this.vegetationWindMeshes) {
      const settings = readVegetationWindSettings(mesh);
      this.advanceVegetationWindClock(mesh, timestamp, settings?.enabled === true, settings?.speed);
    }
    let restored = 0;
    this.scene.traverse(object => {
      if (object?.isMesh && isVegetationWindObject(object) && this.resetAnimatedVegetationMesh(object)) restored++;
    });
    return restored;
  }

  updateAnimatedVegetationWind(timestamp = performance.now()) {
    const now = Number.isFinite(Number(timestamp)) ? Number(timestamp) : performance.now();
    this.refreshVegetationWindRegistry(now);
    if (!this.running || this.vegetationWindExportPaused || this.editOverlay
        || now - this.vegetationWindLastUpdate < VEGETATION_WIND_LIMITS.frameIntervalMs) return 0;
    this.vegetationWindLastUpdate = now;
    let updated = 0;
    for (const mesh of this.vegetationWindMeshes) {
      if (!mesh.parent || !isVegetationWindObject(mesh)) continue;
      const settings = readVegetationWindSettings(mesh);
      const visible = this.isViewportObjectVisible(mesh);
      const phaseSeconds = this.advanceVegetationWindClock(mesh, now, visible && settings?.enabled === true, settings?.speed);
      if (!visible || !settings?.enabled) continue;
      const geometry = mesh.geometry;
      const positions = geometry?.getAttribute?.('position');
      if (!positions || updated + positions.count > VEGETATION_WIND_LIMITS.vertexBudget) continue;
      const baseline = this.captureVegetationWindSurface(mesh);
      if (!baseline) continue;
      const result = applyVegetationWind(positions, baseline, {
        timeSeconds: phaseSeconds,
        speed: 1,
        strength: settings.strength,
        seed: deriveVegetationWindSeed(mesh),
        kind: mesh.userData?.bl3ndEnvironmentType
      });
      if (!result) continue;
      this.vegetationWindDeformedGeometries.add(geometry);
      geometry.computeVertexNormals?.();
      updated += result.vertexCount;
    }
    return updated;
  }

  updateGroundGridDetail(force = false) {
    if (!this.camera || !this.gridFine || !this.gridCoarse) return false;
    const next = chooseGroundGridDetail(
      this.camera.position.z,
      this.gridFine.position.z,
      this.gridDetail
    );
    if (!force && next === this.gridDetail) return false;
    this.gridDetail = next;
    this.gridFine.visible = next === 'fine';
    this.gridCoarse.visible = next === 'coarse';
    return true;
  }

  invalidateSelectionOutlines() {
    this.selectionOutlinesDirty = true;
  }

  updateSelectionOutlines() {
    if (!this.selectionOutlinesDirty) return false;
    this.selectionOutlinesDirty = false;
    // Selection helpers live beside the scene content, not on material
    // channels. Their world-space bounds change with objects, never with the
    // camera, so do not traverse/recompute them on every rendered frame.
    for (const child of this.scene.children) {
      if (child.userData?.bl3ndSelectionOutline) child.update();
    }
    return true;
  }

  resize() {
    if (this.renderCaptureActive) { this.renderCaptureResizePending = true; return; }
    const width = Math.max(1, this.container.clientWidth), height = Math.max(1, this.container.clientHeight);
    const aspect = width / height;
    this.viewportAspect = aspect;
    if (this.camera.isOrthographicCamera) {
      const baseHeight = this.camera.top - this.camera.bottom;
      const frustum = orthographicFrustum(baseHeight, aspect);
      if (frustum) Object.assign(this.camera, frustum);
      this.camera.aspect = aspect;
    } else this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    this.cameraView?.userData?.bl3ndCameraHelper?.update?.();
    this.renderer.setSize(width,height,false);
    this.updateTransformGuide(this.transformGuideState);
  }

  clearAnimationMotionPaths() {
    const group = this.animationMotionPathGroup;
    if (!group) return false;
    group.parent?.remove(group);
    group.traverse?.(child => {
      child.geometry?.dispose?.();
      if (Array.isArray(child.material)) child.material.forEach(material => material?.dispose?.());
      else child.material?.dispose?.();
    });
    this.animationMotionPathGroup = null;
    return true;
  }

  setAnimationMotionPaths(records = []) {
    this.clearAnimationMotionPaths();
    if (!Array.isArray(records) || !records.length) return 0;
    const palette = [0xffcc66, 0x79c6ff, 0x9ce6b0, 0xe2a2ff, 0xff9f91, 0x8ee4dc, 0xd7dc89, 0xb8baff];
    const group = new THREE.Group();
    group.name = 'Bl3nd Animation Motion Paths';
    group.userData.bl3ndViewportOnly = true;
    group.renderOrder = 1000;
    let added = 0;
    records.slice(0, 8).forEach((record, index) => {
      const points = Array.isArray(record?.points) ? record.points.filter(point => Array.isArray(point.position) && point.position.length === 3 && point.position.every(Number.isFinite)) : [];
      if (points.length < 2) return;
      const color = palette[index % palette.length];
      const positions = new Float32Array(points.length * 3);
      points.forEach((point, pointIndex) => positions.set(point.position, pointIndex * 3));
      const lineGeometry = new THREE.BufferGeometry();
      lineGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      lineGeometry.computeBoundingSphere();
      const lineMaterial = new THREE.LineBasicMaterial({ color, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false });
      const line = new THREE.Line(lineGeometry, lineMaterial);
      line.name = `Motion Path · ${String(record.name || 'Target').slice(0, 64)}`;
      line.frustumCulled = false;
      line.renderOrder = 1000;
      line.userData.bl3ndViewportOnly = true;
      group.add(line);

      const markers = points.filter(point => point.keyframe || point.endpoint);
      if (markers.length) {
        const markerPositions = new Float32Array(markers.length * 3);
        markers.forEach((point, markerIndex) => markerPositions.set(point.position, markerIndex * 3));
        const markerGeometry = new THREE.BufferGeometry();
        markerGeometry.setAttribute('position', new THREE.BufferAttribute(markerPositions, 3));
        markerGeometry.computeBoundingSphere();
        const markerMaterial = new THREE.PointsMaterial({ color, size: 8, sizeAttenuation: false, transparent: true, opacity: 1, depthTest: false, depthWrite: false });
        const markerPoints = new THREE.Points(markerGeometry, markerMaterial);
        markerPoints.name = `Motion Path Keys · ${String(record.name || 'Target').slice(0, 64)}`;
        markerPoints.frustumCulled = false;
        markerPoints.renderOrder = 1001;
        markerPoints.userData.bl3ndViewportOnly = true;
        group.add(markerPoints);
      }
      added++;
    });
    if (!added) return 0;
    this.animationMotionPathGroup = group;
    this.scene.add(group);
    return added;
  }

  setContent(group) {
    this.clearEditOverlay();
    this.clearAnimationMotionPaths();
    if (this.contentGroup) this.scene.remove(this.contentGroup);
    this.contentGroup = group; this.scene.add(group);
  }

  get localViewActive() {
    return this.localViewState.active;
  }

  enterLocalView(objects = [], selectedObjects = []) {
    if (this.cameraView) {
      this.onStatus?.('Exit Camera View before entering Local View.');
      return false;
    }
    if (this.modalOperationActive || this.sculptModeEnabled || this.groundPaintModeEnabled) {
      this.onStatus?.('Finish or exit the active tool before entering Local View.');
      return false;
    }
    const sceneObjects = Array.isArray(objects) ? objects : [...(objects || [])];
    const selected = Array.isArray(selectedObjects) ? selectedObjects : [...(selectedObjects || [])];
    const localSelection = selected.filter(object => sceneObjects.includes(object) && isObjectHierarchyVisible(object));
    if (!this.localViewState.enter(sceneObjects, localSelection)) {
      this.onStatus?.('Select one or more visible mesh objects to enter Local View.');
      return false;
    }
    this.selectionOutlinesDirty = true;
    this.invalidateAnimatedWaterSurfaces();
    this.invalidateVegetationWindRegistry();
    this.frameObjects(localSelection);
    this.onLocalViewChange?.(true);
    this.onStatus?.(`Local View · ${this.localViewState.includedCount} object${this.localViewState.includedCount === 1 ? '' : 's'} · Numpad / to exit`);
    return true;
  }

  syncLocalView(objects = [], selectedObjects = []) {
    if (!this.localViewState.active) return false;
    const changed = this.localViewState.sync(objects, selectedObjects);
    if (changed) {
      this.selectionOutlinesDirty = true;
      this.invalidateAnimatedWaterSurfaces();
      this.invalidateVegetationWindRegistry();
      this.onLocalViewChange?.(true);
    }
    return changed;
  }

  exitLocalView({ notify = true } = {}) {
    const includedCount = this.localViewState.includedCount;
    if (!this.localViewState.exit()) return false;
    this.selectionOutlinesDirty = true;
    this.invalidateAnimatedWaterSurfaces();
    this.invalidateVegetationWindRegistry();
    this.invalidateGroundCoverRegistry();
    this.onLocalViewChange?.(false);
    if (notify) this.onStatus?.(`Local View closed · ${includedCount} object${includedCount === 1 ? '' : 's'} restored`);
    return true;
  }

  isViewportObjectVisible(object) {
    if (!object?.layers?.test?.(this.camera?.layers)) return false;
    for (let parent = object; parent; parent = parent.parent) {
      if (parent.visible === false) return false;
    }
    return true;
  }

  getVisibleSceneMeshes({ selectableOnly = false } = {}) {
    const meshes = [];
    this.contentGroup?.traverse?.(object => {
      if (!object?.isMesh || !this.isViewportObjectVisible(object)) return;
      if (selectableOnly && object.userData?.selectionLocked === true) return;
      meshes.push(object);
    });
    return meshes;
  }

  projectTransformSnapPoint(mesh, localPosition, rect) {
    if (!mesh?.matrixWorld || !Array.isArray(localPosition) || localPosition.length < 3 ||
        !localPosition.slice(0, 3).every(Number.isFinite)) return null;
    const world = new THREE.Vector3(...localPosition).applyMatrix4(mesh.matrixWorld);
    const view = world.clone().applyMatrix4(this.camera.matrixWorldInverse);
    const clipW = this.camera.isPerspectiveCamera ? -view.z : 1;
    const ndc = world.clone().project(this.camera);
    if (!Number.isFinite(clipW) || clipW <= 1e-8 ||
        !Number.isFinite(ndc.x) || !Number.isFinite(ndc.y) || !Number.isFinite(ndc.z) ||
        ndc.z < -1 || ndc.z > 1) return null;
    return {
      worldPoint: world.toArray(),
      screen: {
        x: rect.left + (ndc.x + 1) * rect.width * 0.5,
        y: rect.top + (1 - ndc.y) * rect.height * 0.5,
        z: ndc.z,
        w: clipW
      }
    };
  }

  /** Build a bounded, preprojected target cache once when a Move modal starts. */
  captureTransformSnapCandidates(excludedObjects = []) {
    if (!this.contentGroup || !this.camera || !this.renderer) return null;
    const excluded = new Set(Array.isArray(excludedObjects) ? excludedObjects : []);
    const isExcluded = object => {
      for (let parent = object; parent; parent = parent.parent) if (excluded.has(parent)) return true;
      return false;
    };
    const meshes = [];
    const raycastObjects = [];
    const MAX_TARGET_MESHES = 256;
    const MAX_RAYCAST_MESHES = 512;
    let truncated = false;
    let occlusionTruncated = false;
    this.contentGroup.traverse(object => {
      if (!object?.isMesh || !this.isViewportObjectVisible(object)) return;
      if (raycastObjects.length < MAX_RAYCAST_MESHES) raycastObjects.push(object);
      else occlusionTruncated = true;
      if (isExcluded(object)) return;
      const modifiers = Array.isArray(object.userData?.modifiers) ? object.userData.modifiers : [];
      if (!object.userData?.hem?.positions?.length || !Array.isArray(object.userData.hem.edges) ||
          object.userData.evaluatedGeometry || modifiers.some(item => item?.enabled !== false) ||
          isWaterObject(object) || isVegetationWindObject(object)) return;
      if (meshes.length < MAX_TARGET_MESHES) meshes.push(object);
      else truncated = true;
    });
    if (!meshes.length) return { vertices: [], edges: [], edgeMidpoints: [], faceCenters: [], raycastObjects, truncated, occlusionTruncated };

    const MAX_VERTICES = 4096;
    const MAX_EDGES = 8192;
    const MAX_FACE_CENTERS = 4096;
    const vertices = [];
    const edges = [];
    const edgeMidpoints = [];
    const faceCenters = [];
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.camera.updateWorldMatrix(true, false);
    for (const mesh of meshes) mesh.updateWorldMatrix(true, false);
    const perMeshVertexBudget = Math.max(24, Math.floor(MAX_VERTICES / meshes.length));
    const perMeshEdgeBudget = Math.max(48, Math.floor(MAX_EDGES / meshes.length));
    const perMeshFaceBudget = Math.max(12, Math.floor(MAX_FACE_CENTERS / meshes.length));

    for (const mesh of meshes) {
      const hem = mesh.userData.hem;
      const positions = hem.positions;
      const vertexStride = Math.max(1, Math.ceil(positions.length / perMeshVertexBudget));
      for (let id = 0; id < positions.length; id += vertexStride) {
        if (vertices.length >= MAX_VERTICES) { truncated = true; break; }
        const projected = this.projectTransformSnapPoint(mesh, positions[id], rect);
        if (projected) vertices.push({ ...projected, object: mesh, elementId: id });
      }
      if (positions.length > perMeshVertexBudget) truncated = true;

      const sourceEdges = hem.edges;
      const edgeStride = Math.max(1, Math.ceil(sourceEdges.length / perMeshEdgeBudget));
      for (let index = 0; index < sourceEdges.length; index += edgeStride) {
        if (edges.length >= MAX_EDGES) { truncated = true; break; }
        const edge = sourceEdges[index];
        const ids = edge?.vertices;
        if (!Array.isArray(ids) || ids.length !== 2 || !Number.isInteger(ids[0]) || !Number.isInteger(ids[1])) continue;
        const a = this.projectTransformSnapPoint(mesh, positions[ids[0]], rect);
        const b = this.projectTransformSnapPoint(mesh, positions[ids[1]], rect);
        if (!a || !b) continue;
        const elementId = Number.isInteger(edge.id) ? edge.id : index;
        edges.push({ a, b, object: mesh, elementId });
        if (edgeMidpoints.length < MAX_EDGES) {
          const midpoint = positions[ids[0]].slice(0, 3).map((value, axis) =>
            (value + positions[ids[1]][axis]) * 0.5
          );
          const projectedMidpoint = this.projectTransformSnapPoint(mesh, midpoint, rect);
          if (projectedMidpoint) edgeMidpoints.push({ ...projectedMidpoint, object: mesh, elementId });
        } else truncated = true;
      }
      if (sourceEdges.length > perMeshEdgeBudget) truncated = true;

      const sourceFaces = Array.isArray(hem.faces) ? hem.faces : [];
      const faceStride = Math.max(1, Math.ceil(sourceFaces.length / perMeshFaceBudget));
      for (let faceId = 0; faceId < sourceFaces.length; faceId += faceStride) {
        if (faceCenters.length >= MAX_FACE_CENTERS) { truncated = true; break; }
        const face = sourceFaces[faceId];
        if (!Array.isArray(face) || face.length < 3 || face.length > 256) continue;
        const facePositions = face.map(id => Number.isInteger(id) ? positions[id] : null);
        if (facePositions.some(point => !point)) continue;
        const localCenter = computePlanarPolygonCentroid(facePositions);
        if (!localCenter) continue;
        const projectedCenter = this.projectTransformSnapPoint(mesh, localCenter, rect);
        if (projectedCenter) faceCenters.push({ ...projectedCenter, object: mesh, elementId: faceId });
      }
      if (sourceFaces.length > perMeshFaceBudget) truncated = true;
      if (vertices.length >= MAX_VERTICES && edges.length >= MAX_EDGES &&
          edgeMidpoints.length >= MAX_EDGES && faceCenters.length >= MAX_FACE_CENTERS) break;
    }

    return {
      vertices,
      edges,
      edgeMidpoints,
      faceCenters,
      raycastObjects,
      truncated,
      occlusionTruncated,
      vertexCount: vertices.length,
      edgeCount: edges.length,
      edgeMidpointCount: edgeMidpoints.length,
      faceCenterCount: faceCenters.length
    };
  }

  resolveTransformTargetSnap({ mode = 'vertex', point = null, candidates = null, maxDistance = null, allowedObjects = null, excludedObjects = null, allowedElementIds = null } = {}) {
    if (!point?.isVector3 || !candidates || !this.camera || !this.renderer || !candidates.raycastObjects?.length) return null;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.camera.updateWorldMatrix(true, false);
    const ndc = point.clone().project(this.camera);
    if (!Number.isFinite(ndc.x) || !Number.isFinite(ndc.y) || !Number.isFinite(ndc.z) || ndc.z < -1 || ndc.z > 1) return null;
    const pointer = {
      x: rect.left + (ndc.x + 1) * rect.width * 0.5,
      y: rect.top + (1 - ndc.y) * rect.height * 0.5
    };
    const coarse = window.matchMedia?.('(pointer: coarse)')?.matches === true || (navigator.maxTouchPoints || 0) > 0;
    const radius = Number.isFinite(maxDistance) ? maxDistance : coarse ? 27 : 18;
    const source = mode === 'edge' ? candidates.edges
      : mode === 'edge-midpoint' ? candidates.edgeMidpoints
        : mode === 'face-center' ? candidates.faceCenters : candidates.vertices;
    const allowed = Array.isArray(allowedObjects) ? new Set(allowedObjects) : null;
    const excluded = new Set(Array.isArray(excludedObjects) ? excludedObjects : []);
    const elementIds = allowedElementIds instanceof Set ? allowedElementIds : null;
    const eligible = (item) => {
      if (!item?.object) return false;
      for (let parent = item.object; parent; parent = parent.parent) if (excluded.has(parent)) return false;
      if (allowed && !allowed.has(item.object)) return false;
      if (elementIds && !elementIds.has(item.elementId)) return false;
      return true;
    };
    const filtered = (Array.isArray(source) ? source : []).filter(eligible);
    const filteredCandidates = {
      vertices: mode === 'vertex' ? filtered : candidates.vertices,
      edges: mode === 'edge' ? filtered : candidates.edges,
      edgeMidpoints: mode === 'edge-midpoint' ? filtered : candidates.edgeMidpoints,
      faceCenters: mode === 'face-center' ? filtered : candidates.faceCenters,
      raycastObjects: candidates.raycastObjects,
      occlusionTruncated: candidates.occlusionTruncated
    };
    const candidate = resolveTransformTargetSnap({
      mode,
      pointer,
      vertices: filteredCandidates.vertices,
      edges: filteredCandidates.edges,
      edgeMidpoints: filteredCandidates.edgeMidpoints,
      faceCenters: filteredCandidates.faceCenters,
      maxDistance: radius,
      maxCandidateChecks: filtered.length,
      isVisible: target => {
        if (candidates.occlusionTruncated || !target?.object || !this.isViewportObjectVisible(target.object)) return false;
        const targetNdc = this.pointerToNdc(target.screenPoint.x, target.screenPoint.y);
        this.pointer.copy(targetNdc);
        this.raycaster.setFromCamera(this.pointer, this.camera);
        const hit = this.raycaster.intersectObjects(candidates.raycastObjects, false)
          .find(item => item.object?.isMesh && item.point?.isVector3);
        if (!hit || hit.object !== target.object) return false;
        const targetWorld = new THREE.Vector3(...target.worldPoint);
        const distance = this.camera.getWorldPosition(new THREE.Vector3()).distanceTo(targetWorld);
        const unitsPerPixel = cameraUnitsPerPixel({
          projection: this.camera.isOrthographicCamera ? 'orthographic' : 'perspective',
          distance,
          fovDegrees: this.camera.fov || this.perspectiveFov,
          top: this.camera.top,
          bottom: this.camera.bottom,
          zoom: this.camera.zoom || 1,
          pixelHeight: Math.max(1, rect.height)
        }) || 0.01;
        return hit.point.distanceTo(targetWorld) <= Math.max(0.002, unitsPerPixel * 2.5);
      }
    });
    return candidate;
  }

  setGroundPaintModeEnabled(enabled) {
    const next = Boolean(enabled);
    if (!next && this.groundPaintPointerId !== null) {
      const pointerId = this.groundPaintPointerId;
      this.groundPaintPointerId = null;
      this.hideGroundPaintCursor();
      this.onGroundPaintPointerCancel?.(null, pointerId);
      try { this.renderer.domElement.releasePointerCapture(pointerId); } catch { /* pointer may already be released */ }
    }
    this.groundPaintModeEnabled = next;
    this.controls.enabled = !next && !this.sculptModeEnabled && !this.modalOperationActive;
    if (!next) this.hideGroundPaintCursor();
    return this.groundPaintModeEnabled;
  }

  updateGroundPaintCursor(ground, localPoint, radius, mode = 'paint') {
    if (!this.groundPaintModeEnabled || !ground || !localPoint || !Number.isFinite(Number(radius))) {
      this.hideGroundPaintCursor();
      return false;
    }
    ground.updateWorldMatrix?.(true, false);
    this.camera.updateMatrixWorld?.(true);
    const center = localPoint.clone().applyMatrix4(ground.matrixWorld);
    const edgeX = localPoint.clone().add(new THREE.Vector3(Number(radius), 0, 0)).applyMatrix4(ground.matrixWorld);
    const edgeY = localPoint.clone().add(new THREE.Vector3(0, Number(radius), 0)).applyMatrix4(ground.matrixWorld);
    const rect = this.container.getBoundingClientRect();
    const project = point => {
      const ndc = point.clone().project(this.camera);
      return { x: rect.width * (ndc.x + 1) * 0.5, y: rect.height * (1 - ndc.y) * 0.5, z: ndc.z };
    };
    const centerScreen = project(center), xScreen = project(edgeX), yScreen = project(edgeY);
    if (![centerScreen.x, centerScreen.y, xScreen.x, xScreen.y, yScreen.x, yScreen.y].every(Number.isFinite)) {
      this.hideGroundPaintCursor();
      return false;
    }
    const radiusPixels = Math.max(4, Math.min(180, (Math.hypot(xScreen.x - centerScreen.x, xScreen.y - centerScreen.y)
      + Math.hypot(yScreen.x - centerScreen.x, yScreen.y - centerScreen.y)) * 0.5));
    this.groundPaintCursor.hidden = false;
    this.groundPaintCursor.style.left = `${centerScreen.x}px`;
    this.groundPaintCursor.style.top = `${centerScreen.y}px`;
    this.groundPaintCursor.style.width = `${radiusPixels * 2}px`;
    this.groundPaintCursor.style.height = `${radiusPixels * 2}px`;
    this.groundPaintCursor.classList.toggle('erase', mode === 'erase');
    return true;
  }

  hideGroundPaintCursor() {
    if (this.groundPaintCursor) this.groundPaintCursor.hidden = true;
  }

  setSculptModeEnabled(enabled) {
    const next = Boolean(enabled);
    if (!next && this.sculptPointerId !== null) {
      const pointerId = this.sculptPointerId;
      this.sculptPointerId = null;
      try { this.renderer.domElement.releasePointerCapture(pointerId); } catch { /* pointer capture may already be released */ }
    }
    this.sculptModeEnabled = next;
    this.controls.enabled = !next && !this.groundPaintModeEnabled && !this.modalOperationActive;
    return this.sculptModeEnabled;
  }

  clearEditOverlay() {
    const wasEditing = this.editOverlays.size > 0 || Boolean(this.editOverlay);
    for (const overlay of this.editOverlays.values()) overlay.dispose();
    this.editOverlays.clear();
    this.editOverlay = null;
    if (wasEditing) {
      this.waterAnimationLastUpdate = -Infinity;
      this.resetAnimatedWaterClockTimestamps();
      this.vegetationWindLastUpdate = -Infinity;
      this.resetVegetationWindClockTimestamps();
    }
  }

  updateTransformGuide(state = null) {
    this.transformGuideState = state;
    const svg = this.transformGuideSvg;
    if (!svg) return;
    if (!state || !this.camera || !this.renderer) {
      this.transformGizmoHoverKey = null;
      svg.setAttribute('hidden', '');
      svg.style.pointerEvents = 'none';
      svg.replaceChildren();
      return;
    }

    const rect = this.renderer.domElement.getBoundingClientRect();
    const width = Math.max(1, rect.width);
    const height = Math.max(1, rect.height);
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width));
    svg.setAttribute('height', String(height));
    this.camera.updateWorldMatrix(true, false);
    const distance = this.camera.getWorldPosition(new THREE.Vector3()).distanceTo(new THREE.Vector3(...state.pivot));
    const visibleHeight = this.camera.isOrthographicCamera
      ? orthographicViewHeight(this.camera.top, this.camera.bottom, this.camera.zoom)
      : perspectiveViewHeight(Math.max(0.01, distance), this.camera.fov || this.perspectiveFov, this.camera.zoom || 1);
    const worldLength = THREE.MathUtils.clamp(
      (78 * (visibleHeight || 0.1)) / height,
      0.04,
      500
    );
    const guide = buildTransformGuideGeometry({
      ...state,
      worldLength,
      ringRadius: worldLength * 0.72,
      axisRingBases: state.axisRingBases,
      ringSegments: 64
    });
    if (!guide) {
      svg.setAttribute('hidden', '');
      svg.style.pointerEvents = 'none';
      svg.replaceChildren();
      return;
    }

    const project = point => {
      const projected = new THREE.Vector3(...point).project(this.camera);
      if (!Number.isFinite(projected.x) || !Number.isFinite(projected.y) || projected.z < -1.1 || projected.z > 1.1) return null;
      return { x: (projected.x + 1) * width / 2, y: (1 - projected.y) * height / 2 };
    };
    const center = project(guide.pivot);
    if (!center || center.x < -width * 0.4 || center.x > width * 1.4 || center.y < -height * 0.4 || center.y > height * 1.4) {
      this.transformGizmoHoverKey = null;
      svg.setAttribute('hidden', '');
      svg.style.pointerEvents = 'none';
      svg.replaceChildren();
      return;
    }

    const colors = { x: '#ff7777', y: '#76d79b', z: '#82adff' };
    const hitTargets = this.transformGizmoHitTargets || resolveTransformGizmoHitTargets();
    const elements = [];
    const pointString = point => `${point.x.toFixed(2)},${point.y.toFixed(2)}`;
    const planePoints = guide.planeCorners.map(project);
    if (planePoints.length === 4 && planePoints.every(Boolean)) {
      elements.push(`<polygon points="${planePoints.map(pointString).join(' ')}" fill="#edb16b" fill-opacity="0.10" stroke="#edb16b" stroke-opacity="0.48" stroke-width="1" stroke-dasharray="4 4"/>`);
    }

    for (const name of ['x', 'y', 'z']) {
      const line = guide.axisLines[name];
      if (!line) continue;
      const end = project(line.end);
      if (!end) continue;
      const color = colors[name];
      const active = guide.activeAxis === name;
      const muted = guide.activeAxis && !active;
      const dx = end.x - center.x, dy = end.y - center.y;
      const magnitude = Math.hypot(dx, dy);
      if (magnitude < 2) continue;
      elements.push(`<g data-gizmo-visual="axis-${name}">`);
      const ux = dx / magnitude, uy = dy / magnitude;
      const tip = { x: end.x, y: end.y };
      const back = { x: end.x - ux * (active ? 11 : 8), y: end.y - uy * (active ? 11 : 8) };
      const wing = active ? 5.5 : 4;
      const left = { x: back.x - uy * wing, y: back.y + ux * wing };
      const right = { x: back.x + uy * wing, y: back.y - ux * wing };
      const opacity = muted ? 0.34 : 0.96;
      elements.push(`<line x1="${center.x.toFixed(2)}" y1="${center.y.toFixed(2)}" x2="${tip.x.toFixed(2)}" y2="${tip.y.toFixed(2)}" stroke="${color}" stroke-width="${active ? 3 : 2}" stroke-linecap="round" opacity="${opacity}"/>`);
      elements.push(`<path d="M ${pointString(tip)} L ${pointString(left)} L ${pointString(right)} Z" fill="${color}" opacity="${opacity}"/>`);
      if (state.type === 'scale') {
        elements.push(`<rect x="${(tip.x-4.5).toFixed(2)}" y="${(tip.y-4.5).toFixed(2)}" width="9" height="9" rx="1.5" fill="#20242d" stroke="${color}" stroke-width="2" opacity="${opacity}"/>`);
      }
      elements.push(`<text x="${(tip.x + ux * 10).toFixed(2)}" y="${(tip.y + uy * 10 + 4).toFixed(2)}" fill="${color}" opacity="${opacity}" font-size="12" font-weight="800" text-anchor="middle" paint-order="stroke" stroke="#151920" stroke-width="3">${name.toUpperCase()}</text>`);
      elements.push(`<line x1="${(center.x + ux * 12).toFixed(2)}" y1="${(center.y + uy * 12).toFixed(2)}" x2="${tip.x.toFixed(2)}" y2="${tip.y.toFixed(2)}" stroke="transparent" stroke-width="${hitTargets.axisStroke}" stroke-linecap="round" data-gizmo-hit data-gizmo-handle="axis" data-axis="${name}"/>`);
      elements.push('</g>');
    }

    const planeColors = { xy: colors.z, yz: colors.x, xz: colors.y };
    for (const handle of guide.planeHandles || []) {
      const corners = handle.corners.map(project);
      if (!corners.every(Boolean)) continue;
      elements.push(`<g data-gizmo-visual="plane-${handle.plane}">`);
      const centerPoint = project(handle.center);
      const points = corners.map(pointString).join(' ');
      const color = planeColors[handle.plane] || '#ffd08a';
      const active = Boolean(handle.active || guide.activePlane === handle.plane);
      elements.push(`<polygon points="${points}" fill="${color}" fill-opacity="${active ? 0.48 : 0.22}" stroke="${color}" stroke-opacity="${active ? 1 : 0.78}" stroke-width="${active ? 2 : 1.3}" stroke-linejoin="round"/>`);
      if (centerPoint) elements.push(`<text x="${centerPoint.x.toFixed(2)}" y="${centerPoint.y.toFixed(2)}" text-anchor="middle" dominant-baseline="central" fill="#17202a" fill-opacity="0.94" font-size="8" font-weight="900">${handle.plane.toUpperCase()}</text>`);
      // Expanded transparent outline gives the small plane square a forgiving
      // touch target without obscuring the visible axis/ring geometry.
      elements.push(`<polygon points="${points}" fill="transparent" stroke="transparent" stroke-width="${hitTargets.planeStroke}" stroke-linejoin="round" data-gizmo-hit data-gizmo-handle="plane" data-plane="${handle.plane}"/>`);
      elements.push('</g>');
    }

    for (const ring of guide.axisRings || []) {
      const ringPoints = ring.points.map(project);
      if (!ringPoints.every(Boolean)) continue;
      elements.push(`<g data-gizmo-visual="axis-${ring.axis}">`);
      const path = ringPoints.map((point, index) => `${index ? 'L' : 'M'} ${pointString(point)}`).join(' ');
      const color = colors[ring.axis];
      const active = guide.activeAxis === ring.axis;
      elements.push(`<path d="${path}" fill="none" stroke="${color}" stroke-width="${active ? 3 : 2}" stroke-opacity="${active ? 0.96 : 0.68}"/>`);
      elements.push(`<path d="${path}" fill="none" stroke="transparent" stroke-width="${hitTargets.ringStroke}" stroke-linecap="round" data-gizmo-hit data-gizmo-handle="axis" data-axis="${ring.axis}"/>`);
      elements.push('</g>');
    }

    if (guide.ringPoints.length) {
      const ringPoints = guide.ringPoints.map(project);
      if (ringPoints.every(Boolean)) {
        const path = ringPoints.map((point, index) => `${index ? 'L' : 'M'} ${pointString(point)}`).join(' ');
        elements.push(`<path d="${path}" fill="none" stroke="#ffd08a" stroke-width="2.4" stroke-opacity="0.92" stroke-dasharray="6 3"/>`);
      }
    }

    const activeColor = colors[guide.activeAxis] || '#ffd08a';
    if (Array.isArray(state.targetMarker) && state.targetMarker.length === 3) {
      const target = project(state.targetMarker);
      if (target && target.x >= -width * 0.4 && target.x <= width * 1.4 && target.y >= -height * 0.4 && target.y <= height * 1.4) {
        elements.push(`<circle cx="${target.x.toFixed(2)}" cy="${target.y.toFixed(2)}" r="9" fill="#ed9b5218" stroke="#ffd08a" stroke-width="1.8" stroke-dasharray="3 2"/>`);
        elements.push(`<path d="M ${(target.x-5).toFixed(2)} ${target.y.toFixed(2)} H ${(target.x+5).toFixed(2)} M ${target.x.toFixed(2)} ${(target.y-5).toFixed(2)} V ${(target.y+5).toFixed(2)}" stroke="#fff0d6" stroke-width="1.2"/>`);
      }
    }
    for (const markerWorld of state.pivotMarkers || []) {
      const marker = project(markerWorld);
      if (!marker || marker.x < -width * 0.4 || marker.x > width * 1.4 || marker.y < -height * 0.4 || marker.y > height * 1.4) continue;
      elements.push(`<circle cx="${marker.x.toFixed(2)}" cy="${marker.y.toFixed(2)}" r="5" fill="#1a1e25" fill-opacity="0.9" stroke="#ffd08a" stroke-width="2"/>`);
      elements.push(`<circle cx="${marker.x.toFixed(2)}" cy="${marker.y.toFixed(2)}" r="1.4" fill="#ffd08a"/>`);
    }
    elements.push('<g data-gizmo-visual="free">');
    elements.push(`<circle cx="${center.x.toFixed(2)}" cy="${center.y.toFixed(2)}" r="7" fill="#1a1e25" fill-opacity="0.88" stroke="${activeColor}" stroke-width="2"/>`);
    elements.push(`<path d="M ${(center.x-11).toFixed(2)} ${center.y.toFixed(2)} H ${(center.x+11).toFixed(2)} M ${center.x.toFixed(2)} ${(center.y-11).toFixed(2)} V ${(center.y+11).toFixed(2)}" stroke="#f3f4f6" stroke-opacity="0.72" stroke-width="1"/>`);
    elements.push(`<circle cx="${center.x.toFixed(2)}" cy="${center.y.toFixed(2)}" r="${hitTargets.freeRadius}" fill="transparent" data-gizmo-hit data-gizmo-handle="free"/>`);
    const markerLabel = state.pivotMarkerLabel || 'REGION';
    const regionBadge = state.pivotMode === 'individual' && state.regionCount ? ` · ${state.regionCount} ${markerLabel}${state.regionCount === 1 ? '' : 'S'}` : '';
    const badge = `${(state.orientation || 'global').toUpperCase()} · ${(state.pivotMode || 'median').toUpperCase()}${regionBadge}`;
    elements.push(`<text x="${(center.x+12).toFixed(2)}" y="${(center.y+20).toFixed(2)}" fill="#f0d6b5" font-size="9" font-weight="700" paint-order="stroke" stroke="#151920" stroke-width="3">${badge}</text>`);
    elements.push('</g>');

    svg.innerHTML = elements.join('');
    svg.querySelectorAll('*').forEach(element => {
      element.style.pointerEvents = resolveTransformGuidePointerEvents(element);
      if (element.dataset.gizmoHandle) element.style.cursor = element.dataset.gizmoHandle === 'free' ? 'move' : 'grab';
    });
    // The SVG spans the entire viewport. It must never become the pointer target
    // itself: blank-area drags belong to the renderer canvas/modal transform;
    // only the explicit SVG handles above may override this pointer transparency.
    svg.style.pointerEvents = 'none';
    svg.removeAttribute('hidden');
    this.applyTransformGizmoFeedback();
  }

  /**
   * Clear gesture ownership before releasing captures so a resulting
   * lostpointercapture event cannot recursively cancel the same operation.
   */
  resetTransformPointerOwners(pointerId = null) {
    const modalId = this.modalTransformPointerId;
    const gizmoId = this.gizmoPointer?.pointerId ?? null;
    const clearModal = modalId !== null && (pointerId === null || pointerId === modalId);
    const clearGizmo = gizmoId !== null && (pointerId === null || pointerId === gizmoId);
    if (clearModal) this.modalTransformPointerId = null;
    if (clearGizmo) {
      this.gizmoPointer = null;
      this.transformGizmoHoverKey = null;
      this.applyTransformGizmoFeedback();
    }

    const release = (element, id) => {
      if (id === null || id === undefined) return;
      try {
        if (element?.hasPointerCapture?.(id)) element.releasePointerCapture(id);
      } catch { /* The browser may already have released capture. */ }
    };
    if (clearModal) release(this.renderer?.domElement, modalId);
    if (clearGizmo) release(this.transformGuideSvg, gizmoId);
    return Number(clearModal) + Number(clearGizmo);
  }

  applyTransformGizmoFeedback() {
    const svg = this.transformGuideSvg;
    if (!svg) return;
    const activeKey = this.gizmoPointer?.visualKey || null;
    for (const element of svg.querySelectorAll('[data-gizmo-visual]')) {
      const key = element.getAttribute('data-gizmo-visual');
      element.classList.toggle('is-hovered', !activeKey && key === this.transformGizmoHoverKey);
      element.classList.toggle('is-active', Boolean(activeKey && key === activeKey));
    }
  }

  updateTransformGizmoHover(event) {
    if (this.gizmoPointer || !isTransformGizmoHoverPointer(event)) return;
    const target = event.target?.closest?.('[data-gizmo-hit]');
    const handle = resolveTransformGizmoHandle(target);
    const key = resolveTransformGizmoVisualKey(handle);
    if (key === this.transformGizmoHoverKey) return;
    this.transformGizmoHoverKey = key;
    this.applyTransformGizmoFeedback();
  }

  onTransformGuidePointerLeave() {
    if (this.gizmoPointer || !this.transformGizmoHoverKey) return;
    this.transformGizmoHoverKey = null;
    this.applyTransformGizmoFeedback();
  }

  onTransformGuidePointerDown(event) {
    if (!this.modalOperationActive || !this.transformGuideState) return;
    const target = event.target?.closest?.('[data-gizmo-hit]');
    const handle = resolveTransformGizmoHandle(target);
    if (!handle) return;
    if (!canStartTransformGesture(event, {
      modalPointerId: this.modalTransformPointerId,
      gizmoPointerId: this.gizmoPointer?.pointerId ?? null
    })) {
      // This handle is above the canvas. Consume competing contacts so they
      // cannot fall through and trigger another viewport transform gesture.
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    const point = { x: event.clientX, y: event.clientY };
    const accepted = this.onTransformGizmoStart?.({ handle, point, event });
    if (accepted === false) return;
    const visualKey = resolveTransformGizmoVisualKey(handle);
    this.transformGizmoHoverKey = null;
    this.gizmoPointer = { pointerId: event.pointerId, start: point, moved: false, visualKey };
    this.applyTransformGizmoFeedback();
    try { this.transformGuideSvg.setPointerCapture(event.pointerId); } catch { /* Pointer capture may be unavailable in embedded browsers. */ }
  }

  onTransformGuidePointerMove(event) {
    const gesture = this.gizmoPointer;
    if (!gesture) {
      this.updateTransformGizmoHover(event);
      return;
    }
    if (gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    const point = { x: event.clientX, y: event.clientY };
    if (!gesture.moved && !isTransformGizmoDrag(gesture.start, point, 3)) return;
    gesture.moved = true;
    this.onTransformGizmoMove?.(point, event);
  }

  onTransformGuidePointerUp(event) {
    const gesture = this.gizmoPointer;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    event.preventDefault();
    this.gizmoPointer = null;
    const releaseTarget = document.elementFromPoint?.(event.clientX, event.clientY)?.closest?.('[data-gizmo-hit]');
    this.transformGizmoHoverKey = isTransformGizmoHoverPointer(event)
      ? resolveTransformGizmoVisualKey(resolveTransformGizmoHandle(releaseTarget))
      : null;
    this.applyTransformGizmoFeedback();
    try { this.transformGuideSvg.releasePointerCapture(event.pointerId); } catch { /* The pointer may already have been released. */ }
    if (gesture.moved) this.onTransformGizmoEnd?.({ x: event.clientX, y: event.clientY }, event);
    this.onTransformGizmoPointerEnd?.({ x: event.clientX, y: event.clientY }, event);
  }

  onTransformGuidePointerCancel(event) {
    const gesture = this.gizmoPointer;
    if (!gesture || gesture.pointerId !== event.pointerId) return;
    this.gizmoPointer = null;
    this.transformGizmoHoverKey = null;
    this.applyTransformGizmoFeedback();
    try { this.transformGuideSvg.releasePointerCapture(event.pointerId); } catch { /* The pointer may already have been released. */ }
    if (gesture.moved) this.onTransformGizmoCancel?.(event);
  }

  updateEditOverlays(meshes = [], activeMesh = null, selectionMode = 'face') {
    const targets = [...new Set(Array.isArray(meshes) ? meshes : [])]
      .filter(mesh => mesh?.userData?.hem && isObjectHierarchyVisible(mesh));
    const targetSet = new Set(targets);
    const wasEditing = this.editOverlays.size > 0;
    if (!wasEditing && targets.length) {
      this.resetAllWaterSurfacesToSourcePose();
      this.resetAllVegetationWindToSourcePose();
    }
    for (const [mesh, overlay] of [...this.editOverlays]) {
      if (targetSet.has(mesh)) continue;
      overlay.dispose();
      this.editOverlays.delete(mesh);
    }
    for (const mesh of targets) {
      let overlay = this.editOverlays.get(mesh);
      if (!overlay) {
        overlay = new EditModeOverlay(mesh);
        this.editOverlays.set(mesh, overlay);
      }
      overlay.update(mesh.userData.hem, selectionMode, {
        // Non-destructive modifiers replace the visible render geometry while
        // Edit Mode still targets the original half-edge cage.
        modifierActive: hasActiveEvaluatedModifiers(mesh)
      });
    }
    this.editOverlay = (activeMesh && this.editOverlays.get(activeMesh)) || this.editOverlays.values().next().value || null;
    if (!targets.length && wasEditing) {
      this.waterAnimationLastUpdate = -Infinity;
      this.resetAnimatedWaterClockTimestamps();
      this.vegetationWindLastUpdate = -Infinity;
      this.resetVegetationWindClockTimestamps();
    }
  }

  updateEditOverlay(mesh, selectionMode = 'face') {
    this.updateEditOverlays(mesh?.userData?.hem ? [mesh] : [], mesh, selectionMode);
  }

  getPointerOrigin() {
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pointer = this.lastPointer;
    if (pointer && pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom) {
      return { x: pointer.x, y: pointer.y };
    }
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  }

  onPointerDown(event) {
    if (this.modalOperationActive) {
      // A transform drag belongs to one fresh primary pointer. A second
      // touch or non-primary mouse button must not steal or re-anchor it.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (!canStartTransformGesture(event, {
        modalPointerId: this.modalTransformPointerId,
        gizmoPointerId: this.gizmoPointer?.pointerId ?? null
      })) return;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      // Own the pointer by ID, not by its current DOM target. Some mobile
      // browsers retarget captured moves while a full-screen SVG guide is open.
      this.modalTransformPointerId = event.pointerId;
      // Start the free/constrained drag at the actual viewport press, not at
      // the toolbar's earlier pointer origin from when the modal was launched.
      this.onModalTransformPointerStart?.({ x: event.clientX, y: event.clientY }, event);
      this.onModalPointerStart?.(event);
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* capture is unavailable for some synthetic pointers */ }
      return;
    }
    if (this.groundPaintModeEnabled && event.button === 0) {
      // Ground paint reserves the primary pointer; orbit/selection must not
      // begin under a brush stroke. A rejected start remains non-destructive.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.groundPaintPointerId !== null) return;
      const accepted = this.onGroundPaintPointerStart?.(event);
      if (!accepted) return;
      this.groundPaintPointerId = event.pointerId;
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* some synthetic pointers cannot be captured */ }
      return;
    }
    if (this.sculptModeEnabled && event.button === 0) {
      // Sculpt mode reserves the primary pointer for a surface stroke. A
      // second pointer is ignored; turn Sculpt off to resume camera gestures.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (this.sculptPointerId !== null) return;
      const accepted = this.onSculptPointerStart?.(event);
      if (!accepted) return;
      this.sculptPointerId = event.pointerId;
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* pointer capture may be unavailable */ }
      return;
    }
    if (this.surfaceAlignMode && event.button === 0) {
      // Surface alignment owns one tap; it must not also orbit or select the
      // picked target. A second touch cancels only this pending tap.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.pointerType === 'touch') {
        this.activeTouchPointers.add(event.pointerId);
        if (this.activeTouchPointers.size > 1) {
          this.surfaceAlignPointerId = null;
          this.downPoint = null;
          return;
        }
      }
      if (this.surfaceAlignPointerId !== null) return;
      this.surfaceAlignPointerId = event.pointerId;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.downPoint = { x: event.clientX, y: event.clientY, button: 0, pointerId: event.pointerId, pointerType: event.pointerType || 'mouse', time: Date.now() };
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* capture is unavailable in some embedded browsers */ }
      return;
    }
    if (this.cursorSnapMode && event.button === 0) {
      // Cursor snapping owns one tap so it cannot also rotate the view or
      // change the current mesh/element selection.
      event.preventDefault();
      event.stopImmediatePropagation();
      if (event.pointerType === 'touch') {
        this.activeTouchPointers.add(event.pointerId);
        // A second finger cancels the pending snap tap before it can be
        // mistaken for a one-finger placement when either pointer is lifted.
        if (this.activeTouchPointers.size > 1) {
          this.cursorSnapPointerId = null;
          this.downPoint = null;
          return;
        }
      }
      if (this.cursorSnapPointerId !== null) return;
      this.cursorSnapPointerId = event.pointerId;
      this.lastPointer = { x: event.clientX, y: event.clientY };
      this.downPoint = { x: event.clientX, y: event.clientY, button: 0, pointerId: event.pointerId, pointerType: event.pointerType || 'mouse', time: Date.now() };
      try { this.renderer.domElement.setPointerCapture(event.pointerId); } catch { /* capture is unavailable in some embedded browsers */ }
      return;
    }
    this.lastPointer = { x: event.clientX, y: event.clientY };
    if (event.button === 0 && this.selectionTool !== 'tap') {
      this.onBeforePick?.({ x: event.clientX, y: event.clientY, event });
      event.preventDefault();
      event.stopImmediatePropagation();
      this.onSelectionGestureStart?.(event, this.selectionTool);
      return;
    }
    if (event.pointerType === 'touch') {
      this.activeTouchPointers.add(event.pointerId);
      // A second finger starts a gesture, never a tap-selection or cursor long-press.
      if (this.activeTouchPointers.size > 1) this.downPoint = null;
      else this.downPoint = { x: event.clientX, y: event.clientY, button: 0, pointerId: event.pointerId, pointerType: 'touch', time: Date.now() };
    } else {
      this.downPoint = { x: event.clientX, y: event.clientY, button: event.button, pointerId: event.pointerId, pointerType: 'mouse', time: Date.now() };
      if (event.button === 0) this.controls.mouseButtons.LEFT = event.shiftKey ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
    }

    if (event.button === 1 && event.shiftKey) this.controls.mouseButtons.MIDDLE = THREE.MOUSE.PAN;
    else if (event.button === 1) this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;

    // Shift + right-click places the 3D cursor instead of starting a pan.
    if (event.pointerType !== 'touch' && event.button === 2 && event.shiftKey) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.placeCursorFromPointer(event.clientX, event.clientY);
      this.downPoint = null;
    }
  }

  onPointerUp(event) {
    if (event.pointerType === 'touch') this.activeTouchPointers.delete(event.pointerId);
    if (event.button === 0 && event.pointerType !== 'touch') this.controls.mouseButtons.LEFT = THREE.MOUSE.ROTATE;
    if (event.button === 1) this.controls.mouseButtons.MIDDLE = THREE.MOUSE.ROTATE;

    if (this.surfaceAlignPointerId === event.pointerId) {
      this.surfaceAlignPointerId = null;
      const down = this.downPoint;
      this.downPoint = null;
      if (down?.pointerId === event.pointerId && down.button === 0) {
        const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
        const isTap = distance < 7 && Date.now() - down.time < 900;
        if (isTap && (event.pointerType !== 'touch' || this.activeTouchPointers.size === 0)) {
          void this.alignRotationFromPointer(event.clientX, event.clientY, event);
        }
      }
      return;
    }

    if (this.cursorSnapPointerId === event.pointerId) {
      this.cursorSnapPointerId = null;
      const down = this.downPoint;
      this.downPoint = null;
      if (down?.pointerId === event.pointerId && down.button === 0) {
        const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
        const isTap = distance < 7 && Date.now() - down.time < 900;
        if (isTap && (event.pointerType !== 'touch' || this.activeTouchPointers.size === 0)) {
          void this.snapCursorFromPointer(event.clientX, event.clientY, event);
        }
      }
      return;
    }

    const down = this.downPoint;
    if (!down || down.pointerId !== event.pointerId || down.button !== 0) return;
    const distance = Math.hypot(event.clientX - down.x, event.clientY - down.y);
    const isTap = distance < 6 && Date.now() - down.time < 650;
    this.downPoint = null;
    if (isTap && (event.pointerType !== 'touch' || this.activeTouchPointers.size === 0)) {
      this.pick(event.clientX, event.clientY, event);
    }
  }

  setCursorSnapMode(enabled) {
    const next = Boolean(enabled);
    if (next && (this.modalOperationActive || this.cameraView || this.groundPaintModeEnabled || this.sculptModeEnabled || this.surfaceAlignMode)) {
      this.onStatus?.('Finish the active viewport tool before enabling Cursor Snap.');
      return false;
    }
    if (this.cursorSnapMode === next) return this.cursorSnapMode;
    this.cursorSnapMode = next;
    this.cursorSnapPointerId = null;
    this.downPoint = null;
    this.onCursorSnapModeChange?.(next);
    this.onStatus?.(next ? 'Cursor Snap armed · tap a visible mesh element or tap Cancel Snap to stop.' : 'Cursor Snap off.');
    return next;
  }

  setSurfaceAlignModeEnabled(enabled) {
    const next = Boolean(enabled);
    if (next && (this.modalOperationActive || this.cameraView || this.groundPaintModeEnabled ||
        this.sculptModeEnabled || this.cursorSnapMode)) {
      this.onStatus?.('Finish or cancel the active viewport tool before enabling Surface Align.');
      return false;
    }
    if (this.surfaceAlignMode === next) return this.surfaceAlignMode;
    this.surfaceAlignMode = next;
    this.surfaceAlignPointerId = null;
    this.downPoint = null;
    this.onSurfaceAlignModeChange?.(next);
    this.onStatus?.(next
      ? 'Surface Align armed · tap an unselected visible mesh face or tap Cancel Align to stop.'
      : 'Surface Align off.');
    return next;
  }

  async alignRotationFromPointer(x, y, event = null) {
    if (!this.contentGroup || typeof this.onSurfaceAlign !== 'function') return false;
    this.onBeforePick?.({ x, y, event });
    this.pointer.copy(this.pointerToNdc(x, y));
    this.camera.updateWorldMatrix(true, false);
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visibleMeshes = [];
    let truncated = false;
    const maxPickMeshes = 512;
    this.contentGroup.traverse(object => {
      if (!object?.isMesh || !this.isViewportObjectVisible(object)) return;
      if (visibleMeshes.length >= maxPickMeshes) { truncated = true; return; }
      visibleMeshes.push(object);
    });
    // Do not pick from a partial occluder set: the actual front-most surface
    // could be missing when a very dense scene exceeds the defensive cap.
    if (truncated) {
      this.onStatus?.('Surface Align is unavailable in this scene · reduce visible mesh count below 513.');
      return false;
    }
    const previousLayerMask = this.raycaster.layers.mask;
    this.raycaster.layers.mask = this.camera.layers.mask;
    let hit = null;
    try {
      hit = this.raycaster.intersectObjects(visibleMeshes, false)
        .find(candidate => candidate.object?.isMesh && candidate.point?.isVector3 && candidate.face?.normal?.isVector3) || null;
    } finally {
      this.raycaster.layers.mask = previousLayerMask;
    }
    if (!hit) {
      this.onStatus?.('No visible mesh face at that point · tap a visible face to align rotation.');
      return false;
    }
    hit.object.updateWorldMatrix?.(true, false);
    const normal = hit.face.normal.clone()
      .applyMatrix3(new THREE.Matrix3().getNormalMatrix(hit.object.matrixWorld))
      .normalize();
    if (!normal.toArray().every(Number.isFinite) || normal.lengthSq() < 1e-10) {
      this.onStatus?.('That surface has no usable normal · choose another face.');
      return false;
    }
    try {
      const accepted = await this.onSurfaceAlign(hit, normal, { x, y }, event);
      if (accepted) this.setSurfaceAlignModeEnabled(false);
      return Boolean(accepted);
    } catch (error) {
      this.onStatus?.(`Surface alignment failed · ${error?.message || String(error)}`);
      return false;
    }
  }

  async snapCursorFromPointer(x, y, event = null) {
    if (!this.contentGroup || typeof this.onCursorSnap !== 'function') return false;
    this.onBeforePick?.({ x, y, event });
    this.pointer.copy(this.pointerToNdc(x, y));
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const pickableObjects = this.getVisibleSceneMeshes();
    const hit = this.raycaster.intersectObjects(pickableObjects, false)
      .find(candidate => candidate.object?.isMesh && candidate.point?.isVector3) || null;
    if (!hit) {
      this.onStatus?.('No visible mesh surface at that point. Tap a mesh to snap the cursor.');
      return false;
    }
    try {
      const accepted = await this.onCursorSnap(hit, { x, y }, event);
      if (accepted) this.setCursorSnapMode(false);
      return Boolean(accepted);
    } catch (error) {
      this.onStatus?.(`Cursor snap failed · ${error?.message || String(error)}`);
      return false;
    }
  }

  pointerToNdc(x,y) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    return new THREE.Vector2(((x-rect.left)/rect.width)*2-1,-((y-rect.top)/rect.height)*2+1);
  }

  raycastMeshAt(x, y, mesh) {
    if (!mesh?.isMesh || !this.isViewportObjectVisible(mesh) || !this.contentGroup) return null;
    mesh.updateWorldMatrix?.(true, false);
    this.pointer.copy(this.pointerToNdc(x, y));
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const visibleObjects = this.getVisibleSceneMeshes();
    const firstSurface = this.raycaster.intersectObjects(visibleObjects, false).find(hit => hit.object?.isMesh) || null;
    return firstSurface?.object === mesh ? firstSurface : null;
  }

  pick(x,y,event = null) {
    if (!this.contentGroup) return;
    this.onBeforePick?.({ x, y, event });
    this.pointer.copy(this.pointerToNdc(x,y)); this.raycaster.setFromCamera(this.pointer,this.camera);
    const visibleSceneMeshes = this.getVisibleSceneMeshes();
    const occlusionHit = this.raycaster.intersectObjects(visibleSceneMeshes, false)
      .find(hit => hit.object?.isMesh) || null;
    const pickableObjects = visibleSceneMeshes.filter(object => object.userData?.selectionLocked !== true);
    const meshHit = this.raycaster.intersectObjects(pickableObjects, false)
      .find(hit => hit.object?.isMesh && hit.object.userData?.hem) || null;

    // Armature bone pick proxies live beside the mesh collection. They are
    // deliberately excluded from editable meshes and use a wider invisible
    // hit volume so touch/pen selection does not depend on a pixel-perfect tap.
    const boneTargets = [];
    if (this.canSelectBone?.() !== false) {
      this.scene.traverse(object => {
        if (object?.userData?.bl3ndArmatureBonePickTarget === true && this.isViewportObjectVisible(object)) {
          boneTargets.push(object);
        }
      });
    }
    const boneCandidate = boneTargets.length
      ? this.raycaster.intersectObjects(boneTargets, false).find(hit => hit.object?.userData?.bl3ndArmatureBonePickTarget === true) || null
      : null;
    const boneIds = boneCandidate?.object?.userData?.bl3ndArmatureBoneIds;
    const boneHit = boneCandidate && Number.isInteger(boneCandidate.instanceId) && Array.isArray(boneIds)
      ? {
          ...boneCandidate,
          armatureId: boneCandidate.object.userData.bl3ndArmatureId,
          boneId: boneIds[boneCandidate.instanceId]
        }
      : null;

    // Light guides live beside the mesh collection, so they can be selected
    // without entering mesh selection counts or making the lights editable
    // mesh objects. Test each visible guide at a screen-relative line radius.
    const rect = this.renderer.domElement.getBoundingClientRect();
    const pixelHeight = Math.max(1, rect.height || this.container.clientHeight || 1);
    const lightGuides = this.scene.children.filter(child =>
      child.userData?.bl3ndLightHelper === true && child.visible === true && child.userData?.bl3ndSceneLight
    );
    let lightHit = null;
    for (const guide of lightGuides) {
      const light = guide.userData.bl3ndSceneLight;
      if (!light || light.visible === false) continue;
      const position = light.getWorldPosition(new THREE.Vector3());
      const distance = Math.max(0.01, this.camera.position.distanceTo(position));
      const unitsPerPixel = cameraUnitsPerPixel({
        projection: this.camera.isOrthographicCamera ? 'orthographic' : 'perspective',
        distance,
        fovDegrees: this.camera.fov || this.perspectiveFov,
        top: this.camera.top,
        bottom: this.camera.bottom,
        zoom: this.camera.zoom || 1,
        pixelHeight
      });
      this.raycaster.params.Line.threshold = Math.max(0.025, Math.min(0.45, (unitsPerPixel || 0.01) * 9));
      const candidate = this.raycaster.intersectObject(guide, true)
        .filter(hit => hit.object?.isLineSegments && hit.object.userData?.bl3ndSceneLight === light)
        .sort((a, b) => a.distance - b.distance)[0];
      if (candidate && (!lightHit || candidate.distance < lightHit.distance)) {
        lightHit = { ...candidate, light };
      }
    }

    const selected = resolveViewportScenePick({ meshHit, occlusionHit, boneHit, lightHit, occlusionSlack: 0.01 });
    if (selected.kind === 'bone') {
      this.onSelectBone?.(selected.armatureId, selected.boneId, selected.hit, this.pointer, event);
      return;
    }
    if (selected.kind === 'light') {
      this.onSelectLight?.(selected.light, this.pointer, event);
      return;
    }
    this.onSelect?.(selected.kind === 'mesh' ? selected.hit : null, this.pointer, event);
  }

  placeCursorFromPointer(x,y) {
    this.onBeforePick?.({ x, y, event: null });
    this.pointer.copy(this.pointerToNdc(x,y)); this.raycaster.setFromCamera(this.pointer,this.camera);
    const pickableObjects = this.getVisibleSceneMeshes();
    const hits = this.contentGroup ? this.raycaster.intersectObjects(pickableObjects, false) : [];
    let point;
    if (hits.length) point = hits[0].point.clone();
    else {
      const plane = new THREE.Plane(new THREE.Vector3(0,0,1),0); point = new THREE.Vector3(); this.raycaster.ray.intersectPlane(plane,point);
    }
    if (point) this.onCursor?.(point);
  }

  projectionMode() {
    return this.camera?.isOrthographicCamera ? 'orthographic' : 'perspective';
  }

  enterCameraView(camera) {
    if (!camera?.isPerspectiveCamera || this.modalOperationActive || this.controls?.enabled === false && !this.cameraView) {
      this.onStatus?.('Finish the active operation before entering Camera View.');
      return false;
    }
    if (this.cameraView === camera) return true;
    if (this.cursorSnapMode) this.setCursorSnapMode(false);
    if (this.surfaceAlignMode) this.setSurfaceAlignModeEnabled(false);
    if (this.localViewActive) this.exitLocalView({ notify: false });
    if (this.cameraView) this.exitCameraView();
    this.cameraNavigationState = {
      camera: this.camera,
      target: this.controls.target.clone(),
      enabled: this.controls.enabled
    };
    const aspect = this.viewportAspect || Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    camera.userData?.bl3ndCameraHelper?.update?.();
    this.cameraView = camera;
    this.camera = camera;
    this.controls.object = camera;
    this.controls.enabled = false;
    this.updateGroundGridDetail(true);
    this.updateTransformGuide(null);
    this.onCameraViewChange?.(camera);
    this.onStatus?.(`Camera View · ${camera.name || 'Camera'} · use Scene controls to adjust its position, rotation and field of view`);
    return true;
  }

  exitCameraView() {
    if (!this.cameraView || !this.cameraNavigationState) return false;
    const state = this.cameraNavigationState;
    this.cameraView = null;
    this.cameraNavigationState = null;
    this.camera = state.camera;
    this.controls.object = state.camera;
    this.controls.target.copy(state.target);
    this.controls.enabled = state.enabled;
    this.controls.update();
    this.updateGroundGridDetail(true);
    this.updateTransformGuide(this.transformGuideState);
    this.onProjectionChange?.(this.projectionMode());
    this.onCameraViewChange?.(null);
    this.onStatus?.('Camera View closed · previous viewport navigation restored');
    return true;
  }

  setOrthographicViewHeight(viewHeight) {
    if (!this.camera?.isOrthographicCamera || !Number.isFinite(viewHeight) || viewHeight <= 1e-8) return false;
    const frustum = orthographicFrustum(viewHeight, this.viewportAspect || this.camera.aspect || 1);
    if (!frustum) return false;
    Object.assign(this.camera, frustum);
    this.camera.zoom = 1;
    this.camera.updateProjectionMatrix();
    return true;
  }

  /** Switch projection without changing the target, view direction or apparent scale. */
  toggleProjection() {
    if (this.cameraView) {
      this.onStatus?.('Exit Camera View before changing the viewport projection.');
      return false;
    }
    if (this.modalOperationActive || this.controls?.enabled === false) {
      this.onStatus?.('Finish or cancel the active operation before changing projection.');
      return false;
    }
    const previous = this.camera;
    const target = this.controls.target.clone();
    const offset = previous.position.clone().sub(target);
    const distance = Math.max(0.15, offset.length());
    const direction = offset.lengthSq() > 1e-12 ? offset.normalize() : new THREE.Vector3(0, -1, 0);
    const up = previous.up.clone();
    const quaternion = previous.quaternion.clone();
    const aspect = previous.aspect || this.viewportAspect || Math.max(1, this.container.clientWidth) / Math.max(1, this.container.clientHeight);
    const near = Math.max(0.001, previous.near || 0.05);
    const far = Math.max(near + 1, previous.far || 2000);
    let next;

    if (previous.isPerspectiveCamera) {
      const viewHeight = perspectiveViewHeight(distance, previous.fov || this.perspectiveFov, previous.zoom || 1);
      const frustum = orthographicFrustum(viewHeight, aspect);
      if (!frustum) return false;
      next = new THREE.OrthographicCamera(frustum.left, frustum.right, frustum.top, frustum.bottom, near, far);
      next.zoom = 1;
      next.aspect = aspect;
      next.position.copy(previous.position);
      next.up.copy(up);
      next.quaternion.copy(quaternion);
    } else {
      const viewHeight = orthographicViewHeight(previous.top, previous.bottom, previous.zoom || 1);
      const perspectiveZoom = 1;
      const nextDistance = perspectiveDistanceForViewHeight(viewHeight, this.perspectiveFov, perspectiveZoom);
      if (!Number.isFinite(nextDistance)) return false;
      next = new THREE.PerspectiveCamera(this.perspectiveFov, aspect, near, far);
      next.position.copy(target).addScaledVector(direction, Math.max(this.controls.minDistance || 0.15, nextDistance));
      next.up.copy(up);
      next.quaternion.copy(quaternion);
    }

    next.updateProjectionMatrix();
    next.updateMatrixWorld(true);
    this.camera = next;
    // OrbitControls exposes its camera as a replaceable public object; the DOM
    // listeners and damping state remain intact while subsequent updates use
    // the new camera's perspective/orthographic branch.
    this.controls.object = next;
    this.controls.target.copy(target);
    this.controls.update();
    this.updateTransformGuide(this.transformGuideState);
    const mode = this.projectionMode();
    this.onProjectionChange?.(mode);
    this.onStatus?.(`${mode === 'orthographic' ? 'Orthographic' : 'Perspective'} projection`);
    return true;
  }

  /** Restore the default perspective framing without changing any scene geometry. */
  resetDefaultView(subject = null) {
    if (this.localViewActive) this.exitLocalView({ notify: false });
    if (this.cameraView) this.exitCameraView();
    if (this.modalOperationActive || this.controls?.enabled === false) return false;
    if (this.camera?.isOrthographicCamera) this.toggleProjection();

    const bounds = new THREE.Box3();
    const subjects = Array.isArray(subject) ? subject : subject ? [subject] : [];
    for (const object of subjects) if (object?.isObject3D) bounds.expandByObject(object);
    const sphere = bounds.isEmpty() ? new THREE.Sphere(new THREE.Vector3(0, 0, 0), 1) : bounds.getBoundingSphere(new THREE.Sphere());
    const target = sphere.center;
    const radius = Math.max(1, Number(sphere.radius) || 1);
    const direction = new THREE.Vector3(7, -9, 7).normalize();
    const distance = radius * 3.1;

    this.controls.target.copy(target);
    this.camera.up.set(0, 0, 1);
    this.camera.position.copy(target).addScaledVector(direction, distance);
    this.camera.near = Math.max(0.01, radius / 100);
    this.camera.far = Math.max(2000, radius * 1000);
    this.camera.updateProjectionMatrix();
    this.camera.lookAt(target);
    this.controls.update();
    this.transformGuideState = null;
    this.updateTransformGuide(null);
    this.onProjectionChange?.('perspective');
    this.onStatus?.('Default perspective workspace restored');
    return true;
  }

  setView(view) {
    if (this.cameraView) { this.onStatus?.('Exit Camera View to use a standard viewport view.'); return false; }
    const target = this.controls.target.clone(); const distance = this.camera.position.distanceTo(target) || 10;
    const vectors = { front:new THREE.Vector3(0,-1,0), back:new THREE.Vector3(0,1,0), right:new THREE.Vector3(1,0,0), left:new THREE.Vector3(-1,0,0), top:new THREE.Vector3(0,0,1), bottom:new THREE.Vector3(0,0,-1) };
    const direction = vectors[view]; if (!direction) return;
    this.camera.position.copy(target).addScaledVector(direction,distance);
    if (view === 'top' || view === 'bottom') this.camera.up.set(0,1,0); else this.camera.up.set(0,0,1);
    this.camera.lookAt(target); this.controls.update();
  }

  orbitStep({ horizontalSteps = 0, verticalSteps = 0 } = {}) {
    if (this.cameraView) { this.onStatus?.('Exit Camera View to orbit the viewport.'); return false; }
    const target = this.controls.target.clone();
    const offset = this.camera.position.clone().sub(target);
    const nextOffset = orbitOffsetBySteps(offset.toArray(), this.camera.up.toArray(), horizontalSteps, verticalSteps);
    if (!nextOffset) return false;
    this.camera.position.copy(target).add(new THREE.Vector3(...nextOffset));
    const nextUp = rotateViewUpByHorizontalSteps(this.camera.up.toArray(), horizontalSteps);
    if (nextUp) this.camera.up.set(...nextUp).normalize();
    this.camera.lookAt(target);
    this.controls.update();
    return true;
  }

  frame(object) {
    return this.frameObjects(object ? [object] : []);
  }

  frameObjects(objects = []) {
    if (this.cameraView || !Array.isArray(objects) || !objects.length) return false;
    const bounds = new THREE.Box3();
    for (const object of objects) {
      if (!object?.isObject3D) continue;
      object.updateMatrixWorld(true);
      bounds.expandByObject(object);
    }
    if (bounds.isEmpty()) return false;
    const sphere = bounds.getBoundingSphere(new THREE.Sphere());
    const target = sphere.center;
    const radius = Math.max(1, sphere.radius);
    const direction = this.camera.position.clone().sub(this.controls.target).normalize();
    const fitDistance = radius * 3.1;
    this.controls.target.copy(target);
    this.camera.position.copy(target).addScaledVector(direction, fitDistance);
    this.camera.near = Math.max(0.01, radius / 100);
    this.camera.far = radius * 1000;
    if (this.camera.isOrthographicCamera) this.setOrthographicViewHeight(perspectiveViewHeight(fitDistance, this.perspectiveFov));
    else this.camera.updateProjectionMatrix();
    this.camera.lookAt(target);
    this.controls.update();
    return true;
  }

  /**
   * Reframe a multi-face / multi-edge edit selection and choose a view that
   * exposes the greatest combined projected area of its incident faces.
   * The topology argument is the immutable source mesh captured before a modal
   * operator replaces the live half-edge data with its preview candidate.
   * `focusFaceId` overrides group scoring and frames one active Individual Faces target.
   */
  frameSelection(object, topology, { faceIds = [], edgeIds = [], vertexIds = [], focusFaceId = null, force = false } = {}) {
    if (this.cameraView || !object || !topology?.faces?.length || !topology?.positions?.length) return false;
    const focusedFaceId = Number.isInteger(focusFaceId) && topology.faces[focusFaceId] ? focusFaceId : null;
    const selectedFaces = new Set();
    if (focusedFaceId !== null) {
      // Individual Faces Bevel deliberately frames one editable target at a
      // time, even when the complete selection has balanced/opposing normals.
      selectedFaces.add(focusedFaceId);
    } else {
      for (const faceId of faceIds) if (Number.isInteger(faceId) && topology.faces[faceId]) selectedFaces.add(faceId);
      for (const edgeId of edgeIds) {
        const edge = topology.edges?.[edgeId];
        for (const halfEdge of edge?.halfEdges || []) {
          const faceId = halfEdge.face?.id;
          if (Number.isInteger(faceId) && topology.faces[faceId]) selectedFaces.add(faceId);
        }
      }
      if (vertexIds.length) {
        const selectedVertices = new Set(vertexIds);
        topology.faces.forEach((face, faceId) => {
          if (face.some(vertexId => selectedVertices.has(vertexId))) selectedFaces.add(faceId);
        });
      }
      // One selected face/edge is already visible; avoid surprising camera
      // jumps. Reframe only when the user's actual topology selection is a set.
      const selectedElementCount = new Set(faceIds).size + new Set(edgeIds).size + new Set(vertexIds).size;
      if (!force && (selectedElementCount < 2 || selectedFaces.size < 2)) return false;
    }

    object.updateMatrixWorld(true);
    const selectedBounds = new THREE.Box3();
    const faceSamples = [];
    for (const faceId of selectedFaces) {
      const face = topology.faces[faceId];
      const points = face.map(vertexId => {
        const position = topology.positions[vertexId];
        return position ? new THREE.Vector3(...position).applyMatrix4(object.matrixWorld) : null;
      });
      if (points.length < 3 || points.some(point => !point || !point.toArray().every(Number.isFinite))) continue;
      points.forEach(point => selectedBounds.expandByPoint(point));

      // Newell's area vector provides a stable, area-weighted normal for both
      // convex and simple concave polygon faces, in the object's world frame.
      const areaVector = new THREE.Vector3();
      for (let index = 0; index < points.length; index++) {
        const a = points[index], b = points[(index + 1) % points.length];
        areaVector.x += (a.y - b.y) * (a.z + b.z);
        areaVector.y += (a.z - b.z) * (a.x + b.x);
        areaVector.z += (a.x - b.x) * (a.y + b.y);
      }
      const doubleArea = areaVector.length();
      if (doubleArea > 1e-9) faceSamples.push({ normal: areaVector.multiplyScalar(1 / doubleArea).toArray(), weight: doubleArea * 0.5 });
    }
    if (selectedBounds.isEmpty() || !faceSamples.length) return false;

    const target = selectedBounds.getCenter(new THREE.Vector3());
    const selectedSphere = selectedBounds.getBoundingSphere(new THREE.Sphere());
    const objectSphere = new THREE.Box3().setFromObject(object).getBoundingSphere(new THREE.Sphere());
    const radius = focusedFaceId !== null
      ? Math.max(0.08, selectedSphere.radius * 1.38, objectSphere.radius * 0.28)
      : Math.max(0.08, selectedSphere.radius * 1.12, objectSphere.radius * 0.62);
    const currentDirection = this.camera.position.clone().sub(this.controls.target).normalize();
    const viewDirection = new THREE.Vector3(...chooseSelectionViewDirection(faceSamples, currentDirection.toArray()));

    const verticalFov = THREE.MathUtils.degToRad(this.perspectiveFov);
    const horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * Math.max(0.1, this.camera.aspect));
    const limitingHalfFov = Math.max(0.05, Math.min(verticalFov, horizontalFov) / 2);
    const distance = radius / Math.sin(limitingHalfFov) * 1.12;

    this.controls.target.copy(target);
    this.camera.up.set(0, 0, 1);
    if (Math.abs(viewDirection.dot(this.camera.up)) > 0.96) this.camera.up.set(0, 1, 0);
    this.camera.position.copy(target).addScaledVector(viewDirection, distance);
    this.camera.near = Math.max(0.01, radius / 100);
    this.camera.far = Math.max(2000, radius * 1000);
    if (this.camera.isOrthographicCamera) this.setOrthographicViewHeight(perspectiveViewHeight(distance, this.perspectiveFov));
    else this.camera.updateProjectionMatrix();
    this.camera.lookAt(target);
    this.controls.update();
    return true;
  }

  /** Render one camera still to a PNG Blob without changing saved scene data. */
  async renderStill(camera, { width, height } = {}) {
    if (this.renderCaptureActive) throw new Error('A camera render is already in progress.');
    if (!camera?.isPerspectiveCamera || camera.parent !== this.scene) {
      throw new Error('Choose an available scene camera before rendering.');
    }
    const outputWidth = Number(width), outputHeight = Number(height);
    const outputPixels = outputWidth * outputHeight;
    if (!Number.isInteger(outputWidth) || !Number.isInteger(outputHeight) ||
        outputWidth < 320 || outputHeight < 180 || outputWidth > 2560 || outputHeight > 1440 ||
        outputPixels > 2560 * 1440) {
      throw new Error('The requested camera render size is outside the supported output budget.');
    }
    const canvas = this.renderer?.domElement;
    if (!canvas || typeof canvas.toBlob !== 'function') {
      throw new Error('This browser cannot export the active renderer canvas as a PNG image.');
    }

    const renderer = this.renderer;
    const previousSize = renderer.getSize(new THREE.Vector2());
    const previousPixelRatio = renderer.getPixelRatio?.() || 1;
    const previousAspect = camera.aspect;
    const hiddenObjects = [];
    const localViewMasks = [];
    const previousGroundCoverWindPause = this.groundCoverWindExportPaused;
    const hide = object => {
      if (!object || object.visible !== true) return;
      hiddenObjects.push(object);
      object.visible = false;
    };
    const restoreAnimations = this.pauseWaterAnimationsForExport();
    this.groundCoverWindExportPaused = true;
    this.groundCoverWindLastUpdate = -Infinity;
    this.updateAnimatedGroundCoverWind();
    this.renderCaptureActive = true;

    try {
      // Local View is a temporary editor filter, not a scene-render setting.
      // Restore each tracked mesh's original render layers for this capture,
      // then put its exact temporary mask back in the finally block.
      if (this.localViewState?.active) {
        for (const [object, originalMask] of this.localViewState.originalMasks) {
          if (!object?.layers || !Number.isInteger(originalMask)) continue;
          localViewMasks.push({ object, mask: object.layers.mask });
          object.layers.mask = originalMask;
        }
        if (localViewMasks.length) {
          this.invalidateGroundCoverRegistry();
          this.refreshGroundCoverRegistry();
        }
      }

      // Editor-only guides never appear in the camera output. The actual mesh,
      // material, scene-light, studio-environment and Ground objects remain.
      hide(this.gridFine);
      hide(this.gridCoarse);
      hide(this.axes);
      hide(this.animationMotionPathGroup);
      for (const overlay of this.editOverlays.values()) hide(overlay?.group);
      this.scene.traverse(object => {
        const data = object?.userData || {};
        if (data.bl3ndSelectionOutline || data.bl3ndCameraHelper === true || data.bl3ndLightHelper === true || data.bl3ndArmatureHelper === true) hide(object);
      });

      camera.aspect = outputWidth / outputHeight;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(1);
      renderer.setSize(outputWidth, outputHeight, false);
      if (renderer.shadowMap) renderer.shadowMap.needsUpdate = true;
      this.scene.updateMatrixWorld(true);
      camera.updateMatrixWorld(true);
      if (typeof renderer.renderAsync === 'function') await renderer.renderAsync(this.scene, camera);
      else renderer.render(this.scene, camera);

      const blob = await new Promise((resolve, reject) => {
        try {
          canvas.toBlob(value => value ? resolve(value) : reject(new Error('The browser could not encode the camera render as PNG.')), 'image/png');
        } catch (error) {
          reject(error);
        }
      });
      if (!(blob instanceof Blob) || blob.type !== 'image/png' || blob.size <= 0) {
        throw new Error('The camera render did not produce a valid PNG image.');
      }
      return blob;
    } finally {
      camera.aspect = previousAspect;
      camera.updateProjectionMatrix();
      hiddenObjects.forEach(object => { object.visible = true; });
      localViewMasks.forEach(({ object, mask }) => { object.layers.mask = mask; });
      if (localViewMasks.length) {
        this.invalidateGroundCoverRegistry();
        try { this.refreshGroundCoverRegistry(); } catch { /* Keep the viewport's Local View state even if a render-only preview cannot rebuild. */ }
      }
      this.groundCoverWindExportPaused = previousGroundCoverWindPause;
      this.groundCoverWindLastUpdate = -Infinity;
      this.renderCaptureActive = false;
      try { restoreAnimations?.(); } catch { /* Preserve the capture result while recovering the animation clocks best-effort. */ }
      if (this.renderCaptureResizePending) {
        this.renderCaptureResizePending = false;
        this.resize();
      } else {
        renderer.setPixelRatio(previousPixelRatio);
        renderer.setSize(previousSize.x, previousSize.y, false);
      }
      if (this.running) renderer.render(this.scene, this.camera);
    }
  }

  animate = () => {
    if (!this.running) return;
    requestAnimationFrame(this.animate);
    // Freeze viewport navigation, generated cover, wind and water while a
    // still image is being captured or encoded. The next frame resumes normally.
    if (this.renderCaptureActive) return;
    const now = performance.now();
    this.controls.update();
    this.updateGroundGridDetail();
    this.refreshGroundCoverRegistry(now);
    this.updateAnimatedGroundCoverWind(now);
    this.updateAnimatedWaterSurfaces(now);
    this.updateAnimatedVegetationWind(now);
    if (this.selectionOutlinesDirty) this.updateSelectionOutlines();
    this.renderer.render(this.scene,this.camera);
  };

  dispose() {
    this.exitLocalView({ notify: false });
    this.clearAnimationMotionPaths();
    this.setCursorSnapMode(false);
    this.setSurfaceAlignModeEnabled(false);
    this.running = false;
    this.clearEditOverlay();
    this.transformGuideSvg?.remove();
    this.groundPaintCursor?.remove();
    window.removeEventListener('pointermove', this.trackPointer);
    window.removeEventListener('pointermove', this.transformGuidePointerMove);
    window.removeEventListener('pointermove', this.modalTransformPointerMove, true);
    window.removeEventListener('pointerup', this.transformGuidePointerUp);
    window.removeEventListener('pointerup', this.modalTransformPointerEnd, true);
    window.removeEventListener('pointercancel', this.transformGuidePointerCancel);
    window.removeEventListener('pointercancel', this.modalTransformPointerEnd, true);
    window.removeEventListener('pointermove', this.groundPaintPointerMove, true);
    window.removeEventListener('pointerup', this.groundPaintPointerEnd, true);
    window.removeEventListener('pointercancel', this.groundPaintPointerCancel, true);
    window.removeEventListener('pointermove', this.sculptPointerMove, true);
    window.removeEventListener('pointerup', this.sculptPointerEnd, true);
    window.removeEventListener('pointercancel', this.sculptPointerCancel, true);
    this.renderer.domElement.removeEventListener('pointercancel', this.viewportPickPointerInterrupted);
    this.renderer.domElement.removeEventListener('lostpointercapture', this.viewportPickPointerInterrupted);
    this.resizeObserver?.disconnect();
    this.controls.dispose();
    if (this.scene?.environment === this.studioEnvironmentTexture || this.scene?.environment === this.customEnvironmentTexture) this.scene.environment = null;
    this.customEnvironmentTexture?.dispose();
    this.studioEnvironmentTexture?.dispose();
    for (const ground of [...this.groundCoverInstances.keys()]) this.removeGroundCoverVisual(ground);
    for (const resources of this.groundCoverResources.values()) {
      resources.geometry?.dispose?.();
      resources.material?.dispose?.();
    }
    this.groundCoverResources.clear();
    for (const resources of this.groundCoverAccentResources.values()) {
      resources.geometry?.dispose?.();
      resources.material?.dispose?.();
    }
    this.groundCoverAccentResources.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
