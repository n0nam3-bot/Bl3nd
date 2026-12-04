import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_MATERIAL_SETTINGS,
  applyMaterialSettings,
  inspectMaterialCapabilities,
  materialColorInputValue,
  normalizeMaterialSettings,
  readMaterialSettings
} from '../src/core/MaterialSettings.js';

function makeMaterial({ color = 0xc8cbd0, roughness = 0.64, metalness = 0.08, detailStrength = 1 } = {}) {
  return {
    color: {
      value: color,
      lastReadColorSpace: null,
      lastWriteColorSpace: null,
      getHex(colorSpace) { this.lastReadColorSpace = colorSpace; return this.value; },
      setHex(value, colorSpace) { this.value = value; this.lastWriteColorSpace = colorSpace; }
    },
    roughness,
    metalness,
    normalScale: { x: detailStrength, y: detailStrength, set(x, y) { this.x = x; this.y = y; } },
    needsUpdate: false
  };
}

test('material settings normalize hex colors and clamp PBR controls', () => {
  assert.deepEqual(normalizeMaterialSettings({ color: '#12aBcD', roughness: -2, metalness: 4 }), {
    color: 0x12abcd, roughness: 0, metalness: 1, textureScale: 1, detailStrength: 1
  });
  assert.deepEqual(normalizeMaterialSettings({ color: 'not-a-color', roughness: 'bad' }), {
    ...DEFAULT_MATERIAL_SETTINGS
  });
});

test('material settings preserve unspecified values from the supplied material fallback', () => {
  assert.deepEqual(normalizeMaterialSettings({ roughness: 0.2 }, { color: 0x123456, roughness: 0.8, metalness: 0.9 }), {
    color: 0x123456, roughness: 0.2, metalness: 0.9, textureScale: 1, detailStrength: 1
  });
});

test('material reads use the first slot and normalize its values', () => {
  const first = makeMaterial({ color: 0xabcdef, roughness: 0.31, metalness: 0.72 });
  const second = makeMaterial({ color: 0x112233, roughness: 0.9, metalness: 0.1 });
  assert.deepEqual(readMaterialSettings([first, second]), {
    color: 0xabcdef, roughness: 0.31, metalness: 0.72, textureScale: 1, detailStrength: 1
  });
  assert.equal(first.color.lastReadColorSpace, 'srgb');
  assert.deepEqual(inspectMaterialCapabilities([first, second]), { slots: 2, color: true, pbr: true });
});

test('material updates apply one shared setting to all material slots', () => {
  const materials = [makeMaterial(), makeMaterial({ color: 0x111111, roughness: 0.2, metalness: 0.3 })];
  const result = applyMaterialSettings(materials, { color: '#345678', roughness: 0.15, metalness: 0.95, detailStrength: 1.6 });
  assert.equal(result.updated, 2);
  for (const material of materials) {
    assert.equal(material.color.getHex('srgb'), 0x345678);
    assert.equal(material.color.lastWriteColorSpace, 'srgb');
    assert.equal(material.roughness, 0.15);
    assert.equal(material.metalness, 0.95);
    assert.equal(material.normalScale.x, 1.6);
    assert.equal(material.normalScale.y, 1.6);
    assert.equal(material.needsUpdate, true);
  }
});

test('color-only materials keep their unsupported PBR channels unchanged', () => {
  const material = makeMaterial();
  delete material.roughness;
  delete material.metalness;
  assert.deepEqual(inspectMaterialCapabilities(material), { slots: 1, color: true, pbr: false });
  applyMaterialSettings(material, { color: 0x010203, roughness: 0.1, metalness: 0.8 });
  assert.equal(material.color.getHex(), 0x010203);
  assert.equal('roughness' in material, false);
  assert.equal('metalness' in material, false);
});

test('color input values are always six-digit CSS hex strings', () => {
  assert.equal(materialColorInputValue(0xabc), '#000abc');
  assert.equal(materialColorInputValue('invalid'), '#c8cbd0');
});


test('texture scale and detail strength stay inside safe authoring bounds', () => {
  assert.deepEqual(normalizeMaterialSettings({ textureScale: -10, detailStrength: 9 }), {
    ...DEFAULT_MATERIAL_SETTINGS, textureScale: 0.25, detailStrength: 2
  });
  assert.deepEqual(normalizeMaterialSettings({ textureScale: 100, detailStrength: -2 }), {
    ...DEFAULT_MATERIAL_SETTINGS, textureScale: 8, detailStrength: 0
  });
  assert.deepEqual(normalizeMaterialSettings({ textureScale: 'bad', detailStrength: NaN }), {
    ...DEFAULT_MATERIAL_SETTINGS
  });
});

test('material reads preserve detail strength from the first normal-mapped slot', () => {
  const first = makeMaterial({ detailStrength: 1.7 });
  const second = makeMaterial({ detailStrength: 0.4 });
  assert.equal(readMaterialSettings([first, second]).detailStrength, 1.7);
});
