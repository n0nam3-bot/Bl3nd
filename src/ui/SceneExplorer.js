import { buildSceneExplorerRows, summarizeSceneExplorer } from '../core/SceneExplorerModel.js';

/** UI-only scene tree. Selection and mesh operations remain in CommandBus handlers. */
export class SceneExplorer {
  constructor(root, { getDocument, dispatch, isAdditive = () => false } = {}) {
    this.root = root;
    this.getDocument = getDocument;
    this.dispatch = dispatch;
    this.isAdditive = isAdditive;
    this.expandedObjects = new Set();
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

    this.searchInput?.addEventListener('input', () => {
      this.query = this.searchInput.value;
      this.lastRenderKey = '';
      this.refresh();
    });
    this.tree?.addEventListener('click', event => this.onTreeClick(event));
    this.revealButton?.addEventListener('click', () => this.dispatch?.('object.reveal_all', {}));
    this.selectAllObjectsButton?.addEventListener('click', () => this.dispatch?.('object.select_all', {}));
    this.invertObjectSelectionButton?.addEventListener('click', () => this.dispatch?.('object.invert_selection', {}));
    this.deselectObjectsButton?.addEventListener('click', () => this.dispatch?.('object.deselect_all', {}));
  }

  resetView() {
    this.query = '';
    if (this.searchInput) this.searchInput.value = '';
    this.expandedObjects.clear();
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
    if (['select-camera', 'toggle-camera-visibility', 'rename-camera', 'toggle-camera-lock', 'delete-camera'].includes(action)) {
      const camera = Number.isInteger(cameraIndex) ? scene.cameras?.[cameraIndex] : null;
      if (!camera) return;
      if (action === 'select-camera') {
        if (camera.userData?.selectionLocked === true) return;
        this.dispatch?.('scene.camera.select', { camera });
      } else if (action === 'toggle-camera-visibility') {
        this.dispatch?.('scene.camera.set_guide_visibility', { camera, visible: camera.userData?.bl3ndCameraGuideVisible === false });
      } else if (action === 'rename-camera') this.dispatch?.('scene.camera.rename', { camera });
      else if (action === 'toggle-camera-lock') this.dispatch?.('scene.camera.set_selection_lock', { camera, locked: camera.userData?.selectionLocked !== true });
      else {
        let accepted = true;
        try { accepted = typeof globalThis.confirm !== 'function' || globalThis.confirm(`Delete scene camera “${camera.name}”?`); }
        catch { accepted = false; }
        if (accepted) this.dispatch?.('scene.camera.remove', { camera });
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
      } else {
        this.expandedObjects.add(object);
        this.expandedFaces.add(object);
      }
      this.lastRenderKey = '';
      this.refresh();
      return;
    }

    if (groupSets[action]) {
      const expanded = groupSets[action];
      if (expanded.has(object)) expanded.delete(object);
      else expanded.add(object);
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
      if (object.visible === false || object.userData?.selectionLocked === true) return;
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
    const visibleCount = scene.objects.filter(object => object && object.visible !== false && object.userData?.selectionLocked !== true).length;
    const selectedVisibleCount = scene.objects.filter(object =>
      object && object.visible !== false && object.userData?.selectionLocked !== true && scene.selectedObjects?.has?.(object)
    ).length;
    if (this.objectSelectionActions) {
      this.objectSelectionActions.hidden = scene.mode !== 'object' || visibleCount === 0;
    }
    if (this.selectAllObjectsButton) {
      this.selectAllObjectsButton.disabled = visibleCount === 0 || selectedVisibleCount === visibleCount;
    }
    if (this.invertObjectSelectionButton) this.invertObjectSelectionButton.disabled = visibleCount === 0;
    if (this.deselectObjectsButton) this.deselectObjectsButton.disabled = selectedVisibleCount === 0;
  }

  refresh() {
    const scene = this.getDocument?.();
    if (!this.tree || !scene) return;

    this.refreshObjectSelectionActions(scene);
    const active = scene.activeObject;
    if (active && active !== this.lastActiveObject) {
      this.expandedObjects.add(active);
      this.expandedFaces.add(active);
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
      : 'Tap a mesh or camera to select · camera rows also have guide visibility and Delete · pencil renames mesh/camera';

    const rows = buildSceneExplorerRows({
      objects: scene.objects,
      cameras: scene.cameras,
      activeCamera: scene.activeCamera,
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
      rows: rows.map(row => [row.kind, row.objectIndex, row.cameraIndex ?? -1, row.vertexId ?? row.edgeId ?? row.faceId ?? -1,
        row.name || '', row.vertexCount ?? row.edgeCount ?? row.faceCount ?? row.count ?? row.fov ?? -1,
        row.detail || '', row.active, row.selected, row.visible, row.locked, row.expanded, row.selectedCount ?? -1])
    });
    if (renderKey === this.lastRenderKey) return;
    this.lastRenderKey = renderKey;

    const scrollTop = this.tree.scrollTop;
    const fragment = document.createDocumentFragment();
    if (!rows.length) {
      const empty = document.createElement('div');
      empty.className = 'scene-explorer-empty';
      empty.textContent = this.query ? 'No matching objects or mesh elements.' : 'No objects yet. Use Add to create a mesh.';
      fragment.append(empty);
    }

    for (const row of rows) {
      if (row.kind === 'object') fragment.append(this.makeObjectRow(row));
      else if (['vertices', 'edges', 'faces'].includes(row.kind)) fragment.append(this.makeGroupRow(row));
      else if (['vertex', 'edge', 'face'].includes(row.kind)) fragment.append(this.makeElementRow(row));
      else if (row.kind === 'limit') fragment.append(this.makeLimitRow(row));
      else if (row.kind === 'camera') fragment.append(this.makeCameraRow(row));
    }
    this.tree.replaceChildren(fragment);
    this.tree.scrollTop = scrollTop;
  }

  makeObjectRow(row) {
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-object-row${row.visible ? '' : ' is-hidden'}${row.locked ? ' is-locked' : ''}`;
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
    meta.textContent = `${row.vertexCount}V · ${row.edgeCount}E · ${row.faceCount}F`;
    details.append(name, meta);
    select.title = row.name;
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
    wrap.className = `scene-explorer-row scene-explorer-object-row scene-explorer-camera-row${row.active ? ' is-active' : ''}${row.locked ? ' is-locked' : ''}${visible ? '' : ' is-hidden'}`;
    const select = document.createElement('button');
    select.type = 'button';
    select.className = `scene-explorer-select scene-explorer-object${row.active ? ' is-active is-selected' : ''}${row.locked ? ' is-locked' : ''}${visible ? '' : ' is-hidden'}`;
    select.dataset.explorerAction = 'select-camera';
    select.dataset.cameraIndex = String(row.cameraIndex);
    select.setAttribute('role', 'treeitem');
    select.setAttribute('aria-selected', String(row.active));
    select.disabled = row.locked === true;
    select.title = row.name;
    select.setAttribute('aria-label', `${row.name}, camera object${row.active ? ', active' : ''}${visible ? '' : ', camera guide hidden'}${row.locked ? ', selection locked; unlock it to select or edit' : ''}`);
    const icon = document.createElement('span'); icon.className = 'scene-explorer-icon'; icon.textContent = '◉';
    const details = document.createElement('span'); details.className = 'scene-explorer-object-details';
    const name = document.createElement('span'); name.className = 'scene-explorer-name'; name.textContent = row.name;
    const meta = document.createElement('span'); meta.className = 'scene-explorer-meta';
    meta.textContent = `CAMERA · ${row.fov.toFixed(0)}° FOV${row.locked ? ' · LOCKED' : ''}`;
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

    const lock = document.createElement('button');
    lock.type = 'button';
    lock.className = `scene-explorer-lock${row.locked ? ' is-locked' : ''}`;
    lock.dataset.explorerAction = 'toggle-camera-lock';
    lock.dataset.cameraIndex = String(row.cameraIndex);
    lock.innerHTML = row.locked
      ? '<svg class="scene-explorer-lock-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path d="M5.25 7.7V5.45a3.75 3.75 0 0 1 7.5 0V7.7h-1.7V5.45a2.05 2.05 0 0 0-4.1 0V7.7Z" fill="currentColor"/><rect x="3.25" y="7.1" width="11.5" height="9.6" rx="1.9" fill="currentColor"/><circle cx="9" cy="11.25" r="1.05" fill="#1b2027"/><path d="M9 12.2v1.9" stroke="#1b2027" stroke-width="1.3" stroke-linecap="round"/></svg>'
      : '<svg class="scene-explorer-lock-icon" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><rect x="3.35" y="7.4" width="11.3" height="9" rx="1.9" fill="none" stroke="currentColor" stroke-width="1.55"/><path d="M5.4 7.6V5.35a3.2 3.2 0 0 1 6.4 0v.95" fill="none" stroke="currentColor" stroke-width="1.55" stroke-linecap="round"/></svg>';
    lock.title = `${row.locked ? 'Unlock selection' : 'Lock selection'} for ${row.name}`;
    lock.setAttribute('aria-label', lock.title);
    lock.setAttribute('aria-pressed', String(row.locked));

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

    wrap.append(select, rename, lock, visibility, remove);
    return wrap;
  }

  makeGroupRow(row) {
    const wrap = document.createElement('div');
    wrap.className = `scene-explorer-row scene-explorer-child-row scene-explorer-group-row scene-explorer-${row.kind}-row`;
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
    limit.textContent = `Showing ${row.shown} of ${row.total} ${row.elementType}s · search by ${row.elementType} number to narrow the list.`;
    return limit;
  }

  makeElementRow(row) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `scene-explorer-element scene-explorer-${row.kind}${row.selected ? ' is-selected' : ''}`;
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
