/**
 * Resolve a viewport click between editable mesh geometry and independent
 * scene helpers. Bone/light guides may only win while visually in front of
 * the nearest mesh surface.
 */
export function resolveViewportScenePick({ meshHit = null, occlusionHit = meshHit, boneHit = null, lightHit = null, occlusionSlack = 0 } = {}) {
  const meshDistance = Number(meshHit?.distance);
  const occlusionDistance = Number(occlusionHit?.distance);
  const boneDistance = Number(boneHit?.distance);
  const lightDistance = Number(lightHit?.distance);
  const hasMesh = Number.isFinite(meshDistance) && meshDistance >= 0;
  const hasOcclusion = Number.isFinite(occlusionDistance) && occlusionDistance >= 0;
  const hasBone = Number.isFinite(boneDistance) && boneDistance >= 0
    && typeof boneHit?.armatureId === 'string' && typeof boneHit?.boneId === 'string';
  const hasLight = Number.isFinite(lightDistance) && lightDistance >= 0 && lightHit?.light;
  const slack = Math.max(0, Number(occlusionSlack) || 0);
  const helperCandidates = [];
  if (hasBone) helperCandidates.push({ kind: 'bone', distance: boneDistance, hit: boneHit });
  if (hasLight) helperCandidates.push({ kind: 'light', distance: lightDistance, hit: lightHit });
  helperCandidates.sort((a, b) => a.distance - b.distance);

  const nearestHelper = helperCandidates[0];
  if (nearestHelper && (!hasOcclusion || nearestHelper.distance <= occlusionDistance + slack)) {
    if (nearestHelper.kind === 'bone') {
      return { kind: 'bone', armatureId: boneHit.armatureId, boneId: boneHit.boneId, hit: boneHit };
    }
    return { kind: 'light', light: lightHit.light, hit: lightHit };
  }
  if (hasMesh) return { kind: 'mesh', hit: meshHit };
  return { kind: 'empty', hit: null };
}
