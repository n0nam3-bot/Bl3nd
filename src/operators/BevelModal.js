import { HalfEdgeMesh } from '../core/HalfEdgeMesh.js';
import { analyzeSelectedFaceRegions } from '../core/SelectedFaceRegions.js';
import { bevelSelectedVerticesSegmented } from './VertexBevelSegments.js';

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

/**
 * Interactive, transactional preview for supported vertex/edge Bevel,
 * connected and multi-region planar Face Bevel, Continuous Surface and
 * per-face Face Bevel.
 * Every update is rebuilt from immutable
 * source topology; cancel restores the full snapshot and confirm records one
 * undo transaction.
 */
export class BevelModal {
  constructor({ document, undoManager, viewport, status, onChange }) {
    this.document = document;
    this.undoManager = undoManager;
    this.viewport = viewport;
    this.status = status;
    this.onChange = onChange;
    this.active = false;
    this.mode = 'edge';
    this.amount = 0.25;
    this.heightAmount = 0.25;
    this.activeDimension = 'width';
    this.faceBevelMode = 'region';
    this.continuousCurvedRegionCandidate = false;
    this.planarRegionCandidate = false;
    this.multiRegionCandidate = false;
    this.faceSettings = new Map();
    this.activeFaceIndex = 0;
    this.seedVertexIds = [];
    this.segments = 1;
    this.profile = 0.5;
    this.numeric = '';
    this.lastResult = null;
    this.lastError = '';
    this.meshes = [];
    this.meshRecords = [];
  }

  profileSafetyNote() {
    return ['edge', 'vertex'].includes(this.mode) && this.segments > 1 && this.lastResult?.profileScale < 1
      ? ' · high-valence profile limited to 25%' : '';
  }

  chainSummary() {
    if (this.mode !== 'edge') return '';
    const chains = Number(this.lastResult?.chainCount) || 0;
    const pairs = Number(this.lastResult?.miterPairCount) || 0;
    const singles = Number(this.lastResult?.singleEdgeCount) || 0;
    const parts = [];
    if (chains > 1 && pairs === 0 && singles === 0) parts.push(`${chains} independent chains`);
    else if (chains > 0) parts.push(chains === 1 ? '1 chain' : `${chains} chains`);
    if (pairs > 0) parts.push(pairs === 1 ? '1 miter pair' : `${pairs} miter pairs`);
    if (singles > 0) parts.push(`${singles} single edge${singles === 1 ? '' : 's'}`);
    return parts.length ? ` · ${parts.join(' + ')}` : '';
  }

  previewStatus() {
    if (this.mode === 'face-region') return this.faceStatusText();
    if (this.mode === 'vertex') {
      return `Vertex Bevel${this.meshSummary()} · ${this.lastResult?.bevelCount || this.seedVertexIds.length} corner(s) · fan valence ${this.lastResult?.maxFanValence || '—'} · ${this.segments} segment(s) · profile ${this.profile.toFixed(2)}${this.profileSafetyNote()} · amount ${this.amount.toFixed(2)} · width ${this.lastResult?.width?.toFixed(3) || '—'} · Enter apply / Esc cancel`;
    }
    return `Bevel${this.meshSummary()}${this.chainSummary()} · ${this.segments} segment(s) · profile ${this.profile.toFixed(2)}${this.profileSafetyNote()} · amount ${this.amount.toFixed(2)} · width ${this.lastResult?.width?.toFixed(3) || '—'} · Enter apply / Esc cancel`;
  }

