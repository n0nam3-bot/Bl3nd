import * as THREE from 'three';
import { resolveTransformAxis } from '../core/TransformOrientation.js';
import { groupSelectedTransformVertices, resolveObjectTransformPivot, resolveTransformPivotPoint } from '../core/TransformPivot.js';
import { getSceneObjectDepth, isObjectHierarchyVisible } from '../core/ObjectParenting.js';
import { applyScaleTransformPrecision, applyTransformPrecision, getTransformSnapStep, isTransformPrecisionEnabled, normalizeTransformSnapSettings, resolveMoveSnapAmount, resolveRotateSnapDegrees, resolveScaleSnapFactor } from '../core/TransformSnap.js';
import { buildProportionalInfluence, normalizeProportionalSettings } from '../core/ProportionalEditing.js';
import { cameraUnitsPerPixel } from '../core/CameraProjection.js';
import { resolveSceneTransformTarget } from '../core/SceneTransformTarget.js';
import { snapTransformDeltaToGrid } from '../core/TransformTargetSnap.js';
import { resolveScaleTargetFactor } from '../core/ScaleTargetDistance.js';

const AXES = {
  x: new THREE.Vector3(1, 0, 0),
  y: new THREE.Vector3(0, 1, 0),
  z: new THREE.Vector3(0, 0, 1)
};

function clamp(value, min, max) { return Math.max(min, Math.min(max, value)); }

/**
 * Camera-aware modal transforms.
 * Free movement follows the view plane at the pivot depth. Axis-constrained
 * pointer movement is projected into world-axis distance. Free rotation uses
 * a virtual trackball expressed in the camera's orientation.
 */
export class ModalTransform {
  constructor({ document, undoManager, viewport, onChange, status, transformSnapSettings = {}, proportionalSettings = {}, getAutoKeyContext = null }) {
    this.document = document;
    this.undoManager = undoManager;
    this.viewport = viewport;
    this.onChange = onChange;
    this.status = status;
    this.getAutoKeyContext = typeof getAutoKeyContext === 'function' ? getAutoKeyContext : null;
    this.active = false;
    this.type = null;
    this.axis = null;
    this.planeNormal = null;
    this.numeric = '';
    this.precisionMode = false;
    this.pointerPrecisionModifier = false;
    this.startPointer = { x: 0, y: 0 };
    this.lastPointer = { x: 0, y: 0 };
    this.before = null;
    this.undoLabel = null;
    this.object = null;
    this.targetKind = 'mesh';
    this.originalLightSettings = null;
    this.original = null;
    this.objectTransforms = [];
    this.editTargets = [];
    this.editVertexCount = 0;
    this.objectPivotWorlds = [];
    this.vertexIds = [];
    this.originalVertices = [];
    this.sourcePositions = [];
    this.selectedGroups = [];
    this.proportionalInfluencedCount = 0;
    this.transformGroups = [];
    this.individualPivotWorlds = [];
    this.editPivot = new THREE.Vector3();
    this.worldPivot = new THREE.Vector3();
    this.viewFrame = null;
    this.arcballStart = null;
    this.orientation = 'global';
    this.startWorldQuaternion = new THREE.Quaternion();
    this.transformSnapSettings = normalizeTransformSnapSettings(transformSnapSettings);
    this.activeScaleTargetMode = 'off';
    this.activeScaleTargetElement = 'vertex';
    this.scaleTargetSource = null;
    this.scaleTargetCandidates = null;
    this.scaleTargetExcludedObjects = [];
    this.scaleTargetOriginalOrientation = null;
    this.transformSnapCandidates = null;
    this.activeTargetSnap = null;
    this.moveDeltaCache = null;
    this.scaleTargetResolutionCache = null;
    this.proportionalSettings = normalizeProportionalSettings(proportionalSettings);
  }

  get finePrecisionEnabled() {
    return isTransformPrecisionEnabled(this.precisionMode, this.pointerPrecisionModifier);
  }

