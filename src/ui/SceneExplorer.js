import { isObjectHierarchyVisible } from '../core/ObjectParenting.js';
import { buildSceneExplorerRows, summarizeSceneExplorer } from '../core/SceneExplorerModel.js';

/** UI-only scene tree. Selection and mesh operations remain in CommandBus handlers. */
export class SceneExplorer {
  constructor(root, { getDocument, getViewingCamera = () => null, dispatch, isAdditive = () => false, onExpansionChange = null } = {}) {
    this.root = root;
    this.getDocument = getDocument;
    this.getViewingCamera = getViewingCamera;
    this.dispatch = dispatch;
    this.isAdditive = isAdditive;
    this.onExpansionChange = onExpansionChange;
    this.warmingSearch = null;
    this.expandedObjects = new Set();
    this.collapsedCollections = new Set();
    this.manuallyExpandedObjects = new Set();
    this.autoExpandedObject = null;
    this.expandedVertices = new Set();
    this.expandedEdges = new Set();
    this.expandedFaces = new Set();
    this.query = '';
    this.lastActiveObject = null;
    this.lastRenderKey = '';

    this.searchInput = root?.querySelector('#scene-explorer-search');
    this.tree = root?.querySelector('#scene-explorer-tree');
    this.count = root?.querySelector('#scene-explorer-count');
    this.hint = root?.querySelector('#scene-explorer-hint');
    this.revealButton = root?.querySelector('#scene-explorer-reveal-all');
    this.objectSelectionActions = root?.querySelector('#scene-explorer-object-actions');
    this.selectAllObjectsButton = root?.querySelector('#scene-explorer-select-all-objects');
    this.invertObjectSelectionButton = root?.querySelector('#scene-explorer-invert-object-selection');
    this.deselectObjectsButton = root?.querySelector('#scene-explorer-deselect-objects');
    this.parentObjectsButton = root?.querySelector('#scene-explorer-parent-objects');
    this.clearParentButton = root?.querySelector('#scene-explorer-clear-parent');
    this.joinObjectsButton = root?.querySelector('#scene-explorer-join-objects');
    this.addCollectionButton = root?.querySelector('#scene-explorer-add-collection');

    this.searchInput?.addEventListener('input', () => {
      this.query = this.searchInput.value;
      this.lastRenderKey = '';
      this.refresh();
      this.onExpansionChange?.(null, false);
      void this.warmColdObjectsForElementSearch();
    });
    this.tree?.addEventListener('click', event => this.onTreeClick(event));
    this.revealButton?.addEventListener('click', () => this.dispatch?.('object.reveal_all', {}));
    this.selectAllObjectsButton?.addEventListener('click', () => this.dispatch?.('object.select_all', {}));
    this.invertObjectSelectionButton?.addEventListener('click', () => this.dispatch?.('object.invert_selection', {}));
    this.deselectObjectsButton?.addEventListener('click', () => this.dispatch?.('object.deselect_all', {}));
    this.parentObjectsButton?.addEventListener('click', () => this.dispatch?.('object.parent_to_active', {}));
    this.clearParentButton?.addEventListener('click', () => this.dispatch?.('object.clear_parent', {}));
    this.joinObjectsButton?.addEventListener('click', () => this.dispatch?.('object.join', {}));
    this.addCollectionButton?.addEventListener('click', () => this.dispatch?.('scene.collection.create', {}));
  }

  isObjectExpanded(object) {
    if (this.query.trim()) return true;
    return this.expandedObjects.has(object) || this.expandedVertices.has(object) ||
      this.expandedEdges.has(object) || this.expandedFaces.has(object);
  }

  async warmColdObjectsForElementSearch() {
    const query = this.query.trim().toLocaleLowerCase();
    if (!query || this.warmingSearch) return;
    const scene = this.getDocument?.();
    if (!scene?.objects?.length) return;
    const hasObjectNameMatch = scene.objects.some(object => String(object?.name || '').toLocaleLowerCase().includes(query));
    const typedElementQuery = /^(vertex|vertices|vert|verts|v|edge|edges|e|face|faces|f)\s*#?\s*0*\d+$|^#?0*\d+$/.test(query);
    if (hasObjectNameMatch && !typedElementQuery) return;
    const cold = scene.objects.filter(object => object?.userData?.bl3ndColdMeshRef);
    if (!cold.length) return;
    this.warmingSearch = (async () => {
      for (const object of cold) await this.dispatch?.('object.ensure_mesh_hot', { object });
    })().catch(() => null)
      .finally(() => {
        this.warmingSearch = null;
        this.lastRenderKey = '';
        this.refresh();
      });
    await this.warmingSearch;
  }

