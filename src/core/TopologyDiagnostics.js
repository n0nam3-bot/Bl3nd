const ISSUE_SECTIONS = [
  ['invalidPositions', 'Invalid vertices'],
  ['invalidFaces', 'Invalid faces'],
  ['duplicateFaces', 'Duplicate faces'],
  ['nonManifoldEdges', 'Non-manifold edges'],
  ['inconsistentWinding', 'Inconsistent edge winding'],
  ['isolatedVertices', 'Unused vertices'],
  ['nonPlanarFaces', 'Non-planar faces'],
  ['selfIntersectingFaces', 'Self-intersecting faces'],
  ['triangulationFailures', 'Triangulation failures']
];

function edgeLabel(item, kind) {
  if (!item || typeof item !== 'object') return String(item);
  const faces = (item.incidentFaceIds || []).map(id => `F${id}`).join(', ');
  const directions = (item.directions || []).map(direction =>
    `F${direction.faceId}: ${direction.from}→${direction.to}`
  ).join(' · ');
  if (kind === 'nonManifoldEdges') {
    return `Edge ${item.edge} · ${item.incidentCount} faces (${faces})${directions ? ` · ${directions}` : ''}`;
  }
  return `Edge ${item.edge} · conflicting faces (${faces})${directions ? ` · ${directions}` : ''}`;
}

function faceLabel(item, kind) {
  if (item && typeof item === 'object' && Number.isInteger(item.faceId)) {
    if (kind === 'nonPlanarFaces') {
      const deviation = Number(item.deviation);
      return `Face ${item.faceId} · deviation ${Number.isFinite(deviation) ? Number(deviation.toPrecision(5)) : 'unknown'}`;
    }
    return `Face ${item.faceId}`;
  }
  return typeof item === 'number' ? `Face ${item}` : String(item);
}

function issueItems(report, key) {
  const details = report?.details || {};
  if (key === 'nonManifoldEdges') {
    return (details.nonManifoldEdgeDetails || details.nonManifoldEdges || []).map(item => edgeLabel(item, key));
  }
  if (key === 'inconsistentWinding') {
    return (details.inconsistentWindingEdgeDetails || details.inconsistentWinding || []).map(item => edgeLabel(item, key));
  }
  const values = details[key] || [];
  if (key === 'invalidPositions' || key === 'isolatedVertices') return values.map(id => `Vertex ${id}`);
  if (['invalidFaces', 'duplicateFaces', 'nonPlanarFaces', 'selfIntersectingFaces', 'triangulationFailures'].includes(key)) {
    return values.map(item => faceLabel(item, key));
  }
  return values.map(String);
}

/** Convert a strict HalfEdgeMesh validation/repair result into compact, display-ready records. */
export function buildTopologyDiagnostics(report, repairResult = null, { limit = 24, objectName = '' } = {}) {
  if (!report || !report.counts || !report.details || !Number.isFinite(report.issueCount)) return null;
  const safeLimit = Number.isInteger(limit) ? Math.max(1, Math.min(100, limit)) : 24;
  const sections = ISSUE_SECTIONS.map(([key, label]) => {
    const count = Number(report.counts[key]) || 0;
    if (!count) return null;
    const items = issueItems(report, key);
    return { key, label, count, items: items.slice(0, safeLimit), omitted: Math.max(0, count - Math.min(items.length, safeLimit)) };
  }).filter(Boolean);

  const policies = [
    { group: 'Automatically repaired', items: [
      'Malformed or invalid face records are removed.',
      'Duplicate faces keep the first valid face.',
      'Unused vertices are removed during compaction.',
      'Orientable manifold components are consistently reoriented.'
    ] },
    { group: 'Preserved unchanged', items: [
      'Non-manifold edge fans and every face incident to those fans.',
      'Components that touch a non-manifold fan.',
      'Contradictory/non-orientable winding components.',
      'Non-planar, self-intersecting and otherwise untriangulatable faces.'
    ] }
  ];

  let repair = null;
  if (repairResult) {
    repair = {
      removedInvalidFaces: repairResult.removedInvalidFaces || 0,
      removedDuplicateFaces: repairResult.removedDuplicateFaces || 0,
      flippedFaces: repairResult.flippedFaces || 0,
      removedIsolatedVertices: repairResult.removedIsolatedVertices || 0,
      preservedNonManifoldEdges: repairResult.skippedNonManifoldEdges?.length || 0,
      preservedWindingConflicts: repairResult.skippedWindingConflictComponents?.length || 0,
      preservedAdjacentComponents: repairResult.componentsAdjacentToNonManifold?.length || 0,
      preservedNonManifoldFaceIds: (repairResult.skippedNonManifoldFaceIds || []).slice(0, safeLimit),
      omittedNonManifoldFaceIds: Math.max(0, (repairResult.skippedNonManifoldFaceIds || []).length - safeLimit),
      preservedWindingConflictFaceIds: (repairResult.skippedWindingConflictFaceIds || []).slice(0, safeLimit),
      omittedWindingConflictFaceIds: Math.max(0, (repairResult.skippedWindingConflictFaceIds || []).length - safeLimit),
      preservedAdjacentFaceIds: (repairResult.skippedFaceIdsAdjacentToNonManifold || []).slice(0, safeLimit),
      omittedAdjacentFaceIds: Math.max(0, (repairResult.skippedFaceIdsAdjacentToNonManifold || []).length - safeLimit)
    };
  }
  return {
    title: repair ? 'Safe repair results' : 'Mesh validation report',
    objectName: String(objectName || ''),
    valid: report.valid === true,
    issueCount: report.issueCount,
    counts: { ...report.counts },
    sections,
    policies,
    repair
  };
}
