/**
 * Runs bounded, live local-topology previews during an active sculpt stroke.
 * Pointer samples are coalesced to the newest pending payload at a fixed
 * cadence. Only one worker may run at a time, and results from superseded
 * samples are ignored so an older preview can never replace a newer brush path.
 */
export class LocalizedTopologyPreviewScheduler {
  constructor({ delayMs = 180, run, onResult, onError = () => {}, setTimer = setTimeout, clearTimer = clearTimeout } = {}) {
    if (typeof run !== 'function' || typeof onResult !== 'function') {
      throw new TypeError('Localized topology preview needs run and onResult callbacks.');
    }
    this.delayMs = Number.isFinite(delayMs) ? Math.max(0, delayMs) : 180;
    this.run = run;
    this.onResult = onResult;
    this.onError = onError;
    this.setTimer = setTimer;
    this.clearTimer = clearTimer;
    this.timer = null;
    this.pending = null;
    this.active = null;
    this.ready = false;
    this.generation = 0;
    this.disposed = false;
  }

  schedule(payload, context = null) {
    if (this.disposed) return this.generation;
    const generation = ++this.generation;
    // Replace queued pointer data, but do not interrupt the active worker.
    // Its result becomes stale immediately; once it settles, only this newest
    // payload is allowed to start.
    this.pending = { generation, payload, context };
    if (this.ready) this._pump();
    else this._arm();
    return generation;
  }

  _arm() {
    if (this.disposed || this.timer !== null || this.ready || !this.pending) return;
    this.timer = this.setTimer(() => {
      this.timer = null;
      this.ready = true;
      this._pump();
    }, this.delayMs);
  }

  _pump() {
    if (this.disposed || this.active || !this.ready || !this.pending) return;
    const queued = this.pending;
    this.pending = null;
    this.ready = false;

    let request;
    try {
      const payload = typeof queued.payload === 'function' ? queued.payload() : queued.payload;
      if (payload == null) {
        this._resume();
        return;
      }
      request = this.run(payload, queued.context);
    } catch (error) {
      if (queued.generation === this.generation) this.onError(error, queued.context);
      this._resume();
      return;
    }

    const active = { generation: queued.generation, context: queued.context, request };
    this.active = active;
    const resultPromise = request && typeof request === 'object' && 'promise' in request
      ? request.promise
      : request;

    Promise.resolve(resultPromise).then(result => {
      if (this.active !== active) return;
      this.active = null;
      if (active.generation === this.generation) {
        try { this.onResult(result, active.context); }
        catch (error) { this.onError(error, active.context); }
      }
      this._resume();
    }).catch(error => {
      if (this.active !== active) return;
      this.active = null;
      if (active.generation === this.generation && error?.name !== 'AbortError') {
        this.onError(error, active.context);
      }
      this._resume();
    });
  }

  _resume() {
    if (this.disposed || !this.pending) return;
    // If the cadence timer elapsed while a worker was busy, start the newest
    // queued sample immediately. Otherwise retain the existing timer instead
    // of restarting the interval on every pointer event.
    if (this.ready) this._pump();
    else this._arm();
  }

  cancel() {
    this.generation++;
    this.pending = null;
    this.ready = false;
    if (this.timer !== null) this.clearTimer(this.timer);
    this.timer = null;
    const active = this.active;
    this.active = null;
    try { active?.request?.cancel?.(); } catch {}
  }

  dispose() {
    this.cancel();
    this.disposed = true;
  }
}
