import test from 'node:test';
import assert from 'node:assert/strict';
import { describeHistoryAction, formatHistoryLabel } from '../src/core/HistoryLabel.js';

test('history labels turn command IDs into human-readable modeling actions', () => {
  assert.equal(describeHistoryAction('object.add_primitive', { primitive: 'cube' }), 'Add Cube');
  assert.equal(describeHistoryAction('model.import', { file: { name: 'robot.glb' } }), 'Import Model · robot');
  assert.equal(describeHistoryAction('object.set_transform', { kind: 'position', axis: 'y' }), 'Set Position · Y');
  assert.equal(describeHistoryAction('object.set_material', { objectName: 'Cube' }), 'Adjust Material · Cube');
  assert.equal(describeHistoryAction('object.set_material_slot', { objectName: 'Cluster' }), 'Adjust Material Slot · Cluster');
  assert.equal(describeHistoryAction('object.set_texture_scale', { objectName: 'Ground' }), 'Adjust Texture Scale · Ground');
  assert.equal(describeHistoryAction('object.set_uv_mapping', { objectName: 'Cube' }), 'Change UV Mapping · Cube');
  assert.equal(describeHistoryAction('object.set_uv_transform', { objectName: 'Cube' }), 'Adjust UV Coordinates · Cube');
  assert.equal(describeHistoryAction('object.set_uv_corner_overrides', { objectName: 'Cube' }), 'Edit UV Islands · Cube');
  assert.equal(describeHistoryAction('object.normalize_uv_texel_density', { objectName: 'Cube' }), 'Normalize UV Texel Density · Cube');
  assert.equal(formatHistoryLabel('object.normalize_uv_texel_density'), 'Normalize UV Texel Density');
  assert.equal(describeHistoryAction('object.set_uv_island_pin', { pinned: true }), 'Pin UV Island');
  assert.equal(describeHistoryAction('object.set_uv_island_pin', { pinned: false }), 'Unpin UV Island');
  assert.equal(describeHistoryAction('object.set_uv_vertex_pin', { pinned: true }), 'Pin UV Vertex');
  assert.equal(describeHistoryAction('object.set_uv_vertex_pin', { pinned: false }), 'Unpin UV Vertex');
  assert.equal(describeHistoryAction('object.set_uv_seams', { objectName: 'Cube' }), 'Edit UV Seams · Cube');
  assert.equal(describeHistoryAction('scene.set_lighting'), 'Adjust Scene Lighting');
  assert.equal(describeHistoryAction('scene.water.add'), 'Add Water Surface');
  assert.equal(describeHistoryAction('object.set_ground_surface_preset', { preset: 'grass', objectName: 'Ground.001' }), 'Set Ground Preset · Grass · Ground.001');
  assert.equal(describeHistoryAction('object.set_ground_surface_layers', { profile: 'alpine', objectName: 'Ground.001' }), 'Set Ground Layers · Alpine · Ground.001');
  assert.equal(describeHistoryAction('scene.ground.reground_environment'), 'Reground Vegetation & Rocks');
  assert.equal(describeHistoryAction('scene.structure.add', { kind: 'wall' }), 'Add Wall');
  assert.equal(describeHistoryAction('scene.structure.add', { kind: 'platform' }), 'Add Platform');
  assert.equal(describeHistoryAction('scene.structure.add', { kind: 'pillar' }), 'Add Pillar');
  assert.equal(describeHistoryAction('object.set_structure_dimensions', { objectName: 'Wall.001' }), 'Adjust Structure Dimensions · Wall.001');
  assert.equal(describeHistoryAction('object.set_water_size'), 'Resize Water Surface');
  assert.equal(describeHistoryAction('object.set_water_animation'), 'Adjust Water Wave Motion');
  assert.equal(describeHistoryAction('scene.light.add', { type: 'spot' }), 'Add Spot Light');
  assert.equal(describeHistoryAction('scene.light.rename', { name: 'Key Spot' }), 'Rename Light · Key Spot');
  assert.equal(describeHistoryAction('scene.light.set_visibility', { light: { name: 'Softbox' }, visible: false }), 'Hide Light · Softbox');
  assert.equal(describeHistoryAction('scene.camera.rename', { name: 'Portrait' }), 'Rename Camera · Portrait');
  assert.equal(describeHistoryAction('scene.camera.set_guide_visibility', { camera: { name: 'Camera.001' }, visible: false }), 'Hide Camera Guide · Camera.001');
  assert.equal(describeHistoryAction('scene.camera.set_guide_visibility', { camera: { name: 'Camera.001' }, visible: true }), 'Show Camera Guide · Camera.001');
  assert.equal(describeHistoryAction('modifier.add', { type: 'mirror' }), 'Add Mirror Modifier');
  assert.equal(describeHistoryAction('sculpt.stroke'), 'Sculpt Stroke');
  assert.equal(describeHistoryAction('sculpt.stroke', { mesh: { name: 'Head' } }), 'Sculpt Stroke · Head');
  assert.equal(describeHistoryAction('object.rename', { name: 'Body' }), 'Rename Object · Body');
  assert.equal(describeHistoryAction('mesh.separate_faces'), 'Separate Faces');
  assert.equal(describeHistoryAction('mesh.bevel', { objectName: 'Body' }), 'Bevel Mesh · Body');
  assert.equal(describeHistoryAction('object.delete', { objectName: 'Camera' }), 'Delete Object · Camera');
  assert.equal(describeHistoryAction('modifier.add', { type: 'mirror', objectName: 'Head' }), 'Add Mirror Modifier · Head');
});

