import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { OBJExporter } from 'three/addons/exporters/OBJExporter.js';
import { STLLoader } from 'three/addons/loaders/STLLoader.js';
import { STLExporter } from 'three/addons/exporters/STLExporter.js';
import {
  ANIMATION_EXPORT_LIMITS,
  appendAnimationPointerTracks,
  appendAnimationPointerTracksToGlb,
  buildAnimationExportSchedule,
  collectAnimationExportSourceFrames,
  collectAnimationExportTargets
} from '../core/AnimationExport.js';

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob), anchor = document.createElement('a');
  anchor.href=url; anchor.download=filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url),1500);
}
function extension(name) { return (name.split('.').pop() || '').toLowerCase(); }
function materialSlots(material) { return Array.isArray(material) ? material : material ? [material] : []; }
function finite(value, fallback = 0) { return Number.isFinite(Number(value)) ? Number(value) : fallback; }

function decodeEmbeddedGltfBuffer(gltf) {
  const buffers = Array.isArray(gltf?.buffers) ? gltf.buffers : [];
  if (buffers.length > 1) throw new Error('Animated glTF export currently supports one embedded scene buffer.');
  const uri = buffers[0]?.uri;
  if (!uri) return new Uint8Array();
  const match = String(uri).match(/^data:[^,]*;base64,(.*)$/s);
  if (!match) throw new Error('Animated glTF export requires the exporter to provide an embedded base64 buffer.');
  const binary = atob(match[1]);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

function encodeEmbeddedGltfBuffer(bytes) {
  let binary = '';
  const chunkSize = 0x8000;
  for (let offset = 0; offset < bytes.length; offset += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(offset, Math.min(bytes.length, offset + chunkSize)));
  }
  return `data:application/octet-stream;base64,${btoa(binary)}`;
}

function copyMaterialState(source, target) {
  if (source?.color && target?.color) target.color.copy(source.color);
  if (typeof source?.roughness === 'number' && typeof target?.roughness === 'number') target.roughness = source.roughness;
  if (typeof source?.metalness === 'number' && typeof target?.metalness === 'number') target.metalness = source.metalness;
  if (source?.normalScale?.isVector2 && target?.normalScale?.copy) target.normalScale.copy(source.normalScale);
  if (typeof source?.opacity === 'number') target.opacity = source.opacity;
  target.needsUpdate = true;
}

function copyObjectTransform(source, target) {
  target.position.copy(source.position);
  target.quaternion.copy(source.quaternion);
  target.scale.copy(source.scale);
  target.updateMatrix();
}

function snapshotTransform(object) {
  return { position: object.position.clone(), quaternion: object.quaternion.clone(), scale: object.scale.clone() };
}

function snapshotMaterial(material) {
  return {
    color: material?.color?.clone?.() || null,
    roughness: typeof material?.roughness === 'number' ? material.roughness : null,
    metalness: typeof material?.metalness === 'number' ? material.metalness : null,
    normalScale: material?.normalScale?.clone?.() || null,
    opacity: typeof material?.opacity === 'number' ? material.opacity : null
  };
}

function restoreMaterial(material, state) {
  if (!material || !state) return;
  if (state.color && material.color) material.color.copy(state.color);
  if (state.roughness !== null && typeof material.roughness === 'number') material.roughness = state.roughness;
  if (state.metalness !== null && typeof material.metalness === 'number') material.metalness = state.metalness;
  if (state.normalScale && material.normalScale?.copy) material.normalScale.copy(state.normalScale);
  if (state.opacity !== null && typeof material.opacity === 'number') material.opacity = state.opacity;
  material.needsUpdate = true;
}

function cloneAnimationExportMaterial(source, materialMap, counter) {
  if (!source) return source;
  if (materialMap.has(source)) return materialMap.get(source).material;
  const material = source.clone();
  for (const key of Object.keys(material)) {
    if (material[key]?.isTexture) material[key] = material[key].clone();
  }
  const marker = `__bl3nd_export_material_${counter.value++}`;
  material.name = marker;
  materialMap.set(source, { material, marker });
  return material;
}

