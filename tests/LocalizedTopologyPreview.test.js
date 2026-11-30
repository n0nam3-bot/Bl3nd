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

const nextTurn = () => new Promise(resolve => setImmediate(resolve));

test('localized preview scheduler starts after one bounded interval and keeps only the newest queued sample', async () => {
  const timers = fakeTimers(), started = [], applied = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    delayMs: 180,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => { started.push(payload); return Promise.resolve({ payload }); },
    onResult: result => applied.push(result.payload)
  });
  scheduler.schedule('first');
  const firstTimer = [...timers.timers.keys()][0];
  scheduler.schedule('middle');
  scheduler.schedule('latest');
  assert.deepEqual([...timers.timers.keys()], [firstTimer]);
  assert.equal(timers.timers.get(firstTimer).delay, 180);
  timers.fireAll();
  await nextTurn();
  assert.deepEqual(started, ['latest']);
  assert.deepEqual(applied, ['latest']);
  scheduler.dispose();
});


test('localized preview payloads are built only when the bounded cadence starts work', async () => {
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
  await nextTurn();
  assert.deepEqual(builds, ['latest']);
  assert.deepEqual(started, ['latest']);
  scheduler.dispose();
});


test('pointer movement never overlaps workers and stale results cannot replace the newest sample', async () => {
  const timers = fakeTimers(), requests = [], applied = [];
  let activeWorkers = 0, maximumWorkers = 0;
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => {
      activeWorkers++;
      maximumWorkers = Math.max(maximumWorkers, activeWorkers);
      const pending = deferredRequest();
      const request = {
        promise: pending.request.promise.then(value => { activeWorkers--; return value; }, error => { activeWorkers--; throw error; }),
        cancel: pending.request.cancel
      };
      requests.push({ payload, ...pending, request });
      return request;
    },
    onResult: result => applied.push(result)
  });

  scheduler.schedule('initial');
  timers.fireAll();
  assert.equal(requests.length, 1);
  scheduler.schedule('intermediate');
  scheduler.schedule('latest');
  assert.equal(requests[0].wasCancelled(), false, 'new pointer samples must not terminate active work');
  assert.equal(timers.timers.size, 1, 'one cadence timer should serve every queued sample');

  // The cadence can expire while the worker is busy. The newest queued sample
  // is then started immediately after that worker settles.
  timers.fireAll();
  requests[0].resolve('stale');
  await nextTurn();
  assert.deepEqual(applied, [], 'a preview built from an older pointer sample must be suppressed');
  assert.equal(requests.length, 2);
  assert.equal(requests[1].payload, 'latest');

  requests[1].resolve('current');
  await nextTurn();
  assert.deepEqual(applied, ['current']);
  assert.equal(maximumWorkers, 1);
  scheduler.dispose();
});


test('cancelling a stroke clears delayed previews and terminates active preview work', async () => {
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
  await nextTurn();
  assert.deepEqual(applied, []);
  scheduler.dispose();
});


test('localized preview scheduler reports only current worker errors', async () => {
  const timers = fakeTimers(), requests = [], errors = [];
  const scheduler = new LocalizedTopologyPreviewScheduler({
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
    run: payload => {
      const pending = deferredRequest();
      requests.push({ payload, ...pending });
      return pending.request;
    },
    onResult() {},
    onError: error => errors.push(error.message)
  });
  scheduler.schedule('old failure');
  timers.fireAll();
  scheduler.schedule('latest failure');
  requests[0].reject(new Error('stale failure'));
  await nextTurn();
  assert.deepEqual(errors, []);
  timers.fireAll();
  requests[1].reject(new Error('latest failure'));
  await nextTurn();
  assert.deepEqual(errors, ['latest failure']);
  scheduler.dispose();
});
