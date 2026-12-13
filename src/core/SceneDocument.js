import * as THREE from 'three';
import { HalfEdgeMesh } from './HalfEdgeMesh.js';
import { resolveObjectSelection, resolveRestoredObjectSelection } from './ObjectSelection.js';
import { getDuplicableObjects, makeDuplicateObjectName } from './ObjectDuplicate.js';
import { separateSelectedFaceGroup } from './MeshSeparation.js';
import { commitSeparatedFaceGroup } from './MultiObjectSeparation.js';
import { makeUniqueObjectName } from './ObjectRename.js';
import { DEFAULT_SCENE_COLLECTION_ID, DEFAULT_SCENE_COLLECTION_NAME, MAX_SCENE_COLLECTIONS, MAX_SCENE_COLLECTION_DEPTH, normalizeSceneCollections, makeUniqueSceneCollectionName, resolveSceneCollectionId, getSceneCollectionDepth, setSceneCollectionParent, deleteSceneCollectionRecord } from './SceneCollections.js';
import { deleteAnimationGraphKeyframes as buildAnimationGraphKeyframesDelete, deleteAnimationGraphKeyGroups as buildAnimationGraphKeyGroupsDelete, duplicateAnimationGraphKeyframes as buildAnimationGraphKeyframesDuplicate, duplicateAnimationGraphKeyGroups as buildAnimationGraphKeyGroupsDuplicate, moveAnimationGraphKeyframes as buildAnimationGraphKeyframesMove, moveAnimationGraphKeyGroups as buildAnimationGraphKeyGroupsMove, pasteAnimationGraphKeyframes as buildAnimationGraphKeyframesPaste, transformAnimationGraphKeyframeValues as buildAnimationGraphKeyframeValues, transformAnimationGraphKeyValueGroups as buildAnimationGraphKeyValueGroups, setAnimationGraphCurveHandle as buildAnimationGraphCurveHandle, resetAnimationGraphCurveHandles as buildAnimationGraphCurveHandleReset, setAnimationGraphHandleMode as buildAnimationGraphHandleMode } from './AnimationGraphEditor.js';
import { getWorldPreservingLocalTransform, getSceneObjectDepth, isObjectAncestor, isObjectHierarchyVisible, normalizeObjectParentIndices } from './ObjectParenting.js';
import { buildJoinObjectsCandidate, faceMaterialTopologySignature } from './JoinObjects.js';
import { assignSelectedFacesToMaterialSlot as buildFaceMaterialAssignment, resolveFacesForMaterialSlot } from './FaceMaterialAssignment.js';
import { MAX_MATERIAL_SLOTS, resolveMaterialSlotMutation, remapFaceMaterialSlotAssignments } from './MaterialSlotManagement.js';
import { yieldToMainThread } from './SnapshotStream.js';
import { buildRestoredGeometryDataCooperatively, hydrateHalfEdgeMeshCooperatively } from './CooperativeRestore.js';
import { applyMaterialSettings, applyMaterialSlotSettings, inspectMaterialCapabilities, materialTargets, normalizeMaterialSettings, readMaterialSlotSettings, readMaterialSlotSettingsList } from './MaterialSettings.js';
import { evaluateMaterialKeyframes, getMaterialKeyframeAt, insertMaterialKeyframe, moveMaterialKeyframe, normalizeMaterialAnimationTracks, normalizeMaterialKeyframes, removeMaterialKeyframe, setMaterialKeyframeInterpolation } from './MaterialAnimation.js';
import { applyMaterialImageTexture, getMaterialImageTextureRecords, materialImageRecordBytes, normalizeMaterialImageRecord, normalizeMaterialImageChannel, MATERIAL_IMAGE_CHANNELS, MATERIAL_IMAGE_LIMITS } from './MaterialImageTexture.js';
import { DEFAULT_SCENE_LIGHTING, normalizeSceneLighting, sameSceneLighting } from './SceneLighting.js';
import { GROUND_COVER_DEFAULTS, normalizeGroundCoverSettings } from './GroundCoverInstances.js';
import { normalizeCameraObjectSettings, sameCameraObjectSettings, serializeCameraObject } from './CameraObject.js';
import { normalizeSceneLightSettings, resolveSceneLightShadowSettings, sameSceneLightSettings, serializeSceneLight } from './SceneLightObject.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';
import { GROUND_CONTACT_OFFSET, GROUND_DEFAULT_SIZE, GROUND_MATERIAL_COLOR, GROUND_TERRAIN_PROFILE, GROUND_TERRAIN_HEIGHT_LIMIT, applyGroundTerrainDisplacement, applyGroundTerrainRelief, buildGroundRepositionPlan, buildGroundSurfaceLayerColors, getGroundTerrainDefaults, getGroundPlacement, getGroundSurfacePreset, getGroundSurfaceSegments, inferGroundSurfacePreset, isGroundObject, normalizeGroundSize, normalizeGroundSurfaceLayerControls, normalizeGroundSurfaceLayerSettings, normalizeGroundSurfacePreset, normalizeGroundTerrainShape, normalizeGroundTerrainSettings, readGroundSize, resizeGroundObject, sampleGroundSurfaceAt } from './GroundObject.js';
import { WATER_ANIMATION_DEFAULT_ENABLED, WATER_ANIMATION_DEFAULT_SPEED, WATER_FOAM_DEFAULT_STRENGTH, WATER_SHORELINE_FOAM_DEFAULT_STRENGTH, WATER_SHORELINE_FOAM_DEFAULT_WIDTH, WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE, WATER_CURRENT_DEFAULT_DIRECTION, WATER_CURRENT_DEFAULT_STRENGTH, WATER_WAVE_CHOPPINESS_DEFAULT, WATER_WAVE_LENGTH_DEFAULT, WATER_WAVE_PROFILE_SHARPNESS_DEFAULT, WATER_WAVE_DIRECTION_DEFAULT, WATER_WAVE_AMPLITUDE_DEFAULT, WATER_WAVE_TURBULENCE_DEFAULT, WATER_WAVE_PHASE_OFFSET_DEFAULT, WATER_DEFAULT_SIZE, WATER_MATERIAL_COLOR, applyWaterWaveDisplacement, getWaterPlacement, getWaterSurfaceSegments, isWaterObject, normalizeWaterSize, readWaterAnimationSettings, readWaterSize, resizeWaterObject, setWaterAnimationSettings } from './WaterObject.js';
import { STRUCTURE_DEFAULTS, normalizeStructureDimensions, normalizeStructureKind, isStructureObject, readStructureDimensions, resizeStructureObject } from './StructureObject.js';
import { TREE_DEFAULTS, normalizeTreeKind, generateTreeScatterLayout, normalizeTreeScatterOptions, isTreeObject, createTreeGeometry, createTreeMaterials, applyTreeMaterialGroups, readTreeMaterialColors } from './TreeObject.js';
import { createGrassGeometry, generateGrassScatterLayout, isGrassObject, normalizeGrassScatterOptions } from './GrassObject.js';
import { ROCK_DEFAULTS, createRockGeometry, generateRockScatterLayout, isRockObject, normalizeRockKind, normalizeRockScatterOptions, rockMaterialColor } from './RockObject.js';
import { FLOWER_DEFAULTS, applyFlowerMaterialGroups, createFlowerGeometry, createFlowerMaterials, generateFlowerScatterLayout, isFlowerObject, normalizeFlowerKind, normalizeFlowerScatterOptions } from './FlowerObject.js';
import { VEGETATION_WIND_DEFAULTS, deriveVegetationWindSeed, readVegetationWindSettings, setVegetationWindSettings } from './VegetationWind.js';
import { generateBiomeScatterLayout, normalizeBiomeScatterOptions } from './BiomeScatter.js';
import { createEnvironmentMaterial, applyEnvironmentTextureSet, getEnvironmentTextureSet, normalizeEnvironmentPattern, normalizeEnvironmentTextureScale, applyEnvironmentUVs } from './EnvironmentMaterials.js';
import { applyBoxUVs, applyCylinderUVs, applyPlanarUVs, applySphereUVs, applyUVCornerOverrides, applyUVTransform, calculateBoxUVBounds, calculateCylinderUVBounds, calculatePlanarUVBounds, calculateSphereUVBounds, normalizeBoxUVBounds, normalizeCylinderUVBounds, normalizePlanarUVBounds, normalizeSphereUVBounds, normalizeUVCornerOverrides, normalizeUVMapping, normalizeUVTransform, retargetUVCornerTransform, readUVCornerCoordinates, isDefaultUVTransform } from './UVMapping.js';
import { generateSmartUVLayout } from './UVSmartUnwrap.js';
import { applyGroundSurfaceLayerUVs, createGroundSurfaceLayerMap, createGroundSurfaceLayerRoughnessMap } from './GroundSurfaceLayerTexture.js';
import { applyGroundSurfacePaintStroke, getGroundSurfacePaintMask, normalizeGroundSurfacePaintMask, normalizeGroundSurfacePaintMasks, serializeGroundSurfacePaintMasks, setGroundSurfacePaintMask } from './GroundSurfaceLayerPaint.js';
import { normalizeUVPinnedTriangles, updateUVPinnedTriangles } from './UVIslandPins.js';
import { normalizeUVVertexPins, updateUVVertexPins } from './UVVertexPins.js';
import { addOriginOffsets, addTextureSpaceOffset, getObjectOriginOffset, hasValidOriginPositions, normalizeTextureSpaceOffset } from './ObjectOrigin.js';
import { averageSelectionPoints, getEditSelectionLocalCenters } from './SelectionCenter.js';
import { resolveEditModeMeshes } from './MultiObjectEditMode.js';
import { ANIMATION_MAX_TRACKS, DEFAULT_ANIMATION_SETTINGS, evaluateTransformKeyframes, getTransformKeyframeAt, insertTransformKeyframe, moveTransformKeyframe, normalizeAnimationSettings, normalizeTransformKeyframes, removeTransformKeyframe, setTransformKeyframeInterpolation } from './AnimationTimeline.js';
import { ANIMATION_ACTION_LIMITS, createAnimationActionRecord, deleteAnimationActionRecord, duplicateAnimationActionRecord, normalizeAnimationActions, renameAnimationActionRecord } from './AnimationActions.js';
import { getAnimationActionPlaybackFrame, normalizeAnimationActionPlayback, normalizeMaterialActionPlaybacks } from './AnimationActionPlayback.js';
import { ANIMATION_NLA_LIMITS, appendAnimationNLAStrip, countAnimationNLAStrips, createAnimationNLAMetaStrip, createAnimationNLATransition, getAnimationNLAMetaStripSceneFrame, getAnimationNLAMetaStripSourceFrame, getAnimationNLAMetaStripTimelineEndFrame, getAnimationNLAStripActionFrame, getAnimationNLAStripChannelInfluences, getAnimationNLAStripInfluence, getAnimationNLAStripTimelineEndFrame, getAnimationNLATransitionProgress, blendAnimationNLATransform, blendAnimationNLAMaterial, mixAnimationNLATransform, mixAnimationNLAMaterial, normalizeAnimationNLATracks, removeAnimationNLAStrip, removeAnimationNLAStripInfluenceKey as removeNlaStripInfluenceKey, removeAnimationNLATransition, setAnimationNLAStripInfluenceKey as setNlaStripInfluenceKey, setAnimationNLAStripInfluenceHandle as setNlaStripInfluenceHandle, setAnimationNLAStripInfluenceHandleMode as setNlaStripInfluenceHandleMode, ungroupAnimationNLAMetaStrip, updateAnimationNLAMetaStrip, updateAnimationNLAStrip, updateAnimationNLATransition } from './AnimationNLA.js';
import { ANIMATION_MOTION_PATH_LIMITS, buildAnimationMotionPathSamples, normalizeAnimationMotionPathSettings } from './AnimationMotionPaths.js';
import { ANIMATION_BAKE_LIMITS, buildAnimationBakeFrames } from './AnimationBake.js';
import { OBJECT_CONSTRAINT_TYPES, applyObjectChildOfConstraint, applyObjectCopyConstraint as applyObjectCopyConstraintTransform, applyObjectLimitConstraint, applyObjectTrackToConstraint, deriveObjectCopyConstraintOffset, buildObjectConstraintEvaluationOrder, createObjectConstraintRecord, normalizeConstraintTransform, normalizeObjectConstraints, moveObjectConstraintRecord, removeObjectConstraintRecord, updateObjectConstraintRecord } from './AnimationConstraints.js';
import { PROPERTY_DRIVER_LIMITS, createPropertyDriverRecord, evaluatePropertyDriver, getPropertyDriverPropertyInfo, normalizePropertyDrivers, movePropertyDriverRecord, removePropertyDriverRecord, updatePropertyDriverRecord } from './PropertyDrivers.js';
import { ARMATURE_LIMITS, addArmatureBoneRecord, buildArmatureBoneEvaluationOrder, createArmatureRecord, normalizeArmatureRecord, normalizeArmatureRecords, reparentArmatureBoneRecord, removeArmatureBoneRecord, updateArmatureBoneRecord, updateArmatureRecord } from './ArmatureRig.js';
import { assignVertexGroupWeights, createVertexGroupRecord, getVertexGroupTopologySignature, getVertexGroupWeightedVertices, normalizeVertexGroupState, remapVertexGroupStateForFaces, removeVertexGroupRecord, updateVertexGroupRecord } from './VertexGroups.js';
import { deformVertexPositionsCPU, getSkinningBindingKey, normalizeInverseBindMatrix } from './Skinning.js';
import { createTwoBoneIKConstraintRecord, removeTwoBoneIKConstraintRecord, solveTwoBoneIK, updateTwoBoneIKConstraintRecord } from './BoneIK.js';
import { BONE_ANIMATION_LIMITS, evaluateBoneAnimationKeyframes, insertBoneAnimationKeyframe, removeBoneAnimationKeyframe } from './BoneAnimation.js';
import { BONE_ANIMATION_NLA_LIMITS, appendBoneAnimationNLAStrip, createBoneAnimationActionRecord, deleteBoneAnimationActionRecord, evaluateBoneAnimationNLA, removeBoneAnimationNLAEnvelopeKey, moveBoneAnimationNLAEnvelopeKey, removeBoneAnimationNLAStrip, renameBoneAnimationActionRecord, setBoneAnimationNLAEnvelopeKey, updateBoneAnimationNLAStrip } from './BoneAnimationNLA.js';

RectAreaLightUniformsLib.init();

const DEFAULT_MATERIAL = () => new THREE.MeshStandardMaterial({ color: 0xc8cbd0, roughness: 0.64, metalness: 0.08, flatShading: true, side: THREE.DoubleSide });

function cloneMaterialForSlot(source, name) {
  if (!source || typeof source.clone !== 'function') throw new TypeError('The active material cannot be duplicated safely.');
  const clone = source.clone();
  try {
    for (const key of Object.keys(source)) {
      const value = source[key];
      if (value?.isTexture && typeof value.clone === 'function') clone[key] = value.clone();
    }
    clone.name = name;
    clone.userData ||= {};
    return clone;
  } catch (error) {
    disposeClonedMaterial(clone);
    throw error;
  }
}

function disposeClonedMaterial(material) {
  if (!material) return;
  const seen = new Set();
  for (const value of Object.values(material)) {
    if (!value?.isTexture || seen.has(value)) continue;
    seen.add(value);
    if (value.userData?.bl3ndImageChannel) value.dispose?.();
  }
  material.dispose?.();
}

function getMaterialSlotTextureSet(material) {
  const textures = new Set();
  for (const value of Object.values(material || {})) if (value?.isTexture) textures.add(value);
  return textures;
}

function uvCornerTopologySignature(positions, indices) {
  if (!positions || !indices) return null;
  let hash = 2166136261;
  for (const source of [positions, indices]) {
    const bytes = new Uint8Array(source.buffer, source.byteOffset, source.byteLength);
    for (let index = 0; index < bytes.length; index++) { hash ^= bytes[index]; hash = Math.imul(hash, 16777619); }
  }
  return `${positions.length}:${indices.length}:${hash >>> 0}`;
}

function getUVCornerTopologySignature(hem) {
  if (!hem?.toBufferGeometry) return null;
  const buffers = hem.toBufferGeometry();
  return uvCornerTopologySignature(buffers.positions, buffers.indices);
}

function applyFaceMaterialGroups(geometry, hem, faceMaterialIndices, materialCount) {
  if (!geometry?.addGroup || !Array.isArray(faceMaterialIndices) || faceMaterialIndices.length !== hem?.faces?.length || materialCount < 1) return false;
  const groups = [];
  let cursor = 0;
  let activeMaterial = null;
  let runStart = 0;
  for (let faceId = 0; faceId < hem.faces.length; faceId++) {
    const materialIndex = faceMaterialIndices[faceId];
    if (!Number.isInteger(materialIndex) || materialIndex < 0 || materialIndex >= materialCount) return false;
    const indexCount = hem.triangulateFace(faceId).length * 3;
    if (indexCount < 3) return false;
    if (activeMaterial === null) { activeMaterial = materialIndex; runStart = cursor; }
    else if (materialIndex !== activeMaterial) {
      groups.push({ start: runStart, count: cursor - runStart, materialIndex: activeMaterial });
      activeMaterial = materialIndex; runStart = cursor;
    }
    cursor += indexCount;
  }
  if (cursor !== geometry.index?.count) return false;
  if (activeMaterial !== null) groups.push({ start: runStart, count: cursor - runStart, materialIndex: activeMaterial });
  geometry.clearGroups();
  for (const group of groups) geometry.addGroup(group.start, group.count, group.materialIndex);
  return true;
}

function uvSeamEdgeKey(a, b) {
  const first = Math.min(a, b), second = Math.max(a, b);
  return `${first}:${second}`;
}

function normalizeUVSeamEdges(value, hem) {
  if (!Array.isArray(value) || !hem?.edges?.length) return [];
  const valid = new Set(hem.edges.map(edge => uvSeamEdgeKey(edge.vertices[0], edge.vertices[1])));
  const seen = new Set();
  const result = [];
  for (const pair of value) {
    if (!Array.isArray(pair) || pair.length !== 2) continue;
    const a = Number(pair[0]), b = Number(pair[1]);
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 0 || b < 0 || a >= hem.positions.length || b >= hem.positions.length || a === b) continue;
    const first = Math.min(a, b), second = Math.max(a, b);
    const key = uvSeamEdgeKey(first, second);
    if (!valid.has(key) || seen.has(key)) continue;
    seen.add(key);
    result.push([first, second]);
  }
  result.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  return result;
}


function makeLightGuideGeometry(settings) {
  const positions = [];
  const addLine = (a, b) => positions.push(...a, ...b);
  if (settings.type === 'point') {
    const radius = 0.22;
    const segments = 12;
    for (let plane = 0; plane < 3; plane++) {
      for (let index = 0; index < segments; index++) {
        const first = index / segments * Math.PI * 2;
        const second = (index + 1) / segments * Math.PI * 2;
        const point = angle => {
          const a = Math.cos(angle) * radius, b = Math.sin(angle) * radius;
          return plane === 0 ? [a, b, 0] : plane === 1 ? [a, 0, b] : [0, a, b];
        };
        addLine(point(first), point(second));
      }
    }
  } else if (settings.type === 'spot') {
    const length = Math.min(settings.distance > 0 ? settings.distance : 6, 1000);
    const radius = Math.tan(settings.angle) * length;
    const segments = 16;
    const ring = [];
    for (let index = 0; index < segments; index++) {
      const angle = index / segments * Math.PI * 2;
      ring.push([Math.cos(angle) * radius, Math.sin(angle) * radius, -length]);
      addLine([0, 0, 0], ring.at(-1));
    }
    for (let index = 0; index < segments; index++) addLine(ring[index], ring[(index + 1) % segments]);
  } else {
    const halfWidth = settings.width / 2, halfHeight = settings.height / 2;
    const corners = [[-halfWidth, -halfHeight, 0], [halfWidth, -halfHeight, 0],
      [halfWidth, halfHeight, 0], [-halfWidth, halfHeight, 0]];
    for (let index = 0; index < 4; index++) addLine(corners[index], corners[(index + 1) % 4]);
    addLine([-halfWidth * 0.35, 0, 0], [halfWidth * 0.35, 0, 0]);
    addLine([0, -halfHeight * 0.35, 0], [0, halfHeight * 0.35, 0]);
    addLine([0, 0, 0], [0, 0, -Math.max(0.25, Math.min(settings.width, settings.height) * 0.35)]);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeBoundingSphere();
  return geometry;
}

function updateLightGuide(helper, light, settings) {
  for (const child of [...helper.children]) {
    helper.remove(child);
    child.geometry?.dispose?.();
    for (const material of Array.isArray(child.material) ? child.material : [child.material]) material?.dispose?.();
  }
  const material = new THREE.LineBasicMaterial({ color: 0xffcf91, transparent: true, opacity: 0.9, depthWrite: false });
  material.toneMapped = false;
  const lines = new THREE.LineSegments(makeLightGuideGeometry(settings), material);
  lines.name = `${settings.name} Guide Shape`;
  lines.userData.bl3ndSceneLight = light;
  lines.renderOrder = 1001;
  lines.frustumCulled = false;
  helper.add(lines);
  helper.name = `${settings.name} Guide`;
  helper.userData.bl3ndLightHelper = true;
  helper.userData.bl3ndSceneLight = light;
  helper.position.copy(light.position);
  helper.quaternion.copy(light.quaternion);
  helper.visible = settings.visible !== false;
  helper.updateMatrixWorld(true);
}

function updateSpotTarget(light, target, settings) {
  if (!target || settings.type !== 'spot') return;
  const direction = new THREE.Vector3(0, 0, -1).applyEuler(light.rotation).normalize();
  target.position.copy(light.position).addScaledVector(direction, Math.max(1, settings.distance || 6));
  target.updateMatrixWorld(true);
}

function applySceneLightSettings(light, helper, target, settings, deviceTier = 'Mobile') {
  light.name = settings.name;
  light.position.fromArray(settings.position);
  light.rotation.order = 'XYZ';
  light.rotation.set(...settings.rotation);
  light.color.set(settings.color);
  light.intensity = settings.intensity;
  light.visible = settings.visible !== false;
  const shadow = resolveSceneLightShadowSettings(settings, { deviceTier });
  light.castShadow = shadow.enabled;
  if (shadow.supported && light.shadow) {
    light.shadow.mapSize.set(shadow.mapSize, shadow.mapSize);
    light.userData.bl3ndShadowQuality = settings.shadowQuality;
    light.shadow.bias = shadow.bias;
    light.shadow.normalBias = shadow.normalBias;
    light.shadow.radius = shadow.radius;
    light.shadow.camera.near = shadow.near;
    light.shadow.camera.far = shadow.far;
    if (settings.type === 'spot') light.shadow.camera.fov = THREE.MathUtils.radToDeg(settings.angle * 2);
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.needsUpdate = true;
  }
  if (settings.type === 'point' || settings.type === 'spot') {
    light.distance = settings.distance;
    light.decay = settings.decay;
  }
  if (settings.type === 'spot') {
    light.angle = settings.angle;
    light.penumbra = settings.penumbra;
    updateSpotTarget(light, target, settings);
  }
  if (settings.type === 'area') {
    light.width = settings.width;
    light.height = settings.height;
  }
  light.updateMatrixWorld(true);
  updateLightGuide(helper, light, settings);
}


function groundMaterialList(mesh) {
  return (Array.isArray(mesh?.material) ? mesh.material : [mesh?.material]).filter(Boolean);
}

function clearGroundSurfaceLayerMap(mesh, { fallbackVertexColors = true } = {}) {
  if (!mesh?.userData || !Array.isArray(mesh.material) && !mesh.material) return false;
  const composite = mesh.userData.bl3ndGroundSurfaceLayerCompositeMap;
  const roughnessComposite = mesh.userData.bl3ndGroundSurfaceLayerRoughnessMap;
  const normalComposite = mesh.userData.bl3ndGroundSurfaceLayerNormalMap;
  const sourceMap = mesh.userData.bl3ndGroundSurfaceLayerSourceMap;
  const sourceRoughnessMap = mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap;
  const sourceNormalMap = mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap;
  if (composite || roughnessComposite || normalComposite) {
    for (const target of groundMaterialList(mesh)) {
      if (composite && target.map === composite) target.map = sourceMap || null;
      if (roughnessComposite && target.roughnessMap === roughnessComposite) target.roughnessMap = sourceRoughnessMap || null;
      if (normalComposite && target.normalMap === normalComposite) target.normalMap = sourceNormalMap || null;
      if (fallbackVertexColors && composite) target.vertexColors = true;
      target.needsUpdate = true;
    }
    composite?.dispose?.();
    roughnessComposite?.dispose?.();
    normalComposite?.dispose?.();
    delete mesh.userData.bl3ndGroundSurfaceLayerCompositeMap;
    delete mesh.userData.bl3ndGroundSurfaceLayerRoughnessMap;
    delete mesh.userData.bl3ndGroundSurfaceLayerNormalMap;
  }
  return Boolean(composite || roughnessComposite || normalComposite);
}

function applyGroundSurfaceLayerMap(THREE, mesh, geometry, settings) {
  if (!isGroundObject(mesh) || !settings || settings.profile === 'off' || settings.strength <= 0) {
    for (const target of groundMaterialList(mesh)) {
      if (target.vertexColors) { target.vertexColors = false; target.needsUpdate = true; }
    }
    return false;
  }
  const targets = groundMaterialList(mesh);
  const target = targets[0];
  if (!target) return false;
  const size = normalizeGroundSize(mesh.userData.bl3ndGroundBaseSize);
  const paintMask = settings.paintMask || null;
  const sourceMap = mesh.userData.bl3ndGroundSurfaceLayerSourceMap || target.map;
  const sourceRoughnessMap = mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap || target.roughnessMap;
  const sourceNormalMap = mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap || target.normalMap;
  let colorApplied = false;
  let reusableRoughnessField = null;
  let reusableNormalField = null;
  if (sourceMap) {
    mesh.userData.bl3ndGroundSurfaceLayerSourceMap = sourceMap;
    const texture = createGroundSurfaceLayerMap(THREE, sourceMap, geometry, {
      ...settings,
      includeRoughnessField: Boolean(sourceRoughnessMap),
      includeNormalField: Boolean(sourceNormalMap),
      size,
      textureScale: normalizeEnvironmentTextureScale(mesh.userData.bl3ndTextureScale, 1)
    });
    if (texture) {
      reusableRoughnessField = texture.userData?.bl3ndGroundSurfaceLayerRoughnessField || null;
      if (texture.userData) {
        delete texture.userData.bl3ndGroundSurfaceLayerRoughnessField;
        reusableNormalField = texture.userData.bl3ndGroundSurfaceLayerNormalHeightField || null;
        delete texture.userData.bl3ndGroundSurfaceLayerNormalHeightField;
      }
      mesh.userData.bl3ndGroundSurfaceLayerCompositeMap = texture;
      for (const item of targets) {
        item.map = texture;
        if (item.vertexColors !== false) item.vertexColors = false;
        item.needsUpdate = true;
      }
      colorApplied = true;
    }
  }
  if (sourceRoughnessMap) {
    mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = sourceRoughnessMap;
    const roughnessTexture = createGroundSurfaceLayerRoughnessMap(THREE, sourceRoughnessMap, geometry, {
      ...settings,
      size,
      paintMask,
      field: reusableRoughnessField,
      textureScale: normalizeEnvironmentTextureScale(mesh.userData.bl3ndTextureScale, 1)
    });
    if (roughnessTexture) {
      mesh.userData.bl3ndGroundSurfaceLayerRoughnessMap = roughnessTexture;
      for (const item of targets) {
        item.roughnessMap = roughnessTexture;
        item.needsUpdate = true;
      }
    }
  }
  if (sourceNormalMap) {
    mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap = sourceNormalMap;
    const normalTexture = createGroundSurfaceLayerNormalMap(THREE, sourceNormalMap, geometry, {
      ...settings,
      size,
      paintMask,
      field: reusableNormalField,
      textureScale: normalizeEnvironmentTextureScale(mesh.userData.bl3ndTextureScale, 1)
    });
    if (normalTexture) {
      mesh.userData.bl3ndGroundSurfaceLayerNormalMap = normalTexture;
      for (const item of targets) {
        item.normalMap = normalTexture;
        item.needsUpdate = true;
      }
    }
  }
  if (!colorApplied) {
    for (const item of targets) {
      if (item.vertexColors !== true) { item.vertexColors = true; item.needsUpdate = true; }
    }
  }
  return colorApplied;
}

export class SceneDocument {
  constructor(scene, { deviceTier = 'Mobile' } = {}) {
    this.scene = scene;
    this.shadowDeviceTier = String(deviceTier).toLowerCase() === 'pc' ? 'PC' : 'Mobile';
    this.content = new THREE.Group(); this.content.name = 'Scene Objects'; this.scene.add(this.content);
    this.objects = []; this.activeObject = null; this.selectedObjects = new Set(); this.selectionHelpers = new Map(); this.cursor = new THREE.Vector3(0, 0, 0); this.mode = 'object';
    this.collections = [{ id: DEFAULT_SCENE_COLLECTION_ID, name: DEFAULT_SCENE_COLLECTION_NAME }];
    this.collectionCounter = 2;
    this.activeCollectionId = DEFAULT_SCENE_COLLECTION_ID;
    this.pivot = 'median'; this.selectionMode = 'face'; this.nameCounter = 1; this.lightingSettings = normalizeSceneLighting(DEFAULT_SCENE_LIGHTING);
    this.animationSettings = normalizeAnimationSettings(DEFAULT_ANIMATION_SETTINGS);
    this.currentAnimationFrame = 1;
    this.animationActions = [];
    this.animationActionCounter = 1;
    this.constraintObjectCounter = 1;
    this._constraintLastApplied = new WeakMap();
    this._constraintEvaluationBase = new WeakMap();
    this._propertyDriverState = new WeakMap();
    this.armatures = []; this.armatureCounter = 1; this.activeArmatureId = null; this.activeArmatureBoneId = null; this.activeArmatureIKConstraintId = null; this.armatureGroups = new Map();
    this.cameras = []; this.activeCamera = null; this.cameraHelpers = new Map(); this.cameraCounter = 1;
    this.lights = []; this.activeLight = null; this.lightHelpers = new Map(); this.lightTargets = new Map(); this.lightCounter = 1;
    this.activeSelectionKind = 'mesh';
    this.serializeQueue = Promise.resolve();
    this.inactiveMeshStore = null;
  }

  allocateConstraintObjectId() {
    const used = new Set(this.objects.map(object => String(object.userData?.bl3ndConstraintObjectId || '')).filter(Boolean));
    let counter = Math.max(1, Number.isSafeInteger(this.constraintObjectCounter) ? this.constraintObjectCounter : 1);
    let id = '';
    while (!id && counter < Number.MAX_SAFE_INTEGER) {
      const candidate = `object-${counter++}`;
      if (!used.has(candidate)) id = candidate;
    }
    this.constraintObjectCounter = counter;
    if (!id) throw new Error('Could not allocate a unique object constraint ID.');
    return id;
  }

  getConstraintObjectId(object) {
    if (!object || !this.objects.includes(object)) return null;
    const current = String(object.userData?.bl3ndConstraintObjectId || '').trim();
    const duplicate = current && this.objects.some(other => other !== object && other.userData?.bl3ndConstraintObjectId === current);
    if (/^object-[a-zA-Z0-9_-]{1,48}$/.test(current) && !duplicate) return current;
    object.userData ||= {};
    object.userData.bl3ndConstraintObjectId = this.allocateConstraintObjectId();
    return object.userData.bl3ndConstraintObjectId;
  }

  getObjectConstraints(object = this.activeObject) {
    if (!object || !this.objects.includes(object)) return [];
    this.getConstraintObjectId(object);
    const objectId = this.getConstraintObjectId(object);
    const records = normalizeObjectConstraints(object.userData?.bl3ndObjectConstraints).filter(record => record.targetObjectId !== objectId);
    if (records.length) object.userData.bl3ndObjectConstraints = records;
    else delete object.userData.bl3ndObjectConstraints;
    return records;
  }

  getPropertyDriverSourceId(source) {
    if (!source) return null;
    if (this.objects.includes(source)) return this.getConstraintObjectId(source);
    if (this.cameras.includes(source)) {
      const id = String(source.userData?.bl3ndCameraId || '').trim();
      return /^camera-[a-zA-Z0-9_-]{1,48}$/.test(id) && this.cameras.filter(item => item !== source && item.userData?.bl3ndCameraId === id).length === 0 ? id : null;
    }
    if (this.lights.includes(source)) {
      const id = String(source.userData?.bl3ndLightId || '').trim();
      return /^light-[a-zA-Z0-9_-]{1,48}$/.test(id) && this.lights.filter(item => item !== source && item.userData?.bl3ndLightId === id).length === 0 ? id : null;
    }
    return null;
  }

  getPropertyDriverSourceById(sourceObjectId) {
    const id = String(sourceObjectId || '').trim();
    if (!id) return null;
    return [...this.objects, ...this.cameras, ...this.lights].find(source => this.getPropertyDriverSourceId(source) === id) || null;
  }

  getPropertyDriverSources(owner = this.activeObject) {
    if (!owner || !this.objects.includes(owner)) return [];
    const sources = [];
    const add = (object, kind) => {
      const id = this.getPropertyDriverSourceId(object);
      if (!id || sources.some(item => item.id === id)) return;
      sources.push({ id, name: object.name || kind, kind, object });
    };
    for (const object of this.objects) if (object !== owner) add(object, 'Mesh');
    for (const camera of this.cameras) add(camera, 'Camera');
    for (const light of this.lights) add(light, 'Light');
    return sources;
  }

  getObjectPropertyDrivers(object = this.activeObject) {
    if (!object || !this.objects.includes(object)) return [];
    const objectId = this.getConstraintObjectId(object);
    const available = new Map(this.getPropertyDriverSources(object).map(item => [item.id, item.object]));
    const records = normalizePropertyDrivers(object.userData?.bl3ndPropertyDrivers, objectId)
      .filter(record => {
        const source = available.get(record.sourceObjectId);
        return Boolean(source) && (getPropertyDriverPropertyInfo(record.sourceProperty)?.kind !== 'material' || this.objects.includes(source));
      });
    if (records.length) object.userData.bl3ndPropertyDrivers = records;
    else delete object.userData.bl3ndPropertyDrivers;
    return records;
  }

  removePropertyDriverSourceReferences(sourceObjectId) {
    const id = String(sourceObjectId || '').trim();
    if (!id) return 0;
    let removed = 0;
    for (const owner of this.objects) {
      const stored = Array.isArray(owner.userData?.bl3ndPropertyDrivers) ? owner.userData.bl3ndPropertyDrivers : [];
      const next = stored.filter(record => String(record?.sourceObjectId || '') !== id);
      if (next.length === stored.length) continue;
      removed += stored.length - next.length;
      if (next.length) owner.userData.bl3ndPropertyDrivers = normalizePropertyDrivers(next, this.getConstraintObjectId(owner));
      else delete owner.userData.bl3ndPropertyDrivers;
      // Keep the previous evaluation baseline until applyTransformConstraints()
      // sees the missing driver and restores its last authored destination value.
    }
    if (removed) this.applyTransformConstraints();
    return removed;
  }

  getPropertyDriverDependencies(object) {
    return this.getObjectPropertyDrivers(object).filter(record => record.enabled && record.influence > 0).map(record => record.sourceObjectId);
  }

  getPropertyDriverCount() {
    return this.objects.reduce((count, object) => count + this.getObjectPropertyDrivers(object).length, 0);
  }

  hasMaterialSlotPropertyDriverReferences(mesh) {
    if (!mesh || !this.objects.includes(mesh)) return false;
    const meshId = this.getConstraintObjectId(mesh);
    return this.objects.some(owner => this.getObjectPropertyDrivers(owner).some(record =>
      (owner === mesh && getPropertyDriverPropertyInfo(record.targetProperty)?.kind === 'material') ||
      (record.sourceObjectId === meshId && getPropertyDriverPropertyInfo(record.sourceProperty)?.kind === 'material')
    ));
  }

  getPropertyDriverValue(object, property, slotIndex = 0) {
    const info = getPropertyDriverPropertyInfo(property);
    if (!object || !info) return null;
    if (info.kind === 'transform') {
      const vector = info.family === 'location' ? object.position : info.family === 'rotation' ? object.rotation : object.scale;
      const value = Number(vector?.[info.axis]);
      return Number.isFinite(value) ? value : null;
    }
    const settings = this.getMaterialSettings(object, slotIndex);
    const key = info.channel === 'detail_strength' ? 'detailStrength' : info.channel;
    const value = Number(settings?.[key]);
    return Number.isFinite(value) ? value : null;
  }

  setPropertyDriverValue(object, property, slotIndex, value) {
    const info = getPropertyDriverPropertyInfo(property);
    const number = Number(value);
    if (!object || !info || !Number.isFinite(number)) return false;
    if (info.kind === 'transform') {
      const vector = info.family === 'location' ? object.position : info.family === 'rotation' ? object.rotation : object.scale;
      vector[info.axis] = number;
      object.updateMatrix();
      object.updateMatrixWorld(true);
      return true;
    }
    const current = this.getMaterialSettings(object, slotIndex);
    if (!current) return false;
    const key = info.channel === 'detail_strength' ? 'detailStrength' : info.channel;
    const result = this.setMaterialSlotSettings({ ...current, [key]: number }, slotIndex, object);
    return Boolean(result);
  }

  addObjectPropertyDriver({ object = this.activeObject, source = null, sourceObjectId = '', sourceProperty = 'location_x', sourceSlotIndex = 0, targetProperty = 'location_x', targetSlotIndex = 0, multiplier = 1, offset = 0, influence = 1, clampEnabled = false, min = -1e7, max = 1e7, name = '' } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before adding a property driver.' };
    if (!object || !this.objects.includes(object) || !isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true) return { changed: false, reason: 'Select a visible, unlocked mesh to receive the driver.' };
    const resolvedSource = source || this.getPropertyDriverSourceById(sourceObjectId);
    const sourceId = this.getPropertyDriverSourceId(resolvedSource);
    if (!resolvedSource || !sourceId || resolvedSource === object || !isObjectHierarchyVisible(resolvedSource)) return { changed: false, reason: 'Choose another visible mesh, camera or light as the driver source.' };
    const sourcePropertyInfo = getPropertyDriverPropertyInfo(sourceProperty);
    if (sourcePropertyInfo?.kind === 'material' && !this.objects.includes(resolvedSource)) return { changed: false, reason: 'Material properties can only be read from mesh sources.' };
    if (sourcePropertyInfo?.kind === 'material' && sourceSlotIndex >= materialTargets(resolvedSource.material).length) return { changed: false, reason: 'The source material slot does not exist.' };
    if (getPropertyDriverPropertyInfo(targetProperty)?.kind === 'material' && targetSlotIndex >= materialTargets(object.material).length) return { changed: false, reason: 'The driven material slot does not exist.' };
    const ownerId = this.getConstraintObjectId(object);
    const current = this.getObjectPropertyDrivers(object);
    const result = createPropertyDriverRecord({ sourceObjectId: sourceId, sourceProperty, sourceSlotIndex, targetProperty, targetSlotIndex, multiplier, offset, influence, clampEnabled, min, max, name }, current, ownerId);
    if (!result.ok) return { changed: false, reason: result.reason };
    const order = buildObjectConstraintEvaluationOrder(this.objects, mesh => this.getConstraintObjectId(mesh), mesh => this.getObjectConstraints(mesh), mesh => mesh === object ? result.drivers.filter(item => item.enabled && item.influence > 0).map(item => item.sourceObjectId) : this.getPropertyDriverDependencies(mesh));
    if (!order.ok) return { changed: false, reason: order.reason };
    if (this.objects.reduce((count, mesh) => count + this.getObjectPropertyDrivers(mesh).length, 0) + 1 > PROPERTY_DRIVER_LIMITS.sceneTotal) return { changed: false, reason: `A scene can have at most ${PROPERTY_DRIVER_LIMITS.sceneTotal} property drivers.` };
    object.userData.bl3ndPropertyDrivers = result.drivers;
    this.applyTransformConstraints();
    return { changed: true, object, source: resolvedSource, driver: result.driver, count: result.drivers.length };
  }

  updateObjectPropertyDriver(object, driverId, settings = {}) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) return { changed: false, reason: 'Select a mesh in Object Mode before updating its property drivers.' };
    const current = this.getObjectPropertyDrivers(object);
    const existing = current.find(item => item.id === String(driverId));
    if (!existing) return { changed: false, reason: 'Select an existing property driver before updating it.' };
    const prepared = { ...settings };
    const nextSourceId = String(settings.sourceObjectId || existing.sourceObjectId);
    const source = this.getPropertyDriverSourceById(nextSourceId);
    if (!source || source === object || !isObjectHierarchyVisible(source)) return { changed: false, reason: 'Choose another visible mesh, camera or light as the driver source.' };
    const nextSourceProperty = settings.sourceProperty || existing.sourceProperty;
    const nextTargetProperty = settings.targetProperty || existing.targetProperty;
    const nextSourceSlot = Number.isInteger(settings.sourceSlotIndex) ? settings.sourceSlotIndex : existing.sourceSlotIndex;
    const nextTargetSlot = Number.isInteger(settings.targetSlotIndex) ? settings.targetSlotIndex : existing.targetSlotIndex;
    if (getPropertyDriverPropertyInfo(nextSourceProperty)?.kind === 'material' && !this.objects.includes(source)) return { changed: false, reason: 'Material properties can only be read from mesh sources.' };
    if (getPropertyDriverPropertyInfo(nextSourceProperty)?.kind === 'material' && nextSourceSlot >= materialTargets(source.material).length) return { changed: false, reason: 'The source material slot does not exist.' };
    if (getPropertyDriverPropertyInfo(nextTargetProperty)?.kind === 'material' && nextTargetSlot >= materialTargets(object.material).length) return { changed: false, reason: 'The driven material slot does not exist.' };
    prepared.sourceObjectId = nextSourceId;
    const result = updatePropertyDriverRecord(current, driverId, prepared, this.getConstraintObjectId(object));
    if (!result.changed) return result;
    const order = buildObjectConstraintEvaluationOrder(this.objects, mesh => this.getConstraintObjectId(mesh), mesh => this.getObjectConstraints(mesh), mesh => mesh === object ? result.drivers.filter(item => item.enabled && item.influence > 0).map(item => item.sourceObjectId) : this.getPropertyDriverDependencies(mesh));
    if (!order.ok) return { changed: false, reason: order.reason };
    object.userData.bl3ndPropertyDrivers = result.drivers;
    this.applyTransformConstraints();
    return { changed: true, object, driver: result.driver, drivers: result.drivers };
  }

  removeObjectPropertyDriver(object, driverId) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) return { changed: false, reason: 'Select a mesh in Object Mode before removing its property drivers.' };
    const result = removePropertyDriverRecord(this.getObjectPropertyDrivers(object), driverId, this.getConstraintObjectId(object));
    if (!result.changed) return result;
    if (result.drivers.length) object.userData.bl3ndPropertyDrivers = result.drivers;
    else delete object.userData.bl3ndPropertyDrivers;
    this.applyTransformConstraints();
    return { changed: true, object, count: result.drivers.length };
  }

  moveObjectPropertyDriver(object, driverId, direction) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) return { changed: false, reason: 'Select a mesh in Object Mode before reordering property drivers.' };
    const result = movePropertyDriverRecord(this.getObjectPropertyDrivers(object), driverId, direction, this.getConstraintObjectId(object));
    if (!result.changed) return result;
    object.userData.bl3ndPropertyDrivers = result.drivers;
    this.applyTransformConstraints();
    return { changed: true, object, driver: result.driver, drivers: result.drivers, fromIndex: result.fromIndex, toIndex: result.toIndex };
  }

  applyObjectPropertyDrivers(object, byId) {
    const drivers = this.getObjectPropertyDrivers(object);
    const states = this._propertyDriverState.get(object) || new Map();
    const activeKeys = new Set();
    let applied = 0;
    const same = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1e-7;
    for (const driver of drivers) {
      const key = `${driver.targetProperty}:${driver.targetSlotIndex}`;
      if (!driver.enabled || driver.influence <= 0) continue;
      const source = byId.get(driver.sourceObjectId);
      if (!source || source === object) continue;
      const sourceValue = this.getPropertyDriverValue(source, driver.sourceProperty, driver.sourceSlotIndex);
      const liveValue = this.getPropertyDriverValue(object, driver.targetProperty, driver.targetSlotIndex);
      if (!Number.isFinite(sourceValue) || !Number.isFinite(liveValue)) continue;
      const prior = states.get(key);
      const baseValue = prior && prior.driverId === driver.id && same(liveValue, prior.lastOutput) ? prior.baseValue : liveValue;
      const nextValue = evaluatePropertyDriver(sourceValue, baseValue, driver);
      if (!Number.isFinite(nextValue)) continue;
      if (!this.setPropertyDriverValue(object, driver.targetProperty, driver.targetSlotIndex, nextValue)) continue;
      states.set(key, { driverId: driver.id, targetProperty: driver.targetProperty, targetSlotIndex: driver.targetSlotIndex, baseValue, lastOutput: nextValue });
      activeKeys.add(key);
      applied++;
    }
    for (const [key, prior] of [...states]) {
      if (activeKeys.has(key)) continue;
      const liveValue = this.getPropertyDriverValue(object, prior.targetProperty, prior.targetSlotIndex);
      if (same(liveValue, prior.lastOutput)) this.setPropertyDriverValue(object, prior.targetProperty, prior.targetSlotIndex, prior.baseValue);
      states.delete(key);
    }
    if (states.size) this._propertyDriverState.set(object, states);
    else this._propertyDriverState.delete?.(object);
    return applied;
  }

  getObjectConstraintTargets(object = this.activeObject) {
    if (!object || !this.objects.includes(object)) return [];
    return this.objects.filter(target => target !== object).map(target => ({
      id: this.getConstraintObjectId(target),
      name: target.name || 'Mesh',
      object: target
    }));
  }

  getConstraintSpaceTransform(object, space = 'world') {
    if (!object || !this.objects.includes(object)) return null;
    if (space !== 'world') return normalizeConstraintTransform({
      position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray()
    });
    object.updateMatrixWorld(true);
    const position = new THREE.Vector3();
    const quaternion = new THREE.Quaternion();
    const scale = new THREE.Vector3();
    object.matrixWorld.decompose(position, quaternion, scale);
    const reconstructed = new THREE.Matrix4().compose(position, quaternion, scale);
    const matrixError = reconstructed.elements.reduce((largest, value, index) => Math.max(largest, Math.abs(value - object.matrixWorld.elements[index])), 0);
    if (!Number.isFinite(matrixError) || matrixError > 1e-5) return null;
    return normalizeConstraintTransform({ position: position.toArray(), quaternion: quaternion.toArray(), scale: scale.toArray() });
  }

  addObjectConstraint({ object = this.activeObject, target = null, type = OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS, space = 'world', influence = 1, axes = null, maintainOffset = false, trackAxis = '-z', upAxis = 'y' } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before adding an object constraint.' };
    if (!object || !this.objects.includes(object) || !isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true) {
      return { changed: false, reason: 'Select a visible, unlocked mesh to receive the constraint.' };
    }
    const limitTypes = [OBJECT_CONSTRAINT_TYPES.LIMIT_LOCATION, OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION, OBJECT_CONSTRAINT_TYPES.LIMIT_SCALE];
    const targetOptional = limitTypes.includes(type);
    if (!targetOptional && (!target || !this.objects.includes(target) || target === object || !isObjectHierarchyVisible(target))) {
      return { changed: false, reason: 'Choose another visible mesh as the constraint target.' };
    }
    this.getConstraintObjectId(object);
    const targetObjectId = target ? this.getConstraintObjectId(target) : '';
    const current = this.getObjectConstraints(object);
    const constraintSpace = [OBJECT_CONSTRAINT_TYPES.TRACK_TO, OBJECT_CONSTRAINT_TYPES.CHILD_OF].includes(type) ? 'world' : space;
    let offset = null;
    if (maintainOffset && [OBJECT_CONSTRAINT_TYPES.COPY_LOCATION, OBJECT_CONSTRAINT_TYPES.COPY_ROTATION, OBJECT_CONSTRAINT_TYPES.COPY_SCALE, OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS].includes(type)) {
      this.content.updateMatrixWorld(true);
      const ownerPose = this.getConstraintSpaceTransform(object, constraintSpace);
      const targetPose = this.getConstraintSpaceTransform(target, constraintSpace);
      offset = deriveObjectCopyConstraintOffset(ownerPose, targetPose);
      if (!offset) return { changed: false, reason: 'Maintain Offset could not represent the current owner/target transforms in the selected space.' };
    }
    let childOfInverseMatrix = null;
    if (type === OBJECT_CONSTRAINT_TYPES.CHILD_OF) {
      this.content.updateMatrixWorld(true);
      target.updateMatrixWorld(true); object.updateMatrixWorld(true);
      const determinant = target.matrixWorld.determinant();
      if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return { changed: false, reason: 'Child Of cannot capture an inverse from a singular target transform.' };
      const inverse = target.matrixWorld.clone().invert().multiply(object.matrixWorld);
      if (!inverse.elements.every(value => Number.isFinite(value) && Math.abs(value) <= 1e12)) return { changed: false, reason: 'Child Of inverse capture produced an invalid transform.' };
      childOfInverseMatrix = inverse.elements.slice();
    }
    const result = createObjectConstraintRecord({ type, targetObjectId, space: constraintSpace, influence, axes, maintainOffset, offset, trackAxis, upAxis, childOfInverseMatrix }, current);
    if (!result.ok) return { changed: false, reason: result.reason };
    const order = buildObjectConstraintEvaluationOrder(
      this.objects,
      mesh => this.getConstraintObjectId(mesh),
      mesh => mesh === object ? result.constraints : this.getObjectConstraints(mesh),
      mesh => this.getPropertyDriverDependencies(mesh)
    );
    if (!order.ok) return { changed: false, reason: order.reason };
    object.userData.bl3ndObjectConstraints = result.constraints;
    if (!normalizeConstraintTransform(object.userData.bl3ndConstraintBaseTransform)) {
      object.userData.bl3ndConstraintBaseTransform = {
        position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray()
      };
    }
    this._constraintLastApplied.delete?.(object);
    this.applyTransformConstraints();
    return { changed: true, object, target, constraint: result.constraint, count: result.constraints.length };
  }

  updateObjectConstraint(object, constraintId, settings = {}) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) {
      return { changed: false, reason: 'Select a mesh in Object Mode before updating its constraints.' };
    }
    const current = this.getObjectConstraints(object);
    const existing = current.find(record => record.id === String(constraintId));
    if (!existing) return { changed: false, reason: 'Select an existing object constraint before updating it.' };
    const preparedSettings = { ...settings };
    const nextSpace = settings.space === 'local' || settings.space === 'world' ? settings.space : existing.space;
    const nextMaintainOffset = typeof settings.maintainOffset === 'boolean' ? settings.maintainOffset : existing.maintainOffset;
    if ([OBJECT_CONSTRAINT_TYPES.COPY_LOCATION, OBJECT_CONSTRAINT_TYPES.COPY_ROTATION, OBJECT_CONSTRAINT_TYPES.COPY_SCALE, OBJECT_CONSTRAINT_TYPES.COPY_TRANSFORMS].includes(existing.type) && nextMaintainOffset &&
        (typeof settings.maintainOffset === 'boolean' || settings.space === 'local' || settings.space === 'world')) {
      this.content.updateMatrixWorld(true);
      const target = this.objects.find(mesh => this.getConstraintObjectId(mesh) === existing.targetObjectId);
      const ownerPose = this.getConstraintSpaceTransform(object, nextSpace);
      const targetPose = this.getConstraintSpaceTransform(target, nextSpace);
      const offset = deriveObjectCopyConstraintOffset(ownerPose, targetPose);
      if (!offset) return { changed: false, reason: 'Maintain Offset could not represent the current owner/target transforms in the selected space.' };
      preparedSettings.offset = offset;
    } else if (settings.maintainOffset === false) preparedSettings.offset = null;
    if ([OBJECT_CONSTRAINT_TYPES.TRACK_TO, OBJECT_CONSTRAINT_TYPES.CHILD_OF].includes(existing.type)) preparedSettings.space = 'world';
    const result = updateObjectConstraintRecord(current, constraintId, preparedSettings);
    if (!result.changed) return result;
    const order = buildObjectConstraintEvaluationOrder(this.objects, mesh => this.getConstraintObjectId(mesh), mesh => mesh === object ? result.constraints : this.getObjectConstraints(mesh), mesh => this.getPropertyDriverDependencies(mesh));
    if (!order.ok) return { changed: false, reason: order.reason };
    object.userData.bl3ndObjectConstraints = result.constraints;
    this.applyTransformConstraints();
    return { changed: true, object, constraint: result.constraint, constraints: result.constraints };
  }

  setObjectConstraintInverse(object, constraintId) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) return { changed: false, reason: 'Select a mesh in Object Mode before setting a Child Of inverse.' };
    const constraints = this.getObjectConstraints(object);
    const existing = constraints.find(record => record.id === String(constraintId));
    if (!existing || existing.type !== OBJECT_CONSTRAINT_TYPES.CHILD_OF) return { changed: false, reason: 'Select an existing Child Of constraint before setting its inverse.' };
    const target = this.objects.find(mesh => this.getConstraintObjectId(mesh) === existing.targetObjectId);
    if (!target) return { changed: false, reason: 'The Child Of target no longer exists.' };
    this.content.updateMatrixWorld(true); target.updateMatrixWorld(true); object.updateMatrixWorld(true);
    const determinant = target.matrixWorld.determinant();
    if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) return { changed: false, reason: 'Child Of cannot set an inverse from a singular target transform.' };
    const inverse = target.matrixWorld.clone().invert().multiply(object.matrixWorld);
    if (!inverse.elements.every(value => Number.isFinite(value) && Math.abs(value) <= 1e12)) return { changed: false, reason: 'Child Of inverse capture produced an invalid transform.' };
    const result = updateObjectConstraintRecord(constraints, constraintId, { childOfInverseMatrix: inverse.elements.slice(), space: 'world' });
    if (!result.changed) return result;
    object.userData.bl3ndObjectConstraints = result.constraints;
    this._constraintLastApplied.delete?.(object);
    this.applyTransformConstraints();
    return { changed: true, object, constraint: result.constraint };
  }

  removeObjectConstraint(object, constraintId) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) {
      return { changed: false, reason: 'Select a mesh in Object Mode before removing its constraints.' };
    }
    const result = removeObjectConstraintRecord(this.getObjectConstraints(object), constraintId);
    if (!result.changed) return result;
    if (result.constraints.length) object.userData.bl3ndObjectConstraints = result.constraints;
    else {
      delete object.userData.bl3ndObjectConstraints;
      this.restoreObjectConstraintBase(object);
      delete object.userData.bl3ndConstraintBaseTransform;
      this._constraintLastApplied.delete?.(object);
      this._constraintEvaluationBase.delete?.(object);
    }
    this.applyTransformConstraints();
    return { changed: true, object, count: result.constraints.length };
  }

  moveObjectConstraint(object, constraintId, direction) {
    if (this.mode !== 'object' || !object || !this.objects.includes(object)) {
      return { changed: false, reason: 'Select a mesh in Object Mode before reordering its constraints.' };
    }
    const result = moveObjectConstraintRecord(this.getObjectConstraints(object), constraintId, direction);
    if (!result.changed) return result;
    object.userData.bl3ndObjectConstraints = result.constraints;
    this.applyTransformConstraints();
    return { changed: true, object, constraint: result.constraint, constraints: result.constraints, fromIndex: result.fromIndex, toIndex: result.toIndex };
  }

  captureObjectConstraintBase(object = this.activeObject) {
    if (!object || !this.objects.includes(object) || !this.getObjectConstraints(object).length) {
      return { changed: false, reason: 'Select an object with at least one constraint before capturing its base pose.' };
    }
    object.userData.bl3ndConstraintBaseTransform = {
      position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray()
    };
    this._constraintLastApplied.delete?.(object);
    this.applyTransformConstraints();
    return { changed: true, object };
  }

  restoreObjectConstraintBase(object) {
    const base = normalizeConstraintTransform(object?.userData?.bl3ndConstraintBaseTransform);
    if (!base) return false;
    object.position.fromArray(base.position);
    object.quaternion.fromArray(base.quaternion);
    object.scale.fromArray(base.scale);
    object.updateMatrix();
    object.updateMatrixWorld(true);
    return true;
  }

  applyTransformConstraints() {
    const affected = this.objects.filter(object => this.getObjectConstraints(object).length || this.getObjectPropertyDrivers(object).length);
    const hasCachedDriverState = this.objects.some(object => (this._propertyDriverState.get(object)?.size || 0) > 0);
    if (!affected.length && !hasCachedDriverState) {
      this.scene.updateMatrixWorld(true);
      return this.applyArmatureSkinning();
    }
    const order = buildObjectConstraintEvaluationOrder(
      this.objects,
      mesh => this.getConstraintObjectId(mesh),
      mesh => this.getObjectConstraints(mesh),
      mesh => this.getPropertyDriverDependencies(mesh)
    );
    if (!order.ok) return { changed: false, reason: order.reason };
    const byId = new Map([...this.objects, ...this.cameras, ...this.lights]
      .map(source => [this.getPropertyDriverSourceId(source), source])
      .filter(([id, source]) => Boolean(id && source)));
    this.content.updateMatrixWorld(true);
    let applied = 0;
    for (const object of order.order) {
      const constraints = this.getObjectConstraints(object);
      if (constraints.length) {
        const live = { position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray() };
        const animated = this.getTransformKeyframes(object).length > 0 || this.getAnimationNLATracks(object).some(track => track.kind === 'transform');
        const previous = this._constraintLastApplied.get(object);
        const cachedEvaluationBase = this._constraintEvaluationBase.get(object);
        const sameTransform = (a, b) => Boolean(a && b &&
          a.position.every((value, index) => Math.abs(value - b.position[index]) <= 1e-7) &&
          a.quaternion.every((value, index) => Math.abs(value - b.quaternion[index]) <= 1e-7) &&
          a.scale.every((value, index) => Math.abs(value - b.scale[index]) <= 1e-7));
        let base = normalizeConstraintTransform(object.userData?.bl3ndConstraintBaseTransform);
        if (animated) {
          base = sameTransform(live, previous) && cachedEvaluationBase
            ? normalizeConstraintTransform(cachedEvaluationBase)
            : normalizeConstraintTransform(live);
        } else {
          const movedSinceSolve = previous && !sameTransform(live, previous);
          if (!base || movedSinceSolve) {
            base = normalizeConstraintTransform(live);
            object.userData.bl3ndConstraintBaseTransform = base;
          }
        }
        if (base) {
          object.position.fromArray(base.position);
          object.quaternion.fromArray(base.quaternion);
          object.scale.fromArray(base.scale);
          object.updateMatrix();
          this._constraintEvaluationBase.set(object, base);

          this.content.updateMatrixWorld(true);
          for (const constraint of constraints) {
            if (!constraint.enabled || constraint.influence <= 0) continue;
            const limitTypes = [OBJECT_CONSTRAINT_TYPES.LIMIT_LOCATION, OBJECT_CONSTRAINT_TYPES.LIMIT_ROTATION, OBJECT_CONSTRAINT_TYPES.LIMIT_SCALE];
            const isLimit = limitTypes.includes(constraint.type);
            const target = constraint.targetObjectId ? byId.get(constraint.targetObjectId) : null;
            if (!isLimit && (!target || target === object)) continue;
            target?.updateMatrixWorld(true);
            object.updateMatrixWorld(true);
            let currentTransform;
            let targetTransform;
            if (constraint.space === 'world') {
              const currentPosition = new THREE.Vector3();
              const currentQuaternion = new THREE.Quaternion();
              const currentScale = new THREE.Vector3();
              object.matrixWorld.decompose(currentPosition, currentQuaternion, currentScale);
              currentTransform = { position: currentPosition.toArray(), quaternion: currentQuaternion.toArray(), scale: currentScale.toArray() };
              if (target) {
                const targetPosition = new THREE.Vector3();
                const targetQuaternion = new THREE.Quaternion();
                const targetScale = new THREE.Vector3();
                target.matrixWorld.decompose(targetPosition, targetQuaternion, targetScale);
                targetTransform = { position: targetPosition.toArray(), quaternion: targetQuaternion.toArray(), scale: targetScale.toArray() };
              }
            } else {
              currentTransform = { position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray() };
              if (target) targetTransform = { position: target.position.toArray(), quaternion: target.quaternion.toArray(), scale: target.scale.toArray() };
            }
            let next = null;
            if (isLimit) {
              next = applyObjectLimitConstraint(currentTransform, constraint);
            } else if (constraint.type === OBJECT_CONSTRAINT_TYPES.CHILD_OF) {
              const inverse = new THREE.Matrix4().fromArray(constraint.childOfInverseMatrix || []);
              if (inverse.elements.length !== 16 || !inverse.elements.every(Number.isFinite)) continue;
              const desiredWorld = target.matrixWorld.clone().multiply(inverse);
              const desiredPosition = new THREE.Vector3();
              const desiredQuaternion = new THREE.Quaternion();
              const desiredScale = new THREE.Vector3();
              desiredWorld.decompose(desiredPosition, desiredQuaternion, desiredScale);
              const reconstructed = new THREE.Matrix4().compose(desiredPosition, desiredQuaternion, desiredScale);
              const matrixError = reconstructed.elements.reduce((largest, value, index) => Math.max(largest, Math.abs(value - desiredWorld.elements[index])), 0);
              if (!Number.isFinite(matrixError) || matrixError > 1e-5 || !desiredPosition.toArray().every(Number.isFinite) || !desiredScale.toArray().every(Number.isFinite)) continue;
              const desiredTransform = { position: desiredPosition.toArray(), quaternion: desiredQuaternion.toArray(), scale: desiredScale.toArray() };
              next = applyObjectChildOfConstraint(currentTransform, desiredTransform, constraint);
            } else {
              next = constraint.type === OBJECT_CONSTRAINT_TYPES.TRACK_TO
                ? applyObjectTrackToConstraint(currentTransform, targetTransform, constraint)
                : applyObjectCopyConstraintTransform(currentTransform, targetTransform, constraint);
            }
            if (!next) continue;
            if (constraint.space === 'world') {
              const worldMatrix = new THREE.Matrix4().compose(
                new THREE.Vector3(...next.position), new THREE.Quaternion(...next.quaternion), new THREE.Vector3(...next.scale)
              );
              let localMatrix = worldMatrix;
              if (object.parent) {
                object.parent.updateMatrixWorld(true);
                const determinant = object.parent.matrixWorld.determinant();
                if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) continue;
                localMatrix = object.parent.matrixWorld.clone().invert().multiply(worldMatrix);
              }
              const localPosition = new THREE.Vector3();
              const localQuaternion = new THREE.Quaternion();
              const localScale = new THREE.Vector3();
              localMatrix.decompose(localPosition, localQuaternion, localScale);
              const reconstructed = new THREE.Matrix4().compose(localPosition, localQuaternion, localScale);
              const matrixError = reconstructed.elements.reduce((largest, value, index) => Math.max(largest, Math.abs(value - localMatrix.elements[index])), 0);
              if (!Number.isFinite(matrixError) || matrixError > 1e-5 || !localPosition.toArray().every(Number.isFinite) || !localScale.toArray().every(Number.isFinite)) continue;
              object.position.copy(localPosition);
              object.quaternion.copy(localQuaternion);
              object.scale.copy(localScale);
            } else {
              object.position.fromArray(next.position);
              object.quaternion.fromArray(next.quaternion);
              object.scale.fromArray(next.scale);
            }
            object.updateMatrix();
            object.updateMatrixWorld(true);
            this.content.updateMatrixWorld(true);
            applied++;
          }
        }
      }
      // Drivers run immediately after the source object's constraints. The
      // combined parent/constraint/driver dependency order keeps chains stable.
      applied += this.applyObjectPropertyDrivers(object, byId);
      if (constraints.length) this._constraintLastApplied.set(object, {
        position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray()
      });
      this.content.updateMatrixWorld(true);
    }
    if (applied) this.scene.updateMatrixWorld(true);
    const skinning = this.applyArmatureSkinning();
    return { changed: applied > 0 || skinning.changed, count: applied + skinning.count };
  }

  getSceneCollection(id = this.activeCollectionId) {
    return this.collections.find(collection => collection.id === id) || null;
  }

  setActiveCollection(id) {
    const resolved = resolveSceneCollectionId(this.collections, id, this.activeCollectionId);
    if (resolved === this.activeCollectionId) return false;
    this.activeCollectionId = resolved;
    return true;
  }

  createCollection(name = null, parentId = null) {
    if (!Array.isArray(this.collections) || this.collections.length >= MAX_SCENE_COLLECTIONS) return null;
    if (parentId !== null && !this.getSceneCollection(parentId)) return null;
    const parentDepth = parentId === null ? -1 : getSceneCollectionDepth(this.collections, parentId);
    if (parentId !== null && (!Number.isInteger(parentDepth) || parentDepth >= MAX_SCENE_COLLECTION_DEPTH - 1)) return null;
    let counter = Math.max(1, Number.isSafeInteger(this.collectionCounter) ? this.collectionCounter : 1);
    const ids = new Set(this.collections.map(collection => collection.id));
    // Imported scene IDs may contain a very large numeric suffix. Wrap to a
    // bounded free-ID search rather than permanently disabling collection creation.
    if (counter >= Number.MAX_SAFE_INTEGER) counter = 1;
    let id = '';
    while (counter < Number.MAX_SAFE_INTEGER) {
      id = `collection-${counter++}`;
      if (!ids.has(id)) break;
      id = '';
    }
    if (!id) return null;
    const requested = name == null ? `Collection ${this.collections.length + 1}` : name;
    const uniqueName = makeUniqueSceneCollectionName(requested, this.collections);
    if (!uniqueName) return null;
    const collection = { id, name: uniqueName, parentId };
    this.collections.push(collection);
    this.collectionCounter = counter;
    this.activeCollectionId = id;
    return collection;
  }

  renameCollection(id, name) {
    const collection = this.getSceneCollection(id);
    if (!collection) return false;
    const uniqueName = makeUniqueSceneCollectionName(name, this.collections, collection);
    if (!uniqueName || uniqueName === collection.name) return false;
    collection.name = uniqueName;
    return true;
  }

  reparentCollection(id, parentId = null) {
    return setSceneCollectionParent(this.collections, id, parentId);
  }

  moveSelectedObjectsToCollection(id) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode to move objects between collections.' };
    const target = this.getSceneCollection(id);
    if (!target) return { changed: false, reason: 'Choose a valid collection.' };
    const selected = [...this.selectedObjects].filter(object => this.objects.includes(object));
    if (!selected.length) return { changed: false, reason: 'Select one or more objects first.' };
    const changed = selected.filter(object => object.userData?.bl3ndCollectionId !== target.id);
    if (!changed.length) return { changed: false, reason: 'The selected objects are already in this collection.' };
    for (const object of changed) object.userData.bl3ndCollectionId = target.id;
    this.activeCollectionId = target.id;
    return { changed: true, count: changed.length, collection: target };
  }

  deleteCollection(id) {
    const result = deleteSceneCollectionRecord(this.collections, id);
    if (!result.changed) return result;
    for (const object of this.objects) {
      if (object.userData?.bl3ndCollectionId !== result.collection.id) continue;
      object.userData.bl3ndCollectionId = result.target.id;
      result.movedCount++;
    }
    if (this.activeCollectionId === result.collection.id) this.activeCollectionId = result.target.id;
    return result;
  }

  setInactiveMeshStore(store) {
    this.inactiveMeshStore = store || null;
    return this.inactiveMeshStore;
  }

  async waitForInactiveMeshOffloads() {
    const pending = this.objects
      .map(mesh => mesh.userData?.bl3ndColdOffloadPromise)
      .filter(value => value && typeof value.then === 'function');
    if (pending.length) await Promise.allSettled(pending);
  }

  async ensureObjectMeshHot(mesh, { yieldEvery = 2048, yieldControl = yieldToMainThread } = {}) {
    if (!mesh || !this.objects.includes(mesh)) return false;
    mesh.userData.bl3ndColdLoadRequests = (mesh.userData.bl3ndColdLoadRequests || 0) + 1;
    try {
      const pending = mesh.userData?.bl3ndColdOffloadPromise;
      if (pending && typeof pending.then === 'function') await pending;
      if (mesh.userData?.hem) return true;
      const reference = mesh.userData?.bl3ndColdMeshRef;
      if (!reference || !this.inactiveMeshStore) return false;

      const payload = await this.inactiveMeshStore.read(reference);
      const hem = await hydrateHalfEdgeMeshCooperatively(payload, payload.selectionMode || this.selectionMode, {
        yieldEvery, yieldControl
      });
      if (!this.objects.includes(mesh)) return false;
      if (mesh.userData?.bl3ndColdMeshRef !== reference) return Boolean(mesh.userData?.hem);

      hem.setSelectionMode(payload.selectionMode || this.selectionMode);
      mesh.userData.hem = hem;
      delete mesh.userData.bl3ndColdMeshRef;
      delete mesh.userData.bl3ndColdMeshStats;
      // Keep the completed sidecar until the next serialized sweep. A scene
      // snapshot may already have captured the cold reference and still be
      // reading this same file while hydration commits the hot HalfEdgeMesh.
      return true;
    } finally {
      mesh.userData.bl3ndColdLoadRequests = Math.max(0, (mesh.userData.bl3ndColdLoadRequests || 1) - 1);
      if (!mesh.userData.bl3ndColdLoadRequests) delete mesh.userData.bl3ndColdLoadRequests;
    }
  }

  async offloadInactiveMeshes({
    maxObjects = 6,
    isProtected = () => false,
    minVertices = 192,
    minFaces = 96
  } = {}) {
    if (!this.inactiveMeshStore || this.mode === 'edit') return 0;
    return this.withSerializationQueue(async () => {
      const maxCount = Math.max(1, Math.min(12, Math.trunc(Number(maxObjects) || 6)));
      let offloaded = 0;
      const existingReferences = this.objects.map(mesh => mesh.userData?.bl3ndColdMeshRef).filter(Boolean);
      // Previous sessions and hydrated meshes can leave unreferenced sidecars.
      // Reclaim them before attempting this batch so stale files cannot consume
      // quota and cause every new write to fail before the trailing sweep.
      await this.inactiveMeshStore.sweep(existingReferences);
      let storedBytes = existingReferences.reduce((sum, reference) => sum + (reference.rawBytes || 0), 0);
      const protectedCheck = mesh => {
        try { return Boolean(isProtected?.(mesh)); } catch { return true; }
      };

      for (const mesh of this.objects) {
        if (offloaded >= maxCount || storedBytes >= this.inactiveMeshStore.maxTotalBytes || this.mode === 'edit') break;
        const hem = mesh?.userData?.hem;
        if (this.mode === 'edit' || !hem || mesh.userData?.bl3ndColdLoadRequests || mesh === this.activeObject || this.selectedObjects.has(mesh) || protectedCheck(mesh) ||
          mesh.userData?.evaluatedGeometry || mesh.userData?.modifiers?.length || isGroundObject(mesh) ||
          isWaterObject(mesh) || hem.vertices.length < minVertices || hem.faceRecords.length < minFaces) continue;

        const payload = {
          version: 1,
          positions: hem.positions,
          faces: hem.faces,
          selection: {
            vertices: [...hem.vertexSelection],
            edges: [...hem.edgeSelection],
            faces: [...hem.faceSelection]
          },
          selectionMode: hem.selectionMode
        };
        const writePromise = this.inactiveMeshStore.write(payload);
        mesh.userData.bl3ndColdOffloadPromise = writePromise;
        let reference = null;
        try { reference = await writePromise; }
        finally { delete mesh.userData.bl3ndColdOffloadPromise; }

        if (!reference) continue;
        if (storedBytes + reference.rawBytes > this.inactiveMeshStore.maxTotalBytes) {
          await this.inactiveMeshStore.remove(reference);
          break;
        }
        const stillInactive = this.objects.includes(mesh) && mesh.userData?.hem === hem &&
          mesh !== this.activeObject && !this.selectedObjects.has(mesh) && !mesh.userData?.bl3ndColdLoadRequests && this.mode !== 'edit' && !protectedCheck(mesh);
        if (!stillInactive) {
          await this.inactiveMeshStore.remove(reference);
          continue;
        }

        mesh.userData.bl3ndColdMeshStats = {
          vertices: hem.vertices.length,
          edges: hem.edges.length,
          faces: hem.faceRecords.length
        };
        mesh.userData.bl3ndColdMeshRef = reference;
        delete mesh.userData.hem;
        storedBytes += reference.rawBytes;
        offloaded++;
      }

      const liveReferences = this.objects.map(mesh => mesh.userData?.bl3ndColdMeshRef).filter(Boolean);
      await this.inactiveMeshStore.sweep(liveReferences);
      return offloaded;
    });
  }

  addPrimitive(type = 'cube', at = this.cursor) {
    let geometry;
    const size = 1;
    if (type === 'cube') geometry = new THREE.BoxGeometry(2, 2, 2);
    else if (type === 'sphere') geometry = new THREE.SphereGeometry(1, 24, 16);
    else if (type === 'cylinder') { geometry = new THREE.CylinderGeometry(1, 1, 2, 24, 1); geometry.rotateX(Math.PI / 2); }
    else if (type === 'plane') geometry = new THREE.PlaneGeometry(2, 2, 1, 1);
    else throw new Error(`Unsupported primitive: ${type}`);
    const name = `${type[0].toUpperCase()}${type.slice(1)}.${String(this.nameCounter++).padStart(3, '0')}`;
    return this.addMeshFromGeometry(geometry, name, at);
  }

  addGround({ size = GROUND_DEFAULT_SIZE, at = this.cursor } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const groundSize = normalizeGroundSize(size);
    const segments = getGroundSurfaceSegments(groundSize);
    const geometry = new THREE.PlaneGeometry(groundSize, groundSize, segments, segments);
    const terrainResult = applyGroundTerrainDisplacement(geometry.getAttribute('position'), groundSize);
    if (!terrainResult) {
      geometry.dispose();
      throw new Error('Could not build the Ground terrain mesh.');
    }
    geometry.userData.bl3ndSurfacePattern = 'soil';
    geometry.userData.bl3ndGroundTerrainProfile = GROUND_TERRAIN_PROFILE;
    const position = new THREE.Vector3(...getGroundPlacement(at?.toArray?.() || at));
    const material = createEnvironmentMaterial(THREE, 'soil', {
      color: GROUND_MATERIAL_COLOR, roughness: 0.96, metalness: 0, flatShading: false
    });
    const name = makeUniqueObjectName('Ground', [...this.objects, ...this.cameras, ...this.lights]);
    const ground = this.addMeshFromGeometry(geometry, name, position, material);
    ground.castShadow = false;
    ground.receiveShadow = true;
    ground.userData.bl3ndEnvironmentType = 'ground';
    ground.userData.bl3ndGroundBaseSize = groundSize;
    ground.userData.bl3ndGroundTerrainProfile = GROUND_TERRAIN_PROFILE;
    ground.userData.bl3ndGroundTerrainShape = 'flat';
    ground.userData.bl3ndGroundTerrainHeight = GROUND_TERRAIN_HEIGHT_LIMIT;
    ground.userData.bl3ndGroundSurfacePreset = 'neutral';
    ground.userData.bl3ndGroundSurfacePattern = 'soil';
    ground.userData.bl3ndGroundSurfaceLayerProfile = 'off';
    ground.userData.bl3ndGroundSurfaceLayerStrength = 1;
    ground.userData.bl3ndGroundSurfaceLayerControls = normalizeGroundSurfaceLayerControls();
    ground.userData.bl3ndGroundSurfaceLayerPaintMasks = {};
    ground.userData.bl3ndGroundSurfaceLayerPaintMask = null;
    ground.userData.bl3ndGroundCoverSettings = { ...GROUND_COVER_DEFAULTS };
    ground.userData.bl3ndGroundSurfaceLayerSourceMap = material.map;
    ground.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = material.roughnessMap || null;
    ground.userData.bl3ndGroundSurfaceLayerSourceNormalMap = material.normalMap || null;
    ground.userData.bl3ndSurfacePattern = 'soil';
    return ground;
  }

  setGroundSize(ground = this.activeObject, size = GROUND_DEFAULT_SIZE) {
    if (!this.objects.includes(ground) || !isGroundObject(ground)) return false;
    const result = resizeGroundObject(ground, size);
    if (!result) return false;
    this.syncObjectSelectionAppearance();
    return { size: readGroundSize(ground) };
  }

  setGroundTerrain(shape, height, ground = this.activeObject) {
    if (!this.objects.includes(ground) || !isGroundObject(ground) || !ground.userData?.hem) return false;
    const currentShape = normalizeGroundTerrainShape(ground.userData.bl3ndGroundTerrainShape);
    const requestedShape = normalizeGroundTerrainShape(shape, currentShape);
    const currentDefaults = getGroundTerrainDefaults(currentShape);
    const currentHeight = Number.isFinite(Number(ground.userData.bl3ndGroundTerrainHeight))
      ? Number(ground.userData.bl3ndGroundTerrainHeight) : currentDefaults.height;
    const requestedHeight = height === undefined
      ? (requestedShape === currentShape ? currentHeight : getGroundTerrainDefaults(requestedShape).height)
      : height;
    const settings = normalizeGroundTerrainSettings(requestedShape, requestedHeight);
    const result = applyGroundTerrainRelief(ground.userData.hem, normalizeGroundSize(ground.userData.bl3ndGroundBaseSize), settings.shape, settings.height);
    if (!result) return false;
    const metadataChanged = settings.shape !== currentShape || settings.height !== currentHeight;
    if (!result.changed && !metadataChanged) return false;
    ground.userData.bl3ndGroundTerrainShape = settings.shape;
    ground.userData.bl3ndGroundTerrainHeight = settings.height;
    this.updateMesh(ground);
    this.syncObjectSelectionAppearance();
    return { ...settings, label: getGroundTerrainDefaults(settings.shape).label, vertexCount: result.vertexCount, minimumDisplacement: result.minimumDisplacement, maximumDisplacement: result.maximumDisplacement };
  }

  setGroundCoverSettings(settings = {}, ground = this.activeObject) {
    if (!this.objects.includes(ground) || !isGroundObject(ground)) return false;
    const current = normalizeGroundCoverSettings(ground.userData.bl3ndGroundCoverSettings);
    const next = normalizeGroundCoverSettings({ ...current, ...(settings && typeof settings === 'object' ? settings : {}) });
    if (Object.keys(next).every(key => next[key] === current[key])) return false;
    ground.userData.bl3ndGroundCoverSettings = next;
    this.syncObjectSelectionAppearance();
    return { ...next };
  }

  regroundEnvironmentOnGround(ground = this.activeObject, { alignToSurface = false } = {}) {
    if (!this.objects.includes(ground) || !isGroundObject(ground)) return false;
    const plan = buildGroundRepositionPlan(THREE, ground, this.objects, { alignToSurface });
    if (!plan || !plan.plans.length) return false;

    const applied = [];
    try {
      for (const step of plan.plans) {
        const previousLocalPosition = step.object.position.clone();
        const previousLocalQuaternion = step.nextLocalQuaternion ? step.object.quaternion.clone() : null;
        applied.push({ object: step.object, previousLocalPosition, previousLocalQuaternion });
        if (step.nextLocalPosition) step.object.position.copy(step.nextLocalPosition);
        if (step.nextLocalQuaternion) step.object.quaternion.copy(step.nextLocalQuaternion);
        step.object.updateMatrixWorld?.(true);
      }
    } catch (error) {
      for (const step of applied.reverse()) {
        if (step.nextLocalPosition) step.object.position.copy(step.previousLocalPosition);
        if (step.previousLocalQuaternion) step.object.quaternion.copy(step.previousLocalQuaternion);
        step.object.updateMatrixWorld?.(true);
      }
      throw error;
    }

    this.syncObjectSelectionAppearance();
    return {
      moved: plan.moved,
      aligned: plan.aligned,
      alignToSurface: plan.alignToSurface,
      eligible: plan.eligible,
      skippedOutsideGround: plan.skippedOutsideGround,
      unchanged: plan.unchanged
    };
  }

  setGroundSurfacePreset(presetId, ground = this.activeObject) {
    if (!this.objects.includes(ground) || !isGroundObject(ground)) return false;
    const preset = getGroundSurfacePreset(presetId);
    if (!preset) return false;
    const updated = this.setMaterialSettings({ color: preset.color, roughness: preset.roughness, metalness: preset.metalness }, ground);
    if (!updated && ground.userData.bl3ndGroundSurfacePreset === preset.id) return false;
    clearGroundSurfaceLayerMap(ground);
    ground.userData.bl3ndGroundSurfacePreset = preset.id;
    ground.userData.bl3ndGroundSurfacePattern = preset.id === 'custom'
      ? normalizeEnvironmentPattern(ground.userData.bl3ndGroundSurfacePattern, 'soil') : normalizeEnvironmentPattern(preset.id, 'soil');
    ground.userData.bl3ndSurfacePattern = ground.userData.bl3ndGroundSurfacePattern;
    applyEnvironmentTextureSet(THREE, ground.material, ground.userData.bl3ndSurfacePattern);
    ground.userData.bl3ndGroundSurfaceLayerSourceMap = groundMaterialList(ground)[0]?.map || null;
    ground.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = groundMaterialList(ground)[0]?.roughnessMap || null;
    ground.userData.bl3ndGroundSurfaceLayerSourceNormalMap = groundMaterialList(ground)[0]?.normalMap || null;
    this.updateMesh(ground);
    this.syncObjectSelectionAppearance();
    return { id: preset.id, ...preset };
  }

  setGroundSurfaceLayers(profile, strength, ground = this.activeObject, controls = null) {
    if (!this.objects.includes(ground) || !isGroundObject(ground) || !ground.userData?.hem) return false;
    const current = normalizeGroundSurfaceLayerSettings(
      ground.userData.bl3ndGroundSurfaceLayerProfile,
      ground.userData.bl3ndGroundSurfaceLayerStrength
    );
    const currentControls = normalizeGroundSurfaceLayerControls(ground.userData.bl3ndGroundSurfaceLayerControls);
    const nextControls = controls && typeof controls === 'object'
      ? normalizeGroundSurfaceLayerControls({ ...currentControls, ...controls }) : currentControls;
    const next = normalizeGroundSurfaceLayerSettings(profile, strength);
    const controlsChanged = Object.keys(nextControls).some(key => nextControls[key] !== currentControls[key]);
    if (current.profile === next.profile && current.strength === next.strength && !controlsChanged) return false;
    ground.userData.bl3ndGroundSurfaceLayerProfile = next.profile;
    ground.userData.bl3ndGroundSurfaceLayerStrength = next.strength;
    ground.userData.bl3ndGroundSurfaceLayerControls = nextControls;
    const paintMasks = normalizeGroundSurfacePaintMasks(ground.userData.bl3ndGroundSurfaceLayerPaintMasks, ground.userData.bl3ndGroundSurfaceLayerPaintMask);
    ground.userData.bl3ndGroundSurfaceLayerPaintMasks = paintMasks;
    ground.userData.bl3ndGroundSurfaceLayerPaintMask = getGroundSurfacePaintMask(paintMasks, next.profile);
    this.updateMesh(ground);
    this.syncObjectSelectionAppearance();
    return { ...next, ...nextControls, label: ({ off: 'Off', natural: 'Natural', alpine: 'Alpine', arid: 'Arid', rocky: 'Rocky' })[next.profile] };
  }

  paintGroundSurfaceLayer(ground = this.activeObject, points = [], settings = {}) {
    if (!this.objects.includes(ground) || !isGroundObject(ground) || !ground.userData?.hem || !isObjectHierarchyVisible(ground)) return false;
    const profile = normalizeGroundSurfaceLayerSettings(
      ground.userData.bl3ndGroundSurfaceLayerProfile, ground.userData.bl3ndGroundSurfaceLayerStrength
    );
    if (profile.profile === 'off' || profile.strength <= 0) return false;
    const positions = ground.userData.hem.positions;
    if (!Array.isArray(positions) || positions.length < 3) return false;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const point of positions) {
      const x = Number(point?.[0]), y = Number(point?.[1]);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return false;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    const masks = normalizeGroundSurfacePaintMasks(
      ground.userData.bl3ndGroundSurfaceLayerPaintMasks,
      ground.userData.bl3ndGroundSurfaceLayerPaintMask
    );
    const activeMask = getGroundSurfacePaintMask(masks, profile.profile);
    const result = applyGroundSurfacePaintStroke(
      activeMask, points, { ...settings, minX, maxX, minY, maxY }
    );
    if (!result.changed) return false;
    ground.userData.bl3ndGroundSurfaceLayerPaintMasks = setGroundSurfacePaintMask(masks, profile.profile, result.mask);
    ground.userData.bl3ndGroundSurfaceLayerPaintMask = normalizeGroundSurfacePaintMask(result.mask);
    this.updateMesh(ground);
    this.syncObjectSelectionAppearance();
    return {
      changedPixels: result.changedPixels,
      work: result.work,
      mode: result.mode,
      profile: profile.profile,
      radius: result.radius,
      strength: result.strength
    };
  }

  addWater({ size = WATER_DEFAULT_SIZE, at = this.cursor } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const waterSize = normalizeWaterSize(size);
    const segments = getWaterSurfaceSegments(waterSize);
    const geometry = new THREE.PlaneGeometry(waterSize, waterSize, segments, segments);
    const waveResult = applyWaterWaveDisplacement(geometry.getAttribute('position'), waterSize);
    if (!waveResult) {
      geometry.dispose();
      throw new Error('Could not build the Water surface wave mesh.');
    }
    // addMeshFromGeometry rebuilds the editable Half-Edge mesh and its final
    // smooth render normals/bounds; avoid computing these on this temporary input.
    geometry.userData.bl3ndSurfacePattern = 'water';
    geometry.userData.bl3ndWaterWaveProfile = 'static-ripple-v1';
    const position = new THREE.Vector3(...getWaterPlacement(at?.toArray?.() || at));
    const material = createEnvironmentMaterial(THREE, 'water', {
      color: WATER_MATERIAL_COLOR, roughness: 0.24, metalness: 0.08, flatShading: false
    });
    const name = makeUniqueObjectName('Water', [...this.objects, ...this.cameras, ...this.lights]);
    const water = this.addMeshFromGeometry(geometry, name, position, material);
    water.castShadow = false;
    water.receiveShadow = true;
    water.userData.bl3ndEnvironmentType = 'water';
    water.userData.bl3ndWaterBaseSize = waterSize;
    water.userData.bl3ndWaterWaveProfile = 'static-ripple-v1';
    water.userData.bl3ndWaterAnimated = WATER_ANIMATION_DEFAULT_ENABLED;
    water.userData.bl3ndWaterWaveSpeed = WATER_ANIMATION_DEFAULT_SPEED;
    water.userData.bl3ndWaterWaveChoppiness = WATER_WAVE_CHOPPINESS_DEFAULT;
    water.userData.bl3ndWaterWaveLength = WATER_WAVE_LENGTH_DEFAULT;
    water.userData.bl3ndWaterWaveProfileSharpness = WATER_WAVE_PROFILE_SHARPNESS_DEFAULT;
    water.userData.bl3ndWaterWaveDirection = WATER_WAVE_DIRECTION_DEFAULT;
    water.userData.bl3ndWaterWaveAmplitude = WATER_WAVE_AMPLITUDE_DEFAULT;
    water.userData.bl3ndWaterFoamStrength = WATER_FOAM_DEFAULT_STRENGTH;
    water.userData.bl3ndSurfacePattern = 'water';
    return water;
  }

  setWaterSize(water = this.activeObject, size = WATER_DEFAULT_SIZE) {
    if (!this.objects.includes(water) || !isWaterObject(water)) return false;
    const result = resizeWaterObject(water, size);
    if (!result) return false;
    this.syncObjectSelectionAppearance();
    return { size: readWaterSize(water) };
  }

  setWaterAnimation(water = this.activeObject, settings = {}) {
    if (!this.objects.includes(water) || !isWaterObject(water)) return false;
    return setWaterAnimationSettings(water, settings);
  }

  setVegetationWind(object = this.activeObject, settings = {}) {
    if (!this.objects.includes(object) || (!isTreeObject(object) && !isGrassObject(object) && !isFlowerObject(object))) return false;
    return setVegetationWindSettings(object, settings);
  }

  addStructure(kind = 'wall', { dimensions = {}, at = this.cursor } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const structureKind = normalizeStructureKind(kind);
    const values = normalizeStructureDimensions(structureKind, dimensions);
    // BoxGeometry is Y-up. Rotate its local Y axis onto Bl3nd's Z-up axis.
    const geometry = new THREE.BoxGeometry(values.width, values.height, values.depth, 1, 1, 1);
    geometry.rotateX(Math.PI / 2);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const x = Number.isFinite(Number(cursor[0])) ? Number(cursor[0]) : 0;
    const y = Number.isFinite(Number(cursor[1])) ? Number(cursor[1]) : 0;
    const cursorZ = Number.isFinite(Number(cursor[2])) ? Number(cursor[2]) : 0;
    const baseZ = cursorZ - GROUND_CONTACT_OFFSET;
    const position = new THREE.Vector3(x, y, baseZ + values.height / 2);
    const surface = structureKind === 'platform' ? 'wood' : structureKind === 'wall' ? 'masonry' : 'stone';
    const color = structureKind === 'platform' ? 0x8a6744 : structureKind === 'wall' ? 0x9a9487 : 0x888b8c;
    geometry.userData.bl3ndSurfacePattern = surface;
    const material = createEnvironmentMaterial(THREE, surface, { color, roughness: 0.88, metalness: 0.01, flatShading: true });
    const title = STRUCTURE_DEFAULTS[structureKind].label;
    const name = makeUniqueObjectName(title, [...this.objects, ...this.cameras, ...this.lights]);
    const structure = this.addMeshFromGeometry(geometry, name, position, material);
    structure.userData.bl3ndEnvironmentType = 'structure';
    structure.userData.bl3ndStructureKind = structureKind;
    structure.userData.bl3ndStructureBaseDimensions = { ...values };
    structure.userData.bl3ndSurfacePattern = surface;
    structure.castShadow = true;
    structure.receiveShadow = true;
    return structure;
  }

  setStructureDimensions(structure = this.activeObject, dimensions = {}) {
    if (!this.objects.includes(structure) || !isStructureObject(structure)) return false;
    const result = resizeStructureObject(structure, dimensions);
    if (!result) return false;
    this.syncObjectSelectionAppearance();
    return result;
  }

  addTree(kind = 'pine', { at = this.cursor, groundSurface = null } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const treeKind = normalizeTreeKind(kind);
    const definition = TREE_DEFAULTS[treeKind];
    const geometry = createTreeGeometry(THREE, treeKind);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const x = Number.isFinite(Number(cursor[0])) ? Number(cursor[0]) : 0;
    const y = Number.isFinite(Number(cursor[1])) ? Number(cursor[1]) : 0;
    const cursorZ = Number.isFinite(Number(cursor[2])) ? Number(cursor[2]) : 0;
    const fallbackZ = cursorZ - GROUND_CONTACT_OFFSET;
    const surface = groundSurface || sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ });
    const position = new THREE.Vector3(x, y, surface.hit ? surface.height : (surface.height ?? fallbackZ));
    const material = createTreeMaterials(THREE, treeKind);
    const name = makeUniqueObjectName(definition.label, [...this.objects, ...this.cameras, ...this.lights]);
    const tree = this.addMeshFromGeometry(geometry, name, position, material);
    tree.userData.bl3ndEnvironmentType = 'tree';
    tree.userData.bl3ndTreeKind = treeKind;
    tree.userData.bl3ndSurfacePattern = 'bark';
    setVegetationWindSettings(tree, VEGETATION_WIND_DEFAULTS);
    tree.userData.bl3ndVegetationWindSeed = deriveVegetationWindSeed(tree);
    tree.castShadow = true;
    tree.receiveShadow = true;
    return tree;
  }

  addGrass({ seed = Date.now(), at = this.cursor, groundSurface = null } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const safeSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
    const geometry = createGrassGeometry(THREE, { seed: safeSeed });
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const x = Number.isFinite(Number(cursor[0])) ? Number(cursor[0]) : 0;
    const y = Number.isFinite(Number(cursor[1])) ? Number(cursor[1]) : 0;
    const cursorZ = Number.isFinite(Number(cursor[2])) ? Number(cursor[2]) : 0;
    const fallbackZ = cursorZ - GROUND_CONTACT_OFFSET;
    const surface = groundSurface || sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ });
    const position = new THREE.Vector3(x, y, surface.hit ? surface.height : (surface.height ?? fallbackZ));
    const material = createEnvironmentMaterial(THREE, 'foliage', {
      color: 0x4f803b, roughness: 0.94, metalness: 0, flatShading: true
    });
    const name = makeUniqueObjectName('Grass Tuft', [...this.objects, ...this.cameras, ...this.lights]);
    let grass;
    try {
      grass = this.addMeshFromGeometry(geometry, name, position, material);
    } catch (error) {
      geometry.dispose?.();
      material.dispose?.();
      throw error;
    }
    grass.userData.bl3ndEnvironmentType = 'grass';
    grass.userData.bl3ndSurfacePattern = 'foliage';
    grass.userData.bl3ndGrassSeed = safeSeed;
    setVegetationWindSettings(grass, VEGETATION_WIND_DEFAULTS);
    grass.userData.bl3ndVegetationWindSeed = safeSeed;
    grass.castShadow = true;
    grass.receiveShadow = true;
    return grass;
  }

  addGrassScatter(options = {}, { at = this.cursor } = {}) {
    const settings = normalizeGrassScatterOptions(options);
    const layout = generateGrassScatterLayout(settings);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const center = [0, 1, 2].map(axis => Number.isFinite(Number(cursor[axis])) ? Number(cursor[axis]) : 0);
    const originalObjects = new Set(this.objects);
    const originalSelection = new Set(this.selectedObjects);
    const originalActive = this.activeObject;
    const originalSelectionKind = this.activeSelectionKind;
    const originalMode = this.mode;
    const originalSelectionMode = this.selectionMode;
    const created = [];
    let skippedOutsideGround = 0;

    try {
      if (this.mode !== 'object') this.setMode('object');
      for (const item of layout) {
        const x = center[0] + item.x;
        const y = center[1] + item.y;
        const surface = sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ: center[2] - GROUND_CONTACT_OFFSET });
        if (surface.foundGround && !surface.hit) { skippedOutsideGround++; continue; }
        const grass = this.addGrass({ seed: item.seed, at: [x, y, center[2]], groundSurface: surface });
        if (surface.hit && surface.normal) {
          const up = new THREE.Vector3(0, 0, 1);
          const align = new THREE.Quaternion().setFromUnitVectors(up, surface.normal);
          const yaw = new THREE.Quaternion().setFromAxisAngle(surface.normal, item.rotation);
          grass.quaternion.copy(yaw.multiply(align));
        } else {
          grass.rotation.set(0, 0, item.rotation);
        }
        grass.scale.setScalar(item.scale);
        grass.updateMatrixWorld(true);
        created.push(grass);
      }
      if (created.length) {
        this.setActive(created[0]);
        for (const grass of created.slice(1)) this.setActive(grass, { additive: true });
      }
    } catch (error) {
      const added = this.objects.filter(mesh => !originalObjects.has(mesh));
      for (const mesh of added) {
        this.removeSelectionHelper(mesh);
        this.content.remove(mesh);
        mesh.geometry?.dispose?.();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
      }
      this.objects = this.objects.filter(mesh => originalObjects.has(mesh));
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.activeSelectionKind = originalSelectionKind;
      this.mode = originalMode;
      this.selectionMode = originalSelectionMode;
      this.syncObjectSelectionAppearance();
      this.syncLightSelectionAppearance();
      throw error;
    }

    return { tufts: created, count: created.length, requestedCount: settings.count, skippedOutsideGround, radius: settings.radius, seed: settings.seed };
  }

  addRock(kind = 'boulder', { seed = Date.now(), at = this.cursor, groundSurface = null } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const rockKind = normalizeRockKind(kind);
    const definition = ROCK_DEFAULTS[rockKind];
    const safeSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
    const geometry = createRockGeometry(THREE, { seed: safeSeed, kind: rockKind });
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const x = Number.isFinite(Number(cursor[0])) ? Number(cursor[0]) : 0;
    const y = Number.isFinite(Number(cursor[1])) ? Number(cursor[1]) : 0;
    const cursorZ = Number.isFinite(Number(cursor[2])) ? Number(cursor[2]) : 0;
    const fallbackZ = cursorZ - GROUND_CONTACT_OFFSET;
    const surface = groundSurface || sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ });
    const position = new THREE.Vector3(x, y, surface.hit ? surface.height : (surface.height ?? fallbackZ));
    const material = createEnvironmentMaterial(THREE, 'stone', {
      color: rockMaterialColor(safeSeed, rockKind), roughness: 0.94, metalness: 0.015, flatShading: true
    });
    const name = makeUniqueObjectName(definition.label, [...this.objects, ...this.cameras, ...this.lights]);
    let rock;
    try {
      rock = this.addMeshFromGeometry(geometry, name, position, material);
    } catch (error) {
      geometry.dispose?.();
      material.dispose?.();
      throw error;
    }
    rock.userData.bl3ndEnvironmentType = 'rock';
    rock.userData.bl3ndRockKind = rockKind;
    rock.userData.bl3ndRockSeed = safeSeed;
    rock.userData.bl3ndSurfacePattern = 'stone';
    rock.castShadow = true;
    rock.receiveShadow = true;
    const up = new THREE.Vector3(0, 0, 1);
    const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : up;
    const align = new THREE.Quaternion().setFromUnitVectors(up, normal);
    const yaw = new THREE.Quaternion().setFromAxisAngle(normal, (safeSeed / 0x100000000) * Math.PI * 2);
    rock.quaternion.copy(yaw.multiply(align));
    rock.updateMatrixWorld(true);
    return rock;
  }

  addRockScatter(options = {}, { at = this.cursor } = {}) {
    const settings = normalizeRockScatterOptions(options);
    const layout = generateRockScatterLayout(settings);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const center = [0, 1, 2].map(axis => Number.isFinite(Number(cursor[axis])) ? Number(cursor[axis]) : 0);
    const originalObjects = new Set(this.objects);
    const originalSelection = new Set(this.selectedObjects);
    const originalActive = this.activeObject;
    const originalSelectionKind = this.activeSelectionKind;
    const originalMode = this.mode;
    const originalSelectionMode = this.selectionMode;
    const originalNameCounter = this.nameCounter;
    const created = [];
    let skippedOutsideGround = 0;

    try {
      if (this.mode !== 'object') this.setMode('object');
      for (const item of layout) {
        const x = center[0] + item.x;
        const y = center[1] + item.y;
        const surface = sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ: center[2] - GROUND_CONTACT_OFFSET });
        if (surface.foundGround && !surface.hit) { skippedOutsideGround++; continue; }
        const rock = this.addRock(item.kind, {
          seed: item.seed,
          at: [x, y, center[2]],
          groundSurface: surface
        });
        if (surface.hit && surface.normal) {
          const up = new THREE.Vector3(0, 0, 1);
          const align = new THREE.Quaternion().setFromUnitVectors(up, surface.normal);
          const yaw = new THREE.Quaternion().setFromAxisAngle(surface.normal, item.rotation);
          rock.quaternion.copy(yaw.multiply(align));
        } else {
          rock.rotation.set(0, 0, item.rotation);
        }
        rock.scale.setScalar(item.scale);
        rock.updateMatrixWorld(true);
        created.push(rock);
      }
      if (created.length) {
        this.setActive(created[0]);
        for (const rock of created.slice(1)) this.setActive(rock, { additive: true });
      } else {
        this.mode = originalMode;
        this.selectionMode = originalSelectionMode;
        this.selectedObjects = originalSelection;
        this.activeObject = originalActive;
        this.activeSelectionKind = originalSelectionKind;
        this.syncObjectSelectionAppearance();
        this.syncLightSelectionAppearance();
      }
    } catch (error) {
      const added = this.objects.filter(mesh => !originalObjects.has(mesh));
      for (const mesh of added) {
        this.removeSelectionHelper(mesh);
        this.content.remove(mesh);
        mesh.geometry?.dispose?.();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
      }
      this.objects = this.objects.filter(mesh => originalObjects.has(mesh));
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.activeSelectionKind = originalSelectionKind;
      this.mode = originalMode;
      this.selectionMode = originalSelectionMode;
      this.nameCounter = originalNameCounter;
      this.syncObjectSelectionAppearance();
      this.syncLightSelectionAppearance();
      throw error;
    }

    return { rocks: created, count: created.length, requestedCount: settings.count, skippedOutsideGround, radius: settings.radius, kind: settings.kind, seed: settings.seed };
  }

  addTreeScatter(options = {}, { at = this.cursor } = {}) {
    const settings = normalizeTreeScatterOptions(options);
    const layout = generateTreeScatterLayout(settings);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const center = [0, 1, 2].map(axis => Number.isFinite(Number(cursor[axis])) ? Number(cursor[axis]) : 0);
    const originalObjects = new Set(this.objects);
    const originalSelection = new Set(this.selectedObjects);
    const originalActive = this.activeObject;
    const originalSelectionKind = this.activeSelectionKind;
    const originalMode = this.mode;
    const originalSelectionMode = this.selectionMode;
    const created = [];
    let skippedOutsideGround = 0;

    try {
      if (this.mode !== 'object') this.setMode('object');
      for (const item of layout) {
        const x = center[0] + item.x;
        const y = center[1] + item.y;
        const surface = sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ: center[2] - GROUND_CONTACT_OFFSET });
        if (surface.foundGround && !surface.hit) { skippedOutsideGround++; continue; }
        const tree = this.addTree(item.kind, {
          at: [x, y, center[2]],
          groundSurface: surface
        });
        tree.rotation.set(0, 0, item.rotation);
        tree.scale.setScalar(item.scale);
        tree.updateMatrixWorld(true);
        created.push(tree);
      }

      // Select the new grove as one multi-object set so it can be moved or
      // deleted together while every tree remains independently editable.
      if (created.length) {
        this.setActive(created[0]);
        for (const tree of created.slice(1)) this.setActive(tree, { additive: true });
      }
    } catch (error) {
      const added = this.objects.filter(mesh => !originalObjects.has(mesh));
      for (const mesh of added) {
        this.removeSelectionHelper(mesh);
        this.content.remove(mesh);
        mesh.geometry?.dispose?.();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
      }
      this.objects = this.objects.filter(mesh => originalObjects.has(mesh));
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.activeSelectionKind = originalSelectionKind;
      this.mode = originalMode;
      this.selectionMode = originalSelectionMode;
      this.syncObjectSelectionAppearance();
      this.syncLightSelectionAppearance();
      throw error;
    }

    return { trees: created, count: created.length, requestedCount: settings.count, skippedOutsideGround, radius: settings.radius, kind: settings.kind, seed: settings.seed };
  }

  addFlower(kind = 'daisy', { seed = Date.now(), at = this.cursor, groundSurface = null } = {}) {
    if (this.mode !== 'object') this.setMode('object');
    const flowerKind = normalizeFlowerKind(kind);
    const definition = FLOWER_DEFAULTS[flowerKind];
    const safeSeed = Number.isFinite(Number(seed)) ? (Math.trunc(Number(seed)) >>> 0) : 1;
    const geometry = createFlowerGeometry(THREE, { kind: flowerKind, seed: safeSeed });
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const x = Number.isFinite(Number(cursor[0])) ? Number(cursor[0]) : 0;
    const y = Number.isFinite(Number(cursor[1])) ? Number(cursor[1]) : 0;
    const cursorZ = Number.isFinite(Number(cursor[2])) ? Number(cursor[2]) : 0;
    const fallbackZ = cursorZ - GROUND_CONTACT_OFFSET;
    const surface = groundSurface || sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ });
    const position = new THREE.Vector3(x, y, surface.hit ? surface.height : (surface.height ?? fallbackZ));
    const material = createFlowerMaterials(THREE, flowerKind);
    const name = makeUniqueObjectName(definition.label, [...this.objects, ...this.cameras, ...this.lights]);
    let flower;
    try {
      flower = this.addMeshFromGeometry(geometry, name, position, material);
    } catch (error) {
      geometry.dispose?.();
      for (const item of material) item?.dispose?.();
      throw error;
    }
    flower.userData.bl3ndEnvironmentType = 'flower';
    flower.userData.bl3ndFlowerKind = flowerKind;
    flower.userData.bl3ndFlowerSeed = safeSeed;
    flower.userData.bl3ndSurfacePattern = 'foliage';
    setVegetationWindSettings(flower, VEGETATION_WIND_DEFAULTS);
    flower.userData.bl3ndVegetationWindSeed = safeSeed;
    flower.castShadow = true;
    flower.receiveShadow = true;
    const up = new THREE.Vector3(0, 0, 1);
    const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : up;
    const align = new THREE.Quaternion().setFromUnitVectors(up, normal);
    const yaw = new THREE.Quaternion().setFromAxisAngle(normal, (safeSeed / 0x100000000) * Math.PI * 2);
    flower.quaternion.copy(yaw.multiply(align));
    flower.updateMatrixWorld(true);
    return flower;
  }

  addFlowerScatter(options = {}, { at = this.cursor } = {}) {
    const settings = normalizeFlowerScatterOptions(options);
    const layout = generateFlowerScatterLayout(settings);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const center = [0, 1, 2].map(axis => Number.isFinite(Number(cursor[axis])) ? Number(cursor[axis]) : 0);
    const originalObjects = new Set(this.objects);
    const originalSelection = new Set(this.selectedObjects);
    const originalActive = this.activeObject;
    const originalSelectionKind = this.activeSelectionKind;
    const originalMode = this.mode;
    const originalSelectionMode = this.selectionMode;
    const originalNameCounter = this.nameCounter;
    const created = [];
    let skippedOutsideGround = 0;

    try {
      if (this.mode !== 'object') this.setMode('object');
      for (const item of layout) {
        const x = center[0] + item.x;
        const y = center[1] + item.y;
        const surface = sampleGroundSurfaceAt(THREE, this.objects, x, y, { fallbackZ: center[2] - GROUND_CONTACT_OFFSET });
        if (surface.foundGround && !surface.hit) { skippedOutsideGround++; continue; }
        const flower = this.addFlower(item.kind, { seed: item.seed, at: [x, y, center[2]], groundSurface: surface });
        const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
        const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
        const yaw = new THREE.Quaternion().setFromAxisAngle(normal, item.rotation);
        flower.quaternion.copy(yaw.multiply(align));
        flower.scale.setScalar(item.scale);
        flower.updateMatrixWorld(true);
        created.push(flower);
      }
      if (created.length) {
        this.setActive(created[0]);
        for (const flower of created.slice(1)) this.setActive(flower, { additive: true });
      } else {
        this.mode = originalMode;
        this.selectionMode = originalSelectionMode;
        this.selectedObjects = originalSelection;
        this.activeObject = originalActive;
        this.activeSelectionKind = originalSelectionKind;
        this.syncObjectSelectionAppearance();
        this.syncLightSelectionAppearance();
      }
    } catch (error) {
      const added = this.objects.filter(mesh => !originalObjects.has(mesh));
      for (const mesh of added) {
        this.removeSelectionHelper(mesh);
        this.content.remove(mesh);
        mesh.geometry?.dispose?.();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
      }
      this.objects = this.objects.filter(mesh => originalObjects.has(mesh));
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.activeSelectionKind = originalSelectionKind;
      this.mode = originalMode;
      this.selectionMode = originalSelectionMode;
      this.nameCounter = originalNameCounter;
      this.syncObjectSelectionAppearance();
      this.syncLightSelectionAppearance();
      throw error;
    }

    return { flowers: created, count: created.length, requestedCount: settings.count, skippedOutsideGround, radius: settings.radius, kind: settings.kind, seed: settings.seed };
  }

  addBiomeScatter(options = {}, { at = this.cursor } = {}) {
    const settings = normalizeBiomeScatterOptions(options);
    const layout = generateBiomeScatterLayout(settings);
    const cursor = at?.toArray?.() || at || [0, 0, 0];
    const center = [0, 1, 2].map(axis => Number.isFinite(Number(cursor[axis])) ? Number(cursor[axis]) : 0);
    const originalObjects = new Set(this.objects);
    const originalSelection = new Set(this.selectedObjects);
    const originalActive = this.activeObject;
    const originalSelectionKind = this.activeSelectionKind;
    const originalMode = this.mode;
    const originalSelectionMode = this.selectionMode;
    const originalNameCounter = this.nameCounter;
    const created = [];
    const counts = { trees: 0, grass: 0, flowers: 0, rocks: 0 };
    let skippedOutsideGround = 0;

    try {
      if (this.mode !== 'object') this.setMode('object');
      for (const item of layout) {
        const x = center[0] + item.x;
        const y = center[1] + item.y;
        const surface = sampleGroundSurfaceAt(THREE, this.objects, x, y, {
          fallbackZ: center[2] - GROUND_CONTACT_OFFSET
        });
        if (surface.foundGround && !surface.hit) {
          skippedOutsideGround++;
          continue;
        }
        const location = [x, y, center[2]];
        let object;
        if (item.type === 'tree') {
          object = this.addTree(item.kind, { at: location, groundSurface: surface });
          // Trees stay upright; their local yaw is still randomized.
          object.rotation.set(0, 0, item.rotation);
          counts.trees++;
        } else if (item.type === 'grass') {
          object = this.addGrass({ seed: item.seed, at: location, groundSurface: surface });
          const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
          const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
          const yaw = new THREE.Quaternion().setFromAxisAngle(normal, item.rotation);
          object.quaternion.copy(yaw.multiply(align));
          counts.grass++;
        } else if (item.type === 'flower') {
          object = this.addFlower(item.kind, { seed: item.seed, at: location, groundSurface: surface });
          const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
          const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
          const yaw = new THREE.Quaternion().setFromAxisAngle(normal, item.rotation);
          object.quaternion.copy(yaw.multiply(align));
          counts.flowers++;
        } else if (item.type === 'rock') {
          object = this.addRock(item.kind, { seed: item.seed, at: location, groundSurface: surface });
          const normal = surface.hit && surface.normal ? surface.normal.clone().normalize() : new THREE.Vector3(0, 0, 1);
          const align = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), normal);
          const yaw = new THREE.Quaternion().setFromAxisAngle(normal, item.rotation);
          object.quaternion.copy(yaw.multiply(align));
          counts.rocks++;
        } else {
          throw new Error(`Unsupported biome object type: ${item.type}`);
        }
        object.scale.setScalar(item.scale);
        object.updateMatrixWorld(true);
        created.push(object);
      }

      if (created.length) {
        this.setActive(created[0]);
        for (const object of created.slice(1)) this.setActive(object, { additive: true });
      } else {
        this.selectedObjects = originalSelection;
        this.activeObject = originalActive;
        this.activeSelectionKind = originalSelectionKind;
        this.mode = originalMode;
        this.selectionMode = originalSelectionMode;
        this.syncObjectSelectionAppearance();
        this.syncLightSelectionAppearance();
      }
    } catch (error) {
      const added = this.objects.filter(mesh => !originalObjects.has(mesh));
      for (const mesh of added) {
        this.removeSelectionHelper(mesh);
        this.content.remove(mesh);
        mesh.geometry?.dispose?.();
        for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material?.dispose?.();
      }
      this.objects = this.objects.filter(mesh => originalObjects.has(mesh));
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.activeSelectionKind = originalSelectionKind;
      this.mode = originalMode;
      this.selectionMode = originalSelectionMode;
      this.nameCounter = originalNameCounter;
      this.syncObjectSelectionAppearance();
      this.syncLightSelectionAppearance();
      throw error;
    }

    return {
      objects: created,
      count: created.length,
      requestedCount: layout.length,
      counts,
      skippedOutsideGround,
      biome: settings.biome,
      density: settings.density,
      radius: settings.radius,
      seed: settings.seed
    };
  }

  addMeshFromGeometry(geometry, name = 'Mesh', at = this.cursor, material = null) {
    const hem = HalfEdgeMesh.fromBufferGeometry(geometry);
    hem.setSelectionMode(this.selectionMode);
    const treeKind = geometry.userData?.bl3ndTreeKind || null;
    const flowerKind = geometry.userData?.bl3ndFlowerKind || null;
    const surfacePattern = geometry.userData?.bl3ndSurfacePattern || null;
    const renderGeometry = this.geometryFromHem(hem, { treeKind, flowerKind, surfacePattern, inheritActive: false });
    const renderMaterial = material || DEFAULT_MATERIAL();
    // Edit Mode transforms can legitimately fold adjacent polygons through
    // their shared vertices. Keep both sides visible in the modeling viewport
    // rather than presenting back-facing folded triangles as missing geometry.
    for (const item of Array.isArray(renderMaterial) ? renderMaterial : [renderMaterial]) {
      if (item) { item.side = THREE.DoubleSide; item.needsUpdate = true; }
    }
    const mesh = new THREE.Mesh(renderGeometry, renderMaterial);
    mesh.name = name; mesh.position.copy(at); mesh.castShadow = true; mesh.receiveShadow = true;
    mesh.userData.hem = hem; mesh.userData.modifiers = [];
    mesh.userData.bl3ndConstraintObjectId = this.allocateConstraintObjectId();
    mesh.userData.bl3ndCollectionId = resolveSceneCollectionId(this.collections, this.activeCollectionId);
    const baseMaterial = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    mesh.userData.baseMaterialColor = baseMaterial?.color?.getHex?.('srgb') ?? 0xc8cbd0;
    this.content.add(mesh); this.objects.push(mesh); this.setActive(mesh);
    return mesh;
  }

  geometryFromHem(hem, { treeKind = null, flowerKind = null, surfacePattern = null, textureScale = 1, uvMapping = null, uvBounds = null, uvTransform = null, uvCornerOverrides = null, groundSurfaceLayers = null, textureSpaceOffset = null, faceMaterialIndices = null, materialCount = 1, inheritActive = true } = {}) {
    if (inheritActive && !treeKind && isTreeObject(this.activeObject)) treeKind = this.activeObject.userData.bl3ndTreeKind;
    if (inheritActive && !surfacePattern && this.activeObject?.userData?.bl3ndSurfacePattern) surfacePattern = this.activeObject.userData.bl3ndSurfacePattern;
    const data = hem.toBufferGeometry(); let geometry = new THREE.BufferGeometry();
    const texturePositions = addTextureSpaceOffset(data.positions, textureSpaceOffset);
    geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
    geometry.setAttribute('bl3ndSkinVertexId', new THREE.BufferAttribute(Uint32Array.from({ length: hem.positions.length }, (_, index) => index), 1));
    geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
    if (treeKind && Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, treeKind)) {
      applyTreeMaterialGroups(geometry, data.positions, data.indices, treeKind);
      applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: 'bark', kind: 'tree', scale: textureScale });
    } else if (flowerKind && Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, flowerKind)) {
      applyFlowerMaterialGroups(geometry, data.positions, data.indices, flowerKind);
      applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: 'foliage', kind: 'surface', scale: textureScale });
    } else if (surfacePattern) {
      applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: surfacePattern, kind: 'surface', scale: textureScale });
    }
    let normalsPreservedBySeamSplit = false;
    if (uvMapping === 'planar' || uvMapping === 'smart') applyPlanarUVs(THREE, geometry, texturePositions, uvBounds);
    else if (['box', 'cylinder', 'sphere'].includes(uvMapping)) {
      const apply = uvMapping === 'box' ? applyBoxUVs : uvMapping === 'cylinder' ? applyCylinderUVs : applySphereUVs;
      const expanded = apply(THREE, geometry, texturePositions, data.indices, uvBounds);
      if (expanded) {
        geometry.dispose();
        geometry = expanded;
        normalsPreservedBySeamSplit = true;
      }
    }
    if (geometry.getAttribute('uv') && uvTransform) applyUVTransform(geometry, uvTransform);
    if (geometry.getAttribute('uv') && uvCornerOverrides) {
      const expanded = applyUVCornerOverrides(THREE, geometry, uvCornerOverrides);
      if (expanded) { geometry.dispose(); geometry = expanded; normalsPreservedBySeamSplit = true; }
    }
    if (Array.isArray(faceMaterialIndices)) applyFaceMaterialGroups(geometry, hem, faceMaterialIndices, materialCount);
    else if (materialCount > 1) applyFaceMaterialGroups(geometry, hem, new Array(hem.faces.length).fill(0), materialCount);
    const skinVertexIds = geometry.getAttribute('bl3ndSkinVertexId');
    if (skinVertexIds?.array?.length === geometry.getAttribute('position')?.count) {
      geometry.userData.bl3ndSkinSourceVertices = Array.from(skinVertexIds.array, Number);
      geometry.deleteAttribute('bl3ndSkinVertexId');
    }
    if (!normalsPreservedBySeamSplit) geometry.computeVertexNormals();
    if (groundSurfaceLayers) {
      const colors = buildGroundSurfaceLayerColors(
        geometry.getAttribute('position'), geometry.getAttribute('normal'), groundSurfaceLayers
      );
      if (colors) geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
      applyGroundSurfaceLayerUVs(THREE, geometry, geometry.getAttribute('position'));
    }
    geometry.computeBoundingSphere();
    return geometry;
  }

  updateMesh(mesh = this.activeObject, { disposePrevious = true } = {}) {
    if (!mesh?.userData?.hem) return;
    if (mesh.userData.bl3ndVertexGroups) {
      mesh.userData.bl3ndVertexGroups = normalizeVertexGroupState(
        mesh.userData.bl3ndVertexGroups,
        mesh.userData.hem.positions.length,
        getVertexGroupTopologySignature(mesh.userData.hem)
      );
    }
    const topologySignature = (mesh.userData.bl3ndUVCornerOverrides || mesh.userData.bl3ndUVSeamEdges || mesh.userData.bl3ndUVPinnedTriangles || mesh.userData.bl3ndUVVertexPins)
      ? getUVCornerTopologySignature(mesh.userData.hem) : null;
    if (mesh.userData.bl3ndUVCornerOverrides && mesh.userData.bl3ndUVCornerSignature !== topologySignature) {
      delete mesh.userData.bl3ndUVCornerOverrides;
      delete mesh.userData.bl3ndUVCornerSignature;
      if (mesh.userData.bl3ndUVMapping === 'smart') {
        mesh.userData.bl3ndUVMapping = 'planar';
        mesh.userData.bl3ndUVBounds = calculatePlanarUVBounds(mesh.userData.hem.positions.flat());
        delete mesh.userData.bl3ndUVSmartStats;
      }
    }
    if (mesh.userData.bl3ndUVSeamEdges && mesh.userData.bl3ndUVSeamSignature !== topologySignature) {
      delete mesh.userData.bl3ndUVSeamEdges;
      delete mesh.userData.bl3ndUVSeamSignature;
    }
    if (mesh.userData.bl3ndUVPinnedTriangles && mesh.userData.bl3ndUVPinSignature !== topologySignature) {
      delete mesh.userData.bl3ndUVPinnedTriangles;
      delete mesh.userData.bl3ndUVPinSignature;
    }
    if (mesh.userData.bl3ndUVVertexPins && mesh.userData.bl3ndUVVertexPinSignature !== topologySignature) {
      delete mesh.userData.bl3ndUVVertexPins;
      delete mesh.userData.bl3ndUVVertexPinSignature;
    }
    const faceMaterialIndices = mesh.userData.bl3ndFaceMaterialIndices;
    const materialSlots = Array.isArray(mesh.material) ? mesh.material.length : 1;
    const validFaceMaterialIndices = Array.isArray(faceMaterialIndices) &&
      mesh.userData.bl3ndFaceMaterialSignature === faceMaterialTopologySignature(mesh.userData.hem) &&
      faceMaterialIndices.length === mesh.userData.hem.faces.length &&
      faceMaterialIndices.every(index => Number.isInteger(index) && index >= 0 && index < materialSlots)
      ? faceMaterialIndices : null;
    const invalidateFaceMaterialIndices = faceMaterialIndices != null && !validFaceMaterialIndices;
    const groundSurfaceLayers = isGroundObject(mesh)
      ? { ...normalizeGroundSurfaceLayerSettings(mesh.userData.bl3ndGroundSurfaceLayerProfile, mesh.userData.bl3ndGroundSurfaceLayerStrength), ...normalizeGroundSurfaceLayerControls(mesh.userData.bl3ndGroundSurfaceLayerControls) }
      : null;
    const groundLayersEnabled = Boolean(groundSurfaceLayers && groundSurfaceLayers.profile !== 'off' && groundSurfaceLayers.strength > 0);
    if (isGroundObject(mesh)) {
      clearGroundSurfaceLayerMap(mesh);
      mesh.userData.bl3ndGroundSurfaceLayerSourceMap ||= groundMaterialList(mesh)[0]?.map || null;
      mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap ||= groundMaterialList(mesh)[0]?.roughnessMap || null;
      mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap ||= groundMaterialList(mesh)[0]?.normalMap || null;
    }
    const previous = mesh.geometry; mesh.geometry = this.geometryFromHem(mesh.userData.hem, {
      treeKind: isTreeObject(mesh) ? mesh.userData.bl3ndTreeKind : null,
      flowerKind: isFlowerObject(mesh) ? mesh.userData.bl3ndFlowerKind : null,
      surfacePattern: mesh.userData.bl3ndSurfacePattern || null,
      textureScale: mesh.userData.bl3ndTextureScale || 1,
      uvMapping: mesh.userData.bl3ndUVMapping || null,
      uvBounds: mesh.userData.bl3ndUVBounds || null,
      uvTransform: mesh.userData.bl3ndUVTransform || null,
      uvCornerOverrides: mesh.userData.bl3ndUVCornerOverrides || null,
      textureSpaceOffset: mesh.userData.bl3ndTextureSpaceOffset || null,
      groundSurfaceLayers: groundLayersEnabled
        ? { ...groundSurfaceLayers, size: normalizeGroundSize(mesh.userData.bl3ndGroundBaseSize), paintMask: getGroundSurfacePaintMask(normalizeGroundSurfacePaintMasks(mesh.userData.bl3ndGroundSurfaceLayerPaintMasks, mesh.userData.bl3ndGroundSurfaceLayerPaintMask), groundSurfaceLayers.profile) } : null,
      faceMaterialIndices: validFaceMaterialIndices || (materialSlots > 1 ? new Array(mesh.userData.hem.faces.length).fill(0) : null),
      materialCount: materialSlots,
      inheritActive: false
    });
    if (invalidateFaceMaterialIndices) {
      delete mesh.userData.bl3ndFaceMaterialIndices;
      delete mesh.userData.bl3ndFaceMaterialSignature;
    }
    if (isGroundObject(mesh)) {
      const textured = groundLayersEnabled && applyGroundSurfaceLayerMap(THREE, mesh, mesh.geometry, {
        ...groundSurfaceLayers, paintMask: getGroundSurfacePaintMask(normalizeGroundSurfacePaintMasks(mesh.userData.bl3ndGroundSurfaceLayerPaintMasks, mesh.userData.bl3ndGroundSurfaceLayerPaintMask), groundSurfaceLayers.profile)
      });
      if (!textured) {
        for (const target of groundMaterialList(mesh)) {
          const enabled = groundLayersEnabled;
          if (target.vertexColors !== enabled) { target.vertexColors = enabled; target.needsUpdate = true; }
        }
      }
    }
    if (mesh.userData.evaluatedGeometry === previous) delete mesh.userData.evaluatedGeometry;
    if (disposePrevious) previous?.dispose?.();
    if (this.objects.includes(mesh)) this.applyArmatureSkinning(mesh);
  }

  removeSelectionHelper(mesh) {
    const helper = this.selectionHelpers.get(mesh);
    if (!helper) return false;
    helper.parent?.remove(helper);
    helper.geometry?.dispose?.();
    for (const material of Array.isArray(helper.material) ? helper.material : [helper.material]) material?.dispose?.();
    this.selectionHelpers.delete(mesh);
    return true;
  }

  syncObjectSelectionAppearance() {
    for (const item of this.objects) {
      const selected = this.selectedObjects.has(item);
      const active = item === this.activeObject;
      let helper = this.selectionHelpers.get(item);
      if (selected) {
        if (!helper) {
          helper = new THREE.BoxHelper(item, active ? 0xffa34a : 0x43bfe8);
          helper.name = `${item.name} Selection Outline`;
          helper.userData.bl3ndSelectionOutline = true;
          helper.renderOrder = 1000;
          helper.material.depthTest = true;
          helper.material.depthWrite = false;
          helper.material.toneMapped = false;
          this.scene.add(helper);
          this.selectionHelpers.set(item, helper);
        }
        helper.material.color.setHex(active ? 0xffa34a : 0x43bfe8);
        helper.visible = this.mode === 'object' && isObjectHierarchyVisible(item);
        helper.update();
      } else if (helper) {
        this.removeSelectionHelper(item);
      }
      // Never use emissive as a selection tint: it changes the perceived
      // Base Color (red→orange, blue→purple, green→yellow) and overwrites
      // emissive values authored by imported materials.
      item.userData.objectSelected = selected;
      item.userData.objectActive = active;
    }
  }

  setActive(mesh, { additive = false, toggle = false, preserveSelection = false } = {}) {
    if (preserveSelection) {
      const selectable = object => this.objects.includes(object) && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true;
      this.selectedObjects = new Set([...this.selectedObjects].filter(selectable));
      this.activeObject = selectable(mesh) && this.selectedObjects.has(mesh)
        ? mesh
        : [...this.selectedObjects].at(-1) || null;
    } else {
      const next = resolveObjectSelection({
        objects: this.objects,
        selectedObjects: [...this.selectedObjects],
        activeObject: this.activeObject,
        mesh,
        additive,
        toggle
      });
      this.selectedObjects = new Set(next.selectedObjects);
      this.activeObject = next.activeObject;
      this.activeSelectionKind = 'mesh';
    }
    this.syncObjectSelectionAppearance();
    if (!preserveSelection) this.syncLightSelectionAppearance();
    return this.activeObject;
  }

  getSelectedObjects() {
    return this.objects.filter(item => this.selectedObjects.has(item));
  }


  hasCursorSelection() {
    if (this.mode === 'object') {
      if (this.activeSelectionKind && this.activeSelectionKind !== 'mesh') return false;
      let targets = this.getSelectedObjects();
      if (!targets.length && this.activeObject && this.objects.includes(this.activeObject)) targets = [this.activeObject];
      return targets.length > 0 && targets.every(mesh => this.objects.includes(mesh) && isObjectHierarchyVisible(mesh));
    }
    if (this.mode !== 'edit') return false;
    const mesh = this.activeObject;
    const hem = mesh?.userData?.hem;
    if (!mesh || !this.objects.includes(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData?.bl3ndColdMeshRef || !hem) return false;
    const selection = hem.selectionMode === 'vertex' ? hem.vertexSelection
      : hem.selectionMode === 'edge' ? hem.edgeSelection
        : hem.selectionMode === 'face' ? hem.faceSelection : null;
    return selection instanceof Set && selection.size > 0;
  }

  getSelectionCenterWorld() {
    if (!this.hasCursorSelection()) return null;
    if (this.mode === 'object') {
      if (this.activeSelectionKind && this.activeSelectionKind !== 'mesh') return null;
      let targets = this.getSelectedObjects();
      if (!targets.length && this.activeObject && this.objects.includes(this.activeObject)) targets = [this.activeObject];
      if (!targets.length) return null;
      const origins = [];
      for (const mesh of targets) {
        if (!this.objects.includes(mesh) || !isObjectHierarchyVisible(mesh)) return null;
        mesh.updateWorldMatrix?.(true, false);
        const point = mesh.getWorldPosition?.(new THREE.Vector3());
        if (!point || ![point.x, point.y, point.z].every(Number.isFinite)) return null;
        origins.push(point.toArray());
      }
      return averageSelectionPoints(origins);
    }
    if (this.mode !== 'edit') return null;
    const mesh = this.activeObject;
    const hem = mesh?.userData?.hem;
    if (!mesh || !this.objects.includes(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData?.bl3ndColdMeshRef || !hem) return null;
    const localCenters = getEditSelectionLocalCenters(hem);
    if (!localCenters?.length) return null;
    mesh.updateWorldMatrix?.(true, false);
    const worldCenters = [];
    for (const center of localCenters) {
      const world = mesh.localToWorld(new THREE.Vector3(...center));
      if (![world.x, world.y, world.z].every(Number.isFinite)) return null;
      worldCenters.push(world.toArray());
    }
    return averageSelectionPoints(worldCenters);
  }

  setObjectOrigin(mode = 'geometry') {
    if (this.mode !== 'object' || !['geometry', 'cursor'].includes(mode)) return false;
    if (this.activeSelectionKind && this.activeSelectionKind !== 'mesh') {
      return { changed: false, reason: 'Select a mesh object before changing its origin.' };
    }
    const selected = this.getSelectedObjects();
    const targets = selected.length ? selected : this.activeObject && this.objects.includes(this.activeObject) ? [this.activeObject] : [];
    if (!targets.length) return { changed: false, reason: 'Select one or more objects in Object Mode.' };
    if (targets.some(mesh => normalizeTransformKeyframes(mesh.userData?.bl3ndTransformKeyframes).length)) {
      return { changed: false, reason: 'Change object origins before creating transform keyframes. Origin changes are not yet retargeted through animation tracks.' };
    }

    const plans = [];
    for (const mesh of targets) {
      const hem = mesh?.userData?.hem;
      const modifiers = Array.isArray(mesh?.userData?.modifiers) ? mesh.userData.modifiers : [];
      const positionAttribute = mesh?.geometry?.getAttribute?.('position');
      if (!this.objects.includes(mesh) || !hasValidOriginPositions(hem?.positions) || !positionAttribute || mesh.userData?.bl3ndColdMeshRef) {
        return { changed: false, reason: `Editable geometry for “${mesh?.name || 'Object'}” is not ready or contains invalid coordinates.` };
      }
      if (!Number.isInteger(positionAttribute.count) || positionAttribute.count < 1 || positionAttribute.itemSize < 3 ||
        ![mesh.position.x, mesh.position.y, mesh.position.z, mesh.rotation.x, mesh.rotation.y, mesh.rotation.z].every(Number.isFinite)) {
        return { changed: false, reason: `“${mesh.name || 'Object'}” has an invalid render transform or position buffer.` };
      }
      for (let index = 0; index < positionAttribute.count; index++) {
        if (![positionAttribute.getX(index), positionAttribute.getY(index), positionAttribute.getZ(index)].every(Number.isFinite)) {
          return { changed: false, reason: `“${mesh.name || 'Object'}” has invalid rendered vertices.` };
        }
      }
      if (mesh.userData?.bl3ndEnvironmentType || modifiers.length || mesh.userData?.evaluatedGeometry || mesh.children?.length) {
        return { changed: false, reason: `“${mesh.name || 'Object'}” uses a generated environment, modifier, evaluated mesh or child object that is not supported by this origin operation.` };
      }
      if (![mesh.scale.x, mesh.scale.y, mesh.scale.z].every(value => Number.isFinite(value) && Math.abs(value) > 1e-9)) {
        return { changed: false, reason: `“${mesh.name || 'Object'}” has a zero or invalid scale.` };
      }
      const cursorLocal = mode === 'cursor'
        ? (mesh.updateWorldMatrix?.(true, false), mesh.worldToLocal(this.cursor.clone()).toArray())
        : null;
      const offset = getObjectOriginOffset(hem.positions, mode, cursorLocal);
      if (!offset || !offset.every(Number.isFinite)) return { changed: false, reason: `Could not calculate a safe origin for “${mesh.name || 'Object'}”.` };
      if (Math.hypot(...offset) <= 1e-10) continue;
      mesh.updateWorldMatrix?.(true, false);
      const newOriginWorld = mesh.localToWorld(new THREE.Vector3(...offset));
      const parent = mesh.parent;
      parent?.updateWorldMatrix?.(true, false);
      const newPosition = parent ? parent.worldToLocal(newOriginWorld.clone()) : newOriginWorld;
      if (![newPosition.x, newPosition.y, newPosition.z].every(Number.isFinite)) {
        return { changed: false, reason: `Could not preserve the world transform for “${mesh.name || 'Object'}”.` };
      }
      const sourceTopologySignature = (mesh.userData.bl3ndUVCornerOverrides || mesh.userData.bl3ndUVSeamEdges || mesh.userData.bl3ndUVPinnedTriangles || mesh.userData.bl3ndUVVertexPins)
        ? getUVCornerTopologySignature(hem) : null;
      plans.push({ mesh, offset, newPosition, nextTextureOffset: addOriginOffsets(mesh.userData.bl3ndTextureSpaceOffset, offset), sourceTopologySignature });
    }
    if (!plans.length) return { changed: false, reason: 'The selected object origins are already at the requested locations.' };

    for (const plan of plans) {
      const { mesh, offset, newPosition, nextTextureOffset, sourceTopologySignature } = plan;
      const positions = mesh.userData.hem.positions;
      for (const point of positions) {
        point[0] -= offset[0];
        point[1] -= offset[1];
        point[2] -= offset[2];
      }
      const attribute = mesh.geometry.getAttribute('position');
      for (let index = 0; index < attribute.count; index++) {
        attribute.setXYZ(index, attribute.getX(index) - offset[0], attribute.getY(index) - offset[1], attribute.getZ(index) - offset[2]);
      }
      attribute.needsUpdate = true;
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
      mesh.position.copy(newPosition);
      mesh.userData.bl3ndTextureSpaceOffset = nextTextureOffset;
      if (sourceTopologySignature) {
        const nextTopologySignature = getUVCornerTopologySignature(mesh.userData.hem);
        const signatureFields = [
          ['bl3ndUVCornerOverrides', 'bl3ndUVCornerSignature'],
          ['bl3ndUVSeamEdges', 'bl3ndUVSeamSignature'],
          ['bl3ndUVPinnedTriangles', 'bl3ndUVPinSignature'],
          ['bl3ndUVVertexPins', 'bl3ndUVVertexPinSignature']
        ];
        for (const [dataKey, signatureKey] of signatureFields) {
          if (mesh.userData[dataKey] && mesh.userData[signatureKey] === sourceTopologySignature) {
            mesh.userData[signatureKey] = nextTopologySignature;
          }
        }
      }
      mesh.updateMatrixWorld(true);
    }
    this.syncObjectSelectionAppearance();
    return { changed: true, count: plans.length, mode };
  }

  createArmatureGuide(record) {
    const normalized = normalizeArmatureRecord(record);
    if (!normalized) throw new Error('Cannot build a guide for an invalid armature.');
    const root = new THREE.Group();
    root.name = `${normalized.name} · Armature`;
    root.userData.bl3ndArmatureHelper = true;
    root.userData.bl3ndArmatureId = normalized.id;
    root.position.fromArray(normalized.position);
    root.rotation.order = 'XYZ';
    root.rotation.set(...normalized.rotation);
    root.scale.fromArray(normalized.scale);
    root.visible = normalized.visible !== false;

    const order = buildArmatureBoneEvaluationOrder(normalized.bones);
    if (!order.ok) throw new Error(order.reason);
    const restMatrices = new Map();
    const poseGroups = new Map();
    const bonePickRecords = [];
    const up = new THREE.Vector3(0, 1, 0);
    const unitScale = new THREE.Vector3(1, 1, 1);
    for (const bone of order.order) {
      const head = new THREE.Vector3(...bone.head);
      const tail = new THREE.Vector3(...bone.tail);
      const direction = tail.clone().sub(head);
      const length = direction.length();
      if (!Number.isFinite(length) || length < ARMATURE_LIMITS.minimumBoneLength) continue;
      const restQuaternion = new THREE.Quaternion().setFromUnitVectors(up, direction.normalize());
      if (Math.abs(bone.roll) > 1e-12) restQuaternion.multiply(new THREE.Quaternion().setFromAxisAngle(up, bone.roll));
      const restWorld = new THREE.Matrix4().compose(head, restQuaternion, unitScale);
      let localRest = restWorld;
      if (bone.parentId) {
        const parentRest = restMatrices.get(bone.parentId);
        if (!parentRest) throw new Error('Armature bone order references an unavailable parent.');
        localRest = parentRest.clone().invert().multiply(restWorld);
      }
      const localPosition = new THREE.Vector3();
      const localQuaternion = new THREE.Quaternion();
      const localScale = new THREE.Vector3();
      localRest.decompose(localPosition, localQuaternion, localScale);
      const restGroup = new THREE.Group();
      restGroup.name = `${bone.name} · Rest`;
      restGroup.position.copy(localPosition);
      restGroup.quaternion.copy(localQuaternion);
      restGroup.scale.copy(localScale);
      const parentGroup = bone.parentId ? poseGroups.get(bone.parentId) : root;
      (parentGroup || root).add(restGroup);
      const poseGroup = new THREE.Group();
      poseGroup.name = `${bone.name} · Pose`;
      poseGroup.position.fromArray(bone.pose.location);
      poseGroup.rotation.order = 'XYZ';
      poseGroup.rotation.set(...bone.pose.rotation);
      poseGroup.scale.fromArray(bone.pose.scale);
      restGroup.add(poseGroup);

      const radius = Math.max(0.012, Math.min(0.09, length * 0.075));
      const ringY = length * 0.22;
      const positions = new Float32Array([
        0, 0, 0,
        -radius, ringY, -radius, radius, ringY, -radius,
        radius, ringY, radius, -radius, ringY, radius,
        0, length, 0
      ]);
      const indices = [0, 2, 1, 0, 3, 2, 0, 4, 3, 0, 1, 4, 5, 1, 2, 5, 2, 3, 5, 3, 4, 5, 5, 4, 1];
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(indices);
      geometry.computeVertexNormals();
      const baseColor = bone.parentId ? 0x8cc5ee : 0xf0c27a;
      const material = new THREE.MeshBasicMaterial({
        color: baseColor,
        side: THREE.DoubleSide, depthTest: true, depthWrite: false,
        transparent: true, opacity: 0.82
      });
      const visual = new THREE.Mesh(geometry, material);
      visual.name = `${bone.name} · Bone Guide`;
      visual.userData.bl3ndArmatureBoneId = bone.id;
      visual.userData.bl3ndArmatureId = normalized.id;
      visual.userData.bl3ndArmatureBoneVisual = true;
      visual.userData.bl3ndArmatureBaseColor = baseColor;
      visual.renderOrder = 20;
      poseGroup.add(visual);

      // One instanced hit-volume mesh per armature keeps touch/pen picking
      // forgiving without adding a draw call for every bone or changing its
      // visible silhouette.
      bonePickRecords.push({ id: bone.id, poseGroup, length });
      restMatrices.set(bone.id, restWorld);
      poseGroups.set(bone.id, poseGroup);
    }
    root.updateMatrixWorld(true);
    if (bonePickRecords.length) {
      const pickGeometry = new THREE.CylinderGeometry(1, 1, 1, 8, 1, false);
      const pickMaterial = new THREE.MeshBasicMaterial({
        colorWrite: false, depthWrite: false, depthTest: false,
        side: THREE.DoubleSide
      });
      const pickTargets = new THREE.InstancedMesh(pickGeometry, pickMaterial, bonePickRecords.length);
      pickTargets.name = `${normalized.name} · Bone Pick Targets`;
      pickTargets.userData.bl3ndArmatureBonePickTarget = true;
      pickTargets.userData.bl3ndArmatureId = normalized.id;
      pickTargets.userData.bl3ndArmatureBoneIds = bonePickRecords.map(record => record.id);
      pickTargets.frustumCulled = false;
      const inverseRoot = root.matrixWorld.clone().invert();
      const localPickTransform = new THREE.Matrix4();
      const scale = new THREE.Vector3();
      const translation = new THREE.Vector3();
      const identityRotation = new THREE.Quaternion();
      for (let index = 0; index < bonePickRecords.length; index++) {
        const record = bonePickRecords[index];
        record.poseGroup.updateWorldMatrix(true, false);
        const boneLocal = inverseRoot.clone().multiply(record.poseGroup.matrixWorld);
        const radius = Math.max(0.045, Math.min(0.16, record.length * 0.115));
        translation.set(0, record.length * 0.5, 0);
        scale.set(radius, record.length, radius);
        localPickTransform.compose(translation, identityRotation, scale);
        pickTargets.setMatrixAt(index, boneLocal.multiply(localPickTransform));
      }
      pickTargets.instanceMatrix.needsUpdate = true;
      pickTargets.computeBoundingSphere();
      pickTargets.renderOrder = 19;
      root.add(pickTargets);
      root.updateMatrixWorld(true);
    }
    root.userData.bl3ndArmatureRestBoneMatrices = new Map([...restMatrices].map(([boneId, matrix]) => [boneId, matrix.clone()]));
    root.userData.bl3ndArmatureBonePoseGroups = new Map(poseGroups);
    return root;
  }

  disposeArmatureGuide(root) {
    if (!root) return;
    root.traverse(node => {
      node.geometry?.dispose?.();
      for (const material of Array.isArray(node.material) ? node.material : [node.material]) material?.dispose?.();
    });
    root.removeFromParent();
  }

  syncArmatureSelectionAppearance() {
    for (const [armatureId, guide] of this.armatureGroups) {
      if (!guide) continue;
      const isActiveArmature = armatureId === this.activeArmatureId;
      guide.traverse(node => {
        if (node?.userData?.bl3ndArmatureBoneVisual !== true || !node.material?.color) return;
        const isActiveBone = isActiveArmature && node.userData.bl3ndArmatureBoneId === this.activeArmatureBoneId;
        node.material.color.setHex(isActiveBone ? 0xffdc75 : node.userData.bl3ndArmatureBaseColor);
        node.material.opacity = isActiveBone ? 1 : 0.82;
        node.material.needsUpdate = true;
      });
    }
  }

  replaceArmatureRecord(record) {
    const normalized = normalizeArmatureRecord(record);
    if (!normalized) return false;
    const index = this.armatures.findIndex(item => item.id === normalized.id);
    if (index < 0) return false;
    const guide = this.createArmatureGuide(normalized);
    const previous = this.armatureGroups.get(normalized.id);
    this.scene.add(guide);
    this.armatureGroups.set(normalized.id, guide);
    this.armatures[index] = normalized;
    if (previous) this.disposeArmatureGuide(previous);
    if (!normalized.bones.some(bone => bone.id === this.activeArmatureBoneId)) this.activeArmatureBoneId = normalized.bones[0]?.id || null;
    if (!normalized.ikConstraints.some(item => item.id === this.activeArmatureIKConstraintId)) this.activeArmatureIKConstraintId = normalized.ikConstraints[0]?.id || null;
    this.syncArmatureSelectionAppearance();
    this.applyArmatureBoneAnimation(this.currentAnimationFrame || 1);
    return normalized;
  }

  getArmatureBoneActions(armatureId = this.activeArmatureId) {
    const armature = this.getArmature(armatureId);
    return (armature?.boneActions || []).map(action => ({
      ...action,
      tracks: action.tracks.map(track => ({
        boneId: track.boneId,
        keyframes: track.keyframes.map(keyframe => ({ ...keyframe, pose: {
          location: keyframe.pose.location.slice(), rotation: keyframe.pose.rotation.slice(), scale: keyframe.pose.scale.slice()
        } }))
      }))
    }));
  }

  getArmatureBoneNLAStrips(armatureId = this.activeArmatureId) {
    return (this.getArmature(armatureId)?.boneNlaStrips || []).map(strip => ({
      ...strip,
      channelEnvelopes: Object.fromEntries(Object.entries(strip.channelEnvelopes || {}).map(([boneId, channels]) => [
        boneId, Object.fromEntries(Object.entries(channels || {}).map(([channel, keys]) => [channel, (keys || []).map(key => ({ ...key }))]))
      ]))
    }));
  }

  createArmatureBoneAction(armatureId = this.activeArmatureId, name = 'Bone Action') {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before creating a Bone Action.' };
    const result = createBoneAnimationActionRecord(current, current.boneActions || [], name);
    if (!result.ok) return { changed: false, reason: result.reason };
    const updated = this.replaceArmatureRecord({ ...current, boneActions: result.actions });
    if (!updated) return { changed: false, reason: 'The Bone Action could not be saved on the armature.' };
    this.activeArmatureId = updated.id;
    return { changed: true, armature: updated, action: result.action };
  }

  renameArmatureBoneAction(armatureId = this.activeArmatureId, actionId, name) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before renaming a Bone Action.' };
    const result = renameBoneAnimationActionRecord(current.boneActions || [], current.bones, actionId, name);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneActions: result.actions });
    if (!updated) return { changed: false, reason: 'The Bone Action rename could not be saved.' };
    return { changed: true, armature: updated, action: result.action };
  }

  deleteArmatureBoneAction(armatureId = this.activeArmatureId, actionId) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before deleting a Bone Action.' };
    const result = deleteBoneAnimationActionRecord(current.boneActions || [], current.bones, current.boneNlaStrips || [], actionId);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneActions: result.actions });
    if (!updated) return { changed: false, reason: 'The Bone Action could not be deleted.' };
    return { changed: true, armature: updated, removedActionId: result.removedActionId };
  }

  getArmatureBoneNLAStripCount() {
    return (this.armatures || []).reduce((count, armature) => count + (armature.boneNlaStrips || []).length, 0);
  }

  appendArmatureBoneNLAStrip(armatureId = this.activeArmatureId, actionId, settings = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before adding a Bone NLA strip.' };
    if (this.getArmatureBoneNLAStripCount() >= BONE_ANIMATION_NLA_LIMITS.stripsPerScene) {
      return { changed: false, reason: `The scene supports at most ${BONE_ANIMATION_NLA_LIMITS.stripsPerScene} Bone NLA strips.` };
    }
    const result = appendBoneAnimationNLAStrip(current.boneNlaStrips || [], current.boneActions || [], actionId, settings);
    if (!result.changed) return result;
    const beforeTracks = [];
    for (const armature of this.armatures || []) {
      for (const bone of armature.bones || []) {
        if ((bone.keyframes || []).length) beforeTracks.push(`${armature.id}:${bone.id}`);
      }
      const actionMap = new Map((armature.boneActions || []).map(action => [action.id, action]));
      for (const strip of armature.boneNlaStrips || []) {
        const action = actionMap.get(strip.actionId);
        for (const track of action?.tracks || []) beforeTracks.push(`${armature.id}:${track.boneId}`);
      }
    }
    const before = new Set(beforeTracks);
    const after = new Set([...before, ...(result.strip ? (current.boneActions.find(item => item.id === result.strip.actionId)?.tracks || []).map(track => `${current.id}:${track.boneId}`) : [])]);
    if (this.getAnimationTrackCount() + after.size - before.size > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `Bone NLA would exceed the ${ANIMATION_MAX_TRACKS}-track scene animation limit.` };
    }
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The Bone NLA strip could not be added.' };
    return { changed: true, armature: updated, strip: result.strip };
  }

  updateArmatureBoneNLAStrip(armatureId = this.activeArmatureId, stripId, settings = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before editing a Bone NLA strip.' };
    const result = updateBoneAnimationNLAStrip(current.boneNlaStrips || [], current.boneActions || [], stripId, settings);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The Bone NLA strip update could not be saved.' };
    return { changed: true, armature: updated, strip: result.strip };
  }

  setArmatureBoneNLAEnvelopeKey(armatureId = this.activeArmatureId, stripId, boneId, channel, frame, value, interpolation = 'LINEAR') {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before editing a Bone NLA envelope.' };
    const result = setBoneAnimationNLAEnvelopeKey(current.boneNlaStrips || [], current.boneActions || [], stripId, boneId, channel, frame, value, interpolation);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The Bone NLA envelope key could not be saved.' };
    return { changed: true, armature: updated, strip: result.strip, key: result.key };
  }

  moveArmatureBoneNLAEnvelopeKey(armatureId = this.activeArmatureId, stripId, boneId, channel, sourceFrame, destinationFrame, value) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before moving a Bone NLA envelope key.' };
    const result = moveBoneAnimationNLAEnvelopeKey(current.boneNlaStrips || [], current.boneActions || [], stripId, boneId, channel, sourceFrame, destinationFrame, value);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The moved Bone NLA envelope key could not be saved.' };
    return { changed: true, armature: updated, strip: result.strip, key: result.key, sourceFrame: result.sourceFrame };
  }

  removeArmatureBoneNLAEnvelopeKey(armatureId = this.activeArmatureId, stripId, boneId, channel, frame) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before removing a Bone NLA envelope key.' };
    const result = removeBoneAnimationNLAEnvelopeKey(current.boneNlaStrips || [], current.boneActions || [], stripId, boneId, channel, frame);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The Bone NLA envelope key could not be removed.' };
    return { changed: true, armature: updated, strip: result.strip, frame: result.frame };
  }

  removeArmatureBoneNLAStrip(armatureId = this.activeArmatureId, stripId) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before removing a Bone NLA strip.' };
    const result = removeBoneAnimationNLAStrip(current.boneNlaStrips || [], current.boneActions || [], stripId);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, boneNlaStrips: result.strips });
    if (!updated) return { changed: false, reason: 'The Bone NLA strip could not be removed.' };
    return { changed: true, armature: updated, removedStripId: result.removedStripId };
  }

  getArmature(armatureId = this.activeArmatureId) {
    return this.armatures.find(item => item.id === String(armatureId || '')) || null;
  }

  setActiveArmature(armatureId, boneId = null) {
    const armature = this.getArmature(armatureId);
    if (!armature) return false;
    this.activeArmatureId = armature.id;
    const requested = boneId == null ? this.activeArmatureBoneId : String(boneId);
    this.activeArmatureBoneId = armature.bones.some(bone => bone.id === requested) ? requested : (armature.bones[0]?.id || null);
    if (!armature.ikConstraints.some(item => item.id === this.activeArmatureIKConstraintId)) this.activeArmatureIKConstraintId = armature.ikConstraints[0]?.id || null;
    this.syncArmatureSelectionAppearance();
    return armature;
  }

  addArmature({ name = 'Armature' } = {}) {
    const suffix = this.armatureCounter++;
    const id = `armature-${suffix}`;
    const result = createArmatureRecord({
      id, name, position: this.cursor.toArray(), rotation: [0, 0, 0], scale: [1, 1, 1],
      bone: { id: 'bone-1', name: 'Bone', head: [0, 0, 0], tail: [0, 1, 0], pose: {} }
    }, this.armatures);
    if (!result.ok) { this.armatureCounter = Math.max(1, this.armatureCounter - 1); return { changed: false, reason: result.reason }; }
    const guide = this.createArmatureGuide(result.armature);
    this.scene.add(guide);
    this.armatures.push(result.armature);
    this.armatureGroups.set(id, guide);
    this.activeArmatureId = id;
    this.activeArmatureBoneId = result.armature.bones[0]?.id || null;
    this.syncArmatureSelectionAppearance();
    return { changed: true, armature: result.armature };
  }

  updateArmature(armatureId, settings = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an existing armature before editing it.' };
    const nextName = settings.name == null ? current.name : makeUniqueObjectName(settings.name, [...this.objects, ...this.cameras, ...this.lights, ...this.armatures.filter(item => item.id !== current.id).map(item => ({ name: item.name }))]);
    const result = updateArmatureRecord(current, { ...settings, name: nextName });
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord(result.armature);
    return updated ? { changed: true, armature: updated } : { changed: false, reason: 'The armature guide could not be rebuilt.' };
  }

  addArmatureBone(armatureId = this.activeArmatureId, parentId = null, { connected = false, name = '' } = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Add or select an armature first.' };
    const parent = parentId ? current.bones.find(bone => bone.id === String(parentId)) : null;
    const head = parent ? parent.tail.slice() : [0, 0, 0];
    const tail = [head[0], head[1] + 1, head[2]];
    const result = addArmatureBoneRecord(current, { parentId, connected, name: name || (parent ? `${parent.name} Child` : 'Bone'), head, tail });
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord(result.armature);
    if (!updated) return { changed: false, reason: 'The armature guide could not be rebuilt.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureBoneId = result.bone.id;
    return { changed: true, armature: updated, bone: result.bone };
  }

  updateArmatureBone(armatureId, boneId, settings = {}, { frame = this.currentAnimationFrame, autoKey = false } = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before editing a bone.' };
    const currentBone = current.bones.find(item => item.id === String(boneId));
    if (!currentBone) return { changed: false, reason: 'Select an existing bone before editing its pose.' };
    const requestedPose = settings?.pose && typeof settings.pose === 'object' ? settings.pose : null;
    const displayedPose = this.getArmatureBonePoseAtFrame(armatureId, boneId, frame);
    const poseChanged = requestedPose && JSON.stringify(requestedPose) !== JSON.stringify(displayedPose);
    const hasTrack = (currentBone.keyframes || []).length > 0;
    const writeKey = Boolean(poseChanged && (autoKey === true || hasTrack));
    if (writeKey && !this.hasArmatureBoneAnimationTrack(armatureId, boneId) && (this.getArmatureBoneAnimationTrackCount() >= BONE_ANIMATION_LIMITS.maxTracksPerScene || this.getAnimationTrackCount() >= ANIMATION_MAX_TRACKS)) {
      return { changed: false, reason: `The scene has reached its animated-track limit (${Math.min(BONE_ANIMATION_LIMITS.maxTracksPerScene, ANIMATION_MAX_TRACKS)}).` };
    }
    const safeSettings = { ...(settings || {}) };
    if (writeKey || hasTrack) delete safeSettings.pose;
    let nextArmature = current;
    let nextBone = currentBone;
    if (Object.keys(safeSettings).length) {
      const recordResult = updateArmatureBoneRecord(nextArmature, boneId, safeSettings);
      if (recordResult.changed) { nextArmature = recordResult.armature; nextBone = recordResult.bone; }
      else if (recordResult.reason && !/already has those settings/i.test(recordResult.reason)) return recordResult;
    }
    let keyframe = null;
    if (writeKey) {
      const inserted = insertBoneAnimationKeyframe(nextBone.keyframes || [], frame, requestedPose);
      if (!inserted.ok) return { changed: false, reason: inserted.reason };
      if (inserted.changed) {
        const keyed = updateArmatureBoneRecord(nextArmature, boneId, { keyframes: inserted.keyframes });
        if (!keyed.changed) return { changed: false, reason: keyed.reason || 'The bone key could not be stored.' };
        nextArmature = keyed.armature; nextBone = keyed.bone; keyframe = inserted.keyframe;
      }
    }
    if (nextArmature === current) return { changed: false, reason: 'The bone already has those settings.' };
    const updated = this.replaceArmatureRecord(nextArmature);
    if (!updated) return { changed: false, reason: 'The bone guide could not be rebuilt.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureBoneId = String(boneId);
    return { changed: true, armature: updated, bone: updated.bones.find(item => item.id === String(boneId)), keyframe, keyed: writeKey };
  }

  getArmatureBoneKeyframes(armatureId = this.activeArmatureId, boneId = this.activeArmatureBoneId) {
    const bone = this.getArmature(armatureId)?.bones.find(item => item.id === String(boneId || ''));
    return (bone?.keyframes || []).map(keyframe => ({ ...keyframe, pose: {
      location: keyframe.pose.location.slice(), rotation: keyframe.pose.rotation.slice(), scale: keyframe.pose.scale.slice()
    } }));
  }

  getArmatureBonePoseAtFrame(armatureId = this.activeArmatureId, boneId = this.activeArmatureBoneId, frame = this.currentAnimationFrame) {
    const bone = this.getArmature(armatureId)?.bones.find(item => item.id === String(boneId || ''));
    if (!bone) return null;
    return evaluateBoneAnimationKeyframes(bone.keyframes, frame) || {
      location: bone.pose.location.slice(), rotation: bone.pose.rotation.slice(), scale: bone.pose.scale.slice()
    };
  }

  setArmatureBoneKeyframe(armatureId = this.activeArmatureId, boneId = this.activeArmatureBoneId, frame = this.currentAnimationFrame, pose = null) {
    const current = this.getArmature(armatureId);
    const bone = current?.bones.find(item => item.id === String(boneId || ''));
    if (!current || !bone) return { changed: false, reason: 'Select an existing armature bone before inserting a key.' };
    const keyframes = bone.keyframes || [];
    if (!this.hasArmatureBoneAnimationTrack(armatureId, boneId) && (this.getArmatureBoneAnimationTrackCount() >= BONE_ANIMATION_LIMITS.maxTracksPerScene || this.getAnimationTrackCount() >= ANIMATION_MAX_TRACKS)) {
      return { changed: false, reason: `The scene has reached its animated-track limit (${Math.min(BONE_ANIMATION_LIMITS.maxTracksPerScene, ANIMATION_MAX_TRACKS)}).` };
    }
    const value = pose || this.getArmatureBonePoseAtFrame(armatureId, boneId, frame);
    const result = insertBoneAnimationKeyframe(keyframes, frame, value);
    if (!result.ok || !result.changed) return { changed: false, reason: result.reason || 'This bone already has the same pose at the current frame.' };
    const record = updateArmatureBoneRecord(current, boneId, { keyframes: result.keyframes });
    if (!record.changed) return { changed: false, reason: record.reason || 'The bone key could not be stored.' };
    const updated = this.replaceArmatureRecord(record.armature);
    if (!updated) return { changed: false, reason: 'The bone key was not committed because its guide could not be rebuilt.' };
    this.activeArmatureId = updated.id; this.activeArmatureBoneId = String(boneId);
    return { changed: true, armature: updated, bone: updated.bones.find(item => item.id === String(boneId)), keyframe: result.keyframe };
  }

  removeArmatureBoneKeyframe(armatureId = this.activeArmatureId, boneId = this.activeArmatureBoneId, frame = this.currentAnimationFrame) {
    const current = this.getArmature(armatureId);
    const bone = current?.bones.find(item => item.id === String(boneId || ''));
    if (!current || !bone) return { changed: false, reason: 'Select an existing armature bone before removing a key.' };
    const result = removeBoneAnimationKeyframe(bone.keyframes || [], frame);
    if (!result.changed) return { changed: false, reason: `No bone key exists at frame ${Math.round(Number(frame))}.` };
    const record = updateArmatureBoneRecord(current, boneId, { keyframes: result.keyframes });
    if (!record.changed) return { changed: false, reason: record.reason || 'The bone key could not be removed.' };
    const updated = this.replaceArmatureRecord(record.armature);
    if (!updated) return { changed: false, reason: 'The bone key removal could not rebuild its guide.' };
    this.activeArmatureId = updated.id; this.activeArmatureBoneId = String(boneId);
    return { changed: true, armature: updated, bone: updated.bones.find(item => item.id === String(boneId)), frame: result.frame };
  }

  hasArmatureBoneAnimationTrack(armatureId, boneId) {
    const armature = this.getArmature(armatureId);
    const bone = armature?.bones.find(item => item.id === String(boneId || ''));
    if (!armature || !bone) return false;
    if ((bone.keyframes || []).length) return true;
    const actions = new Map((armature.boneActions || []).map(action => [action.id, action]));
    return (armature.boneNlaStrips || []).some(strip =>
      (actions.get(strip.actionId)?.tracks || []).some(track => track.boneId === bone.id)
    );
  }

  getArmatureIKConstraints(armatureId = this.activeArmatureId) {
    const armature = this.getArmature(armatureId);
    return (armature?.ikConstraints || []).map(item => ({ ...item, target: item.target.slice(), pole: item.pole.slice() }));
  }

  addArmatureTwoBoneIK(armatureId = this.activeArmatureId, endBoneId = this.activeArmatureBoneId) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before adding an IK constraint.' };
    const result = createTwoBoneIKConstraintRecord(current, endBoneId, current.ikConstraints || []);
    if (!result.ok) return { changed: false, reason: result.reason };
    const updated = this.replaceArmatureRecord({ ...current, ikConstraints: result.constraints });
    if (!updated) return { changed: false, reason: 'The IK constraint could not be stored on the armature.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureBoneId = String(endBoneId);
    this.activeArmatureIKConstraintId = result.constraint.id;
    return { changed: true, armature: updated, constraint: result.constraint };
  }

  updateArmatureIKConstraint(armatureId = this.activeArmatureId, constraintId = this.activeArmatureIKConstraintId, settings = {}) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before editing an IK constraint.' };
    const result = updateTwoBoneIKConstraintRecord(current.ikConstraints || [], constraintId, settings, current.bones);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, ikConstraints: result.constraints });
    if (!updated) return { changed: false, reason: 'The IK settings could not be committed.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureIKConstraintId = result.constraint.id;
    this.activeArmatureBoneId = result.constraint.endBoneId;
    return { changed: true, armature: updated, constraint: result.constraint };
  }

  removeArmatureIKConstraint(armatureId = this.activeArmatureId, constraintId = this.activeArmatureIKConstraintId) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before removing an IK constraint.' };
    const result = removeTwoBoneIKConstraintRecord(current.ikConstraints || [], constraintId, current.bones);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord({ ...current, ikConstraints: result.constraints });
    if (!updated) return { changed: false, reason: 'The IK constraint could not be removed.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureIKConstraintId = updated.ikConstraints[0]?.id || null;
    return { changed: true, armature: updated, removedConstraintId: result.removedConstraintId };
  }

  setActiveArmatureIKConstraint(armatureId = this.activeArmatureId, constraintId = null) {
    const armature = this.getArmature(armatureId);
    if (!armature) return false;
    const requested = constraintId == null ? this.activeArmatureIKConstraintId : String(constraintId);
    this.activeArmatureId = armature.id;
    this.activeArmatureIKConstraintId = armature.ikConstraints.some(item => item.id === requested) ? requested : (armature.ikConstraints[0]?.id || null);
    return this.getArmatureIKConstraints(armature.id).find(item => item.id === this.activeArmatureIKConstraintId) || null;
  }

  applyArmatureIKConstraint(armature, guide, constraint) {
    if (!constraint?.enabled || constraint.influence <= 0) return { changed: false, reachable: true };
    const bones = armature.bones || [];
    const rootBone = bones.find(item => item.id === constraint.rootBoneId);
    const endBone = bones.find(item => item.id === constraint.endBoneId);
    const groups = guide?.userData?.bl3ndArmatureBonePoseGroups;
    const rootPose = groups?.get?.(rootBone?.id);
    const endPose = groups?.get?.(endBone?.id);
    if (!rootBone || !endBone || endBone.parentId !== rootBone.id || !rootPose || !endPose) return { changed: false, reachable: false };
    const boneLength = bone => Math.hypot(...bone.tail.map((value, index) => value - bone.head[index]));
    const rootHead = new THREE.Vector3();
    const joint = new THREE.Vector3();
    const tip = new THREE.Vector3();
    const resolveIKPoint = (objectId, fallback) => {
      const controller = objectId
        ? this.objects.find(object => object.userData?.bl3ndConstraintObjectId === objectId)
        : null;
      if (controller) {
        controller.updateWorldMatrix(true, false);
        return controller.getWorldPosition(new THREE.Vector3());
      }
      return guide.localToWorld(new THREE.Vector3(...fallback));
    };
    // Object controller transforms are evaluated before this pass, so animated
    // targets and poles follow their controllers without writing into authored IK data.
    const target = resolveIKPoint(constraint.targetObjectId, constraint.target);
    const pole = resolveIKPoint(constraint.poleObjectId, constraint.pole);
    const getPoints = () => {
      rootPose.getWorldPosition(rootHead);
      endPose.getWorldPosition(joint);
      tip.copy(endPose.localToWorld(new THREE.Vector3(0, boneLength(endBone), 0)));
    };
    getPoints();
    const solution = solveTwoBoneIK({ root: rootHead.toArray(), joint: joint.toArray(), end: tip.toArray(), target: target.toArray(), pole: pole.toArray() });
    if (!solution.ok) return { changed: false, reachable: false, reason: solution.reason };
    const applyWorldDirection = (poseGroup, from, currentPoint, desiredPoint, influence) => {
      const before = currentPoint.clone().sub(from);
      const after = desiredPoint.clone().sub(from);
      if (before.lengthSq() < 1e-12 || after.lengthSq() < 1e-12) return false;
      before.normalize(); after.normalize();
      poseGroup.updateWorldMatrix(true, false);
      const currentWorld = new THREE.Quaternion();
      poseGroup.getWorldQuaternion(currentWorld);
      const delta = new THREE.Quaternion().setFromUnitVectors(before, after);
      const desiredWorld = delta.multiply(currentWorld.clone());
      const blendedWorld = currentWorld.clone().slerp(desiredWorld, influence);
      const parentWorld = new THREE.Quaternion();
      poseGroup.parent?.getWorldQuaternion(parentWorld);
      const local = parentWorld.invert().multiply(blendedWorld);
      poseGroup.quaternion.copy(local);
      poseGroup.updateMatrix();
      this.scene.updateMatrixWorld(true);
      return true;
    };
    const jointTarget = new THREE.Vector3(...solution.jointTarget);
    const endTarget = new THREE.Vector3(...solution.endTarget);
    applyWorldDirection(rootPose, rootHead, joint, jointTarget, constraint.influence);
    getPoints();
    applyWorldDirection(endPose, joint, tip, endTarget, constraint.influence);
    this.scene.updateMatrixWorld(true);
    return { changed: true, reachable: solution.reachable, residual: solution.requestedDistance - solution.solvedDistance };
  }

  getArmatureBoneAnimationTrackCount() {
    const animated = new Set();
    for (const armature of this.armatures || []) {
      for (const bone of armature.bones || []) if ((bone.keyframes || []).length) animated.add(`${armature.id}:${bone.id}`);
      const actions = new Map((armature.boneActions || []).map(action => [action.id, action]));
      for (const strip of armature.boneNlaStrips || []) {
        const action = actions.get(strip.actionId);
        for (const track of action?.tracks || []) animated.add(`${armature.id}:${track.boneId}`);
      }
    }
    return animated.size;
  }

  applyArmatureBoneAnimation(frame = this.currentAnimationFrame) {
    const value = Number(frame);
    if (!Number.isFinite(value)) return { changed: false, bones: 0, skinning: { changed: false, count: 0, skipped: 0 } };
    this.currentAnimationFrame = value;
    let evaluated = 0;
    for (const armature of this.armatures || []) {
      const guide = this.armatureGroups.get(armature.id);
      const groups = guide?.userData?.bl3ndArmatureBonePoseGroups;
      if (!guide || !(groups instanceof Map)) continue;
      for (const bone of armature.bones || []) {
        const poseGroup = groups.get(bone.id);
        if (!poseGroup) continue;
        const basePose = evaluateBoneAnimationKeyframes(bone.keyframes, value) || bone.pose;
        const pose = evaluateBoneAnimationNLA(armature, bone.id, value, basePose);
        poseGroup.position.fromArray(pose.location);
        poseGroup.rotation.order = 'XYZ';
        poseGroup.rotation.set(...pose.rotation);
        poseGroup.scale.fromArray(pose.scale);
        poseGroup.updateMatrix();
        evaluated++;
      }
    }
    this.scene.updateMatrixWorld(true);
    let ikEvaluated = 0;
    for (const armature of this.armatures || []) {
      const guide = this.armatureGroups.get(armature.id);
      if (!guide) continue;
      for (const constraint of armature.ikConstraints || []) {
        const result = this.applyArmatureIKConstraint(armature, guide, constraint);
        if (result.changed) ikEvaluated++;
      }
    }
    this.scene.updateMatrixWorld(true);
    const skinning = this.applyArmatureSkinning();
    return { changed: evaluated > 0 || ikEvaluated > 0 || skinning.changed, bones: evaluated, ik: ikEvaluated, skinning };
  }

  reparentArmatureBone(armatureId, boneId, parentId = null, connected = false) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before changing bone parents.' };
    const result = reparentArmatureBoneRecord(current, boneId, parentId, connected);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord(result.armature);
    if (!updated) return { changed: false, reason: 'The bone hierarchy could not be rebuilt.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureBoneId = String(boneId);
    return { changed: true, armature: updated, bone: result.bone };
  }

  removeArmatureBone(armatureId, boneId) {
    const current = this.getArmature(armatureId);
    if (!current) return { changed: false, reason: 'Select an armature before removing a bone.' };
    const result = removeArmatureBoneRecord(current, boneId);
    if (!result.changed) return result;
    const updated = this.replaceArmatureRecord(result.armature);
    if (!updated) return { changed: false, reason: 'The armature guide could not be rebuilt.' };
    this.activeArmatureId = updated.id;
    this.activeArmatureBoneId = updated.bones.find(bone => bone.id === this.activeArmatureBoneId)?.id || updated.bones[0]?.id || null;
    this.unbindVertexGroupsFromBone(updated.id, result.removedBoneId);
    return { changed: true, armature: updated, removedBoneId: result.removedBoneId };
  }

  unbindVertexGroupsFromBone(armatureId, boneId = null) {
    let changed = 0;
    for (const mesh of this.objects) {
      if (!mesh.userData?.bl3ndVertexGroups || !mesh.userData?.hem) continue;
      const state = this.getVertexGroupState(mesh);
      let touched = false;
      const groups = state.groups.map(group => {
        if (group.armatureId !== String(armatureId) || (boneId && group.boneId !== String(boneId))) return group;
        touched = true;
        changed++;
        return { ...group, armatureId: null, boneId: null, inverseBindMatrix: null };
      });
      if (touched) this.setVertexGroupState(mesh, { ...state, groups });
    }
    if (changed) this.applyArmatureSkinning();
    return changed;
  }

  getVertexGroupState(mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) return null;
    const normalized = normalizeVertexGroupState(
      mesh.userData.bl3ndVertexGroups,
      mesh.userData.hem.positions.length,
      getVertexGroupTopologySignature(mesh.userData.hem)
    );
    // Saved group bindings are only meaningful while their exact armature/bone
    // pair exists in this scene. Sanitize stale links during recovery/import.
    let bindingsChanged = false;
    const groups = normalized.groups.map(group => {
      if (!group.armatureId) return group;
      const armature = this.getArmature(group.armatureId);
      if (armature?.bones.some(bone => bone.id === group.boneId)) return group;
      bindingsChanged = true;
      return { ...group, armatureId: null, boneId: null, inverseBindMatrix: null };
    });
    const state = bindingsChanged ? { ...normalized, groups } : normalized;
    if (state.groups.length || state.invalidated) mesh.userData.bl3ndVertexGroups = state;
    else delete mesh.userData.bl3ndVertexGroups;
    return state;
  }

  setVertexGroupState(mesh, state) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) return false;
    const normalized = normalizeVertexGroupState(
      state,
      mesh.userData.hem.positions.length,
      getVertexGroupTopologySignature(mesh.userData.hem)
    );
    const groups = normalized.groups.map(group => {
      if (!group.armatureId) return group;
      const armature = this.getArmature(group.armatureId);
      return armature?.bones.some(bone => bone.id === group.boneId)
        ? group : { ...group, armatureId: null, boneId: null };
    });
    const sanitized = groups.some((group, index) => group !== normalized.groups[index])
      ? { ...normalized, groups } : normalized;
    if (sanitized.groups.length || sanitized.invalidated) mesh.userData.bl3ndVertexGroups = sanitized;
    else delete mesh.userData.bl3ndVertexGroups;
    return true;
  }

  getArmatureRestBoneWorldMatrix(armatureId, boneId) {
    const guide = this.armatureGroups.get(String(armatureId || ''));
    const restLocal = guide?.userData?.bl3ndArmatureRestBoneMatrices?.get?.(String(boneId || ''));
    if (!guide || !restLocal) return null;
    this.scene.updateMatrixWorld(true);
    return guide.matrixWorld.clone().multiply(restLocal);
  }

  captureVertexGroupInverseBindMatrix(mesh, group) {
    if (!mesh?.matrixWorld || !group?.armatureId || !group?.boneId) return null;
    const restBoneWorld = this.getArmatureRestBoneWorldMatrix(group.armatureId, group.boneId);
    if (!restBoneWorld) return null;
    mesh.updateWorldMatrix(true, false);
    const meshDeterminant = mesh.matrixWorld.determinant();
    const boneDeterminant = restBoneWorld.determinant();
    if (!Number.isFinite(meshDeterminant) || Math.abs(meshDeterminant) < 1e-12 ||
        !Number.isFinite(boneDeterminant) || Math.abs(boneDeterminant) < 1e-12) return null;
    const inverseBind = restBoneWorld.clone().invert().multiply(mesh.matrixWorld);
    return normalizeInverseBindMatrix(inverseBind.elements);
  }

  applyArmatureSkinning(meshFilter = null) {
    if (!this.scene || !Array.isArray(this.objects)) return { changed: false, count: 0, skipped: 0 };
    this.scene.updateMatrixWorld(true);
    const targets = meshFilter ? (this.objects.includes(meshFilter) ? [meshFilter] : []) : this.objects;
    let changed = 0;
    let skipped = 0;
    for (const mesh of targets) {
      const hem = mesh?.userData?.hem;
      const attribute = mesh?.geometry?.getAttribute?.('position');
      if (!hem?.positions?.length || !attribute || attribute.itemSize !== 3) continue;
      // Runtime records are already normalized at every authoring, topology,
      // restore and duplicate boundary. Avoid recomputing a full topology hash
      // for every mesh on every animation tick.
      const storedState = mesh.userData.bl3ndVertexGroups;
      const sourceGroups = Array.isArray(storedState?.groups) ? storedState.groups : [];
      const hasBoundWeights = sourceGroups.some(group => group.armatureId && group.boneId && group.weights?.length);
      const sourceIds = mesh.geometry.userData?.bl3ndSkinSourceVertices;
      let validMap = false;
      if (sourceIds != null) {
        validMap = sourceIds.length === attribute.count;
        if (validMap) {
          for (let index = 0; index < sourceIds.length; index++) {
            const id = Number(sourceIds[index]);
            if (!Number.isInteger(id) || id < 0 || id >= hem.positions.length) { validMap = false; break; }
          }
        }
        if (!validMap) { skipped++; continue; }
      } else if (attribute.count !== hem.positions.length) {
        skipped++;
        continue;
      }
      const sourceVertexAt = renderVertex => validMap ? Number(sourceIds[renderVertex]) : renderVertex;
      const writeRestPositions = () => {
        for (let renderVertex = 0; renderVertex < attribute.count; renderVertex++) {
          const source = hem.positions[sourceVertexAt(renderVertex)];
          if (!source) continue;
          attribute.setXYZ(renderVertex, source[0], source[1], source[2]);
        }
        attribute.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        delete mesh.userData.bl3ndSkinApplied;
      };
      const writeRestPositionsForEvaluation = () => {
        for (let renderVertex = 0; renderVertex < attribute.count; renderVertex++) {
          const source = hem.positions[sourceVertexAt(renderVertex)];
          if (!source) continue;
          attribute.setXYZ(renderVertex, source[0], source[1], source[2]);
        }
        attribute.needsUpdate = true;
      };
      const activeModifiers = (mesh.userData.modifiers || []).some(modifier => modifier?.enabled !== false);
      // Evaluated and cold geometry is owned by another pipeline. Never write
      // HEM coordinates into it, even when a stale skin flag remains on the object.
      if (mesh.userData.bl3ndColdMeshRef || mesh.userData.evaluatedGeometry) {
        skipped++;
        continue;
      }
      if (this.mode !== 'object' || activeModifiers) {
        if (mesh.userData.bl3ndSkinApplied === true) writeRestPositions();
        continue;
      }
      if (!hasBoundWeights) {
        if (mesh.userData.bl3ndSkinApplied === true) writeRestPositions();
        continue;
      }

      // Always start from the immutable HalfEdgeMesh rest positions. This avoids
      // cumulative drift on animation ticks and also makes duplicate/restore paths
      // independent of whether Three.js cloned a previously deformed render mesh.
      writeRestPositionsForEvaluation();
      const groups = [];
      const poses = new Map();
      let stateChanged = false;
      const nextGroups = sourceGroups.map(group => {
        if (!group.armatureId || !group.boneId || !group.weights.length) return group;
        const guide = this.armatureGroups.get(group.armatureId);
        const poseGroup = guide?.userData?.bl3ndArmatureBonePoseGroups?.get?.(group.boneId);
        if (!guide || !poseGroup) return group;
        let inverseBind = normalizeInverseBindMatrix(group.inverseBindMatrix);
        if (!inverseBind) {
          inverseBind = this.captureVertexGroupInverseBindMatrix(mesh, group);
          if (!inverseBind) { skipped++; return group; }
          stateChanged = true;
        }
        mesh.updateWorldMatrix(true, false);
        const determinant = mesh.matrixWorld.determinant();
        if (!Number.isFinite(determinant) || Math.abs(determinant) < 1e-12) { skipped++; return group; }
        poseGroup.updateWorldMatrix(true, false);
        const poseInMeshSpace = mesh.matrixWorld.clone().invert().multiply(poseGroup.matrixWorld);
        if (!poseInMeshSpace.elements.every(Number.isFinite)) { skipped++; return group; }
        poses.set(getSkinningBindingKey(group.armatureId, group.boneId), poseInMeshSpace.elements.slice());
        groups.push({ ...group, inverseBindMatrix: inverseBind });
        return inverseBind === group.inverseBindMatrix ? group : { ...group, inverseBindMatrix: inverseBind };
      });
      if (stateChanged) this.setVertexGroupState(mesh, { ...storedState, groups: nextGroups });
      if (!groups.length) {
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        delete mesh.userData.bl3ndSkinApplied;
        continue;
      }
      const sourcePositions = new Float32Array(hem.positions.length * 3);
      for (let vertex = 0; vertex < hem.positions.length; vertex++) sourcePositions.set(hem.positions[vertex], vertex * 3);
      const result = deformVertexPositionsCPU(sourcePositions, groups, poses);
      if (!result.ok) {
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        delete mesh.userData.bl3ndSkinApplied;
        skipped++;
        continue;
      }
      if (!result.influencedVertices) {
        mesh.geometry.computeVertexNormals();
        mesh.geometry.computeBoundingBox();
        mesh.geometry.computeBoundingSphere();
        delete mesh.userData.bl3ndSkinApplied;
        continue;
      }
      for (let renderVertex = 0; renderVertex < attribute.count; renderVertex++) {
        const sourceId = sourceVertexAt(renderVertex);
        const offset = sourceId * 3;
        attribute.setXYZ(renderVertex, result.positions[offset], result.positions[offset + 1], result.positions[offset + 2]);
      }
      attribute.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
      mesh.userData.bl3ndSkinApplied = true;
      changed++;
    }
    return { changed: changed > 0, count: changed, skipped };
  }

  createVertexGroup(mesh = this.activeObject, name = 'Vertex Group') {
    if (this.mode !== 'object' && this.mode !== 'edit') return { changed: false, reason: 'Switch to Object or Edit Mode before creating a vertex group.' };
    const state = this.getVertexGroupState(mesh);
    if (!state) return { changed: false, reason: 'Select a loaded editable mesh before creating a vertex group.' };
    const hem = mesh.userData.hem;
    const result = createVertexGroupRecord(state, hem.positions.length, getVertexGroupTopologySignature(hem), name);
    if (!result.changed) return result;
    this.setVertexGroupState(mesh, result.state);
    return { changed: true, group: result.group, state: result.state, mesh };
  }

  updateVertexGroup(mesh = this.activeObject, groupId, settings = {}) {
    const state = this.getVertexGroupState(mesh);
    if (!state) return { changed: false, reason: 'Select a loaded editable mesh before editing vertex groups.' };
    const current = state.groups.find(group => group.id === String(groupId || ''));
    if (!current) return { changed: false, reason: 'Choose an existing vertex group first.' };
    const armatureId = settings.armatureId === undefined ? current.armatureId : settings.armatureId;
    const boneId = settings.boneId === undefined ? current.boneId : settings.boneId;
    if (armatureId || boneId) {
      const armature = this.getArmature(armatureId);
      if (!armature || !armature.bones.some(bone => bone.id === String(boneId || ''))) {
        return { changed: false, reason: 'Choose a valid armature and one of its existing bones, or clear both binding fields.' };
      }
    }
    const hem = mesh.userData.hem;
    const result = updateVertexGroupRecord(state, groupId, settings, hem.positions.length, getVertexGroupTopologySignature(hem));
    if (!result.changed) return result;
    this.setVertexGroupState(mesh, result.state);
    this.applyArmatureSkinning(mesh);
    return { changed: true, group: result.group, state: result.state, mesh };
  }

  removeVertexGroup(mesh = this.activeObject, groupId) {
    const state = this.getVertexGroupState(mesh);
    if (!state) return { changed: false, reason: 'Select a loaded editable mesh before removing vertex groups.' };
    const hem = mesh.userData.hem;
    const result = removeVertexGroupRecord(state, groupId, hem.positions.length, getVertexGroupTopologySignature(hem));
    if (!result.changed) return result;
    this.setVertexGroupState(mesh, result.state);
    this.applyArmatureSkinning(mesh);
    return { changed: true, removedGroupId: result.removedGroupId, state: result.state, mesh };
  }

  getSelectedEditVertexIds(mesh = this.activeObject) {
    if (this.mode !== 'edit' || !mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) return [];
    const hem = mesh.userData.hem;
    let ids = [];
    if (hem.selectionMode === 'vertex') ids = [...hem.vertexSelection];
    else if (hem.selectionMode === 'edge') ids = [...hem.edgeSelection].flatMap(id => hem.edges[id]?.vertices || []);
    else if (hem.selectionMode === 'face') ids = [...hem.faceSelection].flatMap(id => hem.faces[id] || []);
    return [...new Set(ids)].filter(id => Number.isInteger(id) && id >= 0 && id < hem.positions.length).sort((a, b) => a - b);
  }

  assignVertexGroupWeight(mesh = this.activeObject, groupId, weight = 1) {
    const state = this.getVertexGroupState(mesh);
    if (this.mode !== 'edit' || !state) return { changed: false, reason: 'Switch to Edit Mode and select a loaded mesh before assigning weights.' };
    const hem = mesh.userData.hem;
    const selectedVertices = this.getSelectedEditVertexIds(mesh);
    const result = assignVertexGroupWeights(
      state, groupId, selectedVertices, weight,
      hem.positions.length, getVertexGroupTopologySignature(hem)
    );
    if (!result.changed) return result;
    this.setVertexGroupState(mesh, result.state);
    this.applyArmatureSkinning(mesh);
    return { ...result, mesh };
  }

  selectVertexGroupVertices(mesh = this.activeObject, groupId, minimumWeight = 0.001) {
    if (this.mode !== 'edit' || !mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) {
      return { changed: false, reason: 'Switch to Edit Mode on a loaded mesh before selecting a vertex group.' };
    }
    const hem = mesh.userData.hem;
    const state = this.getVertexGroupState(mesh);
    if (!state) return { changed: false, reason: 'The active mesh has no vertex groups.' };
    const vertices = getVertexGroupWeightedVertices(
      state, groupId, hem.positions.length, getVertexGroupTopologySignature(hem), minimumWeight
    );
    if (!vertices.length) return { changed: false, reason: 'The active group has no vertices at or above that weight threshold.' };
    hem.setSelectionMode('vertex');
    hem.clearSelection();
    hem.vertexSelection = new Set(vertices);
    this.selectionMode = 'vertex';
    return { changed: true, count: vertices.length, vertices, mesh };
  }

  removeArmature(armatureId = this.activeArmatureId) {
    const index = this.armatures.findIndex(item => item.id === String(armatureId || ''));
    if (index < 0) return { changed: false, reason: 'Select an armature to remove.' };
    const [removed] = this.armatures.splice(index, 1);
    this.unbindVertexGroupsFromBone(removed.id);
    this.disposeArmatureGuide(this.armatureGroups.get(removed.id));
    this.armatureGroups.delete(removed.id);
    // The state reader sanitizes now-orphaned bone links; explicitly refresh so
    // meshes that were deformed by this rig return to their immutable rest data.
    this.applyArmatureSkinning();
    if (this.activeArmatureId === removed.id) {
      const fallback = this.armatures[Math.min(index, this.armatures.length - 1)] || null;
      this.activeArmatureId = fallback?.id || null;
      this.activeArmatureBoneId = fallback?.bones[0]?.id || null;
      this.activeArmatureIKConstraintId = fallback?.ikConstraints[0]?.id || null;
    }
    this.syncArmatureSelectionAppearance();
    return { changed: true, armature: removed };
  }

  createCameraPair(record = {}) {
    const settings = normalizeCameraObjectSettings(record);
    const camera = new THREE.PerspectiveCamera(settings.fov, 1, settings.near, settings.far);
    camera.name = settings.name;
    camera.up.set(0, 0, 1);
    camera.position.fromArray(settings.position);
    camera.rotation.order = 'XYZ';
    camera.rotation.set(...settings.rotation);
    camera.userData.bl3ndCameraId = settings.id;
    camera.userData.bl3ndCameraGuideVisible = settings.guideVisible !== false;
    camera.updateProjectionMatrix();
    const helper = new THREE.CameraHelper(camera);
    helper.name = `${camera.name} Frustum`;
    helper.userData.bl3ndCameraHelper = true;
    helper.visible = settings.guideVisible !== false;
    helper.material.depthWrite = false;
    camera.userData.bl3ndCameraHelper = helper;
    helper.update();
    return { camera, helper };
  }

  addCamera(record = {}) {
    let id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : '';
    if (!id) {
      do { id = `camera-${String(this.cameraCounter++).padStart(3, '0')}`; }
      while (this.cameras.some(camera => camera.userData?.bl3ndCameraId === id));
    }
    const requestedName = record.name || 'Camera';
    const name = makeUniqueObjectName(requestedName, [...this.objects, ...this.cameras]);
    const pair = this.createCameraPair({ ...record, id, name });
    const cameraKeyframes = normalizeTransformKeyframes(record.transformKeyframes);
    if (cameraKeyframes.length) pair.camera.userData.bl3ndCameraTransformKeyframes = cameraKeyframes;
    const cameraActionPlayback = cameraKeyframes.length ? normalizeAnimationActionPlayback(record.transformActionPlayback) : null;
    if (cameraActionPlayback) pair.camera.userData.bl3ndTransformActionPlayback = cameraActionPlayback;
    const cameraNlaTracks = normalizeAnimationNLATracks(record.nlaTracks, this.getAnimationActions(), 0);
    if (cameraNlaTracks.length) pair.camera.userData.bl3ndAnimationNLATracks = cameraNlaTracks;
    this.scene.add(pair.camera, pair.helper);
    this.cameras.push(pair.camera);
    this.cameraHelpers.set(pair.camera, pair.helper);
    this.activeCamera = pair.camera;
    this.activeSelectionKind = 'camera';
    this.syncLightSelectionAppearance();
    const suffix = Number(id.match(/(\d+)$/)?.[1]);
    if (Number.isSafeInteger(suffix)) this.cameraCounter = Math.max(this.cameraCounter, suffix + 1);
    return pair.camera;
  }

  setActiveCamera(camera) {
    if (!this.cameras.includes(camera)) return false;
    this.activeCamera = camera;
    this.activeSelectionKind = 'camera';
    this.syncLightSelectionAppearance();
    return camera;
  }

  getCameraSettings(camera = this.activeCamera) {
    return this.cameras.includes(camera) ? serializeCameraObject(camera) : null;
  }

  setCameraSettings(settings = {}, camera = this.activeCamera) {
    if (!this.cameras.includes(camera)) return false;
    const current = serializeCameraObject(camera);
    const next = normalizeCameraObjectSettings({ ...current, ...settings, id: current.id }, current);
    next.name = makeUniqueObjectName(next.name, [...this.objects, ...this.cameras], camera);
    if (!next.name || sameCameraObjectSettings(current, next)) return false;
    camera.name = next.name;
    camera.position.fromArray(next.position);
    camera.rotation.order = 'XYZ';
    camera.rotation.set(...next.rotation);
    camera.fov = next.fov;
    camera.near = next.near;
    camera.far = next.far;
    camera.updateProjectionMatrix();
    camera.userData.bl3ndCameraGuideVisible = next.guideVisible !== false;
    const helper = this.cameraHelpers.get(camera);
    if (helper) {
      helper.visible = next.guideVisible !== false;
      helper.update();
      helper.name = `${camera.name} Frustum`;
    }
    return serializeCameraObject(camera);
  }

  removeCamera(camera = this.activeCamera) {
    const index = this.cameras.indexOf(camera);
    if (index < 0) return false;
    const wasActive = camera === this.activeCamera;
    const helper = this.cameraHelpers.get(camera);
    this.scene.remove(camera);
    this.scene.remove(helper);
    helper?.geometry?.dispose?.();
    for (const material of Array.isArray(helper?.material) ? helper.material : [helper?.material]) material?.dispose?.();
    this.cameraHelpers.delete(camera);
    const removedSourceId = String(camera.userData?.bl3ndCameraId || '');
    this.cameras.splice(index, 1);
    this.removePropertyDriverSourceReferences(removedSourceId);
    this.activeCamera = this.cameras[Math.min(index, this.cameras.length - 1)] || null;
    if (wasActive && this.activeSelectionKind === 'camera') this.activeSelectionKind = this.activeCamera ? 'camera' : 'mesh';
    this.syncLightSelectionAppearance();
    return true;
  }

  createLightPair(record = {}) {
    const settings = normalizeSceneLightSettings(record);
    let light;
    if (settings.type === 'spot') {
      light = new THREE.SpotLight(settings.color, settings.intensity, settings.distance, settings.angle, settings.penumbra, settings.decay);
    } else if (settings.type === 'area') {
      light = new THREE.RectAreaLight(settings.color, settings.intensity, settings.width, settings.height);
    } else {
      light = new THREE.PointLight(settings.color, settings.intensity, settings.distance, settings.decay);
    }
    light.userData.bl3ndLightId = settings.id;
    light.userData.bl3ndLightType = settings.type;
    light.userData.bl3ndLightVisible = settings.visible !== false;
    const helper = new THREE.Group();
    helper.userData.bl3ndLightHelper = true;
    let target = null;
    if (settings.type === 'spot') {
      target = new THREE.Object3D();
      target.name = `${settings.name} Target`;
      light.target = target;
    }
    applySceneLightSettings(light, helper, target, settings, this.shadowDeviceTier);
    return { light, helper, target };
  }

  addLight(record = {}) {
    const type = ['point', 'spot', 'area'].includes(record.type) ? record.type : 'point';
    let id = typeof record.id === 'string' && record.id.trim() ? record.id.trim() : '';
    if (!id) {
      do { id = `light-${String(this.lightCounter++).padStart(3, '0')}`; }
      while (this.lights.some(light => light.userData?.bl3ndLightId === id));
    }
    const normalized = normalizeSceneLightSettings({ ...record, id, type });
    const name = makeUniqueObjectName(normalized.name, [...this.objects, ...this.cameras, ...this.lights]);
    const pair = this.createLightPair({ ...normalized, name });
    const lightKeyframes = normalizeTransformKeyframes(record.transformKeyframes);
    if (lightKeyframes.length) pair.light.userData.bl3ndLightTransformKeyframes = lightKeyframes;
    const lightActionPlayback = lightKeyframes.length ? normalizeAnimationActionPlayback(record.transformActionPlayback) : null;
    if (lightActionPlayback) pair.light.userData.bl3ndTransformActionPlayback = lightActionPlayback;
    const lightNlaTracks = normalizeAnimationNLATracks(record.nlaTracks, this.getAnimationActions(), 0);
    if (lightNlaTracks.length) pair.light.userData.bl3ndAnimationNLATracks = lightNlaTracks;
    this.scene.add(pair.light, pair.helper);
    if (pair.target) this.scene.add(pair.target);
    this.lights.push(pair.light);
    this.lightHelpers.set(pair.light, pair.helper);
    if (pair.target) this.lightTargets.set(pair.light, pair.target);
    this.activeLight = pair.light;
    this.activeSelectionKind = 'light';
    this.syncLightSelectionAppearance();
    const suffix = Number(id.match(/(\d+)$/)?.[1]);
    if (Number.isSafeInteger(suffix)) this.lightCounter = Math.max(this.lightCounter, suffix + 1);
    return pair.light;
  }

  setActiveLight(light) {
    if (!this.lights.includes(light)) return false;
    this.activeLight = light;
    this.activeSelectionKind = 'light';
    this.syncLightSelectionAppearance();
    return light;
  }

  syncLightSelectionAppearance() {
    for (const light of this.lights) {
      const helper = this.lightHelpers.get(light);
      const selected = this.activeSelectionKind === 'light' && light === this.activeLight;
      for (const child of helper?.children || []) {
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        for (const material of materials) {
          if (!material?.color) continue;
          material.color.setHex(selected ? 0xffb04a : 0x9aa8b8);
          material.opacity = selected ? 1 : 0.58;
          material.needsUpdate = true;
        }
      }
    }
  }

  /** Keep a live light guide and Spot target aligned during modal G/R/S previews. */
  syncLightTransform(light, { rebuildGuide = false } = {}) {
    if (!this.lights.includes(light)) return false;
    const helper = this.lightHelpers.get(light);
    const target = this.lightTargets.get(light);
    if (rebuildGuide) {
      const settings = serializeSceneLight(light);
      updateLightGuide(helper, light, settings);
      this.syncLightSelectionAppearance();
    } else if (helper) {
      light.updateMatrixWorld(true);
      helper.position.copy(light.position);
      helper.quaternion.copy(light.quaternion);
      helper.updateMatrixWorld(true);
    }
    updateSpotTarget(light, target, serializeSceneLight(light));
    return true;
  }

  getLightSettings(light = this.activeLight) {
    return this.lights.includes(light) ? serializeSceneLight(light) : null;
  }

  setLightSettings(settings = {}, light = this.activeLight) {
    if (!this.lights.includes(light)) return false;
    const current = serializeSceneLight(light);
    const next = normalizeSceneLightSettings({ ...current, ...settings, id: current.id, type: current.type }, current);
    next.name = makeUniqueObjectName(next.name, [...this.objects, ...this.cameras, ...this.lights], light);
    if (sameSceneLightSettings(current, next)) return false;
    const helper = this.lightHelpers.get(light);
    const target = this.lightTargets.get(light);
    applySceneLightSettings(light, helper, target, next, this.shadowDeviceTier);
    light.userData.bl3ndLightVisible = next.visible !== false;
    this.syncLightSelectionAppearance();
    return serializeSceneLight(light);
  }

  removeLight(light = this.activeLight) {
    const index = this.lights.indexOf(light);
    if (index < 0) return false;
    const helper = this.lightHelpers.get(light);
    const target = this.lightTargets.get(light);
    this.scene.remove(light, helper);
    if (target) this.scene.remove(target);
    for (const child of [...(helper?.children || [])]) {
      child.geometry?.dispose?.();
      for (const material of Array.isArray(child.material) ? child.material : [child.material]) material?.dispose?.();
    }
    this.lightHelpers.delete(light);
    this.lightTargets.delete(light);
    const removedSourceId = String(light.userData?.bl3ndLightId || '');
    this.lights.splice(index, 1);
    this.removePropertyDriverSourceReferences(removedSourceId);
    this.activeLight = this.lights[Math.min(index, this.lights.length - 1)] || null;
    if (this.activeSelectionKind === 'light' && light !== this.activeLight) this.activeSelectionKind = this.activeLight ? 'light' : 'mesh';
    this.syncLightSelectionAppearance();
    return true;
  }

  getLightingSettings() {
    return normalizeSceneLighting(this.lightingSettings);
  }

  setLightingSettings(settings) {
    const next = normalizeSceneLighting(settings, this.lightingSettings);
    if (sameSceneLighting(next, this.lightingSettings)) return false;
    this.lightingSettings = next;
    return this.getLightingSettings();
  }

  getUVEditorSettings(mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh)) return { mapping: 'none', hasUV: false, transform: normalizeUVTransform(), vertices: 0, triangles: 0, seamCount: 0, pinnedTriangleCount: 0, selectedEdgeCount: 0, edgeSelectionReady: false, canEditIslands: false };
    const uv = mesh.geometry?.getAttribute?.('uv');
    const index = mesh.geometry?.getIndex?.();
    return {
      mapping: uv ? normalizeUVMapping(mesh.userData.bl3ndUVMapping) : 'none',
      hasUV: Boolean(uv),
      transform: normalizeUVTransform(mesh.userData.bl3ndUVTransform),
      vertices: uv?.count || 0,
      triangles: index?.count ? Math.floor(index.count / 3) : uv?.count ? Math.floor(uv.count / 3) : 0,
      hasIslandEdits: Array.isArray(mesh.userData.bl3ndUVCornerOverrides) && mesh.userData.bl3ndUVCornerOverrides.length > 0,
      smartStats: mesh.userData.bl3ndUVMapping === 'smart' ? (mesh.userData.bl3ndUVSmartStats || null) : null,
      seamCount: Array.isArray(mesh.userData.bl3ndUVSeamEdges) ? mesh.userData.bl3ndUVSeamEdges.length : 0,
      pinnedTriangleCount: normalizeUVPinnedTriangles(
        mesh.userData.bl3ndUVPinnedTriangles,
        Math.floor((index?.count || 0) / 3)
      ).length,
      pinnedUVVertexCount: (() => {
        const buffers = mesh.userData.hem?.toBufferGeometry?.();
        if (!buffers || mesh.userData.bl3ndUVVertexPinSignature !== uvCornerTopologySignature(buffers.positions, buffers.indices)) return 0;
        return normalizeUVVertexPins(mesh.userData.bl3ndUVVertexPins, buffers.indices.length, buffers.positions.length / 3)
          .filter(pin => Number(buffers.indices[pin.cornerIndex]) === pin.vertex).length;
      })(),
      selectedEdgeCount: mesh.userData.hem?.edgeSelection?.size || 0,
      edgeSelectionReady: this.mode === 'edit' && mesh.userData.hem?.selectionMode === 'edge',
      canEditIslands: !mesh.userData.evaluatedGeometry
    };
  }

  setUVMapping(mapping, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) return false;
    const next = normalizeUVMapping(mapping);
    if (next === 'smart') return false; // Smart UV requires the explicit, bounded unwrap command.
    const current = normalizeUVMapping(mesh.userData.bl3ndUVMapping);
    if (next === current && mesh.geometry?.getAttribute?.('uv')) return false;
    delete mesh.userData.bl3ndTextureSpaceOffset;
    delete mesh.userData.bl3ndUVCornerOverrides;
    delete mesh.userData.bl3ndUVCornerSignature;
    delete mesh.userData.bl3ndUVSmartStats;
    delete mesh.userData.bl3ndUVPinnedTriangles;
    delete mesh.userData.bl3ndUVPinSignature;
    delete mesh.userData.bl3ndUVVertexPins;
    delete mesh.userData.bl3ndUVVertexPinSignature;
    if (next === 'planar') {
      mesh.userData.bl3ndUVMapping = 'planar';
      mesh.userData.bl3ndUVBounds = calculatePlanarUVBounds(mesh.userData.hem.positions.flat());
    } else if (next === 'box') {
      mesh.userData.bl3ndUVMapping = 'box';
      mesh.userData.bl3ndUVBounds = calculateBoxUVBounds(mesh.userData.hem.positions.flat());
    } else if (next === 'cylinder') {
      mesh.userData.bl3ndUVMapping = 'cylinder';
      mesh.userData.bl3ndUVBounds = calculateCylinderUVBounds(mesh.userData.hem.positions.flat());
    } else if (next === 'sphere') {
      mesh.userData.bl3ndUVMapping = 'sphere';
      mesh.userData.bl3ndUVBounds = calculateSphereUVBounds(mesh.userData.hem.positions.flat());
    } else {
      delete mesh.userData.bl3ndUVMapping;
      delete mesh.userData.bl3ndUVBounds;
    }
    this.updateMesh(mesh);
    return this.getUVEditorSettings(mesh);
  }

  setUVTransform(settings, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.geometry?.getAttribute?.('uv')) return false;
    const current = normalizeUVTransform(mesh.userData.bl3ndUVTransform);
    const next = normalizeUVTransform(settings, current);
    if (Object.keys(next).every(key => next[key] === current[key])) return false;
    if (mesh.userData.bl3ndUVCornerOverrides) {
      const retargeted = retargetUVCornerTransform(mesh.userData.bl3ndUVCornerOverrides, current, next);
      if (retargeted) mesh.userData.bl3ndUVCornerOverrides = Array.from(retargeted);
    }
    if (Array.isArray(mesh.userData.bl3ndUVVertexPins) && mesh.userData.bl3ndUVVertexPins.length) {
      const pinCoordinates = mesh.userData.bl3ndUVVertexPins.flatMap(pin => [pin.u, pin.v]);
      const retargeted = retargetUVCornerTransform(pinCoordinates, current, next);
      if (retargeted) mesh.userData.bl3ndUVVertexPins = mesh.userData.bl3ndUVVertexPins.map((pin, index) => ({ ...pin, u: retargeted[index * 2], v: retargeted[index * 2 + 1] }));
    }
    mesh.userData.bl3ndUVTransform = next;
    this.updateMesh(mesh);
    return this.getUVEditorSettings(mesh);
  }

  setUVCornerOverrides(cornerUVs, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem || mesh.userData.evaluatedGeometry || !mesh.geometry?.getAttribute?.('uv')) return false;
    if (cornerUVs == null) {
      const priorAnnotations = {
        triangles: mesh.userData.bl3ndUVPinnedTriangles ? [...mesh.userData.bl3ndUVPinnedTriangles] : null,
        triangleSignature: mesh.userData.bl3ndUVPinSignature || null,
        vertices: mesh.userData.bl3ndUVVertexPins ? mesh.userData.bl3ndUVVertexPins.map(pin => ({ ...pin })) : null,
        vertexSignature: mesh.userData.bl3ndUVVertexPinSignature || null
      };
      delete mesh.userData.bl3ndUVPinnedTriangles;
      delete mesh.userData.bl3ndUVPinSignature;
      delete mesh.userData.bl3ndUVVertexPins;
      delete mesh.userData.bl3ndUVVertexPinSignature;
      if (mesh.userData.bl3ndUVMapping === 'smart' && mesh.userData.bl3ndUVSmartStats) {
        const restored = this.smartUVUnwrap(mesh.userData.bl3ndUVSmartStats, mesh);
        if (!restored?.ok) {
          if (priorAnnotations.triangles?.length && priorAnnotations.triangleSignature) {
            mesh.userData.bl3ndUVPinnedTriangles = priorAnnotations.triangles;
            mesh.userData.bl3ndUVPinSignature = priorAnnotations.triangleSignature;
          }
          if (priorAnnotations.vertices?.length && priorAnnotations.vertexSignature) {
            mesh.userData.bl3ndUVVertexPins = priorAnnotations.vertices;
            mesh.userData.bl3ndUVVertexPinSignature = priorAnnotations.vertexSignature;
          }
          return false;
        }
        return this.getUVEditorSettings(mesh);
      }
      if (!mesh.userData.bl3ndUVCornerOverrides && !priorAnnotations.triangles?.length && !priorAnnotations.vertices?.length) return false;
      delete mesh.userData.bl3ndUVCornerOverrides;
      delete mesh.userData.bl3ndUVCornerSignature;
    } else {
      const buffers = mesh.userData.hem.toBufferGeometry();
      const normalized = normalizeUVCornerOverrides(cornerUVs, buffers.indices.length * 2);
      if (!normalized) return false;
      mesh.userData.bl3ndUVCornerOverrides = Array.from(normalized);
      mesh.userData.bl3ndUVCornerSignature = uvCornerTopologySignature(buffers.positions, buffers.indices);
    }
    this.updateMesh(mesh);
    return this.getUVEditorSettings(mesh);
  }

  setUVIslandPin(triangleIndices, pinned = true, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem || mesh.userData.evaluatedGeometry || !mesh.geometry?.getAttribute?.('uv')) return false;
    const buffers = mesh.userData.hem.toBufferGeometry();
    const triangleCount = Math.floor(buffers.indices.length / 3);
    const signature = uvCornerTopologySignature(buffers.positions, buffers.indices);
    const current = mesh.userData.bl3ndUVPinSignature === signature
      ? normalizeUVPinnedTriangles(mesh.userData.bl3ndUVPinnedTriangles, triangleCount) : [];
    const island = { triangleIndices };
    const next = updateUVPinnedTriangles(current, island, Boolean(pinned), triangleCount);
    if (!next) return false;
    if (next.length) {
      mesh.userData.bl3ndUVPinnedTriangles = next;
      mesh.userData.bl3ndUVPinSignature = signature;
    } else {
      delete mesh.userData.bl3ndUVPinnedTriangles;
      delete mesh.userData.bl3ndUVPinSignature;
    }
    return this.getUVEditorSettings(mesh);
  }

  setUVVertexPin(cornerIndex, vertex, pinned = true, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem || mesh.userData.evaluatedGeometry || !mesh.geometry?.getAttribute?.('uv')) return false;
    const buffers = mesh.userData.hem.toBufferGeometry();
    const cornerCount = buffers.indices.length;
    const vertexCount = buffers.positions.length / 3;
    const corner = Number(cornerIndex), sourceVertex = Number(vertex);
    if (!Number.isInteger(corner) || corner < 0 || corner >= cornerCount || !Number.isInteger(sourceVertex)
      || sourceVertex < 0 || sourceVertex >= vertexCount || Number(buffers.indices[corner]) !== sourceVertex) return false;
    const signature = uvCornerTopologySignature(buffers.positions, buffers.indices);
    const current = mesh.userData.bl3ndUVVertexPinSignature === signature
      ? normalizeUVVertexPins(mesh.userData.bl3ndUVVertexPins, cornerCount, vertexCount)
        .filter(pin => Number(buffers.indices[pin.cornerIndex]) === pin.vertex)
      : [];
    let pin = { cornerIndex: corner, vertex: sourceVertex };
    if (pinned) {
      const currentUVs = readUVCornerCoordinates(mesh.geometry);
      if (!currentUVs || currentUVs.length !== cornerCount * 2) return false;
      pin = { ...pin, u: Number(currentUVs[corner * 2]), v: Number(currentUVs[corner * 2 + 1]) };
      if (!Number.isFinite(pin.u) || !Number.isFinite(pin.v)) return false;
    }
    const next = updateUVVertexPins(current, pin, Boolean(pinned), cornerCount, vertexCount);
    if (!next) return false;
    if (next.length) {
      mesh.userData.bl3ndUVVertexPins = next;
      mesh.userData.bl3ndUVVertexPinSignature = signature;
    } else {
      delete mesh.userData.bl3ndUVVertexPins;
      delete mesh.userData.bl3ndUVVertexPinSignature;
    }
    return this.getUVEditorSettings(mesh);
  }

  smartUVUnwrap(options = {}, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem || mesh.userData.evaluatedGeometry || !mesh.geometry?.getAttribute?.('position')) return { ok: false, reason: 'Select an editable base mesh before running Smart UV Unwrap.' };
    const buffers = mesh.userData.hem.toBufferGeometry();
    const topologySignature = uvCornerTopologySignature(buffers.positions, buffers.indices);
    const pinnedTriangles = mesh.userData.bl3ndUVPinSignature === topologySignature
      ? normalizeUVPinnedTriangles(mesh.userData.bl3ndUVPinnedTriangles, Math.floor(buffers.indices.length / 3)) : [];
    if (pinnedTriangles.length) {
      return { ok: false, reason: 'Unpin the UV islands before Smart UV Unwrap; it regenerates the complete UV layout.' };
    }
    const seamEdges = mesh.userData.bl3ndUVSeamSignature === topologySignature
      ? normalizeUVSeamEdges(mesh.userData.bl3ndUVSeamEdges, mesh.userData.hem) : [];
    const vertexPins = mesh.userData.bl3ndUVVertexPinSignature === topologySignature
      ? normalizeUVVertexPins(mesh.userData.bl3ndUVVertexPins, buffers.indices.length, buffers.positions.length / 3)
        .filter(pin => Number(buffers.indices[pin.cornerIndex]) === pin.vertex)
      : [];
    const result = generateSmartUVLayout(buffers.positions, buffers.indices, seamEdges, {
      ...options,
      vertexPins,
      currentUVs: readUVCornerCoordinates(mesh.geometry)
    });
    if (!result?.ok) return result || { ok: false, reason: 'Smart UV Unwrap could not create a layout.' };
    const normalized = normalizeUVCornerOverrides(result.cornerUVs, buffers.indices.length * 2);
    if (!normalized) return { ok: false, reason: 'Smart UV Unwrap produced an invalid corner layout.' };
    mesh.userData.bl3ndUVMapping = 'smart';
    delete mesh.userData.bl3ndTextureSpaceOffset;
    delete mesh.userData.bl3ndUVBounds;
    mesh.userData.bl3ndUVCornerOverrides = Array.from(normalized);
    mesh.userData.bl3ndUVCornerSignature = topologySignature;
    mesh.userData.bl3ndUVSmartStats = {
      angleThreshold: result.angleThreshold,
      chartCount: result.chartCount,
      fallbackCharts: result.fallbackCharts,
      angleSeamCount: result.angleSeamCount,
      manualSeamCount: result.manualSeamCount,
      triangleCount: result.triangleCount,
      vertexPinCount: result.vertexPinCount || 0,
      anchoredChartCount: result.anchoredChartCount || 0,
      stretchOptimizedCharts: result.stretchOptimizedCharts || 0,
      stretchReductionPercent: result.stretchReductionPercent || 0,
      stretchOptimizationMode: result.stretchOptimizationMode || 'per-chart',
      stretchTriangleEvaluationBudget: result.stretchTriangleEvaluationBudget || 0,
      stretchIterationsPerChart: result.stretchIterationsPerChart || 0,
      stretchSkippedPinnedCharts: result.stretchSkippedPinnedCharts || 0
    };
    this.updateMesh(mesh);
    return { ...result, settings: this.getUVEditorSettings(mesh) };
  }

  setUVSeams(edgePairs, action = 'mark', mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem || mesh.userData.evaluatedGeometry || !mesh.geometry?.getAttribute?.('uv')) return false;
    if (!['mark', 'unmark', 'clear'].includes(action)) return false;
    const hem = mesh.userData.hem;
    const topologySignature = getUVCornerTopologySignature(hem);
    const currentIsValid = mesh.userData.bl3ndUVSeamSignature === topologySignature;
    const current = currentIsValid ? normalizeUVSeamEdges(mesh.userData.bl3ndUVSeamEdges, hem) : [];
    const next = new Map(current.map(pair => [uvSeamEdgeKey(pair[0], pair[1]), pair]));
    if (action === 'clear') next.clear();
    else {
      const requested = normalizeUVSeamEdges(edgePairs, hem);
      if (!requested.length) return false;
      for (const pair of requested) {
        const key = uvSeamEdgeKey(pair[0], pair[1]);
        if (action === 'mark') next.set(key, pair);
        else next.delete(key);
      }
    }
    const normalized = [...next.values()].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
    if (normalized.length === current.length && normalized.every((pair, index) => pair[0] === current[index][0] && pair[1] === current[index][1])) return false;
    if (normalized.length) {
      mesh.userData.bl3ndUVSeamEdges = normalized;
      mesh.userData.bl3ndUVSeamSignature = topologySignature;
    } else {
      delete mesh.userData.bl3ndUVSeamEdges;
      delete mesh.userData.bl3ndUVSeamSignature;
    }
    return this.getUVEditorSettings(mesh);
  }

  assignSelectedFacesToMaterialSlot(slotIndex = 0) {
    if (this.mode !== 'edit' || this.selectionMode !== 'face') {
      return { changed: false, reason: 'Assign Material requires Face Select in Edit Mode.' };
    }
    const targets = this.getEditModeMeshes();
    const plans = [];
    for (const mesh of targets) {
      const hem = mesh?.userData?.hem;
      if (!hem || !hem.faceSelection?.size) continue;
      if (mesh.userData?.bl3ndColdMeshRef || mesh.userData?.evaluatedGeometry || (mesh.userData?.modifiers || []).length) {
        return { changed: false, reason: `${mesh.name || 'A selected mesh'} has cold or evaluated geometry that cannot accept face-material assignment safely.` };
      }
      if (isTreeObject(mesh) || isFlowerObject(mesh)) {
        return { changed: false, reason: `${mesh.name || 'A selected mesh'} uses procedural material regions; assign its Bark/Foliage or Stem/Petal/Center colors in Object Mode instead.` };
      }
      const materialCount = materialTargets(mesh.material).length;
      const signature = faceMaterialTopologySignature(hem);
      if (!hem.validateTopology({ allowSafeWarpedQuads: true }).valid || hem.faces.some((_, faceId) => !hem.triangulateFace(faceId).length)) {
        return { changed: false, reason: `${mesh.name || 'A selected mesh'} has invalid or untriangulatable topology.` };
      }
      const result = buildFaceMaterialAssignment({
        faceCount: hem.faces.length,
        selectedFaceIds: [...hem.faceSelection].sort((a, b) => a - b),
        faceMaterialIndices: mesh.userData.bl3ndFaceMaterialIndices,
        signatureMatches: mesh.userData.bl3ndFaceMaterialSignature === signature,
        materialCount,
        slotIndex
      });
      if (!result.changed) {
        if (result.assignments && result.reason === 'The selected faces already use this material slot.') continue;
        return { changed: false, reason: result.reason || 'A selected mesh could not assign the requested material slot.' };
      }
      plans.push({ mesh, assignments: result.assignments, signature, faceCount: result.changedFaceCount });
    }
    if (!plans.length) return { changed: false, reason: 'Select faces that do not already use this material slot.' };

    const originals = plans.map(({ mesh }) => ({
      mesh,
      geometry: mesh.geometry,
      hadIndices: Object.prototype.hasOwnProperty.call(mesh.userData, 'bl3ndFaceMaterialIndices'),
      indices: mesh.userData.bl3ndFaceMaterialIndices,
      hadSignature: Object.prototype.hasOwnProperty.call(mesh.userData, 'bl3ndFaceMaterialSignature'),
      signature: mesh.userData.bl3ndFaceMaterialSignature
    }));
    try {
      for (const plan of plans) {
        plan.mesh.userData.bl3ndFaceMaterialIndices = plan.assignments.slice();
        plan.mesh.userData.bl3ndFaceMaterialSignature = plan.signature;
      }
      // Defer disposal until every object's material-group geometry has rebuilt.
      for (const plan of plans) this.updateMesh(plan.mesh, { disposePrevious: false });
    } catch (error) {
      for (const original of originals) {
        const generated = original.mesh.geometry !== original.geometry ? original.mesh.geometry : null;
        original.mesh.geometry = original.geometry;
        if (original.hadIndices) original.mesh.userData.bl3ndFaceMaterialIndices = original.indices;
        else delete original.mesh.userData.bl3ndFaceMaterialIndices;
        if (original.hadSignature) original.mesh.userData.bl3ndFaceMaterialSignature = original.signature;
        else delete original.mesh.userData.bl3ndFaceMaterialSignature;
        if (generated && !this.objects.some(mesh => mesh !== original.mesh && mesh.geometry === generated)) generated.dispose?.();
      }
      return { changed: false, reason: error?.message || 'A render rebuild failed; face materials were restored.' };
    }
    for (const original of originals) {
      if (original.geometry && !this.objects.some(mesh => mesh.geometry === original.geometry)) original.geometry.dispose?.();
    }
    return {
      changed: true,
      meshes: plans.map(plan => plan.mesh),
      meshCount: plans.length,
      faceCount: plans.reduce((sum, plan) => sum + plan.faceCount, 0),
      slotIndex
    };
  }

  selectFacesByMaterialSlot(slotIndex = 0, { deselect = false, additive = false } = {}) {
    if (this.mode !== 'edit') return { changed: false, reason: 'Select by Material requires Edit Mode.' };
    const targets = this.getEditModeMeshes();
    if (!targets.length) return { changed: false, reason: 'Select one or more editable mesh objects.' };
    const plans = [];
    for (const mesh of targets) {
      const hem = mesh?.userData?.hem;
      if (!hem) continue;
      const materialCount = materialTargets(mesh.material).length;
      // Objects without the requested slot simply contribute no matching faces.
      if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= materialCount) continue;
      const signature = faceMaterialTopologySignature(hem);
      const faceIds = resolveFacesForMaterialSlot({
        faceCount: hem.faces.length,
        faceMaterialIndices: mesh.userData.bl3ndFaceMaterialIndices,
        signatureMatches: mesh.userData.bl3ndFaceMaterialSignature === signature,
        materialCount,
        slotIndex
      });
      if (!faceIds) return { changed: false, reason: `${mesh.name || 'A selected mesh'} has malformed face-material assignments.` };
      plans.push({ hem, faceIds: new Set(faceIds) });
    }
    if (!plans.length) return { changed: false, reason: 'No selected Edit Mode mesh contains that material slot.' };
    let changed = this.selectionMode !== 'face' || plans.some(({ hem }) => hem.selectionMode !== 'face');
    this.selectionMode = 'face';
    let faceCount = 0;
    for (const { hem, faceIds } of plans) {
      if (hem.selectionMode !== 'face') hem.setSelectionMode('face');
      if (!additive && !deselect) {
        if (hem.faceSelection.size) changed = true;
        hem.clearSelection();
      }
      for (const faceId of faceIds) {
        faceCount++;
        if (deselect) {
          if (hem.faceSelection.delete(faceId)) changed = true;
        } else if (!hem.faceSelection.has(faceId)) {
          hem.faceSelection.add(faceId);
          changed = true;
        }
      }
    }
    return { changed, faceCount, meshCount: plans.length, slotIndex, deselect };
  }

  getAnimationSettings() {
    this.animationSettings = normalizeAnimationSettings(this.animationSettings || DEFAULT_ANIMATION_SETTINGS);
    return { ...this.animationSettings };
  }

  setAnimationSettings(settings = {}) {
    const current = this.getAnimationSettings();
    const next = normalizeAnimationSettings({ ...current, ...(settings || {}) }, current);
    if (next.startFrame === current.startFrame && next.endFrame === current.endFrame &&
        next.fps === current.fps && next.autoKey === current.autoKey) return false;
    this.animationSettings = next;
    return { ...next };
  }

  getAnimationActions() {
    this.animationActions = normalizeAnimationActions(this.animationActions);
    return normalizeAnimationActions(this.animationActions);
  }

  createAnimationAction({ object = this.activeObject, slotIndex = null, name = 'Action' } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before creating an Animation Action.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'Select an animated scene target before creating an Action.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the source mesh before creating an Action.' };
    }
    let actionKind = 'transform';
    let keyframes = this.getTransformKeyframes(object);
    let sourceLabel = object.name || (kind === 'camera' ? 'Camera' : kind === 'light' ? 'Light' : 'Object');
    if (slotIndex !== null) {
      if (kind !== 'mesh' || !Number.isInteger(Number(slotIndex)) || Number(slotIndex) < 0) {
        return { changed: false, reason: 'Material Actions require a valid mesh material slot.' };
      }
      const slot = Number(slotIndex);
      const capabilities = this.getMaterialCapabilities(object, slot);
      if (slot >= capabilities.slots || !capabilities?.color || !capabilities?.pbr) return { changed: false, reason: 'The source material slot must support Base Color, Roughness and Metalness.' };
      keyframes = this.getMaterialAnimationTracks(object).find(track => track.slotIndex === slot)?.keyframes || [];
      sourceLabel = `${sourceLabel} · Material ${slot + 1}`;
      actionKind = 'material';
    }
    if (!keyframes.length) return { changed: false, reason: 'The selected track has no keyframes to store in an Action.' };
    if (keyframes.length > ANIMATION_ACTION_LIMITS.keyframes) return { changed: false, reason: `An Action can contain at most ${ANIMATION_ACTION_LIMITS.keyframes} keyframes.` };
    const id = `action-${this.animationActionCounter}`;
    const result = createAnimationActionRecord(this.getAnimationActions(), { id, name, kind: actionKind, sourceLabel, keyframes });
    if (!result.ok) return { changed: false, reason: result.reason };
    this.animationActions = result.actions;
    this.animationActionCounter++;
    return { changed: true, action: result.action, actionCount: this.animationActions.length };
  }

  renameAnimationAction(actionId, name) {
    const result = renameAnimationActionRecord(this.getAnimationActions(), actionId, name);
    if (!result.changed) return result;
    this.animationActions = result.actions;
    return { changed: true, action: result.action };
  }

  duplicateAnimationAction(actionId) {
    const id = `action-${this.animationActionCounter}`;
    const result = duplicateAnimationActionRecord(this.getAnimationActions(), actionId, id);
    if (!result.changed) return result;
    this.animationActions = result.actions;
    this.animationActionCounter++;
    return { changed: true, action: result.action, actionCount: this.animationActions.length };
  }

  deleteAnimationAction(actionId) {
    const referenced = [...this.objects, ...this.cameras, ...this.lights]
      .some(object => this.getAnimationNLATracks(object).some(track => track.strips.some(strip => strip.actionId === String(actionId))));
    if (referenced) return { changed: false, reason: 'This Action is still referenced by an NLA strip. Remove or replace those strips before deleting the Action asset.' };
    const result = deleteAnimationActionRecord(this.getAnimationActions(), actionId);
    if (!result.changed) return result;
    this.animationActions = result.actions;
    return { changed: true, actionCount: this.animationActions.length };
  }

  getAnimationNLATracks(object) {
    if (!this.getAnimationTargetKind(object)) return [];
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const tracks = normalizeAnimationNLATracks(object.userData?.bl3ndAnimationNLATracks, this.getAnimationActions(), slotCount);
    object.userData ||= {};
    if (tracks.length) object.userData.bl3ndAnimationNLATracks = tracks;
    else delete object.userData.bl3ndAnimationNLATracks;
    return tracks;
  }

  setAnimationNLATracks(object, tracks) {
    if (!this.getAnimationTargetKind(object)) return false;
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const normalized = normalizeAnimationNLATracks(tracks, this.getAnimationActions(), slotCount);
    object.userData ||= {};
    if (normalized.length) object.userData.bl3ndAnimationNLATracks = normalized;
    else delete object.userData.bl3ndAnimationNLATracks;
    return true;
  }

  getAnimationNLAStripCount() {
    return [...this.objects, ...this.cameras, ...this.lights]
      .reduce((sum, object) => sum + countAnimationNLAStrips(this.getAnimationNLATracks(object)), 0);
  }

  assignAnimationActionAsNlaStrip(actionId, { object = this.activeObject, objects = null, slotIndex = null, startFrame = 1, scale = 1, repeat = 1, influence = 1, blendMode = 'replace', reverse = false, blendInFrames = 0, blendOutFrames = 0, blendCurve = 'smooth' } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before creating NLA strips.' };
    const action = this.getAnimationActions().find(item => item.id === String(actionId));
    if (!action) return { changed: false, reason: 'Select an existing Animation Action before creating an NLA strip.' };
    const targets = [...new Set((Array.isArray(objects) ? objects : [object]).filter(Boolean))];
    if (!targets.length) return { changed: false, reason: 'Select one or more compatible scene targets for the NLA strip.' };
    const slot = action.kind === 'material' ? Number(slotIndex) : null;
    if (action.kind === 'material' && (!Number.isInteger(slot) || slot < 0)) return { changed: false, reason: 'Material Actions require a valid destination material slot.' };
    const start = Math.round(Math.max(ANIMATION_NLA_LIMITS.minFrame, Math.min(ANIMATION_NLA_LIMITS.maxFrame, Number(startFrame) || 1)));
    const plans = [];
    for (const target of targets) {
      const kind = this.getAnimationTargetKind(target);
      if (!kind) return { changed: false, reason: 'Every NLA destination must be a mesh, scene camera or light in this scene.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(target) || target.userData?.selectionLocked === true)) {
        return { changed: false, reason: `Reveal and unlock “${target.name || 'the destination mesh'}” before adding an NLA strip.` };
      }
      let baseValue;
      const slotCount = kind === 'mesh' ? materialTargets(target.material).length : 0;
      if (action.kind === 'material') {
        if (kind !== 'mesh') return { changed: false, reason: 'Material Actions can only be used on mesh material slots.' };
        const capabilities = this.getMaterialCapabilities(target, slot);
        if (slot >= capabilities.slots || !capabilities.color || !capabilities.pbr) {
          return { changed: false, reason: `Material slot ${slot + 1} on “${target.name || 'a destination'}” must support Base Color, Roughness and Metalness.` };
        }
        baseValue = readMaterialSlotSettings(target.material, slot);
      } else {
        baseValue = { position: target.position.toArray(), quaternion: target.quaternion.toArray(), scale: target.scale.toArray() };
      }
      const currentTracks = this.getAnimationNLATracks(target);
      const candidate = appendAnimationNLAStrip(currentTracks, action, {
        slotIndex: slot,
        startFrame: start,
        scale, repeat, influence, blendMode, reverse, blendInFrames, blendOutFrames, blendCurve
      }, baseValue, slotCount, this.getAnimationActions());
      if (!candidate.changed) return { changed: false, reason: candidate.reason };
      const previousTrack = currentTracks.find(item => item.kind === action.kind && item.slotIndex === slot);
      plans.push({ target, slotCount, candidate, currentTracks, createsTrack: !previousTrack });
    }
    const nextStripCount = this.getAnimationNLAStripCount() + plans.length;
    if (nextStripCount > ANIMATION_NLA_LIMITS.stripsPerScene) {
      return { changed: false, reason: `A scene can contain at most ${ANIMATION_NLA_LIMITS.stripsPerScene} NLA strips.` };
    }
    const nextTrackCount = plans.filter(plan => plan.createsTrack).length;
    if (this.getAnimationTrackCount() + nextTrackCount > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `Creating these NLA lanes would exceed the ${ANIMATION_MAX_TRACKS}-track scene limit.` };
    }
    const previous = plans.map(plan => ({ target: plan.target, tracks: plan.currentTracks }));
    try {
      for (const plan of plans) {
        if (!this.setAnimationNLATracks(plan.target, plan.candidate.tracks)) throw new Error(`Could not commit NLA strip on “${plan.target.name || 'a target'}”.`);
      }
    } catch (error) {
      for (const state of previous) this.setAnimationNLATracks(state.target, state.tracks);
      return { changed: false, reason: error?.message || 'NLA strip creation was rolled back.' };
    }
    const endFrame = plans.reduce((max, plan) => Math.max(max, getAnimationNLAStripTimelineEndFrame(plan.candidate.strip) || start), start);
    if (endFrame > this.getAnimationSettings().endFrame) this.setAnimationSettings({ endFrame });
    return {
      changed: true, kind: action.kind, objects: plans.map(plan => plan.target), objectCount: plans.length,
      stripCount: plans.length, slotIndex: slot, startFrame: start, endFrame,
      strips: plans.map(plan => ({ object: plan.target, trackId: plan.candidate.track.id, strip: plan.candidate.strip }))
    };
  }

  updateAnimationNLAStrip(object, trackId, stripId, settings = {}) {
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const stripSettings = { ...settings };
    const trackMuted = stripSettings.trackMuted;
    delete stripSettings.trackMuted;
    const result = updateAnimationNLAStrip(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, stripId, stripSettings, slotCount);
    if (!result.changed) return result;
    const nextTracks = result.tracks.map(track => track.id === String(trackId) ? {
      ...track,
      ...(trackMuted === undefined ? {} : { muted: trackMuted === true })
    } : track);
    this.setAnimationNLATracks(object, nextTracks);
    return { changed: true, object, trackId: result.trackId, strip: result.strip, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  removeAnimationNLAStrip(object, trackId, stripId) {
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const previousTracks = this.getAnimationNLATracks(object);
    const previousTrack = previousTracks.find(track => track.id === String(trackId));
    const result = removeAnimationNLAStrip(previousTracks, this.getAnimationActions(), trackId, stripId, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    if (result.removedTrack && previousTrack?.kind === 'transform' && !this.getTransformKeyframes(object).length && previousTrack.baseTransform) {
      const base = previousTrack.baseTransform;
      object.position.fromArray(base.position);
      object.quaternion.fromArray(base.quaternion);
      object.scale.fromArray(base.scale);
      object.updateMatrix();
      object.updateMatrixWorld(true);
      if (this.cameras.includes(object)) this.cameraHelpers.get(object)?.update?.();
      else if (this.lights.includes(object)) this.syncLightTransform(object);
      this.scene.updateMatrixWorld(true);
    } else if (result.removedTrack && previousTrack?.kind === 'material' &&
      !this.getMaterialAnimationTracks(object).some(track => track.slotIndex === previousTrack.slotIndex) && previousTrack.baseMaterial) {
      applyMaterialSlotSettings(object.material, previousTrack.slotIndex, previousTrack.baseMaterial,
        readMaterialSlotSettings(object.material, previousTrack.slotIndex));
    }
    return { changed: true, object, removedTrack: result.removedTrack };
  }

  setAnimationNLATrackSettings(object, trackId, settings = {}) {
    const tracks = this.getAnimationNLATracks(object);
    const target = tracks.find(track => track.id === String(trackId));
    if (!target) return { changed: false, reason: 'Select an existing NLA track.' };
    const next = tracks.map(track => track.id === target.id ? {
      ...track,
      muted: settings.muted === undefined ? track.muted : settings.muted === true,
      name: settings.name === undefined ? track.name : String(settings.name).replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 64) || track.name
    } : track);
    this.setAnimationNLATracks(object, next);
    return { changed: true, object, track: this.getAnimationNLATracks(object).find(track => track.id === target.id) };
  }

  createAnimationNLAMetaStrip(object, trackId, settings = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before grouping NLA strips.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = createAnimationNLAMetaStrip(this.getAnimationNLATracks(object), trackId, settings, this.getAnimationActions(), slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, metaStrip: result.metaStrip, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  updateAnimationNLAMetaStrip(object, trackId, settings = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before editing an NLA Meta Strip.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = updateAnimationNLAMetaStrip(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, settings, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, metaStrip: result.metaStrip, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  ungroupAnimationNLAMetaStrip(object, trackId) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before ungrouping an NLA Meta Strip.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = ungroupAnimationNLAMetaStrip(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: String(trackId), stripCount: result.stripCount, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  createAnimationNLATransition(object, trackId, settings = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before creating an NLA transition.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    if (this.objects.includes(object) && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the mesh before editing its NLA transition.' };
    }
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = createAnimationNLATransition(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, settings, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, transition: result.transition, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  updateAnimationNLATransition(object, trackId, transitionId, settings = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before editing an NLA transition.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = updateAnimationNLATransition(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, transitionId, settings, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, transition: result.transition, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  removeAnimationNLATransition(object, trackId, transitionId) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before removing an NLA transition.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = removeAnimationNLATransition(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, transitionId, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, track: this.getAnimationNLATracks(object).find(track => track.id === String(trackId)) };
  }

  setAnimationNLAStripInfluenceKey(object, trackId, stripId, channel, frame, value, interpolation = 'linear') {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before keying NLA channel influence.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    if (this.objects.includes(object) && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the mesh before editing its NLA influence curve.' };
    }
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = setNlaStripInfluenceKey(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, stripId, channel, frame, value, interpolation, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, strip: result.strip, key: result.key, channel: result.channel, updatedKey: result.updatedKey };
  }

  setAnimationNLAStripInfluenceHandle(object, trackId, stripId, channel, frame, side, handle) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before editing NLA influence handles.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    if (this.objects.includes(object) && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the mesh before editing its NLA influence handles.' };
    }
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = setNlaStripInfluenceHandle(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, stripId, channel, frame, side, handle, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId, strip: result.strip, channel: result.channel, frame: result.frame, side: result.side, handle: result.handle };
  }

  setAnimationNLAStripInfluenceHandleMode(object, trackId, stripId, channel, frame, mode) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before changing NLA influence handle mode.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    if (this.objects.includes(object) && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the mesh before changing its NLA influence handles.' };
    }
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = setNlaStripInfluenceHandleMode(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, stripId, channel, frame, mode, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId, strip: result.strip, channel: result.channel, frame: result.frame, mode: result.mode };
  }

  removeAnimationNLAStripInfluenceKey(object, trackId, stripId, channel, frame) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before removing an NLA influence key.' };
    if (!this.getAnimationTargetKind(object)) return { changed: false, reason: 'Select a valid scene target with NLA data.' };
    const slotCount = this.objects.includes(object) ? materialTargets(object.material).length : 0;
    const result = removeNlaStripInfluenceKey(this.getAnimationNLATracks(object), this.getAnimationActions(), trackId, stripId, channel, frame, slotCount);
    if (!result.changed) return result;
    this.setAnimationNLATracks(object, result.tracks);
    return { changed: true, object, trackId: result.trackId, strip: result.strip, channel: result.channel, frame: result.frame };
  }

  evaluateNlaTransformTracks(tracks, baseTransform, frame) {
    let result = { position: baseTransform.position.slice(), quaternion: baseTransform.quaternion.slice(), scale: baseTransform.scale.slice() };
    const actions = this.getAnimationActions();
    const layers = tracks.filter(track => !track.muted);
    for (const track of layers) {
      const grouped = new Set(track.metaStrip?.stripIds || []);
      if (track.metaStrip?.muted) continue;
      const stripFrame = track.metaStrip ? getAnimationNLAMetaStripSourceFrame(frame, track) : frame;
      if (stripFrame === null) continue;
      const strips = new Map(track.strips.map(strip => [strip.id, strip]));
      const transitionByStrip = new Map();
      for (const transition of track.transitions || []) {
        transitionByStrip.set(transition.fromStripId, transition);
        transitionByStrip.set(transition.toStripId, transition);
      }
      const handledTransitions = new Set();
      const evaluateLayer = (strip, base) => {
        const action = actions.find(item => item.id === strip.actionId);
        const localFrame = getAnimationNLAStripActionFrame(stripFrame, strip);
        const influences = getAnimationNLAStripChannelInfluences(stripFrame, strip, 'transform');
        if (!action || localFrame === null || !Object.values(influences).some(value => value > 0)) return base;
        const sample = evaluateTransformKeyframes(action.keyframes, localFrame);
        const reference = evaluateTransformKeyframes(action.keyframes, strip.actionStartFrame);
        return sample && reference ? (blendAnimationNLATransform(base, sample, reference, influences, strip.blendMode) || base) : base;
      };
      for (const strip of track.strips) {
        const transition = transitionByStrip.get(strip.id);
        if (transition && !transition.muted && !strips.get(transition.fromStripId)?.muted && !strips.get(transition.toStripId)?.muted) {
          const progress = getAnimationNLATransitionProgress(stripFrame, transition);
          if (progress !== null) {
            if (handledTransitions.has(transition.id)) continue;
            handledTransitions.add(transition.id);
            const from = strips.get(transition.fromStripId);
            const to = strips.get(transition.toStripId);
            if (!from || !to) continue;
            const fromLayer = evaluateLayer(from, result);
            const toLayer = evaluateLayer(to, result);
            result = mixAnimationNLATransform(fromLayer, toLayer, progress) || result;
            continue;
          }
          if (strip.id === transition.toStripId && stripFrame < transition.startFrame) continue;
          if (strip.id === transition.fromStripId && stripFrame > transition.endFrame) continue;
        }
        result = evaluateLayer(strip, result) || result;
      }
    }
    return result;
  }

  evaluateNlaMaterialTracks(tracks, baseSettings, frame) {
    let result = { ...baseSettings };
    const actions = this.getAnimationActions();
    const layers = tracks.filter(track => !track.muted);
    for (const track of layers) {
      if (track.metaStrip?.muted) continue;
      const stripFrame = track.metaStrip ? getAnimationNLAMetaStripSourceFrame(frame, track) : frame;
      if (stripFrame === null) continue;
      const strips = new Map(track.strips.map(strip => [strip.id, strip]));
      const transitionByStrip = new Map();
      for (const transition of track.transitions || []) {
        transitionByStrip.set(transition.fromStripId, transition);
        transitionByStrip.set(transition.toStripId, transition);
      }
      const handledTransitions = new Set();
      const evaluateLayer = (strip, base) => {
        const action = actions.find(item => item.id === strip.actionId);
        const localFrame = getAnimationNLAStripActionFrame(stripFrame, strip);
        const influences = getAnimationNLAStripChannelInfluences(stripFrame, strip, 'material');
        if (!action || localFrame === null || !Object.values(influences).some(value => value > 0)) return base;
        const sample = evaluateMaterialKeyframes(action.keyframes, localFrame);
        const reference = evaluateMaterialKeyframes(action.keyframes, strip.actionStartFrame);
        return sample && reference ? (blendAnimationNLAMaterial(base, sample, reference, influences, strip.blendMode) || base) : base;
      };
      for (const strip of track.strips) {
        const transition = transitionByStrip.get(strip.id);
        if (transition && !transition.muted && !strips.get(transition.fromStripId)?.muted && !strips.get(transition.toStripId)?.muted) {
          const progress = getAnimationNLATransitionProgress(stripFrame, transition);
          if (progress !== null) {
            if (handledTransitions.has(transition.id)) continue;
            handledTransitions.add(transition.id);
            const from = strips.get(transition.fromStripId);
            const to = strips.get(transition.toStripId);
            if (!from || !to) continue;
            const fromLayer = evaluateLayer(from, result);
            const toLayer = evaluateLayer(to, result);
            result = mixAnimationNLAMaterial(fromLayer, toLayer, progress) || result;
            continue;
          }
          if (strip.id === transition.toStripId && stripFrame < transition.startFrame) continue;
          if (strip.id === transition.fromStripId && stripFrame > transition.endFrame) continue;
        }
        result = evaluateLayer(strip, result) || result;
      }
    }
    return result;
  }

  applyAnimationAction(actionId, { object = this.activeObject, objects = null, slotIndex = null } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before assigning an Animation Action.' };
    const action = this.getAnimationActions().find(item => item.id === String(actionId));
    if (!action) return { changed: false, reason: 'Select an existing Animation Action first.' };
    const targets = [...new Set((Array.isArray(objects) ? objects : [object]).filter(Boolean))];
    if (!targets.length) return { changed: false, reason: 'Select one or more compatible destination targets before assigning this Action.' };

    const keyframes = action.kind === 'transform'
      ? normalizeTransformKeyframes(action.keyframes)
      : normalizeMaterialKeyframes(action.keyframes);
    if (!keyframes.length || keyframes.length > ANIMATION_ACTION_LIMITS.keyframes) {
      return { changed: false, reason: 'This Action has no valid keyframes within the per-track limit.' };
    }
    const firstFrame = keyframes[0].frame;
    const lastFrame = keyframes.at(-1).frame;
    const slot = action.kind === 'material' ? Number(slotIndex) : null;
    if (action.kind === 'material' && (!Number.isInteger(slot) || slot < 0)) {
      return { changed: false, reason: 'Material Actions require a valid destination material slot.' };
    }

    // Preflight every destination before changing any target. Each target receives
    // its own normalized keyframe and playback records, never a shared mutable array.
    const plans = [];
    for (const target of targets) {
      const kind = this.getAnimationTargetKind(target);
      if (!kind) return { changed: false, reason: 'Every destination must be a mesh, scene camera or light in this scene.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(target) || target.userData?.selectionLocked === true)) {
        return { changed: false, reason: `Reveal and unlock “${target.name || 'the destination mesh'}” before assigning an Action.` };
      }
      if (action.kind === 'transform') {
        if (this.getTransformKeyframes(target).length) {
          return { changed: false, reason: `The destination already has transform keys (“${target.name || 'unnamed target'}”). Remove that track before assigning this Action; existing keys are never overwritten.` };
        }
      } else {
        if (kind !== 'mesh') return { changed: false, reason: 'Material Actions can only be assigned to mesh material slots.' };
        const capabilities = this.getMaterialCapabilities(target, slot);
        if (slot >= capabilities.slots || !capabilities?.color || !capabilities?.pbr) {
          return { changed: false, reason: `Material slot ${slot + 1} on “${target.name || 'a destination'}” must support Base Color, Roughness and Metalness.` };
        }
        if (this.getMaterialAnimationTracks(target).some(track => track.slotIndex === slot)) {
          return { changed: false, reason: `The destination material slot already has keys. Existing keys are never overwritten (slot ${slot + 1} on “${target.name || 'unnamed target'}”).` };
        }
      }
      plans.push({ object: target, kind, keyframes: action.kind === 'transform' ? normalizeTransformKeyframes(keyframes) : normalizeMaterialKeyframes(keyframes) });
    }
    if (this.getAnimationTrackCount() + plans.length > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `Assigning this Action would exceed the ${ANIMATION_MAX_TRACKS}-track scene limit.` };
    }

    const previous = plans.map(plan => ({
      object: plan.object,
      transformKeys: action.kind === 'transform' ? this.getTransformKeyframes(plan.object) : null,
      materialTracks: action.kind === 'material' ? this.getMaterialAnimationTracks(plan.object) : null,
      transformPlayback: action.kind === 'transform' ? this.getAnimationActionPlayback(plan.object) : null,
      materialPlayback: action.kind === 'material' ? this.getAnimationActionPlayback(plan.object, { slotIndex: slot }) : null
    }));
    try {
      for (const plan of plans) {
        if (action.kind === 'transform') {
          if (!this.setTransformKeyframes(plan.object, plan.keyframes) || !this.setAnimationActionPlayback(plan.object, {
            actionId: action.id, anchorFrame: firstFrame, enabled: true, speed: 1, offsetFrames: 0, loop: false
          })) throw new Error(`Could not assign Transform Action to “${plan.object.name || 'a target'}”.`);
        } else {
          const current = this.getMaterialAnimationTracks(plan.object);
          if (!this.setMaterialAnimationTracks(plan.object, [...current, { slotIndex: slot, keyframes: plan.keyframes }]) || !this.setAnimationActionPlayback(plan.object, {
            actionId: action.id, anchorFrame: firstFrame, enabled: true, speed: 1, offsetFrames: 0, loop: false
          }, { slotIndex: slot })) throw new Error(`Could not assign Material Action to “${plan.object.name || 'a target'}”.`);
        }
      }
    } catch (error) {
      for (const state of previous) {
        if (action.kind === 'transform') {
          this.setTransformKeyframes(state.object, state.transformKeys);
          if (state.transformPlayback) this.setAnimationActionPlayback(state.object, state.transformPlayback);
        } else {
          this.setMaterialAnimationTracks(state.object, state.materialTracks);
          if (state.materialPlayback) this.setAnimationActionPlayback(state.object, state.materialPlayback, { slotIndex: slot });
        }
      }
      return { changed: false, reason: error?.message || 'The Action assignment was rolled back.' };
    }

    if (lastFrame > this.getAnimationSettings().endFrame) this.setAnimationSettings({ endFrame: lastFrame });
    return {
      changed: true, kind: action.kind, object: plans[0].object, objects: plans.map(plan => plan.object),
      objectCount: plans.length, slotIndex: slot, keyCount: keyframes.length, firstFrame, lastFrame
    };
  }

  getAnimationActionPlayback(object, { slotIndex = null } = {}) {
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return null;
    if (slotIndex === null || slotIndex === undefined) {
      if (!this.getTransformKeyframes(object).length) return null;
      return normalizeAnimationActionPlayback(object.userData?.bl3ndTransformActionPlayback);
    }
    if (kind !== 'mesh') return null;
    const slot = Number(slotIndex);
    const tracks = this.getMaterialAnimationTracks(object);
    if (!Number.isInteger(slot) || !tracks.some(track => track.slotIndex === slot)) return null;
    const slotCount = materialTargets(object.material).length;
    const record = normalizeMaterialActionPlaybacks(object.userData?.bl3ndMaterialActionPlayback, slotCount, tracks.map(track => track.slotIndex))
      .find(item => item.slotIndex === slot);
    return record?.playback || null;
  }

  setAnimationActionPlayback(object, settings = {}, { slotIndex = null } = {}) {
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'Select a valid scene animation target.' };
    if (slotIndex === null || slotIndex === undefined) {
      if (!this.getTransformKeyframes(object).length) return { changed: false, reason: 'The selected target has no Transform track to control.' };
      const current = this.getAnimationActionPlayback(object);
      if (!current) return { changed: false, reason: 'The selected Transform track was not assigned from a reusable Action.' };
      const playback = normalizeAnimationActionPlayback({ ...current, ...settings, actionId: current.actionId, anchorFrame: current.anchorFrame });
      if (!playback) return { changed: false, reason: 'The Transform Action playback settings are invalid.' };
      object.userData.bl3ndTransformActionPlayback = playback;
      return { changed: true, playback };
    }
    if (kind !== 'mesh') return { changed: false, reason: 'Material Action playback requires a mesh target.' };
    const slot = Number(slotIndex);
    const current = this.getAnimationActionPlayback(object, { slotIndex: slot });
    if (!current) return { changed: false, reason: 'The selected material track was not assigned from a reusable Action.' };
    const playback = normalizeAnimationActionPlayback({ ...current, ...settings, actionId: current.actionId, anchorFrame: current.anchorFrame });
    if (!playback) return { changed: false, reason: 'The Material Action playback settings are invalid.' };
    const tracks = this.getMaterialAnimationTracks(object);
    const slots = normalizeMaterialActionPlaybacks(object.userData?.bl3ndMaterialActionPlayback, materialTargets(object.material).length, tracks.map(track => track.slotIndex));
    const next = slots.filter(item => item.slotIndex !== slot);
    next.push({ slotIndex: slot, playback });
    object.userData.bl3ndMaterialActionPlayback = normalizeMaterialActionPlaybacks(next, materialTargets(object.material).length, tracks.map(track => track.slotIndex));
    return { changed: true, playback };
  }

  getAnimationTargetKind(object) {
    if (this.objects.includes(object)) return 'mesh';
    if (this.cameras.includes(object)) return 'camera';
    if (this.lights.includes(object)) return 'light';
    return null;
  }

  getTransformKeyframes(object = this.activeObject) {
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return [];
    const property = kind === 'camera' ? 'bl3ndCameraTransformKeyframes'
      : kind === 'light' ? 'bl3ndLightTransformKeyframes' : 'bl3ndTransformKeyframes';
    return normalizeTransformKeyframes(object.userData?.[property]);
  }

  bakeSelectedAnimationToKeyframes(objectsInput = this.getSelectedAnimationTargets(), settingsInput = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before baking animation.' };
    const targets = [...new Set((Array.isArray(objectsInput) ? objectsInput : []).filter(Boolean))];
    if (!targets.length) return { changed: false, reason: 'Select one or more animated meshes, cameras or lights to bake.' };
    if (targets.length > ANIMATION_BAKE_LIMITS.maxTargets) {
      return { changed: false, reason: `Bake is limited to ${ANIMATION_BAKE_LIMITS.maxTargets} selected targets at a time.` };
    }
    const timeline = this.getAnimationSettings();
    const bakeSettings = {
      startFrame: settingsInput.startFrame ?? timeline.startFrame,
      endFrame: settingsInput.endFrame ?? timeline.endFrame,
      sampleStep: settingsInput.sampleStep ?? 4
    };
    const plans = [];
    const skipped = [];
    const actions = this.getAnimationActions();
    for (const object of targets) {
      const kind = this.getAnimationTargetKind(object);
      if (!kind) return { changed: false, reason: 'Every Bake target must be a scene mesh, camera or light.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
        return { changed: false, reason: `Reveal and unlock “${object.name || 'the mesh'}” before baking animation.` };
      }
      const source = this.getTransformKeyframes(object);
      const playback = source.length ? this.getAnimationActionPlayback(object) : null;
      const allNlaTracks = this.getAnimationNLATracks(object);
      const transformNlaTracks = allNlaTracks.filter(track => track.kind === 'transform');
      const bakeStart = Number(bakeSettings.startFrame);
      const bakeEnd = Number(bakeSettings.endFrame);
      const hasActiveNla = transformNlaTracks.some(track => !track.muted && track.strips.some(strip => {
        if (strip.muted || strip.influence <= 0) return false;
        const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
        if (grouped) {
          if (track.metaStrip.muted) return false;
          const stripEnd = getAnimationNLAStripTimelineEndFrame(strip);
          const mappedStart = getAnimationNLAMetaStripSceneFrame(strip.startFrame, track);
          const mappedEnd = getAnimationNLAMetaStripSceneFrame(stripEnd, track);
          return mappedStart !== null && mappedEnd !== null && Math.max(mappedStart, mappedEnd) >= bakeStart && Math.min(mappedStart, mappedEnd) <= bakeEnd;
        }
        return Number(strip.startFrame) <= bakeEnd && getAnimationNLAStripTimelineEndFrame(strip) >= bakeStart;
      }));
      const hasActivePlayback = playback?.enabled === true;
      if (!hasActiveNla && !hasActivePlayback) {
        skipped.push(`${object.name || kind}: no enabled Transform Action playback or active Transform NLA strip`);
        continue;
      }

      const sourceFrameSet = new Set();
      let tooManySourceFrames = false;
      const addSourceFrame = input => {
        const value = Number(input);
        if (!Number.isFinite(value)) return;
        const frame = Math.round(value);
        if (frame < bakeStart || frame > bakeEnd) return;
        sourceFrameSet.add(frame);
        if (sourceFrameSet.size > ANIMATION_BAKE_LIMITS.maxFramesPerTrack) tooManySourceFrames = true;
      };
      if (source.length) {
        if (playback?.enabled) {
          const first = source[0].frame;
          const last = source.at(-1).frame;
          const duration = last - first + 1;
          for (const key of source) {
            if (playback.loop && duration > 0) {
              const minCycle = Math.floor(((bakeStart - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) - 1;
              const maxCycle = Math.ceil(((bakeEnd - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) + 1;
              for (let cycle = minCycle; cycle <= maxCycle && cycle - minCycle < 1100 && !tooManySourceFrames; cycle++) {
                addSourceFrame(playback.anchorFrame + (key.frame + cycle * duration - first - playback.offsetFrames) / playback.speed);
              }
            } else addSourceFrame(playback.anchorFrame + (key.frame - first - playback.offsetFrames) / playback.speed);
            if (tooManySourceFrames) break;
          }
        } else for (const key of source) addSourceFrame(key.frame);
      }
      for (const track of transformNlaTracks) {
        if (tooManySourceFrames) break;
        if (track.muted) continue;
        const metaActive = Boolean(track.metaStrip && !track.metaStrip.muted);
        if (metaActive) {
          addSourceFrame(track.metaStrip.startFrame);
          addSourceFrame(getAnimationNLAMetaStripTimelineEndFrame(track));
        }
        for (const transition of track.transitions || []) {
          const groupedTransition = track.metaStrip?.stripIds?.includes(transition.fromStripId) === true &&
            track.metaStrip?.stripIds?.includes(transition.toStripId) === true;
          const addTransitionEvent = value => {
            const mapped = groupedTransition ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addSourceFrame(mapped);
          };
          addTransitionEvent(transition.startFrame);
          addTransitionEvent(transition.endFrame);
          addTransitionEvent((transition.startFrame + transition.endFrame) / 2);
        }
        for (const strip of track.strips) {
          if (strip.muted || strip.influence <= 0) continue;
          const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
          if (grouped && !metaActive) continue;
          const addStripSourceFrame = value => {
            const mapped = grouped ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addSourceFrame(mapped);
          };
          const action = actions.find(item => item.id === strip.actionId);
          if (!action?.keyframes?.length) continue;
          const stripStartFrame = Number(strip.startFrame);
          const stripEndFrame = getAnimationNLAStripTimelineEndFrame(strip);
          addStripSourceFrame(stripStartFrame);
          addStripSourceFrame(stripEndFrame);
          const stripDuration = Math.max(0, Number(stripEndFrame) - stripStartFrame);
          const blendInFrames = Math.min(stripDuration, Math.max(0, Number(strip.blendInFrames) || 0));
          const blendOutFrames = Math.min(stripDuration, Math.max(0, Number(strip.blendOutFrames) || 0));
          if (blendInFrames > 0) addStripSourceFrame(stripStartFrame + blendInFrames);
          if (blendOutFrames > 0) addStripSourceFrame(Number(stripEndFrame) - blendOutFrames);
          for (const keys of Object.values(strip.channelInfluenceCurves || {})) {
            for (const key of keys) addStripSourceFrame(key.frame);
          }
          const actionStart = Number(strip.actionStartFrame);
          const actionEnd = Number(strip.actionEndFrame);
          const span = Math.max(1, actionEnd - actionStart);
          const scale = Math.max(0.1, Number(strip.scale) || 1);
          const repeat = Math.max(1, Math.round(Number(strip.repeat) || 1));
          for (let cycle = 0; cycle < repeat && !tooManySourceFrames; cycle++) {
            addStripSourceFrame(Number(strip.startFrame) + cycle * span * scale);
            for (const key of action.keyframes) {
              const actionFrame = Number(key.frame);
              if (actionFrame < actionStart || actionFrame > actionEnd) continue;
              const offset = strip.reverse ? actionEnd - actionFrame : actionFrame - actionStart;
              addStripSourceFrame(Number(strip.startFrame) + (cycle * span + offset) * scale);
              if (tooManySourceFrames) break;
            }
          }
          if (tooManySourceFrames) break;
        }
      }
      if (tooManySourceFrames) {
        return { changed: false, reason: `${object.name || kind}: more than ${ANIMATION_BAKE_LIMITS.maxFramesPerTrack} authored source frames fall inside the bake range. Shorten the range or simplify the Action/NLA composition first.` };
      }
      const sourceFrames = [...sourceFrameSet];
      const schedule = buildAnimationBakeFrames(bakeSettings, sourceFrames);
      if (!schedule.ok) return { changed: false, reason: `${object.name || kind}: ${schedule.reason}` };
      const keptOutsideRange = playback?.enabled && playback.actionId ? [] : source.filter(key => key.frame < schedule.startFrame || key.frame > schedule.endFrame);
      if (keptOutsideRange.length + schedule.frames.length > ANIMATION_BAKE_LIMITS.maxFramesPerTrack) {
        return { changed: false, reason: `${object.name || kind}: preserving keys outside the bake range would exceed ${ANIMATION_BAKE_LIMITS.maxFramesPerTrack} Transform keys. Widen the range or remove old keys first.` };
      }
      const fallbackBase = transformNlaTracks.find(track => track.baseTransform)?.baseTransform || {
        position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray()
      };
      const samples = [];
      for (const frame of schedule.frames) {
        let base = null;
        if (source.length) {
          const localFrame = playback?.enabled ? getAnimationActionPlaybackFrame(frame, playback, source) : frame;
          if (localFrame !== null) base = evaluateTransformKeyframes(source, localFrame);
        }
        if (!base) base = fallbackBase;
        const evaluated = transformNlaTracks.length ? this.evaluateNlaTransformTracks(transformNlaTracks, base, frame) : base;
        if (!evaluated || ![...evaluated.position, ...evaluated.quaternion, ...evaluated.scale].every(Number.isFinite)) {
          return { changed: false, reason: `${object.name || kind}: a non-finite Transform sample prevented the bake.` };
        }
        samples.push({
          frame,
          position: evaluated.position.slice(), quaternion: evaluated.quaternion.slice(), scale: evaluated.scale.slice(),
          interpolation: 'LINEAR'
        });
      }
      plans.push({
        object, kind, source, playback, allNlaTracks, transformNlaTracks, schedule,
        keyframes: [...keptOutsideRange, ...samples].sort((a, b) => a.frame - b.frame),
      });
    }
    if (!plans.length) return { changed: false, reason: skipped[0] || 'No selected target has active Transform animation to bake.' };

    const previous = plans.map(plan => ({
      object: plan.object,
      keyframes: plan.source,
      nlaTracks: plan.allNlaTracks,
      playback: plan.playback
    }));
    try {
      for (const plan of plans) {
        plan.object.userData ||= {};
        if (!this.setTransformKeyframes(plan.object, plan.keyframes)) throw new Error(`Could not write baked keys for “${plan.object.name || 'a target'}”.`);
        this.setAnimationNLATracks(plan.object, plan.allNlaTracks.filter(track => track.kind !== 'transform'));
        delete plan.object.userData.bl3ndTransformActionPlayback;
      }
    } catch (error) {
      for (const state of previous) {
        this.setTransformKeyframes(state.object, state.keyframes);
        this.setAnimationNLATracks(state.object, state.nlaTracks);
        if (state.playback) state.object.userData.bl3ndTransformActionPlayback = state.playback;
      }
      return { changed: false, reason: error?.message || 'The animation bake was rolled back.' };
    }
    return {
      changed: true,
      objects: plans.map(plan => plan.object),
      objectCount: plans.length,
      keyCount: plans.reduce((sum, plan) => sum + plan.schedule.frames.length, 0),
      sampleStep: plans[0].schedule.sampleStep,
      startFrame: Math.min(...plans.map(plan => plan.schedule.startFrame)),
      endFrame: Math.max(...plans.map(plan => plan.schedule.endFrame)),
      thinnedCount: plans.filter(plan => plan.schedule.thinned).length,
      skipped
    };
  }

  bakeSelectedMaterialAnimationToKeyframes(objectsInput = this.getSelectedAnimationTargets(), slotIndexInput = 0, settingsInput = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before baking material animation.' };
    const targets = [...new Set((Array.isArray(objectsInput) ? objectsInput : []).filter(Boolean))];
    if (!targets.length) return { changed: false, reason: 'Select one or more animated mesh material slots to bake.' };
    if (targets.length > ANIMATION_BAKE_LIMITS.maxTargets) {
      return { changed: false, reason: `Material Bake is limited to ${ANIMATION_BAKE_LIMITS.maxTargets} selected meshes at a time.` };
    }
    const slotIndex = Number(slotIndexInput);
    if (!Number.isInteger(slotIndex) || slotIndex < 0) return { changed: false, reason: 'Choose a valid material slot before baking.' };
    const timeline = this.getAnimationSettings();
    const bakeSettings = {
      startFrame: settingsInput.startFrame ?? timeline.startFrame,
      endFrame: settingsInput.endFrame ?? timeline.endFrame,
      sampleStep: settingsInput.sampleStep ?? 4
    };
    const actions = this.getAnimationActions();
    const plans = [];
    const skipped = [];

    for (const mesh of targets) {
      if (!this.objects.includes(mesh)) return { changed: false, reason: 'Material Bake accepts editable scene meshes only.' };
      if (!isObjectHierarchyVisible(mesh) || mesh.userData?.selectionLocked === true) {
        return { changed: false, reason: `Reveal and unlock “${mesh.name || 'the mesh'}” before baking material animation.` };
      }
      const capabilities = this.getMaterialCapabilities(mesh, slotIndex);
      if (slotIndex >= capabilities.slots || !capabilities.color || !capabilities.pbr) {
        return { changed: false, reason: `Material slot ${slotIndex + 1} on “${mesh.name || 'a selected mesh'}” must support Base Color, Roughness, Metalness and Normal Detail Strength.` };
      }

      const sourceTrack = this.getMaterialAnimationTracks(mesh).find(track => track.slotIndex === slotIndex) || null;
      const source = sourceTrack?.keyframes || [];
      const playback = source.length ? this.getAnimationActionPlayback(mesh, { slotIndex }) : null;
      const allNlaTracks = this.getAnimationNLATracks(mesh);
      const materialNlaTracks = allNlaTracks.filter(track => track.kind === 'material' && track.slotIndex === slotIndex);
      const bakeStart = Number(bakeSettings.startFrame);
      const bakeEnd = Number(bakeSettings.endFrame);
      const hasActiveNla = materialNlaTracks.some(track => !track.muted && track.strips.some(strip => {
        if (strip.muted || strip.influence <= 0) return false;
        const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
        if (grouped) {
          if (track.metaStrip.muted) return false;
          const stripEnd = getAnimationNLAStripTimelineEndFrame(strip);
          const mappedStart = getAnimationNLAMetaStripSceneFrame(strip.startFrame, track);
          const mappedEnd = getAnimationNLAMetaStripSceneFrame(stripEnd, track);
          return mappedStart !== null && mappedEnd !== null && Math.max(mappedStart, mappedEnd) >= bakeStart && Math.min(mappedStart, mappedEnd) <= bakeEnd;
        }
        return Number(strip.startFrame) <= bakeEnd && getAnimationNLAStripTimelineEndFrame(strip) >= bakeStart;
      }));
      const hasActivePlayback = playback?.enabled === true;
      if (!hasActiveNla && !hasActivePlayback) {
        skipped.push(`${mesh.name || 'mesh'} slot ${slotIndex + 1}: no enabled Material Action playback or active Material NLA strip`);
        continue;
      }

      const sourceFrameSet = new Set();
      let tooManySourceFrames = false;
      const addSourceFrame = input => {
        const value = Number(input);
        if (!Number.isFinite(value)) return;
        const frame = Math.round(value);
        if (frame < bakeStart || frame > bakeEnd) return;
        sourceFrameSet.add(frame);
        if (sourceFrameSet.size > ANIMATION_BAKE_LIMITS.maxFramesPerTrack) tooManySourceFrames = true;
      };
      if (source.length) {
        if (playback?.enabled) {
          const first = source[0].frame;
          const last = source.at(-1).frame;
          const duration = last - first + 1;
          for (const key of source) {
            if (playback.loop && duration > 0) {
              const minCycle = Math.floor(((bakeStart - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) - 1;
              const maxCycle = Math.ceil(((bakeEnd - playback.anchorFrame) * playback.speed + playback.offsetFrames + first - key.frame) / duration) + 1;
              for (let cycle = minCycle; cycle <= maxCycle && cycle - minCycle < 1100 && !tooManySourceFrames; cycle++) {
                addSourceFrame(playback.anchorFrame + (key.frame + cycle * duration - first - playback.offsetFrames) / playback.speed);
              }
            } else addSourceFrame(playback.anchorFrame + (key.frame - first - playback.offsetFrames) / playback.speed);
            if (tooManySourceFrames) break;
          }
        } else for (const key of source) addSourceFrame(key.frame);
      }
      for (const track of materialNlaTracks) {
        if (tooManySourceFrames) break;
        if (track.muted) continue;
        const metaActive = Boolean(track.metaStrip && !track.metaStrip.muted);
        if (metaActive) {
          addSourceFrame(track.metaStrip.startFrame);
          addSourceFrame(getAnimationNLAMetaStripTimelineEndFrame(track));
        }
        for (const transition of track.transitions || []) {
          const groupedTransition = track.metaStrip?.stripIds?.includes(transition.fromStripId) === true &&
            track.metaStrip?.stripIds?.includes(transition.toStripId) === true;
          const addTransitionEvent = value => {
            const mapped = groupedTransition ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addSourceFrame(mapped);
          };
          addTransitionEvent(transition.startFrame);
          addTransitionEvent(transition.endFrame);
          addTransitionEvent((transition.startFrame + transition.endFrame) / 2);
        }
        for (const strip of track.strips) {
          if (strip.muted || strip.influence <= 0) continue;
          const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
          if (grouped && !metaActive) continue;
          const addStripSourceFrame = value => {
            const mapped = grouped ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addSourceFrame(mapped);
          };
          const action = actions.find(item => item.id === strip.actionId);
          if (!action?.keyframes?.length) continue;
          const stripStartFrame = Number(strip.startFrame);
          const stripEndFrame = getAnimationNLAStripTimelineEndFrame(strip);
          addStripSourceFrame(stripStartFrame);
          addStripSourceFrame(stripEndFrame);
          const stripDuration = Math.max(0, Number(stripEndFrame) - stripStartFrame);
          const blendInFrames = Math.min(stripDuration, Math.max(0, Number(strip.blendInFrames) || 0));
          const blendOutFrames = Math.min(stripDuration, Math.max(0, Number(strip.blendOutFrames) || 0));
          if (blendInFrames > 0) addStripSourceFrame(stripStartFrame + blendInFrames);
          if (blendOutFrames > 0) addStripSourceFrame(Number(stripEndFrame) - blendOutFrames);
          for (const keys of Object.values(strip.channelInfluenceCurves || {})) {
            for (const key of keys) addStripSourceFrame(key.frame);
          }
          const actionStart = Number(strip.actionStartFrame);
          const actionEnd = Number(strip.actionEndFrame);
          const span = Math.max(1, actionEnd - actionStart);
          const scale = Math.max(0.1, Number(strip.scale) || 1);
          const repeat = Math.max(1, Math.round(Number(strip.repeat) || 1));
          for (let cycle = 0; cycle < repeat && !tooManySourceFrames; cycle++) {
            addStripSourceFrame(Number(strip.startFrame) + cycle * span * scale);
            for (const key of action.keyframes) {
              const actionFrame = Number(key.frame);
              if (actionFrame < actionStart || actionFrame > actionEnd) continue;
              const offset = strip.reverse ? actionEnd - actionFrame : actionFrame - actionStart;
              addStripSourceFrame(Number(strip.startFrame) + (cycle * span + offset) * scale);
              if (tooManySourceFrames) break;
            }
          }
          if (tooManySourceFrames) break;
        }
      }
      if (tooManySourceFrames) {
        return { changed: false, reason: `${mesh.name || 'mesh'} slot ${slotIndex + 1}: more than ${ANIMATION_BAKE_LIMITS.maxFramesPerTrack} authored source frames fall inside the bake range. Shorten the range or simplify the Action/NLA composition first.` };
      }

      const schedule = buildAnimationBakeFrames(bakeSettings, [...sourceFrameSet]);
      if (!schedule.ok) return { changed: false, reason: `${mesh.name || 'mesh'} slot ${slotIndex + 1}: ${schedule.reason}` };
      const keptOutsideRange = playback?.enabled && playback.actionId ? [] : source.filter(key => key.frame < schedule.startFrame || key.frame > schedule.endFrame);
      if (keptOutsideRange.length + schedule.frames.length > ANIMATION_BAKE_LIMITS.maxFramesPerTrack) {
        return { changed: false, reason: `${mesh.name || 'mesh'} slot ${slotIndex + 1}: preserving keys outside the bake range would exceed ${ANIMATION_BAKE_LIMITS.maxFramesPerTrack} Material keys. Widen the range or remove old keys first.` };
      }

      const fallbackBase = materialNlaTracks.find(track => track.baseMaterial)?.baseMaterial ||
        readMaterialSlotSettings(mesh.material, slotIndex);
      const samples = [];
      for (const frame of schedule.frames) {
        let base = null;
        if (source.length) {
          const localFrame = playback ? getAnimationActionPlaybackFrame(frame, playback, source) : frame;
          if (localFrame !== null) base = evaluateMaterialKeyframes(source, localFrame);
        }
        if (!base) base = fallbackBase;
        const evaluated = materialNlaTracks.length ? this.evaluateNlaMaterialTracks(materialNlaTracks, base, frame) : base;
        if (!evaluated || ![evaluated.color, evaluated.roughness, evaluated.metalness, evaluated.detailStrength].every(Number.isFinite)) {
          return { changed: false, reason: `${mesh.name || 'mesh'} slot ${slotIndex + 1}: a non-finite Material sample prevented the bake.` };
        }
        samples.push({
          frame,
          color: Math.max(0, Math.min(0xffffff, Math.round(evaluated.color))),
          roughness: Math.max(0, Math.min(1, evaluated.roughness)),
          metalness: Math.max(0, Math.min(1, evaluated.metalness)),
          detailStrength: Math.max(0, Math.min(2, evaluated.detailStrength)),
          interpolation: 'LINEAR'
        });
      }
      plans.push({
        mesh, source, playback, allNlaTracks, materialNlaTracks, schedule,
        tracks: this.getMaterialAnimationTracks(mesh),
        keyframes: [...keptOutsideRange, ...samples].sort((a, b) => a.frame - b.frame)
      });
    }
    if (!plans.length) return { changed: false, reason: skipped[0] || 'No selected material slot has active Action playback or an active Material NLA strip.' };

    const previous = plans.map(plan => ({
      mesh: plan.mesh,
      tracks: plan.tracks,
      nlaTracks: plan.allNlaTracks,
      actionPlayback: plan.mesh.userData?.bl3ndMaterialActionPlayback
        ? structuredClone(plan.mesh.userData.bl3ndMaterialActionPlayback) : null
    }));
    try {
      for (const plan of plans) {
        const nextTracks = plan.tracks.filter(track => track.slotIndex !== slotIndex);
        nextTracks.push({ slotIndex, keyframes: plan.keyframes });
        if (!this.setMaterialAnimationTracks(plan.mesh, nextTracks)) {
          throw new Error(`Could not write baked Material keys for “${plan.mesh.name || 'a mesh'}” slot ${slotIndex + 1}.`);
        }
        if (!this.setAnimationNLATracks(plan.mesh, plan.allNlaTracks.filter(track => !(track.kind === 'material' && track.slotIndex === slotIndex)))) throw new Error(`Could not remove baked Material NLA lanes from “${plan.mesh.name || 'a mesh'}”.`);
        const remainingPlaybacks = normalizeMaterialActionPlaybacks(
          plan.mesh.userData?.bl3ndMaterialActionPlayback,
          materialTargets(plan.mesh.material).length,
          this.getMaterialAnimationTracks(plan.mesh).map(track => track.slotIndex)
        ).filter(item => item.slotIndex !== slotIndex);
        if (remainingPlaybacks.length) plan.mesh.userData.bl3ndMaterialActionPlayback = remainingPlaybacks;
        else delete plan.mesh.userData.bl3ndMaterialActionPlayback;
      }
    } catch (error) {
      for (const state of previous) {
        this.setMaterialAnimationTracks(state.mesh, state.tracks);
        this.setAnimationNLATracks(state.mesh, state.nlaTracks);
        if (state.actionPlayback) state.mesh.userData.bl3ndMaterialActionPlayback = state.actionPlayback;
        else delete state.mesh.userData.bl3ndMaterialActionPlayback;
      }
      return { changed: false, reason: error?.message || 'The Material animation bake was rolled back.' };
    }
    return {
      changed: true,
      objects: plans.map(plan => plan.mesh),
      objectCount: plans.length,
      slotIndex,
      keyCount: plans.reduce((sum, plan) => sum + plan.schedule.frames.length, 0),
      sampleStep: plans[0].schedule.sampleStep,
      startFrame: Math.min(...plans.map(plan => plan.schedule.startFrame)),
      endFrame: Math.max(...plans.map(plan => plan.schedule.endFrame)),
      thinnedCount: plans.filter(plan => plan.schedule.thinned).length,
      skipped
    };
  }

  getAnimationMotionPathSamples(object, settingsInput = {}) {
    if (this.mode !== 'object') return { ok: false, reason: 'Switch to Object Mode before calculating Motion Paths.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { ok: false, reason: 'Select a mesh, scene camera or light in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { ok: false, reason: 'Reveal and unlock the selected mesh before calculating its Motion Path.' };
    }
    const settings = normalizeAnimationMotionPathSettings({ ...this.getAnimationSettings(), ...settingsInput });
    if (settings.endFrame <= settings.startFrame) return { ok: false, reason: 'Choose a frame range containing at least two frames.' };
    const ancestors = [];
    let parent = object.parent;
    while (parent && parent !== this.scene && ancestors.length < 32) { ancestors.push(parent); parent = parent.parent; }
    if (parent && parent !== this.scene) return { ok: false, reason: 'The selected target is nested too deeply to sample a safe Motion Path.' };
    const chain = [...ancestors].reverse();
    const animatedObjects = [...chain, object];
    const transformTracks = new Map();
    const keyframeFrameSet = new Set();
    const addKeyframeFrame = frame => {
      const value = Number(frame);
      if (Number.isFinite(value) && keyframeFrameSet.size < 4096) keyframeFrameSet.add(Math.round(value));
    };
    let hasTransformAnimation = false;
    for (const item of animatedObjects) {
      const targetKind = this.getAnimationTargetKind(item);
      const keyframes = targetKind ? this.getTransformKeyframes(item) : [];
      const nlaTracks = targetKind ? this.getAnimationNLATracks(item).filter(track => track.kind === 'transform') : [];
      const hasAnimation = keyframes.length > 0 || nlaTracks.some(track => track.strips.length > 0);
      if (hasAnimation) hasTransformAnimation = true;
      transformTracks.set(item, { keyframes, nlaTracks, playback: keyframes.length ? this.getAnimationActionPlayback(item) : null });
      for (const key of keyframes) addKeyframeFrame(key.frame);
      for (const track of nlaTracks) {
        if (track.metaStrip && !track.metaStrip.muted) {
          addKeyframeFrame(track.metaStrip.startFrame);
          addKeyframeFrame(getAnimationNLAMetaStripTimelineEndFrame(track));
        }
        for (const transition of track.transitions || []) {
          const groupedTransition = track.metaStrip?.stripIds?.includes(transition.fromStripId) === true &&
            track.metaStrip?.stripIds?.includes(transition.toStripId) === true;
          const addTransitionEvent = value => {
            const mapped = groupedTransition ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addKeyframeFrame(mapped);
          };
          addTransitionEvent(transition.startFrame);
          addTransitionEvent(transition.endFrame);
          addTransitionEvent((transition.startFrame + transition.endFrame) / 2);
        }
        for (const strip of track.strips) {
          const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
          if (grouped && track.metaStrip.muted) continue;
          const addStripKeyframe = value => {
            const mapped = grouped ? getAnimationNLAMetaStripSceneFrame(value, track) : value;
            if (mapped !== null && mapped !== undefined) addKeyframeFrame(mapped);
          };
          const action = this.getAnimationActions().find(record => record.id === strip.actionId);
          if (!action?.keyframes?.length) continue;
          addStripKeyframe(strip.startFrame);
          addStripKeyframe(getAnimationNLAStripTimelineEndFrame(strip));
          for (const keys of Object.values(strip.channelInfluenceCurves || {})) {
            for (const key of keys) addStripKeyframe(key.frame);
          }
          const sourceStart = Number(strip.actionStartFrame);
          const span = Math.max(1, Number(strip.actionEndFrame) - sourceStart);
          const repeat = Math.max(1, Math.round(Number(strip.repeat) || 1));
          const scale = Math.max(0.1, Number(strip.scale) || 1);
          for (let cycle = 0; cycle < repeat; cycle++) {
            for (const key of action.keyframes) {
              const actionFrame = Number(key.frame);
              if (actionFrame < sourceStart || actionFrame > Number(strip.actionEndFrame)) continue;
              const offset = strip.reverse ? Number(strip.actionEndFrame) - actionFrame : actionFrame - sourceStart;
              const sourceFrame = Number(strip.startFrame) + (cycle * span + offset) * scale;
              const sceneFrame = grouped ? getAnimationNLAMetaStripSceneFrame(sourceFrame, track) : sourceFrame;
              if (sceneFrame !== null && sceneFrame >= settings.startFrame && sceneFrame <= settings.endFrame) addKeyframeFrame(sceneFrame);
            }
          }
        }
      }
    }
    if (!hasTransformAnimation) return { ok: false, reason: 'The selected target and its parents have no keyed Transform or Transform NLA animation.' };
    this.scene.updateMatrixWorld(true);
    const readTransformAt = (item, frame) => {
      const record = transformTracks.get(item);
      let base = null;
      if (record?.keyframes.length) {
        const localFrame = record.playback?.enabled ? getAnimationActionPlaybackFrame(frame, record.playback, record.keyframes) : frame;
        if (localFrame !== null) base = evaluateTransformKeyframes(record.keyframes, localFrame);
      }
      if (!base && record?.nlaTracks.length) {
        const storedBase = record.nlaTracks.find(track => track.baseTransform)?.baseTransform;
        base = storedBase || { position: item.position.toArray(), quaternion: item.quaternion.toArray(), scale: item.scale.toArray() };
      }
      if (!base) base = { position: item.position.toArray(), quaternion: item.quaternion.toArray(), scale: item.scale.toArray() };
      return record?.nlaTracks.length ? this.evaluateNlaTransformTracks(record.nlaTracks, base, frame) : base;
    };
    return buildAnimationMotionPathSamples(settings, frame => {
      const parentWorld = new THREE.Matrix4();
      for (const ancestor of chain) {
        const transform = readTransformAt(ancestor, frame);
        const local = new THREE.Matrix4().compose(
          new THREE.Vector3(...transform.position),
          new THREE.Quaternion(...transform.quaternion),
          new THREE.Vector3(...transform.scale)
        );
        parentWorld.multiply(local);
      }
      const targetTransform = readTransformAt(object, frame);
      const point = new THREE.Vector3(...targetTransform.position).applyMatrix4(parentWorld);
      return point.toArray();
    }, [...keyframeFrameSet]);
  }

  setTransformKeyframes(object, keyframes) {
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return false;
    const property = kind === 'camera' ? 'bl3ndCameraTransformKeyframes'
      : kind === 'light' ? 'bl3ndLightTransformKeyframes' : 'bl3ndTransformKeyframes';
    const normalized = normalizeTransformKeyframes(keyframes);
    object.userData ||= {};
    if (normalized.length) object.userData[property] = normalized;
    else {
      delete object.userData[property];
      delete object.userData.bl3ndTransformActionPlayback;
    }
    return true;
  }

  getMaterialAnimationTracks(mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh)) return [];
    return normalizeMaterialAnimationTracks(mesh.userData?.bl3ndMaterialAnimationTracks, materialTargets(mesh.material).length);
  }

  setMaterialAnimationTracks(mesh, tracks) {
    if (!mesh || !this.objects.includes(mesh)) return false;
    const normalized = normalizeMaterialAnimationTracks(tracks, materialTargets(mesh.material).length);
    mesh.userData ||= {};
    if (normalized.length) mesh.userData.bl3ndMaterialAnimationTracks = normalized;
    else delete mesh.userData.bl3ndMaterialAnimationTracks;
    const playbacks = normalizeMaterialActionPlaybacks(mesh.userData.bl3ndMaterialActionPlayback, materialTargets(mesh.material).length, normalized.map(track => track.slotIndex));
    if (playbacks.length) mesh.userData.bl3ndMaterialActionPlayback = playbacks;
    else delete mesh.userData.bl3ndMaterialActionPlayback;
    return true;
  }

  setMaterialKeyframeForObject(mesh, frame, slotIndex = 0, options = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before keyframing a material slot.' };
    if (!mesh || !this.objects.includes(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData?.selectionLocked === true) {
      return { changed: false, reason: 'Select an editable, visible and unlocked mesh before keyframing its material.' };
    }
    const capabilities = this.getMaterialCapabilities(mesh, slotIndex);
    if (!capabilities.color || !capabilities.pbr) {
      return { changed: false, reason: 'The selected material slot must support Base Color, Roughness and Metalness keyframes.' };
    }
    const current = this.getMaterialAnimationTracks(mesh);
    if (options.autoKey === true && this.hasActiveAnimationNLAStripAtFrame(mesh, { kind: 'material', slotIndex, frame })) {
      return { changed: false, reason: `An active Material NLA strip controls slot ${Number(slotIndex) + 1} at frame ${Math.round(Number(frame))}; edit the strip Action instead.` };
    }
    const settings = this.getMaterialSettings(mesh, slotIndex);
    const currentTrack = current.find(track => track.slotIndex === Number(slotIndex));
    const playback = currentTrack ? this.getAnimationActionPlayback(mesh, { slotIndex }) : null;
    const localFrame = playback?.enabled ? getAnimationActionPlaybackFrame(frame, playback, currentTrack.keyframes) : null;
    const insertFrame = localFrame === null ? frame : localFrame;
    const result = insertMaterialKeyframe(current, slotIndex, insertFrame, settings);
    if (!result.ok) return { changed: false, reason: result.reason };
    const addedTrack = !current.some(track => track.slotIndex === Number(slotIndex));
    if (addedTrack && this.getAnimationTrackCount() + 1 > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `A scene can contain at most ${ANIMATION_MAX_TRACKS} animation tracks across transforms and material slots.` };
    }
    this.setMaterialAnimationTracks(mesh, result.tracks);
    return { changed: true, frame: Math.round(Number(frame)), storedFrame: result.keyframe.frame,
      slotIndex: result.slotIndex, updated: result.updated, mesh, trackCount: result.tracks.length };
  }

  setSelectedMaterialKeyframe(frame, slotIndex = 0, options = {}) {
    if (this.mode !== 'object' || this.activeSelectionKind !== 'mesh') {
      return { changed: false, reason: 'Select a mesh in Object Mode before keyframing a material slot.' };
    }
    return this.setMaterialKeyframeForObject(this.activeObject, frame, slotIndex, options);
  }

  setSelectedMaterialKeyframeInterpolation(frame, slotIndex = 0, interpolation = 'LINEAR') {
    if (this.mode !== 'object' || this.activeSelectionKind !== 'mesh' || !this.activeObject || !this.objects.includes(this.activeObject)) {
      return { changed: false, reason: 'Select a mesh in Object Mode before changing material key interpolation.' };
    }
    const mesh = this.activeObject;
    const result = setMaterialKeyframeInterpolation(this.getMaterialAnimationTracks(mesh), slotIndex, frame, interpolation);
    if (!result.changed) return { changed: false, reason: 'Select an existing material key at the current frame before changing its outgoing interpolation.' };
    this.setMaterialAnimationTracks(mesh, result.tracks);
    return { changed: true, frame: result.frame, slotIndex: result.slotIndex, interpolation: result.interpolation, mesh };
  }

  removeSelectedMaterialKeyframe(frame, slotIndex = 0) {
    if (this.mode !== 'object' || this.activeSelectionKind !== 'mesh' || !this.activeObject || !this.objects.includes(this.activeObject)) {
      return { changed: false, reason: 'Select a mesh in Object Mode before removing a material keyframe.' };
    }
    const mesh = this.activeObject;
    const result = removeMaterialKeyframe(this.getMaterialAnimationTracks(mesh), slotIndex, frame);
    if (!result.changed) return { changed: false, reason: 'No material keyframe exists for this slot at the current frame.' };
    this.setMaterialAnimationTracks(mesh, result.tracks);
    return { changed: true, frame: result.frame, slotIndex: result.slotIndex, mesh };
  }

  hasSelectedMaterialKeyframe(frame, slotIndex = 0) {
    return Boolean(this.activeSelectionKind === 'mesh' && this.activeObject &&
      getMaterialKeyframeAt(this.getMaterialAnimationTracks(this.activeObject), slotIndex, frame));
  }

  getMaterialAnimationTrackCount() {
    return this.objects.reduce((count, mesh) => count + this.getMaterialAnimationTracks(mesh).length, 0);
  }

  getAnimationTrackCount() {
    const targets = [...this.objects, ...this.cameras, ...this.lights];
    const transformTracks = targets.reduce((count, object) => count + (this.getTransformKeyframes(object).length ? 1 : 0), 0);
    const nlaTracks = targets.reduce((count, object) => count + this.getAnimationNLATracks(object).length, 0);
    return transformTracks + this.getMaterialAnimationTrackCount() + nlaTracks + this.getArmatureBoneAnimationTrackCount();
  }

  hasAnyAnimationTracks() {
    return this.getAnimationTrackCount() > 0 || this.getAnimationNLAStripCount() > 0;
  }

  getSelectedAnimationTargets() {
    // Scene cameras and lights have their own single-item selection state.
    // Never key an unrelated mesh selection while either is active.
    if (this.activeSelectionKind === 'camera') return this.activeCamera && this.cameras.includes(this.activeCamera) ? [this.activeCamera] : [];
    if (this.activeSelectionKind === 'light') return this.activeLight && this.lights.includes(this.activeLight) ? [this.activeLight] : [];
    if (this.activeSelectionKind && this.activeSelectionKind !== 'mesh') return [];
    const selected = this.getSelectedObjects().filter(object =>
      this.objects.includes(object) && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true
    );
    if (selected.length) return selected;
    return this.activeObject && this.objects.includes(this.activeObject) &&
      isObjectHierarchyVisible(this.activeObject) && this.activeObject.userData?.selectionLocked !== true
      ? [this.activeObject] : [];
  }

  hasActiveAnimationNLAStripAtFrame(object, { kind = 'transform', slotIndex = null, frame = 1 } = {}) {
    const value = Number(frame);
    if (!Number.isFinite(value) || !this.getAnimationTargetKind(object)) return false;
    return this.getAnimationNLATracks(object).some(track =>
      track.kind === kind && (kind !== 'material' || track.slotIndex === Number(slotIndex)) &&
      !track.muted && track.strips.some(strip => {
        if (strip.muted || strip.influence <= 0) return false;
        const grouped = track.metaStrip?.stripIds?.includes(strip.id) === true;
        if (grouped && track.metaStrip.muted) return false;
        const stripFrame = grouped ? getAnimationNLAMetaStripSourceFrame(value, track) : value;
        return stripFrame !== null && getAnimationNLAStripActionFrame(stripFrame, strip) !== null && getAnimationNLAStripInfluence(stripFrame, strip) > 0;
      })
    );
  }

  prepareTransformKeyframePlan(object, frame, { autoKey = false } = {}) {
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { ok: false, reason: 'Select a mesh, scene camera or light before keyframing its transform.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { ok: false, reason: `Reveal and unlock “${object.name || 'the mesh'}” before keyframing its transform.` };
    }
    if (autoKey && this.hasActiveAnimationNLAStripAtFrame(object, { kind: 'transform', frame })) {
      return { ok: false, reason: `An active Transform NLA strip controls “${object.name || 'this target'}” at frame ${Math.round(Number(frame))}; edit the strip Action instead.` };
    }
    const source = this.getTransformKeyframes(object);
    const playback = source.length ? this.getAnimationActionPlayback(object) : null;
    const localFrame = playback?.enabled ? getAnimationActionPlaybackFrame(frame, playback, source) : null;
    const insertFrame = localFrame === null ? frame : localFrame;
    const result = insertTransformKeyframe(source, insertFrame, {
      position: object.position.toArray(),
      quaternion: object.quaternion.toArray(),
      scale: object.scale.toArray()
    });
    if (!result.ok) return { ok: false, reason: `${object.name || 'Scene object'}: ${result.reason}` };
    return { ok: true, object, source, keyframes: result.keyframes, updated: result.updated, storedFrame: result.keyframe.frame };
  }

  setTransformKeyframeForObject(object, frame, options = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before inserting transform keyframes.' };
    const plan = this.prepareTransformKeyframePlan(object, frame, options);
    if (!plan.ok) return { changed: false, reason: plan.reason };
    if (!plan.source.length && this.getAnimationTrackCount() + 1 > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `A scene can contain at most ${ANIMATION_MAX_TRACKS} animated scene-object tracks.` };
    }
    this.setTransformKeyframes(object, plan.keyframes);
    return { changed: true, frame: Math.round(Number(frame)), storedFrame: plan.storedFrame, objectCount: 1, updatedCount: plan.updated ? 1 : 0 };
  }

  setSelectedTransformKeyframe(frame, options = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before inserting transform keyframes.' };
    const targets = this.getSelectedAnimationTargets();
    if (!targets.length) return { changed: false, reason: 'Select one or more mesh objects, a scene camera or a light to keyframe.' };
    const plans = [];
    let animatedTrackCount = this.getAnimationTrackCount();
    for (const object of targets) {
      const plan = this.prepareTransformKeyframePlan(object, frame, options);
      if (!plan.ok) return { changed: false, reason: plan.reason };
      if (!plan.source.length && plan.keyframes.length) animatedTrackCount++;
      plans.push(plan);
    }
    if (animatedTrackCount > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `A scene can contain at most ${ANIMATION_MAX_TRACKS} animated scene-object tracks.` };
    }
    for (const plan of plans) this.setTransformKeyframes(plan.object, plan.keyframes);
    return { changed: true, frame: Math.round(Number(frame)), objectCount: plans.length,
      updatedCount: plans.filter(plan => plan.updated).length, storedFrames: plans.map(plan => plan.storedFrame) };
  }

  setSelectedTransformKeyframeInterpolation(frame, interpolation = 'LINEAR') {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before changing transform key interpolation.' };
    const targets = this.getSelectedAnimationTargets();
    const plans = targets.map(object => ({ object, result: setTransformKeyframeInterpolation(this.getTransformKeyframes(object), frame, interpolation) }))
      .filter(plan => plan.result.changed);
    if (!plans.length) return { changed: false, reason: 'Select an existing transform key at the current frame before changing its outgoing interpolation.' };
    for (const plan of plans) this.setTransformKeyframes(plan.object, plan.result.keyframes);
    return { changed: true, frame: Math.round(Number(frame)), interpolation: plans[0].result.interpolation, objectCount: plans.length };
  }

  removeSelectedTransformKeyframe(frame) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before removing transform keyframes.' };
    const targets = this.getSelectedAnimationTargets();
    const plans = targets.map(object => ({ object, result: removeTransformKeyframe(this.getTransformKeyframes(object), frame) }))
      .filter(plan => plan.result.changed);
    if (!plans.length) return { changed: false, reason: 'No keyframe exists at the current frame for the selected scene objects.' };
    for (const plan of plans) this.setTransformKeyframes(plan.object, plan.result.keyframes);
    return { changed: true, frame: Math.round(Number(frame)), objectCount: plans.length };
  }

  moveAnimationKeyframe(object, sourceFrame, destinationFrame) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before retiming animation keys.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before retiming its keys.' };
    }
    const result = moveTransformKeyframe(this.getTransformKeyframes(object), sourceFrame, destinationFrame);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, sourceFrame: result.sourceFrame, frame: result.frame };
  }

  moveMaterialAnimationKeyframe(mesh, slotIndex, sourceFrame, destinationFrame) {
    if (this.mode !== 'object' || !mesh || !this.objects.includes(mesh) || !isObjectHierarchyVisible(mesh) || mesh.userData?.selectionLocked === true) {
      return { changed: false, reason: 'Select a visible, unlocked mesh in Object Mode before retiming material keys.' };
    }
    const result = moveMaterialKeyframe(this.getMaterialAnimationTracks(mesh), slotIndex, sourceFrame, destinationFrame);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setMaterialAnimationTracks(mesh, result.tracks);
    return { changed: true, kind: 'material', object: mesh, slotIndex: result.slotIndex, sourceFrame: result.sourceFrame, frame: result.frame };
  }

  moveAnimationGraphKeys(object, { slotIndex = null, frames = [], deltaFrames = 0 } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before moving animation graph keys.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before moving its keys.' };
    }
    const bounds = { minFrame: 1, maxFrame: 1000 };
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material animation keys belong to mesh material slots.' };
      const tracks = this.getMaterialAnimationTracks(object);
      const track = tracks.find(item => item.slotIndex === Number(slotIndex));
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      const result = buildAnimationGraphKeyframesMove(track.keyframes, frames, deltaFrames, bounds);
      if (!result.ok) return { changed: false, reason: result.reason };
      this.setMaterialAnimationTracks(object, tracks.map(item => item.slotIndex === Number(slotIndex)
        ? { ...item, keyframes: result.keyframes } : item));
      return { changed: true, kind: 'material', object, slotIndex: Number(slotIndex), ...result };
    }
    const result = buildAnimationGraphKeyframesMove(this.getTransformKeyframes(object), frames, deltaFrames, bounds);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, slotIndex: null, ...result };
  }

  moveAnimationGraphKeyGroups(groups = [], deltaFrames = 0) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before moving graph keys across tracks.' };
    if (!Array.isArray(groups) || !groups.length) return { changed: false, reason: 'Select graph keys across one or more tracks before moving them.' };
    const prepared = [];
    const seenTracks = new Set();
    let family = null;
    for (const group of groups) {
      const object = group?.object;
      const slotIndex = group?.slotIndex === null || group?.slotIndex === undefined ? null : Number(group.slotIndex);
      const kind = this.getAnimationTargetKind(object);
      if (!kind) return { changed: false, reason: 'A selected animation target is no longer in this scene.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
        return { changed: false, reason: 'Reveal and unlock every selected mesh before moving its graph keys.' };
      }
      const trackFamily = slotIndex === null ? 'transform' : 'material';
      if (family && family !== trackFamily) return { changed: false, reason: 'Transform keys and Material keys cannot be combined in one cross-track move.' };
      family ||= trackFamily;
      const expectedId = trackFamily === 'material' ? `mesh:${object.uuid}:material:${slotIndex}` : `${kind}:${object.uuid}:transform`;
      const trackId = String(group?.trackId ?? expectedId);
      const identity = `${kind}:${object.uuid}:${slotIndex === null ? 'transform' : `material:${slotIndex}`}`;
      if (trackId !== expectedId || seenTracks.has(identity)) return { changed: false, reason: 'Cross-track selection contains a stale or duplicate animation track.' };
      seenTracks.add(identity);
      let keyframes;
      if (trackFamily === 'material') {
        if (kind !== 'mesh' || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= materialTargets(object.material).length) {
          return { changed: false, reason: 'Every Material key selection must belong to a valid mesh material slot.' };
        }
        keyframes = this.getMaterialAnimationTracks(object).find(item => item.slotIndex === slotIndex)?.keyframes || null;
        if (!keyframes) return { changed: false, reason: 'A selected material slot no longer has an animation track.' };
      } else {
        keyframes = this.getTransformKeyframes(object);
        if (!keyframes.length) return { changed: false, reason: 'A selected scene target no longer has a transform animation track.' };
      }
      prepared.push({ object, kind, slotIndex, trackId, family: trackFamily, keyframes, frames: group.frames });
    }
    const candidate = buildAnimationGraphKeyGroupsMove(prepared, deltaFrames, { minFrame: 1, maxFrame: 1000 });
    if (!candidate.ok) return { changed: false, reason: candidate.reason };
    const resultById = new Map(candidate.groups.map(item => [item.trackId, item]));
    const transformPlans = prepared.filter(item => item.family === 'transform').map(item => ({ ...item, result: resultById.get(item.trackId) }));
    const materialObjects = new Map();
    for (const item of prepared.filter(plan => plan.family === 'material')) {
      if (!materialObjects.has(item.object)) materialObjects.set(item.object, { object: item.object, original: this.getMaterialAnimationTracks(item.object), updates: new Map() });
      materialObjects.get(item.object).updates.set(item.slotIndex, resultById.get(item.trackId).keyframes);
    }
    const rollback = [];
    try {
      for (const plan of transformPlans) {
        rollback.push(() => this.setTransformKeyframes(plan.object, plan.keyframes));
        this.setTransformKeyframes(plan.object, resultById.get(plan.trackId).keyframes);
      }
      for (const staged of materialObjects.values()) {
        const nextTracks = staged.original.map(track => staged.updates.has(track.slotIndex)
          ? { ...track, keyframes: staged.updates.get(track.slotIndex) } : track);
        rollback.push(() => this.setMaterialAnimationTracks(staged.object, staged.original));
        this.setMaterialAnimationTracks(staged.object, nextTracks);
      }
    } catch (error) {
      for (const restore of rollback.reverse()) { try { restore(); } catch {} }
      return { changed: false, reason: error?.message || 'The grouped graph move could not be committed; every track was restored.' };
    }
    return {
      changed: true, family: candidate.family, selectedCount: candidate.selectedCount,
      frameDelta: candidate.frameDelta,
      groups: candidate.groups.map(item => ({ trackId: item.trackId, sourceFrames: item.sourceFrames, destinationFrames: item.destinationFrames }))
    };
  }

  deleteAnimationGraphKeyGroups(groups = []) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before deleting graph keys across tracks.' };
    if (!Array.isArray(groups) || !groups.length) return { changed: false, reason: 'Select graph keys across one or more tracks before deleting them.' };
    const prepared = [];
    const seenTracks = new Set();
    let family = null;
    for (const group of groups) {
      const object = group?.object;
      const slotIndex = group?.slotIndex === null || group?.slotIndex === undefined ? null : Number(group.slotIndex);
      const kind = this.getAnimationTargetKind(object);
      if (!kind) return { changed: false, reason: 'A selected animation target is no longer in this scene.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
        return { changed: false, reason: 'Reveal and unlock every selected mesh before deleting its graph keys.' };
      }
      const trackFamily = slotIndex === null ? 'transform' : 'material';
      if (family && family !== trackFamily) return { changed: false, reason: 'Transform keys and Material keys cannot be combined in one cross-track deletion.' };
      family ||= trackFamily;
      const expectedId = trackFamily === 'material' ? `mesh:${object.uuid}:material:${slotIndex}` : `${kind}:${object.uuid}:transform`;
      const trackId = String(group?.trackId ?? expectedId);
      const identity = `${kind}:${object.uuid}:${slotIndex === null ? 'transform' : `material:${slotIndex}`}`;
      if (trackId !== expectedId || seenTracks.has(identity)) return { changed: false, reason: 'Cross-track selection contains a stale or duplicate animation track.' };
      seenTracks.add(identity);
      let keyframes;
      if (trackFamily === 'material') {
        if (kind !== 'mesh' || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= materialTargets(object.material).length) {
          return { changed: false, reason: 'Every Material key selection must belong to a valid mesh material slot.' };
        }
        keyframes = this.getMaterialAnimationTracks(object).find(item => item.slotIndex === slotIndex)?.keyframes || null;
        if (!keyframes) return { changed: false, reason: 'A selected material slot no longer has an animation track.' };
      } else {
        keyframes = this.getTransformKeyframes(object);
        if (!keyframes.length) return { changed: false, reason: 'A selected scene target no longer has a transform animation track.' };
      }
      prepared.push({ object, kind, slotIndex, trackId, family: trackFamily, keyframes, frames: group.frames });
    }
    const candidate = buildAnimationGraphKeyGroupsDelete(prepared);
    if (!candidate.ok) return { changed: false, reason: candidate.reason };
    const resultById = new Map(candidate.groups.map(item => [item.trackId, item]));
    const rollback = [];
    const materialObjects = new Map();
    try {
      for (const plan of prepared.filter(item => item.family === 'transform')) {
        rollback.push(() => this.setTransformKeyframes(plan.object, plan.keyframes));
        this.setTransformKeyframes(plan.object, resultById.get(plan.trackId).keyframes);
      }
      for (const item of prepared.filter(plan => plan.family === 'material')) {
        if (!materialObjects.has(item.object)) materialObjects.set(item.object, { object: item.object, original: this.getMaterialAnimationTracks(item.object), updates: new Map() });
        const result = resultById.get(item.trackId);
        materialObjects.get(item.object).updates.set(item.slotIndex, result.keyframes.length ? result.keyframes : null);
      }
      for (const staged of materialObjects.values()) {
        const nextTracks = staged.original.flatMap(track => {
          if (!staged.updates.has(track.slotIndex)) return [track];
          const keyframes = staged.updates.get(track.slotIndex);
          return keyframes ? [{ ...track, keyframes }] : [];
        });
        rollback.push(() => this.setMaterialAnimationTracks(staged.object, staged.original));
        this.setMaterialAnimationTracks(staged.object, nextTracks);
      }
    } catch (error) {
      for (const restore of rollback.reverse()) { try { restore(); } catch {} }
      return { changed: false, reason: error?.message || 'The grouped graph deletion could not be committed; every track was restored.' };
    }
    return {
      changed: true, family: candidate.family, selectedCount: candidate.selectedCount,
      groups: candidate.groups.map(item => ({ trackId: item.trackId, deletedFrames: item.deletedFrames, remainingFrames: item.remainingFrames, deletedCount: item.deletedCount, remainingCount: item.remainingCount }))
    };
  }

  prepareAnimationGraphKeyGroupTargets(groups = [], action = 'editing') {
    if (this.mode !== 'object') return { ok: false, reason: `Switch to Object Mode before ${action} graph keys across tracks.` };
    if (!Array.isArray(groups) || !groups.length) return { ok: false, reason: `Select graph keys across one or more tracks before ${action} them.` };
    const prepared = [];
    const seenTracks = new Set();
    let family = null;
    for (const group of groups) {
      const object = group?.object;
      const slotIndex = group?.slotIndex === null || group?.slotIndex === undefined ? null : Number(group.slotIndex);
      const kind = this.getAnimationTargetKind(object);
      if (!kind) return { ok: false, reason: 'A selected animation target is no longer in this scene.' };
      if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
        return { ok: false, reason: `Reveal and unlock every selected mesh before ${action} its graph keys.` };
      }
      const trackFamily = slotIndex === null ? 'transform' : 'material';
      if (family && family !== trackFamily) return { ok: false, reason: 'Transform keys and Material keys cannot be combined in one cross-track operation.' };
      family ||= trackFamily;
      const expectedId = trackFamily === 'material' ? `mesh:${object.uuid}:material:${slotIndex}` : `${kind}:${object.uuid}:transform`;
      const trackId = String(group?.trackId ?? expectedId);
      const identity = `${kind}:${object.uuid}:${slotIndex === null ? 'transform' : `material:${slotIndex}`}`;
      if (trackId !== expectedId || seenTracks.has(identity)) return { ok: false, reason: 'Cross-track selection contains a stale or duplicate animation track.' };
      seenTracks.add(identity);
      let keyframes;
      if (trackFamily === 'material') {
        if (kind !== 'mesh' || !Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= materialTargets(object.material).length) {
          return { ok: false, reason: 'Every Material key selection must belong to a valid mesh material slot.' };
        }
        keyframes = this.getMaterialAnimationTracks(object).find(item => item.slotIndex === slotIndex)?.keyframes || null;
        if (!keyframes) return { ok: false, reason: 'A selected material slot no longer has an animation track.' };
      } else {
        keyframes = this.getTransformKeyframes(object);
        if (!keyframes.length) return { ok: false, reason: 'A selected scene target no longer has a transform animation track.' };
      }
      prepared.push({ object, kind, slotIndex, trackId, family: trackFamily, keyframes, frames: group.frames });
    }
    return { ok: true, family, prepared };
  }

  commitAnimationGraphKeyGroupCandidates(prepared = [], candidates = [], failureMessage = 'The graph operation could not be committed; every track was restored.') {
    const resultById = new Map(candidates.map(item => [item.trackId, item]));
    const rollback = [];
    const materialObjects = new Map();
    try {
      for (const item of prepared.filter(plan => plan.family === 'transform')) {
        const candidate = resultById.get(item.trackId);
        if (!candidate?.keyframes) throw new Error('A prepared Transform track is missing its staged result.');
        rollback.push(() => this.setTransformKeyframes(item.object, item.keyframes));
        this.setTransformKeyframes(item.object, candidate.keyframes);
      }
      for (const item of prepared.filter(plan => plan.family === 'material')) {
        if (!materialObjects.has(item.object)) {
          materialObjects.set(item.object, { object: item.object, original: this.getMaterialAnimationTracks(item.object), updates: new Map() });
        }
        const candidate = resultById.get(item.trackId);
        if (!candidate?.keyframes) throw new Error('A prepared Material track is missing its staged result.');
        materialObjects.get(item.object).updates.set(item.slotIndex, candidate.keyframes);
      }
      for (const staged of materialObjects.values()) {
        const nextTracks = staged.original.map(track => staged.updates.has(track.slotIndex)
          ? { ...track, keyframes: staged.updates.get(track.slotIndex) } : track);
        rollback.push(() => this.setMaterialAnimationTracks(staged.object, staged.original));
        this.setMaterialAnimationTracks(staged.object, nextTracks);
      }
    } catch (error) {
      for (const restore of rollback.reverse()) { try { restore(); } catch {} }
      return { changed: false, reason: error?.message || failureMessage };
    }
    return { changed: true };
  }

  duplicateAnimationGraphKeyGroups(groups = []) {
    const preparedResult = this.prepareAnimationGraphKeyGroupTargets(groups, 'duplicating');
    if (!preparedResult.ok) return { changed: false, reason: preparedResult.reason };
    const prepared = preparedResult.prepared;
    const candidate = buildAnimationGraphKeyGroupsDuplicate(prepared, { minFrame: 1, maxFrame: 1000 });
    if (!candidate.ok) return { changed: false, reason: candidate.reason };
    const committed = this.commitAnimationGraphKeyGroupCandidates(prepared, candidate.groups,
      'The grouped graph duplication could not be committed; every track was restored.');
    if (!committed.changed) return committed;
    return {
      changed: true,
      family: candidate.family,
      selectedCount: candidate.selectedCount,
      frameDelta: candidate.frameDelta,
      groups: candidate.groups.map(item => ({
        trackId: item.trackId,
        sourceFrames: item.sourceFrames,
        destinationFrames: item.destinationFrames,
        duplicatedCount: item.duplicatedCount
      }))
    };
  }

  transformAnimationGraphKeyValueGroups(groups = [], { channels = [], valueDelta = 0 } = {}) {
    const preparedResult = this.prepareAnimationGraphKeyGroupTargets(groups, 'changing the values of');
    if (!preparedResult.ok) return { changed: false, reason: preparedResult.reason };
    const prepared = preparedResult.prepared;
    const candidate = buildAnimationGraphKeyValueGroups(prepared, channels, valueDelta);
    if (!candidate.ok) return { changed: false, reason: candidate.reason };
    const committed = this.commitAnimationGraphKeyGroupCandidates(prepared, candidate.groups,
      'The grouped graph value transform could not be committed; every track was restored.');
    if (!committed.changed) return committed;
    return {
      changed: true,
      family: candidate.family,
      selectedCount: candidate.selectedCount,
      channels: candidate.channels,
      valueDelta: candidate.valueDelta,
      groups: candidate.groups.map(item => ({ trackId: item.trackId, changedCount: item.changedCount }))
    };
  }

  pasteAnimationGraphKeys(object, { sourceTrackType = 'transform', slotIndex = null, keyframes = [], anchorFrame = 1 } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before pasting animation graph keys.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The destination animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the destination mesh before pasting animation keys.' };
    }
    const destinationTrackType = slotIndex === null || slotIndex === undefined ? 'transform' : 'material';
    if (!['transform', 'material'].includes(sourceTrackType) || sourceTrackType !== destinationTrackType) {
      return { changed: false, reason: 'Copy and paste keys only between compatible Transform tracks or between Material-slot tracks.' };
    }
    const bounds = { minFrame: 1, maxFrame: 1000 };
    if (destinationTrackType === 'material') {
      if (kind !== 'mesh') return { changed: false, reason: 'Material animation keys can only be pasted to mesh material slots.' };
      const slot = Number(slotIndex);
      if (!Number.isInteger(slot) || slot < 0 || slot >= materialTargets(object.material).length) {
        return { changed: false, reason: 'Choose a valid destination material slot before pasting animation keys.' };
      }
      const capabilities = this.getMaterialCapabilities(object, slot);
      if (!capabilities.color || !capabilities.pbr) {
        return { changed: false, reason: 'The destination material slot must support Base Color, Roughness and Metalness animation.' };
      }
      const normalizedSource = normalizeMaterialAnimationTracks([{ slotIndex: slot, keyframes }], materialTargets(object.material).length)
        .find(item => item.slotIndex === slot)?.keyframes || [];
      const sourceFrames = Array.isArray(keyframes) ? keyframes.map(item => Number(item?.frame)).sort((a, b) => a - b) : [];
      if (!normalizedSource.length || normalizedSource.length !== sourceFrames.length ||
          normalizedSource.some((item, index) => item.frame !== sourceFrames[index])) {
        return { changed: false, reason: 'The clipboard does not contain valid material key records.' };
      }
      const tracks = this.getMaterialAnimationTracks(object);
      const current = tracks.find(item => item.slotIndex === slot)?.keyframes || [];
      const result = buildAnimationGraphKeyframesPaste(current, normalizedSource, anchorFrame, bounds);
      if (!result.ok) return { changed: false, reason: result.reason };
      const addedTrack = !tracks.some(item => item.slotIndex === slot);
      if (addedTrack && this.getAnimationTrackCount() + 1 > ANIMATION_MAX_TRACKS) {
        return { changed: false, reason: `A scene can contain at most ${ANIMATION_MAX_TRACKS} animation tracks across transforms and material slots.` };
      }
      const nextTracks = addedTrack
        ? [...tracks, { slotIndex: slot, keyframes: result.keyframes }]
        : tracks.map(item => item.slotIndex === slot ? { ...item, keyframes: result.keyframes } : item);
      this.setMaterialAnimationTracks(object, nextTracks);
      return { changed: true, kind: 'material', object, slotIndex: slot, ...result };
    }
    const normalizedSource = normalizeTransformKeyframes(keyframes);
    const sourceFrames = Array.isArray(keyframes) ? keyframes.map(item => Number(item?.frame)).sort((a, b) => a - b) : [];
    if (!normalizedSource.length || normalizedSource.length !== sourceFrames.length ||
        normalizedSource.some((item, index) => item.frame !== sourceFrames[index])) {
      return { changed: false, reason: 'The clipboard does not contain valid transform key records.' };
    }
    const current = this.getTransformKeyframes(object);
    const result = buildAnimationGraphKeyframesPaste(current, normalizedSource, anchorFrame, bounds);
    if (!result.ok) return { changed: false, reason: result.reason };
    if (!current.length && this.getAnimationTrackCount() + 1 > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `A scene can contain at most ${ANIMATION_MAX_TRACKS} animation tracks across transforms and material slots.` };
    }
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, slotIndex: null, ...result };
  }

  duplicateAnimationGraphKeys(object, { slotIndex = null, frames = [] } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before duplicating animation graph keys.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before duplicating its keys.' };
    }
    const bounds = { minFrame: 1, maxFrame: 1000 };
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material animation keys belong to mesh material slots.' };
      const tracks = this.getMaterialAnimationTracks(object);
      const track = tracks.find(item => item.slotIndex === Number(slotIndex));
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      const result = buildAnimationGraphKeyframesDuplicate(track.keyframes, frames, bounds);
      if (!result.ok) return { changed: false, reason: result.reason };
      this.setMaterialAnimationTracks(object, tracks.map(item => item.slotIndex === Number(slotIndex)
        ? { ...item, keyframes: result.keyframes } : item));
      return { changed: true, kind: 'material', object, slotIndex: Number(slotIndex), ...result };
    }
    const result = buildAnimationGraphKeyframesDuplicate(this.getTransformKeyframes(object), frames, bounds);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, slotIndex: null, ...result };
  }

  deleteAnimationGraphKeys(object, { slotIndex = null, frames = [] } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before deleting animation graph keys.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before deleting its keys.' };
    }
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material animation keys belong to mesh material slots.' };
      const tracks = this.getMaterialAnimationTracks(object);
      const slot = Number(slotIndex);
      if (!Number.isInteger(slot) || slot < 0 || slot >= materialTargets(object.material).length) {
        return { changed: false, reason: 'Choose a valid material slot before deleting its animation keys.' };
      }
      const track = tracks.find(item => item.slotIndex === slot);
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      const result = buildAnimationGraphKeyframesDelete(track.keyframes, frames);
      if (!result.ok) return { changed: false, reason: result.reason };
      const nextTracks = result.keyframes.length
        ? tracks.map(item => item.slotIndex === slot ? { ...item, keyframes: result.keyframes } : item)
        : tracks.filter(item => item.slotIndex !== slot);
      this.setMaterialAnimationTracks(object, nextTracks);
      return { changed: true, kind: 'material', object, slotIndex: slot, ...result };
    }
    const result = buildAnimationGraphKeyframesDelete(this.getTransformKeyframes(object), frames);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, slotIndex: null, ...result };
  }

  transformAnimationGraphKeyValues(object, { slotIndex = null, frames = [], channels = [], valueDelta = 0 } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before changing animation graph key values.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before changing its key values.' };
    }
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material animation keys belong to mesh material slots.' };
      const tracks = this.getMaterialAnimationTracks(object);
      const slot = Number(slotIndex);
      if (!Number.isInteger(slot) || slot < 0 || slot >= materialTargets(object.material).length) {
        return { changed: false, reason: 'Choose a valid material slot before changing its animation key values.' };
      }
      const track = tracks.find(item => item.slotIndex === slot);
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      const result = buildAnimationGraphKeyframeValues(track.keyframes, frames, channels, valueDelta);
      if (!result.ok) return { changed: false, reason: result.reason };
      this.setMaterialAnimationTracks(object, tracks.map(item => item.slotIndex === slot
        ? { ...item, keyframes: result.keyframes } : item));
      return { changed: true, kind: 'material', object, slotIndex: slot, ...result };
    }
    const result = buildAnimationGraphKeyframeValues(this.getTransformKeyframes(object), frames, channels, valueDelta);
    if (!result.ok) return { changed: false, reason: result.reason };
    this.setTransformKeyframes(object, result.keyframes);
    return { changed: true, kind, object, slotIndex: null, ...result };
  }

  setAnimationGraphHandle(object, { slotIndex = null, frame, channel, side, handle } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before editing animation curves.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before editing its curves.' };
    }
    let current, result;
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material curves belong to mesh material slots.' };
      if (!['color.r', 'color.g', 'color.b', 'roughness', 'metalness', 'detailStrength'].includes(channel)) {
        return { changed: false, reason: 'Choose a supported material channel.' };
      }
      const track = this.getMaterialAnimationTracks(object).find(item => item.slotIndex === Number(slotIndex));
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      current = track.keyframes;
      result = buildAnimationGraphCurveHandle(current, frame, channel, side, handle);
      if (!result.ok) return { changed: false, reason: result.reason };
      const tracks = this.getMaterialAnimationTracks(object).map(item => item.slotIndex === Number(slotIndex)
        ? { ...item, keyframes: result.keyframes } : item);
      this.setMaterialAnimationTracks(object, tracks);
    } else {
      if (!channel.startsWith('location.') && !channel.startsWith('scale.')) {
        return { changed: false, reason: 'Transform curves support Location and Scale channels; Rotation remains quaternion SLERP.' };
      }
      current = this.getTransformKeyframes(object);
      result = buildAnimationGraphCurveHandle(current, frame, channel, side, handle);
      if (!result.ok) return { changed: false, reason: result.reason };
      this.setTransformKeyframes(object, result.keyframes);
    }
    return { changed: true, kind: slotIndex === null || slotIndex === undefined ? kind : 'material', object, slotIndex, frame: Number(frame), channel, side };
  }

  setAnimationGraphHandleMode(object, { slotIndex = null, frame, channel, mode } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before changing animation handle modes.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before editing its curve handles.' };
    }
    let result;
    if (slotIndex !== null && slotIndex !== undefined) {
      if (kind !== 'mesh') return { changed: false, reason: 'Material curve handles belong to mesh material slots.' };
      const tracks = this.getMaterialAnimationTracks(object);
      const track = tracks.find(item => item.slotIndex === Number(slotIndex));
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      result = buildAnimationGraphHandleMode(track.keyframes, frame, channel, mode);
      if (!result.ok || !result.changed) return { changed: false, reason: result.reason || 'The selected material key already uses that handle mode.' };
      this.setMaterialAnimationTracks(object, tracks.map(item => item.slotIndex === Number(slotIndex)
        ? { ...item, keyframes: result.keyframes } : item));
    } else {
      if (!channel.startsWith('location.') && !channel.startsWith('scale.')) {
        return { changed: false, reason: 'Transform curve handles support Location and Scale channels; Rotation remains quaternion SLERP.' };
      }
      result = buildAnimationGraphHandleMode(this.getTransformKeyframes(object), frame, channel, mode);
      if (!result.ok || !result.changed) return { changed: false, reason: result.reason || 'The selected transform key already uses that handle mode.' };
      this.setTransformKeyframes(object, result.keyframes);
    }
    return { changed: true, kind: slotIndex === null || slotIndex === undefined ? kind : 'material', object, slotIndex, frame: Number(frame), channel, mode: result.mode };
  }

  resetAnimationGraphHandles(object, { slotIndex = null, frame, channel, side = 'both' } = {}) {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before resetting animation curves.' };
    const kind = this.getAnimationTargetKind(object);
    if (!kind) return { changed: false, reason: 'The selected animation target is no longer in this scene.' };
    if (kind === 'mesh' && (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true)) {
      return { changed: false, reason: 'Reveal and unlock the animated mesh before editing its curves.' };
    }
    let result;
    if (slotIndex !== null && slotIndex !== undefined) {
      const tracks = this.getMaterialAnimationTracks(object);
      const track = tracks.find(item => item.slotIndex === Number(slotIndex));
      if (!track) return { changed: false, reason: 'The selected material slot has no animation keys.' };
      result = buildAnimationGraphCurveHandleReset(track.keyframes, frame, channel, side);
      if (!result.changed) return { changed: false, reason: 'The selected key has no custom handles on that channel.' };
      this.setMaterialAnimationTracks(object, tracks.map(item => item.slotIndex === Number(slotIndex)
        ? { ...item, keyframes: result.keyframes } : item));
    } else {
      result = buildAnimationGraphCurveHandleReset(this.getTransformKeyframes(object), frame, channel, side);
      if (!result.changed) return { changed: false, reason: 'The selected key has no custom handles on that channel.' };
      this.setTransformKeyframes(object, result.keyframes);
    }
    return { changed: true, kind: slotIndex === null || slotIndex === undefined ? kind : 'material', object, slotIndex, frame: Number(frame), channel, side };
  }

  applyTransformAnimation(frame) {
    const value = Number(frame);
    if (!Number.isFinite(value)) return 0;
    let applied = 0;
    for (const object of [...this.objects, ...this.cameras, ...this.lights]) {
      const keyframes = this.getTransformKeyframes(object);
      const nlaTracks = this.getAnimationNLATracks(object).filter(track => track.kind === 'transform');
      const playback = keyframes.length ? this.getAnimationActionPlayback(object) : null;
      const localFrame = keyframes.length ? (playback ? getAnimationActionPlaybackFrame(value, playback, keyframes) : value) : null;
      let base = localFrame === null ? null : evaluateTransformKeyframes(keyframes, localFrame);
      if (!base && nlaTracks.length) {
        const storedBase = nlaTracks.find(track => track.baseTransform)?.baseTransform;
        base = storedBase || { position: object.position.toArray(), quaternion: object.quaternion.toArray(), scale: object.scale.toArray() };
      }
      if (!base) continue;
      const transform = nlaTracks.length ? this.evaluateNlaTransformTracks(nlaTracks, base, value) : base;
      object.position.fromArray(transform.position);
      object.quaternion.fromArray(transform.quaternion);
      object.scale.fromArray(transform.scale);
      object.updateMatrix();
      if (this.cameras.includes(object)) {
        object.updateMatrixWorld(true);
        this.cameraHelpers.get(object)?.update?.();
      } else if (this.lights.includes(object)) {
        this.syncLightTransform(object);
      }
      applied++;
    }
    if (applied) this.scene.updateMatrixWorld(true);
    this.applyMaterialAnimation(value);
    this.applyTransformConstraints();
    this.applyArmatureBoneAnimation(value);
    return applied;
  }

  applyMaterialAnimation(frame) {
    const value = Number(frame);
    if (!Number.isFinite(value)) return 0;
    let applied = 0;
    for (const mesh of this.objects) {
      const liveTracks = this.getMaterialAnimationTracks(mesh);
      const nlaTracks = this.getAnimationNLATracks(mesh).filter(track => track.kind === 'material');
      const materials = materialTargets(mesh.material);
      const slotIndexes = new Set([...liveTracks.map(track => track.slotIndex), ...nlaTracks.map(track => track.slotIndex)]);
      for (const slotIndex of slotIndexes) {
        const material = materials[slotIndex];
        if (!material || typeof material.color?.setHex !== 'function') continue;
        const liveTrack = liveTracks.find(track => track.slotIndex === slotIndex);
        const slotNlaTracks = nlaTracks.filter(track => track.slotIndex === slotIndex);
        let base = null;
        if (liveTrack) {
          const track = liveTrack;
          const playback = this.getAnimationActionPlayback(mesh, { slotIndex });
          const localFrame = playback ? getAnimationActionPlaybackFrame(value, playback, track.keyframes) : value;
          if (localFrame !== null) base = evaluateMaterialKeyframes(track.keyframes, localFrame);
        }
        if (!base && slotNlaTracks.length) base = slotNlaTracks.find(track => track.baseMaterial)?.baseMaterial || readMaterialSlotSettings(mesh.material, slotIndex);
        if (!base) continue;
        const settings = slotNlaTracks.length ? this.evaluateNlaMaterialTracks(slotNlaTracks, base, value) : base;
        material.color.setHex(settings.color, 'srgb');
        if (typeof material.roughness === 'number') material.roughness = settings.roughness;
        if (typeof material.metalness === 'number') material.metalness = settings.metalness;
        if (material.normalScale?.set) material.normalScale.set(settings.detailStrength, settings.detailStrength);
        applied++;
      }
    }
    return applied;
  }

  hasSelectedTransformKeyframe(frame) {
    return this.getSelectedAnimationTargets().some(object => getTransformKeyframeAt(this.getTransformKeyframes(object), frame));
  }

  getMaterialSlotManagementStatus(mesh = this.activeObject) {
    if (this.mode !== 'object') return { enabled: false, reason: 'Switch to Object Mode to manage material slots.' };
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData?.hem) return { enabled: false, reason: 'Select an ordinary editable mesh.' };
    const data = mesh.userData || {};
    if (data.bl3ndColdMeshRef || data.evaluatedGeometry || (data.modifiers || []).length) {
      return { enabled: false, reason: 'Cold, modifier-bearing or evaluated meshes cannot change material slots safely.' };
    }
    if (isTreeObject(mesh) || isFlowerObject(mesh) || isGroundObject(mesh) || isWaterObject(mesh) ||
        isStructureObject(mesh) || isGrassObject(mesh) || isRockObject(mesh) || data.bl3ndEnvironmentType || data.bl3ndSurfacePattern) {
      return { enabled: false, reason: 'Procedural environment material regions are managed by their object-specific appearance controls.' };
    }
    const materials = materialTargets(mesh.material);
    if (!materials.length || materials.length > MAX_MATERIAL_SLOTS ||
        !materials.every(material => typeof material.clone === 'function' && typeof material.color?.setHex === 'function')) {
      return { enabled: false, reason: 'This object uses an unsupported material type or slot count.' };
    }
    if (materials.some(material => Object.values(material).some(value => value?.isTexture && !value.userData?.bl3ndImageChannel))) {
      return { enabled: false, reason: 'This object contains external or unsupported texture maps that cannot be serialized independently.' };
    }
    if (!mesh.geometry?.index || !mesh.geometry?.addGroup || !mesh.geometry?.clearGroups) {
      return { enabled: false, reason: 'The mesh render geometry cannot store per-face material groups.' };
    }
    if (!Array.isArray(data.hem.faces) || !data.hem.faces.length) {
      return { enabled: false, reason: 'The mesh has no editable faces.' };
    }
    return { enabled: true, slotCount: materials.length, maxSlots: MAX_MATERIAL_SLOTS };
  }

  _readMaterialSlotAssignmentState(mesh, slotCount) {
    const data = mesh.userData || {};
    const hasValues = Object.prototype.hasOwnProperty.call(data, 'bl3ndFaceMaterialIndices');
    const hasSignature = Object.prototype.hasOwnProperty.call(data, 'bl3ndFaceMaterialSignature');
    if (!hasValues && !hasSignature) {
      const nonDefaultGroups = (mesh.geometry?.groups || []).some(group => Number(group.materialIndex) !== 0);
      return nonDefaultGroups
        ? { ok: false, reason: 'This mesh has render-only material groups without a matching editable face-material map.' }
        : { ok: true, assignments: null };
    }
    const assignments = data.bl3ndFaceMaterialIndices;
    const signature = faceMaterialTopologySignature(data.hem);
    if (!Array.isArray(assignments) || assignments.length !== data.hem.faces.length ||
        data.bl3ndFaceMaterialSignature !== signature ||
        assignments.some(index => !Number.isInteger(index) || index < 0 || index >= slotCount)) {
      return { ok: false, reason: 'The existing face-material map is stale or malformed. Rebuild or repair the mesh before changing its slots.' };
    }
    return { ok: true, assignments: assignments.slice(), signature };
  }

  _applyMaterialSlotList(mesh, nextMaterials, assignments, { removedMaterial = null, addedMaterial = null } = {}) {
    const original = {
      materials: mesh.material,
      groups: mesh.geometry.groups.map(group => ({ ...group })),
      hadAssignments: Object.prototype.hasOwnProperty.call(mesh.userData, 'bl3ndFaceMaterialIndices'),
      assignments: mesh.userData.bl3ndFaceMaterialIndices,
      hadSignature: Object.prototype.hasOwnProperty.call(mesh.userData, 'bl3ndFaceMaterialSignature'),
      signature: mesh.userData.bl3ndFaceMaterialSignature
    };
    const signature = faceMaterialTopologySignature(mesh.userData.hem);
    try {
      mesh.material = nextMaterials;
      if (assignments) {
        mesh.userData.bl3ndFaceMaterialIndices = assignments.slice();
        mesh.userData.bl3ndFaceMaterialSignature = signature;
      } else {
        delete mesh.userData.bl3ndFaceMaterialIndices;
        delete mesh.userData.bl3ndFaceMaterialSignature;
      }
      const effectiveAssignments = assignments || new Array(mesh.userData.hem.faces.length).fill(0);
      if (!applyFaceMaterialGroups(mesh.geometry, mesh.userData.hem, effectiveAssignments, nextMaterials.length)) {
        throw new Error('The current render index could not be grouped by the new material-slot order.');
      }
    } catch (error) {
      mesh.material = original.materials;
      mesh.geometry.clearGroups();
      for (const group of original.groups) mesh.geometry.addGroup(group.start, group.count, group.materialIndex);
      if (original.hadAssignments) mesh.userData.bl3ndFaceMaterialIndices = original.assignments;
      else delete mesh.userData.bl3ndFaceMaterialIndices;
      if (original.hadSignature) mesh.userData.bl3ndFaceMaterialSignature = original.signature;
      else delete mesh.userData.bl3ndFaceMaterialSignature;
      if (addedMaterial) disposeClonedMaterial(addedMaterial);
      return { changed: false, reason: error?.message || 'Material-slot update failed and was rolled back.' };
    }

    if (removedMaterial) {
      const stillUsedMaterials = new Set(this.objects.flatMap(object => materialTargets(object.material)));
      if (!stillUsedMaterials.has(removedMaterial)) {
        const stillUsedTextures = new Set();
        for (const material of stillUsedMaterials) {
          for (const texture of getMaterialSlotTextureSet(material)) stillUsedTextures.add(texture);
        }
        for (const texture of getMaterialSlotTextureSet(removedMaterial)) {
          if (texture.userData?.bl3ndImageChannel && !stillUsedTextures.has(texture)) texture.dispose?.();
        }
        removedMaterial.dispose?.();
      }
    }
    this.syncObjectSelectionAppearance();
    return { changed: true, mesh, slotCount: nextMaterials.length };
  }

  addMaterialSlot(mesh = this.activeObject, slotIndex = 0) {
    if (this.getMaterialAnimationTracks(mesh).length) return { changed: false, reason: 'Clear this mesh’s material keyframes before changing its material-slot list.' };
    const status = this.getMaterialSlotManagementStatus(mesh);
    if (!status.enabled) return { changed: false, reason: status.reason };
    const materials = materialTargets(mesh.material);
    const mutation = resolveMaterialSlotMutation(materials.length, 'add', slotIndex);
    if (!mutation.ok) return { changed: false, reason: mutation.reason };
    const state = this._readMaterialSlotAssignmentState(mesh, materials.length);
    if (!state.ok) return { changed: false, reason: state.reason };
    const names = new Set(materials.map(material => String(material.name || '').trim()).filter(Boolean));
    let suffix = materials.length + 1;
    let name = `Material ${suffix}`;
    while (names.has(name) && suffix < MAX_MATERIAL_SLOTS + 1000) name = `Material ${++suffix}`;
    let clone;
    try { clone = cloneMaterialForSlot(materials[slotIndex], name); }
    catch (error) { return { changed: false, reason: error?.message || 'The material slot could not be duplicated.' }; }
    const nextMaterials = [...materials, clone];
    const assignments = state.assignments || new Array(mesh.userData.hem.faces.length).fill(0);
    const result = this._applyMaterialSlotList(mesh, nextMaterials, assignments, { addedMaterial: clone });
    return result.changed ? { ...result, slotIndex: materials.length, label: name } : result;
  }

  removeMaterialSlot(mesh = this.activeObject, slotIndex = 0) {
    if (this.getMaterialAnimationTracks(mesh).length) return { changed: false, reason: 'Clear this mesh’s material keyframes before changing its material-slot list.' };
    if (this.hasMaterialSlotPropertyDriverReferences(mesh)) return { changed: false, reason: 'Remove or retarget this mesh’s material-slot property drivers before removing a slot.' };
    const status = this.getMaterialSlotManagementStatus(mesh);
    if (!status.enabled) return { changed: false, reason: status.reason };
    const materials = materialTargets(mesh.material);
    const mutation = resolveMaterialSlotMutation(materials.length, 'remove', slotIndex);
    if (!mutation.ok) return { changed: false, reason: mutation.reason };
    const state = this._readMaterialSlotAssignmentState(mesh, materials.length);
    if (!state.ok) return { changed: false, reason: state.reason };
    const remapped = remapFaceMaterialSlotAssignments(state.assignments, mesh.userData.hem.faces.length, materials.length, mutation.oldToNew);
    if (!remapped.ok) return { changed: false, reason: remapped.reason };
    const removedMaterial = materials[slotIndex];
    const nextMaterials = mutation.order.map(index => materials[index]);
    const assignments = nextMaterials.length > 1
      ? remapped.assignments || new Array(mesh.userData.hem.faces.length).fill(0)
      : null;
    const result = this._applyMaterialSlotList(mesh, nextMaterials, assignments, { removedMaterial });
    return result.changed ? { ...result, slotIndex: mutation.slotIndex, removedSlotIndex: slotIndex } : result;
  }

  moveMaterialSlot(mesh = this.activeObject, slotIndex = 0, direction = 0) {
    if (this.getMaterialAnimationTracks(mesh).length) return { changed: false, reason: 'Clear this mesh’s material keyframes before changing its material-slot order.' };
    if (this.hasMaterialSlotPropertyDriverReferences(mesh)) return { changed: false, reason: 'Remove or retarget this mesh’s material-slot property drivers before reordering slots.' };
    const status = this.getMaterialSlotManagementStatus(mesh);
    if (!status.enabled) return { changed: false, reason: status.reason };
    const materials = materialTargets(mesh.material);
    const targetIndex = slotIndex + (direction < 0 ? -1 : direction > 0 ? 1 : 0);
    const mutation = resolveMaterialSlotMutation(materials.length, 'move', slotIndex, targetIndex);
    if (!mutation.ok) return { changed: false, reason: mutation.reason };
    const state = this._readMaterialSlotAssignmentState(mesh, materials.length);
    if (!state.ok) return { changed: false, reason: state.reason };
    const remapped = remapFaceMaterialSlotAssignments(state.assignments, mesh.userData.hem.faces.length, materials.length, mutation.oldToNew);
    if (!remapped.ok) return { changed: false, reason: remapped.reason };
    const nextMaterials = mutation.order.map(index => materials[index]);
    const assignments = nextMaterials.length > 1
      ? remapped.assignments || new Array(mesh.userData.hem.faces.length).fill(0)
      : null;
    const result = this._applyMaterialSlotList(mesh, nextMaterials, assignments);
    return result.changed ? { ...result, slotIndex: mutation.slotIndex } : result;
  }

  getMaterialSlotLabels(mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh)) return [];
    const targets = materialTargets(mesh.material);
    if (isTreeObject(mesh)) return ['Bark', 'Foliage', 'Foliage Accent'].slice(0, targets.length);
    if (isFlowerObject(mesh)) return ['Stem & Leaves', 'Petals', 'Flower Center'].slice(0, targets.length);
    return targets.map((item, index) => String(item?.name || '').trim() || `Material ${index + 1}`);
  }

  getMaterialSettings(mesh = this.activeObject, slotIndex = 0) {
    if (!mesh || !this.objects.includes(mesh)) return null;
    const targets = materialTargets(mesh.material);
    const index = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < targets.length ? slotIndex : 0;
    return {
      ...readMaterialSlotSettings(mesh.material, index),
      textureScale: normalizeEnvironmentTextureScale(mesh.userData.bl3ndTextureScale, 1)
    };
  }

  getMaterialCapabilities(mesh = this.activeObject, slotIndex = 0) {
    if (!mesh || !this.objects.includes(mesh)) return { slots: 0, color: false, pbr: false, texture: false, imageTexture: false };
    const targets = materialTargets(mesh.material);
    const index = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < targets.length ? slotIndex : 0;
    const target = targets[index];
    const capabilities = inspectMaterialCapabilities(target);
    return { ...capabilities, slots: targets.length, texture: Boolean(mesh.userData.bl3ndSurfacePattern)
      && Boolean(target?.normalMap && target?.normalScale), imageTexture: Boolean(mesh.geometry?.getAttribute?.('uv')) };
  }

  getMaterialImageTexture(mesh = this.activeObject, slotIndex = 0, channel = 'color') {
    if (!mesh || !this.objects.includes(mesh)) return null;
    return getMaterialImageTextureRecords(mesh.material, channel)[slotIndex] || null;
  }

  getMaterialImageFallbackMap(mesh, slotIndex, channel = 'color') {
    let pattern = null;
    if (isTreeObject(mesh)) pattern = slotIndex === 0 ? 'bark' : 'foliage';
    else if (mesh.userData.bl3ndEnvironmentType === 'ground') pattern = mesh.userData.bl3ndGroundSurfacePattern || 'soil';
    else if (mesh.userData.bl3ndEnvironmentType === 'water') pattern = 'water';
    else if (mesh.userData.bl3ndSurfacePattern) pattern = mesh.userData.bl3ndSurfacePattern;
    const property = ({ color: 'map', normal: 'normalMap', roughness: 'roughnessMap', metalness: 'metalnessMap' })[normalizeMaterialImageChannel(channel, null)];
    return pattern && property ? (getEnvironmentTextureSet(THREE, pattern)[property] || null) : null;
  }

  async setMaterialImageTexture(imageRecord, slotIndex, mesh = this.activeObject, channel = 'color') {
    const materialChannel = normalizeMaterialImageChannel(channel, null);
    if (!materialChannel || !mesh || !this.objects.includes(mesh) || !mesh.geometry?.getAttribute?.('uv')) return false;
    const targets = materialTargets(mesh.material);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= targets.length) return false;
    const image = imageRecord == null ? null : normalizeMaterialImageRecord(imageRecord);
    if (imageRecord != null && !image) return false;
    const current = getMaterialImageTextureRecords(mesh.material, materialChannel)[slotIndex] || null;
    if (JSON.stringify(current) === JSON.stringify(image)) return false;
    if (image) {
      let usedBytes = 0;
      for (const object of this.objects) {
        for (const imageChannel of MATERIAL_IMAGE_CHANNELS) {
          const records = getMaterialImageTextureRecords(object.material, imageChannel);
          records.forEach((record, index) => {
            if (object === mesh && index === slotIndex && imageChannel === materialChannel) return;
            usedBytes += materialImageRecordBytes(record);
          });
        }
      }
      if (usedBytes + materialImageRecordBytes(image) > MATERIAL_IMAGE_LIMITS.maxSceneBytes) return false;
    }
    const fallbackMap = this.getMaterialImageFallbackMap(mesh, slotIndex, materialChannel);
    const refreshGroundLayer = isGroundObject(mesh) && ['color', 'roughness', 'normal'].includes(materialChannel) && slotIndex === 0;
    if (refreshGroundLayer) clearGroundSurfaceLayerMap(mesh);
    const applied = await applyMaterialImageTexture(THREE, mesh.material, slotIndex, image, fallbackMap, false, materialChannel);
    if (refreshGroundLayer) {
      if (materialChannel === 'color') mesh.userData.bl3ndGroundSurfaceLayerSourceMap = groundMaterialList(mesh)[0]?.map || fallbackMap;
      else if (materialChannel === 'roughness') mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = groundMaterialList(mesh)[0]?.roughnessMap || fallbackMap;
      else mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap = groundMaterialList(mesh)[0]?.normalMap || fallbackMap;
      this.updateMesh(mesh);
    }
    this.syncObjectSelectionAppearance();
    return applied;
  }

  setMaterialSettings(settings, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh)) return false;
    const current = this.getMaterialSettings(mesh);
    const next = normalizeMaterialSettings(settings, current);
    const textureScaleChanged = next.textureScale !== current.textureScale;
    const pbrChanged = next.color !== current.color || next.roughness !== current.roughness || next.metalness !== current.metalness;
    const changed = pbrChanged || next.detailStrength !== current.detailStrength || textureScaleChanged;
    if (!changed) return false;

    if (isTreeObject(mesh)) {
      const targets = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const item of targets) {
        if (!item) continue;
        item.roughness = next.roughness;
        item.metalness = next.metalness;
        item.normalScale?.set?.(next.detailStrength, next.detailStrength);
        item.needsUpdate = true;
      }
      if (textureScaleChanged) {
        mesh.userData.bl3ndTextureScale = next.textureScale;
        this.updateMesh(mesh);
      }
      this.syncObjectSelectionAppearance();
      return { ...current, roughness: next.roughness, metalness: next.metalness,
        detailStrength: next.detailStrength, textureScale: next.textureScale };
    }

    const result = applyMaterialSettings(mesh.material, next, current);
    if (!result.updated) return false;
    mesh.userData.baseMaterialColor = result.settings.color;
    mesh.userData.bl3ndTextureScale = next.textureScale;
    if (textureScaleChanged) this.updateMesh(mesh);
    if (isGroundObject(mesh) && pbrChanged) mesh.userData.bl3ndGroundSurfacePreset = 'custom';
    return { ...result.settings, textureScale: next.textureScale };
  }


  setMaterialSlotSettings(settings, slotIndex, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh)) return false;
    const targets = materialTargets(mesh.material);
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= targets.length) return false;
    const current = this.getMaterialSettings(mesh, slotIndex);
    const next = normalizeMaterialSettings({ ...settings, textureScale: current.textureScale }, current);
    const changed = next.color !== current.color || next.roughness !== current.roughness ||
      next.metalness !== current.metalness || next.detailStrength !== current.detailStrength;
    if (!changed) return false;
    const result = applyMaterialSlotSettings(mesh.material, slotIndex, next, current);
    if (!result.updated) return false;
    if (slotIndex === 0) mesh.userData.baseMaterialColor = result.settings.color;
    if (isGroundObject(mesh) && (next.color !== current.color || next.roughness !== current.roughness || next.metalness !== current.metalness)) {
      mesh.userData.bl3ndGroundSurfacePreset = 'custom';
    }
    this.syncObjectSelectionAppearance();
    return { ...result.settings, textureScale: current.textureScale, slotIndex };
  }

  setMaterialTextureScale(textureScale, mesh = this.activeObject) {
    if (!mesh || !this.objects.includes(mesh) || !mesh.userData.bl3ndSurfacePattern) return false;
    const next = normalizeEnvironmentTextureScale(textureScale, mesh.userData.bl3ndTextureScale || 1);
    const current = normalizeEnvironmentTextureScale(mesh.userData.bl3ndTextureScale, 1);
    if (next === current) return false;
    mesh.userData.bl3ndTextureScale = next;
    this.updateMesh(mesh);
    return { textureScale: next };
  }

  setTreeMaterialColor(slot, color, tree = this.activeObject) {
    if (!this.objects.includes(tree) || !isTreeObject(tree)) return false;
    const parsed = typeof color === 'string' && /^#?[0-9a-f]{6}$/i.test(color.trim())
      ? Number.parseInt(color.trim().replace(/^#/, ''), 16) : Number(color);
    if (!Number.isSafeInteger(parsed) || parsed < 0 || parsed > 0xffffff) return false;
    const materials = Array.isArray(tree.material) ? tree.material : [];
    if (slot === 'bark') {
      if (!materials[0]?.color?.setHex) return false;
      if (materials[0].color.getHex('srgb') === parsed) return false;
      materials[0].color.setHex(parsed, 'srgb');
      materials[0].needsUpdate = true;
    } else if (slot === 'foliage') {
      if (!materials[1]?.color?.setHex) return false;
      if (materials[1].color.getHex('srgb') === parsed) return false;
      const channels = [16, 8, 0].map(shift => (parsed >> shift) & 255);
      const accent = channels.reduce((hex, channel, index) => hex | (Math.min(255, Math.round(channel + (255 - channel) * 0.2)) << [16, 8, 0][index]), 0);
      materials[1].color.setHex(parsed, 'srgb');
      if (materials[2]?.color?.setHex) materials[2].color.setHex(accent, 'srgb');
      materials.slice(1).forEach(item => { if (item) item.needsUpdate = true; });
    } else return false;
    this.syncObjectSelectionAppearance();
    return readTreeMaterialColors(tree);
  }

  /** Parent selected root objects to the active object without changing their world transforms. */
  parentSelectedToActive() {
    if (this.mode !== 'object' || this.activeSelectionKind !== 'mesh') {
      return { changed: false, reason: 'Select mesh objects in Object Mode before parenting.' };
    }
    const parent = this.activeObject;
    const selected = this.getSelectedObjects().filter(object => isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true);
    if (!parent || !this.objects.includes(parent) || !selected.includes(parent)) {
      return { changed: false, reason: 'The active mesh must be part of the object selection.' };
    }
    const selectedSet = new Set(selected);
    const roots = selected.filter(object => {
      if (object === parent) return false;
      for (let ancestor = object.parent; ancestor && this.objects.includes(ancestor); ancestor = ancestor.parent) {
        if (selectedSet.has(ancestor)) return false;
      }
      return true;
    });
    if (!roots.length) return { changed: false, reason: 'Select at least one other object that is not already inside the active object.' };
    if ([parent, ...roots].some(object => {
      for (let current = object; current && this.objects.includes(current); current = current.parent) {
        if (normalizeTransformKeyframes(current.userData?.bl3ndTransformKeyframes).length) return true;
      }
      return false;
    })) {
      return { changed: false, reason: 'Clear transform keyframes before changing this parent hierarchy. Per-key world-transform compensation is not implemented yet.' };
    }
    if (roots.some(object => isObjectAncestor(object, parent))) {
      return { changed: false, reason: 'Parenting would create a hierarchy cycle. Choose an active object outside the selected child hierarchy.' };
    }
    this.content.updateMatrixWorld(true);
    parent.updateWorldMatrix(true, false);
    const plans = roots.map(object => ({ object, transform: getWorldPreservingLocalTransform(object, parent) }));
    const invalid = plans.find(plan => !plan.transform);
    if (invalid) {
      return { changed: false, reason: `Cannot preserve the world transform of “${invalid.object.name || 'Object'}” under that parent. Zero-scale or sheared hierarchies are not supported.` };
    }
    const changed = plans.filter(plan => plan.object.parent !== parent);
    if (!changed.length) return { changed: false, reason: 'The selected objects are already parented to the active object.' };
    const previous = changed.map(plan => ({
      object: plan.object, parent: plan.object.parent,
      position: plan.object.position.clone(), quaternion: plan.object.quaternion.clone(), scale: plan.object.scale.clone()
    }));
    try {
      for (const plan of changed) parent.attach(plan.object);
    } catch (error) {
      for (const entry of previous) {
        try {
          (entry.parent || this.content).add(entry.object);
          entry.object.position.copy(entry.position);
          entry.object.quaternion.copy(entry.quaternion);
          entry.object.scale.copy(entry.scale);
          entry.object.updateMatrixWorld(true);
        } catch { /* keep restoring remaining group members */ }
      }
      return { changed: false, reason: `Parent operation was rolled back: ${error?.message || String(error)}` };
    }
    this.syncObjectSelectionAppearance();
    return { changed: true, count: changed.length, parent };
  }

  /** Clear parent links for the selected objects while preserving each world transform. */
  clearSelectedParent() {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before clearing parents.' };
    const selected = this.getSelectedObjects().filter(object => this.objects.includes(object));
    const targets = selected.filter(object => this.objects.includes(object.parent));
    if (!targets.length) return { changed: false, reason: 'The selection has no object parents to clear.' };
    if (targets.some(object => {
      for (let current = object; current && this.objects.includes(current); current = current.parent) {
        if (normalizeTransformKeyframes(current.userData?.bl3ndTransformKeyframes).length) return true;
      }
      return false;
    })) {
      return { changed: false, reason: 'Clear transform keyframes before clearing this parent hierarchy. Per-key world-transform compensation is not implemented yet.' };
    }
    this.content.updateMatrixWorld(true);
    const plans = targets.map(object => ({ object, depth: getSceneObjectDepth(object, this.objects), transform: getWorldPreservingLocalTransform(object, this.content) }));
    const invalid = plans.find(plan => !plan.transform || !Number.isInteger(plan.depth));
    if (invalid) {
      return { changed: false, reason: `Cannot clear the parent of “${invalid.object.name || 'Object'}” without changing its world transform.` };
    }
    const previous = plans.map(plan => ({
      object: plan.object, parent: plan.object.parent,
      position: plan.object.position.clone(), quaternion: plan.object.quaternion.clone(), scale: plan.object.scale.clone()
    }));
    try {
      // Detach deepest first, so selecting both a parent and child makes both independent roots.
      for (const plan of [...plans].sort((a, b) => b.depth - a.depth)) this.content.attach(plan.object);
    } catch (error) {
      for (const entry of previous.sort((a, b) => getSceneObjectDepth(b.object, this.objects) - getSceneObjectDepth(a.object, this.objects))) {
        try {
          (entry.parent || this.content).add(entry.object);
          entry.object.position.copy(entry.position);
          entry.object.quaternion.copy(entry.quaternion);
          entry.object.scale.copy(entry.scale);
          entry.object.updateMatrixWorld(true);
        } catch { /* continue rollback */ }
      }
      return { changed: false, reason: `Clear Parent was rolled back: ${error?.message || String(error)}` };
    }
    this.syncObjectSelectionAppearance();
    return { changed: true, count: targets.length };
  }

  duplicateSelectedObjects() {
    if (this.mode !== 'object') return [];
    const sources = getDuplicableObjects({ objects: this.objects, selectedObjects: this.selectedObjects });
    if (!sources.length) return [];
    const copiedTrackCount = sources.reduce((count, source) => count +
      (normalizeTransformKeyframes(source.userData?.bl3ndTransformKeyframes).length ? 1 : 0) +
      this.getMaterialAnimationTracks(source).length +
      normalizeAnimationNLATracks(source.userData?.bl3ndAnimationNLATracks, this.getAnimationActions(), materialTargets(source.material).length).length, 0);
    if (this.getAnimationTrackCount() + copiedTrackCount > ANIMATION_MAX_TRACKS) return [];
    const copiedDriverCount = sources.reduce((count, source) => count + this.getObjectPropertyDrivers(source).length, 0);
    if (this.getPropertyDriverCount() + copiedDriverCount > PROPERTY_DRIVER_LIMITS.sceneTotal) return [];

    const names = new Set(this.objects.map(object => object.name));
    const duplicates = sources.map(source => {
      const sourceHem = source.userData.hem;
      const hem = new HalfEdgeMesh(sourceHem.positions, sourceHem.faces);
      hem.setSelectionMode(this.selectionMode);
      const sourceEvaluated = source.userData.evaluatedGeometry;
      const geometry = sourceEvaluated?.clone?.() || this.geometryFromHem(hem, { treeKind: isTreeObject(source) ? source.userData.bl3ndTreeKind : null, surfacePattern: source.userData.bl3ndSurfacePattern || null, textureScale: source.userData.bl3ndTextureScale || 1, textureSpaceOffset: source.userData.bl3ndTextureSpaceOffset || null, uvMapping: source.userData.bl3ndUVMapping || null, uvBounds: source.userData.bl3ndUVBounds || null, uvTransform: source.userData.bl3ndUVTransform || null, uvCornerOverrides: source.userData.bl3ndUVCornerOverrides || null, faceMaterialIndices: source.userData.bl3ndFaceMaterialSignature === faceMaterialTopologySignature(sourceHem) ? source.userData.bl3ndFaceMaterialIndices || null : null, materialCount: Array.isArray(source.material) ? source.material.length : 1, inheritActive: false });
      const sourceMaterial = source.material;
      const material = Array.isArray(sourceMaterial)
        ? sourceMaterial.map(item => item?.clone?.() || item)
        : sourceMaterial?.clone?.() || DEFAULT_MATERIAL();
      for (const item of Array.isArray(material) ? material : [material]) {
        if (item) { item.side = THREE.DoubleSide; item.needsUpdate = true; }
      }
      const duplicate = new THREE.Mesh(geometry, material);
      duplicate.name = makeDuplicateObjectName(source.name, names);
      names.add(duplicate.name);
      duplicate.position.copy(source.position);
      duplicate.quaternion.copy(source.quaternion);
      duplicate.scale.copy(source.scale);
      duplicate.visible = true;
      duplicate.userData.bl3ndConstraintObjectId = this.allocateConstraintObjectId();
      const duplicateVertexGroups = this.getVertexGroupState(source);
      if (duplicateVertexGroups && (duplicateVertexGroups.groups.length || duplicateVertexGroups.invalidated)) {
        duplicate.userData.bl3ndVertexGroups = normalizeVertexGroupState(
          duplicateVertexGroups, hem.positions.length, getVertexGroupTopologySignature(hem)
        );
      }
      const duplicateConstraints = this.getObjectConstraints(source);
      if (duplicateConstraints.length) duplicate.userData.bl3ndObjectConstraints = duplicateConstraints.map(record => ({ ...record, axes: { ...record.axes }, offset: record.offset ? { position: record.offset.position.slice(), quaternion: record.offset.quaternion.slice(), scale: record.offset.scale.slice() } : null, limits: record.limits ? { min: record.limits.min.slice(), max: record.limits.max.slice(), useMin: { ...record.limits.useMin }, useMax: { ...record.limits.useMax } } : null, childOfInverseMatrix: record.childOfInverseMatrix ? record.childOfInverseMatrix.slice() : null }));
      const duplicateDrivers = this.getObjectPropertyDrivers(source);
      if (duplicateDrivers.length) duplicate.userData.bl3ndPropertyDrivers = duplicateDrivers.map(record => ({ ...record }));
      const duplicateConstraintBase = normalizeConstraintTransform(source.userData?.bl3ndConstraintBaseTransform);
      if (duplicateConstraintBase) duplicate.userData.bl3ndConstraintBaseTransform = duplicateConstraintBase;
      duplicate.userData.bl3ndTextureScale = normalizeEnvironmentTextureScale(source.userData.bl3ndTextureScale, 1);
      if (source.userData.bl3ndTextureSpaceOffset) duplicate.userData.bl3ndTextureSpaceOffset = normalizeTextureSpaceOffset(source.userData.bl3ndTextureSpaceOffset);
      if (['planar', 'box', 'cylinder', 'sphere', 'smart'].includes(source.userData.bl3ndUVMapping)) {
        duplicate.userData.bl3ndUVMapping = source.userData.bl3ndUVMapping;
        duplicate.userData.bl3ndUVBounds = source.userData.bl3ndUVMapping === 'box' ? normalizeBoxUVBounds(source.userData.bl3ndUVBounds)
          : source.userData.bl3ndUVMapping === 'cylinder' ? normalizeCylinderUVBounds(source.userData.bl3ndUVBounds)
            : source.userData.bl3ndUVMapping === 'sphere' ? normalizeSphereUVBounds(source.userData.bl3ndUVBounds)
              : normalizePlanarUVBounds(source.userData.bl3ndUVBounds);
      }
      if (source.userData.bl3ndUVSmartStats && source.userData.bl3ndUVMapping === 'smart') duplicate.userData.bl3ndUVSmartStats = { ...source.userData.bl3ndUVSmartStats };
      const duplicateUVTransform = normalizeUVTransform(source.userData.bl3ndUVTransform);
      if (!isDefaultUVTransform(duplicateUVTransform)) duplicate.userData.bl3ndUVTransform = duplicateUVTransform;
      const hasUVTopologyAnnotations = Boolean(source.userData.bl3ndUVCornerOverrides || source.userData.bl3ndUVSeamEdges || source.userData.bl3ndUVPinnedTriangles || source.userData.bl3ndUVVertexPins);
      const duplicateTopologySignature = hasUVTopologyAnnotations ? getUVCornerTopologySignature(hem) : null;
      if (source.userData.bl3ndUVCornerOverrides && source.userData.bl3ndUVCornerSignature === duplicateTopologySignature) {
        duplicate.userData.bl3ndUVCornerOverrides = [...source.userData.bl3ndUVCornerOverrides];
        duplicate.userData.bl3ndUVCornerSignature = source.userData.bl3ndUVCornerSignature;
      }
      if (source.userData.bl3ndUVSeamEdges && source.userData.bl3ndUVSeamSignature === duplicateTopologySignature) {
        duplicate.userData.bl3ndUVSeamEdges = normalizeUVSeamEdges(source.userData.bl3ndUVSeamEdges, hem);
        duplicate.userData.bl3ndUVSeamSignature = duplicateTopologySignature;
      }
      if (source.userData.bl3ndUVPinnedTriangles && source.userData.bl3ndUVPinSignature === duplicateTopologySignature) {
        const duplicateTriangleCount = Math.floor(hem.toBufferGeometry().indices.length / 3);
        const duplicatePins = normalizeUVPinnedTriangles(source.userData.bl3ndUVPinnedTriangles, duplicateTriangleCount);
        if (duplicatePins.length) {
          duplicate.userData.bl3ndUVPinnedTriangles = duplicatePins;
          duplicate.userData.bl3ndUVPinSignature = duplicateTopologySignature;
        }
      }
      if (source.userData.bl3ndUVVertexPins && source.userData.bl3ndUVVertexPinSignature === duplicateTopologySignature) {
        const duplicateBuffers = hem.toBufferGeometry();
        const duplicatePins = normalizeUVVertexPins(source.userData.bl3ndUVVertexPins, duplicateBuffers.indices.length, duplicateBuffers.positions.length / 3)
          .filter(pin => Number(duplicateBuffers.indices[pin.cornerIndex]) === pin.vertex);
        if (duplicatePins.length) {
          duplicate.userData.bl3ndUVVertexPins = duplicatePins;
          duplicate.userData.bl3ndUVVertexPinSignature = duplicateTopologySignature;
        }
      }
      duplicate.castShadow = source.castShadow;
      duplicate.receiveShadow = source.receiveShadow;
      if (source.userData.bl3ndEnvironmentType === 'ground') {
        duplicate.userData.bl3ndEnvironmentType = 'ground';
        duplicate.userData.bl3ndGroundBaseSize = Number(source.userData.bl3ndGroundBaseSize) || GROUND_DEFAULT_SIZE;
        duplicate.userData.bl3ndGroundTerrainShape = normalizeGroundTerrainShape(source.userData.bl3ndGroundTerrainShape);
        duplicate.userData.bl3ndGroundTerrainHeight = Number.isFinite(Number(source.userData.bl3ndGroundTerrainHeight)) ? Number(source.userData.bl3ndGroundTerrainHeight) : getGroundTerrainDefaults(duplicate.userData.bl3ndGroundTerrainShape).height;
        duplicate.userData.bl3ndGroundSurfacePreset = normalizeGroundSurfacePreset(source.userData.bl3ndGroundSurfacePreset);
        duplicate.userData.bl3ndGroundSurfacePattern = normalizeEnvironmentPattern(source.userData.bl3ndGroundSurfacePattern, 'soil');
        const groundLayers = normalizeGroundSurfaceLayerSettings(source.userData.bl3ndGroundSurfaceLayerProfile, source.userData.bl3ndGroundSurfaceLayerStrength);
        duplicate.userData.bl3ndGroundSurfaceLayerProfile = groundLayers.profile;
        duplicate.userData.bl3ndGroundSurfaceLayerStrength = groundLayers.strength;
        duplicate.userData.bl3ndGroundSurfaceLayerControls = normalizeGroundSurfaceLayerControls(source.userData.bl3ndGroundSurfaceLayerControls);
        duplicate.userData.bl3ndGroundSurfaceLayerPaintMasks = normalizeGroundSurfacePaintMasks(
          source.userData.bl3ndGroundSurfaceLayerPaintMasks, source.userData.bl3ndGroundSurfaceLayerPaintMask
        );
        duplicate.userData.bl3ndGroundSurfaceLayerPaintMask = getGroundSurfacePaintMask(
          duplicate.userData.bl3ndGroundSurfaceLayerPaintMasks, groundLayers.profile
        );
        duplicate.userData.bl3ndGroundCoverSettings = normalizeGroundCoverSettings(source.userData.bl3ndGroundCoverSettings);
        const sourceBaseMap = source.userData.bl3ndGroundSurfaceLayerSourceMap || source.material?.map;
        const sourceRoughnessMap = source.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap || groundMaterialList(source)[0]?.roughnessMap;
        const sourceNormalMap = source.userData.bl3ndGroundSurfaceLayerSourceNormalMap || groundMaterialList(source)[0]?.normalMap;
        duplicate.userData.bl3ndGroundSurfaceLayerSourceMap = sourceBaseMap || null;
        duplicate.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = sourceRoughnessMap || null;
        duplicate.userData.bl3ndGroundSurfaceLayerSourceNormalMap = sourceNormalMap || null;
        if (sourceBaseMap || sourceRoughnessMap || sourceNormalMap) for (const target of groundMaterialList(duplicate)) {
          target.map = sourceBaseMap || null;
          target.roughnessMap = sourceRoughnessMap || null;
          target.normalMap = sourceNormalMap || null;
        }
        this.updateMesh(duplicate);
      } else if (source.userData.bl3ndEnvironmentType === 'water') {
        duplicate.userData.bl3ndEnvironmentType = 'water';
        duplicate.userData.bl3ndWaterBaseSize = Number(source.userData.bl3ndWaterBaseSize) || WATER_DEFAULT_SIZE;
        const waterAnimation = readWaterAnimationSettings(source);
        duplicate.userData.bl3ndWaterAnimated = waterAnimation?.enabled ?? WATER_ANIMATION_DEFAULT_ENABLED;
        duplicate.userData.bl3ndWaterWaveSpeed = waterAnimation?.speed ?? WATER_ANIMATION_DEFAULT_SPEED;
        duplicate.userData.bl3ndWaterFoamStrength = waterAnimation?.foamStrength ?? WATER_FOAM_DEFAULT_STRENGTH;
        duplicate.userData.bl3ndWaterShorelineFoamStrength = waterAnimation?.shorelineFoamStrength ?? WATER_SHORELINE_FOAM_DEFAULT_STRENGTH;
        duplicate.userData.bl3ndWaterShorelineFoamWidth = waterAnimation?.shorelineFoamWidth ?? WATER_SHORELINE_FOAM_DEFAULT_WIDTH;
        duplicate.userData.bl3ndWaterShorelineFoamPatchScale = waterAnimation?.shorelineFoamPatchScale ?? WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE;
        duplicate.userData.bl3ndWaterCurrentDirection = waterAnimation?.currentDirection ?? WATER_CURRENT_DEFAULT_DIRECTION;
        duplicate.userData.bl3ndWaterCurrentStrength = waterAnimation?.currentStrength ?? WATER_CURRENT_DEFAULT_STRENGTH;
        duplicate.userData.bl3ndWaterWaveChoppiness = waterAnimation?.waveChoppiness ?? WATER_WAVE_CHOPPINESS_DEFAULT;
        duplicate.userData.bl3ndWaterWaveLength = waterAnimation?.waveLength ?? WATER_WAVE_LENGTH_DEFAULT;
        duplicate.userData.bl3ndWaterWaveProfileSharpness = waterAnimation?.waveProfileSharpness ?? WATER_WAVE_PROFILE_SHARPNESS_DEFAULT;
        duplicate.userData.bl3ndWaterWaveDirection = waterAnimation?.waveDirection ?? WATER_WAVE_DIRECTION_DEFAULT;
        duplicate.userData.bl3ndWaterWaveAmplitude = waterAnimation?.waveAmplitude ?? WATER_WAVE_AMPLITUDE_DEFAULT;
        duplicate.userData.bl3ndWaterWaveTurbulence = waterAnimation?.waveTurbulence ?? WATER_WAVE_TURBULENCE_DEFAULT;
        duplicate.userData.bl3ndWaterWavePhaseOffset = waterAnimation?.wavePhaseOffset ?? WATER_WAVE_PHASE_OFFSET_DEFAULT;
        duplicate.castShadow = false;
        duplicate.receiveShadow = true;
      }
      else if (isStructureObject(source)) {
        duplicate.userData.bl3ndEnvironmentType = 'structure';
        duplicate.userData.bl3ndStructureKind = source.userData.bl3ndStructureKind;
        duplicate.userData.bl3ndStructureBaseDimensions = { ...source.userData.bl3ndStructureBaseDimensions };
        duplicate.castShadow = true;
        duplicate.receiveShadow = true;
      }
      else if (isTreeObject(source)) {
        duplicate.userData.bl3ndEnvironmentType = 'tree';
        duplicate.userData.bl3ndTreeKind = source.userData.bl3ndTreeKind;
        duplicate.userData.bl3ndSurfacePattern = 'bark';
        setVegetationWindSettings(duplicate, readVegetationWindSettings(source));
        duplicate.userData.bl3ndVegetationWindSeed = deriveVegetationWindSeed(duplicate);
        duplicate.castShadow = true;
        duplicate.receiveShadow = true;
      }
      else if (isGrassObject(source)) {
        duplicate.userData.bl3ndEnvironmentType = 'grass';
        duplicate.userData.bl3ndGrassSeed = Number(source.userData.bl3ndGrassSeed) >>> 0;
        duplicate.userData.bl3ndSurfacePattern = 'foliage';
        setVegetationWindSettings(duplicate, readVegetationWindSettings(source));
        duplicate.userData.bl3ndVegetationWindSeed = deriveVegetationWindSeed(duplicate);
      }
      else if (isFlowerObject(source)) {
        duplicate.userData.bl3ndEnvironmentType = 'flower';
        duplicate.userData.bl3ndFlowerKind = source.userData.bl3ndFlowerKind;
        duplicate.userData.bl3ndFlowerSeed = Number(source.userData.bl3ndFlowerSeed) >>> 0;
        duplicate.userData.bl3ndSurfacePattern = 'foliage';
        setVegetationWindSettings(duplicate, readVegetationWindSettings(source));
        duplicate.userData.bl3ndVegetationWindSeed = deriveVegetationWindSeed(duplicate);
        duplicate.castShadow = true;
        duplicate.receiveShadow = true;
      }
      else if (isRockObject(source)) {
        duplicate.userData.bl3ndEnvironmentType = 'rock';
        duplicate.userData.bl3ndRockKind = source.userData.bl3ndRockKind;
        duplicate.userData.bl3ndRockSeed = Number(source.userData.bl3ndRockSeed) >>> 0;
        duplicate.userData.bl3ndSurfacePattern = 'stone';
        duplicate.castShadow = true;
        duplicate.receiveShadow = true;
      }
      if (source.userData.bl3ndSurfacePattern && !duplicate.userData.bl3ndSurfacePattern) {
        duplicate.userData.bl3ndSurfacePattern = source.userData.bl3ndSurfacePattern;
      }
      duplicate.frustumCulled = source.frustumCulled;
      duplicate.renderOrder = source.renderOrder;
      const modifiers = source.userData.modifiers || [];
      duplicate.userData.hem = hem;
      const duplicateKeyframes = normalizeTransformKeyframes(source.userData?.bl3ndTransformKeyframes);
      if (duplicateKeyframes.length) duplicate.userData.bl3ndTransformKeyframes = duplicateKeyframes;
      const duplicateTransformActionPlayback = normalizeAnimationActionPlayback(source.userData?.bl3ndTransformActionPlayback);
      if (duplicateTransformActionPlayback && duplicateKeyframes.length) duplicate.userData.bl3ndTransformActionPlayback = duplicateTransformActionPlayback;
      const duplicateMaterialTracks = this.getMaterialAnimationTracks(source);
      if (duplicateMaterialTracks.length) duplicate.userData.bl3ndMaterialAnimationTracks = duplicateMaterialTracks;
      const duplicateMaterialActionPlayback = normalizeMaterialActionPlaybacks(source.userData?.bl3ndMaterialActionPlayback, materialTargets(material).length, duplicateMaterialTracks.map(track => track.slotIndex));
      if (duplicateMaterialActionPlayback.length) duplicate.userData.bl3ndMaterialActionPlayback = duplicateMaterialActionPlayback;
      const duplicateNlaTracks = normalizeAnimationNLATracks(source.userData?.bl3ndAnimationNLATracks, this.getAnimationActions(), materialTargets(material).length);
      if (duplicateNlaTracks.length) duplicate.userData.bl3ndAnimationNLATracks = duplicateNlaTracks;
      if (source.userData.bl3ndFaceMaterialSignature === faceMaterialTopologySignature(sourceHem) &&
          Array.isArray(source.userData.bl3ndFaceMaterialIndices) && source.userData.bl3ndFaceMaterialIndices.length === hem.faces.length) {
        duplicate.userData.bl3ndFaceMaterialIndices = source.userData.bl3ndFaceMaterialIndices.slice();
        duplicate.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(hem);
      }
      duplicate.userData.modifiers = JSON.parse(JSON.stringify(modifiers));
      duplicate.userData.bl3ndCollectionId = resolveSceneCollectionId(this.collections, source.userData?.bl3ndCollectionId, this.activeCollectionId);
      duplicate.userData.baseMaterialColor = source.userData.baseMaterialColor ?? material?.color?.getHex?.() ?? 0xc8cbd0;
      if (sourceEvaluated) duplicate.userData.evaluatedGeometry = geometry;
      this.content.add(duplicate);
      this.objects.push(duplicate);
      return duplicate;
    });

    const duplicateBySource = new Map(sources.map((source, index) => [source, duplicates[index]]));
    for (let index = 0; index < sources.length; index++) {
      const source = sources[index];
      const duplicate = duplicates[index];
      const parent = duplicateBySource.get(source.parent) || (this.objects.includes(source.parent) ? source.parent : this.content);
      parent.add(duplicate);
    }

    this.mode = 'object';
    this.selectedObjects = new Set(duplicates);
    this.activeObject = duplicates.at(-1) || null;
    this.syncObjectSelectionAppearance();
    this.applyArmatureSkinning();
    return duplicates;
  }


  separateSelectedFaces() {
    if (this.mode !== 'edit') {
      return { changed: false, reason: 'Enter Edit Mode on one or more selected editable meshes before separating geometry.' };
    }

    const group = separateSelectedFaceGroup(this.getEditModeMeshes(), this.selectionMode);
    if (!group.changed) return group;
    const copiedTrackCount = group.records.reduce((count, record) => count +
      (normalizeTransformKeyframes(record.source.userData?.bl3ndTransformKeyframes).length ? 1 : 0) +
      this.getMaterialAnimationTracks(record.source).length +
      normalizeAnimationNLATracks(record.source.userData?.bl3ndAnimationNLATracks, this.getAnimationActions(), materialTargets(record.source.material).length).length, 0);
    if (this.getAnimationTrackCount() + copiedTrackCount > ANIMATION_MAX_TRACKS) {
      return { changed: false, reason: `Separate Selection would exceed the ${ANIMATION_MAX_TRACKS}-track scene animation limit. Remove unused animation tracks first.` };
    }
    const copiedDriverCount = group.records.reduce((count, record) => count + this.getObjectPropertyDrivers(record.source).length, 0);
    if (this.getPropertyDriverCount() + copiedDriverCount > PROPERTY_DRIVER_LIMITS.sceneTotal) {
      return { changed: false, reason: `Separate Selection would exceed the ${PROPERTY_DRIVER_LIMITS.sceneTotal}-driver scene limit. Remove unused property drivers first.` };
    }

    const buildObject = (record, availableObjects) => {
      const source = record.source;
      const split = record.split;
      const sourceMaterial = source.material;
      const sourceMaterialCount = Array.isArray(sourceMaterial) ? sourceMaterial.length : 1;
      const sourceFaceMaterialIndices = source.userData.bl3ndFaceMaterialSignature === faceMaterialTopologySignature(record.sourceHem) &&
        Array.isArray(source.userData.bl3ndFaceMaterialIndices) && source.userData.bl3ndFaceMaterialIndices.length === record.sourceHem.faces.length
        ? source.userData.bl3ndFaceMaterialIndices : null;
      if (sourceFaceMaterialIndices) {
        split.separatedMaterialIndices = split.selectedFaceIds.map(id => sourceFaceMaterialIndices[id]);
        split.remainingMaterialIndices = split.remainingFaceIds.map(id => sourceFaceMaterialIndices[id]);
        source.userData.bl3ndFaceMaterialIndices = split.remainingMaterialIndices.slice();
        source.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(split.remaining);
      }
      if (source.userData?.bl3ndVertexGroups) {
        const sourceGroups = this.getVertexGroupState(source);
        split.separatedVertexGroups = remapVertexGroupStateForFaces(sourceGroups, record.sourceHem, split.selectedFaceIds, split.separated);
        split.remainingVertexGroups = remapVertexGroupStateForFaces(sourceGroups, record.sourceHem, split.remainingFaceIds, split.remaining);
      }
      const material = Array.isArray(sourceMaterial)
        ? sourceMaterial.map(item => item?.clone?.() || item)
        : sourceMaterial?.clone?.() || DEFAULT_MATERIAL();
      let geometry = null;
      try {
        for (const item of Array.isArray(material) ? material : [material]) {
          if (item) { item.side = THREE.DoubleSide; item.needsUpdate = true; }
        }

        geometry = this.geometryFromHem(split.separated, {
          treeKind: isTreeObject(source) ? source.userData.bl3ndTreeKind : null,
          surfacePattern: source.userData.bl3ndSurfacePattern || null,
          textureScale: source.userData.bl3ndTextureScale || 1,
          textureSpaceOffset: source.userData.bl3ndTextureSpaceOffset || null,
          uvMapping: source.userData.bl3ndUVMapping || null,
          uvBounds: source.userData.bl3ndUVBounds || null,
          uvTransform: source.userData.bl3ndUVTransform || null,
          faceMaterialIndices: split.separatedMaterialIndices || null,
          materialCount: sourceMaterialCount,
          inheritActive: false
        });
        const separated = new THREE.Mesh(geometry, material);
        const baseObjectName = String(source.name || 'Object').replace(/\.\d{3,}$/, '');
        separated.name = makeUniqueObjectName(`${baseObjectName}.001`, availableObjects);
        if (!separated.name) throw new Error(`${source.name || 'A selected mesh'} could not receive a unique object name.`);
        separated.position.copy(source.position);
        separated.quaternion.copy(source.quaternion);
        separated.scale.copy(source.scale);
        separated.visible = true;
        separated.castShadow = source.castShadow;
        separated.receiveShadow = source.receiveShadow;
        separated.frustumCulled = source.frustumCulled;
        separated.renderOrder = source.renderOrder;
        separated.userData.hem = split.separated;
        if (split.separatedVertexGroups && (split.separatedVertexGroups.groups.length || split.separatedVertexGroups.invalidated)) {
          separated.userData.bl3ndVertexGroups = split.separatedVertexGroups;
        }
        separated.userData.bl3ndConstraintObjectId = this.allocateConstraintObjectId();
        const inheritedConstraints = this.getObjectConstraints(source);
        if (inheritedConstraints.length) separated.userData.bl3ndObjectConstraints = inheritedConstraints.map(record => ({ ...record, axes: { ...record.axes }, offset: record.offset ? { position: record.offset.position.slice(), quaternion: record.offset.quaternion.slice(), scale: record.offset.scale.slice() } : null, limits: record.limits ? { min: record.limits.min.slice(), max: record.limits.max.slice(), useMin: { ...record.limits.useMin }, useMax: { ...record.limits.useMax } } : null, childOfInverseMatrix: record.childOfInverseMatrix ? record.childOfInverseMatrix.slice() : null }));
        const inheritedDrivers = this.getObjectPropertyDrivers(source);
        if (inheritedDrivers.length) separated.userData.bl3ndPropertyDrivers = inheritedDrivers.map(record => ({ ...record }));
        const inheritedConstraintBase = normalizeConstraintTransform(source.userData?.bl3ndConstraintBaseTransform);
        if (inheritedConstraintBase) separated.userData.bl3ndConstraintBaseTransform = inheritedConstraintBase;
        const inheritedTransformKeyframes = normalizeTransformKeyframes(source.userData?.bl3ndTransformKeyframes);
        if (inheritedTransformKeyframes.length) separated.userData.bl3ndTransformKeyframes = inheritedTransformKeyframes;
        const inheritedTransformActionPlayback = normalizeAnimationActionPlayback(source.userData?.bl3ndTransformActionPlayback);
        if (inheritedTransformActionPlayback && inheritedTransformKeyframes.length) separated.userData.bl3ndTransformActionPlayback = inheritedTransformActionPlayback;
        const inheritedMaterialTracks = this.getMaterialAnimationTracks(source);
        if (inheritedMaterialTracks.length) separated.userData.bl3ndMaterialAnimationTracks = inheritedMaterialTracks;
        const inheritedMaterialActionPlayback = normalizeMaterialActionPlaybacks(source.userData?.bl3ndMaterialActionPlayback, materialTargets(material).length, inheritedMaterialTracks.map(track => track.slotIndex));
        if (inheritedMaterialActionPlayback.length) separated.userData.bl3ndMaterialActionPlayback = inheritedMaterialActionPlayback;
        const inheritedNlaTracks = normalizeAnimationNLATracks(source.userData?.bl3ndAnimationNLATracks, this.getAnimationActions(), materialTargets(material).length);
        if (inheritedNlaTracks.length) separated.userData.bl3ndAnimationNLATracks = inheritedNlaTracks;
        if (split.separatedMaterialIndices) {
          separated.userData.bl3ndFaceMaterialIndices = split.separatedMaterialIndices.slice();
          separated.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(split.separated);
        }
        separated.userData.modifiers = JSON.parse(JSON.stringify(source.userData.modifiers || []));
        separated.userData.baseMaterialColor = source.userData.baseMaterialColor ??
          (Array.isArray(material) ? material[0]?.color?.getHex?.() : material?.color?.getHex?.()) ?? 0xc8cbd0;
        separated.userData.selectionLocked = false;
        separated.userData.bl3ndCollectionId = resolveSceneCollectionId(this.collections, source.userData?.bl3ndCollectionId, this.activeCollectionId);
        separated.userData.bl3ndTextureScale = normalizeEnvironmentTextureScale(source.userData.bl3ndTextureScale, 1);
        if (source.userData.bl3ndTextureSpaceOffset) {
          separated.userData.bl3ndTextureSpaceOffset = normalizeTextureSpaceOffset(source.userData.bl3ndTextureSpaceOffset);
        }
        if (['planar', 'box', 'cylinder', 'sphere', 'smart'].includes(source.userData.bl3ndUVMapping)) {
          separated.userData.bl3ndUVMapping = source.userData.bl3ndUVMapping;
          separated.userData.bl3ndUVBounds = source.userData.bl3ndUVMapping === 'box' ? normalizeBoxUVBounds(source.userData.bl3ndUVBounds)
            : source.userData.bl3ndUVMapping === 'cylinder' ? normalizeCylinderUVBounds(source.userData.bl3ndUVBounds)
              : source.userData.bl3ndUVMapping === 'sphere' ? normalizeSphereUVBounds(source.userData.bl3ndUVBounds)
                : normalizePlanarUVBounds(source.userData.bl3ndUVBounds);
        }
        const separatedUVTransform = normalizeUVTransform(source.userData.bl3ndUVTransform);
        if (!isDefaultUVTransform(separatedUVTransform)) separated.userData.bl3ndUVTransform = separatedUVTransform;
        if (isTreeObject(source)) {
          separated.userData.bl3ndEnvironmentType = 'tree';
          separated.userData.bl3ndTreeKind = source.userData.bl3ndTreeKind;
        }
        if (source.userData.bl3ndSurfacePattern) separated.userData.bl3ndSurfacePattern = source.userData.bl3ndSurfacePattern;
        return separated;
      } catch (error) {
        geometry?.dispose?.();
        for (const item of Array.isArray(material) ? material : [material]) item?.dispose?.();
        throw error;
      }
    };

    const committed = commitSeparatedFaceGroup(this, group.records, buildObject);
    if (!committed.changed) return committed;
    for (const record of group.records) {
      if (record.split.remainingVertexGroups) {
        const source = record.source;
        if (record.split.remainingVertexGroups.groups.length || record.split.remainingVertexGroups.invalidated) {
          source.userData.bl3ndVertexGroups = record.split.remainingVertexGroups;
        } else delete source.userData.bl3ndVertexGroups;
      }
    }
    return {
      ...committed,
      selectionMode: group.selectionMode,
      meshCount: group.meshCount,
      objectCount: group.meshCount,
      selectedFaceCount: group.selectedFaceCount,
      remainingFaceCount: group.remainingFaceCount,
      selectedElementCount: group.selectedElementCount,
      duplicatedBoundaryVertices: group.duplicatedBoundaryVertices
    };
  }

  getDeleteAnimationBlockReason(targets = null) {
    const selected = Array.isArray(targets) ? targets.slice() : this.getSelectedObjects();
    if (!selected.length && this.activeObject) selected.push(this.activeObject);
    if (!selected.length) return null;
    const targetSet = new Set(selected);
    const animatedSurvivor = this.objects.find(object => !targetSet.has(object) &&
      selected.some(parent => isObjectAncestor(parent, object) && (
        normalizeTransformKeyframes(parent.userData?.bl3ndTransformKeyframes).length ||
        normalizeTransformKeyframes(object.userData?.bl3ndTransformKeyframes).length
      )));
    return animatedSurvivor
      ? `Deleting this parent would detach the animated child “${animatedSurvivor.name || 'Object'}” from its keyed local coordinate space. Remove the child track or keep the hierarchy intact.`
      : null;
  }

  deleteActiveObject() {
    const targets = this.getSelectedObjects();
    if (!targets.length && this.activeObject) targets.push(this.activeObject);
    if (!targets.length || this.getDeleteAnimationBlockReason(targets)) return false;
    const targetSet = new Set(targets);
    const detachPlans = [];
    this.content.updateMatrixWorld(true);
    for (const mesh of this.objects) {
      if (targetSet.has(mesh) || !targetSet.has(mesh.parent)) continue;
      let destination = mesh.parent?.parent || this.content;
      while (destination && targetSet.has(destination)) destination = destination.parent || this.content;
      if (!destination || !destination.isObject3D) destination = this.content;
      const transform = getWorldPreservingLocalTransform(mesh, destination);
      if (!transform) return false;
      detachPlans.push({ mesh, destination });
    }
    const originals = detachPlans.map(plan => ({
      mesh: plan.mesh, parent: plan.mesh.parent,
      position: plan.mesh.position.clone(), quaternion: plan.mesh.quaternion.clone(), scale: plan.mesh.scale.clone()
    }));
    try {
      for (const plan of detachPlans) plan.destination.attach(plan.mesh);
    } catch {
      for (const entry of originals) {
        try {
          (entry.parent || this.content).add(entry.mesh);
          entry.mesh.position.copy(entry.position);
          entry.mesh.quaternion.copy(entry.quaternion);
          entry.mesh.scale.copy(entry.scale);
          entry.mesh.updateMatrixWorld(true);
        } catch { /* restore all remaining children */ }
      }
      return false;
    }
    for (const mesh of targets) {
      this.removeSelectionHelper(mesh);
      mesh.removeFromParent();
      clearGroundSurfaceLayerMap(mesh, { fallbackVertexColors: false });
      mesh.geometry?.dispose?.();
      this.selectedObjects.delete(mesh);
    }
    const removedConstraintIds = new Set(targets.map(mesh => String(mesh.userData?.bl3ndConstraintObjectId || '')).filter(Boolean));
    for (const survivor of this.objects) {
      if (targetSet.has(survivor)) continue;
      const constraints = this.getObjectConstraints(survivor);
      const nextConstraints = constraints.filter(record => !removedConstraintIds.has(record.targetObjectId));
      if (nextConstraints.length !== constraints.length) {
        if (nextConstraints.length) survivor.userData.bl3ndObjectConstraints = nextConstraints;
        else {
          delete survivor.userData.bl3ndObjectConstraints;
          this.restoreObjectConstraintBase(survivor);
          delete survivor.userData.bl3ndConstraintBaseTransform;
          this._constraintLastApplied.delete?.(survivor);
          this._constraintEvaluationBase.delete?.(survivor);
        }
      }
    }
    this.objects = this.objects.filter(item => !targetSet.has(item));
    // Prune drivers whose source mesh was deleted and restore their last driven baseline.
    this.applyTransformConstraints();
    let removedIKController = false;
    this.armatures = this.armatures.map(armature => {
      let armatureChanged = false;
      const constraints = (armature.ikConstraints || []).map(constraint => {
        const targetRemoved = removedConstraintIds.has(constraint.targetObjectId);
        const poleRemoved = removedConstraintIds.has(constraint.poleObjectId);
        if (!targetRemoved && !poleRemoved) return constraint;
        armatureChanged = true;
        removedIKController = true;
        return {
          ...constraint,
          targetObjectId: targetRemoved ? null : constraint.targetObjectId,
          poleObjectId: poleRemoved ? null : constraint.poleObjectId
        };
      });
      return armatureChanged ? (normalizeArmatureRecord({ ...armature, ikConstraints: constraints }) || armature) : armature;
    });
    if (removedIKController) this.applyArmatureBoneAnimation(this.currentAnimationFrame || 1);
    const nextActive = this.objects.at(-1) || null;
    this.selectedObjects = new Set(nextActive ? [nextActive] : []);
    this.activeSelectionKind = 'mesh';
    this.setActive(nextActive, { preserveSelection: true });
    return true;
  }

  /**
   * Join selected ordinary editable meshes into the active object. Source
   * geometry is transformed into active-local coordinates and remains
   * disconnected; source vertices are never implicitly welded.
   */
  joinSelectedObjects() {
    if (this.mode !== 'object') return { changed: false, reason: 'Switch to Object Mode before joining objects.' };
    const plan = buildJoinObjectsCandidate({
      objects: this.objects,
      selectedObjects: this.selectedObjects,
      activeObject: this.activeObject
    });
    if (!plan.changed) return plan;
    const joinedTargetIds = new Set(plan.targets.map(object => this.getConstraintObjectId(object)));
    const constraintOwner = this.objects.find(object => this.getObjectConstraints(object).some(record => joinedTargetIds.has(record.targetObjectId)));
    if (plan.targets.some(object => this.getObjectConstraints(object).length) || constraintOwner) {
      return { changed: false, reason: 'Join Objects is unavailable while a participating mesh is constrained or is a constraint target. Remove or retarget those constraints first.' };
    }
    const driverOwner = this.objects.find(object => this.getObjectPropertyDrivers(object).some(record => joinedTargetIds.has(record.sourceObjectId)));
    if (plan.targets.some(object => this.getObjectPropertyDrivers(object).length) || driverOwner) {
      return { changed: false, reason: 'Join Objects is unavailable while a participating mesh owns property drivers or is a driver source. Remove or retarget those drivers first.' };
    }
    const weightedSource = plan.targets.find(object => this.getVertexGroupState(object)?.groups.length);
    if (weightedSource) return { changed: false, reason: `Join Objects cannot merge vertex-group weights from “${weightedSource.name || 'Object'}” yet. Keep weighted meshes separate until the skinning stage can merge bone bindings safely.` };
    const animatedMaterialSource = plan.targets.find(object => this.getMaterialAnimationTracks(object).length);
    if (animatedMaterialSource) return { changed: false, reason: `Join Objects cannot merge material-slot animation from “${animatedMaterialSource.name || 'Object'}”. Remove its material keys or keep the object separate.` };
    const animatedSource = plan.targets.find(object => object !== plan.activeObject && normalizeTransformKeyframes(object.userData?.bl3ndTransformKeyframes).length);
    if (animatedSource) return { changed: false, reason: `Join Objects cannot merge the independent animation track on “${animatedSource.name || 'Object'}”. Remove that track or keep the object separate.` };
    const animatedChild = plan.childPlans.find(({ child }) => normalizeTransformKeyframes(child.userData?.bl3ndTransformKeyframes).length);
    if (animatedChild) return { changed: false, reason: `Join Objects cannot reparent the animated child “${animatedChild.child.name || 'Object'}” into a different local coordinate space. Keep it under its current parent.` };

    let joinedGeometry = null;
    const joinedMaterials = [];
    try {
      for (const sourceMaterial of plan.materials) {
        const clone = sourceMaterial.clone();
        clone.side = THREE.DoubleSide;
        clone.needsUpdate = true;
        joinedMaterials.push(clone);
      }
      plan.candidate.setSelectionMode(this.selectionMode || 'face');
      plan.candidate.clearSelection();
      joinedGeometry = this.geometryFromHem(plan.candidate, {
        faceMaterialIndices: plan.faceMaterialIndices,
        materialCount: joinedMaterials.length,
        inheritActive: false
      });
    } catch (error) {
      joinedGeometry?.dispose?.();
      for (const material of joinedMaterials) { try { material.dispose?.(); } catch { /* continue cleanup */ } }
      return { changed: false, reason: `Could not build the joined mesh: ${error?.message || String(error)}` };
    }

    const active = plan.activeObject;
    const originalObjects = this.objects.slice();
    const originalSelection = this.selectedObjects;
    const originalActive = this.activeObject;
    const originalMode = this.mode;
    const originalSelectionKind = this.activeSelectionKind;
    const activeOriginal = {
      hem: active.userData.hem,
      geometry: active.geometry,
      material: active.material,
      faceMaterialIndices: active.userData.bl3ndFaceMaterialIndices,
      faceMaterialSignature: active.userData.bl3ndFaceMaterialSignature,
      baseMaterialColor: active.userData.baseMaterialColor,
      hadBaseMaterialColor: Object.prototype.hasOwnProperty.call(active.userData, 'baseMaterialColor'),
      hadFaceMaterialIndices: Object.prototype.hasOwnProperty.call(active.userData, 'bl3ndFaceMaterialIndices'),
      hadFaceMaterialSignature: Object.prototype.hasOwnProperty.call(active.userData, 'bl3ndFaceMaterialSignature')
    };
    const childOriginals = plan.childPlans.map(({ child }) => ({
      child, parent: child.parent,
      position: child.position.clone(), quaternion: child.quaternion.clone(), scale: child.scale.clone()
    }));
    const sourceOriginals = plan.targets.map(source => ({
      source, parent: source.parent, geometry: source.geometry,
      material: source.material
    }));
    const originalParents = [...new Set([
      active,
      ...sourceOriginals.map(snapshot => snapshot.parent).filter(Boolean),
      ...childOriginals.map(snapshot => snapshot.parent).filter(Boolean)
    ])].map(parent => ({ parent, children: parent.children.slice() }));

    try {
      active.userData.hem = plan.candidate;
      active.userData.bl3ndFaceMaterialIndices = plan.faceMaterialIndices.slice();
      active.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(plan.candidate);
      active.userData.baseMaterialColor = joinedMaterials[0]?.color?.getHex?.('srgb') ?? activeOriginal.baseMaterialColor ?? 0xc8cbd0;
      active.geometry = joinedGeometry;
      active.material = joinedMaterials.length === 1 ? joinedMaterials[0] : joinedMaterials;

      for (const childPlan of plan.childPlans) {
        const { child, transform } = childPlan;
        active.add(child);
        child.position.copy(transform.position);
        child.quaternion.copy(transform.quaternion);
        child.scale.copy(transform.scale);
        child.updateMatrix();
        child.updateMatrixWorld(true);
      }

      for (const source of plan.targets) {
        if (source === active) continue;
        this.removeSelectionHelper(source);
        source.removeFromParent();
      }
      const targetSet = new Set(plan.targets);
      this.objects.splice(0, this.objects.length, ...originalObjects.filter(object => !targetSet.has(object) || object === active));
      this.selectedObjects = new Set([active]);
      this.activeObject = active;
      this.activeSelectionKind = 'mesh';
      this.mode = 'object';
      this.syncObjectSelectionAppearance();
    } catch (error) {
      for (const snapshot of childOriginals) {
        try {
          snapshot.parent?.add(snapshot.child);
          snapshot.child.position.copy(snapshot.position);
          snapshot.child.quaternion.copy(snapshot.quaternion);
          snapshot.child.scale.copy(snapshot.scale);
          snapshot.child.updateMatrix();
          snapshot.child.updateMatrixWorld(true);
        } catch { /* restore all remaining children */ }
      }
      for (const snapshot of sourceOriginals) {
        if (snapshot.source === active) continue;
        try { (snapshot.parent || this.content).add(snapshot.source); } catch { /* continue restoring peers */ }
      }
      // Object3D.add() appends to a parent's child list. Reapply each exact
      // captured sibling order so a failed join cannot reorder scene objects.
      for (const snapshot of originalParents) {
        try {
          snapshot.parent.children.splice(0, snapshot.parent.children.length, ...snapshot.children);
          for (const child of snapshot.children) child.parent = snapshot.parent;
        } catch { /* preserve every other parent's restored order */ }
      }
      this.objects.splice(0, this.objects.length, ...originalObjects);
      active.userData.hem = activeOriginal.hem;
      if (activeOriginal.hadFaceMaterialIndices) active.userData.bl3ndFaceMaterialIndices = activeOriginal.faceMaterialIndices;
      else delete active.userData.bl3ndFaceMaterialIndices;
      if (activeOriginal.hadFaceMaterialSignature) active.userData.bl3ndFaceMaterialSignature = activeOriginal.faceMaterialSignature;
      else delete active.userData.bl3ndFaceMaterialSignature;
      if (active.geometry !== activeOriginal.geometry) active.geometry?.dispose?.();
      active.geometry = activeOriginal.geometry;
      active.material = activeOriginal.material;
      if (activeOriginal.hadBaseMaterialColor) active.userData.baseMaterialColor = activeOriginal.baseMaterialColor;
      else delete active.userData.baseMaterialColor;
      this.selectedObjects = originalSelection;
      this.activeObject = originalActive;
      this.mode = originalMode;
      this.activeSelectionKind = originalSelectionKind;
      for (const material of joinedMaterials) { try { material.dispose?.(); } catch { /* continue cleanup */ } }
      try { this.syncObjectSelectionAppearance(); } catch { /* preserve original state */ }
      return { changed: false, reason: `Join Objects was rolled back: ${error?.message || String(error)}` };
    }

    // The scene now points only at the new render resources. Dispose old
    // geometries/materials only when no surviving object still references them.
    const survivors = new Set(this.objects);
    const dispose = resource => { try { resource?.dispose?.(); } catch { /* best-effort GPU cleanup */ } };
    const oldGeometries = new Set(sourceOriginals.map(snapshot => snapshot.geometry).filter(Boolean));
    for (const geometry of oldGeometries) {
      const stillUsed = [...survivors].some(mesh => mesh.geometry === geometry);
      if (!stillUsed && geometry !== joinedGeometry) dispose(geometry);
    }
    const oldMaterials = new Set(sourceOriginals.flatMap(snapshot => Array.isArray(snapshot.material) ? snapshot.material : [snapshot.material]).filter(Boolean));
    for (const material of oldMaterials) {
      const stillUsed = [...survivors].some(mesh => (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).includes(material));
      if (!stillUsed && !joinedMaterials.includes(material)) dispose(material);
    }

    return { changed: true, ...plan.summary, object: active, objects: plan.targets };
  }

  getEditModeMeshes() {
    return resolveEditModeMeshes({
      objects: this.objects,
      selectedObjects: this.selectedObjects,
      activeObject: this.activeObject
    });
  }

  setMode(mode) {
    this.mode = mode === 'edit' ? 'edit' : 'object';
    if (this.mode === 'edit') {
      const targets = this.getEditModeMeshes();
      this.selectedObjects = new Set(targets);
      if (!targets.includes(this.activeObject)) this.activeObject = targets[0] || null;
      this.activeSelectionKind = 'mesh';
      this.syncLightSelectionAppearance();
    }
    this.syncObjectSelectionAppearance();
    this.applyArmatureSkinning();
  }

  async withSerializationQueue(operation) {
    const previous = this.serializeQueue;
    let release;
    this.serializeQueue = new Promise(resolve => { release = resolve; });
    await previous.catch(() => {});
    try { return await operation(); }
    finally { release(); }
  }

  async serialize(options = {}) {
    // Keep autosave and Undo snapshots sequential so a large snapshot cannot
    // observe a half-mutated scene from a command that starts mid-copy.
    return this.withSerializationQueue(() => this.serializeChunked(options));
  }

  async serializeChunked({ yieldEvery = 2048, yieldControl = yieldToMainThread } = {}) {
    // Copy mesh records in bounded slices. The returned object is fully detached
    // from the live HalfEdgeMesh before it is handed to Undo or scene recovery.
    const workLimit = Math.max(64, Number(yieldEvery) || 2048);
    let work = 0;
    const shouldYield = () => {
      work++;
      if (work < workLimit) return false;
      work = 0;
      return true;
    };
    const copyRows = async rows => {
      const output = new Array(rows.length);
      for (let index = 0; index < rows.length; index++) {
        output[index] = Array.isArray(rows[index]) ? rows[index].slice() : rows[index];
        if (shouldYield()) await yieldControl();
      }
      return output;
    };
    const copySet = async values => {
      const source = values instanceof Set ? values : Array.isArray(values) ? values : [];
      const output = new Array(source.size ?? source.length);
      let index = 0;
      for (const value of source) {
        output[index++] = value;
        if (shouldYield()) await yieldControl();
      }
      return output;
    };

    await this.waitForInactiveMeshOffloads();
    const objects = new Array(this.objects.length);
    for (let index = 0; index < this.objects.length; index++) {
      const mesh = this.objects[index];
      const hem = mesh.userData?.hem || null;
      const cold = !hem && mesh.userData?.bl3ndColdMeshRef
        ? await this.inactiveMeshStore?.read(mesh.userData.bl3ndColdMeshRef)
        : null;
      const positionsSource = hem?.positions || cold?.positions;
      const facesSource = hem?.faces || cold?.faces;
      const selectionSource = hem ? {
        vertices: hem.vertexSelection,
        edges: hem.edgeSelection,
        faces: hem.faceSelection
      } : cold?.selection;
      if (!Array.isArray(positionsSource) || !Array.isArray(facesSource) || !selectionSource) {
        throw new Error(`Could not serialize inactive mesh “${mesh.name || 'Mesh'}”.`);
      }
      const [positions, faces, vertices, edges, faceSelection] = await Promise.all([
        copyRows(positionsSource), copyRows(facesSource), copySet(selectionSource.vertices),
        copySet(selectionSource.edges), copySet(selectionSource.faces)
      ]);
      const materialSettings = this.getMaterialSettings(mesh);
      const faceMaterialValues = mesh.userData?.bl3ndFaceMaterialIndices;
      const materialSlotCount = Array.isArray(mesh.material) ? mesh.material.length : 1;
      const faceMaterialIndices = Array.isArray(faceMaterialValues) && faceMaterialValues.length === faces.length &&
        faceMaterialValues.every(value => Number.isInteger(value) && value >= 0 && value < materialSlotCount) &&
        mesh.userData?.bl3ndFaceMaterialSignature === faceMaterialTopologySignature({ faces })
        ? faceMaterialValues.slice() : null;
      const vertexGroupTopologySignature = getVertexGroupTopologySignature({ positions: positionsSource, faces: facesSource });
      const vertexGroups = mesh.userData?.bl3ndVertexGroups
        ? normalizeVertexGroupState(mesh.userData.bl3ndVertexGroups, positions.length, vertexGroupTopologySignature)
        : null;
      objects[index] = {
        name: mesh.name,
        parentIndex: this.objects.includes(mesh.parent) ? this.objects.indexOf(mesh.parent) : -1,
        constraintObjectId: this.getConstraintObjectId(mesh),
        objectConstraints: this.getObjectConstraints(mesh),
        objectPropertyDrivers: this.getObjectPropertyDrivers(mesh),
        constraintBaseTransform: normalizeConstraintTransform(mesh.userData?.bl3ndConstraintBaseTransform),
        transformKeyframes: normalizeTransformKeyframes(mesh.userData?.bl3ndTransformKeyframes),
        transformActionPlayback: normalizeAnimationActionPlayback(mesh.userData?.bl3ndTransformActionPlayback),
        materialAnimationTracks: this.getMaterialAnimationTracks(mesh),
        materialActionPlayback: normalizeMaterialActionPlaybacks(mesh.userData?.bl3ndMaterialActionPlayback, materialTargets(mesh.material).length, this.getMaterialAnimationTracks(mesh).map(track => track.slotIndex)),
        nlaTracks: this.getAnimationNLATracks(mesh),
        vertexGroups: vertexGroups && (vertexGroups.groups.length || vertexGroups.invalidated) ? vertexGroups : null,
        positions,
        faces,
        position: mesh.position.toArray(), rotation: mesh.rotation.toArray(), scale: mesh.scale.toArray(),
        color: materialSettings?.color ?? 0xc8cbd0,
        materialSettings,
        materialSlotSettings: readMaterialSlotSettingsList(mesh.material),
        materialSlotNames: materialTargets(mesh.material).map(material => String(material?.name || '').slice(0, 80)),
        faceMaterialIndices,
        materialImageTextures: getMaterialImageTextureRecords(mesh.material, 'color'),
        materialImageTextureChannels: {
          normal: getMaterialImageTextureRecords(mesh.material, 'normal'),
          roughness: getMaterialImageTextureRecords(mesh.material, 'roughness'),
          metalness: getMaterialImageTextureRecords(mesh.material, 'metalness')
        },
        uvMapping: ['planar', 'box', 'cylinder', 'sphere', 'smart'].includes(mesh.userData.bl3ndUVMapping) ? mesh.userData.bl3ndUVMapping : null,
        uvSmartStats: mesh.userData.bl3ndUVMapping === 'smart' && mesh.userData.bl3ndUVSmartStats ? { ...mesh.userData.bl3ndUVSmartStats } : null,
        uvBounds: mesh.userData.bl3ndUVMapping === 'box' ? normalizeBoxUVBounds(mesh.userData.bl3ndUVBounds)
          : mesh.userData.bl3ndUVMapping === 'cylinder' ? normalizeCylinderUVBounds(mesh.userData.bl3ndUVBounds)
            : mesh.userData.bl3ndUVMapping === 'sphere' ? normalizeSphereUVBounds(mesh.userData.bl3ndUVBounds)
              : mesh.userData.bl3ndUVMapping === 'planar' ? normalizePlanarUVBounds(mesh.userData.bl3ndUVBounds) : null,
        uvTransform: normalizeUVTransform(mesh.userData.bl3ndUVTransform),
        uvCornerOverrides: mesh.userData.bl3ndUVCornerOverrides ? [...mesh.userData.bl3ndUVCornerOverrides] : null,
        textureSpaceOffset: mesh.userData.bl3ndTextureSpaceOffset ? normalizeTextureSpaceOffset(mesh.userData.bl3ndTextureSpaceOffset) : null,
        uvCornerSignature: mesh.userData.bl3ndUVCornerSignature || null,
        uvSeams: mesh.userData.bl3ndUVSeamEdges ? mesh.userData.bl3ndUVSeamEdges.map(pair => [...pair]) : null,
        uvSeamSignature: mesh.userData.bl3ndUVSeamSignature || null,
        uvPinnedTriangles: mesh.userData.bl3ndUVPinnedTriangles ? [...mesh.userData.bl3ndUVPinnedTriangles] : null,
        uvPinSignature: mesh.userData.bl3ndUVPinSignature || null,
        uvVertexPins: mesh.userData.bl3ndUVVertexPins ? mesh.userData.bl3ndUVVertexPins.map(pin => ({ ...pin })) : null,
        uvVertexPinSignature: mesh.userData.bl3ndUVVertexPinSignature || null,
        modifiers: JSON.parse(JSON.stringify(mesh.userData.modifiers || [])),
        selection: { vertices, edges, faces: faceSelection },
        visible: mesh.visible,
        castShadow: mesh.castShadow !== false,
        receiveShadow: mesh.receiveShadow !== false,
        environmentType: mesh.userData.bl3ndEnvironmentType || null,
        groundBaseSize: mesh.userData.bl3ndEnvironmentType === 'ground' ? (Number(mesh.userData.bl3ndGroundBaseSize) || GROUND_DEFAULT_SIZE) : null,
        groundCoverSettings: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeGroundCoverSettings(mesh.userData.bl3ndGroundCoverSettings) : null,
        groundTerrainShape: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeGroundTerrainShape(mesh.userData.bl3ndGroundTerrainShape) : null,
        groundTerrainHeight: mesh.userData.bl3ndEnvironmentType === 'ground' ? (Number.isFinite(Number(mesh.userData.bl3ndGroundTerrainHeight)) ? Number(mesh.userData.bl3ndGroundTerrainHeight) : getGroundTerrainDefaults('flat').height) : null,
        groundSurfacePreset: mesh.userData.bl3ndEnvironmentType === 'ground' ? inferGroundSurfacePreset(mesh.userData.bl3ndGroundSurfacePreset, materialSettings) : null,
        groundSurfacePattern: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeEnvironmentPattern(mesh.userData.bl3ndGroundSurfacePattern, 'soil') : null,
        groundSurfaceLayerProfile: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeGroundSurfaceLayerSettings(mesh.userData.bl3ndGroundSurfaceLayerProfile, mesh.userData.bl3ndGroundSurfaceLayerStrength).profile : null,
        groundSurfaceLayerStrength: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeGroundSurfaceLayerSettings(mesh.userData.bl3ndGroundSurfaceLayerProfile, mesh.userData.bl3ndGroundSurfaceLayerStrength).strength : null,
        groundSurfaceLayerControls: mesh.userData.bl3ndEnvironmentType === 'ground' ? normalizeGroundSurfaceLayerControls(mesh.userData.bl3ndGroundSurfaceLayerControls) : null,
        groundSurfaceLayerPaintMasks: mesh.userData.bl3ndEnvironmentType === 'ground'
          ? serializeGroundSurfacePaintMasks(normalizeGroundSurfacePaintMasks(mesh.userData.bl3ndGroundSurfaceLayerPaintMasks, mesh.userData.bl3ndGroundSurfaceLayerPaintMask)) : null,
        groundSurfaceLayerPaintMask: mesh.userData.bl3ndEnvironmentType === 'ground'
          ? (() => { const profile = normalizeGroundSurfaceLayerSettings(mesh.userData.bl3ndGroundSurfaceLayerProfile, mesh.userData.bl3ndGroundSurfaceLayerStrength).profile; const mask = getGroundSurfacePaintMask(normalizeGroundSurfacePaintMasks(mesh.userData.bl3ndGroundSurfaceLayerPaintMasks, mesh.userData.bl3ndGroundSurfaceLayerPaintMask), profile); return mask ? Array.from(mask) : null; })() : null,
        surfacePattern: mesh.userData.bl3ndSurfacePattern ? normalizeEnvironmentPattern(mesh.userData.bl3ndSurfacePattern) : null,
        waterBaseSize: mesh.userData.bl3ndEnvironmentType === 'water' ? (Number(mesh.userData.bl3ndWaterBaseSize) || WATER_DEFAULT_SIZE) : null,
        waterAnimated: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.enabled ?? WATER_ANIMATION_DEFAULT_ENABLED) : null,
        waterWaveSpeed: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.speed ?? WATER_ANIMATION_DEFAULT_SPEED) : null,
        waterFoamStrength: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.foamStrength ?? WATER_FOAM_DEFAULT_STRENGTH) : null,
        waterShorelineFoamStrength: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.shorelineFoamStrength ?? WATER_SHORELINE_FOAM_DEFAULT_STRENGTH) : null,
        waterShorelineFoamWidth: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.shorelineFoamWidth ?? WATER_SHORELINE_FOAM_DEFAULT_WIDTH) : null,
        waterShorelineFoamPatchScale: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.shorelineFoamPatchScale ?? WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE) : null,
        waterCurrentDirection: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.currentDirection ?? WATER_CURRENT_DEFAULT_DIRECTION) : null,
        waterCurrentStrength: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.currentStrength ?? WATER_CURRENT_DEFAULT_STRENGTH) : null,
        waterWaveChoppiness: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveChoppiness ?? WATER_WAVE_CHOPPINESS_DEFAULT) : null,
        waterWaveLength: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveLength ?? WATER_WAVE_LENGTH_DEFAULT) : null,
        waterWaveProfileSharpness: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveProfileSharpness ?? WATER_WAVE_PROFILE_SHARPNESS_DEFAULT) : null,
        waterWaveDirection: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveDirection ?? WATER_WAVE_DIRECTION_DEFAULT) : null,
        waterWaveAmplitude: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveAmplitude ?? WATER_WAVE_AMPLITUDE_DEFAULT) : null,
        waterWaveTurbulence: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.waveTurbulence ?? WATER_WAVE_TURBULENCE_DEFAULT) : null,
        waterWavePhaseOffset: mesh.userData.bl3ndEnvironmentType === 'water' ? (readWaterAnimationSettings(mesh)?.wavePhaseOffset ?? WATER_WAVE_PHASE_OFFSET_DEFAULT) : null,
        structureKind: isStructureObject(mesh) ? mesh.userData.bl3ndStructureKind : null,
        structureBaseDimensions: isStructureObject(mesh) ? { ...mesh.userData.bl3ndStructureBaseDimensions } : null,
        treeKind: isTreeObject(mesh) ? mesh.userData.bl3ndTreeKind : null,
        treeMaterialColors: isTreeObject(mesh) ? readTreeMaterialColors(mesh) : null,
        grassSeed: isGrassObject(mesh) ? Number(mesh.userData.bl3ndGrassSeed) >>> 0 : null,
        rockKind: isRockObject(mesh) ? mesh.userData.bl3ndRockKind : null,
        rockSeed: isRockObject(mesh) ? Number(mesh.userData.bl3ndRockSeed) >>> 0 : null,
        flowerKind: isFlowerObject(mesh) ? mesh.userData.bl3ndFlowerKind : null,
        flowerSeed: isFlowerObject(mesh) ? Number(mesh.userData.bl3ndFlowerSeed) >>> 0 : null,
        vegetationWind: isTreeObject(mesh) || isGrassObject(mesh) || isFlowerObject(mesh) ? readVegetationWindSettings(mesh) : null,
        vegetationWindSeed: isTreeObject(mesh) || isGrassObject(mesh) || isFlowerObject(mesh) ? deriveVegetationWindSeed(mesh) : null,
        selectionLocked: mesh.userData.selectionLocked === true,
        collectionId: resolveSceneCollectionId(this.collections, mesh.userData.bl3ndCollectionId)
      };
      if (shouldYield()) await yieldControl();
    }

    const selectedIndices = [];
    for (let index = 0; index < this.objects.length; index++) {
      if (this.selectedObjects.has(this.objects[index])) selectedIndices.push(index);
      if (shouldYield()) await yieldControl();
    }
    return {
      version: 1, cursor: this.cursor.toArray(), mode: this.mode, pivot: this.pivot, selectionMode: this.selectionMode,
      nameCounter: this.nameCounter,
      activeIndex: this.objects.indexOf(this.activeObject),
      selectedIndices,
      activeSelectionKind: this.activeSelectionKind,
      collections: this.collections.map(collection => ({ id: collection.id, name: collection.name, parentId: collection.parentId || null })),
      collectionCounter: this.collectionCounter,
      constraintObjectCounter: this.constraintObjectCounter,
      activeCollectionId: resolveSceneCollectionId(this.collections, this.activeCollectionId),
      lightingSettings: this.getLightingSettings(),
      animationSettings: this.getAnimationSettings(),
      animationActions: this.getAnimationActions(),
      animationActionCounter: this.animationActionCounter,
      cameras: this.cameras.map(camera => ({
        ...serializeCameraObject(camera),
        transformKeyframes: this.getTransformKeyframes(camera),
        transformActionPlayback: this.getAnimationActionPlayback(camera),
        nlaTracks: this.getAnimationNLATracks(camera)
      })),
      activeCameraIndex: this.cameras.indexOf(this.activeCamera),
      cameraCounter: this.cameraCounter,
      lights: this.lights.map(light => ({
        ...serializeSceneLight(light),
        transformKeyframes: this.getTransformKeyframes(light),
        transformActionPlayback: this.getAnimationActionPlayback(light),
        nlaTracks: this.getAnimationNLATracks(light)
      })),
      activeLightIndex: this.lights.indexOf(this.activeLight),
      lightCounter: this.lightCounter,
      armatures: normalizeArmatureRecords(this.armatures),
      activeArmatureId: this.activeArmatureId,
      activeArmatureBoneId: this.activeArmatureBoneId,
      activeArmatureIKConstraintId: this.activeArmatureIKConstraintId,
      armatureCounter: this.armatureCounter,
      objects
    };
  }

  async restore(data, options = {}) {
    return this.withSerializationQueue(() => this.restoreChunked(data, options));
  }

  async restoreChunked(data, { yieldEvery = 2048, yieldControl = yieldToMainThread, signal } = {}) {
    const stagedObjects = [];
    const stagedCameras = [];
    const stagedLights = [];
    const stagedArmatures = [];
    const stagedArmatureGroups = new Map();
    let committed = false;
    let commitStarted = false;
    let previousState = null;
    const checkAbort = () => {
      if (!signal?.aborted) return;
      const error = new Error('Scene restoration was cancelled.');
      error.name = 'AbortError';
      throw error;
    };
    const disposeResource = resource => {
      try { resource?.dispose?.(); }
      catch { /* Cleanup failures must not invalidate an already committed scene swap. */ }
    };
    const disposeObject = mesh => {
      if (mesh.userData?.evaluatedGeometry && mesh.userData.evaluatedGeometry !== mesh.geometry) {
        disposeResource(mesh.userData.evaluatedGeometry);
      }
      disposeResource(mesh.geometry);
      disposeResource(mesh.userData?.bl3ndGroundSurfaceLayerCompositeMap);
      disposeResource(mesh.userData?.bl3ndGroundSurfaceLayerRoughnessMap);
      disposeResource(mesh.userData?.bl3ndGroundSurfaceLayerNormalMap);
      for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) disposeResource(material);
    };

    try {
      checkAbort();
      const restoredAnimationRecords = [
        ...(Array.isArray(data.objects) ? data.objects : []),
        ...(Array.isArray(data.cameras) ? data.cameras : []),
        ...(Array.isArray(data.lights) ? data.lights : [])
      ];
      const restoredTransformTrackCount = restoredAnimationRecords.reduce(
        (count, item) => count + (normalizeTransformKeyframes(item?.transformKeyframes).length ? 1 : 0), 0
      );
      const restoredMaterialTrackCount = (Array.isArray(data.objects) ? data.objects : []).reduce((count, item) => {
        const slotCount = Array.isArray(item?.materialSlotSettings) && item.materialSlotSettings.length ? item.materialSlotSettings.length : 1;
        return count + normalizeMaterialAnimationTracks(item?.materialAnimationTracks, slotCount).length;
      }, 0);
      const restoredAnimationTrackCount = restoredTransformTrackCount + restoredMaterialTrackCount;
      if (restoredAnimationTrackCount > ANIMATION_MAX_TRACKS) {
        throw new Error(`The saved scene exceeds the ${ANIMATION_MAX_TRACKS}-track animation limit.`);
      }
      const nextSelectionMode = ['vertex', 'edge', 'face'].includes(data.selectionMode) ? data.selectionMode : 'face';
      const nextCollectionState = normalizeSceneCollections(data.collections);
      const nextActiveCollectionId = resolveSceneCollectionId(nextCollectionState.collections, data.activeCollectionId);
      const nextCollectionCounter = Math.max(nextCollectionState.collectionCounter, Number.isSafeInteger(data.collectionCounter) ? data.collectionCounter : 1);
      let nextConstraintObjectCounter = Math.max(1, Number.isSafeInteger(data.constraintObjectCounter) ? data.constraintObjectCounter : 1);
      const restoredConstraintObjectIds = new Set();
      const allocateRestoredConstraintId = requested => {
        const valid = String(requested || '').trim();
        if (/^object-[a-zA-Z0-9_-]{1,48}$/.test(valid) && !restoredConstraintObjectIds.has(valid)) { restoredConstraintObjectIds.add(valid); return valid; }
        let id = '';
        while (!id && nextConstraintObjectCounter < Number.MAX_SAFE_INTEGER) {
          const candidate = `object-${nextConstraintObjectCounter++}`;
          if (!restoredConstraintObjectIds.has(candidate)) id = candidate;
        }
        if (!id) throw new Error('Could not allocate a unique object constraint ID.');
        restoredConstraintObjectIds.add(id);
        return id;
      };
      for (const item of data.objects || []) {
        checkAbort();
        const restoreOptions = { yieldEvery, yieldControl, signal };
        const hem = await hydrateHalfEdgeMeshCooperatively(item, nextSelectionMode, restoreOptions);
        const buffers = await buildRestoredGeometryDataCooperatively(hem, restoreOptions);
        checkAbort();

        const materialSettings = normalizeMaterialSettings(item.materialSettings || { color: item.color });
        const serializedMaterialSlots = Array.isArray(item.materialSlotSettings) && item.materialSlotSettings.length
          ? item.materialSlotSettings : [materialSettings];
        const restoredFaceMaterialIndices = Array.isArray(item.faceMaterialIndices) &&
          item.faceMaterialIndices.length === hem.faces.length &&
          item.faceMaterialIndices.every(index => Number.isInteger(index) && index >= 0 && index < serializedMaterialSlots.length)
          ? item.faceMaterialIndices.slice() : null;
        const restoredFaceMaterialSlotCount = restoredFaceMaterialIndices && serializedMaterialSlots.length > 1 ? serializedMaterialSlots.length : 1;
        const restoredGroundPaintMasks = item.environmentType === 'ground'
          ? normalizeGroundSurfacePaintMasks(item.groundSurfaceLayerPaintMasks, item.groundSurfaceLayerPaintMask) : {};
        const groundSurfaceLayers = item.environmentType === 'ground'
          ? { ...normalizeGroundSurfaceLayerSettings(item.groundSurfaceLayerProfile, item.groundSurfaceLayerStrength), ...normalizeGroundSurfaceLayerControls(item.groundSurfaceLayerControls) }
          : { profile: 'off', strength: 1, ...normalizeGroundSurfaceLayerControls() };
        if (item.environmentType === 'ground') groundSurfaceLayers.paintMask = getGroundSurfacePaintMask(restoredGroundPaintMasks, groundSurfaceLayers.profile);
        let geometry = new THREE.BufferGeometry();
        const restoredTextureSpaceOffset = normalizeTextureSpaceOffset(item.textureSpaceOffset);
        const texturePositions = addTextureSpaceOffset(buffers.positions, restoredTextureSpaceOffset);
        geometry.setAttribute('position', new THREE.BufferAttribute(buffers.positions, 3));
        geometry.setAttribute('bl3ndSkinVertexId', new THREE.BufferAttribute(Uint32Array.from({ length: hem.positions.length }, (_, index) => index), 1));
        geometry.setAttribute('normal', new THREE.BufferAttribute(buffers.normals, 3));
        geometry.setIndex(new THREE.BufferAttribute(buffers.indices, 1));
        const restoredTreeKind = item.environmentType === 'tree' && Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, item.treeKind)
          ? normalizeTreeKind(item.treeKind) : null;
        const restoredFlowerKind = item.environmentType === 'flower' && Object.prototype.hasOwnProperty.call(FLOWER_DEFAULTS, item.flowerKind)
          ? normalizeFlowerKind(item.flowerKind) : null;
        if (restoredTreeKind) {
          applyTreeMaterialGroups(geometry, buffers.positions, buffers.indices, restoredTreeKind);
          applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: 'bark', kind: 'tree', scale: materialSettings.textureScale });
        } else if (restoredFlowerKind) {
          applyFlowerMaterialGroups(geometry, buffers.positions, buffers.indices, restoredFlowerKind);
          applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: 'foliage', kind: 'surface', scale: materialSettings.textureScale });
        }
        const restoredSurfacePattern = normalizeEnvironmentPattern(item.surfacePattern || (item.environmentType === 'ground' ? item.groundSurfacePattern : item.environmentType === 'water' ? 'water' : item.environmentType === 'structure' ? (item.structureKind === 'platform' ? 'wood' : item.structureKind === 'wall' ? 'masonry' : 'stone') : item.environmentType === 'rock' ? 'stone' : ['grass', 'flower'].includes(item.environmentType) ? 'foliage' : ''), 'soil');
        if (!restoredTreeKind && !restoredFlowerKind && (item.surfacePattern || ['ground', 'water', 'structure', 'rock'].includes(item.environmentType))) {
          applyEnvironmentUVs(THREE, geometry, texturePositions, { pattern: restoredSurfacePattern, kind: 'surface', scale: materialSettings.textureScale });
        }
        if (item.uvMapping === 'planar' || item.uvMapping === 'smart') applyPlanarUVs(THREE, geometry, texturePositions, item.uvBounds);
        else if (['box', 'cylinder', 'sphere'].includes(item.uvMapping)) {
          const apply = item.uvMapping === 'box' ? applyBoxUVs : item.uvMapping === 'cylinder' ? applyCylinderUVs : applySphereUVs;
          const expanded = apply(THREE, geometry, texturePositions, buffers.indices, item.uvBounds);
          if (expanded) { geometry.dispose(); geometry = expanded; }
        }
        const restoredUVTransform = normalizeUVTransform(item.uvTransform);
        if (geometry.getAttribute('uv') && !isDefaultUVTransform(restoredUVTransform)) applyUVTransform(geometry, restoredUVTransform);
        const restoredUVCornerSignature = uvCornerTopologySignature(buffers.positions, buffers.indices);
        const restoredUVCornerOverrides = item.uvCornerSignature === restoredUVCornerSignature
          ? normalizeUVCornerOverrides(item.uvCornerOverrides, buffers.indices.length * 2) : null;
        const restoredUVSeams = item.uvSeamSignature === restoredUVCornerSignature
          ? normalizeUVSeamEdges(item.uvSeams, hem) : null;
        const restoredUVPins = item.uvPinSignature === restoredUVCornerSignature
          ? normalizeUVPinnedTriangles(item.uvPinnedTriangles, Math.floor(buffers.indices.length / 3)) : null;
        const restoredUVVertexPins = item.uvVertexPinSignature === restoredUVCornerSignature
          ? normalizeUVVertexPins(item.uvVertexPins, buffers.indices.length, buffers.positions.length / 3)
            .filter(pin => Number(buffers.indices[pin.cornerIndex]) === pin.vertex) : null;
        if (restoredUVCornerOverrides && geometry.getAttribute('uv')) {
          const expanded = applyUVCornerOverrides(THREE, geometry, restoredUVCornerOverrides);
          if (expanded) { geometry.dispose(); geometry = expanded; }
        }
        const restoredSkinVertexIds = geometry.getAttribute('bl3ndSkinVertexId');
        if (restoredSkinVertexIds?.array?.length === geometry.getAttribute('position')?.count) {
          geometry.userData.bl3ndSkinSourceVertices = Array.from(restoredSkinVertexIds.array, Number);
          geometry.deleteAttribute('bl3ndSkinVertexId');
        }
        if (item.environmentType === 'ground' && groundSurfaceLayers.profile !== 'off' && groundSurfaceLayers.strength > 0) {
          const colors = buildGroundSurfaceLayerColors(
            geometry.getAttribute('position'), geometry.getAttribute('normal'),
            { ...groundSurfaceLayers, size: normalizeGroundSize(item.groundBaseSize), paintMask: getGroundSurfacePaintMask(restoredGroundPaintMasks, groundSurfaceLayers.profile) }
          );
          if (colors) geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        }
        if (restoredFaceMaterialIndices) {
          applyFaceMaterialGroups(geometry, hem, restoredFaceMaterialIndices, restoredFaceMaterialSlotCount);
        }
        geometry.boundingSphere = new THREE.Sphere(
          new THREE.Vector3(...buffers.boundingSphereCenter),
          buffers.boundingSphereRadius
        );
        let material;
        if (item.environmentType === 'ground') {
          const surfacePattern = normalizeEnvironmentPattern(item.groundSurfacePattern, item.groundSurfacePreset === 'custom' ? 'soil' : item.groundSurfacePreset || 'soil');
          material = createEnvironmentMaterial(THREE, surfacePattern, {
            ...materialSettings, flatShading: true,
            vertexColors: groundSurfaceLayers.profile !== 'off' && groundSurfaceLayers.strength > 0
          });
        } else if (item.environmentType === 'water') {
          material = createEnvironmentMaterial(THREE, 'water', { ...materialSettings, flatShading: false });
        } else if (item.environmentType === 'structure' && Object.prototype.hasOwnProperty.call(STRUCTURE_DEFAULTS, item.structureKind)) {
          const surfacePattern = item.structureKind === 'platform' ? 'wood' : item.structureKind === 'wall' ? 'masonry' : 'stone';
          material = createEnvironmentMaterial(THREE, surfacePattern, { ...materialSettings, flatShading: true });
        } else if (restoredTreeKind) {
          material = createTreeMaterials(THREE, restoredTreeKind, item.treeMaterialColors || {}, materialSettings);
        } else if (restoredFlowerKind) {
          material = createFlowerMaterials(THREE, restoredFlowerKind, materialSettings);
        } else if (item.environmentType === 'grass') {
          material = createEnvironmentMaterial(THREE, 'foliage', { ...materialSettings, flatShading: true });
        } else if (item.environmentType === 'rock') {
          material = createEnvironmentMaterial(THREE, 'stone', { ...materialSettings, flatShading: true });
        } else if (restoredFaceMaterialIndices && restoredFaceMaterialSlotCount > 1) {
          material = serializedMaterialSlots.map(slotSettings => {
            const slot = normalizeMaterialSettings(slotSettings, materialSettings);
            return new THREE.MeshStandardMaterial({
              color: slot.color, roughness: slot.roughness, metalness: slot.metalness,
              flatShading: true, side: THREE.DoubleSide
            });
          });
        } else {
          material = new THREE.MeshStandardMaterial({
            color: materialSettings.color,
            roughness: materialSettings.roughness,
            metalness: materialSettings.metalness,
            flatShading: true,
            side: THREE.DoubleSide
          });
        }
        if (Array.isArray(item.materialSlotSettings)) {
          item.materialSlotSettings.forEach((slotSettings, slotIndex) => {
            applyMaterialSlotSettings(material, slotIndex, slotSettings, materialSettings);
          });
        }
        if (Array.isArray(item.materialSlotNames)) {
          const restoredMaterials = materialTargets(material);
          item.materialSlotNames.slice(0, restoredMaterials.length).forEach((name, slotIndex) => {
            if (typeof name === 'string') restoredMaterials[slotIndex].name = name.replace(/[\u0000-\u001f]/g, '').slice(0, 80);
          });
        }
        const savedImageChannels = {
          color: Array.isArray(item.materialImageTextures) ? item.materialImageTextures : [],
          ...(item.materialImageTextureChannels && typeof item.materialImageTextureChannels === 'object' ? item.materialImageTextureChannels : {})
        };
        let fallbackPattern = null;
        if (restoredTreeKind) fallbackPattern = 'bark';
        else if (item.environmentType === 'ground') fallbackPattern = item.groundSurfacePattern || 'soil';
        else if (item.environmentType === 'water') fallbackPattern = 'water';
        else if (item.environmentType === 'structure') fallbackPattern = item.structureKind === 'platform' ? 'wood' : item.structureKind === 'wall' ? 'masonry' : 'stone';
        else if (item.environmentType === 'grass' || item.environmentType === 'flower') fallbackPattern = 'foliage';
        else if (item.environmentType === 'rock') fallbackPattern = 'stone';
        for (const imageChannel of MATERIAL_IMAGE_CHANNELS) {
          const records = Array.isArray(savedImageChannels[imageChannel]) ? savedImageChannels[imageChannel] : [];
          for (let slotIndex = 0; slotIndex < records.length; slotIndex++) {
            const imageRecord = normalizeMaterialImageRecord(records[slotIndex]);
            if (!imageRecord) continue;
            const slotFallbackPattern = restoredTreeKind ? (slotIndex === 0 ? 'bark' : 'foliage') : fallbackPattern;
            const textureSet = slotFallbackPattern ? getEnvironmentTextureSet(THREE, slotFallbackPattern) : null;
            const property = ({ color: 'map', normal: 'normalMap', roughness: 'roughnessMap', metalness: 'metalnessMap' })[imageChannel];
            const fallbackMap = textureSet?.[property] || null;
            await applyMaterialImageTexture(THREE, material, slotIndex, imageRecord, fallbackMap, true, imageChannel);
            checkAbort();
          }
        }
        const mesh = new THREE.Mesh(geometry, material);
        mesh.name = item.name || 'Mesh';
        mesh.position.fromArray(item.position || [0, 0, 0]);
        mesh.rotation.fromArray(item.rotation || [0, 0, 0]);
        mesh.scale.fromArray(item.scale || [1, 1, 1]);
        mesh.visible = item.visible !== false;
        mesh.castShadow = item.castShadow !== false;
        mesh.receiveShadow = item.receiveShadow !== false;
        mesh.userData.hem = hem;
        if (item.vertexGroups && typeof item.vertexGroups === 'object') {
          const restoredVertexGroups = normalizeVertexGroupState(
            item.vertexGroups, hem.positions.length, getVertexGroupTopologySignature(hem)
          );
          if (restoredVertexGroups.groups.length || restoredVertexGroups.invalidated) mesh.userData.bl3ndVertexGroups = restoredVertexGroups;
        }
        const restoredTransformKeyframes = normalizeTransformKeyframes(item.transformKeyframes);
        if (restoredTransformKeyframes.length) mesh.userData.bl3ndTransformKeyframes = restoredTransformKeyframes;
        const restoredTransformActionPlayback = restoredTransformKeyframes.length ? normalizeAnimationActionPlayback(item.transformActionPlayback) : null;
        if (restoredTransformActionPlayback) mesh.userData.bl3ndTransformActionPlayback = restoredTransformActionPlayback;
        const restoredMaterialTracks = normalizeMaterialAnimationTracks(item.materialAnimationTracks, materialTargets(material).length);
        if (restoredMaterialTracks.length) mesh.userData.bl3ndMaterialAnimationTracks = restoredMaterialTracks;
        const restoredMaterialActionPlayback = normalizeMaterialActionPlaybacks(item.materialActionPlayback, materialTargets(material).length, restoredMaterialTracks.map(track => track.slotIndex));
        if (restoredMaterialActionPlayback.length) mesh.userData.bl3ndMaterialActionPlayback = restoredMaterialActionPlayback;
        const restoredNlaTracks = normalizeAnimationNLATracks(item.nlaTracks, data.animationActions || [], materialTargets(material).length);
        if (restoredNlaTracks.length) mesh.userData.bl3ndAnimationNLATracks = restoredNlaTracks;
        if (restoredFaceMaterialIndices && restoredFaceMaterialSlotCount > 1) {
          mesh.userData.bl3ndFaceMaterialIndices = restoredFaceMaterialIndices;
          mesh.userData.bl3ndFaceMaterialSignature = faceMaterialTopologySignature(hem);
        }
        mesh.userData.bl3ndCollectionId = resolveSceneCollectionId(nextCollectionState.collections, item.collectionId, nextActiveCollectionId);
        if (restoredTextureSpaceOffset.some(value => Math.abs(value) > 1e-12)) mesh.userData.bl3ndTextureSpaceOffset = restoredTextureSpaceOffset;
        if (item.environmentType === 'ground') {
          mesh.userData.bl3ndEnvironmentType = 'ground';
          mesh.userData.bl3ndGroundBaseSize = normalizeGroundSize(item.groundBaseSize);
          mesh.userData.bl3ndGroundTerrainShape = normalizeGroundTerrainShape(item.groundTerrainShape);
          mesh.userData.bl3ndGroundTerrainHeight = normalizeGroundTerrainSettings(mesh.userData.bl3ndGroundTerrainShape, item.groundTerrainHeight).height;
          mesh.userData.bl3ndGroundSurfacePreset = inferGroundSurfacePreset(item.groundSurfacePreset, materialSettings);
          mesh.userData.bl3ndGroundSurfacePattern = normalizeEnvironmentPattern(item.groundSurfacePattern, item.groundSurfacePreset === 'custom' ? 'soil' : item.groundSurfacePreset || 'soil');
          mesh.userData.bl3ndGroundSurfaceLayerProfile = groundSurfaceLayers.profile;
          mesh.userData.bl3ndGroundSurfaceLayerStrength = groundSurfaceLayers.strength;
          mesh.userData.bl3ndGroundSurfaceLayerControls = normalizeGroundSurfaceLayerControls(groundSurfaceLayers);
          mesh.userData.bl3ndGroundSurfaceLayerPaintMasks = restoredGroundPaintMasks;
          mesh.userData.bl3ndGroundSurfaceLayerPaintMask = getGroundSurfacePaintMask(restoredGroundPaintMasks, groundSurfaceLayers.profile);
          mesh.userData.bl3ndGroundCoverSettings = normalizeGroundCoverSettings(item.groundCoverSettings);
          mesh.userData.bl3ndSurfacePattern = restoredSurfacePattern;
          mesh.castShadow = false;
          mesh.receiveShadow = true;
        } else if (item.environmentType === 'water') {
          mesh.userData.bl3ndEnvironmentType = 'water';
          mesh.userData.bl3ndWaterBaseSize = normalizeWaterSize(item.waterBaseSize);
          const waterAnimation = setWaterAnimationSettings(mesh, {
            enabled: typeof item.waterAnimated === 'boolean' ? item.waterAnimated : WATER_ANIMATION_DEFAULT_ENABLED,
            speed: item.waterWaveSpeed === undefined ? WATER_ANIMATION_DEFAULT_SPEED : item.waterWaveSpeed,
            foamStrength: item.waterFoamStrength === undefined ? WATER_FOAM_DEFAULT_STRENGTH : item.waterFoamStrength,
            shorelineFoamStrength: item.waterShorelineFoamStrength === undefined ? WATER_SHORELINE_FOAM_DEFAULT_STRENGTH : item.waterShorelineFoamStrength,
            shorelineFoamWidth: item.waterShorelineFoamWidth === undefined ? WATER_SHORELINE_FOAM_DEFAULT_WIDTH : item.waterShorelineFoamWidth,
            shorelineFoamPatchScale: item.waterShorelineFoamPatchScale === undefined ? WATER_SHORELINE_FOAM_DEFAULT_PATCH_SCALE : item.waterShorelineFoamPatchScale,
            currentDirection: item.waterCurrentDirection === undefined ? WATER_CURRENT_DEFAULT_DIRECTION : item.waterCurrentDirection,
            currentStrength: item.waterCurrentStrength === undefined ? WATER_CURRENT_DEFAULT_STRENGTH : item.waterCurrentStrength,
            waveChoppiness: item.waterWaveChoppiness === undefined ? WATER_WAVE_CHOPPINESS_DEFAULT : item.waterWaveChoppiness,
            waveLength: item.waterWaveLength === undefined ? WATER_WAVE_LENGTH_DEFAULT : item.waterWaveLength,
            waveProfileSharpness: item.waterWaveProfileSharpness === undefined ? WATER_WAVE_PROFILE_SHARPNESS_DEFAULT : item.waterWaveProfileSharpness,
            waveDirection: item.waterWaveDirection === undefined ? WATER_WAVE_DIRECTION_DEFAULT : item.waterWaveDirection,
            waveAmplitude: item.waterWaveAmplitude === undefined ? WATER_WAVE_AMPLITUDE_DEFAULT : item.waterWaveAmplitude,
            waveTurbulence: item.waterWaveTurbulence === undefined ? WATER_WAVE_TURBULENCE_DEFAULT : item.waterWaveTurbulence,
            wavePhaseOffset: item.waterWavePhaseOffset === undefined ? WATER_WAVE_PHASE_OFFSET_DEFAULT : item.waterWavePhaseOffset
          });
          mesh.userData.bl3ndWaterAnimated = waterAnimation.enabled;
          mesh.userData.bl3ndWaterWaveSpeed = waterAnimation.speed;
          mesh.userData.bl3ndSurfacePattern = 'water';
          mesh.castShadow = false;
          mesh.receiveShadow = true;
        }
        else if (item.environmentType === 'structure' && Object.prototype.hasOwnProperty.call(STRUCTURE_DEFAULTS, item.structureKind)) {
          mesh.userData.bl3ndEnvironmentType = 'structure';
          mesh.userData.bl3ndStructureKind = normalizeStructureKind(item.structureKind);
          mesh.userData.bl3ndStructureBaseDimensions = normalizeStructureDimensions(item.structureKind, item.structureBaseDimensions);
          mesh.userData.bl3ndSurfacePattern = restoredSurfacePattern;
          mesh.castShadow = item.castShadow !== false;
          mesh.receiveShadow = item.receiveShadow !== false;
        }
        else if (item.environmentType === 'tree' && Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, item.treeKind)) {
          mesh.userData.bl3ndEnvironmentType = 'tree';
          mesh.userData.bl3ndTreeKind = normalizeTreeKind(item.treeKind);
          mesh.userData.bl3ndSurfacePattern = 'bark';
          setVegetationWindSettings(mesh, item.vegetationWind || VEGETATION_WIND_DEFAULTS);
          mesh.userData.bl3ndVegetationWindSeed = Number.isSafeInteger(Number(item.vegetationWindSeed)) ? Number(item.vegetationWindSeed) >>> 0 : deriveVegetationWindSeed(mesh);
          mesh.castShadow = item.castShadow !== false;
          mesh.receiveShadow = item.receiveShadow !== false;
        }
        else if (item.environmentType === 'grass') {
          mesh.userData.bl3ndEnvironmentType = 'grass';
          mesh.userData.bl3ndGrassSeed = Number(item.grassSeed) >>> 0;
          mesh.userData.bl3ndSurfacePattern = 'foliage';
          setVegetationWindSettings(mesh, item.vegetationWind || VEGETATION_WIND_DEFAULTS);
          mesh.userData.bl3ndVegetationWindSeed = Number.isSafeInteger(Number(item.vegetationWindSeed)) ? Number(item.vegetationWindSeed) >>> 0 : deriveVegetationWindSeed(mesh);
          mesh.castShadow = item.castShadow !== false;
          mesh.receiveShadow = item.receiveShadow !== false;
        }
        else if (item.environmentType === 'flower') {
          mesh.userData.bl3ndEnvironmentType = 'flower';
          mesh.userData.bl3ndFlowerKind = restoredFlowerKind || normalizeFlowerKind(item.flowerKind);
          mesh.userData.bl3ndFlowerSeed = Number.isFinite(Number(item.flowerSeed)) ? (Math.trunc(Number(item.flowerSeed)) >>> 0) : 1;
          mesh.userData.bl3ndSurfacePattern = 'foliage';
          setVegetationWindSettings(mesh, item.vegetationWind || VEGETATION_WIND_DEFAULTS);
          mesh.userData.bl3ndVegetationWindSeed = Number.isSafeInteger(Number(item.vegetationWindSeed)) ? Number(item.vegetationWindSeed) >>> 0 : deriveVegetationWindSeed(mesh);
          mesh.castShadow = item.castShadow !== false;
          mesh.receiveShadow = item.receiveShadow !== false;
        }
        else if (item.environmentType === 'rock') {
          mesh.userData.bl3ndEnvironmentType = 'rock';
          mesh.userData.bl3ndRockKind = normalizeRockKind(item.rockKind);
          mesh.userData.bl3ndRockSeed = Number.isFinite(Number(item.rockSeed)) ? (Math.trunc(Number(item.rockSeed)) >>> 0) : 1;
          mesh.userData.bl3ndSurfacePattern = 'stone';
          mesh.castShadow = item.castShadow !== false;
          mesh.receiveShadow = item.receiveShadow !== false;
        }
        if (item.surfacePattern && !mesh.userData.bl3ndSurfacePattern) {
          mesh.userData.bl3ndSurfacePattern = normalizeEnvironmentPattern(item.surfacePattern);
        }
        mesh.userData.modifiers = item.modifiers || [];
        mesh.userData.bl3ndConstraintObjectId = allocateRestoredConstraintId(item.constraintObjectId);
        const restoredObjectConstraints = normalizeObjectConstraints(item.objectConstraints);
        if (restoredObjectConstraints.length) mesh.userData.bl3ndObjectConstraints = restoredObjectConstraints;
        const restoredPropertyDrivers = normalizePropertyDrivers(item.objectPropertyDrivers, mesh.userData.bl3ndConstraintObjectId);
        if (restoredPropertyDrivers.length) mesh.userData.bl3ndPropertyDrivers = restoredPropertyDrivers;
        const restoredConstraintBase = normalizeConstraintTransform(item.constraintBaseTransform);
        if (restoredConstraintBase) mesh.userData.bl3ndConstraintBaseTransform = restoredConstraintBase;
        mesh.userData.baseMaterialColor = materialSettings.color;
        mesh.userData.bl3ndTextureScale = normalizeEnvironmentTextureScale(materialSettings.textureScale, 1);
        if (['planar', 'box', 'cylinder', 'sphere', 'smart'].includes(item.uvMapping)) {
          mesh.userData.bl3ndUVMapping = item.uvMapping;
          mesh.userData.bl3ndUVBounds = item.uvMapping === 'box' ? normalizeBoxUVBounds(item.uvBounds)
            : item.uvMapping === 'cylinder' ? normalizeCylinderUVBounds(item.uvBounds)
              : item.uvMapping === 'sphere' ? normalizeSphereUVBounds(item.uvBounds)
                : normalizePlanarUVBounds(item.uvBounds);
        }
        if (item.uvMapping === 'smart' && restoredUVCornerOverrides && item.uvSmartStats && typeof item.uvSmartStats === 'object') {
          mesh.userData.bl3ndUVSmartStats = { ...item.uvSmartStats };
        } else if (item.uvMapping === 'smart') {
          mesh.userData.bl3ndUVMapping = 'planar';
          mesh.userData.bl3ndUVBounds = calculatePlanarUVBounds(buffers.positions);
        }
        const restoredUVTransformSettings = normalizeUVTransform(item.uvTransform);
        if (!isDefaultUVTransform(restoredUVTransformSettings)) mesh.userData.bl3ndUVTransform = restoredUVTransformSettings;
        if (restoredUVCornerOverrides) {
          mesh.userData.bl3ndUVCornerOverrides = Array.from(restoredUVCornerOverrides);
          mesh.userData.bl3ndUVCornerSignature = restoredUVCornerSignature;
        }
        if (restoredUVSeams?.length) {
          mesh.userData.bl3ndUVSeamEdges = restoredUVSeams;
          mesh.userData.bl3ndUVSeamSignature = restoredUVCornerSignature;
        }
        if (restoredUVPins?.length) {
          mesh.userData.bl3ndUVPinnedTriangles = restoredUVPins;
          mesh.userData.bl3ndUVPinSignature = restoredUVCornerSignature;
        }
        if (restoredUVVertexPins?.length) {
          mesh.userData.bl3ndUVVertexPins = restoredUVVertexPins;
          mesh.userData.bl3ndUVVertexPinSignature = restoredUVCornerSignature;
        }
        mesh.userData.selectionLocked = item.selectionLocked === true;
        if (item.environmentType === 'ground') {
          mesh.userData.bl3ndGroundSurfaceLayerSourceMap = groundMaterialList(mesh)[0]?.map || null;
          mesh.userData.bl3ndGroundSurfaceLayerSourceRoughnessMap = groundMaterialList(mesh)[0]?.roughnessMap || null;
          mesh.userData.bl3ndGroundSurfaceLayerSourceNormalMap = groundMaterialList(mesh)[0]?.normalMap || null;
          if (groundSurfaceLayers.profile !== 'off' && groundSurfaceLayers.strength > 0) this.updateMesh(mesh);
        }
        stagedObjects.push(mesh);
        await yieldControl();
        checkAbort();
      }

      let restoredDriverCount = 0;
      for (const mesh of stagedObjects) {
        const validConstraints = normalizeObjectConstraints(mesh.userData.bl3ndObjectConstraints).filter(record => !record.targetObjectId || (record.targetObjectId !== mesh.userData.bl3ndConstraintObjectId && restoredConstraintObjectIds.has(record.targetObjectId)));
        if (validConstraints.length) mesh.userData.bl3ndObjectConstraints = validConstraints;
        else delete mesh.userData.bl3ndObjectConstraints;
        if (!validConstraints.length) delete mesh.userData.bl3ndConstraintBaseTransform;
        const validDrivers = normalizePropertyDrivers(mesh.userData.bl3ndPropertyDrivers, mesh.userData.bl3ndConstraintObjectId)
          .filter(record => {
            if (!restoredConstraintObjectIds.has(record.sourceObjectId)) return false;
            const source = stagedObjects.find(candidate => candidate.userData?.bl3ndConstraintObjectId === record.sourceObjectId);
            if (!source) return false;
            if (getPropertyDriverPropertyInfo(record.sourceProperty)?.kind === 'material' && record.sourceSlotIndex >= materialTargets(source.material).length) return false;
            if (getPropertyDriverPropertyInfo(record.targetProperty)?.kind === 'material' && record.targetSlotIndex >= materialTargets(mesh.material).length) return false;
            return true;
          });
        const remainingDriverBudget = Math.max(0, PROPERTY_DRIVER_LIMITS.sceneTotal - restoredDriverCount);
        const boundedDrivers = validDrivers.slice(0, remainingDriverBudget);
        restoredDriverCount += boundedDrivers.length;
        if (boundedDrivers.length) mesh.userData.bl3ndPropertyDrivers = boundedDrivers;
        else delete mesh.userData.bl3ndPropertyDrivers;
      }

      const restoredParentIndices = normalizeObjectParentIndices(Array.isArray(data.objects) ? data.objects : []);
      for (let index = 0; index < stagedObjects.length; index++) {
        const parentIndex = restoredParentIndices[index];
        if (parentIndex < 0 || parentIndex >= stagedObjects.length) continue;
        stagedObjects[parentIndex].add(stagedObjects[index]);
      }

      for (const cameraRecord of Array.isArray(data.cameras) ? data.cameras : []) {
        checkAbort();
        const pair = this.createCameraPair(cameraRecord || {});
        const keyframes = normalizeTransformKeyframes(cameraRecord?.transformKeyframes);
        if (keyframes.length) pair.camera.userData.bl3ndCameraTransformKeyframes = keyframes;
        const actionPlayback = keyframes.length ? normalizeAnimationActionPlayback(cameraRecord?.transformActionPlayback) : null;
        if (actionPlayback) pair.camera.userData.bl3ndTransformActionPlayback = actionPlayback;
        const nlaTracks = normalizeAnimationNLATracks(cameraRecord?.nlaTracks, data.animationActions || [], 0);
        if (nlaTracks.length) pair.camera.userData.bl3ndAnimationNLATracks = nlaTracks;
        stagedCameras.push(pair);
        await yieldControl();
      }

      for (const lightRecord of Array.isArray(data.lights) ? data.lights : []) {
        checkAbort();
        const pair = this.createLightPair(lightRecord || {});
        const keyframes = normalizeTransformKeyframes(lightRecord?.transformKeyframes);
        if (keyframes.length) pair.light.userData.bl3ndLightTransformKeyframes = keyframes;
        const actionPlayback = keyframes.length ? normalizeAnimationActionPlayback(lightRecord?.transformActionPlayback) : null;
        if (actionPlayback) pair.light.userData.bl3ndTransformActionPlayback = actionPlayback;
        const nlaTracks = normalizeAnimationNLATracks(lightRecord?.nlaTracks, data.animationActions || [], 0);
        if (nlaTracks.length) pair.light.userData.bl3ndAnimationNLATracks = nlaTracks;
        stagedLights.push(pair);
        await yieldControl();
      }

      const normalizedArmatures = normalizeArmatureRecords(data.armatures || []).map(armature => ({
        ...armature,
        // Missing/deleted controller objects fall back to the saved fixed
        // armature-local Target/Pole points instead of leaving dangling refs.
        ikConstraints: (armature.ikConstraints || []).map(constraint => ({
          ...constraint,
          targetObjectId: restoredConstraintObjectIds.has(constraint.targetObjectId) ? constraint.targetObjectId : null,
          poleObjectId: restoredConstraintObjectIds.has(constraint.poleObjectId) ? constraint.poleObjectId : null
        }))
      }));
      for (const armature of normalizedArmatures) {
        checkAbort();
        const guide = this.createArmatureGuide(armature);
        stagedArmatures.push(armature);
        stagedArmatureGroups.set(armature.id, guide);
        await yieldControl();
      }

      checkAbort();
      const restored = resolveRestoredObjectSelection({
        objects: stagedObjects,
        selectedIndices: data.selectedIndices,
        activeIndex: data.activeIndex ?? -1
      });
      const nextCursor = new THREE.Vector3().fromArray(data.cursor || [0, 0, 0]);
      const nextMode = data.mode === 'edit' ? 'edit' : 'object';
      const nextPivot = data.pivot || 'median';
      const nextNameCounter = data.nameCounter || 1;
      const nextLightingSettings = normalizeSceneLighting(data.lightingSettings || DEFAULT_SCENE_LIGHTING);
      const nextAnimationSettings = normalizeAnimationSettings(data.animationSettings || DEFAULT_ANIMATION_SETTINGS);
      const nextAnimationActions = normalizeAnimationActions(data.animationActions || []);
      const nextAnimationActionCounter = Math.max(1, Number.isSafeInteger(data.animationActionCounter) ? data.animationActionCounter : 1,
        ...nextAnimationActions.map(action => Number(action.id.match(/^action-(\d+)$/)?.[1]) + 1).filter(Number.isSafeInteger));
      previousState = {
        objects: this.objects,
        objectParents: new Map(this.objects.map(object => [object, object.parent])),
        activeObject: this.activeObject,
        selectedObjects: this.selectedObjects,
        cursor: this.cursor.clone(),
        mode: this.mode,
        pivot: this.pivot,
        selectionMode: this.selectionMode,
        nameCounter: this.nameCounter,
        collections: this.collections,
        collectionCounter: this.collectionCounter,
        activeCollectionId: this.activeCollectionId,
        lightingSettings: this.getLightingSettings(),
        animationSettings: this.getAnimationSettings(),
        animationActions: this.getAnimationActions(),
        animationActionCounter: this.animationActionCounter,
        cameras: this.cameras,
        activeCamera: this.activeCamera,
        cameraHelpers: this.cameraHelpers,
        cameraCounter: this.cameraCounter,
        lights: this.lights,
        activeLight: this.activeLight,
        lightHelpers: this.lightHelpers,
        lightTargets: this.lightTargets,
        lightCounter: this.lightCounter,
        constraintObjectCounter: this.constraintObjectCounter,
        constraintLastApplied: this._constraintLastApplied,
        constraintEvaluationBase: this._constraintEvaluationBase,
        propertyDriverState: this._propertyDriverState,
        armatures: this.armatures,
        armatureGroups: this.armatureGroups,
        activeArmatureId: this.activeArmatureId,
        activeArmatureBoneId: this.activeArmatureBoneId,
        activeArmatureIKConstraintId: this.activeArmatureIKConstraintId,
        armatureCounter: this.armatureCounter,
        activeSelectionKind: this.activeSelectionKind
      };

      // No await occurs during the swap. The browser can only paint the old or
      // fully restored scene, never an intermediate collection of new meshes.
      commitStarted = true;
      for (const mesh of previousState.objects) {
        this.removeSelectionHelper(mesh);
        mesh.removeFromParent();
      }
      for (const camera of previousState.cameras) {
        this.scene.remove(camera);
        this.scene.remove(previousState.cameraHelpers.get(camera));
      }
      for (const light of previousState.lights) {
        this.scene.remove(light, previousState.lightHelpers.get(light));
        const target = previousState.lightTargets.get(light);
        if (target) this.scene.remove(target);
      }
      for (const guide of previousState.armatureGroups.values()) guide.removeFromParent();
      for (const mesh of stagedObjects) if (!stagedObjects.includes(mesh.parent)) this.content.add(mesh);
      for (const pair of stagedCameras) this.scene.add(pair.camera, pair.helper);
      for (const pair of stagedLights) {
        this.scene.add(pair.light, pair.helper);
        if (pair.target) this.scene.add(pair.target);
      }
      for (const guide of stagedArmatureGroups.values()) this.scene.add(guide);
      this.objects = stagedObjects;
      this.collections = nextCollectionState.collections;
      this.collectionCounter = nextCollectionCounter;
      this.constraintObjectCounter = nextConstraintObjectCounter;
      this._constraintLastApplied = new WeakMap();
      this._constraintEvaluationBase = new WeakMap();
      this._propertyDriverState = new WeakMap();
      this.activeCollectionId = nextActiveCollectionId;
      this.cameras = stagedCameras.map(pair => pair.camera);
      this.cameraHelpers = new Map(stagedCameras.map(pair => [pair.camera, pair.helper]));
      const activeCameraIndex = Number.isInteger(data.activeCameraIndex) ? data.activeCameraIndex : -1;
      this.activeCamera = this.cameras[activeCameraIndex] || this.cameras.at(-1) || null;
      this.cameraCounter = Math.max(1, Number.isSafeInteger(data.cameraCounter) ? data.cameraCounter : 1,
        ...this.cameras.map(camera => Number(camera.userData?.bl3ndCameraId?.match(/(\d+)$/)?.[1]) + 1).filter(Number.isSafeInteger));
      this.lights = stagedLights.map(pair => pair.light);
      this.lightHelpers = new Map(stagedLights.map(pair => [pair.light, pair.helper]));
      this.lightTargets = new Map(stagedLights.filter(pair => pair.target).map(pair => [pair.light, pair.target]));
      const activeLightIndex = Number.isInteger(data.activeLightIndex) ? data.activeLightIndex : -1;
      this.activeLight = this.lights[activeLightIndex] || this.lights.at(-1) || null;
      this.lightCounter = Math.max(1, Number.isSafeInteger(data.lightCounter) ? data.lightCounter : 1,
        ...this.lights.map(light => Number(light.userData?.bl3ndLightId?.match(/(\d+)$/)?.[1]) + 1).filter(Number.isSafeInteger));
      this.armatures = stagedArmatures;
      this.armatureGroups = stagedArmatureGroups;
      this.activeArmatureId = this.armatures.some(item => item.id === data.activeArmatureId) ? data.activeArmatureId : (this.armatures.at(-1)?.id || null);
      const activeArmature = this.getArmature(this.activeArmatureId);
      this.activeArmatureBoneId = activeArmature?.bones.some(bone => bone.id === data.activeArmatureBoneId) ? data.activeArmatureBoneId : (activeArmature?.bones[0]?.id || null);
      this.activeArmatureIKConstraintId = activeArmature?.ikConstraints.some(item => item.id === data.activeArmatureIKConstraintId) ? data.activeArmatureIKConstraintId : (activeArmature?.ikConstraints[0]?.id || null);
      this.applyArmatureBoneAnimation(this.currentAnimationFrame || 1);
      this.syncArmatureSelectionAppearance();
      this.armatureCounter = Math.max(1, Number.isSafeInteger(data.armatureCounter) ? data.armatureCounter : 1,
        ...this.armatures.map(item => Number(item.id.match(/^armature-(\d+)$/)?.[1]) + 1).filter(Number.isSafeInteger));
      this.cursor.copy(nextCursor);
      this.mode = nextMode;
      this.pivot = nextPivot;
      this.selectionMode = nextSelectionMode;
      this.nameCounter = nextNameCounter;
      this.lightingSettings = nextLightingSettings;
      this.animationSettings = nextAnimationSettings;
      this.animationActions = nextAnimationActions;
      this.animationActionCounter = nextAnimationActionCounter;
      this.selectedObjects = new Set(restored.selectedObjects);
      this.activeObject = restored.activeObject;
      const requestedSelectionKind = ['mesh', 'camera', 'light'].includes(data.activeSelectionKind)
        ? data.activeSelectionKind
        : 'mesh';
      this.activeSelectionKind = requestedSelectionKind === 'light' && this.activeLight
        ? 'light'
        : requestedSelectionKind === 'camera' && this.activeCamera
          ? 'camera'
          : 'mesh';
      this.setActive(restored.activeObject, { preserveSelection: true });
      this.syncLightSelectionAppearance();
      if (this.mode === 'edit' && !this.activeObject) this.mode = 'object';
      this.scene.updateMatrixWorld(true);
      this.applyArmatureBoneAnimation(1);
      committed = true;

      for (const mesh of previousState.objects) disposeObject(mesh);
      for (const camera of previousState.cameras) {
        const helper = previousState.cameraHelpers.get(camera);
        helper?.geometry?.dispose?.();
        for (const material of Array.isArray(helper?.material) ? helper.material : [helper?.material]) disposeResource(material);
      }
      for (const light of previousState.lights) {
        const helper = previousState.lightHelpers.get(light);
        for (const child of [...(helper?.children || [])]) {
          disposeResource(child.geometry);
          for (const material of Array.isArray(child.material) ? child.material : [child.material]) disposeResource(material);
        }
      }
      for (const guide of previousState.armatureGroups.values()) this.disposeArmatureGuide(guide);
      return true;
    } catch (error) {
      if (!committed && commitStarted && previousState) {
        for (const mesh of stagedObjects) mesh.removeFromParent();
        for (const pair of stagedCameras) { this.scene.remove(pair.camera); this.scene.remove(pair.helper); }
        for (const pair of stagedLights) { this.scene.remove(pair.light, pair.helper); if (pair.target) this.scene.remove(pair.target); }
        for (const guide of stagedArmatureGroups.values()) guide.removeFromParent();
        for (const mesh of previousState.objects) mesh.removeFromParent();
        for (const mesh of previousState.objects) {
          const parent = previousState.objectParents.get(mesh);
          if (parent && previousState.objects.includes(parent)) parent.add(mesh);
          else this.content.add(mesh);
        }
        for (const camera of previousState.cameras) this.scene.add(camera, previousState.cameraHelpers.get(camera));
        for (const light of previousState.lights) {
          this.scene.add(light, previousState.lightHelpers.get(light));
          const target = previousState.lightTargets.get(light);
          if (target) this.scene.add(target);
        }
        for (const guide of previousState.armatureGroups.values()) this.scene.add(guide);
        this.objects = previousState.objects;
        this.collections = previousState.collections;
        this.collectionCounter = previousState.collectionCounter;
        this.activeCollectionId = previousState.activeCollectionId;
        this.cameras = previousState.cameras;
        this.activeCamera = previousState.activeCamera;
        this.cameraHelpers = previousState.cameraHelpers;
        this.cameraCounter = previousState.cameraCounter;
        this.lights = previousState.lights;
        this.activeLight = previousState.activeLight;
        this.lightHelpers = previousState.lightHelpers;
        this.lightTargets = previousState.lightTargets;
        this.lightCounter = previousState.lightCounter;
        this.constraintObjectCounter = previousState.constraintObjectCounter;
        this._constraintLastApplied = previousState.constraintLastApplied;
        this._constraintEvaluationBase = previousState.constraintEvaluationBase;
        this._propertyDriverState = previousState.propertyDriverState;
        this.armatures = previousState.armatures;
        this.armatureGroups = previousState.armatureGroups;
        this.activeArmatureId = previousState.activeArmatureId;
        this.activeArmatureBoneId = previousState.activeArmatureBoneId;
        this.activeArmatureIKConstraintId = previousState.activeArmatureIKConstraintId;
        this.syncArmatureSelectionAppearance();
        this.armatureCounter = previousState.armatureCounter;
        this.activeSelectionKind = previousState.activeSelectionKind;
        this.activeObject = previousState.activeObject;
        this.selectedObjects = previousState.selectedObjects;
        this.cursor.copy(previousState.cursor);
        this.mode = previousState.mode;
        this.pivot = previousState.pivot;
        this.selectionMode = previousState.selectionMode;
        this.nameCounter = previousState.nameCounter;
        this.lightingSettings = previousState.lightingSettings;
        this.animationSettings = previousState.animationSettings;
        this.animationActions = previousState.animationActions;
        this.animationActionCounter = previousState.animationActionCounter;
        this.syncObjectSelectionAppearance();
        this.syncLightSelectionAppearance();
      }
      if (!committed) {
        for (const guide of stagedArmatureGroups.values()) this.disposeArmatureGuide(guide);
        for (const mesh of stagedObjects) disposeObject(mesh);
        for (const pair of stagedCameras) {
          pair.helper?.geometry?.dispose?.();
          for (const material of Array.isArray(pair.helper?.material) ? pair.helper.material : [pair.helper?.material]) disposeResource(material);
        }
        for (const pair of stagedLights) {
          for (const child of [...(pair.helper?.children || [])]) {
            disposeResource(child.geometry);
            for (const material of Array.isArray(child.material) ? child.material : [child.material]) disposeResource(material);
          }
        }
      }
      throw error;
    }
  }

  stats() {
    const hem = this.activeObject?.userData?.hem;
    return { objects: this.objects.length, vertices: hem?.vertices.length || 0, edges: hem?.edges.length || 0, faces: hem?.faceRecords.length || 0 };
  }
}