function createAnimationExportNode(source, objectMap, materialMap, materialCounter) {
  let clone;
  if (source.isPerspectiveCamera) {
    clone = new THREE.PerspectiveCamera(source.fov, source.aspect, source.near, source.far);
    clone.zoom = source.zoom;
    clone.focus = source.focus;
    clone.filmGauge = source.filmGauge;
    clone.filmOffset = source.filmOffset;
    clone.view = source.view ? { ...source.view } : null;
    clone.updateProjectionMatrix();
  } else if (source.isOrthographicCamera) {
    clone = new THREE.OrthographicCamera(source.left, source.right, source.top, source.bottom, source.near, source.far);
    clone.zoom = source.zoom;
    clone.view = source.view ? { ...source.view } : null;
    clone.updateProjectionMatrix();
  } else if (source.isSpotLight) {
    clone = new THREE.SpotLight(source.color, source.intensity, source.distance, source.angle, source.penumbra, source.decay);
  } else if (source.isPointLight) {
    clone = new THREE.PointLight(source.color, source.intensity, source.distance, source.decay);
  } else if (source.isDirectionalLight) {
    clone = new THREE.DirectionalLight(source.color, source.intensity);
  } else if (source.isHemisphereLight) {
    clone = new THREE.HemisphereLight(source.color, source.groundColor, source.intensity);
  } else if (source.isRectAreaLight) {
    clone = new THREE.RectAreaLight(source.color, source.intensity, source.width, source.height);
  } else if (source.isMesh) {
    if (source.isSkinnedMesh || source.isInstancedMesh) {
      throw new Error('Animated export currently requires ordinary editable meshes; skinned and instanced meshes are not supported.');
    }
    const materials = Array.isArray(source.material)
      ? source.material.map(material => cloneAnimationExportMaterial(material, materialMap, materialCounter))
      : cloneAnimationExportMaterial(source.material, materialMap, materialCounter);
    clone = new THREE.Mesh(source.geometry?.clone?.() || null, materials);
    if (source.morphTargetInfluences) clone.morphTargetInfluences = source.morphTargetInfluences.slice();
    if (source.morphTargetDictionary) clone.morphTargetDictionary = { ...source.morphTargetDictionary };
  } else if (source.isGroup) {
    clone = new THREE.Group();
  } else {
    // Scene content uses mesh and group nodes. A plain Object3D fallback keeps
    // transform-only hierarchy parents without copying cyclic application userData.
    clone = new THREE.Object3D();
  }

  clone.name = source.name;
  clone.visible = source.visible;
  clone.position.copy(source.position);
  clone.quaternion.copy(source.quaternion);
  clone.rotation.order = source.rotation.order;
  clone.scale.copy(source.scale);
  clone.up.copy(source.up);
  clone.matrixAutoUpdate = source.matrixAutoUpdate;
  clone.matrix.copy(source.matrix);
  clone.matrixWorldAutoUpdate = source.matrixWorldAutoUpdate;
  if (clone.matrixAutoUpdate) clone.updateMatrix();
  clone.layers.mask = source.layers.mask;
  clone.renderOrder = source.renderOrder;
  clone.frustumCulled = source.frustumCulled;
  clone.castShadow = source.castShadow;
  clone.receiveShadow = source.receiveShadow;
  clone.userData = {};
  if (source.isLight) {
    if (source.color && clone.color) clone.color.copy(source.color);
    if (source.groundColor && clone.groundColor) clone.groundColor.copy(source.groundColor);
    if (typeof source.intensity === 'number') clone.intensity = source.intensity;
    if (typeof source.distance === 'number') clone.distance = source.distance;
    if (typeof source.decay === 'number') clone.decay = source.decay;
    if (typeof source.angle === 'number') clone.angle = source.angle;
    if (typeof source.penumbra === 'number') clone.penumbra = source.penumbra;
    if (typeof source.width === 'number') clone.width = source.width;
    if (typeof source.height === 'number') clone.height = source.height;
  }
  objectMap.set(source, clone);
  for (const child of source.children || []) clone.add(createAnimationExportNode(child, objectMap, materialMap, materialCounter));
  return clone;
}

function createAnimationExportClone(document) {
  const root = new THREE.Group();
  root.name = 'Bl3nd Animated Scene';
  const objectMap = new Map();
  const materialMap = new Map();
  const materialCounter = { value: 0 };
  const meshRoot = createAnimationExportNode(document.content, objectMap, materialMap, materialCounter);
  root.add(meshRoot);

  for (const camera of document.cameras || []) {
    root.add(createAnimationExportNode(camera, objectMap, materialMap, materialCounter));
  }
  for (const light of document.lights || []) {
    root.add(createAnimationExportNode(light, objectMap, materialMap, materialCounter));
  }
  return { root, objectMap, materialMap };
}

