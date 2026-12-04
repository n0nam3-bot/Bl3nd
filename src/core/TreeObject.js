export const TREE_GEOMETRY_BUDGET = Object.freeze({
  maxComponents: 4,
  maxRadialSegments: 6,
  maxVertices: 192,
  maxTriangles: 96
});

export const TREE_DEFAULTS = Object.freeze({
  pine: Object.freeze({ label: 'Pine', color: 0x466b42, trunkHeight: 2.2 }),
  oak: Object.freeze({ label: 'Oak', color: 0x567846, trunkHeight: 2.25 }),
  cluster: Object.freeze({ label: 'Cluster', color: 0x63824c, trunkHeight: 2.25 })
});

export function normalizeTreeKind(value, fallback = 'pine') {
  const key = String(value || '').trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, key)) return key;
  return Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, fallback) ? fallback : 'pine';
}

export function isTreeObject(object) {
  return object?.userData?.bl3ndEnvironmentType === 'tree'
    && Object.prototype.hasOwnProperty.call(TREE_DEFAULTS, object?.userData?.bl3ndTreeKind);
}

/** Build a single bounded, Z-up geometry from a trunk and simple low-poly crowns. */
export function createTreeGeometry(THREE, value = 'pine') {
  if (!THREE?.BufferGeometry || !THREE?.CylinderGeometry || !THREE?.ConeGeometry || !THREE?.IcosahedronGeometry) {
    throw new TypeError('Tree geometry requires the Three.js geometry constructors.');
  }
  const kind = normalizeTreeKind(value);
  const definition = TREE_DEFAULTS[kind];
  const parts = [];
  const radial = TREE_GEOMETRY_BUDGET.maxRadialSegments;
  const trunk = new THREE.CylinderGeometry(0.14, 0.2, definition.trunkHeight, radial, 1, false);
  trunk.rotateX(Math.PI / 2);
  trunk.translate(0, 0, definition.trunkHeight / 2);
  parts.push(trunk);

  if (kind === 'pine') {
    for (const crown of [
      { radius: 1.08, height: 2.2, z: 1.75 },
      { radius: 0.86, height: 1.75, z: 2.65 },
      { radius: 0.62, height: 1.45, z: 3.45 }
    ]) {
      const geometry = new THREE.ConeGeometry(crown.radius, crown.height, radial, 1, false);
      geometry.rotateX(Math.PI / 2);
      geometry.translate(0, 0, crown.z);
      parts.push(geometry);
    }
  } else if (kind === 'oak') {
    const crown = new THREE.IcosahedronGeometry(1.35, 0);
    crown.translate(0, 0, 3.1);
    parts.push(crown);
  } else {
    for (const crown of [
      { radius: 0.82, x: -0.55, y: 0, z: 2.85 },
      { radius: 0.82, x: 0.55, y: 0, z: 2.85 },
      { radius: 0.82, x: 0, y: 0.34, z: 3.42 }
    ]) {
      const geometry = new THREE.IcosahedronGeometry(crown.radius, 0);
      geometry.translate(crown.x, crown.y, crown.z);
      parts.push(geometry);
    }
  }

  const positions = [];
  const indices = [];
  let vertexOffset = 0;
  try {
    for (const part of parts) {
      const position = part.getAttribute('position');
      if (!position) throw new Error('A tree component has no position attribute.');
      for (let index = 0; index < position.count; index++) {
        positions.push(position.getX(index), position.getY(index), position.getZ(index));
      }
      const sourceIndex = part.getIndex();
      if (sourceIndex) {
        for (let index = 0; index < sourceIndex.count; index++) indices.push(vertexOffset + sourceIndex.getX(index));
      } else {
        for (let index = 0; index < position.count; index++) indices.push(vertexOffset + index);
      }
      vertexOffset += position.count;
    }
    const triangleCount = indices.length / 3;
    if (parts.length > TREE_GEOMETRY_BUDGET.maxComponents
      || vertexOffset > TREE_GEOMETRY_BUDGET.maxVertices
      || !Number.isInteger(triangleCount)
      || triangleCount > TREE_GEOMETRY_BUDGET.maxTriangles) {
      throw new Error('Tree geometry exceeded its conservative vertex/triangle budget.');
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
  } finally {
    for (const part of parts) part.dispose?.();
  }
}
