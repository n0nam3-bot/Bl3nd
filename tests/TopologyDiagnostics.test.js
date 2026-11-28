import test from 'node:test';
import assert from 'node:assert/strict';
import { buildTopologyDiagnostics } from '../src/core/TopologyDiagnostics.js';

function report(overrides = {}) {
  return {
    valid: false,
    issueCount: 4,
    counts: {
      invalidPositions: 1, invalidFaces: 0, duplicateFaces: 0,
      nonManifoldEdges: 1, inconsistentWinding: 1, isolatedVertices: 1,
      nonPlanarFaces: 0, selfIntersectingFaces: 0, triangulationFailures: 0,
      ...overrides.counts
    },
    details: {
      invalidPositions: [8], invalidFaces: [], duplicateFaces: [],
      nonManifoldEdges: ['1:3'], inconsistentWinding: ['0:2'], isolatedVertices: [11],
      nonPlanarFaces: [], selfIntersectingFaces: [], triangulationFailures: [],
      nonManifoldEdgeDetails: [{ edge: '1:3', vertices: [1,3], incidentCount: 3, incidentFaceIds: [2,4,7],
        directions: [{faceId:2,from:1,to:3},{faceId:4,from:3,to:1},{faceId:7,from:1,to:3}] }],
      inconsistentWindingEdgeDetails: [{ edge: '0:2', vertices: [0,2], incidentFaceIds: [1,5],
        directions: [{faceId:1,from:0,to:2},{faceId:5,from:0,to:2}] }],
      ...overrides.details
    }
  };
}

test('topology diagnostics identify exact non-manifold and winding face/edge uses', () => {
  const model = buildTopologyDiagnostics(report(), null, { objectName: 'ImportedMesh' });
  assert.equal(model.objectName, 'ImportedMesh');
  assert.equal(model.issueCount, 4);
  assert.deepEqual(model.sections.map(section => section.key), ['invalidPositions','nonManifoldEdges','inconsistentWinding','isolatedVertices']);
  assert.match(model.sections.find(section => section.key === 'nonManifoldEdges').items[0], /Edge 1:3 · 3 faces \(F2, F4, F7\)/);
  assert.match(model.sections.find(section => section.key === 'inconsistentWinding').items[0], /F1: 0→2/);
  assert.deepEqual(model.sections.find(section => section.key === 'invalidPositions').items, ['Vertex 8']);
});

test('topology report limits visible issue rows without losing total counts', () => {
  const source = report({ counts: { nonManifoldEdges: 3 }, details: {
    nonManifoldEdgeDetails: [1,2,3].map(index => ({ edge: `${index}:${index+1}`, incidentCount: 3, incidentFaceIds: [index,index+2,index+4], directions: [] }))
  }});
  const model = buildTopologyDiagnostics(source, null, { limit: 2 });
  const section = model.sections.find(item => item.key === 'nonManifoldEdges');
  assert.equal(section.count, 3);
  assert.equal(section.items.length, 2);
  assert.equal(section.omitted, 1);
});

test('repair report distinguishes applied repairs from preserved issue policies', () => {
  const repair = {
    removedInvalidFaces: 2, removedDuplicateFaces: 1, flippedFaces: 4, removedIsolatedVertices: 3,
    skippedNonManifoldEdges: [{ edge: '1:3' }], skippedNonManifoldFaceIds: [2,4,7],
    skippedWindingConflictComponents: [[5,6]], skippedWindingConflictFaceIds: [5,6],
    componentsAdjacentToNonManifold: [[9]], skippedFaceIdsAdjacentToNonManifold: [9]
  };
  const model = buildTopologyDiagnostics(report(), repair);
  assert.equal(model.title, 'Safe repair results');
  assert.deepEqual(model.repair, {
    removedInvalidFaces: 2, removedDuplicateFaces: 1, flippedFaces: 4, removedIsolatedVertices: 3,
    preservedNonManifoldEdges: 1, preservedWindingConflicts: 1, preservedAdjacentComponents: 1,
    preservedNonManifoldFaceIds: [2,4,7], omittedNonManifoldFaceIds: 0,
    preservedWindingConflictFaceIds: [5,6], omittedWindingConflictFaceIds: 0,
    preservedAdjacentFaceIds: [9], omittedAdjacentFaceIds: 0
  });
  assert.match(model.policies[1].items.join(' '), /Non-manifold edge fans/);
});

test('invalid validation payloads return null and category counts without item data stay represented', () => {
  assert.equal(buildTopologyDiagnostics(null), null);
  const model = buildTopologyDiagnostics({valid:false,issueCount:1,counts:{duplicateFaces:1},details:{duplicateFaces:[4]}});
  assert.deepEqual(model.sections[0], {key:'duplicateFaces',label:'Duplicate faces',count:1,items:['Face 4'],omitted:0});
});