  resetView() {
    this.query = '';
    if (this.searchInput) this.searchInput.value = '';
    this.expandedObjects.clear();
    this.collapsedCollections.clear();
    this.manuallyExpandedObjects.clear();
    this.autoExpandedObject = null;
    this.expandedVertices.clear();
    this.expandedEdges.clear();
    this.expandedFaces.clear();
    this.lastActiveObject = null;
    this.lastRenderKey = '';
    this.refresh();
  }

  onTreeClick(event) {
    const button = event.target.closest?.('button[data-explorer-action]');
    if (!button || !this.tree?.contains(button)) return;
    const action = button.dataset.explorerAction;
    const index = Number(button.dataset.objectIndex);
    const cameraIndex = Number(button.dataset.cameraIndex);
    const scene = this.getDocument?.();
    if (!scene) return;
    if (['toggle-collection', 'select-collection', 'rename-collection', 'move-selection-to-collection', 'delete-collection', 'create-child-collection', 'indent-collection', 'outdent-collection'].includes(action)) {
      const collectionId = String(button.dataset.collectionId || '');
      const collection = scene.collections?.find(item => item?.id === collectionId);
      if (!collection) return;
      if (action === 'toggle-collection') {
        if (this.collapsedCollections.has(collectionId)) this.collapsedCollections.delete(collectionId);
        else this.collapsedCollections.add(collectionId);
        this.lastRenderKey = '';
        this.refresh();
      } else if (action === 'select-collection') {
        this.dispatch?.('scene.collection.set_active', { collectionId });
      } else if (action === 'rename-collection') {
        this.dispatch?.('scene.collection.rename', { collection });
      } else if (action === 'move-selection-to-collection') {
        this.dispatch?.('scene.collection.move_selection', { collectionId });
      } else if (action === 'create-child-collection') {
        this.dispatch?.('scene.collection.create', { parentId: collectionId });
      } else if (action === 'indent-collection' || action === 'outdent-collection') {
        const parentId = String(button.dataset.parentId || '') || null;
        this.dispatch?.('scene.collection.reparent', { collectionId, parentId });
      } else {
        this.dispatch?.('scene.collection.delete', { collectionId });
      }
      return;
    }
    if (['select-camera', 'toggle-camera-view', 'toggle-camera-visibility', 'rename-camera', 'delete-camera'].includes(action)) {
      const camera = Number.isInteger(cameraIndex) ? scene.cameras?.[cameraIndex] : null;
      if (!camera) return;
      if (action === 'select-camera') {
        this.dispatch?.('scene.camera.select', { camera });
      } else if (action === 'toggle-camera-view') {
        this.dispatch?.('view.camera', { camera });
      } else if (action === 'toggle-camera-visibility') {
        this.dispatch?.('scene.camera.set_guide_visibility', { camera, visible: camera.userData?.bl3ndCameraGuideVisible === false });
      } else if (action === 'rename-camera') this.dispatch?.('scene.camera.rename', { camera });
      else {
        let accepted = true;
        try { accepted = typeof globalThis.confirm !== 'function' || globalThis.confirm(`Delete scene camera “${camera.name}”?`); }
        catch { accepted = false; }
        if (accepted) this.dispatch?.('scene.camera.remove', { camera });
      }
      return;
    }
    if (['select-light', 'toggle-light-visibility', 'rename-light', 'delete-light'].includes(action)) {
      const light = Number.isInteger(Number(button.dataset.lightIndex)) ? scene.lights?.[Number(button.dataset.lightIndex)] : null;
      if (!light) return;
      if (action === 'select-light') this.dispatch?.('scene.light.select', { light });
      else if (action === 'toggle-light-visibility') this.dispatch?.('scene.light.set_visibility', { light, visible: light.userData?.bl3ndLightVisible === false });
      else if (action === 'rename-light') this.dispatch?.('scene.light.rename', { light });
      else {
        let accepted = true;
        try { accepted = typeof globalThis.confirm !== 'function' || globalThis.confirm(`Delete ${light.userData?.bl3ndLightType || 'scene'} light “${light.name}”?`); }
        catch { accepted = false; }
        if (accepted) this.dispatch?.('scene.light.remove', { light });
      }
      return;
    }
    const object = Number.isInteger(index) ? scene?.objects?.[index] : null;
    if (!object) return;

    const groupSets = {
      'toggle-vertices': this.expandedVertices,
      'toggle-edges': this.expandedEdges,
      'toggle-faces': this.expandedFaces
    };
    if (action === 'toggle-object') {
      if (this.expandedObjects.has(object)) {
        this.expandedObjects.delete(object);
        this.expandedVertices.delete(object);
        this.expandedEdges.delete(object);
        this.expandedFaces.delete(object);
        this.manuallyExpandedObjects.delete(object);
        this.onExpansionChange?.(object, false);
      } else if (object.userData?.bl3ndColdMeshRef) {
        const pending = this.dispatch?.('object.ensure_mesh_hot', { object });
        Promise.resolve(pending).then(loaded => {
          if (!loaded) return;
          this.expandedObjects.add(object);
          this.expandedFaces.add(object);
          this.manuallyExpandedObjects.add(object);
          this.onExpansionChange?.(object, true);
          this.lastRenderKey = '';
          this.refresh();
        });
        return;
      } else {
        this.expandedObjects.add(object);
        this.expandedFaces.add(object);
        this.manuallyExpandedObjects.add(object);
      }
      this.onExpansionChange?.(object, this.expandedObjects.has(object));
      this.lastRenderKey = '';
      this.refresh();
      return;
    }

    if (groupSets[action]) {
      const expanded = groupSets[action];
      if (expanded.has(object)) expanded.delete(object);
      else { expanded.add(object); this.manuallyExpandedObjects.add(object); }
      this.onExpansionChange?.(object, this.isObjectExpanded(object));
      this.lastRenderKey = '';
      this.refresh();
      return;
    }

    if (action === 'toggle-selection-lock') {
      if (scene.mode !== 'object') return;
      this.dispatch?.('object.set_selection_lock', { object, locked: object.userData?.selectionLocked !== true });
      return;
    }

    if (action === 'toggle-visibility') {
      this.dispatch?.('explorer.toggle_visibility', { object, visible: object.visible === false });
      return;
    }

    if (action === 'rename-object') {
      this.dispatch?.('object.rename', { object });
      return;
    }

    if (action === 'select-object') {
      if (!isObjectHierarchyVisible(object) || object.userData?.selectionLocked === true) return;
      const additive = Boolean(event.shiftKey || this.isAdditive('object'));
      this.dispatch?.('explorer.select_object', { object, additive });
      return;
    }

    const elementActions = {
      'select-vertex': { elementMode: 'vertex', id: 'vertexId', command: 'explorer.select_vertex' },
      'select-edge': { elementMode: 'edge', id: 'edgeId', command: 'explorer.select_edge' },
      'select-face': { elementMode: 'face', id: 'faceId', command: 'explorer.select_face' }
    };
    const selected = elementActions[action];
    if (!selected) return;
    const elementId = Number(button.dataset[selected.id]);
    if (!Number.isInteger(elementId) || elementId < 0) return;
    const additive = Boolean(event.shiftKey || this.isAdditive(selected.elementMode));
    this.dispatch?.(selected.command, { object, elementId, additive,
      ...(selected.elementMode === 'vertex' ? { vertexId: elementId } : {}),
      ...(selected.elementMode === 'edge' ? { edgeId: elementId } : {}),
      ...(selected.elementMode === 'face' ? { faceId: elementId } : {})
    });
  }

