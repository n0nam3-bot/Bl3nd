import test from 'node:test';
import assert from 'node:assert/strict';
import { isObjectSelectionLocked, setSceneObjectSelectionLocked, unlockAllSceneObjects } from '../src/core/ObjectSelectionLock.js';

function makeScene(objects, { active = null, selected = [], mode = 'object' } = {}) {
  return {
    objects, activeObject: active, selectedObjects: new Set(selected), mode,
    setMode(next) { this.mode = next === 'edit' ? 'edit' : 'object'; },
    appearanceSyncs: 0,
    syncObjectSelectionAppearance() { this.appearanceSyncs++; }
  };
}

test('locking the active object deselects it and falls back to the last selected unlocked object', () => {
  const first={name:'Cube'}, active={name:'Sphere'};
  const scene=makeScene([first,active],{active,selected:[first,active]});
  assert.equal(setSceneObjectSelectionLocked(scene,active,true),true);
  assert.equal(isObjectSelectionLocked(active),true);
  assert.deepEqual([...scene.selectedObjects],[first]);
  assert.equal(scene.activeObject,first);
  assert.equal(scene.appearanceSyncs,1);
});

test('locking a secondary selected object removes only that object', () => {
  const active={name:'Cube'}, secondary={name:'Sphere'};
  const scene=makeScene([active,secondary],{active,selected:[active,secondary]});
  assert.equal(setSceneObjectSelectionLocked(scene,secondary,true),true);
  assert.deepEqual([...scene.selectedObjects],[active]);
  assert.equal(scene.activeObject,active);
});

test('locking the active Edit Mode object safely exits Edit Mode before clearing selection', () => {
  const active={name:'Cube'};
  const scene=makeScene([active],{active,selected:[active],mode:'edit'});
  assert.equal(setSceneObjectSelectionLocked(scene,active,true),true);
  assert.equal(scene.mode,'object');
  assert.equal(scene.activeObject,null);
  assert.equal(scene.selectedObjects.size,0);
});

test('unlocking an object does not automatically select it', () => {
  const object={name:'Cube',userData:{selectionLocked:true}};
  const scene=makeScene([object]);
  assert.equal(setSceneObjectSelectionLocked(scene,object,false),true);
  assert.equal(object.userData.selectionLocked,false);
  assert.equal(scene.activeObject,null);
  assert.equal(scene.selectedObjects.size,0);
});

test('Unlock All clears every selection lock but preserves existing selection', () => {
  const one={name:'One',userData:{selectionLocked:true}}, two={name:'Two',userData:{selectionLocked:true}}, active={name:'Active'};
  const scene=makeScene([one,two,active],{active,selected:[active]});
  assert.equal(unlockAllSceneObjects(scene),2);
  assert.equal(isObjectSelectionLocked(one),false);
  assert.equal(isObjectSelectionLocked(two),false);
  assert.deepEqual([...scene.selectedObjects],[active]);
  assert.equal(unlockAllSceneObjects(scene),0);
});

test('lock helper rejects foreign targets and invalid/no-op state changes', () => {
  const object={name:'Cube'};
  const scene=makeScene([object]);
  assert.equal(setSceneObjectSelectionLocked(scene,{name:'Foreign'},true),false);
  assert.equal(setSceneObjectSelectionLocked(scene,object,1),false);
  assert.equal(setSceneObjectSelectionLocked(scene,object,false),false);
  assert.equal(unlockAllSceneObjects(null),0);
});

test('Scene Explorer element selection rejects a locked or hidden parent object', async () => {
  const { selectSceneExplorerElement } = await import('../src/core/SceneExplorerSelection.js');
  const locked = { visible:true, userData:{ selectionLocked:true, hem:{ vertices:[{}] } } };
  const hidden = { visible:false, userData:{ hem:{ vertices:[{}] } } };
  const scene = { objects:[locked,hidden], mode:'object' };
  assert.equal(selectSceneExplorerElement(scene,{object:locked,elementMode:'vertex',elementId:0}),false);
  assert.equal(selectSceneExplorerElement(scene,{object:hidden,elementMode:'vertex',elementId:0}),false);
});
