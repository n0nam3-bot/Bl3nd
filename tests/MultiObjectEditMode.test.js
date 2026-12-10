import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  resolveEditModeMeshes,
  initializeEditModeSelections,
  setEditModeSelectionMode,
  clearEditModeSelections,
  selectAllEditModeElements,
  invertEditModeSelections,
  isEditModeMeshTarget
} from '../src/core/MultiObjectEditMode.js';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [sceneSource, mainSource, viewportSource, transformSource, workerSource, handoffSource, meshOperatorSource, htmlSource, explorerSource, loopCutModalSource, bevelModalSource] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/main.js'), read('../src/ui/Viewport.js'),
  read('../src/operators/ModalTransform.js'),
  read('../sw.js'), read('../HANDOFF.md'), read('../src/operators/MeshOperators.js'),
  read('../index.html'), read('../src/core/SceneExplorerSelection.js'), read('../src/operators/LoopCutModal.js'), read('../src/operators/BevelModal.js')
]);

function makeMesh(name, { visible = true, vertices = 4, edges = 4, faces = 1, selected = [] } = {}) {
  const hem = {
    vertices: Array.from({ length: vertices }, (_, id) => ({ id })),
    edges: Array.from({ length: edges }, (_, id) => ({ id })),
    faces: Array.from({ length: faces }, (_, id) => [id % vertices, (id + 1) % vertices, (id + 2) % vertices]),
    vertexSelection: new Set(selected), edgeSelection: new Set(), faceSelection: new Set(),
    selectionMode: 'face',
    setSelectionMode(mode) {
      if (!['vertex', 'edge', 'face'].includes(mode) || mode === this.selectionMode) return;
      const next = new Set();
      if (mode === 'vertex') {
        if (this.faceSelection.size) for (const faceId of this.faceSelection) for (const id of this.faces[faceId] || []) next.add(id);
        else if (this.edgeSelection.size) for (const edgeId of this.edgeSelection) for (const id of this.edges[edgeId]?.vertices || []) next.add(id);
        else for (const id of this.vertexSelection) next.add(id);
      } else if (mode === 'edge') {
        if (this.faceSelection.size) for (const faceId of this.faceSelection) {
          const face = this.faces[faceId] || [];
          for (let i = 0; i < face.length; i++) {
            const a = face[i], b = face[(i + 1) % face.length];
            const edgeId = this.edges.findIndex(edge => (edge.vertices[0] === a && edge.vertices[1] === b) || (edge.vertices[0] === b && edge.vertices[1] === a));
            if (edgeId >= 0) next.add(edgeId);
          }
        }
        else if (this.vertexSelection.size) for (const edge of this.edges) if (this.vertexSelection.has(edge.vertices[0]) && this.vertexSelection.has(edge.vertices[1])) next.add(edge.id);
        else for (const id of this.edgeSelection) next.add(id);
      } else if (this.vertexSelection.size) {
        for (let faceId = 0; faceId < this.faces.length; faceId++) if (this.faces[faceId].every(id => this.vertexSelection.has(id))) next.add(faceId);
      } else if (this.edgeSelection.size) {
        for (let faceId = 0; faceId < this.faces.length; faceId++) if (this.faces[faceId].length) next.add(faceId);
      } else for (const id of this.faceSelection) next.add(id);
      this.clearSelection();
      if (mode === 'vertex') this.vertexSelection = next;
      else if (mode === 'edge') this.edgeSelection = next;
      else this.faceSelection = next;
      this.selectionMode = mode;
    },
    clearSelection() { this.vertexSelection.clear(); this.edgeSelection.clear(); this.faceSelection.clear(); }
  };
  return { name, visible, userData: { hem } };
}

test('Edit Mode target resolution preserves scene order, excludes hidden/non-editable meshes and falls back to active', () => {
  const first = makeMesh('First');
  const second = makeMesh('Second');
  const hidden = makeMesh('Hidden', { visible: false });
  const cold = { name: 'Cold', visible: true, userData: { bl3ndColdMeshRef: 'sidecar' } };
  const objects = [first, hidden, second, cold];
  assert.deepEqual(resolveEditModeMeshes({ objects, selectedObjects: new Set([second, first, hidden, cold]), activeObject: second }), [first, second]);
  assert.deepEqual(resolveEditModeMeshes({ objects, selectedObjects: new Set(), activeObject: second }), [second]);
  assert.deepEqual(resolveEditModeMeshes({ objects, selectedObjects: new Set(), activeObject: hidden }), []);
});

test('entering Edit Mode initializes each independent mesh in the current component selection mode', () => {
  const first = makeMesh('First', { vertices: 5, edges: 6, faces: 2 });
  const second = makeMesh('Second', { vertices: 8, edges: 9, faces: 4 });
  assert.equal(initializeEditModeSelections([first, second], 'face'), 2);
  assert.equal(first.userData.hem.faceSelection.size, 2);
  assert.equal(second.userData.hem.faceSelection.size, 4);
  assert.equal(setEditModeSelectionMode([first, second], 'vertex'), 2);
  assert.equal(initializeEditModeSelections([first, second], 'vertex'), 0);
  assert.equal(first.userData.hem.vertexSelection.size, 4);
  assert.equal(second.userData.hem.vertexSelection.size, 6);
});