  async begin(type, pointer = null, { beforeSnapshot = null, undoLabel = null } = {}) {
    const target = resolveSceneTransformTarget(this.document, type);
    if (target.kind === 'unsupported' || target.kind === 'none') {
      this.status?.(target.reason || 'Select a mesh or light before transforming.');
      return false;
    }
    if (this.active) await this.cancel();

    this.before = beforeSnapshot || await this.document.serialize();
    this.undoLabel = typeof undoLabel === 'string' && undoLabel.trim() ? undoLabel.trim().slice(0, 120) : null;
    this.type = type;
    this.axis = null;
    this.planeNormal = null;
    this.activeScaleTargetMode = type === 'scale' ? this.transformSnapSettings.scaleTargetMode : 'off';
    this.activeScaleTargetElement = type === 'scale' ? this.transformSnapSettings.scaleTargetElement : 'vertex';
    this.scaleTargetSource = null;
    this.scaleTargetCandidates = null;
    this.scaleTargetExcludedObjects = [];
    this.scaleTargetOriginalOrientation = null;
    this.scaleTargetResolutionCache = null;
    this.numeric = '';
    this.precisionMode = false;
    this.pointerPrecisionModifier = false;
    this.targetKind = target.kind;
    this.object = target.object;
    this.originalLightSettings = target.kind === 'light'
      ? this.document.getLightSettings(target.object)
      : null;
    this.objectTransforms = [];
    this.editTargets = [];
    this.editVertexCount = 0;
    this.objectPivotWorlds = [];
    this.object.updateWorldMatrix(true, false);
    this.startWorldQuaternion.copy(this.object.getWorldQuaternion(new THREE.Quaternion()));
    const origin = pointer || this.viewport?.getPointerOrigin?.() || { x: 0, y: 0 };
    this.startPointer = { x: Number(origin.x) || 0, y: Number(origin.y) || 0 };
    this.lastPointer = { ...this.startPointer };

    const hem = this.object.userData.hem;
    if (this.document.mode === 'edit') {
      const selectedMeshes = this.document.getEditModeMeshes?.() || this.document.getSelectedObjects?.() || [this.object];
      if (!selectedMeshes.includes(this.object)) selectedMeshes.push(this.object);
      this.editTargets = selectedMeshes.filter(mesh =>
        this.document.objects?.includes(mesh) && isObjectHierarchyVisible(mesh) && mesh.userData?.hem
      ).map(mesh => {
        const meshHem = mesh.userData.hem;
        const selectedGroups = groupSelectedTransformVertices({
          positions: meshHem.positions,
          vertexIds: [...meshHem.vertexSelection],
          edgeIds: [...meshHem.edgeSelection],
          faceIds: [...meshHem.faceSelection],
          edges: meshHem.edges,
          faces: meshHem.faces
        }).map(group => [...new Set(group)]).filter(group => group.length);
        return {
          object: mesh,
          hem: meshHem,
          sourcePositions: meshHem.positions.map(position => [...position]),
          selectedGroups,
          vertexIds: [...new Set(selectedGroups.flat())]
        };
      });
      const activeTarget = this.editTargets.find(item => item.object === this.object);
      this.editVertexCount = this.editTargets.reduce((sum, item) => sum + item.vertexIds.length, 0);
      this.vertexIds = activeTarget?.vertexIds.slice() || [];
      this.selectedGroups = activeTarget?.selectedGroups.map(group => [...group]) || [];
      this.sourcePositions = activeTarget?.sourcePositions.map(position => [...position]) || [];
      this.originalVertices = this.vertexIds.map(id => [...this.sourcePositions[id]]);
      if (!this.editTargets.length || !this.editVertexCount) {
        this.before = null;
        this.object = null;
        this.editTargets = [];
        this.vertexIds = [];
        return false;
      }
      this.rebuildMultiEditTransformGroups();
      if (!this.transformGroups.length) {
        this.before = null;
        this.object = null;
        this.editTargets = [];
        return false;
      }
      if (!this.undoLabel) {
        const action = type[0].toUpperCase() + type.slice(1);
        const objectLabel = this.editTargets.length > 1
          ? `Multi-Object Edit · ${this.editTargets.length} meshes`
          : this.object.name || 'Mesh';
        this.undoLabel = `${action} · ${objectLabel} (${this.editVertexCount} verts)`;
      }
      this.original = null;
    } else {
      this.vertexIds = [];
      this.originalVertices = [];
      this.sourcePositions = [];
      this.selectedGroups = [];
      this.proportionalInfluencedCount = 0;
      this.transformGroups = [];
      this.individualPivotWorlds = [];
      const selected = this.document.getSelectedObjects?.() || [...(this.document.selectedObjects || [])];
      const targets = this.targetKind === 'light'
        ? [this.object]
        : selected.filter(item => this.document.objects?.includes(item));
      if (!targets.includes(this.object)) targets.push(this.object);
      this.objectTransforms = targets.map(object => {
        object.updateWorldMatrix(true, false);
        return {
          object,
          position: object.position.clone(),
          quaternion: object.quaternion.clone(),
          scale: object.scale.clone(),
          worldPosition: object.getWorldPosition(new THREE.Vector3()),
          worldQuaternion: object.getWorldQuaternion(new THREE.Quaternion()),
          depth: getSceneObjectDepth(object, this.document.objects) ?? 0
        };
      }).sort((a, b) => a.depth - b.depth);
      const activeTransform = this.objectTransforms.find(item => item.object === this.object);
      if (!activeTransform) {
        this.before = null;
        this.object = null;
        this.objectTransforms = [];
        return false;
      }
      if (!this.undoLabel) {
        const action = type[0].toUpperCase() + type.slice(1);
        const names = targets.map(item => String(item.name || '').trim()).filter(Boolean);
        const summary = targets.length === 1
          ? names[0]
          : names.length <= 2
            ? names.join(' + ')
            : `${names.slice(0, 2).join(' + ')} +${targets.length - 2}`;
        this.undoLabel = (this.targetKind === 'light'
          ? `${action} Light · ${summary || 'Scene Light'}`
          : summary ? `${action} · ${summary}` : action).slice(0, 120);
      }
      this.original = activeTransform;
      this.startWorldQuaternion.copy(activeTransform.worldQuaternion);

      const originPoints = this.objectTransforms.map(item => item.worldPosition.toArray());
      const boundsPoints = [];
      for (const item of this.objectTransforms) {
        const bounds = new THREE.Box3().setFromObject(item.object, true);
        if (bounds.isEmpty()) continue;
        for (const x of [bounds.min.x, bounds.max.x]) {
          for (const y of [bounds.min.y, bounds.max.y]) {
            for (const z of [bounds.min.z, bounds.max.z]) boundsPoints.push([x, y, z]);
          }
        }
      }
      const pivot = resolveObjectTransformPivot({
        origins: originPoints,
        bounds: boundsPoints,
        cursor: this.document.cursor?.toArray?.() || null,
        activeOrigin: activeTransform.worldPosition.toArray()
      }, this.document.pivot);
      this.worldPivot.fromArray(pivot || activeTransform.worldPosition.toArray());
      this.objectPivotWorlds = this.objectTransforms.map(item => item.worldPosition.clone());
    }

    this.viewFrame = this.captureViewFrame();
    this.arcballStart = this.mapArcball(this.startPointer);
    this.active = true;
    this.refreshTransformSnapCandidates();
    if (this.activeScaleTargetMode !== 'off') this.prepareScaleTargetSession();
    const individualNote = this.document.mode === 'edit' && this.document.pivot === 'individual'
      ? ` · ${this.transformGroups.length} connected origin${this.transformGroups.length === 1 ? '' : 's'}`
      : this.document.mode === 'object' && this.document.pivot === 'individual' && this.objectTransforms.length > 1
        ? ` · ${this.objectTransforms.length} object origins`
        : '';
    const objectCountNote = this.document.mode === 'object' && this.objectTransforms.length > 1
      ? ` · ${this.objectTransforms.length} objects`
      : '';
    const proportionalNote = this.document.mode === 'edit' && this.proportionalSettings.enabled
      ? ` · PROP ${this.proportionalSettings.falloff.toUpperCase()} ${this.proportionalSettings.radius.toFixed(2)} · ${this.proportionalInfluencedCount} influenced`
      : this.document.mode === 'edit' && this.editTargets.length > 1 ? ` · ${this.editTargets.length} meshes · ${this.editVertexCount} verts`
        : '';
    const targetNote = this.targetKind === 'light' ? ` · LIGHT · ${this.object.name || 'Scene Light'}` : '';
    const scaleTargetNote = this.activeScaleTargetMode !== 'off'
      ? ` · SCALE TARGET ${this.activeScaleTargetMode.toUpperCase()} · ${this.activeScaleTargetElement.toUpperCase()}${this.scaleTargetSource ? ' READY' : ' UNAVAILABLE'}`
      : '';
    const targetBudgetNote = this.transformSnapCandidates?.occlusionTruncated
      ? ' · target snap paused (visible-object cap)'
      : this.transformSnapCandidates?.truncated ? ' · target set capped' : '';
    this.status?.(`${type.toUpperCase()}${targetNote}${scaleTargetNote} · ${this.orientation.toUpperCase()} orientation${objectCountNote}${individualNote}${proportionalNote}${targetBudgetNote} · drag in the current view · X/Y/Z axis · Shift+axis plane · hold Shift while dragging for temporary Fine 10% · F toggles Fine 10% · numeric value · Enter apply · Esc cancel`);
    this.onChange?.();
    return true;
  }

  rebuildMultiEditTransformGroups() {
    if (!this.editTargets.length) return false;
    const mode = this.document.pivot || 'median';
    const worldSelection = [];
    const groups = [];
    this.proportionalInfluencedCount = 0;

    for (const target of this.editTargets) {
      const { object, hem, sourcePositions, selectedGroups } = target;
      if (!object || !hem || !sourcePositions.length || !selectedGroups.length) continue;
      object.updateWorldMatrix(true, false);
      const seedGroups = mode === 'individual'
        ? selectedGroups
        : [[...new Set(selectedGroups.flat())]];
      let influenceGroups = seedGroups.map(group => group.map(vertexId => ({ vertexId, weight: 1, distance: 0 })));

      if (this.proportionalSettings.enabled) {
        const worldPositions = sourcePositions.map(position =>
          object.localToWorld(new THREE.Vector3(...position)).toArray()
        );
        const seedFaceGroups = hem.selectionMode === 'face' && hem.faceSelection?.size
          ? seedGroups.map(group => [...hem.faceSelection].filter(faceId =>
            (hem.faces[faceId] || []).some(vertexId => group.includes(vertexId))))
          : null;
        const influence = buildProportionalInfluence({
          positions: worldPositions,
          edges: hem.edges,
          faces: hem.faces,
          seedGroups,
          seedFaceGroups,
          radius: this.proportionalSettings.radius,
          falloff: this.proportionalSettings.falloff
        });
        if (influence.groups.length === seedGroups.length) {
          influenceGroups = influence.groups;
          this.proportionalInfluencedCount += influence.influencedCount;
        }
      }

      for (let groupIndex = 0; groupIndex < seedGroups.length; groupIndex++) {
        const selectedIds = seedGroups[groupIndex];
        const influence = influenceGroups[groupIndex] || selectedIds.map(vertexId => ({ vertexId, weight: 1, distance: 0 }));
        const vertexIds = influence.map(item => item.vertexId);
        const originalVertices = vertexIds.map(id => [...sourcePositions[id]]);
        const selectedPoints = selectedIds.map(id => sourcePositions[id]).filter(Boolean);
        for (const point of selectedPoints) {
          worldSelection.push(object.localToWorld(new THREE.Vector3(...point)).toArray());
        }
        const localPivot = resolveTransformPivotPoint(selectedPoints, 'median') || [0, 0, 0];
        const pivotWorld = mode === 'individual'
          ? object.localToWorld(new THREE.Vector3(...localPivot))
          : null;
        groups.push({
          object,
          hem,
          vertexIds,
          weights: influence.map(item => item.weight),
          originalVertices,
          pivotWorld
        });
      }
    }

    if (!groups.length || !worldSelection.length) return false;
    const globalPivotValues = mode === 'cursor'
      ? this.document.cursor.toArray()
      : resolveTransformPivotPoint(worldSelection, mode === 'bounds' ? 'bounds' : 'median');
    const globalPivot = new THREE.Vector3(...(globalPivotValues || worldSelection[0]));
    for (const group of groups) if (mode !== 'individual') group.pivotWorld = globalPivot.clone();

    this.transformGroups = groups;
    this.worldPivot.copy(mode === 'individual'
      ? new THREE.Vector3(...(resolveTransformPivotPoint(worldSelection, 'median') || globalPivot.toArray()))
      : globalPivot);
    this.individualPivotWorlds = mode === 'individual'
      ? groups.map(group => group.pivotWorld.clone())
      : [];
    this.editPivot.copy(this.object.worldToLocal(this.worldPivot.clone()));
    return true;
  }