function disposeAnimationExportClone(root, materialMap) {
  const geometries = new Set();
  root?.traverse?.(node => { if (node.isMesh && node.geometry) geometries.add(node.geometry); });
  for (const geometry of geometries) geometry.dispose?.();
  for (const { material } of materialMap?.values?.() || []) {
    for (const key of Object.keys(material || {})) {
      if (material[key]?.isTexture) material[key].dispose?.();
    }
    material?.dispose?.();
  }
}

function collectMaterialSlots(targets) {
  const slots = [];
  for (const target of targets) {
    if (!target.materialSlots.length) continue;
    const materials = materialSlots(target.object.material);
    for (const slotIndex of target.materialSlots) {
      const material = materials[slotIndex];
      if (material?.color && typeof material.roughness === 'number' && typeof material.metalness === 'number') {
        slots.push({ object: target.object, slotIndex, material });
      }
    }
  }
  return slots;
}

function captureRuntimeState(document) {
  // SceneDocument.applyTransformAnimation evaluates every scene target and every
  // animated material slot, including muted/disabled lanes. Snapshot the entire
  // lightweight runtime state so export cannot leave an unrelated item changed.
  const objects = [...new Set([...(document.objects || []), ...(document.cameras || []), ...(document.lights || [])])];
  const transforms = new Map(objects.map(object => [object, snapshotTransform(object)]));
  const materials = new Map();
  for (const mesh of document.objects || []) {
    for (const material of materialSlots(mesh.material)) {
      if (material && !materials.has(material)) materials.set(material, snapshotMaterial(material));
    }
  }
  const spotTargets = new Map();
  for (const light of document.lights || []) {
    const target = document.lightTargets?.get(light);
    if (target) spotTargets.set(target, snapshotTransform(target));
  }
  return { transforms, materials, spotTargets };
}

function restoreRuntimeState(document, state) {
  for (const [object, transform] of state.transforms) {
    object.position.copy(transform.position);
    object.quaternion.copy(transform.quaternion);
    object.scale.copy(transform.scale);
    object.updateMatrix();
    if (document.cameras?.includes(object)) document.cameraHelpers?.get(object)?.update?.();
    if (document.lights?.includes(object)) document.syncLightTransform?.(object);
  }
  for (const [material, snapshot] of state.materials) restoreMaterial(material, snapshot);
  for (const [target, transform] of state.spotTargets) {
    target.position.copy(transform.position);
    target.quaternion.copy(transform.quaternion);
    target.scale.copy(transform.scale);
    target.updateMatrix();
  }
  document.content?.updateMatrixWorld?.(true);
  document.scene?.updateMatrixWorld?.(true);
}

function buildMaterialPointerTracks(gltf, materialSlotsToCapture, sampleData, times) {
  const tracks = [];
  for (const item of materialSlotsToCapture) {
    const record = sampleData.get(item.material);
    const exportMaterial = gltf.materials?.find(material => material.name === record?.marker);
    if (!record || !exportMaterial) continue;
    const materialIndex = gltf.materials.indexOf(exportMaterial);
    const pointerBase = `/materials/${materialIndex}`;
    tracks.push({
      pointer: `${pointerBase}/pbrMetallicRoughness/baseColorFactor`, itemSize: 4, times,
      values: record.colors.flatMap(value => value)
    });
    tracks.push({
      pointer: `${pointerBase}/pbrMetallicRoughness/roughnessFactor`, itemSize: 1, times,
      values: record.roughness
    });
    tracks.push({
      pointer: `${pointerBase}/pbrMetallicRoughness/metallicFactor`, itemSize: 1, times,
      values: record.metalness
    });
    if (exportMaterial.normalTexture && record.detailStrength.length === times.length) {
      tracks.push({ pointer: `${pointerBase}/normalTexture/scale`, itemSize: 1, times, values: record.detailStrength });
    }
  }
  return tracks;
}

export class ModelIO {
  constructor(document, notify, viewport = null) { this.document=document; this.notify=notify; this.viewport=viewport; }

