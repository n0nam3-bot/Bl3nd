import { canSetSceneCollectionParent } from './SceneCollections.js';
import { getSceneObjectDepth, isObjectHierarchyVisible } from './ObjectParenting.js';

const ELEMENT_QUERY_ALIASES = [
  ['vertex', 'vertices', 'vert', 'verts', 'v'],
  ['edge', 'edges', 'e'],
  ['face', 'faces', 'f']
];
const MAX_ELEMENT_ROWS = 250;

function parseElementQuery(search) {
  const clean = String(search || '').trim().toLocaleLowerCase();
  const typed = clean.match(/^(vertex|vertices|vert|verts|v|edge|edges|e|face|faces|f)\s*#?\s*0*(\d+)$/);
  if (typed) {
    const type = ELEMENT_QUERY_ALIASES.find(aliases => aliases.includes(typed[1]))?.[0];
    return type ? { type, id: Number(typed[2]) - 1 } : null;
  }
  // Preserve the original numeric-search behavior: a bare number finds a Face.
  const numericFace = clean.match(/^#?0*(\d+)$/);
  return numericFace ? { type: 'face', id: Number(numericFace[1]) - 1 } : null;
}

function elementMatches({ search, typedQuery, type, id, name, extra = '' }) {
  if (!search) return true;
  if (typedQuery) return typedQuery.type === type && typedQuery.id === id;
  return `${name} ${extra}`.toLocaleLowerCase().includes(search);
}

function collectMatches(items, { type, search, objectMatches, typedQuery, shouldScan, describe }) {
  if (!shouldScan) return { items: [], total: 0 };
  if (!search || objectMatches) {
    return { items: items.slice(0, MAX_ELEMENT_ROWS).map(describe), total: items.length };
  }
  if (typedQuery) {
    if (typedQuery.type !== type || typedQuery.id < 0 || typedQuery.id >= items.length) return { items: [], total: 0 };
    const item = describe(items[typedQuery.id], typedQuery.id);
    return { items: item ? [item] : [], total: item ? 1 : 0 };
  }

  const matches = [];
  let total = 0;
  for (let id = 0; id < items.length; id++) {
    const item = describe(items[id], id);
    if (!elementMatches({ search, typedQuery, type, id, name: item.name, extra: item.searchText || item.detail || '' })) continue;
    total++;
    if (matches.length < MAX_ELEMENT_ROWS) matches.push(item);
  }
  return { items: matches, total };
}

/** Build a renderer-independent, searchable scene/object/vertex/edge/face tree. */
export function buildSceneExplorerRows({
  objects = [],
  collections = [],
  collapsedCollections = new Set(),
  activeCollectionId = null,
  cameras = [],
  activeCamera = null,
  lights = [],
  activeLight = null,
  viewingCamera = null,
  activeObject = null,
  selectedObjects = [],
  mode = 'object',
  expandedObjects = new Set(),
  expandedVertices = new Set(),
  expandedEdges = new Set(),
  expandedFaces = new Set(),
  query = ''
} = {}) {
  const selected = selectedObjects instanceof Set ? selectedObjects : new Set(selectedObjects || []);
  const search = String(query || '').trim().toLocaleLowerCase();
  const typedQuery = parseElementQuery(search);
  const rows = [];
  const objectSet = new Set(objects);

  const appendObject = (object, objectIndex, targetRows = rows, forceShow = false) => {
    const name = String(object?.name || `Mesh ${objectIndex + 1}`);
    const hem = object?.userData?.hem;
    const coldStats = object?.userData?.bl3ndColdMeshStats;
    const positions = Array.isArray(hem?.positions) ? hem.positions : [];
    const vertices = Array.isArray(hem?.vertices) ? hem.vertices : positions;
    const edges = Array.isArray(hem?.edges) ? hem.edges : [];
    const faces = Array.isArray(hem?.faces) ? hem.faces : [];
    const vertexCount = hem ? vertices.length : Math.max(0, Number(coldStats?.vertices) || 0);
    const edgeCount = hem ? edges.length : Math.max(0, Number(coldStats?.edges) || 0);
    const faceCount = hem ? faces.length : Math.max(0, Number(coldStats?.faces) || 0);
    const objectMatches = !search || name.toLocaleLowerCase().includes(search);
    const isActiveEditObject = object === activeObject && mode === 'edit';
    const parentObject = objectSet.has(object?.parent) ? object.parent : null;
    const parentDepth = getSceneObjectDepth(object, objectSet) || 0;

    const groups = [
      {
        kind: 'vertices', singular: 'vertex', count: vertices.length, set: expandedVertices,
        selection: hem?.vertexSelection, items: vertices,
        describe: (vertex, vertexId) => {
          const position = positions[vertexId];
          const coordinates = Array.isArray(position) ? position.slice(0, 3).map(value => Number(value).toFixed(2)).join(', ') : '';
          return { kind: 'vertex', vertexId, name: `Vertex ${String(vertexId + 1).padStart(3, '0')}`, detail: coordinates };
        }
      },
      {
        kind: 'edges', singular: 'edge', count: edges.length, set: expandedEdges,
        selection: hem?.edgeSelection, items: edges,
        describe: (edge, edgeId) => {
          const endpoints = Array.isArray(edge?.vertices) ? edge.vertices : [];
          const endpointLabel = endpoints.length >= 2
            ? `V${String(Number(endpoints[0]) + 1).padStart(3, '0')}–V${String(Number(endpoints[1]) + 1).padStart(3, '0')}`
            : 'Endpoints unavailable';
          return {
            kind: 'edge', edgeId,
            name: `Edge ${String(edgeId + 1).padStart(3, '0')}`,
            detail: endpointLabel,
            searchText: endpoints.map(id => `vertex ${Number(id) + 1}`).join(' ')
          };
        }
      },
      {
        kind: 'faces', singular: 'face', count: faces.length, set: expandedFaces,
        selection: hem?.faceSelection, items: faces,
        describe: (face, faceId) => ({
          kind: 'face', faceId,
          name: `Face ${String(faceId + 1).padStart(3, '0')}`,
          detail: `${face?.length || 0}V`,
          vertexCount: face?.length || 0
        })
      }
    ];

    const results = groups.map(group => {
      const typedSearchTargetsGroup = Boolean(typedQuery && typedQuery.type === group.singular);
      const shouldScan = !search
        ? group.set.has(object)
        : objectMatches
          ? group.set.has(object) || typedSearchTargetsGroup
          : Boolean(typedSearchTargetsGroup || !typedQuery);
      return {
        ...group,
        result: collectMatches(group.items, {
          type: group.singular, search, objectMatches, typedQuery, shouldScan,
          describe: group.describe
        })
      };
    });
    const hasElementMatches = results.some(group => group.result.total > 0);
    if (search && !objectMatches && !hasElementMatches && !forceShow) return;

    const elementSearch = Boolean(search && !objectMatches && hasElementMatches);
    targetRows.push({
      kind: 'object', object, objectIndex, name,
      vertexCount, edgeCount, faceCount,
      active: object === activeObject, selected: selected.has(object), visible: isObjectHierarchyVisible(object),
      parentName: parentObject ? String(parentObject.name || 'Object') : '', parentDepth,
      locked: object.userData?.selectionLocked === true,
      expanded: isObjectHierarchyVisible(object) && (expandedObjects.has(object) || elementSearch)
    });

    if (!isObjectHierarchyVisible(object) || (!expandedObjects.has(object) && !elementSearch)) return;

    for (const group of results) {
      const expanded = group.set.has(object) || (elementSearch && group.result.total > 0);
      targetRows.push({
        kind: group.kind, object, objectIndex, count: group.count,
        selectedCount: isActiveEditObject ? (group.selection?.size || 0) : 0,
        expanded, icon: group.kind === 'vertices' ? '•' : group.kind === 'edges' ? '━' : '◫'
      });
      if (!expanded) continue;

      for (const item of group.result.items) {
        targetRows.push({
          ...item,
          object, objectIndex,
          selected: isActiveEditObject && Boolean(group.selection?.has(item.vertexId ?? item.edgeId ?? item.faceId)),
          locked: object.userData?.selectionLocked === true,
          active: group.kind === 'faces' && isActiveEditObject && Boolean(group.selection?.has(item.faceId))
        });
      }
      if (group.result.total > group.result.items.length) {
        targetRows.push({
          kind: 'limit', object, objectIndex, elementType: group.singular,
          shown: group.result.items.length, total: group.result.total
        });
      }
    }
  };

  if (Array.isArray(collections) && collections.length) {
    const validCollections = collections.filter(collection => collection && typeof collection.id === 'string');
    const collectionIds = new Set(validCollections.map(collection => collection.id));
    const firstCollectionId = validCollections.find(collection => !collection.parentId)?.id || validCollections[0]?.id;
    const childrenByParent = new Map();
    const membersByCollection = new Map(validCollections.map(collection => [collection.id, []]));
    for (const collection of validCollections) {
      const parentId = collection.parentId && collectionIds.has(collection.parentId) ? collection.parentId : null;
      if (!childrenByParent.has(parentId)) childrenByParent.set(parentId, []);
      childrenByParent.get(parentId).push(collection);
    }
    objects.forEach((object, objectIndex) => {
      const assigned = typeof object?.userData?.bl3ndCollectionId === 'string'
        ? object.userData.bl3ndCollectionId : firstCollectionId;
      const collectionId = collectionIds.has(assigned) ? assigned : firstCollectionId;
      membersByCollection.get(collectionId)?.push({ object, objectIndex });
    });

    const visitCollection = (collection, depth = 0, revealSubtree = false) => {
      const collectionMatches = Boolean(search && String(collection.name || '').toLocaleLowerCase().includes(search));
      const reveal = revealSubtree || collectionMatches;
      const memberRows = [];
      const members = membersByCollection.get(collection.id) || [];
      for (const member of members) appendObject(member.object, member.objectIndex, memberRows, reveal);
      for (const row of memberRows) row.collectionDepth = depth;

      const childRows = [];
      const children = childrenByParent.get(collection.id) || [];
      let matchingChild = false;
      for (const child of children) {
        const result = visitCollection(child, depth + 1, reveal);
        if (result.matches) matchingChild = true;
        childRows.push(...result.rows);
      }
      const matches = !search || reveal || memberRows.length > 0 || matchingChild;
      if (!matches) return { rows: [], matches: false };

      const expanded = !collapsedCollections.has(collection.id) || Boolean(search) || reveal;
      const siblings = validCollections.filter(item => (item.parentId || null) === (collection.parentId || null));
      const siblingIndex = siblings.findIndex(item => item.id === collection.id);
      const previousSibling = siblingIndex > 0 ? siblings[siblingIndex - 1] : null;
      const parent = validCollections.find(item => item.id === collection.parentId) || null;
      const outdentTargetId = parent?.parentId || null;
      const directObjectCount = members.length;
      const countSubtree = (id, countSelected = false) => {
        const ownMembers = membersByCollection.get(id) || [];
        const ownCount = countSelected ? ownMembers.filter(member => selected.has(member.object)).length : ownMembers.length;
        return ownCount + (childrenByParent.get(id) || []).reduce((sum, child) => sum + countSubtree(child.id, countSelected), 0);
      };
      const descendantObjectCount = countSubtree(collection.id);
      const selectedCount = countSubtree(collection.id, true);
      const row = {
        kind: 'collection', collection, collectionId: collection.id,
        parentId: collection.parentId || null, depth,
        name: String(collection.name || 'Collection'),
        objectCount: directObjectCount, descendantObjectCount,
        selectedCount,
        canDelete: validCollections.length > 1,
        active: activeCollectionId === collection.id, expanded,
        hasChildren: members.length > 0 || children.length > 0,
        canIndent: Boolean(previousSibling && canSetSceneCollectionParent(validCollections, collection.id, previousSibling.id)),
        indentTargetId: previousSibling?.id || '',
        canOutdent: Boolean(parent && canSetSceneCollectionParent(validCollections, collection.id, outdentTargetId)),
        outdentTargetId
      };
      const resultRows = [row];
      if (expanded) resultRows.push(...memberRows, ...childRows);
      return { rows: resultRows, matches };
    };

    for (const root of childrenByParent.get(null) || []) {
      rows.push(...visitCollection(root).rows);
    }
  } else {
    objects.forEach((object, objectIndex) => appendObject(object, objectIndex));
  }

  cameras.forEach((camera, cameraIndex) => {
    const name = String(camera?.name || `Camera ${cameraIndex + 1}`);
    if (search && !`${name} camera`.toLocaleLowerCase().includes(search)) return;
    rows.push({
      kind: 'camera', camera, cameraIndex, name,
      active: camera === activeCamera,
      viewing: camera === viewingCamera,
      visible: camera?.userData?.bl3ndCameraGuideVisible !== false,
      fov: Number.isFinite(camera?.fov) ? camera.fov : 48
    });
  });

  lights.forEach((light, lightIndex) => {
    const type = light?.userData?.bl3ndLightType || 'point';
    const name = String(light?.name || `${type} light ${lightIndex + 1}`);
    if (search && !`${name} ${type} light`.toLocaleLowerCase().includes(search)) return;
    rows.push({
      kind: 'light', light, lightIndex, name, type,
      active: light === activeLight,
      visible: light?.userData?.bl3ndLightVisible !== false,
      intensity: Number.isFinite(light?.intensity) ? light.intensity : 0,
      color: `#${light?.color?.getHexString?.() || 'ffffff'}`
    });
  });

  return rows;
}

export function summarizeSceneExplorer({ objects = [], selectedObjects = [] } = {}) {
  const selected = selectedObjects instanceof Set ? selectedObjects.size : (selectedObjects?.length || 0);
  return {
    objectCount: objects.length,
    selectedCount: Math.min(objects.length, Math.max(0, selected))
  };
}
