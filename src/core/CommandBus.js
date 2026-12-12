import { describeHistoryAction } from './HistoryLabel.js';

export class CommandBus {
  constructor({ undoManager, status, onCommand = null, onBeforeCommand = null }) {
    this.handlers = new Map();
    this.undoManager = undoManager;
    this.status = status;
    this.onCommand = onCommand;
    this.onBeforeCommand = onBeforeCommand;
    this.running = false;
  }

  register(name, handler, options = {}) {
    if (this.handlers.has(name)) throw new Error(`Command already registered: ${name}`);
    const recordUndo = options.recordUndo !== false;
    this.handlers.set(name, { handler, recordUndo, branchSensitive: options.branchSensitive ?? recordUndo });
  }

  async dispatch(name, payload = {}) {
    const entry = this.handlers.get(name);
    if (!entry) throw new Error(`Unknown command: ${name}`);
    if (this.running) return false;
    this.running = true;
    try {
      try {
        const accepted = await this.onBeforeCommand?.({ name, payload, recordUndo: entry.recordUndo, branchSensitive: entry.branchSensitive });
        if (accepted === false) return false;
      } catch (error) { this.status?.(`Command preflight failed · ${error?.message || String(error)}`); throw error; }
      const before = entry.recordUndo ? await payload.document?.serialize?.() : null;
      // Capture the target before the handler runs (Delete/Separate can change active selection).
      const objectName = String(payload.objectName || payload.document?.activeObject?.name || '').trim();
      const result = await entry.handler(payload);
      let undoRecorded = true;
      if (entry.recordUndo && result !== false && before && payload.document) {
        const after = await payload.document.serialize();
        const outcome = await this.undoManager?.record(describeHistoryAction(name, { ...payload, objectName }), before, after);
        if (outcome === false) undoRecorded = false;
      }
      this.status?.(`${name.replaceAll('.', ' ')}${undoRecorded ? '' : ' · Undo step not retained (device history limit)'}`);
      const normalizedResult = result ?? true;
      if (result !== false) {
        try { this.onCommand?.({ name, payload, result: normalizedResult, recordUndo: entry.recordUndo, branchSensitive: entry.branchSensitive }); }
        catch { /* Persistence/UI observers must not turn a successful command into a failure. */ }
      }
      return normalizedResult;
    } finally {
      this.running = false;
    }
  }
}
