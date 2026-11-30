import test from 'node:test';
import assert from 'node:assert/strict';
import { confirmHistoryBranchChange, getHistoryBranchWarning } from '../src/core/HistoryBranchConfirmation.js';

function history(index, labels = ['Add Cube', 'Move · Cube', 'Bevel Mesh · Cube']) {
  return {
    getTimeline() {
      return {
        index,
        entries: labels.map((label, entryIndex) => ({ index: entryIndex, label }))
      };
    }
  };
}

test('no warning is shown when the current history position has no Redo branch', () => {
  const manager = history(2);
  let prompts = 0;
  assert.equal(getHistoryBranchWarning(manager, 'Move'), null);
  assert.equal(confirmHistoryBranchChange({ undoManager: manager, action: 'Move', confirm: () => { prompts++; return true; } }), true);
  assert.equal(prompts, 0);
});

test('branch warning names the restored point, action and exact number of Redo steps', () => {
  const warning = getHistoryBranchWarning(history(0), 'Extrude Faces');
  assert.match(warning, /You restored “Add Cube”/);
  assert.match(warning, /“Extrude Faces”/);
  assert.match(warning, /2 newer steps/);
  assert.match(warning, /Cancel keeps the restored scene and all newer history/);
});

test('the earliest retained state is identified when all recorded entries are in Redo', () => {
  const warning = getHistoryBranchWarning(history(-1), 'Add Sphere');
  assert.match(warning, /earliest saved state/);
  assert.match(warning, /3 newer steps/);
});

test('rejecting the branch confirmation returns false and does not change history', () => {
  const manager = history(0);
  let prompt = '';
  const accepted = confirmHistoryBranchChange({
    undoManager: manager,
    action: 'Delete Object',
    confirm: message => { prompt = message; return false; }
  });
  assert.equal(accepted, false);
  assert.match(prompt, /Delete Object/);
  assert.equal(manager.getTimeline().index, 0);
  assert.equal(manager.getTimeline().entries.length, 3);
});

test('accepting the confirmation allows the new branch to proceed', () => {
  let prompts = 0;
  assert.equal(confirmHistoryBranchChange({ undoManager: history(1), action: 'Sculpt Stroke', confirm: message => { prompts++; return /1 newer step/.test(message); } }), true);
  assert.equal(prompts, 1);
});

test('missing confirmation UI fails closed when a Redo branch exists', () => {
  assert.equal(confirmHistoryBranchChange({ undoManager: history(0), action: 'Move' }), false);
});
