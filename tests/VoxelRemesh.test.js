import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_VOXEL_REMESH_SETTINGS, normalizeVoxelRemeshSettings, voxelRemesh } from '../src/sculpt/VoxelRemesh.js';
import { applySculptStroke } from '../src/sculpt/SculptBrushes.js';

const cubePositions = [
  [-1,-1,-1],[1,-1,-1],[1,1,-1],[-1,1,-1],
  [-1,-1,1],[1,-1,1],[1,1,1],[-1,1,1]
];
const cubePolygons = [[0,3,2,1],[4,5,6,7],[0,1,5,4],[1,2,6,5],[2,3,7,6],[3,0,4,7]];
const cubeTriangles = cubePolygons.flatMap(face => [[face[0],face[1],face[2]],[face[0],face[2],face[3]]]);

function isClosedConsistent(positions, faces) {
  const edges = new Map();
  for (const face of faces) for (let i = 0; i < 3; i++) {
    const a = face[i], b = face[(i + 1) % 3], lo = Math.min(a,b), hi = Math.max(a,b), key = `${lo}:${hi}`;
    const item = edges.get(key) || { count: 0, direction: 0 };
    item.count++;
    item.direction += a === lo ? 1 : -1;
    edges.set(key, item);
  }
  return [...edges.values()].every(edge => edge.count === 2 && edge.direction === 0);
}

test('voxel settings clamp to a supported mobile-safe resolution and smoothing count', () => {
  assert.deepEqual(normalizeVoxelRemeshSettings({ resolution: 1000, smoothing: -8 }), { resolution: 64, smoothing: 0 });
  assert.deepEqual(normalizeVoxelRemeshSettings({ resolution: 17.6, smoothing: 1.7 }), { resolution: 20, smoothing: 2 });
  assert.deepEqual(normalizeVoxelRemeshSettings(), DEFAULT_VOXEL_REMESH_SETTINGS);
});

test('voxel remesh rebuilds a cube as a closed, consistently wound triangle surface', () => {
  const result = voxelRemesh({ positions: cubePositions, triangles: cubeTriangles, settings: { resolution: 24, smoothing: 1 } });
  assert.equal(result.changed, true, result.reason);
  assert.ok(result.positions.length > cubePositions.length);
  assert.ok(result.faces.length > cubeTriangles.length);
  assert.ok(isClosedConsistent(result.positions, result.faces));
  assert.equal(result.faces.every(face => face.length === 3), true);
  for (let axis = 0; axis < 3; axis++) {
    const values = result.positions.map(point => point[axis]);
    assert.ok(Math.min(...values) < -0.9);
    assert.ok(Math.max(...values) > 0.9);
  }
});

test('higher voxel resolution produces a more detailed closed surface', () => {
  const coarse = voxelRemesh({ positions: cubePositions, triangles: cubeTriangles, settings: { resolution: 16, smoothing: 0 } });
  const fine = voxelRemesh({ positions: cubePositions, triangles: cubeTriangles, settings: { resolution: 28, smoothing: 0 } });
  assert.equal(coarse.changed, true, coarse.reason);
  assert.equal(fine.changed, true, fine.reason);
  assert.ok(fine.faces.length > coarse.faces.length);
  assert.ok(isClosedConsistent(fine.positions, fine.faces));
});

test('voxel remesh rejects open surfaces without mutating source arrays', () => {
  const positions = cubePositions.map(point => [...point]);
  const open = cubeTriangles.slice(0, -2);
  const result = voxelRemesh({ positions, triangles: open });
  assert.equal(result.changed, false);
  assert.match(result.reason, /closed mesh/);
  assert.deepEqual(positions, cubePositions);
});

test('voxel remesh rejects non-manifold and inconsistently wound sources', () => {
  const nonManifold = [...cubeTriangles, [0, 1, 2]];
  const nonManifoldResult = voxelRemesh({ positions: cubePositions, triangles: nonManifold });
  assert.equal(nonManifoldResult.changed, false);
  assert.match(nonManifoldResult.reason, /manifold/);

  const badWinding = cubeTriangles.map(face => [...face]);
  badWinding[0] = [...badWinding[0]].reverse();
  const windingResult = voxelRemesh({ positions: cubePositions, triangles: badWinding });
  assert.equal(windingResult.changed, false);
  assert.match(windingResult.reason, /winding/);
});

test('voxel remesh rejects invalid indices, degenerate triangles and oversized inputs', () => {
  assert.match(voxelRemesh({ positions: cubePositions, triangles: [[0,1,99],[0,2,3],[0,3,1],[1,3,2]] }).reason, /invalid source triangles/);
  assert.match(voxelRemesh({ positions: cubePositions, triangles: [[0,0,1],[0,2,3],[0,3,1],[1,3,2]] }).reason, /invalid source triangles/);
  assert.match(voxelRemesh({ positions: [[0,0,0],[1,0,0],[2,0,0],[0,1,0]], triangles: [[0,1,2],[0,2,3],[0,3,1],[1,3,2]] }).reason, /degenerate/);
  const large = Array.from({ length: 50001 }, (_, id) => [id, 0, 0]);
  assert.match(voxelRemesh({ positions: large, triangles: cubeTriangles }).reason, /4–50,000/);
});

test('voxel remesh guards work and output budgets without returning a partial surface', () => {
  const result = voxelRemesh({ positions: cubePositions, triangles: cubeTriangles, settings: { resolution: 64 } });
  assert.equal(result.changed, true, result.reason);
  assert.ok(result.gridNodes <= 600000);
  assert.ok(result.outputFaces <= 180000);
  assert.ok(result.rasterTests > 0);
});


test('voxel remesh rebuilds a completed brush-stroke candidate into a closed surface', () => {
  const strokeResult = applySculptStroke({
    positions: cubePositions,
    faces: cubePolygons,
    samples: [{ point: [1, 0, 0], normal: [1, 0, 0] }],
    settings: { brush: 'draw', radius: 2, strength: 0.35 }
  });
  assert.equal(strokeResult.changed, true);
  const result = voxelRemesh({
    positions: strokeResult.positions,
    triangles: cubeTriangles,
    settings: { resolution: 20, smoothing: 1 }
  });
  assert.equal(result.changed, true, result.reason);
  assert.ok(isClosedConsistent(result.positions, result.faces));
  assert.ok(result.faces.length > 0);
});
