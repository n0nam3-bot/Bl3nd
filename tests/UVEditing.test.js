import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, main, html, worker, labels, handoff, regression, smart, pins] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../index.html'),
  read('../sw.js'), read('../src/core/HistoryLabel.js'), read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md'), read('../src/core/UVSmartUnwrap.js'), read('../src/core/UVIslandPins.js')
]);

test('SceneDocument supports generated, planar, box, cylinder and sphere UV mapping with reversible per-object transforms', () => {
  assert.match(scene, /getUVEditorSettings\(mesh = this\.activeObject\)/);
  assert.match(scene, /setUVMapping\(mapping, mesh = this\.activeObject\)/);
  assert.match(scene, /setUVTransform\(settings, mesh = this\.activeObject\)/);
  assert.match(scene, /uvMapping: \['planar', 'box', 'cylinder', 'sphere', 'smart'\]\.includes\(mesh\.userData\.bl3ndUVMapping\)/);
  assert.match(scene, /mesh\.userData\.bl3ndUVMapping === 'cylinder' \? normalizeCylinderUVBounds/);
  assert.match(scene, /mesh\.userData\.bl3ndUVMapping === 'sphere' \? normalizeSphereUVBounds/);
  assert.match(scene, /applyPlanarUVs\(THREE, geometry, buffers\.positions, item\.uvBounds\)/);
  assert.match(scene, /applyBoxUVs : uvMapping === 'cylinder' \? applyCylinderUVs : applySphereUVs/);
  assert.match(scene, /applyCylinderUVs/);
  assert.match(scene, /applySphereUVs/);
  assert.match(scene, /applyUVTransform\(geometry, restoredUVTransform\)/);
  assert.match(scene, /normalizeBoxUVBounds\(mesh\.userData\.bl3ndUVBounds\)/);
  assert.match(scene, /calculateCylinderUVBounds/);
  assert.match(scene, /calculateSphereUVBounds/);
  assert.match(scene, /uv\?\.count \? Math\.floor\(uv\.count \/ 3\)/);
});

test('UV projection frame and transforms survive edit rebuild, duplication, Separate Selection and restore', () => {
  // Retain the prior planar/UV-transform persistence assertions as well as Box mapping.
  assert.match(scene, /uvBounds: mesh\.userData\.bl3ndUVBounds \|\| null/);
  assert.match(scene, /uvTransform: mesh\.userData\.bl3ndUVTransform \|\| null/);
  assert.match(scene, /uvBounds: source\.userData\.bl3ndUVBounds \|\| null/);
  assert.match(scene, /uvTransform: source\.userData\.bl3ndUVTransform \|\| null/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVMapping = source\.userData\.bl3ndUVMapping/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVBounds = source\.userData\.bl3ndUVMapping === 'box'/);
  assert.match(scene, /source\.userData\.bl3ndUVMapping === 'cylinder' \? normalizeCylinderUVBounds/);
  assert.match(scene, /separated\.userData\.bl3ndUVMapping = source\.userData\.bl3ndUVMapping/);
  assert.match(scene, /separated\.userData\.bl3ndUVBounds = source\.userData\.bl3ndUVMapping === 'box'/);
  assert.match(scene, /source\.userData\.bl3ndUVMapping === 'sphere' \? normalizeSphereUVBounds/);
  assert.match(scene, /duplicateUVTransform = normalizeUVTransform\(source\.userData\.bl3ndUVTransform\)/);
  assert.match(scene, /separatedUVTransform = normalizeUVTransform\(source\.userData\.bl3ndUVTransform\)/);
  assert.match(scene, /mesh\.userData\.bl3ndUVMapping = item\.uvMapping/);
  assert.match(scene, /mesh\.userData\.bl3ndUVTransform = restoredUVTransformSettings/);
  assert.match(scene, /normalizePlanarUVBounds/);
  assert.match(scene, /normalizeBoxUVBounds/);
  assert.match(scene, /const apply = item\.uvMapping === 'box' \? applyBoxUVs/);
});

