/**
 * Debounces non-destructive localized-topology previews while a sculpt stroke
 * is active. Every newer pointer sample invalidates the previous generation and
 * cancels its worker, so stale geometry can never replace the latest preview.
 */
export class LocalizedTopologyPreviewScheduler {
  constructor({ delayMs = 240, run, onResult, onError = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    if (typeof run !== 'function' || typeof onResult !== 'function') {
      throw new TypeError('Localized topology preview needs run and onResult callbacks.');
    }
    this.delayMs = Number.isFinite(delayMs) ? Math.max(0, delayMs) : 240;
    this.run = run;
    this.onResult = onResult;
    this.onError = onError;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.timer = null;
    this.active = null;
    this.generation = 0;
  }

  schedule(payload, context = null) {
    this.cancel();
    const generation = this.generation;
    this.timer = this.setTimer(() => {
      this.timer = null;
      if (generation !== this.generation) return;
      let request;
      try {
        const currentPayload = typeof payload === 'function' ? payload() : payload;
        if (currentPayload == null) return;
        request = this.run(currentPayload, context);
      } catch (error) {
        if (generation === this.generation) this.onError(error, context);
        return;
      }
      const active = { generation, request };
      this.active = active;
      const resultPromise = request && typeof request === 'object' && 'promise' in request
        ? request.promise
        : request;
      Promise.resolve(resultPromise).then(result => {
        if (generation !== this.generation || this.active !== active) return;
        this.active = null;
        this.onResult(result, context);
      }).catch(error => {
        if (generation !== this.generation || this.active !== active) return;
        this.active = null;
        if (error?.name !== 'AbortError') this.onError(error, context);
      });
    }, this.delayMs);
    return generation;
  }

  cancel() {
    this.generation++;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    const active = this.active;
    this.active = null;
    try { active?.request?.cancel?.(); } catch {}
  }

  dispose() { this.cancel(); }
}
