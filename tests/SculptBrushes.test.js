import test from 'node:test';
import assert from 'node:assert/strict';
import { applySculptStroke, normalizeSculptSettings } from '../src/sculpt/SculptBrushes.js';

const square = {
  positions: [[0,0,0],[1,0,0],[1,1,0],[0,1,0]],
  faces: [[0,1,2,3]]
};

function stroke(point = [0,0,0], normal = [0,0,1]) {
  return [{ point, normal }];
}

test('sculpt settings normalize brush type, radius and strength safely', () => {
  assert.deepEqual(normalizeSculptSettings({ brush: 'smooth', radius: -5, strength: 3 }), {
    brush: 'smooth', radius: 0.05, strength: 1, symmetry: { x: false, y: false, z: false }
  });
  assert.deepEqual(normalizeSculptSettings({ brush: 'unknown', radius: 'bad', strength: NaN }), {
    brush: 'draw', radius: 1.5, strength: 0.35, symmetry: { x: false, y: false, z: false }
  });
});

test('Draw brush pushes reachable vertices along the sampled surface normal without mutating its source', () => {
  const source = square.positions.map(point => [...point]);
  const result = applySculptStroke({
    ...square,
    samples: stroke([0,0,0], [0,0,4]),
    settings: { brush: 'draw', radius: 1.1, strength: 0.5 }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[0][2] > 0);
  assert.deepEqual(result.positions[0].slice(0, 2), [0,0]);
  assert.deepEqual(square.positions, source);
  assert.ok(result.affectedVertices >= 1);
});

test('Smooth brush moves a selected neighborhood toward its connected neighbor average', () => {
  const positions = [[0,0,0],[1,1,0],[2,0,0],[1,2,0]];
  const faces = [[0,1,2],[1,3,2]];
  const result = applySculptStroke({
    positions,
    faces,
    samples: stroke([1,1,0]),
    settings: { brush: 'smooth', radius: 2, strength: 0.8 }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[1][1] < 1);
  assert.equal(result.positions[1][0], 1);
  assert.ok(result.positions[1][1] > 0);
});

test('brush influence follows mesh connectivity and does not jump to a nearby disconnected island', () => {
  const positions = [[0,0,0],[1,0,0],[0.01,0.01,0],[1.01,0.01,0]];
  const faces = [[0,1,1]];
  const invalid = applySculptStroke({ positions, faces, samples: stroke([0,0,0]), settings: { radius: 10 } });
  assert.equal(invalid.changed, false);

  const disconnectedPositions = [[0,0,0],[1,0,0],[0.01,0.01,0],[1.01,0.01,0],[1,1,0],[2,1,0]];
  const disconnectedFaces = [[0,1,4],[2,3,5]];
  const result = applySculptStroke({
    positions: disconnectedPositions,
    faces: disconnectedFaces,
    samples: stroke([0,0,0]),
    settings: { radius: 3, strength: 0.5 }
  });
  assert.equal(result.changed, true);
  for (const id of [2, 3, 5]) assert.deepEqual(result.positions[id], disconnectedPositions[id]);
});

test('a drawn stroke interpolates sparse pointer samples and remains deterministic', () => {
  const samples = [
    { point: [0,0,0], normal: [0,0,1] },
    { point: [1,0,0], normal: [0,0,1] }
  ];
  const args = { ...square, samples, settings: { radius: 2, strength: 0.4 } };
  const first = applySculptStroke(args);
  const second = applySculptStroke(args);
  assert.equal(first.dabCount, 3);
  assert.deepEqual(first.positions, second.positions);
});

test('invalid source topology and invalid samples reject without changing source positions', () => {
  const positions = square.positions.map(point => [...point]);
  const badTopology = applySculptStroke({ positions, faces: [[0,1,9]], samples: stroke() });
  const badSamples = applySculptStroke({ ...square, samples: [{ point: [NaN,0,0], normal: [0,0,1] }] });
  assert.equal(badTopology.changed, false);
  assert.equal(badSamples.changed, false);
  assert.deepEqual(positions, square.positions);
});

test('brush radius and dab processing are bounded for large strokes', () => {
  const samples = Array.from({ length: 220 }, (_, id) => ({ point: [id / 10,0,0], normal: [0,0,1] }));
  const result = applySculptStroke({ ...square, samples, settings: { radius: 1, strength: 0.1 } });
  assert.ok(result.dabCount <= 128);
  assert.equal(result.changed, true);
  assert.ok(result.positions[0][2] > 0);
});

test('source vertex budget rejects oversized cages with an explicit safe explanation', () => {
  const positions = Array.from({ length: 50001 }, (_, id) => [id, id % 3, 0]);
  const result = applySculptStroke({ positions, faces: [[0,1,2]], samples: stroke([0,0,0]) });
  assert.equal(result.changed, false);
  assert.match(result.reason, /up to 50,000 vertices/);
  assert.deepEqual(result.positions[0], positions[0]);
});


test('source face budget rejects an oversized cage before building adjacency', () => {
  const face = [0, 1, 2];
  const faces = Array.from({ length: 100001 }, () => face);
  const result = applySculptStroke({ positions: [[0,0,0],[1,0,0],[0,1,0]], faces, samples: stroke() });
  assert.equal(result.changed, false);
  assert.match(result.reason, /up to 100,000 faces/);
});


test('sculpt settings preserve independent X/Y/Z mirror toggles', () => {
  const defaults = normalizeSculptSettings();
  assert.deepEqual(defaults.symmetry, { x: false, y: false, z: false });
  const partial = normalizeSculptSettings({ symmetry: { x: true, z: true } }, defaults);
  assert.deepEqual(partial.symmetry, { x: true, y: false, z: true });
  const changed = normalizeSculptSettings({ strength: 0.6 }, partial);
  assert.deepEqual(changed.symmetry, { x: true, y: false, z: true });
});

test('X mirror symmetry applies the same Draw stroke to the reflected surface and reflects its normal', () => {
  const positions = [
    [-1, 0, 0], [-1.2, 0, 0], [-1, 0.2, 0],
    [1, 0, 0], [1.2, 0, 0], [1, 0.2, 0]
  ];
  const faces = [[0, 1, 2], [3, 4, 5]];
  const result = applySculptStroke({
    positions,
    faces,
    samples: stroke([-1, 0, 0], [0.35, 0, 1]),
    settings: { brush: 'draw', radius: 0.45, strength: 0.5, symmetry: { x: true } },
    symmetryPlanes: { x: { point: [0, 0, 0], normal: [1, 0, 0] } }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[0][0] > positions[0][0]);
  assert.ok(result.positions[3][0] < positions[3][0]);
  assert.ok(result.positions[0][2] > positions[0][2]);
  assert.ok(Math.abs((result.positions[0][0] - positions[0][0]) + (result.positions[3][0] - positions[3][0])) < 1e-9);
  assert.ok(Math.abs((result.positions[0][2] - positions[0][2]) - (result.positions[3][2] - positions[3][2])) < 1e-9);
  assert.equal(result.settings.symmetry.x, true);
  assert.ok(result.dabCount <= 128);
});

test('multiple mirror axes create bounded combined strokes on all reflected quadrants', () => {
  const positions = [
    [-1, -1, 0], [-1.2, -1, 0], [-1, -1.2, 0],
    [1, -1, 0], [1.2, -1, 0], [1, -1.2, 0],
    [-1, 1, 0], [-1.2, 1, 0], [-1, 1.2, 0],
    [1, 1, 0], [1.2, 1, 0], [1, 1.2, 0]
  ];
  const faces = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [9, 10, 11]];
  const result = applySculptStroke({
    positions,
    faces,
    samples: stroke([-1, -1, 0]),
    settings: { radius: 0.5, strength: 0.5, symmetry: { x: true, y: true } },
    symmetryPlanes: {
      x: { point: [0, 0, 0], normal: [1, 0, 0] },
      y: { point: [0, 0, 0], normal: [0, 1, 0] }
    }
  });
  assert.equal(result.changed, true);
  for (const id of [0, 3, 6, 9]) assert.ok(result.positions[id][2] > positions[id][2]);
  assert.ok(result.dabCount <= 128);
});

test('a selected symmetry axis with an invalid plane rejects without mutating positions', () => {
  const result = applySculptStroke({
    ...square,
    samples: stroke(),
    settings: { symmetry: { z: true } },
    symmetryPlanes: { z: { point: [0, 0, 0], normal: [0, 0, 0] } }
  });
  assert.equal(result.changed, false);
  assert.match(result.reason, /symmetry plane is invalid/);
  assert.deepEqual(result.positions, square.positions);
});


test('a Draw stroke centered on a mirror plane keeps symmetry-normal displacement pinned at the seam', () => {
  const positions = [[0, 0, 0], [0, 0.3, 0], [0, 0, 0.3]];
  const result = applySculptStroke({
    positions,
    faces: [[0, 1, 2]],
    samples: stroke([0, 0, 0], [1, 0, 0]),
    settings: { brush: 'draw', radius: 0.5, strength: 1, symmetry: { x: true } },
    symmetryPlanes: { x: { point: [0, 0, 0], normal: [1, 0, 0] } }
  });
  assert.equal(result.changed, false);
  assert.deepEqual(result.positions, positions);
});


test('X/Y/Z symmetry expands one stroke to all eight reflected octants', () => {
  const positions = [];
  const faces = [];
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) {
    const start = positions.length;
    positions.push([x, y, z], [x * 1.2, y, z], [x, y * 1.2, z]);
    faces.push([start, start + 1, start + 2]);
  }
  const result = applySculptStroke({
    positions,
    faces,
    samples: stroke([-1, -1, -1], [0, 0, 1]),
    settings: { radius: 0.5, strength: 0.5, symmetry: { x: true, y: true, z: true } },
    symmetryPlanes: {
      x: { point: [0, 0, 0], normal: [1, 0, 0] },
      y: { point: [0, 0, 0], normal: [0, 1, 0] },
      z: { point: [0, 0, 0], normal: [0, 0, 1] }
    }
  });
  assert.equal(result.changed, true);
  for (let id = 0; id < positions.length; id += 3) {
    assert.ok(Math.abs(result.positions[id][2] - positions[id][2]) > 0);
  }
  assert.ok(result.dabCount <= 128);
});

test('additional sculpt brush types normalize and unsupported names safely fall back to Draw', () => {
  for (const brush of ['inflate', 'flatten', 'pinch', 'grab']) {
    assert.equal(normalizeSculptSettings({ brush }).brush, brush);
  }
  assert.equal(normalizeSculptSettings({ brush: 'voxel-remesh' }).brush, 'draw');
});

test('Inflate pushes affected vertices along topology-derived vertex normals', () => {
  const result = applySculptStroke({
    ...square,
    samples: stroke([0, 0, 0], [0, 0, 1]),
    settings: { brush: 'inflate', radius: 1.5, strength: 0.5 }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[0][2] > 0);
  assert.ok(result.positions[1][2] >= 0);
  assert.deepEqual(square.positions[0], [0, 0, 0]);
});

test('Flatten brush moves an uneven surface toward the sampled tangent plane', () => {
  const positions = [[0, 0, 1], [1, 0, 2], [1, 1, 3], [0, 1, 4]];
  const result = applySculptStroke({
    positions,
    faces: [[0, 1, 2, 3]],
    samples: stroke([0, 0, 0], [0, 0, 1]),
    settings: { brush: 'flatten', radius: 5, strength: 0.8 }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions.every((point, index) => point[2] < positions[index][2]));
  assert.deepEqual(positions.map(point => point[2]), [1, 2, 3, 4]);
});

test('Pinch brush contracts vertices toward the sampled point within the surface tangent plane', () => {
  const result = applySculptStroke({
    ...square,
    samples: stroke([0.5, 0.5, 0], [0, 0, 1]),
    settings: { brush: 'pinch', radius: 2, strength: 0.8 }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[0][0] > square.positions[0][0]);
  assert.ok(result.positions[0][1] > square.positions[0][1]);
  assert.equal(result.positions[0][2], 0);
});

test('Grab brush translates its initial geodesic region by the full pointer displacement', () => {
  const result = applySculptStroke({
    ...square,
    samples: [
      { point: [0, 0, 0], normal: [0, 0, 1] },
      { point: [0.6, 0, 0], normal: [0, 0, 1] }
    ],
    settings: { brush: 'grab', radius: 2, strength: 0.5 }
  });
  assert.equal(result.changed, true);
  assert.ok(Math.abs(result.positions[0][0] - 0.3) < 1e-8);
  assert.equal(result.positions[0][1], 0);
  assert.equal(result.positions[0][2], 0);
});

test('Grab respects mirror symmetry and keeps opposite movement balanced across the seam', () => {
  const positions = [[-1, 0, 0], [0, 0, 0], [1, 0, 0], [0, 1, 0], [-1, 1, 0], [1, 1, 0]];
  const faces = [[0, 1, 3, 4], [1, 2, 5, 3]];
  const result = applySculptStroke({
    positions,
    faces,
    samples: [
      { point: [1, 0, 0], normal: [0, 0, 1] },
      { point: [1.5, 0, 0], normal: [0, 0, 1] }
    ],
    settings: { brush: 'grab', radius: 2, strength: 0.6, symmetry: { x: true } },
    symmetryPlanes: { x: { point: [0, 0, 0], normal: [1, 0, 0] } }
  });
  assert.equal(result.changed, true);
  assert.ok(result.positions[2][0] > positions[2][0]);
  assert.ok(result.positions[0][0] < positions[0][0]);
  assert.ok(Math.abs(result.positions[1][0] - positions[1][0]) < 1e-8);
});