test('Edit Mode select all, deselect and invert operate independently across every selected mesh', () => {
  const first = makeMesh('First', { vertices: 5, edges: 6, faces: 2 });
  const second = makeMesh('Second', { vertices: 8, edges: 9, faces: 4 });
  setEditModeSelectionMode([first, second], 'edge');
  assert.equal(selectAllEditModeElements([first, second], 'edge'), 15);
  assert.equal(first.userData.hem.edgeSelection.size, 6);
  assert.equal(second.userData.hem.edgeSelection.size, 9);
  assert.equal(invertEditModeSelections([first, second], 'edge'), 0);
  assert.equal(first.userData.hem.edgeSelection.size, 0);
  first.userData.hem.edgeSelection.add(2);
  second.userData.hem.edgeSelection.add(3);
  assert.equal(invertEditModeSelections([first, second], 'edge'), 13);
  assert.equal(first.userData.hem.edgeSelection.has(2), false);
  assert.equal(second.userData.hem.edgeSelection.has(3), false);
  assert.equal(clearEditModeSelections([first, second]), 2);
  assert.equal(first.userData.hem.edgeSelection.size + second.userData.hem.edgeSelection.size, 0);
});

test('only the objects selected at Edit Mode entry can receive viewport component picks', () => {
  const first = makeMesh('First'), second = makeMesh('Second'), outsider = makeMesh('Outsider');
  const targets = [first, second];
  assert.equal(isEditModeMeshTarget(targets, first), true);
  assert.equal(isEditModeMeshTarget(targets, second), true);
  assert.equal(isEditModeMeshTarget(targets, outsider), false);
  assert.equal(isEditModeMeshTarget(targets, null), false);
});

test('SceneDocument, UI and viewport preserve multi-object Edit Mode without merging topology', () => {
  assert.match(sceneSource, /getEditModeMeshes\(\)/);
  assert.match(sceneSource, /this\.selectedObjects = new Set\(targets\)/);
  assert.doesNotMatch(sceneSource, /this\.selectedObjects = new Set\(\[this\.activeObject\]\)/);
  assert.match(mainSource, /async function transitionEditMode\(mode\)/);
  assert.match(mainSource, /await sceneDocument\.ensureObjectMeshHot\(mesh\)/);
  assert.match(mainSource, /initializeEditModeSelections\(targets, sceneDocument\.selectionMode\)/);
  assert.match(mainSource, /setActive\(mesh, \{ preserveSelection: sceneDocument\.mode === 'edit' \}\)/);
  assert.match(mainSource, /viewport\.updateEditOverlays\(editing \? sceneDocument\.getEditModeMeshes\(\)/);
  assert.match(viewportSource, /this\.editOverlays = new Map\(\)/);
  assert.match(viewportSource, /new EditModeOverlay\(mesh\)/);
  assert.match(viewportSource, /this\.editOverlay = \(activeMesh && this\.editOverlays\.get\(activeMesh\)\)/);
  assert.match(transformSource, /rebuildMultiEditTransformGroups\(\)/);
  assert.match(transformSource, /mesh\.worldToLocal\(transformed\)/);
  assert.match(transformSource, /for \(const mesh of updated\) this\.document\.updateMesh\(mesh\)/);
  assert.match(transformSource, /this\.undoManager\?\.record\(this\.undoLabel/);
  assert.match(workerSource, /MultiObjectEditMode\.js/);
  assert.match(handoffSource, /v0\.1\.264 — Multi-object Edit Mode Foundation/);
  assert.match(htmlSource, /<summary>Multi-object Edit Mode<\/summary>/);
  assert.match(htmlSource, /Select All, Deselect, Invert, box\/circle\/lasso selection and Delete operate across the selected mesh set/);
  assert.match(explorerSource, /wasEditingGroupMember/);
  assert.match(explorerSource, /for \(const target of modeTargets\) target\.userData\.hem\.setSelectionMode\(elementMode\)/);
  assert.match(explorerSource, /scene\.setActive\(object, \{ preserveSelection: true \}\)/);
  assert.match(handoffSource, /element row on another selected mesh switches only the active mesh/);
});

test('multi-object Extrude, Inset and Loop Cut use group candidates while unsupported topology tools remain scoped', () => {
  assert.match(mainSource, /startFaceOperation\('extrude'\)/);
  assert.match(mainSource, /faceOperationModal\.meshes/);
  assert.match(mainSource, /reapplyModifiersForMeshes\(result\.meshes/);
  assert.match(mainSource, /MeshOperators\.dissolveSelected\(sceneDocument\)/);
  assert.match(mainSource, /loopCutModal\.begin\(\)/);
  assert.match(mainSource, /reapplyModifiersForMeshes\(result\.meshes \|\| \[sceneDocument\.activeObject\]\)/);
  assert.match(loopCutModalSource, /for \(const record of this\.meshRecords\)/);
  assert.match(loopCutModalSource, /this\.applyPreview\(preview\.candidates\)/);
  assert.match(bevelModalSource, /buildGroupPreview\(/);
  assert.match(bevelModalSource, /Bevel supports up to eight selected/);
  assert.match(bevelModalSource, /rejected the group Bevel/);
  assert.match(bevelModalSource, /this\.applyPreview\(preview\.candidates\)/);
  assert.match(loopCutModalSource, /up to eight seed edges across the complete Edit Mode group/);
  assert.match(loopCutModalSource, /record\(targetLabel \? `Loop Cut/);
  assert.match(handoffSource, /v0\.1\.267 extends `BevelModal` across the selected Edit Mode group/);
  assert.match(meshOperatorSource, /deleteSelected\(document\)/);
  assert.match(handoffSource, /Multi-object Loop Cut/);
  assert.match(handoffSource, /v0\.1\.268 extends `MeshOperators` with atomic multi-object Dissolve and Subdivide/);
});