  async importFile(file) {
    const ext = extension(file.name); let imported;
    if (ext === 'obj') imported = new OBJLoader().parse(await file.text());
    else if (ext === 'stl') imported = new THREE.Mesh(new STLLoader().parse(await file.arrayBuffer()),new THREE.MeshStandardMaterial({color:0xc8cbd0,roughness:0.65}));
    else if (ext === 'glb' || ext === 'gltf') {
      const loader = new GLTFLoader();
      const data = ext === 'gltf' ? await file.text() : await file.arrayBuffer();
      const base = file.name.includes('/') ? file.name.slice(0,file.name.lastIndexOf('/')+1) : '';
      const gltf = await new Promise((resolve,reject) => loader.parse(data,base,resolve,reject));
      imported = gltf.scene;
    } else throw new Error('Choose a .glb, .gltf, .obj, or .stl file.');
    imported.updateMatrixWorld(true);
    const created=[];
    imported.traverse(child => {
      if (!child.isMesh || !child.geometry?.getAttribute('position')) return;
      const geometry=child.geometry.clone(); geometry.applyMatrix4(child.matrixWorld);
      const material=Array.isArray(child.material) ? child.material[0]?.clone?.() : child.material?.clone?.();
      const name=child.name || file.name.replace(/\.[^.]+$/,'');
      created.push(this.document.addMeshFromGeometry(geometry,name,new THREE.Vector3(),material));
      geometry.dispose();
    });
    if (!created.length) throw new Error('No polygon mesh was found in this file.');
    this.notify?.(`Imported ${created.length} mesh${created.length===1?'':'es'} from ${file.name}`,'success');
    return created;
  }

  async exportFile(format='glb') {
    const group=this.document.content; if (!this.document.objects.length) throw new Error('Add or import a mesh before exporting.');
    let blob,filename;
    const resumeWaterAnimation = this.viewport?.pauseWaterAnimationsForExport?.();
    try {
      if (format === 'glb' || format === 'gltf') {
        const exporter=new GLTFExporter();
        const result=await new Promise((resolve,reject)=>exporter.parse(group,resolve,reject,{binary:format==='glb',onlyVisible:true,trs:false}));
        blob=format==='glb' ? new Blob([result],{type:'model/gltf-binary'}) : new Blob([JSON.stringify(result,null,2)],{type:'model/gltf+json'});
        filename=`bl3nd-export.${format}`;
      } else if (format === 'obj') {
        blob=new Blob([new OBJExporter().parse(group)],{type:'text/plain'}); filename='bl3nd-export.obj';
      } else if (format === 'stl') {
        const output=new STLExporter().parse(group,{binary:true});
        blob=new Blob([output],{type:'model/stl'}); filename='bl3nd-export.stl';
      } else throw new Error('Unsupported export format.');
      downloadBlob(blob,filename); this.notify?.(`Exported ${filename}`,'success');
    } finally {
      resumeWaterAnimation?.();
    }
  }

