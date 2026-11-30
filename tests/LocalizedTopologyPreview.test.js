import test from 'node:test';
import assert from 'node:assert/strict';
import { LocalizedTopologyPreviewScheduler } from '../src/sculpt/LocalizedTopologyPreview.js';

function fakeTimers() {
  let nextId = 1;
  const timers = new Map();
  return {
    timers,
    setTimer(callback, delay) {
      const id = nextId++;
      timers.set(id, { callback, delay });
      return id;
    },
    clearTimer(id) { timers.delete(id); },
    fireAll() {
      const pending = [...timers.values()];
      timers.clear();
      for (const timer of pending) timer.callback();
    }
  };
}

function deferredRequest() {
  let resolve, reject, cancelled = false;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return {
    request: { promise, cancel() { cancelled = true; reject(new DOMException('cancelled', 'AbortError')); } },
    resolve,
    reject,
    wasCancelled: () => cancelled
  };
}

test('localized preview scheduler debounces to the newest pointer sample', () => {
  const timers = fakeTimers(), started = [], applied = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    delayMs: 240,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => { started.push(payload); return Promise.resolve({ payload }); },
    onResult: result => applied.push(result.payload)
  });
  scheduler.schedule('first');
  scheduler.schedule('latest');
  assert.equal(timers.timers.size, 1);
  timers.fireAll();
  return new Promise(resolve => setImmediate(resolve)).then(() => {
    assert.deepEqual(started, ['latest']);
    assert.deepEqual(applied, ['latest']);
    scheduler.dispose();
  });
});


test('localized preview payloads are built only after the final debounce expires', () => {
  const timers = fakeTimers(), builds = [], started = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => { started.push(payload); return Promise.resolve(payload); },
    onResult() {}
  });
  scheduler.schedule(() => { builds.push('old'); return 'old'; });
  scheduler.schedule(() => { builds.push('latest'); return 'latest'; });
  assert.deepEqual(builds, []);
  timers.fireAll();
  return new Promise(resolve => setImmediate(resolve)).then(() => {
    assert.deepEqual(builds, ['latest']);
    assert.deepEqual(started, ['latest']);
    scheduler.dispose();
  });
});

test('new pointer input cancels an in-flight worker and ignores its stale result', async () => {
  const timers = fakeTimers(), requests = [], applied = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => {
      const pending = deferredRequest();
      requests.push({ payload, ...pending });
      return pending.request;
    },
    onResult: result => applied.push(result)
  });
  scheduler.schedule('old');
  timers.fireAll();
  assert.equal(requests.length, 1);
  scheduler.schedule('new');
  assert.equal(requests[0].wasCancelled(), true);
  requests[0].resolve('stale');
  timers.fireAll();
  assert.equal(requests.length, 2);
  requests[1].resolve('current');
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(applied, ['current']);
  scheduler.dispose();
});

test('cancelling a stroke clears delayed previews and terminates active preview work', () => {
  const timers = fakeTimers(), applied = [], pending = deferredRequest();
  let started = 0;
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: () => { started++; return pending.request; },
    onResult: result => applied.push(result)
  });
  scheduler.schedule('not-started');
  scheduler.cancel();
  timers.fireAll();
  assert.equal(started, 0);
  scheduler.schedule('in-flight');
  timers.fireAll();
  scheduler.cancel();
  assert.equal(pending.wasCancelled(), true);
  pending.resolve('late');
  return new Promise(resolve => setImmediate(resolve)).then(() => {
    assert.deepEqual(applied, []);
    scheduler.dispose();
  });
});

test('localized preview scheduler reports current worker errors but ignores superseded errors', async () => {
  const timers = fakeTimers(), errors = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => Promise.reject(new Error(payload)),
    onResult() {},
    onError: error => errors.push(error.message)
  });
  scheduler.schedule('current failure');
  timers.fireAll();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(errors, ['current failure']);
  scheduler.dispose();
});
