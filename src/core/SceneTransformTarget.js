/** Resolve which independent scene item owns a modal transform. */
export function resolveSceneTransformTarget(document, type) {
  if (!document || !['move', 'rotate', 'scale'].includes(type)) {
    return { kind: 'none', object: null, reason: 'Select a mesh or light before transforming.' };
  }

  if (document.mode === 'edit') {
    const mesh = document.activeObject;
    return mesh?.userData?.hem
      ? { kind: 'mesh', object: mesh }
      : { kind: 'none', object: null, reason: 'Select mesh elements before transforming.' };
  }

  if (document.activeSelectionKind === 'light') {
    const light = document.activeLight;
    if (!light || !document.lights?.includes(light)) {
      return { kind: 'none', object: null, reason: 'Select a scene light before transforming.' };
    }
    if (type === 'scale' && light.userData?.bl3ndLightType !== 'area') {
      return {
        kind: 'unsupported', object: light,
        reason: 'Scale is available for Area lights. Point and Spot lights use their Distance / Angle settings instead.'
      };
    }
    return { kind: 'light', object: light };
  }

  if (document.activeSelectionKind === 'camera') {
    return { kind: 'none', object: null, reason: 'Camera transforms are edited from the Scene panel; select a mesh or light for G/R/S.' };
  }

  const mesh = document.activeObject;
  return mesh?.userData?.hem
    ? { kind: 'mesh', object: mesh }
    : { kind: 'none', object: null, reason: 'Select a mesh or light before transforming.' };
}