  rebuildEditTransformGroups() {
    if (!this.object || !this.sourcePositions.length || !this.selectedGroups.length) return false;
    const mode = this.document.pivot || 'median';
    const seedGroups = mode === 'individual' ? this.selectedGroups : [this.vertexIds];
    let influenceGroups = seedGroups.map(group => group.map(vertexId => ({ vertexId, weight: 1, distance: 0 })));
    this.proportionalInfluencedCount = 0;

    if (this.proportionalSettings.enabled) {
      const worldPositions = this.sourcePositions.map(position =>
        this.object.localToWorld(new THREE.Vector3(...position)).toArray()
      );
      const hem = this.object.userData.hem;
      const seedFaceGroups = hem.selectionMode === 'face' && hem.faceSelection?.size
        ? seedGroups.map(group => [...hem.faceSelection].filter(faceId =>
          (hem.faces[faceId] || []).some(vertexId => group.includes(vertexId))))
        : null;
      const influence = buildProportionalInfluence({
        positions: worldPositions,
        edges: hem.edges,
        faces: hem.faces,
        seedGroups,
        seedFaceGroups,
        radius: this.proportionalSettings.radius,
        falloff: this.proportionalSettings.falloff
      });
      if (influence.groups.length === seedGroups.length) {
        influenceGroups = influence.groups;
        this.proportionalInfluencedCount = influence.influencedCount;
      }
    }

    this.transformGroups = seedGroups.map((selectedIds, groupIndex) => {
      const influence = influenceGroups[groupIndex] || selectedIds.map(vertexId => ({ vertexId, weight: 1, distance: 0 }));
      const vertexIds = influence.map(item => item.vertexId);
      const originalVertices = vertexIds.map(id => [...this.sourcePositions[id]]);
      const selectedPoints = selectedIds.map(id => this.sourcePositions[id]).filter(Boolean);
      let pivot = resolveTransformPivotPoint(selectedPoints, mode === 'bounds' ? 'bounds' : 'median') || [0, 0, 0];
      if (mode === 'cursor') {
        pivot = this.object.worldToLocal(this.document.cursor.clone()).toArray();
      }
      const pivotLocal = new THREE.Vector3(...pivot);
      return {
        vertexIds,
        weights: influence.map(item => item.weight),
        originalVertices,
        pivotLocal,
        pivotWorld: this.object.localToWorld(pivotLocal.clone())
      };
    });

    // Pointer-to-world conversion uses one stable selection anchor. Individual
    // Origins are applied independently around each selected region's pivot.
    const interactionPivot = mode === 'individual'
      ? resolveTransformPivotPoint(this.originalVertices, 'median')
      : this.transformGroups[0]?.pivotLocal.toArray();
    this.editPivot.fromArray(interactionPivot || [0, 0, 0]);
    this.worldPivot.copy(this.object.localToWorld(this.editPivot.clone()));
    this.individualPivotWorlds = mode === 'individual'
      ? this.transformGroups.map(group => group.pivotWorld.clone())
      : [];
    return true;
  }

  setProportionalSettings(settings = {}) {
    this.proportionalSettings = normalizeProportionalSettings(settings, this.proportionalSettings);
    if (this.active && this.document.mode === 'edit') {
      if (this.editTargets.length) {
        for (const target of this.editTargets) {
          target.sourcePositions.forEach((position, id) => {
            target.hem.positions[id] = [...position];
            if (target.hem.vertices[id]) target.hem.vertices[id].position = target.hem.positions[id];
          });
        }
        this.rebuildMultiEditTransformGroups();
      } else {
        this.rebuildEditTransformGroups();
        const hem = this.object?.userData?.hem;
        if (hem) this.sourcePositions.forEach((position, id) => {
          hem.positions[id] = [...position];
          if (hem.vertices[id]) hem.vertices[id].position = hem.positions[id];
        });
      }
      this.apply();
    }
    this.onChange?.();
    return { ...this.proportionalSettings };
  }

