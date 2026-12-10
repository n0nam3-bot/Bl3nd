import { HalfEdgeMesh } from '../core/HalfEdgeMesh.js';
import { analyzeSelectedFaceRegions } from '../core/SelectedFaceRegions.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Transactional preview for face-region Extrude and Inset.
 * Every participating mesh is rebuilt from immutable source topology. A
 * candidate is displayed only after every participating mesh passes its own
 * region, topology and triangulation checks; confirm creates one scene Undo
 * entry and cancel restores the complete pre-operation snapshot.
 */
export class FaceOperationModal {
  constructor({ document, undoManager, viewport, status, onChange }) {
    this.document = document;
    this.undoManager = undoManager;
    this.viewport = viewport;
    this.status = status;
    this.onChange = onChange;
    this.active = false;
    this.operation = null;
    this.value = 0;
    this.numeric = '';
    this.lastResult = null;
    this.lastError = '';
    this.mesh = null;
    this.meshes = [];
    this.meshRecords = [];
  }

  async begin(operation) {
    if (this.active) return false;
    if (!['extrude', 'inset'].includes(operation)) {
      this.lastError = 'Choose Extrude or Inset.';
      return false;
    }
    if (this.document.mode !== 'edit') {
      this.lastError = `${operation === 'extrude' ? 'Extrude' : 'Inset'} is available in Edit Mode.`;
      return false;
    }
    if (this.document.selectionMode !== 'face') {
      this.lastError = 'Switch to Face Select and select one or more planar face regions.';
      return false;
    }

    const editMeshes = this.document.getEditModeMeshes?.() || [this.document.activeObject].filter(Boolean);
    const records = [];
    let totalRegions = 0;
    for (const mesh of editMeshes) {
      const source = mesh?.userData?.hem;
      if (!source) continue;
      if (source.faceSelection?.size) {
        if (this.document.selectionMode !== 'face' || source.selectionMode !== 'face') {
          this.lastError = `${mesh.name || 'A selected mesh'} is not in Face Select mode. Switch the Edit Mode group to Face Select before using ${operation}.`;
          return false;
        }
        const sourceReport = source.validateTopology({ allowSafeWarpedQuads: true });
        if (!sourceReport.valid) {
          this.lastError = `${mesh.name || 'A selected mesh'} has topology warnings. Validate and repair safe issues before using ${operation}.`;
          return false;
        }
        const seedFaceIds = [...source.faceSelection];
        const regionAnalysis = analyzeSelectedFaceRegions(source, seedFaceIds);
        if (!regionAnalysis.valid) {
          this.lastError = `${mesh.name || 'A selected mesh'} · ${operation === 'extrude' ? 'Extrude' : 'Inset'} needs separate connected planar face regions. ${regionAnalysis.reason}`;
          return false;
        }
        totalRegions += regionAnalysis.regions.length;
        records.push({
          mesh,
          basePositions: source.positions.map(point => [...point]),
          baseFaces: source.faces.map(face => [...face]),
          baseSafeWarpedQuadSignatures: source.getSafeWarpedQuadSignatures(),
          seedFaceIds
        });
      } else if (source.selectionMode !== this.document.selectionMode) {
        this.lastError = `${mesh.name || 'A selected mesh'} has a different component selection mode. Switch the Edit Mode group to Face Select before using ${operation}.`;
        return false;
      }
    }

    if (!records.length) {
      this.lastError = 'Select one or more faces in the Edit Mode mesh group before using Extrude or Inset.';
      return false;
    }

    const before = await this.document.serialize();
    this.meshRecords = records;
    this.meshes = records.map(record => record.mesh);
    this.mesh = records.find(record => record.mesh === this.document.activeObject)?.mesh || records[0].mesh;
    // Preserve the original single-mesh fields for existing integrations and
    // diagnostics; the immutable per-mesh records are authoritative.
    const activeRecord = records.find(record => record.mesh === this.mesh) || records[0];
    this.basePositions = activeRecord.basePositions;
    this.baseFaces = activeRecord.baseFaces;
    this.baseSafeWarpedQuadSignatures = activeRecord.baseSafeWarpedQuadSignatures;
    this.seedFaceIds = [...activeRecord.seedFaceIds];
    this.regionCount = totalRegions;
    this.before = before;
    this.operation = operation;
    this.value = operation === 'extrude' ? 1 : 0.12;
    this.numeric = '';
    this.lastError = '';

    // A selection tap or panel click can leave a stale pointer behind. Wait
    // for the actual drag pointer-down to establish the preview anchor.
    this.startPointer = null;
    this.startValue = this.value;
    this.dragScale = operation === 'extrude'
      ? Math.max(1, this.viewport?.camera?.position?.distanceTo?.(this.viewport?.controls?.target) || 8) * 0.8
      : 0.8;

    const preview = this.buildPreview(this.value);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || `The selected region cannot be ${operation}d safely.`;
      this.clear();
      return false;
    }
    this.lastResult = preview.result;
    this.applyPreview(preview.candidates);
    this.active = true;
    const meshDetail = this.meshes.length > 1 ? ` · ${this.meshes.length} meshes` : '';
    const regionDetail = this.lastResult.regionCount > 1 ? ` · ${this.lastResult.regionCount} regions` : '';
    this.status?.(operation === 'extrude'
      ? `EXTRUDE · ${this.lastResult.selectedFaces} face(s)${meshDetail}${regionDetail} · ${this.lastResult.boundaryEdges} boundary edges · distance ${this.lastResult.distance.toFixed(3)} · drag / type · Enter apply · Esc cancel`
      : `INSET · ${this.lastResult.selectedFaces} face(s)${meshDetail}${regionDetail} · average offset ${this.lastResult.distance.toFixed(3)} · drag / type amount · Enter apply · Esc cancel`);
    this.onChange?.();
    return true;
  }

  isSupportedExtrudeRegion(source, faceIds) {
    return analyzeSelectedFaceRegions(source, faceIds).valid;
  }

  buildMeshPreview(record, value) {
    const hem = new HalfEdgeMesh(record.basePositions, record.baseFaces);
    const partition = analyzeSelectedFaceRegions(hem, record.seedFaceIds);
    if (!partition.valid) return { hem, result: { changed: false, reason: partition.reason } };

    const faceSignature = face => JSON.stringify([...face].sort((a, b) => a - b));
    const selectedOutputSignatures = new Set();
    const operations = [];
    const operationName = this.operation === 'extrude' ? 'Extrude' : 'Inset';

    for (const region of partition.regions) {
      let selectedIds = region.faceIds;
      if (this.operation === 'inset') {
        const sourceSignatures = new Set(region.faceIds.map(faceId => faceSignature(record.baseFaces[faceId])));
        selectedIds = hem.faces.map((face, faceId) => sourceSignatures.has(faceSignature(face)) ? faceId : -1)
          .filter(faceId => faceId >= 0);
        if (selectedIds.length !== region.faceIds.length) {
          return { hem, result: { changed: false, reason: 'Inset could not safely match a remaining selected region after another region was processed.' } };
        }
      }

      hem.setSelectionMode('face');
      hem.clearSelection();
      hem.faceSelection = new Set(selectedIds);
      const details = this.operation === 'extrude'
        ? hem.extrudeSelectedRegion(value)
        : hem.insetSelectedRegion(value);
      if (!details?.changed) {
        return { hem, result: { changed: false, reason: `${operationName} region ${operations.length + 1} was rejected: ${details?.reason || 'unsupported region geometry.'} The source mesh was not changed.` } };
      }
      operations.push(details);
      for (const faceId of hem.faceSelection) {
        const face = hem.faces[faceId];
        if (face) selectedOutputSignatures.add(faceSignature(face));
      }
    }

    const report = hem.validateTopology({ allowedSafeWarpedQuadSignatures: record.baseSafeWarpedQuadSignatures });
    if (!report.valid || hem.faces.some((_, faceId) => !hem.triangulateFace(faceId).length)) {
      return { hem, result: { changed: false, reason: `${operationName} combined candidate failed final topology or triangulation validation; the source mesh was not changed.` } };
    }

    const selectedOutputIds = [];
    hem.faces.forEach((face, faceId) => {
      if (selectedOutputSignatures.has(faceSignature(face))) selectedOutputIds.push(faceId);
    });
    if (selectedOutputIds.length !== record.seedFaceIds.length) {
      return { hem, result: { changed: false, reason: `${operationName} could not recover every selected result face; the source mesh was not changed.` } };
    }
    hem.setSelectionMode('face');
    hem.clearSelection();
    hem.faceSelection = new Set(selectedOutputIds);

    const sum = key => operations.reduce((total, item) => total + (Number(item[key]) || 0), 0);
    return {
      hem,
      result: {
        changed: true,
        operation: this.operation,
        mesh: record.mesh,
        meshName: record.mesh?.name || 'Mesh',
        value,
        regionCount: operations.length,
        selectedFaces: sum('selectedFaces'),
        distance: operations.reduce((total, item) => total + (Number(item.distance) || 0), 0) / Math.max(1, operations.length),
        distances: operations.map(item => item.distance),
        normal: operations.length === 1 ? operations[0].normal : null,
        boundaryEdges: sum('boundaryEdges'),
        insertedVertices: hem.positions.length - record.basePositions.length,
        createdFaces: hem.faces.length - record.baseFaces.length,
        topology: report
      }
    };
  }

  buildPreview(value) {
    const candidates = [];
    const results = [];
    for (const record of this.meshRecords) {
      const preview = this.buildMeshPreview(record, value);
      if (!preview.result?.changed) {
        return {
          candidates: [],
          result: {
            changed: false,
            reason: `${record.mesh?.name || 'Mesh'} rejected the group ${this.operation}: ${preview.result?.reason || 'unsupported face geometry.'} No mesh was changed.`
          }
        };
      }
      candidates.push({ mesh: record.mesh, hem: preview.hem });
      results.push(preview.result);
    }

    const sum = key => results.reduce((total, item) => total + (Number(item[key]) || 0), 0);
    const averageDistance = results.reduce((total, item) => total + (Number(item.distance) || 0), 0) / Math.max(1, results.length);
    const reportCounts = results.map(item => item.topology?.counts || {});
    const countKeys = new Set(reportCounts.flatMap(counts => Object.keys(counts)));
    const counts = Object.fromEntries([...countKeys].map(key => [key, reportCounts.reduce((total, item) => total + (Number(item[key]) || 0), 0)]));
    return {
      candidates,
      result: {
        changed: true,
        operation: this.operation,
        value,
        meshCount: candidates.length,
        meshes: candidates.map(item => item.mesh),
        meshResults: results,
        regionCount: sum('regionCount'),
        selectedFaces: sum('selectedFaces'),
        distance: averageDistance,
        distances: results.flatMap(item => item.distances),
        normal: results.length === 1 ? results[0].normal : null,
        boundaryEdges: sum('boundaryEdges'),
        insertedVertices: sum('insertedVertices'),
        createdFaces: sum('createdFaces'),
        topology: { valid: true, issueCount: 0, counts, meshCount: candidates.length }
      }
    };
  }

  applyPreview(candidates) {
    if (!Array.isArray(candidates) || !candidates.length) return false;
    const previous = candidates.map(({ mesh }) => ({ mesh, hem: mesh?.userData?.hem }));
    const applied = [];
    try {
      for (const candidate of candidates) {
        // Register the mesh before rebuilding its render geometry so a throw
        // from updateMesh also triggers restoration for the currently failing
        // participant, not just the meshes completed earlier in the batch.
        applied.push(candidate.mesh);
        candidate.mesh.userData.hem = candidate.hem;
        this.document.updateMesh(candidate.mesh);
      }
      return true;
    } catch (error) {
      for (const item of previous) item.mesh.userData.hem = item.hem;
      for (const mesh of applied) {
        try { this.document.updateMesh(mesh); } catch { /* Preserve original topology if a renderer rebuild also fails. */ }
      }
      throw error;
    }
  }

  setValue(value, { preserveNumeric = false } = {}) {
    if (!this.active || !Number.isFinite(value)) return false;
    const next = this.operation === 'extrude'
      ? clamp(value, -100, 100)
      : clamp(value, 0.005, 0.9);
    if (this.operation === 'extrude' && Math.abs(next) < 1e-4) {
      this.lastError = 'Extrude distance must be non-zero.';
      this.status?.(this.lastError);
      return false;
    }
    const preview = this.buildPreview(next);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || `This ${this.operation} value is not supported.`;
      this.status?.(`${this.operation === 'extrude' ? 'Extrude' : 'Inset'} preview rejected · ${this.lastError}`);
      return false;
    }
    this.value = next;
    if (!preserveNumeric) this.numeric = '';
    this.lastResult = preview.result;
    this.lastError = '';
    this.applyPreview(preview.candidates);
    const distanceDetail = Number.isFinite(this.lastResult?.distance)
      ? ` · ${this.operation === 'extrude' ? 'distance' : 'offset'} ${this.lastResult.distance.toFixed(3)}` : '';
    const meshDetail = this.lastResult.meshCount > 1 ? ` · ${this.lastResult.meshCount} meshes` : '';
    const regionDetail = this.lastResult.regionCount > 1 ? ` · ${this.lastResult.regionCount} regions` : '';
    this.status?.(`${this.operation === 'extrude' ? 'Extrude' : 'Inset'} preview · ${this.value.toFixed(3)}${distanceDetail}${meshDetail}${regionDetail} · Enter apply / Esc cancel`);
    this.onChange?.();
    return true;
  }

  setPointerAnchor(point) {
    if (!this.active || !point || !Number.isFinite(Number(point.x)) || !Number.isFinite(Number(point.y))) return false;
    this.startPointer = { x: Number(point.x), y: Number(point.y) };
    this.startValue = this.value;
    return true;
  }

  pointerMove(point, fine = false) {
    if (!this.active || !point) return;
    if (!this.startPointer) {
      this.setPointerAnchor(point);
      return;
    }
    const rect = this.viewport?.renderer?.domElement?.getBoundingClientRect?.();
    const height = Math.max(1, rect?.height || 1);
    const delta = (this.startPointer.y - Number(point.y)) / height;
    const scale = this.dragScale * (fine ? 0.15 : 1);
    this.numeric = '';
    this.setValue(this.startValue + delta * scale);
  }

  nudge(direction, fine = false) {
    if (!this.active || !Number.isFinite(direction)) return false;
    this.numeric = '';
    const step = this.operation === 'extrude' ? (fine ? 0.005 : 0.05) : (fine ? 0.001 : 0.01);
    return this.setValue(this.value + Math.sign(direction) * step);
  }

  appendNumeric(value) {
    if (!this.active) return false;
    if (value === 'backspace') this.numeric = this.numeric.slice(0, -1);
    else if (value === '-' && this.operation === 'extrude' && !this.numeric) this.numeric = '-';
    else if (value === '.' && !this.numeric.includes('.')) this.numeric += '.';
    else if (/^\d$/.test(value)) this.numeric += value;
    else return false;

    if (!this.numeric || this.numeric === '-' || this.numeric === '.') return true;
    const parsed = Number(this.numeric);
    if (!Number.isFinite(parsed) || (this.operation === 'extrude' ? Math.abs(parsed) < 1e-4 || Math.abs(parsed) > 100 : parsed < 0.005 || parsed > 0.9)) {
      this.status?.(this.operation === 'extrude'
        ? 'Extrude distance must be non-zero and within ±100.'
        : 'Inset amount must be between 0.005 and 0.9 (a fraction of the shortest region boundary edge).');
      this.onChange?.();
      return false;
    }
    return this.setValue(parsed, { preserveNumeric: true });
  }

  async confirm() {
    if (!this.active) return false;
    const after = await this.document.serialize();
    const label = this.operation === 'extrude' ? 'Extrude' : 'Inset';
    const names = this.meshes.map(mesh => String(mesh.name || '').trim()).filter(Boolean);
    const targetLabel = names.length > 1 ? `${names.length} meshes` : names[0] || null;
    await this.undoManager?.record(targetLabel ? `${label} · ${targetLabel}` : label, this.before, after);
    const result = this.lastResult ? { ...this.lastResult, value: this.value } : null;
    const operation = this.operation;
    this.clear();
    this.status?.(`${operation === 'extrude' ? 'Extrude' : 'Inset'} applied`);
    this.onChange?.();
    return result;
  }

  async cancel() {
    if (!this.active) return false;
    await this.document.restore(this.before);
    const operation = this.operation;
    this.clear();
    this.status?.(`${operation === 'extrude' ? 'Extrude' : 'Inset'} cancelled`);
    this.onChange?.();
    return true;
  }

  clear() {
    this.active = false;
    this.operation = null;
    this.value = 0;
    this.numeric = '';
    this.lastResult = null;
    this.mesh = null;
    this.meshes = [];
    this.meshRecords = [];
    this.before = null;
    this.basePositions = [];
    this.baseFaces = [];
    this.baseSafeWarpedQuadSignatures = new Set();
    this.seedFaceIds = [];
    this.startPointer = null;
    this.startValue = 0;
    this.dragScale = 1;
    this.regionCount = 0;
  }
}