test('UV tools have direct Scene controls, preview drawing, undoable commands and offline coverage', () => {
  for (const id of ['uv-preview', 'uv-generate-planar', 'uv-generate-box', 'uv-generate-cylinder', 'uv-generate-sphere', 'uv-reset-mapping', 'uv-reset-transform', 'uv-scale-u', 'uv-scale-v', 'uv-offset-u', 'uv-offset-v', 'uv-rotation']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(main, /commandBus\.register\('object\.set_uv_mapping'/);
  assert.match(main, /commandBus\.register\('object\.set_uv_transform'/);
  assert.match(main, /run\('object\.set_uv_transform'/);
  assert.match(main, /run\('object\.set_uv_mapping', \{ mapping: 'box' \}\)/);
  assert.match(main, /run\('object\.set_uv_mapping', \{ mapping: 'cylinder' \}\)/);
  assert.match(main, /run\('object\.set_uv_mapping', \{ mapping: 'sphere' \}\)/);
  assert.match(main, /buildUVPreviewSegments\(geometry, 3500\)/);
  assert.match(labels, /'object\.set_uv_mapping': 'Change UV Mapping'/);
  assert.match(labels, /'object\.set_uv_transform': 'Adjust UV Coordinates'/);
  assert.match(worker, /\.\/src\/core\/UVMapping\.js/);
  assert.match(handoff, /Cylinder projection/);
  assert.match(handoff, /Sphere projection/);
  assert.match(regression, /Cylinder UV|cylinder projection/i);
  assert.match(regression, /Sphere UV|sphere projection/i);
});

test('material channel controls read hasMaterial only after it is initialized', () => {
  const materialPanelStart = main.indexOf('const materialSettings = sceneDocument.getMaterialSettings');
  assert.notEqual(materialPanelStart, -1, 'material panel update block exists');
  const firstRead = main.indexOf('imageChannelSelect.disabled = !hasMaterial', materialPanelStart);
  const declaration = main.indexOf('const hasMaterial = Boolean(materialSettings && materialCapabilities.color);', materialPanelStart);
  assert.notEqual(firstRead, -1, 'Image Map selector is wired');
  assert.notEqual(declaration, -1, 'hasMaterial is initialized');
  assert.ok(declaration < firstRead, 'hasMaterial must be initialized before its first UI read');
  assert.equal(main.indexOf('const hasMaterial = Boolean(materialSettings && materialCapabilities.color);', declaration + 1), -1, 'hasMaterial has one declaration in this update block');
});


test('UV islands can be selected, dragged, packed and committed as reversible corner-coordinate edits', () => {
  assert.match(scene, /setUVCornerOverrides\(cornerUVs, mesh = this\.activeObject\)/);
  assert.match(scene, /uvCornerOverrides: mesh\.userData\.bl3ndUVCornerOverrides/);
  assert.match(scene, /uvCornerSignature: mesh\.userData\.bl3ndUVCornerSignature/);
  assert.match(scene, /applyUVCornerOverrides\(THREE, geometry/);
  assert.match(scene, /retargetUVCornerTransform\(mesh\.userData\.bl3ndUVCornerOverrides/);
  assert.match(scene, /bl3ndUVCornerSignature !== topologySignature/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVCornerOverrides = \[\.\.\.source\.userData\.bl3ndUVCornerOverrides\]/);
  assert.match(main, /commandBus\.register\('object\.set_uv_corner_overrides'/);
  assert.match(main, /buildUVIslands\(geometry, 25000, seamCoordinates\)/);
  assert.match(main, /findUVIslandAtPoint\(geometry, state\.islands/);
  assert.match(main, /translateUVIslandCorners\(drag\.corners, drag\.island/);
  assert.match(main, /packUVIslandsWithPins\(corners, state\.islands/);
  assert.match(main, /transformUVIslandCorners\(corners, island/);
  assert.match(main, /analyzeUVOverlaps\(geometry, uvPreviewIslandCache\?\.islands/);
  assert.match(main, /overlapIslandIds\.has\(islandIndex\)/);
  assert.match(main, /maxTriangles: 6000, maxComparisons: 120000/);
  assert.match(main, /Overlap diagnostics update after the island drag is released/);
  assert.ok(html.includes('id="uv-pack-islands"'));
  assert.match(html, /also tests 15° rotations around the full 360° circle/);
  assert.match(html, /up to 8 charts \/ 512 triangles/);
  assert.match(html, /three deterministic chart orderings/);
  assert.match(html, /180,000 exact triangle-distance checks, 350,000 broadphase checks, 10 scale-search iterations/);
  assert.ok(html.includes('id="uv-reset-island-edits"'));
  assert.ok(html.includes('id="uv-island-status"'));
  assert.ok(html.includes('id="uv-overlap-status"'));
  assert.ok(html.includes('id="uv-island-scale"'));
  assert.ok(html.includes('id="uv-island-rotation"'));
  assert.ok(html.includes('id="uv-apply-transform"'));
  assert.match(labels, /'object\.set_uv_corner_overrides': 'Edit UV Islands'/);
  assert.match(handoff, /UV island detection/);
  assert.match(handoff, /supports direct tap\/click selection/);
  assert.match(regression, /v0\.1\.174|Apply Island Transform/);
});


test('manual UV seams use selected Half-Edge edge IDs, persist by topology signature and cut UV islands without changing mesh topology', () => {
  assert.match(scene, /setUVSeams\(edgePairs, action = 'mark', mesh = this\.activeObject\)/);
  assert.match(scene, /normalizeUVSeamEdges\(edgePairs, hem\)/);
  assert.match(scene, /bl3ndUVSeamEdges/);
  assert.match(scene, /bl3ndUVSeamSignature/);
  assert.match(scene, /uvSeams: mesh\.userData\.bl3ndUVSeamEdges/);
  assert.match(scene, /uvSeamSignature: mesh\.userData\.bl3ndUVSeamSignature/);
  assert.match(scene, /restoredUVSeams = item\.uvSeamSignature === restoredUVCornerSignature/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVSeamEdges = normalizeUVSeamEdges/);
  assert.match(scene, /delete mesh\.userData\.bl3ndUVSeamEdges/);
  assert.match(main, /commandBus\.register\('object\.set_uv_seams'/);
  assert.match(main, /sceneDocument\.mode !== 'edit'/);
  assert.match(main, /buildUVIslands\(geometry, 25000, seamCoordinates\)/);
  for (const id of ['uv-seam-status', 'uv-mark-seams', 'uv-clear-seams', 'uv-cut-pack-seams']) assert.ok(html.includes(`id="${id}"`), id);
  assert.match(main, /findUVSeamSegments\(geometry, currentCorners, seamCoordinates\)/);
  assert.match(labels, /'object\.set_uv_seams': 'Edit UV Seams'/);
  assert.match(handoff, /manual edge seam|Mark Selected Edges as Seams/i);
  assert.match(regression, /manual UV seams|Mark Selected Edges as Seams/i);
});


test('Smart UV unwrap is an undoable, cached Scene-panel command with bounded seam-angle controls', () => {
  assert.match(scene, /smartUVUnwrap\(options = \{\}, mesh = this\.activeObject\)/);
  assert.match(scene, /generateSmartUVLayout\(buffers\.positions, buffers\.indices, seamEdges, \{/);
  assert.match(scene, /bl3ndUVSmartStats/);
  assert.match(scene, /uvSmartStats:/);
  assert.match(main, /commandBus\.register\('object\.smart_uv_unwrap'/);
  assert.match(main, /run\('object\.smart_uv_unwrap', \{ angleThreshold \}\)/);
  assert.match(html, /id="uv-smart-unwrap"/);
  assert.match(html, /id="uv-smart-angle"[^>]+min="15"[^>]+max="120"/);
  assert.match(worker, /UVSmartUnwrap\.js/);
  assert.match(smart, /least-squares conformal solve/);
  assert.match(labels, /'object\.smart_uv_unwrap': 'Smart UV Unwrap'/);
  assert.match(handoff, /v0\.1\.176 adds bounded Smart UV Unwrap/);
  assert.match(regression, /Smart UV Unwrap/);
});


test('UV island pins persist by source triangle signature and constrain pack/transform tools', () => {
  assert.match(scene, /setUVIslandPin\(triangleIndices, pinned = true, mesh = this\.activeObject\)/);
  assert.match(scene, /bl3ndUVPinnedTriangles/);
  assert.match(scene, /bl3ndUVPinSignature/);
  assert.match(scene, /uvPinnedTriangles: mesh\.userData\.bl3ndUVPinnedTriangles/);
  assert.match(scene, /uvPinSignature: mesh\.userData\.bl3ndUVPinSignature/);
  assert.match(scene, /restoredUVPins = item\.uvPinSignature === restoredUVCornerSignature/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVPinnedTriangles = duplicatePins/);
  assert.match(scene, /Unpin the UV islands before Smart UV Unwrap/);
  assert.match(scene, /delete mesh\.userData\.bl3ndUVPinnedTriangles/);
  assert.match(main, /commandBus\.register\('object\.set_uv_island_pin'/);
  assert.match(main, /packUVIslandsWithPins\(corners, state\.islands, fixedTriangles/);
  assert.match(main, /Pin Selected Island/);
  assert.match(main, /pinnedIslandIdsForObject\(state\.islands, sceneDocument\.activeObject\)/);
  assert.match(main, /selectedIslandPinned/);
  assert.match(html, /id="uv-pin-island"/);
  assert.match(worker, /UVIslandPins\.js/);
  assert.match(pins, /export function packUVIslandsWithPins/);
  assert.match(handoff, /whole-island pinning/i);
  assert.match(regression, /Pin Selected Island/);
});


test('Per-vertex UV pins are source-corner constrained, undoable, persistent and directly accessible', () => {
  assert.match(scene, /setUVVertexPin\(cornerIndex, vertex, pinned = true, mesh = this\.activeObject\)/);
  assert.match(scene, /uvVertexPins: mesh\.userData\.bl3ndUVVertexPins/);
  assert.match(scene, /uvVertexPinSignature: mesh\.userData\.bl3ndUVVertexPinSignature/);
  assert.match(scene, /restoredUVVertexPins = item\.uvVertexPinSignature === restoredUVCornerSignature/);
  assert.match(scene, /duplicate\.userData\.bl3ndUVVertexPins = duplicatePins/);
  assert.match(scene, /currentUVs: readUVCornerCoordinates\(mesh\.geometry\)/);
  assert.match(scene, /retargetUVCornerTransform\(pinCoordinates, current, next\)/);
  assert.match(main, /commandBus\.register\('object\.set_uv_vertex_pin'/);
  assert.match(main, /findUVVertexAtPoint\(geometry, state\.islands, point\.u, point\.v, corners\)/);
  assert.match(main, /packUVIslandsWithPins\(corners, state\.islands, fixedTriangles\)/);
  assert.match(html, /id="uv-pin-vertex"/);
  assert.match(worker, /UVVertexPins\.js/);
  assert.match(regression, /Pin Selected UV Vertex/);
  assert.match(smart, /vertexPins = \[\]/);
  assert.match(smart, /anchoredChartCount/);
  assert.match(scene, /stretchOptimizedCharts: result\.stretchOptimizedCharts/);
  assert.match(scene, /stretchReductionPercent: result\.stretchReductionPercent/);
  assert.match(scene, /stretchOptimizationMode: result\.stretchOptimizationMode/);
  assert.match(scene, /stretchTriangleEvaluationBudget: result\.stretchTriangleEvaluationBudget/);
  assert.match(main, /result\.stretchOptimizationMode === 'atlas-global'/);
  assert.match(smart, /optimizeUVAtlasStretch/);
  assert.match(smart, /maxTriangleEvaluations: 180000/);
  assert.match(html, /one shared atlas-wide texel-density reference/);
  assert.match(html, /uniformly resize a movable chart toward the area-weighted density/);
});
