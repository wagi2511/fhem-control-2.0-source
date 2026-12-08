import assert from 'node:assert/strict';
import test from 'node:test';
import { createSvgAutoRefresh, svgRefreshIntervalMs } from '../src/services/svgAutoRefresh.ts';
import { createSvgGeneration } from '../src/services/svgGeneration.ts';

function fakeTimers() {
  const callbacks = new Map();
  let nextId = 0;
  const intervals = [];
  return {
    callbacks, intervals,
    set(callback, ms) {
      const id = ++nextId;
      callbacks.set(id, callback);
      intervals.push(ms);
      return id;
    },
    clear(id) { callbacks.delete(id); },
    fire() { for (const callback of callbacks.values()) callback(); },
  };
}

test('aktualisiert nur bei sichtbarer Ansicht im 60-Sekunden-Takt', async () => {
  const timers = fakeTimers();
  let requests = 0;
  const scheduler = createSvgAutoRefresh(async () => { requests++; }, timers);
  scheduler.start();
  scheduler.start();
  assert.deepEqual(timers.intervals, [60_000]);
  assert.equal(svgRefreshIntervalMs, 60_000);
  assert.equal(requests, 0, 'der bestehende erste Ladevorgang bleibt allein zuständig');
  timers.fire();
  await Promise.resolve();
  assert.equal(requests, 1);
  scheduler.stop(); // View blur / app background
  timers.fire();
  await scheduler.tick(); // Also ignore a callback queued just before cleanup.
  assert.equal(requests, 1);
  scheduler.start();
  timers.fire();
  await Promise.resolve();
  assert.equal(requests, 2);
  scheduler.stop();
});

test('lange SVG-Anfragen überlappen nicht und ein Fehler blockiert keine späteren Aktualisierungen', async () => {
  const timers = fakeTimers();
  let finish;
  let requests = 0;
  const scheduler = createSvgAutoRefresh(async () => {
    requests++;
    if (requests === 1) await new Promise((resolve) => { finish = resolve; });
    if (requests === 2) throw new Error('FHEM vorübergehend offline');
  }, timers);
  scheduler.start();
  timers.fire();
  timers.fire();
  assert.equal(requests, 1);
  finish();
  await Promise.resolve();
  await Promise.resolve();
  await scheduler.tick(); // Failure is handled and releases the running guard.
  assert.equal(requests, 2);
  await scheduler.tick();
  assert.equal(requests, 3);
  scheduler.stop();
});

test('ein alter Request wird nach einem Serverwechsel nicht veröffentlicht', async () => {
  const timers = fakeTimers();
  let finishOld;
  const shown = [];
  const oldGeneration = createSvgGeneration();
  const old = createSvgAutoRefresh(async () => {
    await new Promise((resolve) => { finishOld = resolve; });
    if (oldGeneration.current) shown.push('alter Server');
  }, timers);
  old.start();
  timers.fire();
  old.stop();
  oldGeneration.dispose();
  const current = createSvgAutoRefresh(async () => { shown.push('neuer Server'); }, timers);
  current.start();
  await current.tick();
  finishOld();
  await Promise.resolve();
  assert.deepEqual(shown, ['neuer Server']);
  current.stop();
});