test('saved labels from earlier app versions are formatted without changing their stored text', () => {
  assert.equal(formatHistoryLabel('object.add_primitive'), 'Add Cube');
  assert.equal(formatHistoryLabel('mesh.subdivide'), 'Subdivide Mesh');
  assert.equal(formatHistoryLabel('mesh.bevel_confirm'), 'Apply Bevel');
  assert.equal(formatHistoryLabel('sculpt.stroke'), 'Sculpt Stroke');
  assert.equal(formatHistoryLabel('move transform'), 'Move Transform');
});


test('light shadow tuning actions receive distinct readable history labels', () => {
  const light = { name: 'Key Spot' };
  assert.equal(describeHistoryAction('scene.light.set', { light, settings: { shadowQuality: 'high' } }), 'Adjust Shadow Quality · Key Spot');
  assert.equal(describeHistoryAction('scene.light.set', { light, settings: { shadowBias: -0.001 } }), 'Adjust Shadow Bias · Key Spot');
  assert.equal(describeHistoryAction('scene.light.set', { light, settings: { shadowNormalBias: 0.04 } }), 'Adjust Shadow Normal Bias · Key Spot');
  assert.equal(describeHistoryAction('scene.light.set', { light, settings: { shadowRadius: 3 } }), 'Adjust Shadow Radius · Key Spot');
});


test('material image History labels distinguish the selected map channel', () => {
  assert.equal(describeHistoryAction('object.set_material_image', { channel: 'color', objectName: 'Ground' }), 'Set Base Color Image · Ground');
  assert.equal(describeHistoryAction('object.set_material_image', { channel: 'normal' }), 'Set Normal Image');
  assert.equal(describeHistoryAction('object.set_material_image', { channel: 'roughness' }), 'Set Roughness Image');
  assert.equal(describeHistoryAction('object.set_material_image', { channel: 'metalness' }), 'Set Metallic Image');
});

test('Smart UV unwrap has an explicit readable history label', () => {
  assert.equal(describeHistoryAction('object.smart_uv_unwrap'), 'Smart UV Unwrap');
});


test('UV island alignment receives a distinct readable History label', () => {
  assert.equal(describeHistoryAction('object.align_uv_island', { objectName: 'Cube' }), 'Align UV Island · Cube');
  assert.equal(formatHistoryLabel('object.align_uv_island'), 'Align UV Island');
});


test('UV boundary straightening receives a distinct readable History label', () => {
  assert.equal(describeHistoryAction('object.straighten_uv_boundary', { objectName: 'Cube' }), 'Straighten UV Boundary · Cube');
  assert.equal(formatHistoryLabel('object.straighten_uv_boundary'), 'Straighten UV Boundary');
});


test('UV boundary circularization receives a distinct readable History label', () => {
  assert.equal(describeHistoryAction('object.circularize_uv_boundary', { objectName: 'Cylinder' }), 'Circularize UV Boundaries · Cylinder');
  assert.equal(formatHistoryLabel('object.circularize_uv_boundary'), 'Circularize UV Boundaries');
});


test('Ground layer paint History identifies the independent biome mask being edited', () => {
  assert.equal(describeHistoryAction('object.paint_ground_surface_layer', { mode: 'paint', profile: 'natural', object: { name: 'Ground.001' } }), 'Paint Natural Layer Mask · Ground.001');
  assert.equal(describeHistoryAction('object.paint_ground_surface_layer', { mode: 'erase', profile: 'rocky', objectName: 'Ground.002' }), 'Erase Rocky Layer Mask · Ground.002');
  assert.equal(describeHistoryAction('object.paint_ground_surface_layer', { mode: 'erase' }), 'Erase Ground Layer Mask');
});
