import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeScaleTargetElement, SCALE_TARGET_ELEMENT_MODES } from '../src/core/ScaleTargetDistance.js';
import { normalizeTransformSnapSettings } from '../src/core/TransformSnap.js';

test('Scale-to-Target element policies are explicit and default to Vertex matching', () => {
  assert.deepEqual(SCALE_TARGET_ELEMENT_MODES, ['vertex', 'edge', 'edge-midpoint', 'face-center']);
  assert.equal(normalizeScaleTargetElement(undefined), 'vertex');
  assert.equal(normalizeScaleTargetElement('face-center'), 'face-center');
});

test('invalid persisted Scale element policies fall back safely without changing scale mode', () => {
  assert.equal(normalizeScaleTargetElement('face-vertex', 'edge-midpoint'), 'edge-midpoint');
  assert.equal(normalizeScaleTargetElement('face-vertex'), 'vertex');
  const normalized = normalizeTransformSnapSettings({ scaleTargetMode: 'uniform', scaleTargetElement: 'unknown' });
  assert.equal(normalized.scaleTargetMode, 'uniform');
  assert.equal(normalized.scaleTargetElement, 'vertex');
});

test('legacy settings without a Scale element preference remain Vertex-to-Vertex', () => {
  const normalized = normalizeTransformSnapSettings({ scaleTargetMode: 'local-z' });
  assert.equal(normalized.scaleTargetMode, 'local-z');
  assert.equal(normalized.scaleTargetElement, 'vertex');
});
