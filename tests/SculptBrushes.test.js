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
    brush: 'smooth', radius: 0.05, strength: 1
  });
  assert.deepEqual(normalizeSculptSettings({ brush: 'unknown', radius: 'bad', strength: NaN }), {
    brush: 'draw', radius: 1.5, strength: 0.35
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