  refreshObjectSelectionActions(scene) {
    const visibleCount = scene.objects.filter(object => object && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true).length;
    const selectedVisibleCount = scene.objects.filter(object =>
      object && isObjectHierarchyVisible(object) && object.userData?.selectionLocked !== true && scene.selectedObjects?.has?.(object)
    ).length;
    if (this.objectSelectionActions) {
      this.objectSelectionActions.hidden = scene.mode !== 'object' || visibleCount === 0;
    }
    if (this.addCollectionButton) this.addCollectionButton.hidden = scene.mode !== 'object';
    if (this.selectAllObjectsButton) {
      this.selectAllObjectsButton.disabled = visibleCount === 0 || selectedVisibleCount === visibleCount;
    }
    if (this.invertObjectSelectionButton) this.invertObjectSelectionButton.disabled = visibleCount === 0;
    if (this.deselectObjectsButton) this.deselectObjectsButton.disabled = selectedVisibleCount === 0;
    const selected = scene.objects.filter(object => scene.selectedObjects?.has?.(object));
    if (this.parentObjectsButton) this.parentObjectsButton.disabled = scene.mode !== 'object' || selected.length < 2 || !scene.activeObject || !selected.includes(scene.activeObject);
    if (this.clearParentButton) this.clearParentButton.disabled = scene.mode !== 'object' || !selected.some(object => scene.objects.includes(object?.parent));
    if (this.joinObjectsButton) this.joinObjectsButton.disabled = scene.mode !== 'object' || selected.length < 2 || !scene.activeObject || !selected.includes(scene.activeObject);
  }