  async begin() {
    if (this.active) return false;
    if (this.document.mode !== 'edit') { this.lastError = 'Bevel is available in Edit Mode.'; return false; }

    const activeMesh = this.document.activeObject;
    const activeSource = activeMesh?.userData?.hem;
    const selectionMode = this.document.selectionMode || activeSource?.selectionMode;
    if (!activeSource || !['face', 'edge', 'vertex'].includes(selectionMode)) {
      this.lastError = 'Select a mesh and supported components before using Bevel.';
      return false;
    }

    const editMeshes = this.document.getEditModeMeshes?.() || [activeMesh].filter(Boolean);
    const records = [];
    let totalSeeds = 0;
    for (const mesh of editMeshes) {
      const source = mesh?.userData?.hem;
      if (!source) continue;
      if (source.selectionMode !== selectionMode) {
        this.lastError = `${mesh.name || 'A selected mesh'} is not in ${selectionMode} select mode. Switch the Edit Mode group to one selection mode before using Bevel.`;
        return false;
      }
      const seedEdgeIds = selectionMode === 'edge' ? [...source.edgeSelection].sort((a, b) => a - b) : [];
      const seedVertexIds = selectionMode === 'vertex' ? [...source.vertexSelection].sort((a, b) => a - b) : [];
      const seedFaceIds = selectionMode === 'face' ? [...source.faceSelection].sort((a, b) => a - b) : [];
      const seedCount = seedEdgeIds.length || seedVertexIds.length || seedFaceIds.length;
      if (!seedCount) continue;
      if (selectionMode !== 'face') {
        totalSeeds += seedCount;
        if (totalSeeds > 8) {
          this.lastError = `Bevel supports up to eight selected ${selectionMode} seeds across the complete Edit Mode group.`;
          return false;
        }
      }

      let faceBevelMode = 'region';
      let continuousCurvedRegionCandidate = false;
      let planarRegionCandidate = false;
      let multiRegionCandidate = false;
      if (selectionMode === 'face' && seedFaceIds.length > 1) {
        const analysis = source.analyzeFaceRegion(seedFaceIds);
        const separateRegions = analyzeSelectedFaceRegions(source, seedFaceIds);
        multiRegionCandidate = Boolean(separateRegions.valid && separateRegions.regions.length > 1);
        planarRegionCandidate = Boolean(separateRegions.valid && separateRegions.regions.length === 1 && analysis.connected);
        if (multiRegionCandidate) faceBevelMode = 'multi-region';
        else if (analysis.valid && analysis.connected && !analysis.planar && analysis.loopCount === 1) {
          faceBevelMode = 'curved-region';
          continuousCurvedRegionCandidate = true;
        } else if (analysis.valid && (!analysis.connected || !analysis.planar || analysis.loopCount !== 1)) {
          faceBevelMode = 'individual';
        }
      }

      const topology = source.validateTopology({ allowSafeWarpedQuads: true });
      if (!topology.valid) {
        this.lastError = `${mesh.name || 'A selected mesh'} has invalid topology. Validate and repair safe issues before using Bevel.`;
        return false;
      }
      records.push({
        mesh,
        mode: selectionMode === 'face' ? 'face-region' : selectionMode,
        basePositions: source.positions.map(point => [...point]),
        baseFaces: source.faces.map(face => [...face]),
        baseSafeWarpedQuadSignatures: source.getSafeWarpedQuadSignatures(),
        seedEdgeIds,
        seedVertexIds,
        seedFaceIds,
        faceBevelMode,
        continuousCurvedRegionCandidate,
        planarRegionCandidate,
        multiRegionCandidate
      });
    }

    if (!records.length) {
      this.lastError = `Select one to eight ${selectionMode} components across the Edit Mode mesh group before using Bevel.`;
      return false;
    }

    this.meshRecords = records;
    this.meshes = records.map(record => record.mesh);
    const primary = records.find(record => record.mesh === activeMesh) || records[0];
    this.mesh = primary.mesh;
    this.mode = primary.mode;
    this.baseSafeWarpedQuadSignatures = primary.baseSafeWarpedQuadSignatures;
    this.basePositions = primary.basePositions;
    this.baseFaces = primary.baseFaces;
    this.seedEdgeIds = [...primary.seedEdgeIds];
    this.seedVertexIds = [...primary.seedVertexIds];
    this.seedFaceIds = [...primary.seedFaceIds];
    this.continuousCurvedRegionCandidate = primary.continuousCurvedRegionCandidate;
    this.planarRegionCandidate = primary.planarRegionCandidate;
    this.multiRegionCandidate = primary.multiRegionCandidate;
    this.faceBevelMode = records.length > 1 && this.mode === 'face-region' ? 'multi-mesh' : primary.faceBevelMode;

    this.before = await this.document.serialize();
    const rect = this.viewport?.renderer?.domElement?.getBoundingClientRect?.();
    const pointer = this.viewport?.lastPointer;
    this.startPointer = pointer && rect && pointer.x >= rect.left && pointer.x <= rect.right && pointer.y >= rect.top && pointer.y <= rect.bottom
      ? { x: pointer.x, y: pointer.y } : null;
    this.startAmount = 0.25;
    this.amount = this.startAmount;
    this.heightAmount = this.startAmount;
    this.activeDimension = 'width';
    this.segments = 1;
    this.profile = 0.5;
    this.numeric = '';
    this.lastError = '';
    this.faceSettings = new Map(this.seedFaceIds.map(faceId => [faceId, {
      amount: this.amount, heightAmount: this.heightAmount, segments: this.segments, profile: this.profile
    }]));

    let preview = this.buildPreview(this.amount, this.segments, this.profile, this.heightAmount);
    if (!preview.result?.changed && this.mode === 'face-region') {
      if (records.length > 1) {
        let changedMode = false;
        for (const record of records) {
          if (['curved-region', 'multi-region'].includes(record.faceBevelMode)) {
            record.faceBevelMode = 'individual';
            changedMode = true;
          }
        }
        if (changedMode) preview = this.buildPreview(this.amount, this.segments, this.profile, this.heightAmount);
      } else if (['curved-region', 'multi-region'].includes(this.faceBevelMode)) {
        this.faceBevelMode = 'individual';
        primary.faceBevelMode = 'individual';
        this.continuousCurvedRegionCandidate = false;
        preview = this.buildPreview(this.amount, this.segments, this.profile, this.heightAmount);
      }
    }
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This bevel selection is not supported.';
      this.clear();
      return false;
    }
    this.lastResult = preview.result;
    if (!this.applyBuiltPreview(preview)) {
      this.lastError = this.lastError || 'The group preview could not be displayed safely.';
      this.clear();
      return false;
    }
    this.active = true;
    this.status?.(this.mode === 'face-region'
      ? this.faceStatusText()
      : this.mode === 'vertex'
        ? `VERTEX BEVEL${this.meshSummary()} · ${this.lastResult?.bevelCount || this.seedVertexIds.length} corner(s) · fan valence ${this.lastResult?.maxFanValence || '—'} · ${this.segments} segment(s) · profile ${this.profile.toFixed(2)}${this.profileSafetyNote()} · amount ${this.amount.toFixed(2)} · width ${this.lastResult?.width?.toFixed(3) || '—'} · Enter apply / Esc cancel`
        : `BEVEL${this.meshSummary()}${this.chainSummary()} · ${this.segments} segment(s) · profile ${this.profile.toFixed(2)}${this.profileSafetyNote()} · amount ${this.amount.toFixed(2)} · drag width · +/- segments · [ ] profile · type amount · Enter apply · Esc cancel`);
    this.onChange?.();
    return true;
  }

  currentFaceSettings() {
    const faceId = this.seedFaceIds?.[this.activeFaceIndex];
    return this.faceSettings?.get(faceId) || {
      amount: this.amount, heightAmount: this.heightAmount, segments: this.segments, profile: this.profile
    };
  }

  syncActiveFaceSettings() {
    if (this.mode !== 'face-region' || this.faceBevelMode !== 'individual') return;
    const settings = this.currentFaceSettings();
    this.amount = settings.amount;
    this.heightAmount = settings.heightAmount;
    this.segments = settings.segments;
    this.profile = settings.profile;
  }

  cloneFaceSettings() {
    return new Map([...this.faceSettings.entries()].map(([faceId, settings]) => [faceId, { ...settings }]));
  }

  faceStatusText() {
    const result = this.lastResult || {};
    const individual = this.faceBevelMode === 'individual';
    const grouped = this.meshes.length > 1;
    const curved = this.faceBevelMode === 'curved-region';
    const activeFaceId = individual ? this.seedFaceIds[this.activeFaceIndex] : null;
    const activeResult = individual ? result.perFace?.find(item => item.faceId === activeFaceId) : result;
    const multiRegion = this.faceBevelMode === 'multi-region';
    const target = grouped ? `MULTI-MESH · ${this.meshes.length} objects`
      : individual ? `INDIVIDUAL · FACE ${this.activeFaceIndex + 1}/${this.seedFaceIds.length}`
        : curved ? 'CONTINUOUS SURFACE' : multiRegion ? `MULTI-REGION · ${result.regionCount || 0} islands` : 'CONNECTED REGION';
    const modeHint = !grouped && this.seedFaceIds.length > 1 ? ' · I toggles mode' : '';
    const faceHint = individual ? ' · PageUp/PageDown changes face' : '';
    return `FACE BEVEL · ${target} · ${result.reflexCorners || 0} reflex · ${this.segments} segment(s) · profile ${this.profile.toFixed(2)} · width ${Number(activeResult?.width || 0).toFixed(3)} · height ${Number(activeResult?.height || 0).toFixed(3)} · H switches width/height${modeHint}${faceHint} · Enter apply / Esc cancel`;
  }

  buildPreview(amount = this.amount, segments = this.segments, profile = this.profile, heightAmount = this.heightAmount,
    faceSettings = this.faceSettings, faceBevelMode = this.faceBevelMode) {
    if (this.meshRecords.length > 1) return this.buildGroupPreview(amount, segments, profile, heightAmount);
    return this.buildSinglePreview(amount, segments, profile, heightAmount, faceSettings, faceBevelMode);
  }

  buildSinglePreview(amount = this.amount, segments = this.segments, profile = this.profile, heightAmount = this.heightAmount,
    faceSettings = this.faceSettings, faceBevelMode = this.faceBevelMode) {
    const hem = new HalfEdgeMesh(this.basePositions, this.baseFaces);
    if (this.mode === 'vertex') {
      hem.setSelectionMode('vertex');
      hem.vertexSelection = new Set(this.seedVertexIds);
      const result = bevelSelectedVerticesSegmented(hem, { amount, segments, profile });
      return { hem, result };
    }
    if (this.mode === 'face-region') {
      hem.setSelectionMode('face');
      hem.faceSelection = new Set(this.seedFaceIds);
      const result = faceBevelMode === 'individual'
        ? hem.bevelSelectedFacesIndividually({ faceSettings })
        : faceBevelMode === 'curved-region'
          ? hem.bevelSelectedCurvedFaceRegion({ amount, heightAmount, segments, profile })
          : faceBevelMode === 'multi-region'
            ? this.bevelSelectedFaceRegions(hem, { amount, heightAmount, segments, profile })
            : hem.bevelSelectedFaceRegion({ amount, heightAmount, segments, profile });
      return { hem, result };
    }
    hem.setSelectionMode('edge');
    hem.edgeSelection = new Set(this.seedEdgeIds);
    const result = hem.bevelSelectedEdges({ amount, segments, profile });
    return { hem, result };
  }


  buildGroupPreview(amount = this.amount, segments = this.segments, profile = this.profile, heightAmount = this.heightAmount) {
    const contextKeys = [
      'mesh', 'mode', 'basePositions', 'baseFaces', 'baseSafeWarpedQuadSignatures',
      'seedEdgeIds', 'seedVertexIds', 'seedFaceIds', 'faceBevelMode', 'faceSettings',
      'continuousCurvedRegionCandidate', 'planarRegionCandidate', 'multiRegionCandidate'
    ];
    const original = Object.fromEntries(contextKeys.map(key => [key, this[key]]));
    const candidates = [];
    const results = [];
    for (const record of this.meshRecords) {
      Object.assign(this, {
        mesh: record.mesh,
        mode: record.mode,
        basePositions: record.basePositions,
        baseFaces: record.baseFaces,
        baseSafeWarpedQuadSignatures: record.baseSafeWarpedQuadSignatures,
        seedEdgeIds: record.seedEdgeIds,
        seedVertexIds: record.seedVertexIds,
        seedFaceIds: record.seedFaceIds,
        faceBevelMode: record.faceBevelMode,
        faceSettings: new Map(record.seedFaceIds.map(faceId => [faceId, {
          amount, heightAmount, segments, profile
        }])),
        continuousCurvedRegionCandidate: record.continuousCurvedRegionCandidate,
        planarRegionCandidate: record.planarRegionCandidate,
        multiRegionCandidate: record.multiRegionCandidate
      });

      let preview;
      let previewError = null;
      try {
        preview = this.buildSinglePreview(amount, segments, profile, heightAmount, this.faceSettings, record.faceBevelMode);
      } catch (error) {
        previewError = error;
      } finally {
        Object.assign(this, original);
      }
      if (previewError || !preview?.result?.changed) {
        return {
          candidates: [],
          result: {
            changed: false,
            reason: `${record.mesh?.name || 'Mesh'} rejected the group Bevel: ${previewError?.message || preview?.result?.reason || 'unsupported geometry.'} No mesh was changed.`
          }
        };
      }

      const topology = preview.hem.validateTopology({ allowedSafeWarpedQuadSignatures: record.baseSafeWarpedQuadSignatures });
      if (!topology.valid || preview.hem.faces.some((_, faceId) => !preview.hem.triangulateFace(faceId).length)) {
        return {
          candidates: [],
          result: {
            changed: false,
            reason: `${record.mesh?.name || 'Mesh'} rejected the group Bevel because its candidate failed topology or triangulation validation. No mesh was changed.`
          }
        };
      }
      candidates.push({ mesh: record.mesh, hem: preview.hem });
      results.push({ ...preview.result, mesh: record.mesh, topology });
    }

    const sum = key => results.reduce((total, item) => total + (Number(item[key]) || 0), 0);
    const average = key => results.reduce((total, item) => total + (Number(item[key]) || 0), 0) / Math.max(1, results.length);
    const maximum = key => Math.max(0, ...results.map(item => Number(item[key]) || 0));
    const minimum = key => Math.min(1, ...results.map(item => Number.isFinite(Number(item[key])) ? Number(item[key]) : 1));
    const face = this.mode === 'face-region';
    return {
      candidates,
      result: {
        changed: true,
        operation: face ? 'face-multi-mesh' : this.mode === 'vertex' ? 'vertex-multi-mesh' : 'edge-multi-mesh',
        meshCount: candidates.length,
        meshes: candidates.map(item => item.mesh),
        meshResults: results,
        amount,
        heightAmount,
        segments,
        profile,
        width: average('width'),
        height: average('height'),
        bevelCount: sum('bevelCount'),
        chainCount: sum('chainCount'),
        miterPairCount: sum('miterPairCount'),
        singleEdgeCount: sum('singleEdgeCount'),
        insertedVertices: sum('insertedVertices'),
        createdFaces: sum('createdFaces'),
        selectedFaces: sum('selectedFaces'),
        boundaryEdges: sum('boundaryEdges'),
        reflexCorners: sum('reflexCorners'),
        regionCount: sum('regionCount'),
        maxFanValence: maximum('maxFanValence'),
        profileScale: minimum('profileScale'),
        topology: { valid: true, meshCount: candidates.length }
      }
    };
  }

  meshSummary(result = this.lastResult) {
    const count = Math.max(1, Number(result?.meshCount) || this.meshes.length || 1);
    return count > 1 ? ` · ${count} meshes` : '';
  }

  applyBuiltPreview(preview) {
    try {
      if (Array.isArray(preview?.candidates)) return this.applyPreview(preview.candidates);
      return this.applyPreview(preview?.hem);
    } catch (error) {
      this.lastError = `The Bevel preview was rolled back: ${error?.message || 'render rebuild failed'}`;
      this.status?.(this.lastError);
      return false;
    }
  }

  bevelSelectedFaceRegions(hem, options) {
    const fail = reason => ({ changed: false, reason });
    const partition = analyzeSelectedFaceRegions(hem, this.seedFaceIds);
    if (!partition.valid || partition.regions.length < 2) {
      return fail(partition.reason || 'Multi-region Face Bevel requires at least two separate planar regions.');
    }

    const perRegion = [];
    for (const region of partition.regions) {
      hem.setSelectionMode('face');
      hem.clearSelection();
      hem.faceSelection = new Set(region.faceIds);
      const result = hem.bevelSelectedFaceRegion(options);
      if (!result.changed) {
        return fail(`Face Bevel region ${perRegion.length + 1} was rejected: ${result.reason || 'unsupported geometry.'}`);
      }
      perRegion.push(result);
    }

    const topology = hem.validateTopology({ allowedSafeWarpedQuadSignatures: this.baseSafeWarpedQuadSignatures });
    if (!topology.valid) return fail('Combined multi-region Face Bevel failed final topology validation; the source mesh was not changed.');
    hem.setSelectionMode('face');
    hem.clearSelection();
    hem.faceSelection = new Set(this.seedFaceIds);
    const total = key => perRegion.reduce((sum, item) => sum + (Number(item[key]) || 0), 0);
    const average = key => total(key) / perRegion.length;
    return {
      changed: true,
      operation: 'face-multi-region',
      regionCount: perRegion.length,
      selectedFaces: total('selectedFaces'),
      width: average('width'),
      height: average('height'),
      boundaryEdges: total('boundaryEdges'),
      insertedVertices: total('insertedVertices'),
      createdFaces: total('createdFaces'),
      reflexCorners: total('reflexCorners'),
      perRegion,
      topology
    };
  }

  setFaceBevelMode(mode) {
    if (!this.active || this.mode !== 'face-region' || !['region', 'individual', 'curved-region', 'multi-region'].includes(mode)) return false;
    if (this.meshes.length > 1) {
      this.lastError = 'Multi-object Face Bevel uses one shared setting set; switch to one selected mesh to change per-face modes.';
      this.status?.(this.lastError);
      return false;
    }
    if (mode === this.faceBevelMode) return true;
    if (mode === 'individual' && this.seedFaceIds.length < 2) {
      this.lastError = 'Select at least two faces to use Individual Faces mode.';
      this.status?.(this.lastError);
      return false;
    }

    let nextSettings = this.cloneFaceSettings();
    let nextAmount = this.amount, nextHeight = this.heightAmount;
    let nextSegments = this.segments, nextProfile = this.profile;
    if (mode === 'individual') {
      nextSettings = new Map(this.seedFaceIds.map(faceId => [faceId, {
        amount: this.amount, heightAmount: this.heightAmount, segments: this.segments, profile: this.profile
      }]));
    } else {
      const active = this.currentFaceSettings();
      const values = this.seedFaceIds.map(faceId => nextSettings.get(faceId)).filter(Boolean);
      const first = values[0] || active;
      const same = values.every(item => item.amount === first.amount && item.heightAmount === first.heightAmount &&
        item.segments === first.segments && item.profile === first.profile);
      if (!same) {
        this.lastError = 'Match the selected faces settings before switching back to a shared surface operation.';
        this.status?.(this.lastError);
        return false;
      }
      nextAmount = first.amount;
      nextHeight = first.heightAmount;
      nextSegments = first.segments;
      nextProfile = first.profile;
    }

    const preview = this.buildPreview(nextAmount, nextSegments, nextProfile, nextHeight, nextSettings, mode);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || `Unable to use ${mode} Face Bevel mode.`;
      this.status?.(this.lastError);
      return false;
    }
    if (!this.applyBuiltPreview(preview)) return false;
    const hadContinuousCurvedCandidate = this.continuousCurvedRegionCandidate;
    const hadPlanarRegionCandidate = this.planarRegionCandidate;
    this.faceBevelMode = mode;
    // These flags describe which shared alternatives were validated for the
    // original selection, not merely the currently active preview mode. Keep
    // them while visiting Individual Faces so the owner can switch back later.
    this.continuousCurvedRegionCandidate = mode === 'curved-region' ||
      (mode === 'individual' && hadContinuousCurvedCandidate);
    this.planarRegionCandidate = mode === 'region' ||
      (mode === 'individual' && hadPlanarRegionCandidate);
    this.faceSettings = nextSettings;
    this.amount = nextAmount;
    this.heightAmount = nextHeight;
    this.segments = nextSegments;
    this.profile = nextProfile;
    this.activeFaceIndex = 0;
    this.syncActiveFaceSettings();
    this.lastResult = preview.result;
    this.lastError = '';
    this.numeric = '';
    this.startPointer = null;
    this.status?.(this.faceStatusText());
    this.onChange?.();
    return true;
  }

  hasContinuousCurvedRegionCandidate() {
    return this.mode === 'face-region' && this.continuousCurvedRegionCandidate;
  }

  hasPlanarRegionCandidate() {
    return this.mode === 'face-region' && this.planarRegionCandidate;
  }

  hasMultiRegionCandidate() {
    return this.mode === 'face-region' && this.multiRegionCandidate;
  }

  toggleFaceBevelMode() {
    if (this.faceBevelMode === 'individual') {
      if (this.hasContinuousCurvedRegionCandidate()) return this.setFaceBevelMode('curved-region');
      if (this.hasMultiRegionCandidate()) return this.setFaceBevelMode('multi-region');
      if (this.hasPlanarRegionCandidate()) return this.setFaceBevelMode('region');
      this.lastError = 'This curved selection did not pass Continuous Surface validation. Individual Faces is the supported safe mode.';
      this.status?.(this.lastError);
      return false;
    }
    return this.setFaceBevelMode('individual');
  }

  selectFaceTarget(delta) {
    if (!this.active || this.mode !== 'face-region' || this.faceBevelMode !== 'individual' || !this.seedFaceIds.length) return false;
    const count = this.seedFaceIds.length;
    this.activeFaceIndex = (this.activeFaceIndex + Math.sign(delta) + count) % count;
    this.syncActiveFaceSettings();
    this.numeric = '';
    this.startPointer = null;
    this.onChange?.();
    this.status?.(this.faceStatusText());
    return true;
  }

  applyPreview(target) {
    const candidates = Array.isArray(target)
      ? target
      : target ? [{ mesh: this.mesh, hem: target }] : [];
    if (!candidates.length) return false;
    const previous = candidates.map(({ mesh }) => ({ mesh, hem: mesh?.userData?.hem }));
    const applied = [];
    try {
      for (const candidate of candidates) {
        applied.push(candidate.mesh);
        candidate.mesh.userData.hem = candidate.hem;
        this.document.updateMesh(candidate.mesh);
      }
      return true;
    } catch (error) {
      for (const item of previous) item.mesh.userData.hem = item.hem;
      for (const mesh of applied) {
        try { this.document.updateMesh(mesh); } catch { /* Keep the original HEM if render restoration also fails. */ }
      }
      throw error;
    }
  }

  setAmount(value, { preserveNumeric = false } = {}) {
    if (!this.active || !Number.isFinite(value)) return false;
    const next = clamp(value, 0.01, 0.95);
    const faceSettings = this.faceBevelMode === 'individual' ? this.cloneFaceSettings() : this.faceSettings;
    if (this.mode === 'face-region' && this.faceBevelMode === 'individual') {
      faceSettings.get(this.seedFaceIds[this.activeFaceIndex]).amount = next;
    }
    const preview = this.buildPreview(next, this.segments, this.profile, this.heightAmount, faceSettings);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This bevel amount is not supported.';
      this.status?.(`Bevel amount rejected · ${this.lastError}`);
      return false;
    }
    if (!this.applyBuiltPreview(preview)) return false;
    this.amount = next;
    if (this.faceBevelMode === 'individual') this.faceSettings = faceSettings;
    if (!preserveNumeric) this.numeric = '';
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(this.previewStatus());
    this.onChange?.();
    return true;
  }

  setHeightAmount(value, { preserveNumeric = false } = {}) {
    if (!this.active || this.mode !== 'face-region' || !Number.isFinite(value)) return false;
    const next = clamp(value, 0.01, 0.95);
    const faceSettings = this.faceBevelMode === 'individual' ? this.cloneFaceSettings() : this.faceSettings;
    if (this.faceBevelMode === 'individual') faceSettings.get(this.seedFaceIds[this.activeFaceIndex]).heightAmount = next;
    const preview = this.buildPreview(this.amount, this.segments, this.profile, next, faceSettings);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This bevel height is not supported.';
      this.status?.(`Face Bevel height rejected · ${this.lastError}`);
      return false;
    }
    if (!this.applyBuiltPreview(preview)) return false;
    this.heightAmount = next;
    if (this.faceBevelMode === 'individual') this.faceSettings = faceSettings;
    if (!preserveNumeric) this.numeric = '';
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(this.faceStatusText());
    this.onChange?.();
    return true;
  }

  setActiveDimension(dimension) {
    if (!this.active || this.mode !== 'face-region' || !['width', 'height'].includes(dimension)) return false;
    if (this.activeDimension === dimension) return true;
    this.activeDimension = dimension;
    this.numeric = '';
    // Start a fresh pointer anchor when the drag target changes.
    this.startPointer = null;
    this.onChange?.();
    this.status?.(this.faceStatusText());
    return true;
  }

  toggleActiveDimension() {
    return this.setActiveDimension(this.activeDimension === 'width' ? 'height' : 'width');
  }

  setSegments(value) {
    if (!this.active || !Number.isFinite(value)) return false;
    const next = Math.round(clamp(value, 1, 8));
    const faceSettings = this.faceBevelMode === 'individual' ? this.cloneFaceSettings() : this.faceSettings;
    if (this.faceBevelMode === 'individual') faceSettings.get(this.seedFaceIds[this.activeFaceIndex]).segments = next;
    const preview = this.buildPreview(this.amount, next, this.profile, this.heightAmount, faceSettings);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This segment count is not supported.';
      this.status?.(`Bevel segments rejected · ${this.lastError}`);
      return false;
    }
    if (!this.applyBuiltPreview(preview)) return false;
    this.segments = next;
    if (this.faceBevelMode === 'individual') this.faceSettings = faceSettings;
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(this.previewStatus());
    this.onChange?.();
    return true;
  }

  changeSegments(delta) {
    if (!this.active || !Number.isFinite(delta)) return false;
    return this.setSegments(this.segments + Math.sign(delta));
  }

  setProfile(value) {
    if (!this.active || !Number.isFinite(value)) return false;
    const next = Math.round(clamp(value, 0, 1) * 100) / 100;
    const faceSettings = this.faceBevelMode === 'individual' ? this.cloneFaceSettings() : this.faceSettings;
    if (this.faceBevelMode === 'individual') faceSettings.get(this.seedFaceIds[this.activeFaceIndex]).profile = next;
    const preview = this.buildPreview(this.amount, this.segments, next, this.heightAmount, faceSettings);
    if (!preview.result?.changed) {
      this.lastError = preview.result?.reason || 'This profile is not supported.';
      this.status?.(`Bevel profile rejected · ${this.lastError}`);
      return false;
    }
    if (!this.applyBuiltPreview(preview)) return false;
    this.profile = next;
    if (this.faceBevelMode === 'individual') this.faceSettings = faceSettings;
    this.lastResult = preview.result;
    this.lastError = '';
    this.status?.(this.previewStatus());
    this.onChange?.();
    return true;
  }

  changeProfile(delta, fine = false) {
    if (!this.active || !Number.isFinite(delta)) return false;
    return this.setProfile(this.profile + Math.sign(delta) * (fine ? 0.01 : 0.05));
  }

  pointerMove(point, fine = false) {
    if (!this.active || !point) return;
    if (!this.startPointer) {
      this.startPointer = { x: Number(point.x) || 0, y: Number(point.y) || 0 };
      this.startAmount = this.mode === 'face-region' && this.activeDimension === 'height'
        ? this.heightAmount : this.amount;
      return;
    }
    const rect = this.viewport?.renderer?.domElement?.getBoundingClientRect?.();
    const width = Math.max(1, rect?.width || 1);
    const delta = (Number(point.x) - this.startPointer.x) / width;
    const next = this.startAmount + delta * (fine ? 0.12 : 0.8);
    if (this.mode === 'face-region' && this.activeDimension === 'height') this.setHeightAmount(next);
    else this.setAmount(next);
  }

  nudge(direction, fine = false) {
    if (!this.active) return false;
    if (this.mode === 'face-region' && this.activeDimension === 'height') {
      return this.setHeightAmount(this.heightAmount + Math.sign(direction) * (fine ? 0.001 : 0.01));
    }
    return this.setAmount(this.amount + Math.sign(direction) * (fine ? 0.001 : 0.01));
  }

  appendNumeric(value) {
    if (!this.active) return false;
    if (value === 'backspace') this.numeric = this.numeric.slice(0, -1);
    else if (value === '.' && !this.numeric.includes('.')) this.numeric += '.';
    else if (/^\d$/.test(value)) this.numeric += value;
    else return false;
    if (!this.numeric || this.numeric === '.') return true;
    const parsed = Number(this.numeric);
    if (parsed >= 0.01 && parsed <= 0.95) {
      return this.mode === 'face-region' && this.activeDimension === 'height'
        ? this.setHeightAmount(parsed, { preserveNumeric: true })
        : this.setAmount(parsed, { preserveNumeric: true });
    }
    if (parsed > 0.95 || (parsed > 0 && parsed < 0.01)) {
      this.numeric = (this.mode === 'face-region' && this.activeDimension === 'height' ? this.heightAmount : this.amount).toFixed(2);
    }
    this.lastError = this.mode === 'face-region' && this.activeDimension === 'height'
      ? 'Face Bevel height must be between 0.01 and 0.95.'
      : 'Bevel amount must be between 0.01 and 0.95.';
    this.status?.(this.lastError);
    this.onChange?.();
    return false;
  }

  async confirm() {
    if (!this.active) return false;
    const after = await this.document.serialize();
    const label = this.mode === 'face-region' ? 'Face Bevel' : this.mode === 'vertex' ? 'Vertex Bevel' : 'Bevel';
    const meshCount = this.meshes.length || 1;
    const historyLabel = meshCount > 1 ? `${label} · ${meshCount} meshes` : (this.mesh?.name ? `${label} · ${this.mesh.name}` : label);
    await this.undoManager?.record(historyLabel, this.before, after);
    const result = this.lastResult ? {
      ...this.lastResult,
      meshes: [...(this.lastResult.meshes || this.meshes || [this.mesh])],
      meshCount,
      mode: this.mode,
      amount: this.amount,
      heightAmount: this.heightAmount,
      segments: this.segments,
      profile: this.profile
    } : null;
    const completionSummary = `${this.meshSummary(result)}${this.mode === 'vertex' ? ` · ${result?.bevelCount || this.seedVertexIds.length} corner(s)` : this.chainSummary()}`;
    this.clear();
    this.status?.(`${label} applied${completionSummary}`);
    this.onChange?.();
    return result;
  }

  async cancel() {
    if (!this.active) return false;
    await this.document.restore(this.before);
    const label = this.mode === 'face-region' ? 'Face Bevel' : this.mode === 'vertex' ? 'Vertex Bevel' : 'Bevel';
    this.clear();
    this.status?.(`${label} cancelled`);
    this.onChange?.();
    return true;
  }

  clear() {
    this.active = false;
    this.mode = 'edge';
    this.amount = 0.25;
    this.heightAmount = 0.25;
    this.activeDimension = 'width';
    this.faceBevelMode = 'region';
    this.continuousCurvedRegionCandidate = false;
    this.planarRegionCandidate = false;
    this.multiRegionCandidate = false;
    this.faceSettings = new Map();
    this.activeFaceIndex = 0;
    this.startAmount = 0.25;
    this.segments = 1;
    this.profile = 0.5;
    this.numeric = '';
    this.lastResult = null;
    this.mesh = null;
    this.meshes = [];
    this.meshRecords = [];
    this.before = null;
    this.basePositions = [];
    this.baseFaces = [];
    this.baseSafeWarpedQuadSignatures = new Set();
    this.seedEdgeIds = [];
    this.seedVertexIds = [];
    this.seedFaceIds = [];
    this.startPointer = null;
  }
}
