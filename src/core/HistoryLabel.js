const LABELS = {
  'mesh.subdivide': 'Subdivide Mesh',
  'mesh.face_operation_confirm': 'Apply Extrude / Inset',
  'mesh.bevel_confirm': 'Apply Bevel',
  'mesh.loop_cut_confirm': 'Apply Loop Cut',
  'transform.modal_confirm': 'Apply Transform',
  'mesh.bevel': 'Bevel Mesh',
  'mesh.extrude_region': 'Extrude Faces',
  'mesh.inset': 'Inset Faces',
  'mesh.delete': 'Delete Mesh Elements',
  'mesh.dissolve': 'Dissolve Mesh Elements',
  'mesh.separate_faces': 'Separate Faces',
  'mesh.repair_topology': 'Repair Mesh Topology',
  'mesh.validate_topology': 'Validate Mesh Topology',
  'mesh.select_edge_loop': 'Select Edge Loop',
  'mesh.select_edge_ring': 'Select Edge Ring',
  'object.delete': 'Delete Object',
  'object.duplicate': 'Duplicate Objects',
  'object.rename': 'Rename Object',
  'object.set_transform': 'Set Object Transform',
  'object.set_origin': 'Set Object Origin',
  'cursor.to_selection': 'Move Cursor to Selection',
  'cursor.snap': 'Snap 3D Cursor',
  'object.set_material': 'Adjust Material',
  'object.set_material_slot': 'Adjust Material Slot',
  'object.set_material_image': 'Set Material Image',
  'object.set_texture_scale': 'Adjust Texture Scale',
  'object.set_uv_mapping': 'Change UV Mapping',
  'object.set_uv_transform': 'Adjust UV Coordinates',
  'object.set_uv_corner_overrides': 'Edit UV Islands',
  'object.normalize_uv_texel_density': 'Normalize UV Texel Density',
  'object.align_uv_island': 'Align UV Island',
  'object.straighten_uv_boundary': 'Straighten UV Boundary',
  'object.circularize_uv_boundary': 'Circularize UV Boundaries',
  'object.set_uv_seams': 'Edit UV Seams',
  'object.smart_uv_unwrap': 'Smart UV Unwrap',
  'scene.set_lighting': 'Adjust Scene Lighting',
  'scene.light.add': 'Add Light',
  'scene.light.set': 'Adjust Light',
  'scene.light.set_visibility': 'Change Light Visibility',
  'scene.light.rename': 'Rename Light',
  'scene.light.remove': 'Delete Light',
  'scene.camera.add': 'Add Camera',
  'scene.camera.set': 'Adjust Camera',
  'scene.camera.set_guide_visibility': 'Change Camera Guide Visibility',
  'scene.camera.rename': 'Rename Camera',
  'scene.camera.remove': 'Delete Camera',
  'scene.water.add': 'Add Water Surface',
  'object.set_water_size': 'Resize Water Surface',
  'object.set_water_animation': 'Adjust Water Wave Motion',
  'object.set_water_foam_strength': 'Adjust Water Crest Foam',
  'object.set_water_shoreline_foam_strength': 'Adjust Water Shoreline Foam',
  'object.set_water_shoreline_foam_width': 'Adjust Water Shoreline Foam Width',
  'object.set_water_shoreline_foam_patch_scale': 'Adjust Water Shoreline Foam Patch Size',
  'object.set_water_current': 'Adjust Water Current',
  'object.set_water_wave_choppiness': 'Adjust Water Wave Choppiness',
  'object.set_water_wave_length': 'Adjust Water Wave Length',
  'object.set_water_wave_profile_sharpness': 'Adjust Water Profile Sharpness',
  'object.set_water_wave_direction': 'Adjust Water Wave Direction',
  'object.set_water_wave_amplitude': 'Adjust Water Wave Amplitude',
  'object.set_water_wave_turbulence': 'Adjust Water Wave Turbulence',
  'object.set_water_wave_phase_offset': 'Adjust Water Wave Phase Offset',
  'object.set_vegetation_wind': 'Adjust Vegetation Wind',
  'object.set_ground_surface_preset': 'Set Ground Surface Preset',
  'object.set_ground_surface_layers': 'Adjust Ground Terrain Layers',
  'object.paint_ground_surface_layer': 'Paint Ground Layer Mask',
  'scene.ground.reground_environment': 'Reground Vegetation & Rocks',
  'scene.structure.add': 'Add Blockout Structure',
  'scene.tree.add': 'Add Tree',
  'scene.tree.scatter': 'Scatter Trees',
  'scene.grass.add': 'Add Grass Tuft',
  'scene.grass.scatter': 'Scatter Grass Tufts',
  'scene.rock.add': 'Add Rock',
  'scene.rock.scatter': 'Scatter Rocks',
  'scene.flower.add': 'Add Wildflower',
  'scene.flower.scatter': 'Scatter Wildflowers',
  'scene.biome.scatter': 'Create Biome',
  'object.set_tree_material_color': 'Change Tree Material Color',
  'object.set_structure_dimensions': 'Adjust Structure Dimensions',
  'object.set_selection_lock': 'Change Object Lock',
  'object.lock_active': 'Lock Object',
  'object.unlock_all': 'Unlock All Objects',
  'object.reveal_all': 'Show Hidden Objects',
  'sculpt.stroke': 'Sculpt Stroke',
  'sculpt.voxel_remesh': 'Voxel Remesh',
  'modifier.move': 'Reorder Modifiers',
  'modifier.move_to': 'Reorder Modifiers',
  'modifier.toggle': 'Toggle Modifier',
  'modifier.update': 'Adjust Modifier',
  'modifier.remove': 'Remove Modifier',
  'mode.set': 'Change Mode',
  'pivot.set': 'Change Pivot',
  'selection.tool.set': 'Change Selection Tool'
};