  refresh() {
    const scene = this.getDocument?.();
    if (!this.tree || !scene) return;

    this.refreshObjectSelectionActions(scene);
    const active = scene.activeObject;
    if (active !== this.lastActiveObject) {
      const previousAutoExpanded = this.autoExpandedObject;
      if (previousAutoExpanded && previousAutoExpanded !== active && !this.manuallyExpandedObjects.has(previousAutoExpanded)) {
        this.expandedObjects.delete(previousAutoExpanded);
        this.expandedVertices.delete(previousAutoExpanded);
        this.expandedEdges.delete(previousAutoExpanded);
        this.expandedFaces.delete(previousAutoExpanded);
        this.onExpansionChange?.(previousAutoExpanded, false);
      }
      if (active) {
        this.expandedObjects.add(active);
        this.expandedFaces.add(active);
      }
      this.autoExpandedObject = active || null;
    }
    this.lastActiveObject = active;

    const summary = summarizeSceneExplorer(scene);
    this.count.textContent = `${summary.selectedCount}/${summary.objectCount} SELECTED`;
    const hiddenCount = scene.objects.filter(object => object?.visible === false).length;
    if (this.revealButton) {
      this.revealButton.hidden = hiddenCount === 0;
      this.revealButton.textContent = `Show Hidden (${hiddenCount})`;
      this.revealButton.setAttribute('aria-label', `Show ${hiddenCount} hidden object${hiddenCount === 1 ? '' : 's'}`);
    }
    this.hint.textContent = scene.mode === 'edit'
      ? `Tap a Vertex, Edge or Face row to select it · ${scene.selectionMode} mode · Shift/Add toggles more`
      : 'Group meshes into nested Collections · + adds a child · ↳ nests · ↰ moves up · Move assigns the selection';

    const rows = buildSceneExplorerRows({
      objects: scene.objects,
      collections: scene.collections,
      collapsedCollections: this.collapsedCollections,
      activeCollectionId: scene.activeCollectionId,
      cameras: scene.cameras,
      activeCamera: scene.activeCamera,
      lights: scene.lights,
      activeLight: scene.activeLight,
      viewingCamera: this.getViewingCamera?.() || null,
      activeObject: active,
      selectedObjects: scene.selectedObjects,
      mode: scene.mode,
      expandedObjects: this.expandedObjects,
      expandedVertices: this.expandedVertices,
      expandedEdges: this.expandedEdges,
      expandedFaces: this.expandedFaces,
      query: this.query
    });
    const renderKey = JSON.stringify({
      mode: scene.mode,
      selectionMode: scene.selectionMode,
      query: this.query,
      activeCollectionId: scene.activeCollectionId,
      rows: rows.map(row => [row.kind, row.objectIndex, row.cameraIndex ?? -1, row.lightIndex ?? -1, row.collectionId || '', row.vertexId ?? row.edgeId ?? row.faceId ?? -1,
        row.name || '', row.parentName || '', row.parentDepth ?? 0, row.vertexCount ?? row.edgeCount ?? row.faceCount ?? row.count ?? row.objectCount ?? row.fov ?? -1, row.depth ?? 0, row.parentId || '', row.expanded, row.canIndent, row.canOutdent,
        row.detail || '', row.type || '', row.intensity ?? -1, row.active, row.viewing, row.selected, row.visible, row.locked, row.expanded, row.selectedCount ?? -1])
    });
    if (renderKey === this.lastRenderKey) return;
    this.lastRenderKey = renderKey;

    const scrollTop = this.tree.scrollTop;
    const fragment = document.createDocumentFragment();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'scene-explorer-empty';
      empty.textContent = this.query ? 'No matching collections, objects or mesh elements.' : 'No scene items yet. Use Add to create a mesh, Ground, Water, camera or light.';
      fragment.append(empty);
    }

