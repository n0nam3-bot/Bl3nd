import { HalfEdgeMesh } from '../core/HalfEdgeMesh.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Interactive transactional Loop Cut preview.
 * Each selected Edit Mode mesh owns an independent immutable source/candidate;
 * the group preview is displayed only after every selected seed path validates.
 */
export class LoopCutModal {
  constructor({ document, undoManager, viewport, status, onChange }) {
    this.document = document;
    this.undoManager = undoManager;
    this.viewport = viewport;
    this.status = status;
    this.onChange = onChange;
    this.active = false;
    this.offset = 0.5;
    this.cuts = 1;
    this.numeric = '';
    this.lastResult = null;
    this.lastError = '';
    this.mesh = null;
    this.meshes = [];
    this.meshRecords = [];
  }

  async begin() {
    if (this.active) return false;
    if (this.document.mode !== 'edit') {
      this.lastError = 'Loop Cut is available in Edit Mode.';
      return false;
    }
    if (this.document.selectionMode !== 'edge') {
      this.lastError = 'Switch to Edge Select and select one or more quad-loop seed edges.';
      return false;
    }

    const editMeshes = this.document.getEditModeMeshes?.() || [this.document.activeObject].filter(Boolean);
    const records = [];
    let totalSeedEdges = 0;
    for (const mesh of editMeshes) {
      const source = mesh?.userData?.hem;
      if (!source) continue;
      if (source.selectionMode !== 'edge') {
        this.lastError = `${mesh.name || 'A selected mesh'} is not in Edge Select mode. Switch the Edit Mode group to Edge Select before using Loop Cut.`;
        return false;
      }
      const seedEdgeIds = [...source.edgeSelection];
      if (!seedEdgeIds.length) continue;
      totalSeedEdges += seedEdgeIds.length;
      if (totalSeedEdges > 8) {
        this.lastError = 'Loop Cut supports up to eight seed edges across the complete Edit Mode group.';
        return false;
      }
      const sourceReport = source.validateTopology({ allowSafeWarpedQuads: true });
      if (!sourceReport.valid) {
        this.lastError = `${mesh.name || 'A selected mesh'} has topology warnings. Validate and repair safe issues before using Loop Cut.`;
        return false;
      }
      records.push({
        mesh,
        basePositions: source.positions.map(point => [...point]),
        baseFaces: source.faces.map(face => [...face]),
        baseSafeWarpedQuadSignatures: source.getSafeWarpedQuadSignatures(),
        seedEdgeIds
      });
    }

    if (!records.length) {
      this.lastError = 'Select between one and eight seed edges across the Edit Mode mesh group before using Loop Cut.';
      return false;
    }

    const before = await this.document.serialize();
    this.meshRecords = records;
    this.meshes = records.map(record => record.mesh);
    this.mesh = records.find(record => record.mesh === this.document.activeObject)?.mesh || records[0].mesh;
    const activeRecord = records.find(record => record.mesh === this.mesh) || records[0];
    // Keep the original single-mesh inspection fields as aliases; per-mesh
    // immutable records are authoritative for candidate generation.
    this.basePositions = activeRecord.basePositions;
    this.baseFaces = activeRecord.baseFaces;
    this.seedEdgeIds = [...activeRecord.seedEdgeIds];
    this.before = before;

    const canvasRect = this.viewport?.renderer?.domElement?.getBoundingClientRect?.();
    const lastPointer = this.viewport?.lastPointer;
    this.startPointer = lastPointer && canvasRect && lastPointer.x >= canvasRect.left && lastPointer.x <= canvasRect.right &&
      lastPointer.y >= canvasRect.top && lastPointer.y <= canvasRect.bottom
      ? { x: lastPointer.x, y: lastPointer.y } : null;
    this.offset = 0.5;
    this.cuts = 1;
    this.numeric = '';
    this.lastError = '';

    const preview = this.buildPreview(this.offset);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'The selected edges do not define supported quad loops.';
      this.clear();
      return false;
    }
    this.lastResult = preview.result;
    try { this.applyPreview(preview.candidates); }
    catch (error) {
      this.lastError = `The group preview could not be displayed safely: ${error?.message || 'render rebuild failed'}`;
      this.clear();
      return false;
    }
    this.active = true;
    this.status?.(`LOOP CUT${this.meshSummary()}${this.loopSummary()} · ${this.cuts} cut(s)${this.poleSummary()} · wheel or +/- changes count · drag horizontally to slide · Enter apply · Esc cancel`);
    this.onChange?.();
    return true;
  }

  meshSummary(result = this.lastResult) {
    const count = Math.max(1, Number(result?.meshCount) || 1);
    return count > 1 ? ` · ${count} meshes` : '';
  }

  loopSummary(result = this.lastResult) {
    const count = Math.max(1, Number(result?.loopCount) || 1);
    return count > 1 ? ` · ${count} loops` : '';
  }

  poleSummary(result = this.lastResult) {
    const count = Number(result?.extraordinaryPoleContinuations) || 0;
    return count > 0
      ? ` · ${count} extraordinary pole continuation${count === 1 ? '' : 's'}`
      : '';
  }

  offsetsFor(center = this.offset, cuts = this.cuts) {
    return Array.from({ length: cuts }, (_, index) => (index + 1) / (cuts + 1) + (center - 0.5));
  }

  centerLimits(cuts = this.cuts) {
    const first = 1 / (cuts + 1);
    const last = cuts / (cuts + 1);
    return { min: 0.01 - first + 0.5, max: 0.99 - last + 0.5 };
  }

  buildMeshPreview(record, offset, cuts = this.cuts) {
    const hem = new HalfEdgeMesh(record.basePositions, record.baseFaces);
    hem.setSelectionMode('edge');
    hem.edgeSelection = new Set(record.seedEdgeIds);
    const result = hem.cutEdgeLoop({ cuts, offsets: this.offsetsFor(offset, cuts) });
    if (!result?.changed) return { hem, result };

    const report = hem.validateTopology({ allowedSafeWarpedQuadSignatures: record.baseSafeWarpedQuadSignatures });
    if (!report.valid || hem.faces.some((_, faceId) => !hem.triangulateFace(faceId).length)) {
      return { hem, result: { changed: false, reason: 'Loop Cut candidate failed final topology or triangulation validation; the source mesh was not changed.' } };
    }
    return { hem, result: { ...result, mesh: record.mesh, topology: report } };
  }

  buildPreview(offset, cuts = this.cuts) {
    const candidates = [];
    const results = [];
    for (const record of this.meshRecords) {
      const preview = this.buildMeshPreview(record, offset, cuts);
      if (!preview.result?.changed) {
        return {
          candidates: [],
          result: {
            changed: false,
            reason: `${record.mesh?.name || 'Mesh'} rejected the group Loop Cut: ${preview.result?.reason || 'unsupported quad loop.'} No mesh was changed.`
          }
        };
      }
      candidates.push({ mesh: record.mesh, hem: preview.hem });
      results.push(preview.result);
    }

    const sum = key => results.reduce((total, item) => total + (Number(item[key]) || 0), 0);
    return {
      candidates,
      result: {
        changed: true,
        cuts,
        offset,
        offsets: this.offsetsFor(offset, cuts),
        meshCount: candidates.length,
        meshes: candidates.map(item => item.mesh),
        meshResults: results,
        loopCount: sum('loopCount'),
        insertedVertices: sum('insertedVertices'),
        splitFaces: sum('splitFaces'),
        createdFaces: sum('createdFaces'),
        createdCutEdges: sum('createdCutEdges'),
        selectedCutEdges: sum('selectedCutEdges'),
        extraordinaryPoleContinuations: sum('extraordinaryPoleContinuations'),
        topology: { valid: true, meshCount: candidates.length }
      }
    };
  }

  applyPreview(candidates) {
    if (!Array.isArray(candidates) || !candidates.length) return false;
    const previous = candidates.map(({ mesh }) => ({ mesh, hem: mesh?.userData?.hem }));
    const applied = [];
    try {
      for (const candidate of candidates) {
        // Record the current participant before rebuilding so a renderer throw
        // cannot leave its candidate topology installed.
        applied.push(candidate.mesh);
        candidate.mesh.userData.hem = candidate.hem;
        this.document.updateMesh(candidate.mesh);
      }
      return true;
    } catch (error) {
      for (const item of previous) item.mesh.userData.hem = item.hem;
      for (const mesh of applied) {
        try { this.document.updateMesh(mesh); } catch { /* Keep original topology if render restoration also fails. */ }
      }
      throw error;
    }
  }

  setOffset(value) {
    if (!this.active || !Number.isFinite(value)) return false;
    const limits = this.centerLimits();
    const next = clamp(value, limits.min, limits.max);
    const preview = this.buildPreview(next);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This cut position is not supported.';
      this.status?.(`Loop Cut position rejected · ${this.lastError}`);
      return false;
    }
    try { this.applyPreview(preview.candidates); }
    catch (error) {
      this.lastError = `The group preview was rolled back: ${error?.message || 'render rebuild failed'}`;
      this.status?.(`Loop Cut preview rejected · ${this.lastError}`);
      return false;
    }
    this.offset = next;
    if (Math.abs(next - value) > 1e-8 && this.numeric) this.numeric = next.toFixed(2);
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(`Loop Cut${this.meshSummary()}${this.loopSummary()} · ${this.cuts} cut(s)${this.poleSummary()} · slide ${this.offset.toFixed(2)} · Enter apply / Esc cancel`);
    this.onChange?.();
    return true;
  }

  setCutCount(value) {
    if (!this.active || !Number.isInteger(value) || value < 1 || value > 8 || value === this.cuts) return false;
    const previous = this.cuts;
    const limits = this.centerLimits(value);
    const nextOffset = clamp(this.offset, limits.min, limits.max);
    const preview = this.buildPreview(nextOffset, value);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This cut count is not supported.';
      this.status?.(`Loop Cut count rejected · ${this.lastError}`);
      return false;
    }
    try { this.applyPreview(preview.candidates); }
    catch (error) {
      this.lastError = `The group preview was rolled back: ${error?.message || 'render rebuild failed'}`;
      this.status?.(`Loop Cut count rejected · ${this.lastError}`);
      return false;
    }
    this.cuts = value;
    this.offset = nextOffset;
    this.numeric = '';
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(`Loop Cut${this.meshSummary()}${this.loopSummary()} · ${this.cuts} cut(s)${this.poleSummary()} · drag to slide · Enter apply / Esc cancel`);
    this.onChange?.();
    return true;
  }

  adjustCuts(delta) {
    if (!this.active || !Number.isFinite(delta)) return false;
    return this.setCutCount(clamp(this.cuts + Math.sign(delta), 1, 8));
  }

  pointerMove(point, fine = false) {
    if (!this.active || !point) return;
    this.numeric = '';
    if (!this.startPointer) { this.startPointer = { x: Number(point.x) || 0, y: Number(point.y) || 0 }; return; }
    const rect = this.viewport?.renderer?.domElement?.getBoundingClientRect?.();
    const width = Math.max(1, rect?.width || 1);
    const delta = (Number(point.x) - this.startPointer.x) / width;
    this.setOffset(0.5 + delta * (fine ? 0.12 : 1));
  }

  nudge(direction, fine = false) {
    if (!this.active) return false;
    this.numeric = '';
    return this.setOffset(this.offset + Math.sign(direction) * (fine ? 0.001 : 0.01));
  }

  appendNumeric(value) {
    if (!this.active) return false;
    if (value === 'backspace') this.numeric = this.numeric.slice(0, -1);
    else if (value === '.' && !this.numeric.includes('.')) this.numeric += '.';
    else if (/^\d$/.test(value)) this.numeric += value;
    else return false;
    if (!this.numeric || this.numeric === '.') return true;
    const parsed = Number(this.numeric);
    if (parsed > 0 && parsed < 1) return this.setOffset(parsed);
    this.status?.('Loop Cut offset must be greater than 0 and less than 1.');
    this.onChange?.();
    return false;
  }

  async confirm() {
    if (!this.active) return false;
    const after = await this.document.serialize();
    const names = this.meshes.map(mesh => String(mesh.name || '').trim()).filter(Boolean);
    const targetLabel = names.length > 1 ? `${this.meshes.length} meshes` : names[0] || null;
    await this.undoManager?.record(targetLabel ? `Loop Cut · ${targetLabel}` : 'Loop Cut', this.before, after);
    const result = this.lastResult ? { ...this.lastResult, offset: this.offset, cuts: this.cuts } : null;
    const loopSummary = this.loopSummary(result);
    const poleSummary = this.poleSummary(result);
    this.clear();
    this.status?.(`Loop Cut applied${loopSummary}${poleSummary}`);
    this.onChange?.();
    return result;
  }

  async cancel() {
    if (!this.active) return false;
    await this.document.restore(this.before);
    this.clear();
    this.status?.('Loop Cut cancelled');
    this.onChange?.();
    return true;
  }

  clear() {
    this.active = false;
    this.offset = 0.5;
    this.cuts = 1;
    this.numeric = '';
    this.lastResult = null;
    this.mesh = null;
    this.meshes = [];
    this.meshRecords = [];
    this.before = null;
    this.basePositions = [];
    this.baseFaces = [];
    this.seedEdgeIds = [];
    this.startPointer = null;
  }
}
