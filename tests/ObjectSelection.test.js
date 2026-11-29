import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveObjectSelection, resolveRestoredObjectSelection, resolveObjectSelectionAction } from '../src/core/ObjectSelection.js';

const objects = ['A', 'B', 'C'];

function state(selectedObjects, activeObject) {
  return { objects, selectedObjects, activeObject };
}

test('ordinary click replaces the Object Mode selection and makes the clicked object active', () => {
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B'], 'B'), mesh:'C' }), {
    selectedObjects:['C'], activeObject:'C'
  });
});

test('Shift-click adds an unselected object without dropping existing selection', () => {
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B'], 'B'), mesh:'C', additive:true, toggle:true }), {
    selectedObjects:['A','B','C'], activeObject:'C'
  });
});

test('Shift-click toggles an already-selected object off', () => {
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B','C'], 'C'), mesh:'B', additive:true, toggle:true }), {
    selectedObjects:['A','C'], activeObject:'C'
  });
});

test('removing the active object selects the last remaining object as active', () => {
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B'], 'B'), mesh:'B', additive:true, toggle:true }), {
    selectedObjects:['A'], activeObject:'A'
  });
});

test('clicking empty space clears selection, while additive empty-space clicks preserve it', () => {
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B'], 'B'), mesh:null }), {
    selectedObjects:[], activeObject:null
  });
  assert.deepEqual(resolveObjectSelection({ ...state(['A','B'], 'B'), mesh:null, additive:true, toggle:true }), {
    selectedObjects:['A','B'], activeObject:'B'
  });
});

test('invalid or deleted object references are pruned from additive selection', () => {
  assert.deepEqual(resolveObjectSelection({
    objects:['A','C'], selectedObjects:['A','B'], activeObject:'B', mesh:'C', additive:true, toggle:true
  }), { selectedObjects:['A','C'], activeObject:'C' });
});


test('restore preserves an intentionally empty selection from new snapshots', () => {
  assert.deepEqual(resolveRestoredObjectSelection({ objects, selectedIndices:[], activeIndex:-1 }), {
    selectedObjects:[], activeObject:null
  });
});

test('restore retains selected indices and the active object identity', () => {
  assert.deepEqual(resolveRestoredObjectSelection({ objects, selectedIndices:[0,2], activeIndex:2 }), {
    selectedObjects:['A','C'], activeObject:'C'
  });
});

test('legacy snapshots without selectedIndices retain their active/last object fallback', () => {
  assert.deepEqual(resolveRestoredObjectSelection({ objects, activeIndex:1 }), {
    selectedObjects:['B'], activeObject:'B'
  });
  assert.deepEqual(resolveRestoredObjectSelection({ objects }), {
    selectedObjects:['C'], activeObject:'C'
  });
});


test('Select All Objects selects every visible object in scene order and retains the active object', async () => {
  const { resolveObjectSelectionAction } = await import('../src/core/ObjectSelection.js');
  const a = { name: 'A' }, hidden = { name: 'Hidden', visible: false }, c = { name: 'C' };
  assert.deepEqual(resolveObjectSelectionAction({
    objects: [a, hidden, c], selectedObjects: new Set([a]), activeObject: a, action: 'select_all'
  }), { selectedObjects: [a, c], activeObject: a });
});

test('Invert Object Selection complements visible objects and repairs the active object', async () => {
  const { resolveObjectSelectionAction } = await import('../src/core/ObjectSelection.js');
  const a = { name: 'A' }, hidden = { name: 'Hidden', visible: false }, c = { name: 'C' };
  assert.deepEqual(resolveObjectSelectionAction({
    objects: [a, hidden, c], selectedObjects: new Set([a]), activeObject: a, action: 'invert_selection'
  }), { selectedObjects: [c], activeObject: c });
  assert.deepEqual(resolveObjectSelectionAction({
    objects: [a, hidden, c], selectedObjects: new Set([a, c]), activeObject: a, action: 'invert_selection'
  }), { selectedObjects: [], activeObject: null });
});

test('Deselect All Objects clears the selected set and active object', async () => {
  const { resolveObjectSelectionAction } = await import('../src/core/ObjectSelection.js');
  const a = { name: 'A' }, hidden = { name: 'Hidden', visible: false };
  assert.deepEqual(resolveObjectSelectionAction({
    objects: [a, hidden], selectedObjects: new Set([a, hidden]), activeObject: a, action: 'deselect_all'
  }), { selectedObjects: [], activeObject: null });
});

test('unknown bulk Object Mode selection actions are rejected', async () => {
  const { resolveObjectSelectionAction } = await import('../src/core/ObjectSelection.js');
  const a = { name: 'A' };
  assert.equal(resolveObjectSelectionAction({
    objects: [a], selectedObjects: [a], activeObject: a, action: 'unknown'
  }), null);
});

test('locked and hidden objects cannot be selected from Object Mode input', () => {
  const locked = { name:'Locked', userData:{ selectionLocked:true } };
  const visible = { name:'Visible' };
  assert.deepEqual(resolveObjectSelection({
    objects:[locked,visible], selectedObjects:[], activeObject:null, mesh:locked
  }), { selectedObjects:[], activeObject:null });
  assert.deepEqual(resolveObjectSelection({
    objects:[locked,visible], selectedObjects:[visible], activeObject:visible, mesh:locked, additive:true, toggle:true
  }), { selectedObjects:[visible], activeObject:visible });
  const hidden = { name:'Hidden', visible:false };
  assert.deepEqual(resolveObjectSelection({
    objects:[hidden,visible], selectedObjects:[], activeObject:null, mesh:hidden
  }), { selectedObjects:[], activeObject:null });
});

test('bulk Object Mode selection skips hidden and selection-locked objects', () => {
  const locked = { name:'Locked', userData:{ selectionLocked:true } };
  const hidden = { name:'Hidden', visible:false };
  const visible = { name:'Visible' };
  assert.deepEqual(resolveObjectSelectionAction({
    objects:[locked,hidden,visible], selectedObjects:[], activeObject:null, action:'select_all'
  }), { selectedObjects:[visible], activeObject:visible });
  assert.deepEqual(resolveObjectSelectionAction({
    objects:[locked,hidden,visible], selectedObjects:new Set([visible]), activeObject:visible, action:'invert_selection'
  }), { selectedObjects:[], activeObject:null });
});

test('restored Object Mode selection discards locked and hidden objects and repairs the active object', () => {
  const locked = { name:'Locked', userData:{ selectionLocked:true } };
  const hidden = { name:'Hidden', visible:false };
  const visible = { name:'Visible' };
  assert.deepEqual(resolveRestoredObjectSelection({
    objects:[locked,hidden,visible], selectedIndices:[0,1,2], activeIndex:0
  }), { selectedObjects:[visible], activeObject:visible });
});
