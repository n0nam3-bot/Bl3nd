import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PROPERTY_DRIVER_LIMITS,
  createPropertyDriverRecord,
  evaluatePropertyDriver,
  getPropertyDriverPropertyInfo,
  movePropertyDriverRecord,
  normalizePropertyDriver,
  normalizePropertyDrivers,
  removePropertyDriverRecord,
  updatePropertyDriverRecord
} from '../src/core/PropertyDrivers.js';
import { buildObjectConstraintEvaluationOrder } from '../src/core/AnimationConstraints.js';

const driver = (id, sourceObjectId = 'object-2', extra = {}) => ({
  id, name: id, sourceObjectId, sourceProperty: 'location_x', sourceSlotIndex: 0,
  targetProperty: 'location_y', targetSlotIndex: 0, enabled: true,
  influence: 1, multiplier: 1, offset: 0, clampEnabled: false,
  min: -100, max: 100, ...extra
});

test('driver property catalog is explicit and distinguishes transform from material paths', () => {
  assert.equal(getPropertyDriverPropertyInfo('location_x').kind, 'transform');
  assert.equal(getPropertyDriverPropertyInfo('rotation_z').axis, 'z');
  assert.equal(getPropertyDriverPropertyInfo('roughness').kind, 'material');
  assert.equal(getPropertyDriverPropertyInfo('detail_strength').channel, 'detail_strength');
  assert.equal(getPropertyDriverPropertyInfo('position.x'), null);
  assert.equal(getPropertyDriverPropertyInfo('__proto__'), null);
});

test('normalization bounds scalar formula, slots, IDs and rejects self-references', () => {
  const normalized = normalizePropertyDriver({ ...driver('source'), sourceSlotIndex: 1000, targetSlotIndex: -2, multiplier: 1e9, offset: -1e12, influence: 1.5, min: 12, max: -12 });
  assert.equal(normalized.sourceSlotIndex, 0);
  assert.equal(normalized.targetSlotIndex, 0);
  assert.equal(normalized.multiplier, PROPERTY_DRIVER_LIMITS.multiplier);
  assert.equal(normalized.offset, -PROPERTY_DRIVER_LIMITS.offset);
  assert.equal(normalized.influence, 1);
  assert.equal(normalized.min, -12);
  assert.equal(normalized.max, 12);
  assert.equal(normalizePropertyDriver(driver('self', 'object-1'), 'driver-1', 'object-1'), null);
  assert.equal(normalizePropertyDriver({ ...driver('bad'), sourceProperty: 'constructor' }), null);
});

test('mesh, camera and light IDs are valid source namespaces while unknown object kinds are rejected', () => {
  assert.equal(normalizePropertyDriver(driver('camera-source', 'camera-001'))?.sourceObjectId, 'camera-001');
  assert.equal(normalizePropertyDriver(driver('light-source', 'light-key-main'))?.sourceObjectId, 'light-key-main');
  assert.equal(normalizePropertyDriver(driver('unknown-source', 'lamp-001')), null);
  assert.equal(normalizePropertyDriver(driver('material-camera', 'camera-001', { sourceProperty: 'roughness' }))?.sourceProperty, 'roughness');
  const created = createPropertyDriverRecord(driver('light-created', 'light-001'), [], 'object-owner');
  assert.equal(created.ok, true);
  assert.equal(created.driver.sourceObjectId, 'light-001');
});

test('material slot indices are retained only for material properties', () => {
  const transform = normalizePropertyDriver(driver('transform', 'object-2', { sourceSlotIndex: 7, targetSlotIndex: 9 }));
  assert.equal(transform.sourceSlotIndex, 0);
  assert.equal(transform.targetSlotIndex, 0);
  const material = normalizePropertyDriver(driver('material', 'object-2', { sourceProperty: 'roughness', targetProperty: 'metalness', sourceSlotIndex: 2, targetSlotIndex: 3 }));
  assert.equal(material.sourceSlotIndex, 2);
  assert.equal(material.targetSlotIndex, 3);
});