  async exportAnimatedFile({ format = 'glb', sampleStep = 4 } = {}) {
    if (!['glb', 'gltf'].includes(format)) throw new Error('Choose animated GLB or glTF JSON export.');
    if (this.document.mode !== 'object') throw new Error('Switch to Object Mode before exporting animated models.');
    const targets = collectAnimationExportTargets(this.document);
    if (!targets.length) throw new Error('No enabled Transform or Material animation was found in this scene.');
    if (targets.length > ANIMATION_EXPORT_LIMITS.maxTargets) {
      throw new Error(`Animated export supports up to ${ANIMATION_EXPORT_LIMITS.maxTargets} animated scene targets at a time.`);
    }
    if (targets.some(target => target.object.isRectAreaLight)) {
      throw new Error('Animated Area Light export is not supported by glTF punctual lights. Convert the animated Area Light to a Point or Spot Light first.');
    }
    const settings = { ...this.document.getAnimationSettings(), sampleStep };
    const sourceFrames = collectAnimationExportSourceFrames(this.document, targets, settings);
    if (!sourceFrames.ok) throw new Error(sourceFrames.reason);
    const schedule = buildAnimationExportSchedule(settings, sourceFrames.frames);
    if (!schedule.ok) throw new Error(schedule.reason);

    const materialSlotsToCapture = collectMaterialSlots(targets);
    const originalState = captureRuntimeState(this.document);
    const times = schedule.frames.map(frame => (frame - schedule.startFrame) / schedule.fps);
    let root = null, objectMap = new Map(), materialMap = new Map();
    let resumeWaterAnimation = null;
    let sourceStateRestored = false;
    try {
      // Clone after freezing renderer-only Water motion, then resume the live preview.
      // Geometry/material/texture copies isolate the export from edits during GLTF encoding.
      resumeWaterAnimation = this.viewport?.pauseWaterAnimationsForExport?.() || null;
      ({ root, objectMap, materialMap } = createAnimationExportClone(this.document));
      const resumeAfterClone = resumeWaterAnimation;
      resumeWaterAnimation = null;
      resumeAfterClone?.();

      const transformSamples = new Map(targets.filter(target => target.transform).map(target => [target.object, { position: [], quaternion: [], scale: [] }]));
      const spotTargetSamples = new Map((this.document.lights || []).filter(light => light.isSpotLight && transformSamples.has(light) && this.document.lightTargets?.has(light))
        .map(light => [light, { position: [] }]));
      const materialSamples = new Map(materialSlotsToCapture.map(item => [item.material, {
        marker: materialMap.get(item.material)?.marker,
        colors: [], roughness: [], metalness: [], detailStrength: []
      }]));
      const sourceObjects = targets.map(target => target.object);

      for (const frame of schedule.frames) {
        this.document.applyTransformAnimation(frame);
        for (const object of sourceObjects) {
          const clone = objectMap.get(object);
          if (!clone) continue;
          copyObjectTransform(object, clone);
          const sample = transformSamples.get(object);
          if (sample) {
            sample.position.push(...object.position.toArray());
            sample.quaternion.push(...object.quaternion.toArray());
            sample.scale.push(...object.scale.toArray());
          }
        }
        for (const [sourceLight, sample] of spotTargetSamples) {
          const sourceTarget = this.document.lightTargets.get(sourceLight);
          if (sourceTarget) sample.position.push(...sourceTarget.position.toArray());
        }
        for (const item of materialSlotsToCapture) {
          const sample = materialSamples.get(item.material);
          const material = item.material;
          sample.colors.push([material.color.r, material.color.g, material.color.b, finite(material.opacity, 1)]);
          sample.roughness.push(finite(material.roughness));
          sample.metalness.push(finite(material.metalness));
          sample.detailStrength.push(finite(material.normalScale?.x, 1));
          const cloneMaterial = materialMap.get(material)?.material;
          if (cloneMaterial) copyMaterialState(material, cloneMaterial);
        }
      }

      // A glTF rest pose is the first exported sample, independent of the live playhead.
      for (const object of sourceObjects) {
        const clone = objectMap.get(object);
        const sample = transformSamples.get(object);
        if (!clone || !sample?.position.length) continue;
        clone.position.fromArray(sample.position.slice(0, 3));
        clone.quaternion.fromArray(sample.quaternion.slice(0, 4));
        clone.scale.fromArray(sample.scale.slice(0, 3));
        clone.updateMatrix();
      }
      for (const item of materialSlotsToCapture) {
        const cloneMaterial = materialMap.get(item.material)?.material;
        const sample = materialSamples.get(item.material);
        if (!cloneMaterial || !sample?.colors.length) continue;
        cloneMaterial.color.setRGB(...sample.colors[0].slice(0, 3));
        cloneMaterial.opacity = sample.colors[0][3];
        cloneMaterial.roughness = sample.roughness[0];
        cloneMaterial.metalness = sample.metalness[0];
        cloneMaterial.normalScale?.set(sample.detailStrength[0], sample.detailStrength[0]);
      }

      const transformTracks = [];
      for (const [sourceObject, sample] of transformSamples) {
        const clone = objectMap.get(sourceObject);
        if (!clone || !sample.position.length) continue;
        transformTracks.push(new THREE.VectorKeyframeTrack(`${clone.uuid}.position`, times, sample.position));
        transformTracks.push(new THREE.QuaternionKeyframeTrack(`${clone.uuid}.quaternion`, times, sample.quaternion));
        transformTracks.push(new THREE.VectorKeyframeTrack(`${clone.uuid}.scale`, times, sample.scale));
      }
      // A glTF spot direction is the light node's local -Z axis. Bl3nd derives
      // its Three.js target from the animated light quaternion, so keep the
      // target at the first sampled aim point rather than exporting a detached node.
      for (const [sourceLight, sample] of spotTargetSamples) {
        const cloneLight = objectMap.get(sourceLight);
        if (cloneLight?.target && sample.position.length >= 3) cloneLight.target.position.fromArray(sample.position.slice(0, 3));
      }
      const clip = new THREE.AnimationClip('Bl3nd Scene Animation', -1, transformTracks);

      // Restore before the asynchronous encoder yields control. Subsequent user edits
      // must not be overwritten when the export Promise finally settles.
      restoreRuntimeState(this.document, originalState);
      sourceStateRestored = true;

      const exporter = new GLTFExporter();
      const exported = await new Promise((resolve, reject) => exporter.parse(root, resolve, reject, {
        binary: format === 'glb', onlyVisible: true, trs: true,
        animations: transformTracks.length ? [clip] : []
      }));

      let blob;
      let materialChannelCount = 0;
      if (format === 'glb') {
        if (!(exported instanceof ArrayBuffer) || exported.byteLength < 20) {
          throw new Error('The animation exporter did not return a binary GLB.');
        }
        const gltfView = new DataView(exported);
        if (gltfView.getUint32(0, true) !== 0x46546c67) throw new Error('The animation exporter returned an invalid GLB header.');
        const parsedJson = (() => {
          for (let offset = 12; offset + 8 <= gltfView.byteLength;) {
            const length = gltfView.getUint32(offset, true), type = gltfView.getUint32(offset + 4, true);
            if (offset + 8 + length > gltfView.byteLength) throw new Error('The exported GLB contains a truncated chunk.');
            if (type === 0x4e4f534a) return JSON.parse(new TextDecoder().decode(new Uint8Array(exported, offset + 8, length)).replace(/[\u0000\u0020]+$/g, ''));
            offset += 8 + length;
          }
          throw new Error('The exported GLB did not contain JSON metadata.');
        })();
        const pointerTracks = buildMaterialPointerSamples(parsedJson, materialSlotsToCapture, materialSamples, times);
        const extended = appendAnimationPointerTracksToGlb(exported, pointerTracks);
        materialChannelCount = extended.channelCount;
        blob = new Blob([extended.arrayBuffer], { type: 'model/gltf-binary' });
      } else {
        if (!exported || typeof exported !== 'object') throw new Error('The animation exporter did not return glTF JSON.');
        const pointerTracks = buildMaterialPointerSamples(exported, materialSlotsToCapture, materialSamples, times);
        if (pointerTracks.length) {
          const binary = decodeEmbeddedGltfBuffer(exported);
          const extended = appendAnimationPointerTracks(exported, binary, pointerTracks);
          materialChannelCount = extended.channelCount;
          if (!extended.gltf.buffers?.length) extended.gltf.buffers = [{ byteLength: extended.binary.length }];
          extended.gltf.buffers[0].byteLength = extended.binary.length;
          extended.gltf.buffers[0].uri = encodeEmbeddedGltfBuffer(extended.binary);
          blob = new Blob([JSON.stringify(extended.gltf, null, 2)], { type: 'model/gltf+json' });
        } else {
          blob = new Blob([JSON.stringify(exported, null, 2)], { type: 'model/gltf+json' });
        }
      }

      const transformTargetCount = [...transformSamples.values()].filter(sample => sample.position.length > 0).length;
      const filename = `bl3nd-animated-export.${format}`;
      downloadBlob(blob, filename);
      this.notify?.(`Exported ${filename} · ${schedule.frames.length} samples · ${transformTargetCount} Transform targets · ${materialChannelCount} Material channels.`, 'success');
      return { filename, frameCount: schedule.frames.length, transformTargets: transformTargetCount, materialChannels: materialChannelCount, thinned: schedule.thinned };
    } finally {
      try {
        if (!sourceStateRestored) restoreRuntimeState(this.document, originalState);
      } finally {
        try { resumeWaterAnimation?.(); }
        finally { disposeAnimationExportClone(root, materialMap); }
      }
    }
  }
}

function buildMaterialPointerSamples(gltf, materialSlotsToCapture, materialSamples, times) {
  const tracks = [];
  for (const item of materialSlotsToCapture) {
    const sample = materialSamples.get(item.material);
    const exportedMaterial = gltf.materials?.find(material => material.name === sample?.marker);
    if (!sample || !exportedMaterial) continue;
    const materialIndex = gltf.materials.indexOf(exportedMaterial);
    const prefix = `/materials/${materialIndex}`;
    tracks.push({ pointer: `${prefix}/pbrMetallicRoughness/baseColorFactor`, itemSize: 4, times, values: sample.colors.flat() });
    tracks.push({ pointer: `${prefix}/pbrMetallicRoughness/roughnessFactor`, itemSize: 1, times, values: sample.roughness });
    tracks.push({ pointer: `${prefix}/pbrMetallicRoughness/metallicFactor`, itemSize: 1, times, values: sample.metalness });
    if (exportedMaterial.normalTexture) tracks.push({ pointer: `${prefix}/normalTexture/scale`, itemSize: 1, times, values: sample.detailStrength });
  }
  return tracks;
}