    for (const row of rows) {
      if (row.kind === 'collection') fragment.append(this.makeCollectionRow(row));
      else if (row.kind === 'object') fragment.append(this.makeObjectRow(row));
      else if (['vertices', 'edges', 'faces'].includes(row.kind)) fragment.append(this.makeGroupRow(row));
      else if (['vertex', 'edge', 'face'].includes(row.kind)) fragment.append(this.makeElementRow(row));
      else if (row.kind === 'limit') fragment.append(this.makeLimitRow(row));
      else if (row.kind === 'camera') fragment.append(this.makeCameraRow(row));
      else if (row.kind === 'light') fragment.append(this.makeLightRow(row));
    }
    this.tree.replaceChildren(fragment);
    this.tree.scrollTop = scrollTop;
  }

  makeCollectionRow(row) {
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-collection-row${row.active ? ' is-active' : ''}`;
    if (wrap.style) wrap.style.marginLeft = `${Math.min(8, Math.max(0, Number(row.depth) || 0)) * 13}px`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'scene-explorer-expand';
    toggle.dataset.explorerAction = 'toggle-collection';
    toggle.dataset.collectionId = row.collectionId;
    toggle.textContent = row.hasChildren ? (row.expanded ? '⌄' : '›') : '·';
    toggle.disabled = !row.hasChildren;
    toggle.title = `${row.expanded ? 'Collapse' : 'Expand'} ${row.name}`;
    toggle.setAttribute('aria-expanded', String(row.expanded));
    toggle.setAttribute('aria-label', toggle.title);

    const select = document.createElement('button');
    select.type = 'button';
    select.className = `scene-explorer-collection-select${row.active ? ' is-active' : ''}`;
    select.dataset.explorerAction = 'select-collection';
    select.dataset.collectionId = row.collectionId;
    select.setAttribute('role', 'treeitem');
    select.setAttribute('aria-selected', String(row.active));
    const icon = document.createElement('span');
    icon.className = 'scene-explorer-collection-icon';
    icon.textContent = '▰';
    const details = document.createElement('span');
    details.className = 'scene-explorer-object-details';
    const name = document.createElement('span');
    name.className = 'scene-explorer-name';
    name.textContent = row.name;
    const meta = document.createElement('span');
    meta.className = 'scene-explorer-meta';
    const total = Math.max(row.objectCount || 0, row.descendantObjectCount || 0);
    meta.textContent = `${row.objectCount} DIRECT · ${total} TOTAL OBJECT${total === 1 ? '' : 'S'}${row.selectedCount ? ` · ${row.selectedCount} SELECTED` : ''}`;
    details.append(name, meta);
    select.append(icon, details);
    select.title = `${row.name} · ${row.objectCount} direct object(s), ${total} including nested collections`;

    wrap.append(toggle, select);
    if (this.getDocument?.()?.mode === 'object') {
      const addChild = document.createElement('button');
      addChild.type = 'button';
      addChild.className = 'scene-explorer-collection-structure';
      addChild.dataset.explorerAction = 'create-child-collection';
      addChild.dataset.collectionId = row.collectionId;
      addChild.textContent = '+';
      addChild.title = `Create a child collection inside ${row.name}`;
      addChild.setAttribute('aria-label', addChild.title);
      const nest = document.createElement('button');
      nest.type = 'button';
      nest.className = 'scene-explorer-collection-structure';
      nest.dataset.explorerAction = 'indent-collection';
      nest.dataset.collectionId = row.collectionId;
      nest.dataset.parentId = row.indentTargetId || '';
      nest.textContent = '↳';
      nest.title = row.indentTargetId ? `Nest ${row.name} inside the previous collection` : 'No previous sibling collection to nest into';
      nest.setAttribute('aria-label', nest.title);
      nest.disabled = !row.canIndent;
      const outdent = document.createElement('button');
      outdent.type = 'button';
      outdent.className = 'scene-explorer-collection-structure';
      outdent.dataset.explorerAction = 'outdent-collection';
      outdent.dataset.collectionId = row.collectionId;
      outdent.dataset.parentId = row.outdentTargetId || '';
      outdent.textContent = '↰';
      outdent.title = row.canOutdent ? 'Move collection up one level' : 'Collection is already at the root';
      outdent.setAttribute('aria-label', outdent.title);
      outdent.disabled = !row.canOutdent;
      const move = document.createElement('button');
      move.type = 'button';
      move.className = 'scene-explorer-collection-move';
      move.dataset.explorerAction = 'move-selection-to-collection';
      move.dataset.collectionId = row.collectionId;
      move.textContent = 'Move';
      move.title = `Move selected objects to ${row.name}`;
      move.setAttribute('aria-label', move.title);
      move.disabled = row.selectedCount === 0;
      const rename = document.createElement('button');
      rename.type = 'button';
      rename.className = 'scene-explorer-rename';
      rename.dataset.explorerAction = 'rename-collection';
      rename.dataset.collectionId = row.collectionId;
      rename.textContent = '✎';
      rename.title = `Rename ${row.name}`;
      rename.setAttribute('aria-label', rename.title);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'scene-explorer-collection-delete';
      remove.dataset.explorerAction = 'delete-collection';
      remove.dataset.collectionId = row.collectionId;
      remove.textContent = '×';
      remove.title = `Delete ${row.name}`;
      remove.setAttribute('aria-label', remove.title);
      remove.disabled = !row.canDelete;
      wrap.append(addChild, nest, outdent, move, rename, remove);
    }
    return wrap;
  }

  makeObjectRow(row) {
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-object-row${row.visible ? '' : ' is-hidden'}${row.locked ? ' is-locked' : ''}`;
    const rowDepth = Math.min(10, Math.max(0, Number(row.collectionDepth) || 0) + Math.max(0, Number(row.parentDepth) || 0));
    if (rowDepth && wrap.style) wrap.style.marginLeft = `${rowDepth * 13}px`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'scene-explorer-expand';
    toggle.dataset.explorerAction = 'toggle-object';
    toggle.dataset.objectIndex = String(row.objectIndex);
    toggle.textContent = row.expanded ? '⌄' : '›';
    toggle.setAttribute('aria-label', `${row.expanded ? 'Collapse' : 'Expand'} ${row.name}`);
    toggle.disabled = !row.visible;
    const select = document.createElement('button');
    select.type = 'button';
    select.className = `scene-explorer-select scene-explorer-object${row.active ? ' is-active' : ''}${row.selected ? ' is-selected' : ''}${row.visible ? '' : ' is-hidden'}${row.locked ? ' is-locked' : ''}`;
    select.dataset.explorerAction = 'select-object';
    select.dataset.objectIndex = String(row.objectIndex);
    select.setAttribute('role', 'treeitem');
    select.setAttribute('aria-selected', String(row.active || row.selected));
    select.disabled = !row.visible || row.locked;
    const icon = document.createElement('span'); icon.className = 'scene-explorer-icon'; icon.textContent = '▣';
    const details = document.createElement('span'); details.className = 'scene-explorer-object-details';
    const name = document.createElement('span'); name.className = 'scene-explorer-name'; name.textContent = row.name;
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta';
    meta.textContent = `${row.vertexCount}V · ${row.edgeCount}E · ${row.faceCount}F${row.parentName ? ` · PARENT: ${row.parentName}` : ''}`;
    details.append(name, meta);
    select.title = row.parentName ? `${row.name} · Child of ${row.parentName}` : row.name;
    select.setAttribute('aria-label', `${row.name}${row.active ? ', active' : ''}${row.selected ? ', selected' : ''}, ${row.vertexCount} vertices, ${row.edgeCount} edges, ${row.faceCount} faces${row.locked ? ', selection locked; unlock it to select' : ''}${row.visible ? '' : ', hidden; show it to select'}`);
    select.append(icon, details);
    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'scene-explorer-rename';
    rename.dataset.explorerAction = 'rename-object';
    rename.dataset.objectIndex = String(row.objectIndex);
    rename.textContent = '✎';
    rename.title = `Rename ${row.name}`;
    rename.setAttribute('aria-label', `Rename ${row.name}`);

    const lock = document.createElement('button');
    lock.type = 'button';
    lock.className = `scene-explorer-lock${row.locked ? ' is-locked' : ''}`;
    lock.dataset.explorerAction = 'toggle-selection-lock';
    lock.dataset.objectIndex = String(row.objectIndex);
    lock.innerHTML = row.locked
      ? '<svg class="scene-explorer-lock-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M5.25 7.7V5.45a3.75 3.75 0 0 1 7.5 0V7.7h-1.7V5.45a2.05 2.05 0 0 0-4.1 0V7.7Z" fill="currentColor"/><rect x="3.25" y="7.1" width="11.5" height="9.6" rx="1.9" fill="currentColor"/><circle cx="9" cy="11.25" r="1.05" fill="#1b2027"/><path d="M9 12.2v1.9" stroke="#1b2027" stroke-width="1.3" stroke-linecap="round"/></svg>'
      : '<svg class="scene-explorer-lock-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><rect x="3.35" y="7.4" width="11.3" height="9" rx="1.9" fill="none" stroke="currentColor" stroke-width="1.55"/><path d="M5.4 7.6V5.35a3.2 3.2 0 0 1 6.4 0v.95" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/></svg>';
    lock.title = `${row.locked ? 'Unlock selection' : 'Lock selection'} for ${row.name}`;
    lock.setAttribute('aria-label', lock.title);
    lock.setAttribute('aria-pressed', String(row.locked));

    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'scene-explorer-visibility';
    visibility.dataset.explorerAction = 'toggle-visibility';
    visibility.dataset.objectIndex = String(row.objectIndex);
    visibility.textContent = row.visible ? '◉' : '○';
    visibility.title = `${row.visible ? 'Hide' : 'Show'} ${row.name}`;
    visibility.setAttribute('aria-label', visibility.title);
    visibility.setAttribute('aria-pressed', String(!row.visible));
    wrap.append(toggle, select);
    if (this.getDocument?.()?.mode === 'object') wrap.append(rename, lock);
    wrap.append(visibility);
    return wrap;
  }

  makeCameraRow(row) {
    const visible = row.visible !== false;
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-object-row scene-explorer-camera-row${row.active ? ' is-active' : ''}${row.viewing ? ' is-viewing' : ''}${visible ? '' : ' is-hidden'}`;
    const select = document.createElement('button');
    select.type = 'button';
    select.className = `scene-explorer-select scene-explorer-object${row.active ? ' is-active is-selected' : ''}${visible ? '' : ' is-hidden'}`;
    select.dataset.explorerAction = 'select-camera';
    select.dataset.cameraIndex = String(row.cameraIndex);
    select.setAttribute('role', 'treeitem');
    select.setAttribute('aria-selected', String(row.active));
    select.title = row.name;
    select.setAttribute('aria-label', `${row.name}, camera object${row.active ? ', active' : ''}${row.viewing ? ', currently in Camera View' : ''}${visible ? '' : ', camera guide hidden'}`);
    const icon = document.createElement('span'); icon.className = 'scene-explorer-icon'; icon.textContent = '◉';
    const details = document.createElement('span'); details.className = 'scene-explorer-object-details';
    const name = document.createElement('span'); name.className = 'scene-explorer-name'; name.textContent = row.name;
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta';
    meta.textContent = `CAMERA · ${row.fov.toFixed(0)}° FOV`;
    details.append(name, meta);
    select.append(icon, details);

    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'scene-explorer-rename';
    rename.dataset.explorerAction = 'rename-camera';
    rename.dataset.cameraIndex = String(row.cameraIndex);
    rename.textContent = '✎';
    rename.title = `Rename ${row.name}`;
    rename.setAttribute('aria-label', `Rename ${row.name}`);

    const view = document.createElement('button');
    view.type = 'button';
    view.className = `scene-explorer-camera-view${row.viewing ? ' is-viewing' : ''}`;
    view.dataset.explorerAction = 'toggle-camera-view';
    view.dataset.cameraIndex = String(row.cameraIndex);
    view.innerHTML = row.viewing
      ? '<svg class="scene-explorer-camera-view-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M1.55 9s2.55-4.65 7.45-4.65S16.45 9 16.45 9s-2.55 4.65-7.45 4.65S1.55 9 1.55 9Z" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linejoin="round"/><circle cx="9" cy="9" r="2.15" fill="currentColor"/></svg>'
      : '<svg class="scene-explorer-camera-view-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M1.8 10.2c1.85-2.05 4.2-3.1 7.2-3.1s5.35 1.05 7.2 3.1" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/><path d="m4.7 7.9-1.1-1.25M9 7.1V5.45m4.3 2.45 1.1-1.25" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
    view.title = `${row.viewing ? 'Exit' : 'Enter'} Camera View · ${row.name}`;
    view.setAttribute('aria-label', view.title);
    view.setAttribute('aria-pressed', String(row.viewing === true));

    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'scene-explorer-visibility';
    visibility.dataset.explorerAction = 'toggle-camera-visibility';
    visibility.dataset.cameraIndex = String(row.cameraIndex);
    visibility.textContent = visible ? '◉' : '○';
    visibility.title = `${visible ? 'Hide' : 'Show'} ${row.name} camera guide`;
    visibility.setAttribute('aria-label', visibility.title);
    visibility.setAttribute('aria-pressed', String(!visible));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'scene-explorer-camera-delete';
    remove.dataset.explorerAction = 'delete-camera';
    remove.dataset.cameraIndex = String(row.cameraIndex);
    remove.textContent = '×';
    remove.title = `Delete ${row.name}`;
    remove.setAttribute('aria-label', `Delete ${row.name}`);

    wrap.append(select, rename, view, visibility, remove);
    return wrap;
  }

  makeLightRow(row) {
    const visible = row.visible !== false;
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-object-row scene-explorer-light-row${row.active ? ' is-active' : ''}${visible ? '' : ' is-hidden'}`;
    const select = document.createElement('button');
    select.type = 'button';
    select.className = `scene-explorer-select scene-explorer-object${row.active ? ' is-active is-selected' : ''}${visible ? '' : ' is-hidden'}`;
    select.dataset.explorerAction = 'select-light';
    select.dataset.lightIndex = String(row.lightIndex);
    select.setAttribute('role', 'treeitem');
    select.setAttribute('aria-selected', String(row.active));
    select.title = row.name;
    select.setAttribute('aria-label', `${row.name}, ${row.type} light${row.active ? ', active' : ''}${visible ? '' : ', hidden'}`);
    const icon = document.createElement('span'); icon.className = 'scene-explorer-icon';
    icon.textContent = row.type === 'spot' ? '◢' : row.type === 'area' ? '▱' : '✧';
    const details = document.createElement('span'); details.className = 'scene-explorer-object-details';
    const name = document.createElement('span'); name.className = 'scene-explorer-name'; name.textContent = row.name;
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta';
    meta.textContent = `${row.type.toUpperCase()} LIGHT · ${row.intensity.toFixed(1)}`;
    details.append(name, meta);
    select.append(icon, details);

    const rename = document.createElement('button');
    rename.type = 'button';
    rename.className = 'scene-explorer-rename';
    rename.dataset.explorerAction = 'rename-light';
    rename.dataset.lightIndex = String(row.lightIndex);
    rename.textContent = '✎';
    rename.title = `Rename ${row.name}`;
    rename.setAttribute('aria-label', `Rename ${row.name}`);

    const visibility = document.createElement('button');
    visibility.type = 'button';
    visibility.className = 'scene-explorer-visibility';
    visibility.dataset.explorerAction = 'toggle-light-visibility';
    visibility.dataset.lightIndex = String(row.lightIndex);
    visibility.textContent = visible ? '◉' : '○';
    visibility.title = `${visible ? 'Hide' : 'Show'} ${row.name}`;
    visibility.setAttribute('aria-label', visibility.title);
    visibility.setAttribute('aria-pressed', String(!visible));

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'scene-explorer-camera-delete';
    remove.dataset.explorerAction = 'delete-light';
    remove.dataset.lightIndex = String(row.lightIndex);
    remove.textContent = '×';
    remove.title = `Delete ${row.name}`;
    remove.setAttribute('aria-label', `Delete ${row.name}`);
    wrap.append(select, rename, visibility, remove);
    return wrap;
  }

  makeGroupRow(row) {
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-child-row scene-explorer-group-row scene-explorer-${row.kind}-row`;
    if (row.collectionDepth && wrap.style) wrap.style.marginLeft = `${Math.min(8, row.collectionDepth + 1) * 13}px`;
    const action = `toggle-${row.kind}`;
    const toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'scene-explorer-expand';
    toggle.dataset.explorerAction = action;
    toggle.dataset.objectIndex = String(row.objectIndex);
    toggle.textContent = row.expanded ? '⌄' : '›';
    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'scene-explorer-group';
    label.dataset.explorerAction = action;
    label.dataset.objectIndex = String(row.objectIndex);
    label.setAttribute('aria-expanded', String(row.expanded));
    const icon = document.createElement('span'); icon.textContent = row.icon;
    const text = document.createElement('span');
    text.textContent = row.kind[0].toUpperCase() + row.kind.slice(1);
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta';
    meta.textContent = `${row.count}${row.selectedCount ? ` · ${row.selectedCount} selected` : ''}`;
    label.append(icon, text, meta);
    wrap.append(toggle, label);
    return wrap;
  }

  makeLimitRow(row) {
    const limit = document.createElement('div');
    limit.className = 'scene-explorer-limit';
    if (row.collectionDepth && limit.style) limit.style.marginLeft = `${Math.min(8, row.collectionDepth + 1) * 13}px`;
    limit.textContent = `Showing ${row.shown} of ${row.total} ${row.elementType}s · search by ${row.elementType} number to narrow the list.`;
    return limit;
  }

  makeElementRow(row) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `scene-explorer-element scene-explorer-${row.kind}${row.selected ? ' is-selected' : ''}`;
    if (row.collectionDepth && button.style) button.style.marginLeft = `${Math.min(8, row.collectionDepth + 1) * 13}px`;
    button.dataset.explorerAction = `select-${row.kind}`;
    button.dataset.objectIndex = String(row.objectIndex);
    if (row.vertexId !== undefined) button.dataset.vertexId = String(row.vertexId);
    if (row.edgeId !== undefined) button.dataset.edgeId = String(row.edgeId);
    if (row.faceId !== undefined) button.dataset.faceId = String(row.faceId);
    button.setAttribute('role', 'treeitem');
    button.setAttribute('aria-selected', String(row.selected));
    button.disabled = row.locked === true;
    button.setAttribute('aria-label', `${row.name}${row.detail ? `, ${row.detail}` : ''}${row.selected ? ', selected' : ''}${row.locked ? ', object selection locked; unlock object to edit' : ''}`);
    const marker = document.createElement('span');
    marker.className = 'scene-explorer-element-marker';
    marker.textContent = row.selected ? '●' : row.kind === 'vertex' ? '•' : row.kind === 'edge' ? '━' : '◆';
    const name = document.createElement('span'); name.className = 'scene-explorer-name'; name.textContent = row.name;
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta'; meta.textContent = row.detail || '';
    button.append(marker, name, meta);
    return button;
  }
}