test('creation enforces unique names, destination ownership and per-object limits', () => {
  const first = createPropertyDriverRecord({ ...driver('unused'), name: 'Follow' }, [], 'object-1');
  assert.equal(first.ok, true);
  const renamed = createPropertyDriverRecord({ ...driver('unused2'), name: 'Follow', targetProperty: 'location_z' }, first.drivers, 'object-1');
  assert.equal(renamed.driver.name, 'Follow 2');
  const duplicateDestination = createPropertyDriverRecord({ ...driver('unused3') }, first.drivers, 'object-1');
  assert.equal(duplicateDestination.ok, false);
  const invalidSelf = createPropertyDriverRecord({ ...driver('unused4', 'object-1') }, [], 'object-1');
  assert.equal(invalidSelf.ok, false);
  const many = Array.from({ length: PROPERTY_DRIVER_LIMITS.perObject }, (_, index) => driver(`d${index}`, `object-${index + 2}`, { targetProperty: ['location_x','location_y','location_z','rotation_x','rotation_y','rotation_z','scale_x','scale_y'][index] }));
  assert.equal(normalizePropertyDrivers(many, 'object-1').length, PROPERTY_DRIVER_LIMITS.perObject);
  assert.equal(createPropertyDriverRecord(driver('overflow','object-20',{targetProperty:'roughness'}), many, 'object-1').ok, false);
});

test('drivers can be updated, reordered and removed without mutating source records', () => {
  const a = driver('a', 'object-2');
  const b = driver('b', 'object-3', { targetProperty: 'location_z' });
  const updated = updatePropertyDriverRecord([a,b], 'a', { multiplier: 2, offset: 3, influence: 0.5 }, 'object-1');
  assert.equal(updated.changed, true);
  assert.equal(updated.driver.multiplier, 2);
  assert.equal(a.multiplier, 1);
  const moved = movePropertyDriverRecord(updated.drivers, 'a', 'down', 'object-1');
  assert.deepEqual(moved.drivers.map(item => item.id), ['b','a']);
  assert.equal(movePropertyDriverRecord([a,b], 'a', 'up', 'object-1').changed, false);
  const removed = removePropertyDriverRecord(moved.drivers, 'a', 'object-1');
  assert.deepEqual(removed.drivers.map(item => item.id), ['b']);
});

test('driver evaluation maps source through multiplier and offset, then blends by influence', () => {
  const record = driver('linear', 'object-2', { multiplier: 2, offset: 3, influence: 0.5 });
  assert.equal(evaluatePropertyDriver(4, 10, record), 10.5);
  assert.equal(evaluatePropertyDriver(-2, 0, driver('identity', 'object-2')), -2);
  assert.equal(evaluatePropertyDriver(4, 10, driver('disabled', 'object-2', { enabled: false })), 10);
  assert.equal(evaluatePropertyDriver(4, 10, driver('zero', 'object-2', { influence: 0 })), 10);
});

test('optional driver clamp applies before influence and preserves finite output', () => {
  const record = driver('clamp', 'object-2', { multiplier: 10, offset: 5, clampEnabled: true, min: -2, max: 8 });
  assert.equal(evaluatePropertyDriver(10, 0, record), 8);
  assert.equal(evaluatePropertyDriver(-10, 0, record), -2);
  assert.equal(evaluatePropertyDriver(Infinity, 3, record), 3);
  assert.equal(evaluatePropertyDriver(1, NaN, record), null);
});

test('combined dependency evaluation orders parent, constraint and driver dependencies', () => {
  const a = { id: 'object-1' }, b = { id: 'object-2' }, c = { id: 'object-3', parent: a };
  const constraints = new Map([[a, []], [b, []], [c, [{ type: 'copy_transforms', targetObjectId: 'object-2', enabled: true, influence: 1 }]]]);
  const drivers = new Map([[a, []], [b, []], [c, [driver('c-from-a', 'object-1')]]]);
  const order = buildObjectConstraintEvaluationOrder([c, b, a], object => object.id, object => constraints.get(object), object => drivers.get(object).map(item => item.sourceObjectId));
  assert.equal(order.ok, true);
  assert.ok(order.order.indexOf(a) < order.order.indexOf(c));
  assert.ok(order.order.indexOf(b) < order.order.indexOf(c));
});

test('combined driver and constraint dependency cycles reject before evaluation', () => {
  const a = { id: 'object-1' }, b = { id: 'object-2' };
  const constraints = new Map([[a, [{ type: 'copy_transforms', targetObjectId: 'object-2', enabled: true, influence: 1 }]], [b, []]]);
  const drivers = new Map([[a, []], [b, [driver('b-from-a', 'object-1')]]]);
  const order = buildObjectConstraintEvaluationOrder([a, b], object => object.id, object => constraints.get(object), object => drivers.get(object).map(item => item.sourceObjectId));
  assert.equal(order.ok, false);
  assert.match(order.reason, /cycle/i);
});