  captureViewFrame() {
    const camera = this.viewport?.camera;
    const canvas = this.viewport?.renderer?.domElement;
    if (!camera || !canvas) {
      return {
        camera: null,
        rect: { left: 0, top: 0, width: 1, height: 1 },
        right: new THREE.Vector3(1, 0, 0),
        up: new THREE.Vector3(0, 0, 1),
        forward: new THREE.Vector3(0, -1, 0),
        unitsPerPixel: 0.01
      };
    }
    camera.updateWorldMatrix(true, false);
    const rect = canvas.getBoundingClientRect();
    const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion).normalize();
    const forward = camera.getWorldDirection(new THREE.Vector3()).normalize();
    const distance = Math.max(0.01, camera.getWorldPosition(new THREE.Vector3()).distanceTo(this.worldPivot));
    const unitsPerPixel = cameraUnitsPerPixel({
      projection: camera.isOrthographicCamera ? 'orthographic' : 'perspective',
      distance,
      fovDegrees: camera.fov || this.viewport.perspectiveFov || 50,
      top: camera.top,
      bottom: camera.bottom,
      zoom: camera.zoom || 1,
      pixelHeight: Math.max(1, rect.height)
    }) || 0.01;
    return {
      camera,
      rect: { left: rect.left, top: rect.top, width: Math.max(1, rect.width), height: Math.max(1, rect.height) },
      right, up, forward,
      unitsPerPixel: Math.max(1e-7, unitsPerPixel)
    };
  }

  get pointerDelta() {
    return {
      x: this.lastPointer.x - this.startPointer.x,
      y: this.lastPointer.y - this.startPointer.y
    };
  }

  get screenDelta() {
    const delta = this.pointerDelta;
    return new THREE.Vector2(delta.x, -delta.y);
  }

  axisVector(axisName) {
    const axis = resolveTransformAxis(axisName, this.orientation, this.startWorldQuaternion.toArray());
    return axis ? new THREE.Vector3(...axis) : null;
  }

  projectedAxis(axisName) {
    const axis = this.axisVector(axisName);
    const camera = this.viewFrame?.camera;
    if (!axis || !camera) return new THREE.Vector2(0, 0);
    const start = this.worldPivot.clone().project(camera);
    const end = this.worldPivot.clone().add(axis).project(camera);
    return new THREE.Vector2(
      (end.x - start.x) * this.viewFrame.rect.width * 0.5,
      -(end.y - start.y) * this.viewFrame.rect.height * 0.5
    );
  }

  axisMouseAmount(axisName) {
    const projected = this.projectedAxis(axisName);
    const length = projected.length();
    if (length < 0.02) return -this.pointerDelta.y * this.viewFrame.unitsPerPixel;
    return this.screenDelta.dot(projected.normalize()) / length;
  }

  planeBasis(normalName) {
    const normal = this.axisVector(normalName)?.normalize() || AXES[normalName].clone().normalize();
    const right = this.viewFrame.right;
    const up = this.viewFrame.up;
    let u = right.clone().addScaledVector(normal, -right.dot(normal));
    if (u.lengthSq() < 1e-8) u = up.clone().addScaledVector(normal, -up.dot(normal));
    u.normalize();
    const v = new THREE.Vector3().crossVectors(normal, u).normalize();
    if (v.dot(up) < 0) v.negate();
    return { u, v };
  }

  getMoveWorldDelta(numeric) {
    const cacheSignature = JSON.stringify([
      numeric === true,
      this.numeric,
      this.startPointer?.x, this.startPointer?.y,
      this.lastPointer?.x, this.lastPointer?.y,
      this.axis, this.planeNormal, this.orientation,
      this.finePrecisionEnabled,
      this.transformSnapSettings,
      this.worldPivot?.toArray?.()
    ]);
    if (this.moveDeltaCache?.signature === cacheSignature) {
      this.activeTargetSnap = this.moveDeltaCache.target || null;
      return new THREE.Vector3(...this.moveDeltaCache.delta);
    }

    this.activeTargetSnap = null;
    let result;
    const amount = Number(this.numeric);
    if (numeric) {
      if (this.axis) result = this.axisVector(this.axis).multiplyScalar(amount);
      else if (this.planeNormal) result = this.planeBasis(this.planeNormal).u.multiplyScalar(amount);
      else result = this.viewFrame.right.clone().multiplyScalar(amount);
    } else {
      const delta = this.screenDelta;
      let worldDelta;
      if (this.axis) {
        const rawAmount = this.axisMouseAmount(this.axis);
        const targetMode = this.transformSnapSettings.targetMode;
        const snappedAmount = targetMode === 'grid'
          ? rawAmount
          : resolveMoveSnapAmount(rawAmount, this.transformSnapSettings, this.orientation, false);
        worldDelta = this.axisVector(this.axis).multiplyScalar(
          applyTransformPrecision(snappedAmount, this.finePrecisionEnabled)
        );
      } else if (this.planeNormal) {
        const { u, v } = this.planeBasis(this.planeNormal);
        worldDelta = u.multiplyScalar(delta.x * this.viewFrame.unitsPerPixel)
          .add(v.multiplyScalar(delta.y * this.viewFrame.unitsPerPixel))
          .multiplyScalar(this.finePrecisionEnabled ? 0.1 : 1);
      } else {
        worldDelta = this.viewFrame.right.clone().multiplyScalar(delta.x * this.viewFrame.unitsPerPixel)
          .add(this.viewFrame.up.clone().multiplyScalar(delta.y * this.viewFrame.unitsPerPixel))
          .multiplyScalar(this.finePrecisionEnabled ? 0.1 : 1);
      }
      result = this.applyMoveTargetSnap(worldDelta, false);
    }
    if (!result || !result.isVector3 || !result.toArray().every(Number.isFinite)) result = new THREE.Vector3();
    this.moveDeltaCache = {
      signature: cacheSignature,
      delta: result.toArray(),
      target: this.activeTargetSnap || null
    };
    return result;
  }

  refreshTransformSnapCandidates() {
    this.moveDeltaCache = null;
    this.activeTargetSnap = null;
    const mode = this.transformSnapSettings.targetMode;
    if (!this.active || this.type !== 'move' || !['vertex', 'edge', 'edge-midpoint', 'face-center'].includes(mode)) {
      this.transformSnapCandidates = null;
      return null;
    }
    const excluded = this.document.mode === 'edit'
      ? (this.editTargets.length ? this.editTargets.map(item => item.object) : [this.object])
      : this.objectTransforms.map(item => item.object);
    this.transformSnapCandidates = this.viewport?.captureTransformSnapCandidates?.(excluded) || null;
    return this.transformSnapCandidates;
  }

  applyMoveTargetSnap(delta, numeric = false) {
    if (numeric || this.type !== 'move') return delta;
    const mode = this.transformSnapSettings.targetMode;
    if (mode === 'grid') {
      const step = getTransformSnapStep(this.transformSnapSettings, 'move', this.orientation);
      let basisU, basisV;
      if (this.axis) {
        basisU = this.axisVector(this.axis);
        basisV = new THREE.Vector3();
      } else if (this.planeNormal) {
        const basis = this.planeBasis(this.planeNormal);
        basisU = basis.u;
        basisV = basis.v;
      } else {
        basisU = this.viewFrame.right;
        basisV = this.viewFrame.up;
      }
      const snapped = snapTransformDeltaToGrid(delta.toArray(), basisU.toArray(), basisV.toArray(), step);
      this.activeTargetSnap = { kind: 'grid', screenDistance: 0 };
      return new THREE.Vector3(...snapped);
    }
    if (!['vertex', 'edge', 'edge-midpoint', 'face-center'].includes(mode) || this.axis || this.planeNormal || !this.transformSnapCandidates) return delta;
    const desiredPivot = this.worldPivot.clone().add(delta);
    const target = this.viewport?.resolveTransformTargetSnap?.({
      mode,
      point: desiredPivot,
      candidates: this.transformSnapCandidates
    });
    if (!target?.worldPoint?.length || !target.worldPoint.every(Number.isFinite)) return delta;
    this.activeTargetSnap = target;
    return new THREE.Vector3(...target.worldPoint).sub(this.worldPivot);
  }

  pointerProbeAtScreen(point = this.lastPointer) {
    const camera = this.viewFrame?.camera;
    const rect = this.viewFrame?.rect;
    if (!camera || !rect || !point || !Number.isFinite(point.x) || !Number.isFinite(point.y)) return null;
    const depth = this.worldPivot.clone().project(camera).z;
    if (!Number.isFinite(depth) || depth < -1 || depth > 1) return null;
    const ndc = new THREE.Vector3(
      ((point.x - rect.left) / rect.width) * 2 - 1,
      1 - ((point.y - rect.top) / rect.height) * 2,
      depth
    );
    const world = ndc.unproject(camera);
    return world.toArray().every(Number.isFinite) ? world : null;
  }

  disableScaleTargetForModal(reason) {
    this.activeScaleTargetMode = 'off';
    this.activeScaleTargetElement = 'vertex';
    this.scaleTargetSource = null;
    this.scaleTargetCandidates = null;
    this.scaleTargetExcludedObjects = [];
    this.scaleTargetResolutionCache = null;
    this.activeTargetSnap = null;
    this.axis = null;
    this.planeNormal = null;
    if (this.scaleTargetOriginalOrientation) {
      this.orientation = this.scaleTargetOriginalOrientation;
      this.scaleTargetOriginalOrientation = null;
    }
    this.status?.(`Scale-to-target unavailable · ${reason} Standard Scale remains active.`);
    return false;
  }

  prepareScaleTargetSession() {
    const mode = this.activeScaleTargetMode;
    if (mode === 'off') return false;
    if (this.type !== 'scale' || this.targetKind !== 'mesh' || !this.viewport?.captureTransformSnapCandidates) {
      return this.disableScaleTargetForModal('select an editable mesh, not a light.');
    }
    if (this.document.pivot === 'individual') {
      return this.disableScaleTargetForModal('use Median, Bounds or 3D Cursor pivot instead of Individual Origins.');
    }
    if (this.document.mode === 'edit' && this.proportionalSettings.enabled) {
      return this.disableScaleTargetForModal('turn Proportional Editing off first.');
    }

    const content = this.viewport.contentGroup || this.document.content;
    const objects = this.document.mode === 'edit'
      ? (this.editTargets.length ? this.editTargets.map(item => item.object) : [this.object])
      : this.objectTransforms.map(item => item.object);
    if (!content || !objects.length || objects.some(object =>
      !object?.isMesh || object.parent !== content || object.children?.length ||
      !object.userData?.hem?.positions?.length ||
      object.userData?.evaluatedGeometry ||
      (Array.isArray(object.userData?.modifiers) && object.userData.modifiers.some(item => item?.enabled !== false)) ||
      !this.viewport.isViewportObjectVisible?.(object)
    )) {
      return this.disableScaleTargetForModal('selected objects must be visible, editable, unmodified top-level meshes.');
    }

    if (this.document.mode === 'edit' && (!this.vertexIds.length || !this.object?.userData?.hem)) {
      return this.disableScaleTargetForModal('select editable mesh elements before starting Scale.');
    }
    if (!['object', 'edit'].includes(this.document.mode)) {
      return this.disableScaleTargetForModal('use Object Mode or Edit Mode.');
    }

    const axisMatch = /^local-([xyz])$/.exec(mode);
    if (axisMatch) {
      this.scaleTargetOriginalOrientation = this.orientation;
      this.orientation = 'local';
      this.axis = axisMatch[1];
      this.planeNormal = null;
      if (this.document.mode === 'object') {
        const reference = this.objectTransforms.find(item => item.object === this.object)?.worldQuaternion;
        if (!reference || this.objectTransforms.some(item =>
          Math.abs(item.worldQuaternion.dot(reference)) < 0.999999
        )) {
          return this.disableScaleTargetForModal('Local X/Y/Z distance alignment requires selected objects with matching world orientations. Use Uniform or select matching objects.');
        }
      }
    } else {
      this.axis = null;
      this.planeNormal = null;
    }

    this.scaleTargetCandidates = this.viewport.captureTransformSnapCandidates([]);
    if (!this.scaleTargetCandidates || this.scaleTargetCandidates.occlusionTruncated) {
      return this.disableScaleTargetForModal('the visible-mesh occlusion budget is incomplete.');
    }
    this.scaleTargetExcludedObjects = [...objects];
    const sourceHem = this.document.mode === 'edit' ? this.object?.userData?.hem : null;
    let sourceElements = null;
    if (sourceHem) {
      if (this.activeScaleTargetElement === 'vertex') sourceElements = new Set(this.vertexIds);
      else if (this.activeScaleTargetElement === 'edge' || this.activeScaleTargetElement === 'edge-midpoint') {
        sourceElements = new Set(sourceHem.edgeSelection || []);
      } else if (this.activeScaleTargetElement === 'face-center') {
        sourceElements = new Set(sourceHem.faceSelection || []);
      }
      if (!sourceElements.size) {
        const required = this.activeScaleTargetElement === 'face-center' ? 'face' :
          this.activeScaleTargetElement === 'vertex' ? 'vertex' : 'edge';
        return this.disableScaleTargetForModal(`select at least one ${required} source element for the chosen Scale target policy.`);
      }
    }
    const sourceProbe = this.pointerProbeAtScreen(this.startPointer);
    if (!sourceProbe) return this.disableScaleTargetForModal('the starting pointer is outside the viewport.');
    const source = this.viewport.resolveTransformTargetSnap({
      mode: this.activeScaleTargetElement,
      point: sourceProbe,
      candidates: this.scaleTargetCandidates,
      allowedObjects: objects,
      allowedElementIds: sourceElements
    });
    if (!source?.worldPoint?.every(Number.isFinite)) {
      const labels = { vertex: 'selected vertex', edge: 'selected edge', 'edge-midpoint': 'selected edge midpoint', 'face-center': 'selected planar face center' };
      return this.disableScaleTargetForModal(`start Scale within 18 px (mouse) or 27 px (touch) of a visible ${labels[this.activeScaleTargetElement] || 'selected element'}.`);
    }
    const sourceOffset = new THREE.Vector3(...source.worldPoint).sub(this.worldPivot);
    const sourceDistance = axisMatch
      ? Math.abs(sourceOffset.dot(this.axisVector(this.axis)))
      : sourceOffset.length();
    if (!Number.isFinite(sourceDistance) || sourceDistance <= 1e-8) {
      return this.disableScaleTargetForModal('the source snap point must be a non-zero distance from the active pivot.');
    }
    this.scaleTargetSource = source;
    this.activeTargetSnap = null;
    return true;
  }

  resolveActiveScaleTarget(numeric = false) {
    this.activeTargetSnap = null;
    if (numeric || this.activeScaleTargetMode === 'off' || !this.scaleTargetSource || !this.scaleTargetCandidates) return null;
    const signature = `${this.activeScaleTargetMode}:${this.activeScaleTargetElement}:${this.lastPointer.x}:${this.lastPointer.y}`;
    if (this.scaleTargetResolutionCache?.signature === signature) {
      this.activeTargetSnap = this.scaleTargetResolutionCache.target || null;
      return this.scaleTargetResolutionCache.factor;
    }
    const probe = this.pointerProbeAtScreen(this.lastPointer);
    if (!probe) {
      this.scaleTargetResolutionCache = { signature, factor: null, target: null };
      return null;
    }
    const target = this.viewport?.resolveTransformTargetSnap?.({
      mode: this.activeScaleTargetElement,
      point: probe,
      candidates: this.scaleTargetCandidates,
      excludedObjects: this.scaleTargetExcludedObjects
    });
    if (!target?.worldPoint?.every(Number.isFinite)) {
      this.scaleTargetResolutionCache = { signature, factor: null, target: null };
      return null;
    }
    const factor = resolveScaleTargetFactor({
      mode: this.activeScaleTargetMode,
      sourceWorldPoint: this.scaleTargetSource.worldPoint,
      targetWorldPoint: target.worldPoint,
      pivotWorldPoint: this.worldPivot.toArray(),
      axisVector: this.axis ? this.axisVector(this.axis).toArray() : null
    });
    if (!Number.isFinite(factor)) {
      this.scaleTargetResolutionCache = { signature, factor: null, target: null };
      return null;
    }
    this.activeTargetSnap = { ...target, kind: 'scale-distance', scaleTargetElement: this.activeScaleTargetElement };
    this.scaleTargetResolutionCache = { signature, factor, target: this.activeTargetSnap };
    return factor;
  }

  mapArcball(point) {
    const { rect } = this.viewFrame;
    const radius = Math.max(1, Math.min(rect.width, rect.height) * 0.48);
    const x = (point.x - (rect.left + rect.width / 2)) / radius;
    const y = ((rect.top + rect.height / 2) - point.y) / radius;
    const lengthSq = x * x + y * y;
    const z = lengthSq <= 0.5 ? Math.sqrt(1 - lengthSq) : 0.5 / Math.sqrt(lengthSq);
    const vector = new THREE.Vector3(x, y, z);
    if (vector.lengthSq() < 1e-10) vector.set(0, 0, 1);
    return vector.normalize();
  }

  rotationPointerDegrees() {
    const constrainedAxis = this.axis || this.planeNormal;
    if (!constrainedAxis) return null;
    const projected = this.projectedAxis(constrainedAxis);
    const tangent = projected.lengthSq() < 1e-6
      ? new THREE.Vector2(1, 0)
      : new THREE.Vector2(-projected.y, projected.x).normalize();
    const rawDegrees = THREE.MathUtils.radToDeg(this.screenDelta.dot(tangent) * 0.01);
    const snappedDegrees = this.axis
      ? resolveRotateSnapDegrees(rawDegrees, this.transformSnapSettings, this.orientation, false)
      : rawDegrees;
    return applyTransformPrecision(snappedDegrees, this.finePrecisionEnabled);
  }

  rotationDelta(numeric) {
    const constrainedAxis = this.axis || this.planeNormal;
    if (numeric) {
      const axis = constrainedAxis ? this.axisVector(constrainedAxis) : this.viewFrame.forward;
      return new THREE.Quaternion().setFromAxisAngle(axis, THREE.MathUtils.degToRad(Number(this.numeric)));
    }
    if (constrainedAxis) {
      return new THREE.Quaternion().setFromAxisAngle(
        this.axisVector(constrainedAxis),
        THREE.MathUtils.degToRad(this.rotationPointerDegrees())
      );
    }
    const current = this.mapArcball(this.lastPointer);
    const cameraDelta = new THREE.Quaternion().setFromUnitVectors(this.arcballStart, current);
    if (this.finePrecisionEnabled) cameraDelta.slerp(new THREE.Quaternion(), 0.9);
    const cameraQuaternion = this.viewFrame.camera?.getWorldQuaternion(new THREE.Quaternion()) || new THREE.Quaternion();
    return cameraQuaternion.clone().multiply(cameraDelta).multiply(cameraQuaternion.clone().invert()).normalize();
  }

  scaleFactor(numeric) {
    if (numeric) { this.activeTargetSnap = null; return Math.max(0.001, Number(this.numeric)); }
    if (this.activeScaleTargetMode !== 'off') return this.resolveActiveScaleTarget(false) ?? 1;
    let exponent;
    if (this.axis) {
      const projected = this.projectedAxis(this.axis);
      exponent = projected.lengthSq() < 1e-6
        ? -this.pointerDelta.y * 0.01
        : this.screenDelta.dot(projected.normalize()) * 0.01;
    } else exponent = this.screenDelta.y * 0.01;
    const snapEnabled = this.axis && this.transformSnapSettings.enabled;
    const responsiveExponent = this.finePrecisionEnabled && !snapEnabled
      ? applyTransformPrecision(exponent, true)
      : exponent;
    const factor = clamp(Math.exp(clamp(responsiveExponent, -6, 6)), 0.001, 1000);
    const snappedFactor = this.axis
      ? resolveScaleSnapFactor(factor, this.transformSnapSettings, this.orientation, false)
      : factor;
    return snapEnabled
      ? applyScaleTransformPrecision(snappedFactor, this.finePrecisionEnabled)
      : snappedFactor;
  }

  scaleWorldOffset(offset, factor) {
    if (this.axis) {
      const axis = this.axisVector(this.axis);
      return offset.clone().addScaledVector(axis, offset.dot(axis) * (factor - 1));
    }
    if (this.planeNormal) {
      const normal = this.axisVector(this.planeNormal);
      const inPlane = offset.clone().addScaledVector(normal, -offset.dot(normal));
      return offset.clone().addScaledVector(inPlane, factor - 1);
    }
    return offset.clone().multiplyScalar(factor);
  }

  setObjectWorldPosition(position, object = this.object) {
    if (!object) return;
    const local = position.clone();
    if (object.parent) object.parent.worldToLocal(local);
    object.position.copy(local);
    object.updateMatrixWorld(true);
  }

  setObjectWorldQuaternion(quaternion, object = this.object) {
    if (!object) return;
    const local = quaternion.clone();
    if (object.parent) {
      const parentQuaternion = object.parent.getWorldQuaternion(new THREE.Quaternion());
      local.premultiply(parentQuaternion.invert());
    }
    object.quaternion.copy(local);
    object.updateMatrixWorld(true);
  }

  apply() {
    if (!this.active || !this.object || !this.viewFrame) return;
    const numeric = this.numeric.trim() !== '' && Number.isFinite(Number(this.numeric));

    if (this.document.mode === 'edit' && this.editTargets.length) {
      const delta = this.type === 'move' ? this.getMoveWorldDelta(numeric) : null;
      const factor = this.type === 'scale' ? this.scaleFactor(numeric) : 1;
      const rotation = this.type === 'rotate' ? this.rotationDelta(numeric) : null;
      const updated = new Set();

      for (const group of this.transformGroups) {
        const mesh = group.object;
        const hem = group.hem;
        if (!mesh?.userData?.hem || mesh.userData.hem !== hem) continue;
        const groupPivot = this.document.pivot === 'individual' ? group.pivotWorld : this.worldPivot;
        group.vertexIds.forEach((id, index) => {
          const weight = Math.max(0, Math.min(1, Number(group.weights[index]) || 0));
          const localPoint = new THREE.Vector3(...group.originalVertices[index]);
          const worldPoint = mesh.localToWorld(localPoint.clone());
          let transformed;
          if (this.type === 'move') {
            transformed = worldPoint.addScaledVector(delta, weight);
          } else if (this.type === 'rotate') {
            const weightedRotation = new THREE.Quaternion().identity().slerp(rotation, weight);
            transformed = worldPoint.sub(groupPivot).applyQuaternion(weightedRotation).add(groupPivot);
          } else {
            const effectiveFactor = 1 + (factor - 1) * weight;
            const offset = worldPoint.sub(groupPivot);
            transformed = this.scaleWorldOffset(offset, effectiveFactor).add(groupPivot);
          }
          hem.positions[id] = mesh.worldToLocal(transformed).toArray();
          if (hem.vertices[id]) hem.vertices[id].position = hem.positions[id];
        });
        updated.add(mesh);
      }
      for (const mesh of updated) this.document.updateMesh(mesh);
      return;
    }

    if (this.document.mode === 'edit') {
      const hem = this.object.userData.hem;
      const delta = this.type === 'move' ? this.getMoveWorldDelta(numeric) : null;
      const factor = this.type === 'scale' ? this.scaleFactor(numeric) : 1;
      const rotation = this.type === 'rotate' ? this.rotationDelta(numeric) : null;
      for (const group of this.transformGroups) {
        const groupPivot = this.document.pivot === 'individual' ? group.pivotWorld : this.worldPivot;
        group.vertexIds.forEach((id, index) => {
          const weight = Math.max(0, Math.min(1, Number(group.weights[index]) || 0));
          const localPoint = new THREE.Vector3(...group.originalVertices[index]);
          const worldPoint = this.object.localToWorld(localPoint.clone());
          let transformed;
          if (this.type === 'move') transformed = worldPoint.addScaledVector(delta, weight);
          else if (this.type === 'rotate') {
            const weightedRotation = new THREE.Quaternion().identity().slerp(rotation, weight);
            transformed = worldPoint.sub(groupPivot).applyQuaternion(weightedRotation).add(groupPivot);
          } else {
            const effectiveFactor = 1 + (factor - 1) * weight;
            transformed = this.scaleWorldOffset(worldPoint.sub(groupPivot), effectiveFactor).add(groupPivot);
          }
          hem.positions[id] = this.object.worldToLocal(transformed).toArray();
          if (hem.vertices[id]) hem.vertices[id].position = hem.positions[id];
        });
      }
      this.document.updateMesh(this.object);
      return;
    }

    if (!this.original || !this.objectTransforms.length) return;
    if (this.type === 'move') {
      const delta = this.getMoveWorldDelta(numeric);
      for (const item of this.objectTransforms) {
        this.setObjectWorldPosition(item.worldPosition.clone().add(delta), item.object);
        if (this.targetKind === 'light') this.document.syncLightTransform(item.object);
      }
      return;
    }

    if (this.type === 'rotate') {
      const delta = this.rotationDelta(numeric);
      for (const item of this.objectTransforms) {
        const worldQuaternion = delta.clone().multiply(item.worldQuaternion).normalize();
        this.setObjectWorldQuaternion(worldQuaternion, item.object);
        const pivot = this.document.pivot === 'individual' ? item.worldPosition : this.worldPivot;
        const offset = item.worldPosition.clone().sub(pivot).applyQuaternion(delta);
        this.setObjectWorldPosition(pivot.clone().add(offset), item.object);
        if (this.targetKind === 'light') this.document.syncLightTransform(item.object);
      }
      return;
    }

    const factor = this.scaleFactor(numeric);
    if (this.targetKind === 'light') {
      const light = this.object;
      const original = this.originalLightSettings;
      if (!light || !original || original.type !== 'area') return;
      const widthAffected = !this.axis && !this.planeNormal || this.axis === 'x' || this.planeNormal === 'y' || this.planeNormal === 'z';
      const heightAffected = !this.axis && !this.planeNormal || this.axis === 'y' || this.planeNormal === 'x' || this.planeNormal === 'z';
      light.width = widthAffected ? Math.max(0.01, original.width * factor) : original.width;
      light.height = heightAffected ? Math.max(0.01, original.height * factor) : original.height;
      const pivot = this.document.pivot === 'individual' ? this.objectTransforms[0].worldPosition : this.worldPivot;
      const offset = this.objectTransforms[0].worldPosition.clone().sub(pivot);
      this.setObjectWorldPosition(pivot.clone().add(this.scaleWorldOffset(offset, factor)), light);
      this.document.syncLightTransform(light, { rebuildGuide: true });
      return;
    }
    const selectedTransformObjects = new Set(this.objectTransforms.map(item => item.object));
    for (const item of this.objectTransforms) {
      // A selected descendant already receives the selected ancestor's scale
      // through the Object3D hierarchy. Applying the same local scale again
      // would square the factor, so only independently rooted selections scale
      // their own local dimensions.
      let inheritsSelectedScale = false;
      for (let parent = item.object.parent; parent && this.document.objects.includes(parent); parent = parent.parent) {
        if (selectedTransformObjects.has(parent)) { inheritsSelectedScale = true; break; }
      }
      item.object.scale.copy(item.scale);
      if (!inheritsSelectedScale) {
        if (this.axis) item.object.scale[this.axis] = item.scale[this.axis] * factor;
        else if (this.planeNormal) {
          for (const name of ['x', 'y', 'z'].filter(axisName => axisName !== this.planeNormal)) {
            item.object.scale[name] = item.scale[name] * factor;
          }
        } else item.object.scale.copy(item.scale).multiplyScalar(factor);
      }
      const pivot = this.document.pivot === 'individual' ? item.worldPosition : this.worldPivot;
      const offset = item.worldPosition.clone().sub(pivot);
      this.setObjectWorldPosition(pivot.clone().add(this.scaleWorldOffset(offset, factor)), item.object);
    }
  }

  setPrecisionMode(enabled) {
    if (!this.active) return false;
    const next = enabled === true;
    if (this.precisionMode === next) return next;
    this.precisionMode = next;
    this.apply();
    this.status?.(`${this.type.toUpperCase()} · FINE 10% POINTER SENSITIVITY ${next ? 'ON' : 'OFF'} · typed values stay exact · F toggles`);
    this.onChange?.();
    return next;
  }

  togglePrecisionMode() {
    return this.setPrecisionMode(!this.precisionMode);
  }

  setAxis(axis, plane = false, pointer = null, { shiftKey = false } = {}) {
    if (!this.active || !AXES[axis]) return;
    if (this.type === 'scale' && this.activeScaleTargetMode !== 'off') {
      this.status?.(`Scale-to-target is locked to ${this.activeScaleTargetMode.replace('local-', 'Local ').toUpperCase()} · choose Off to use ordinary axis/plane Scale.`);
      return;
    }
    this.pointerPrecisionModifier = shiftKey === true;
    if (this.targetKind === 'light' && this.type === 'scale' && axis === 'z') {
      this.status?.('Area Light scale uses X/Y for Width/Height; Z has no area dimension.');
      return;
    }
    if (plane) { this.axis = null; this.planeNormal = axis; }
    else { this.axis = axis; this.planeNormal = null; }
    if (pointer && Number.isFinite(Number(pointer.x)) && Number.isFinite(Number(pointer.y))) {
      this.numeric = '';
      this.startPointer = { x: Number(pointer.x), y: Number(pointer.y) };
      this.lastPointer = { ...this.startPointer };
      this.arcballStart = this.mapArcball(this.startPointer);
    }
    this.apply();
    const planeLabel = ({ x: 'YZ', y: 'XZ', z: 'XY' })[axis];
    this.status?.(`${this.type.toUpperCase()} · ${this.orientation.toUpperCase()} ${plane ? `${planeLabel} plane` : `${axis.toUpperCase()} axis`} · Enter apply / Esc cancel`);
    this.onChange?.();
  }

  /** Re-anchor a gizmo drag so the first captured pointer is a zero-delta origin. */
  reanchorPointer(point, { shiftKey = false } = {}) {
    if (!this.active || !point) return false;
    this.pointerPrecisionModifier = shiftKey === true;
    const x = Number(point.x), y = Number(point.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
    this.numeric = '';
    this.startPointer = { x, y };
    this.lastPointer = { x, y };
    this.arcballStart = this.mapArcball(this.startPointer);
    this.apply();
    this.onChange?.();
    return true;
  }

  /** Select the unconstrained center handle (view-plane / trackball / uniform scale). */
  setFreeConstraint(point = null, { shiftKey = false } = {}) {
    if (!this.active) return false;
    if (this.type === 'scale' && this.activeScaleTargetMode !== 'off' && this.activeScaleTargetMode !== 'uniform') {
      this.status?.('Scale-to-target uses its selected Local axis. Choose Off to use free Scale.');
      return false;
    }
    this.pointerPrecisionModifier = shiftKey === true;
    this.axis = null;
    this.planeNormal = null;
    if (point && Number.isFinite(Number(point.x)) && Number.isFinite(Number(point.y))) {
      this.numeric = '';
      this.startPointer = { x: Number(point.x), y: Number(point.y) };
      this.lastPointer = { ...this.startPointer };
      this.arcballStart = this.mapArcball(this.startPointer);
    }
    this.apply();
    this.onChange?.();
    return true;
  }

  setTransformSnapSettings(settings = {}) {
    const previousTargetMode = this.transformSnapSettings.targetMode;
    this.transformSnapSettings = normalizeTransformSnapSettings(settings, this.transformSnapSettings);
    if (this.transformSnapSettings.targetMode !== previousTargetMode) this.refreshTransformSnapCandidates();
    if (this.transformSnapCandidates?.occlusionTruncated) this.status?.('Target snapping is paused · too many visible meshes for a complete occlusion check.');
    else if (this.transformSnapCandidates?.truncated) this.status?.("Target snap candidate scan is capped · some meshes/elements are outside this session's search budget.");
    if (this.active && ['move', 'rotate', 'scale'].includes(this.type)) this.apply();
    this.onChange?.();
    return { ...this.transformSnapSettings };
  }

  toggleTransformSnap() {
    return this.setTransformSnapSettings({ enabled: !this.transformSnapSettings.enabled });
  }

  getActiveSnapStep() {
    return getTransformSnapStep(this.transformSnapSettings, this.type, this.orientation);
  }

  getGuideState() {
    if (!this.active || !this.viewFrame || !this.worldPivot) return null;

    const numeric = this.numeric.trim() !== '' && Number.isFinite(Number(this.numeric));
    const pivot = this.worldPivot.clone();
    // The guide follows a moving object/selection, but a cursor pivot is fixed.
    if (this.type === 'move' && this.document.pivot !== 'cursor') {
      pivot.add(this.getMoveWorldDelta(numeric));
    }

    const axes = Object.fromEntries(['x', 'y', 'z'].map(name => [name, this.axisVector(name).toArray()]));
    const constraint = this.axis || this.planeNormal;
    let planeBasis = null;
    if (this.type === 'move' && !constraint) {
      planeBasis = { u: this.viewFrame.right.toArray(), v: this.viewFrame.up.toArray() };
    } else if ((this.type === 'move' || this.type === 'scale') && this.planeNormal) {
      const basis = this.planeBasis(this.planeNormal);
      planeBasis = { u: basis.u.toArray(), v: basis.v.toArray() };
    }

    const axisRingBases = this.type === 'rotate'
      ? Object.fromEntries(['x', 'y', 'z'].map(name => {
          const normal = this.axisVector(name);
          const u = this.viewFrame.right.clone().addScaledVector(normal, -this.viewFrame.right.dot(normal));
          if (u.lengthSq() < 1e-8) u.copy(this.viewFrame.up).addScaledVector(normal, -this.viewFrame.up.dot(normal));
          u.normalize();
          const v = new THREE.Vector3().crossVectors(normal, u).normalize();
          return [name, { u: u.toArray(), v: v.toArray() }];
        }))
      : null;

    const planeHandles = ['move', 'scale'].includes(this.type)
      ? [
          { plane: 'xy', normal: 'z', u: this.axisVector('x').toArray(), v: this.axisVector('y').toArray() },
          { plane: 'yz', normal: 'x', u: this.axisVector('y').toArray(), v: this.axisVector('z').toArray() },
          { plane: 'xz', normal: 'y', u: this.axisVector('x').toArray(), v: this.axisVector('z').toArray() }
        ]
      : [];
    const activePlane = this.planeNormal
      ? ({ x: 'yz', y: 'xz', z: 'xy' })[this.planeNormal] || null
      : null;

    const editIndividual = this.document.mode === 'edit' && this.document.pivot === 'individual';
    const objectIndividual = this.document.mode === 'object' && this.document.pivot === 'individual';
    const pivotMarkers = editIndividual
      ? this.individualPivotWorlds.map(groupPivot => {
          const marker = groupPivot.clone();
          if (this.type === 'move') marker.add(this.getMoveWorldDelta(numeric));
          return marker.toArray();
        })
      : objectIndividual
        ? this.objectPivotWorlds.map(objectPivot => {
            const marker = objectPivot.clone();
            if (this.type === 'move') marker.add(this.getMoveWorldDelta(numeric));
            return marker.toArray();
          })
        : [];

    return {
      type: this.type,
      pivot: pivot.toArray(),
      pivotMarkers,
      regionCount: pivotMarkers.length,
      pivotMarkerLabel: objectIndividual ? 'OBJECT' : 'REGION',
      axes,
      activeAxis: this.axis,
      activePlane,
      planeHandles,
      planeBasis,
      axisRingBases,
      orientation: this.orientation,
      pivotMode: this.document.pivot || 'median',
      proportional: this.document.mode === 'edit' && this.proportionalSettings.enabled,
      proportionalRadius: this.proportionalSettings.radius,
      proportionalInfluencedCount: this.proportionalInfluencedCount,
      targetMarker: this.activeTargetSnap?.worldPoint ? [...this.activeTargetSnap.worldPoint] : null,
      targetMarkerKind: this.activeTargetSnap?.kind || null
    };
  }

  toggleOrientation() {
    if (!this.active) return false;
    if (this.type === 'scale' && this.activeScaleTargetMode.startsWith('local-')) {
      this.status?.('Scale-to-target Local axis is fixed for this modal.');
      return this.orientation;
    }
    this.orientation = this.orientation === 'global' ? 'local' : 'global';
    this.apply();
    const constraint = this.axis ? `${this.axis.toUpperCase()} axis` : this.planeNormal ? `${this.planeNormal.toUpperCase()} plane` : 'free view-plane';
    this.status?.(`${this.type.toUpperCase()} · ${this.orientation.toUpperCase()} orientation · ${constraint} · Enter apply / Esc cancel`);
    this.onChange?.();
    return this.orientation;
  }

  appendNumeric(value) {
    if (!this.active) return;
    if (value === 'backspace') this.numeric = this.numeric.slice(0, -1);
    else if (value === '-' && !this.numeric.startsWith('-')) this.numeric = `-${this.numeric}`;
    else if (value === '.' && !this.numeric.includes('.')) this.numeric += '.';
    else if (/^\d$/.test(value)) this.numeric += value;
    this.apply();
    this.onChange?.();
  }

  pointerMove(point) {
    if (!this.active || !point) return;
    this.lastPointer = { x: Number(point.x) || 0, y: Number(point.y) || 0 };
    this.apply();
    this.onChange?.();
  }

  /**
   * End temporary Shift precision after a pointer release without recomputing
   * the preview from the full drag distance. The next drag re-anchors normally.
   */
  clearPointerPrecisionModifier() {
    if (!this.pointerPrecisionModifier) return false;
    this.pointerPrecisionModifier = false;
    this.onChange?.();
    return true;
  }

  async commit() {
    if (!this.active) return false;
    let completionStatus = 'Transform applied';
    const autoKeyContext = this.getAutoKeyContext?.();
    const changedObjectTransform = this.objectTransforms.some(item =>
      item.position.distanceToSquared(item.object.position) > 1e-12 ||
      item.scale.distanceToSquared(item.object.scale) > 1e-12 ||
      1 - Math.abs(item.quaternion.dot(item.object.quaternion)) > 1e-10
    );
    if (this.document.mode === 'object' && autoKeyContext?.enabled === true && changedObjectTransform) {
      const result = this.document.setSelectedTransformKeyframe(autoKeyContext.frame, { autoKey: true });
      completionStatus = result.changed
        ? `Transform applied · Auto Keyed ${result.objectCount} target${result.objectCount === 1 ? '' : 's'} at frame ${result.frame}`
        : `Transform applied · Auto Key skipped: ${result.reason || 'the selected targets could not be keyed'}`;
    }
    const after = await this.document.serialize();
    await this.undoManager?.record(this.undoLabel || `${this.type} transform`, this.before, after);
    this.clear();
    this.status?.(completionStatus);
    this.onChange?.();
    return true;
  }

  async cancel() {
    if (!this.active) return false;
    await this.document.restore(this.before);
    this.clear();
    this.status?.('Transform cancelled');
    this.onChange?.();
    return true;
  }

  clear() {
    if (this.scaleTargetOriginalOrientation) this.orientation = this.scaleTargetOriginalOrientation;
    this.scaleTargetOriginalOrientation = null;
    this.activeScaleTargetMode = 'off';
    this.activeScaleTargetElement = 'vertex';
    this.scaleTargetSource = null;
    this.scaleTargetCandidates = null;
    this.scaleTargetExcludedObjects = [];
    this.scaleTargetResolutionCache = null;
    this.active = false;
    this.type = null;
    this.axis = null;
    this.planeNormal = null;
    this.numeric = '';
    this.precisionMode = false;
    this.pointerPrecisionModifier = false;
    this.before = null;
    this.undoLabel = null;
    this.object = null;
    this.targetKind = 'mesh';
    this.originalLightSettings = null;
    this.original = null;
    this.objectTransforms = [];
    this.editTargets = [];
    this.editVertexCount = 0;
    this.objectPivotWorlds = [];
    this.vertexIds = [];
    this.originalVertices = [];
    this.sourcePositions = [];
    this.selectedGroups = [];
    this.proportionalInfluencedCount = 0;
    this.transformGroups = [];
    this.individualPivotWorlds = [];
    this.editPivot.set(0, 0, 0);
    this.worldPivot.set(0, 0, 0);
    this.viewFrame = null;
    this.arcballStart = null;
    this.transformSnapCandidates = null;
    this.activeTargetSnap = null;
    this.moveDeltaCache = null;
  }
}
