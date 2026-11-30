export function getHistoryBranchWarning(undoManager, action = 'this change') {
  const timeline = undoManager?.getTimeline?.();
  if (!timeline || !Array.isArray(timeline.entries)) return null;
  const future = timeline.entries.filter(entry => entry.index > timeline.index);
  if (!future.length) return null;

  const current = timeline.index >= 0
    ? timeline.entries.find(entry => entry.index === timeline.index)?.label || 'the restored scene'
    : 'the earliest saved state';
  const count = future.length;
  const steps = `${count} newer ${count === 1 ? 'step' : 'steps'}`;
  const actionName = String(action || 'this change').trim() || 'this change';
  return `Create a new History branch?\n\nYou restored “${current}”. Continuing with “${actionName}” will permanently discard ${steps} currently available in Redo.\n\nCancel keeps the restored scene and all newer history. Continue only if you are sure you want to replace that Redo path.`;
}

export function confirmHistoryBranchChange({ undoManager, action, confirm } = {}) {
  const warning = getHistoryBranchWarning(undoManager, action);
  if (!warning) return true;
  if (typeof confirm !== 'function') return false;
  return confirm(warning) === true;
}