function withObjectContext(label, payload = {}) {
  const name = String(payload.objectName || '').trim();
  return name ? `${label} · ${name}` : label;
}

function titleWords(value) {
  return String(value || 'Change')
    .replace(/[._-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, character => character.toUpperCase());
}

export function describeHistoryAction(command, payload = {}) {
  const key = String(command || 'change');
  if (key === 'model.import') {
    const fileName = String(payload.fileName || payload.file?.name || '').replace(/\.[^.]+$/, '').trim();
    return fileName ? `Import Model · ${fileName}` : 'Import Model';
  }
  if (key === 'object.add_primitive') {
    const primitive = titleWords(payload.primitive || 'Cube');
    return `Add ${primitive}`;
  }
  if (key === 'object.rename') {
    const name = String(payload.name || '').trim();
    return name ? `Rename Object · ${name}` : withObjectContext('Rename Object', payload);
  }
  if (key === 'object.set_origin') return payload.mode === 'cursor' ? 'Set Origin to 3D Cursor' : 'Set Origin to Geometry Center';
  if (key === 'scene.camera.rename') {
    const name = String(payload.name || payload.camera?.name || '').trim();
    return name ? `Rename Camera · ${name}` : 'Rename Camera';
  }
  if (key === 'scene.camera.set_guide_visibility') {
    const action = payload.visible === false ? 'Hide' : 'Show';
    const name = String(payload.camera?.name || '').trim();
    return name ? `${action} Camera Guide · ${name}` : `${action} Camera Guide`;
  }
  if (key === 'scene.light.add') return `Add ${titleWords(payload.type || 'Point')} Light`;
  if (key === 'scene.light.set' && Object.prototype.hasOwnProperty.call(payload.settings || {}, 'castShadow')) {
    const action = payload.settings.castShadow === true ? 'Enable' : 'Disable';
    const name = String(payload.light?.name || '').trim();
    return name ? `${action} Light Shadows · ${name}` : `${action} Light Shadows`;
  }
  if (key === 'scene.light.set') {
    const settings = payload.settings || {};
    const settingName = Object.keys(settings).find(name => ['shadowQuality', 'shadowBias', 'shadowNormalBias', 'shadowRadius'].includes(name));
    if (settingName) {
      const labels = { shadowQuality: 'Shadow Quality', shadowBias: 'Shadow Bias', shadowNormalBias: 'Shadow Normal Bias', shadowRadius: 'Shadow Radius' };
      const name = String(payload.light?.name || '').trim();
      return name ? `Adjust ${labels[settingName]} · ${name}` : `Adjust ${labels[settingName]}`;
    }
  }
  if (key === 'scene.light.rename') {
    const name = String(payload.name || payload.light?.name || '').trim();
    return name ? `Rename Light · ${name}` : 'Rename Light';
  }
  if (key === 'scene.light.set_visibility') {
    const action = payload.visible === false ? 'Hide' : 'Show';
    const name = String(payload.light?.name || '').trim();
    return name ? `${action} Light · ${name}` : `${action} Light`;
  }
  if (key === 'object.paint_ground_surface_layer') {
    const action = payload.mode === 'erase' ? 'Erase' : 'Paint';
    const profile = ({ natural: 'Natural', alpine: 'Alpine', arid: 'Arid', rocky: 'Rocky' })[payload.profile];
    const layer = profile ? `${profile} Layer Mask` : 'Ground Layer Mask';
    const name = String(payload.object?.name || payload.objectName || '').trim();
    return name ? `${action} ${layer} · ${name}` : `${action} ${layer}`;
  }
  if (key === 'sculpt.stroke' || key === 'sculpt.voxel_remesh') {
    const objectName = String(payload.mesh?.name || payload.objectName || '').trim();
    const action = key === 'sculpt.stroke' ? 'Sculpt Stroke' : 'Voxel Remesh';
    return objectName ? `${action} · ${objectName}` : action;
  }
  if (key === 'object.set_material_image') {
    const channelLabels = { color: 'Base Color', normal: 'Normal', roughness: 'Roughness', metalness: 'Metallic' };
    const channel = channelLabels[payload.channel] || channelLabels.color;
    return withObjectContext(`Set ${channel} Image`, payload);
  }
  if (key === 'object.set_uv_island_pin') {
    return payload.pinned === false ? 'Unpin UV Island' : 'Pin UV Island';
  }
  if (key === 'object.set_uv_vertex_pin') {
    return payload.pinned === false ? 'Unpin UV Vertex' : 'Pin UV Vertex';
  }
  if (key === 'scene.structure.add') {
    const kind = titleWords(payload.kind || 'wall');
    return `Add ${kind}`;
  }
  if (key === 'scene.tree.add') {
    const kind = titleWords(payload.kind || 'pine');
    return `Add ${kind} Tree`;
  }
  if (key === 'scene.rock.add') {
    const kind = titleWords(payload.kind || 'boulder');
    return `Add ${kind}`;
  }
  if (key === 'scene.flower.add') {
    const kind = titleWords(payload.kind || 'daisy');
    return `Add ${kind}`;
  }
  if (key === 'scene.flower.scatter') {
    const count = Math.max(0, Math.min(36, Math.round(Number(payload.count) || 0)));
    const kind = payload.kind === 'mixed' || !payload.kind ? 'Mixed' : titleWords(payload.kind);
    return `Scatter ${count} ${kind} Flowers`;
  }
  if (key === 'scene.grass.scatter') return `Scatter ${Math.max(0, Math.trunc(Number(payload.count) || 0))} Grass Tufts`;
  if (key === 'scene.rock.scatter') {
    const count = Math.max(0, Math.min(24, Math.round(Number(payload.count) || 0)));
    const kind = payload.kind === 'mixed' || !payload.kind ? 'Mixed' : titleWords(payload.kind);
    return `Scatter ${count} ${kind} Rocks`;
  }
  if (key === 'scene.biome.scatter') {
    const name = titleWords(payload.biome || 'meadow');
    const count = Math.max(0, Math.min(48, Math.round(Number(payload.count) || 0)));
    return `Create ${name} Biome · ${count} Objects`;
  }
  if (key === 'scene.tree.scatter') {
    const count = Math.max(2, Math.min(24, Math.round(Number(payload.count) || 12)));
    const kind = payload.kind === 'mixed' || !payload.kind ? 'Mixed' : titleWords(payload.kind);
    return `Scatter ${count} ${kind} Trees`;
  }
  if (key === 'object.set_tree_material_color') {
    const slot = titleWords(payload.slot || 'foliage');
    const name = String(payload.object?.name || payload.objectName || '').trim();
    return name ? `Set Tree ${slot} Color · ${name}` : `Set Tree ${slot} Color`;
  }
  if (key === 'object.set_ground_surface_preset') {
    const preset = titleWords(payload.preset || 'neutral');
    const name = String(payload.objectName || '').trim();
    return name ? `Set Ground Preset · ${preset} · ${name}` : `Set Ground Preset · ${preset}`;
  }
  if (key === 'object.set_ground_surface_layers') {
    const profile = titleWords(payload.profile || 'off');
    const name = String(payload.objectName || '').trim();
    return name ? `Set Ground Layers · ${profile} · ${name}` : `Set Ground Layers · ${profile}`;
  }
  if (key === 'object.set_structure_dimensions') {
    const name = String(payload.objectName || '').trim();
    return name ? `Adjust Structure Dimensions · ${name}` : 'Adjust Structure Dimensions';
  }
  if (key === 'object.set_transform') {
    const kind = titleWords(payload.kind || 'Transform');
    const axis = String(payload.axis || '').toUpperCase();
    return withObjectContext(`Set ${kind}${axis ? ` · ${axis}` : ''}`, payload);
  }
  if (key === 'modifier.add') return withObjectContext(`Add ${titleWords(payload.type || 'Modifier')} Modifier`, payload);
  if (key === 'modifier.remove' || key === 'modifier.toggle' || key === 'modifier.update') {
    const action = key.split('.')[1];
    const verb = action === 'remove' ? 'Remove' : action === 'toggle' ? 'Toggle' : 'Adjust';
    return withObjectContext(`${verb} ${titleWords(payload.type || 'Modifier')} Modifier`, payload);
  }
  const label = LABELS[key] || titleWords(key);
  return (key.startsWith('mesh.') || key.startsWith('modifier.') || key === 'object.delete' || key === 'object.set_material' || key === 'object.set_material_slot' || key === 'object.set_material_image' || key === 'object.set_texture_scale' || key === 'object.set_uv_mapping' || key === 'object.set_uv_transform' || key === 'object.set_uv_corner_overrides' || key === 'object.normalize_uv_texel_density' || key === 'object.align_uv_island' || key === 'object.straighten_uv_boundary' || key === 'object.circularize_uv_boundary' || key === 'object.set_uv_seams' || key === 'object.smart_uv_unwrap' || key === 'object.set_selection_lock' || key === 'object.lock_active')
    ? withObjectContext(label, payload) : label;
}

export function formatHistoryLabel(label) {
  const value = String(label || 'Change').trim();
  if (!value) return 'Change';
  if (LABELS[value]) return LABELS[value];
  if (value.includes('.')) return describeHistoryAction(value);
  return titleWords(value);
}
