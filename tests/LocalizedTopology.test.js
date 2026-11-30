import test from 'node:test';
import assert from 'node:assert/strict';
import { HalfEdgeMesh } from '../src/core/HalfEdgeMesh.js';
import { applySculptStroke } from '../src/sculpt/SculptBrushes.js';
import { refineLocalizedTopology } from '../src/sculpt/LocalizedTopology.js';

const cubePositions = [
  [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
  [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
];
const cubeFaces = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
const cubeTriangles = cubeFaces.flatMap(face => [[face[0],face[1],face[2]],[face[0],face[2],face[3]]]);
const cubeTriangleFaceIds = cubeFaces.flatMap((_, faceId) => [faceId, faceId]);
const stroke = [{ point: [1,0,0], normal: [1,0,0] }];

function equalFace(a, b) { return a.length === b.length && a.every((id, index) => id === b[index]); }

function run(overrides = {}) {
  return refineLocalizedTopology({
    positions: cubePositions,
    faces: cubeFaces,
    triangles: cubeTriangles,
    triangleFaceIds: cubeTriangleFaceIds,
    samples: stroke,
    radius: 1.5,
    ...overrides
  });
}

test('localized detail splits only oversized edges near the brush and preserves distant polygons', () => {
  const result = run();
  assert.equal(result.changed, true, result.reason);
  assert.ok(result.refinedEdges > 0);
  assert.ok(result.addedVertices > result.refinedEdges);
  assert.ok(result.faces.length > cubeFaces.length);
  assert.ok(result.faces.some(face => equalFace(face, cubeFaces[0])));
  assert.ok(result.faces.some(face => equalFace(face, cubeFaces[1])));
  const candidate = new HalfEdgeMesh(result.positions, result.faces);
  const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
  assert.equal(report.valid, true, JSON.stringify(report.counts));
});

test('localized detail leaves the source unchanged when the stroke is far away', () => {
  const result = run({ samples: [{ point: [30,30,30], normal: [1,0,0] }] });
  assert.equal(result.changed, false);
  assert.equal(result.refinedEdges, 0);
  assert.deepEqual(result.positions, cubePositions);
  assert.deepEqual(result.faces, cubeFaces);
});

test('localized detail mirrors its refinement region across selected object-local axes', () => {
  const single = run();
  const mirrored = run({
    symmetry: { x: true },
    symmetryPlanes: { x: { point: [0,0,0], normal: [1,0,0] } }
  });
  assert.equal(single.changed, true);
  assert.equal(mirrored.changed, true);
  assert.ok(mirrored.refinedEdges > single.refinedEdges);
  const candidate = new HalfEdgeMesh(mirrored.positions, mirrored.faces);
  assert.equal(candidate.validateTopology({ allowSafeWarpedQuads: true }).valid, true);
});

test('localized detail supports open surfaces and leaves untargeted boundaries intact', () => {
  const openFaces = cubeFaces.slice(0, -1);
  const openTriangles = cubeTriangles.slice(0, -2);
  const openFaceIds = cubeTriangleFaceIds.slice(0, -2);
  const result = run({ faces: openFaces, triangles: openTriangles, triangleFaceIds: openFaceIds });
  assert.equal(result.changed, true, result.reason);
  const candidate = new HalfEdgeMesh(result.positions, result.faces);
  const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
  assert.equal(report.valid, true, JSON.stringify(report.counts));
  assert.ok(report.counts.boundaryEdges > 0);
});

test('localized detail rejects invalid symmetry planes without mutating source arrays', () => {
  const result = run({ symmetry: { y: true }, symmetryPlanes: { y: { point: [0,0,0], normal: [0,0,0] } } });
  assert.equal(result.changed, false);
  assert.match(result.reason, /symmetry/);
  assert.deepEqual(result.positions, cubePositions);
  assert.deepEqual(result.faces, cubeFaces);
});

test('localized detail enforces source and output work budgets without partial candidates', () => {
  const oversized = Array.from({ length: 20001 }, (_, id) => [id, 0, 0]);
  const rejected = refineLocalizedTopology({ positions: oversized, faces: [[0,1,2]], triangles: [[0,1,2]], triangleFaceIds: [0], samples: stroke });
  assert.equal(rejected.changed, false);
  assert.match(rejected.reason, /20,000/);
  assert.deepEqual(rejected.faces, [[0,1,2]]);
});


test('a completed brush deformation and localized detail form one valid combined candidate', () => {
  const brush = applySculptStroke({
    positions: cubePositions,
    faces: cubeFaces,
    samples: stroke,
    settings: { brush: 'draw', radius: 1.5, strength: 0.35 }
  });
  assert.equal(brush.changed, true);
  const detail = refineLocalizedTopology({
    positions: brush.positions,
    faces: cubeFaces,
    triangles: cubeTriangles,
    triangleFaceIds: cubeTriangleFaceIds,
    samples: stroke,
    radius: 1.5
  });
  assert.equal(detail.changed, true, detail.reason);
  const candidate = new HalfEdgeMesh(detail.positions, detail.faces);
  const report = candidate.validateTopology({ allowSafeWarpedQuads: true });
  assert.equal(report.valid, true, JSON.stringify(report.counts));
  assert.ok(detail.positions.some((point, index) => point.some((value, axis) => Math.abs(value - cubePositions[index]?.[axis]) > 1e-8)));
});
