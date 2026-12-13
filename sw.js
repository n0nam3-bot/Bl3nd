const RELEASE_VERSION = new URL(self.location.href).searchParams.get('v') || '0.1.325';
const CACHE_VERSION = RELEASE_VERSION.replace(/[^a-zA-Z0-9._-]/g, '-');
const SHELL_CACHE = `bl3nd-shell-${CACHE_VERSION}`;
const RUNTIME_CACHE = `bl3nd-runtime-${CACHE_VERSION}`;
const APP_SHELL = [
  './', './index.html', './manifest.json', './src/styles.css',
  './src/main.js', './src/sculpt/SculptBrushes.js', './src/sculpt/LocalizedTopology.js', './src/sculpt/LocalizedTopologyPreview.js', './src/workers/sculpt-topology.worker.js', './src/sculpt/VoxelRemesh.js', './src/workers/sculpt-remesh.worker.js', './src/core/DeviceCapabilities.js', './src/core/MaterialSettings.js', './src/core/MaterialImageTexture.js', './src/core/UVMapping.js', './src/core/UVSmartUnwrap.js', './src/core/UVIslandPins.js', './src/core/UVVertexPins.js', './src/core/UVStretchOptimizer.js', './src/core/UVAtlasStretchEditing.js', './src/core/UVChartDiagnostics.js', './src/core/UVTexelDensity.js', './src/core/UVIslandAlignment.js', './src/core/SceneLighting.js', './src/core/EnvironmentMapAsset.js', './src/core/ViewportVisualPolicy.js', './src/core/RendererSelection.js', './src/core/CommandBus.js', './src/core/InactiveMeshStore.js', './src/core/LocalViewState.js', './src/core/ObjectOrigin.js', './src/core/SelectionCenter.js', './src/core/CursorSnap.js', './src/core/SnapshotStream.js', './src/core/SnapshotDecode.js', './src/core/CooperativeRestore.js', './src/workers/undo-snapshot.worker.js', './src/core/SceneAutosave.js', './src/core/HistoryLabel.js', './src/core/HistoryBranchConfirmation.js', './src/core/ObjectSelection.js', './src/core/ObjectSelectionLock.js', './src/core/MeshSeparation.js', './src/core/MultiObjectSeparation.js', './src/core/MergeByDistance.js', './src/core/JoinObjects.js', './src/core/FaceMaterialAssignment.js', './src/core/MaterialSlotManagement.js', './src/core/RenderOutput.js', './src/core/AnimationTimeline.js', './src/core/MaterialAnimation.js', './src/core/AnimationCurves.js', './src/core/AnimationDopeSheet.js', './src/core/AnimationGraphEditor.js', './src/core/AnimationActions.js', './src/core/AnimationActionPlayback.js', './src/core/AnimationNLA.js', './src/core/AnimationMotionPaths.js', './src/core/AnimationBake.js', './src/core/AnimationExport.js', './src/core/AnimationConstraints.js', './src/core/BoneAnimation.js', './src/core/BoneAnimationNLA.js', './src/core/BoneIK.js', './src/core/ArmatureRig.js', './src/core/VertexGroups.js', './src/core/Skinning.js', './src/core/PropertyDrivers.js', './src/core/SceneCollections.js', './src/core/ObjectParenting.js',
  './src/core/HalfEdgeMesh.js', './src/core/TopologyDiagnostics.js', './src/core/FaceRegionBoundary.js', './src/core/SelectionView.js', './src/core/SceneDocument.js', './src/core/MultiObjectEditMode.js', './src/core/GroundObject.js', './src/core/GroundSurfaceLayerTexture.js', './src/core/GroundSurfaceLayerPaint.js', './src/core/WaterObject.js', './src/core/WaterShorelineFoam.js', './src/core/VegetationWind.js', './src/core/StructureObject.js', './src/core/TreeObject.js', './src/core/GrassObject.js', './src/core/RockObject.js', './src/core/FlowerObject.js', './src/core/BiomeScatter.js', './src/core/EnvironmentMaterials.js', './src/core/CameraObject.js', './src/core/SceneLightObject.js', './src/core/ViewportScenePick.js', './src/core/SceneTransformTarget.js', './src/core/UndoManager.js', './src/core/ScreenRegion.js', './src/core/TransformOrientation.js', './src/core/TransformReadout.js', './src/core/TransformSnap.js', './src/core/TransformTargetSnap.js', './src/core/ScaleTargetDistance.js', './src/core/SurfaceNormalAlignment.js', './src/core/TransformGuideGeometry.js', './src/core/ViewportNavigation.js', './src/core/CameraProjection.js', './src/core/ProjectionToggle.js', './src/core/TransformPivot.js', './src/core/ProportionalEditing.js', './src/core/SelectionAddMode.js', './src/core/TouchSelectionInput.js', './src/core/TransformGizmoInput.js', './src/core/SceneExplorerModel.js', './src/core/SceneExplorerSelection.js', './src/core/ObjectVisibility.js', './src/core/ObjectDuplicate.js', './src/core/ObjectRename.js', './src/core/TransformToolSelection.js', './src/core/EditOverlayStyle.js', './src/core/SelectedFaceRegions.js', './src/core/WarpedQuadTriangulation.js',
  './src/operators/ModalTransform.js', './src/operators/LoopCutModal.js', './src/operators/BevelModal.js', './src/operators/VertexBevelSegments.js', './src/operators/FaceOperationModal.js', './src/operators/MeshOperators.js',
  './src/input/KeyboardController.js', './src/input/TouchController.js', './src/input/SelectionGestureController.js',
  './src/io/ModelIO.js', './src/operators/SelectionOperators.js', './src/modifiers/ModifierStack.js', './src/modifiers/CatmullClark.js', './src/modifiers/MirrorGeometry.js', './src/modifiers/SolidifyGeometry.js', './src/modifiers/ModifierBudget.js', './src/modifiers/ModifierStackOrder.js',
  './src/ui/Viewport.js', './src/ui/SceneExplorer.js', './src/ui/EditModeOverlay.js', './src/ui/RadialPieMenu.js', './src/ui/CommandSearch.js', './src/core/GroundCoverInstances.js', './src/core/GroundCoverWind.js', './src/core/GroundCoverAccents.js', './src/workers/modifier.worker.js', './assets/icon.svg', './assets/icon-192.png', './assets/icon-512.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL_CACHE);
    // Bypass the browser HTTP cache when building a new app shell. This prevents a
    // new service worker from precaching an older copy of a changed repo file.
    const freshRequests = APP_SHELL.map(path => new Request(
      new URL(path, self.registration.scope),
      { cache: 'reload' }
    ));
    await cache.addAll(freshRequests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => (key.startsWith('forge-') || key.startsWith('bl3nd-')) && ![SHELL_CACHE, RUNTIME_CACHE].includes(key)).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin === self.location.origin && url.pathname.endsWith('/version.json')) {
    // This tiny marker must describe the latest deployed repository, not the
    // currently controlled app-shell cache. Never serve or store a stale copy.
    event.respondWith(fetch(new Request(request, { cache: 'no-store' })));
    return;
  }
  if (url.origin !== self.location.origin) {
    // Revalidate CDN ES modules and lazy-loaded Wasm on every online request.
    // A previous cache-first response could keep a damaged/stale dependency alive
    // across app releases. The cache remains an offline fallback only.
    if (request.destination === 'script' || url.pathname.endsWith('.wasm')) {
      event.respondWith((async () => {
        const cache = await caches.open(RUNTIME_CACHE);
        const cached = await cache.match(request);
        try {
          const response = await fetch(request);
          if (response.ok && response.type !== 'opaque') {
            try { await cache.put(request, response.clone()); }
            catch (cacheError) { console.warn('[Bl3nd runtime cache write]', cacheError); }
            return response;
          }
          return cached || response;
        } catch (networkError) {
          if (cached) return cached;
          throw networkError;
        }
      })());
    }
    return;
  }
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        // Navigation must reach GitHub Pages rather than a stale browser HTTP-cache entry.
        const response = await fetch(new Request(request, { cache: 'no-store' }));
        if (response.ok) {
          const cacheWrite = caches.open(SHELL_CACHE)
            .then(cache => cache.put('./index.html', response.clone()))
            .catch(() => {});
          event.waitUntil(cacheWrite);
        }
        return response;
      } catch {
        // Keep the last precached page usable when the device is genuinely offline.
        const currentCache = await caches.open(SHELL_CACHE);
        return (await currentCache.match('./index.html')) || caches.match('./index.html');
      }
    })());
    return;
  }
  event.respondWith((async () => {
    const currentCache = await caches.open(SHELL_CACHE);
    const cached = await currentCache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cacheWrite = currentCache.put(request, response.clone()).catch(() => {});
        event.waitUntil(cacheWrite);
      }
      return response;
    } catch (error) {
      const fallback = await caches.match(request);
      if (fallback) return fallback;
      throw error;
    }
  })());
});
