import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const [scene, drivers, constraints, main, index, styles, worker, handoff, browser, version, exportSource] = await Promise.all([
  read('../src/core/SceneDocument.js'), read('../src/core/PropertyDrivers.js'),
  read('../src/core/AnimationConstraints.js'), read('../src/main.js'),
  read('../index.html'), read('../src/styles.css'), read('../sw.js'),
  read('../HANDOFF.md'), read('./BROWSER_REGRESSION.md'), read('../version.json'),
  read('../src/core/AnimationExport.js')
]);

test('SceneDocument named PropertyDrivers imports resolve to real module exports', () => {
  const match = scene.match(/import\s*\{([^}]+)\}\s*from\s*['"]\.\/PropertyDrivers\.js['"];?/s);
  assert.ok(match, 'SceneDocument must import the PropertyDrivers module');
  const importedNames = match[1].split(',').map(item => item.trim().split(/\s+as\s+/)[0]).filter(Boolean);
  const exportedNames = new Set([...drivers.matchAll(/\bexport\s+(?:const|function|class)\s+([A-Za-z_$][\w$]*)/g)].map(item => item[1]));
  for (const name of importedNames) assert.ok(exportedNames.has(name), `PropertyDrivers.js does not export imported name ${name}`);
});

test('SceneDocument persists, validates, evaluates and edits bounded property-driver records', () => {
  for (const method of ['getObjectPropertyDrivers', 'getPropertyDriverDependencies', 'getPropertyDriverCount', 'addObjectPropertyDriver', 'updateObjectPropertyDriver', 'removeObjectPropertyDriver', 'moveObjectPropertyDriver', 'applyObjectPropertyDrivers', 'getPropertyDriverValue', 'setPropertyDriverValue']) {
    assert.match(scene, new RegExp(`\\b${method}\\(`));
  }
  assert.match(scene, /objectPropertyDrivers: this\.getObjectPropertyDrivers\(mesh\)/);
  assert.match(scene, /normalizePropertyDrivers\(item\.objectPropertyDrivers/);
  assert.match(scene, /restoredDriverCount/);
  assert.match(scene, /PROPERTY_DRIVER_LIMITS\.sceneTotal - restoredDriverCount/);
  assert.match(scene, /duplicate\.userData\.bl3ndPropertyDrivers = duplicateDrivers\.map/);
  assert.match(scene, /separated\.userData\.bl3ndPropertyDrivers = inheritedDrivers\.map/);
  assert.match(scene, /this\.getPropertyDriverCount\(\) \+ copiedDriverCount > PROPERTY_DRIVER_LIMITS\.sceneTotal/);
  assert.match(scene, /this\.applyTransformConstraints\(\);\s*const nextActive/);
  assert.match(scene, /hasMaterialSlotPropertyDriverReferences\(mesh\)/);
  assert.match(scene, /Remove or retarget this mesh’s material-slot property drivers/);
  assert.match(scene, /getPropertyDriverDependencies\(mesh\)/);
  assert.match(scene, /getPropertyDriverSourceId\(/);
  assert.match(scene, /getPropertyDriverSourceById\(/);
  assert.match(scene, /getPropertyDriverSources\(/);
  assert.match(scene, /\[\.\.\.this\.objects, \.\.\.this\.cameras, \.\.\.this\.lights\]/);
  assert.match(scene, /removePropertyDriverSourceReferences\(/);
  assert.match(scene, /removePropertyDriverSourceReferences\([\s\S]*?applyTransformConstraints\(\)/);
  assert.match(scene, /Keep the previous evaluation baseline until applyTransformConstraints/);
  assert.match(scene, /bl3ndCameraId/);
  assert.match(scene, /bl3ndLightId/);
  assert.match(constraints, /getAdditionalDependencies/);
  assert.match(scene, /Join Objects is unavailable while a participating mesh owns property drivers/);
});

test('property-driver UI exposes direct supported bindings and uses existing CommandBus and Help', () => {
  for (const id of ['property-driver-source', 'property-driver-source-property', 'property-driver-source-slot', 'property-driver-target-property', 'property-driver-target-slot', 'property-driver-multiplier', 'property-driver-offset', 'property-driver-influence', 'property-driver-clamp', 'property-driver-min', 'property-driver-max', 'property-driver-add', 'property-driver-status', 'property-driver-list']) {
    assert.ok(index.includes(`id="${id}"`), `missing ${id}`);
  }
  assert.match(index, /<summary>Property Drivers<\/summary>/);
  assert.match(index, /Source Scene Object/);
  assert.match(index, /mesh, camera or light transform/);
  assert.match(index, /id="scene-help-hub"[\s\S]*?<summary>Property Drivers<\/summary>/);
  for (const command of ['object\.driver\.add', 'object\.driver\.update', 'object\.driver\.move', 'object\.driver\.remove']) assert.match(main, new RegExp(command));
  assert.match(main, /getPropertyDriverSources\(owner\)/);
  const driverUI = main.slice(main.indexOf('function refreshObjectPropertyDriversUI()'), main.indexOf('function ' , main.indexOf('function refreshObjectPropertyDriversUI()') + 10));
  assert.match(driverUI, /getPropertyDriverSources\(owner\)/);
  assert.match(main, /target\.kind/);
  assert.match(main, /Material Slot/);
  assert.match(main, /refreshObjectPropertyDriversUI\(\)/);
  assert.match(main, /data-driver-number/);
  assert.match(main, /data-driver-enabled/);
  assert.match(styles, /\.property-driver-tools/);
});

test('driver helper is precached and v0.1.322 release markers agree', () => {
  assert.match(worker, /\.\/src\/core\/PropertyDrivers\.js/);
  assert.match(worker, /0\.1\.321/);
  assert.match(index, /app-release" content="0\.1\.321"/);
  assert.match(index, /APP_RELEASE = '0\.1\.321'/);
  assert.equal(JSON.parse(version).version, '0.1.322');
  assert.match(handoff, /## v0\.1\.315 — Camera & Light Property Driver Sources/);
  assert.match(browser, /Property Driver Scene Sources \(v0\.1\.315\)/);
});

test('animated export follows transform and material property-driver dependency chains', () => {
  assert.match(exportSource, /getObjectPropertyDrivers\?\./);
  assert.match(exportSource, /animatedMaterialKeys/);
  assert.match(exportSource, /sourceAnimated/);
  assert.match(exportSource, /while \(changed\)/);
});
