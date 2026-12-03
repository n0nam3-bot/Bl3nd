/**
 * Resolve a scene viewport click between an editable mesh surface and an
 * independent-light guide. A guide may only win when it is not meaningfully
 * occluded by the nearest mesh surface.
 */
export function resolveViewportScenePick({ meshHit = null, lightHit = null, occlusionSlack = 0 } = {}) {
  const meshDistance = Number(meshHit?.distance);
  const lightDistance = Number(lightHit?.distance);
  const hasMesh = Number.isFinite(meshDistance) && meshDistance >= 0;
  const hasLight = Number.isFinite(lightDistance) && lightDistance >= 0 && lightHit?.light;

  if (hasLight && (!hasMesh || lightDistance <= meshDistance + Math.max(0, Number(occlusionSlack) || 0))) {
    return { kind: 'light', light: lightHit.light, hit: lightHit };
  }
  if (hasMesh) return { kind: 'mesh', hit: meshHit };
  return { kind: 'empty', hit: null };
}
