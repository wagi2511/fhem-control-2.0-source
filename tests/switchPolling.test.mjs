import assert from 'node:assert/strict';
import test from 'node:test';
import { canPollSwitches, createSwitchPolling, switchPollBatchSize, switchPollIntervalMs } from '../src/services/switchPolling.ts';

const device = (name, state) => ({ name, possibleSets: 'on off', readings: [{ name: 'state', value: state }] });
const deferred = () => {
  let resolve;
  let reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
function fakeTimers() {
  let next = 0;
  const tasks = new Map();
  const delays = [];
  return {
    tasks, delays,
    set(task, delay) { delays.push(delay); const id = ++next; tasks.set(id, task); return id; },
    clear(id) { tasks.delete(id); },
    fire() { const [id, task] = tasks.entries().next().value ?? []; if (task) { tasks.delete(id); task(); } },
  };
}

test('nur das erfolgreich verbundene Profil darf pollend gelesen werden', () => {
  const old = { id: 'old', url: 'https://fhem.example.org', name: 'A', username: '', password: '' };
  const next = { ...old, id: 'new' };
  assert.equal(canPollSwitches(next, old, 'online', true, false), false);
  assert.equal(canPollSwitches(next, null, 'connecting', true, false), false);
  assert.equal(canPollSwitches(next, next, 'online', false, false), false);
  assert.equal(canPollSwitches(next, next, 'online', true, true), false);
  assert.equal(canPollSwitches(next, next, 'online', true, false), true);
});

test('sichtbare Schalter erhalten externe Zustandsänderungen gebündelt alle 15 Sekunden', async () => {
  const timers = fakeTimers();
  const requests = [];
  let state = 'off';
  const polling = createSwitchPolling(async (names) => { requests.push(names); return names.map((name) => device(name, state)); }, timers);
  const first = [], second = [];
  polling.subscribe('Steckdose', (value) => first.push(value));
  polling.subscribe('Lampe', (value) => second.push(value));
  polling.setForeground(true);
  await polling.tick();
  assert.deepEqual(requests, [['Steckdose', 'Lampe']]);
  assert.equal(first.at(-1).device.readings[0].value, 'off');
  state = 'on';
  await polling.tick();
  assert.equal(first.at(-1).device.readings[0].value, 'on');
  assert.equal(second.at(-1).device.readings[0].value, 'on');
  assert.equal(switchPollIntervalMs, 15_000);
  assert.equal(timers.delays.at(-1), 15_000);
  polling.dispose();
});

test('keine Anfragen ohne sichtbare Geräte oder im Hintergrund; Rückkehr prüft sofort', async () => {
  const timers = fakeTimers();
  let requests = 0;
  const polling = createSwitchPolling(async (names) => { requests++; return names.map((name) => device(name, 'on')); }, timers);
  polling.setForeground(true);
  await polling.tick();
  assert.equal(requests, 0);
  const values = [];
  const unsubscribe = polling.subscribe('Lampe', (value) => values.push(value));
  await polling.tick();
  polling.setForeground(false);
  assert.equal(values.at(-1).stale, true);
  await polling.tick();
  assert.equal(requests, 1);
  polling.setForeground(true);
  assert.equal(timers.delays.at(-1), 0);
  await polling.tick();
  assert.equal(requests, 2);
  unsubscribe();
  await polling.tick();
  assert.equal(requests, 2);
  polling.dispose();
});

test('lange Anfragen überlappen nicht; alte Antworten nach Schalten werden verworfen', async () => {
  const timers = fakeTimers();
  const pending = deferred();
  let requests = 0;
  const polling = createSwitchPolling(async () => { requests++; return pending.promise; }, timers);
  const values = [];
  polling.subscribe('Lampe', (value) => values.push(value));
  polling.setForeground(true);
  const running = polling.tick();
  await polling.tick();
  timers.fire();
  assert.equal(requests, 1);
  polling.beginSwitch('Lampe');
  polling.endSwitch('Lampe', device('Lampe', 'on'));
  pending.resolve([device('Lampe', 'off')]);
  await running;
  assert.equal(values.at(-1).device.readings[0].value, 'on');
  polling.dispose();
});

test('Abbruch und Serverwechsel verwerfen späte Ergebnisse', async () => {
  const timers = fakeTimers();
  const pending = deferred();
  const shown = [];
  const old = createSwitchPolling(async () => pending.promise, timers);
  old.subscribe('Schalter', (value) => shown.push(value));
  old.setForeground(true);
  const running = old.tick();
  old.dispose();
  const current = createSwitchPolling(async () => [device('Schalter', 'on')], timers);
  current.subscribe('Schalter', (value) => shown.push(value));
  current.setForeground(true);
  await current.tick();
  pending.resolve([device('Schalter', 'off')]);
  await running;
  assert.equal(shown.at(-1).device.readings[0].value, 'on');
  current.dispose();
});

test('erneut sichtbare Karte übernimmt keine verspätete Antwort der alten Anmeldung', async () => {
  const timers = fakeTimers();
  const pending = deferred();
  const polling = createSwitchPolling(async () => pending.promise, timers);
  const old = [];
  const fresh = [];
  const remove = polling.subscribe('Lampe', (value) => old.push(value));
  polling.setForeground(true);
  const running = polling.tick();
  remove();
  polling.subscribe('Lampe', (value) => fresh.push(value));
  pending.resolve([device('Lampe', 'off')]);
  await running;
  assert.equal(fresh.at(-1).stale, true);
  polling.dispose();
});

test('Schaltbestätigung im Hintergrund darf keinen aktuellen Zustand vortäuschen', async () => {
  const timers = fakeTimers();
  const values = [];
  const polling = createSwitchPolling(async () => [device('Lampe', 'on')], timers);
  polling.subscribe('Lampe', (value) => values.push(value));
  polling.setForeground(true);
  polling.beginSwitch('Lampe');
  polling.setForeground(false);
  polling.endSwitch('Lampe', device('Lampe', 'on'));
  assert.equal(values.at(-1).stale, true);
  polling.setForeground(true);
  assert.equal(timers.delays.at(-1), 0);
  await polling.tick();
  assert.equal(values.at(-1).stale, false);
  polling.dispose();
});

test('während eines Schaltvorgangs aktualisiert Polling andere Geräte, nicht den gerade schaltenden Zustand', async () => {
  const polling = createSwitchPolling(async (names) => names.map((name) => device(name, 'off')), fakeTimers());
  const first = [], second = [];
  polling.subscribe('Lampe_A', (value) => first.push(value));
  polling.subscribe('Lampe_B', (value) => second.push(value));
  polling.setForeground(true);
  polling.beginSwitch('Lampe_A');
  await polling.tick();
  assert.equal(first.at(-1).stale, true);
  assert.equal(second.at(-1).device.readings[0].value, 'off');
  polling.endSwitch('Lampe_A', device('Lampe_A', 'on'));
  assert.equal(first.at(-1).device.readings[0].value, 'on');
  polling.dispose();
});

test('fehlgeschlagenes Schalten lässt den Zustand unbekannt und startet eine neue Leseprüfung', async () => {
  const timers = fakeTimers();
  const values = [];
  const polling = createSwitchPolling(async () => [device('Lampe', 'off')], timers);
  polling.subscribe('Lampe', (value) => values.push(value));
  polling.setForeground(true);
  polling.beginSwitch('Lampe');
  polling.endSwitch('Lampe');
  assert.equal(values.at(-1).stale, true);
  assert.equal(timers.delays.at(-1), 0);
  await polling.tick();
  assert.equal(values.at(-1).device.readings[0].value, 'off');
  polling.dispose();
});

test('Fehler markieren Zustände als veraltet und erhöhen den Backoff; Erfolg setzt ihn zurück', async () => {
  const timers = fakeTimers();
  let attempts = 0;
  const polling = createSwitchPolling(async (names) => {
    if (++attempts <= 2) throw new Error('offline');
    return names.map((name) => device(name, 'off'));
  }, timers);
  const values = [];
  polling.subscribe('Schalter', (value) => values.push(value));
  polling.setForeground(true);
  await polling.tick();
  assert.equal(values.at(-1).error, true);
  assert.equal(timers.delays.at(-1), 30_000);
  await polling.tick();
  assert.equal(timers.delays.at(-1), 60_000);
  await polling.tick();
  assert.equal(values.at(-1).stale, false);
  assert.equal(timers.delays.at(-1), switchPollIntervalMs);
  polling.dispose();
});

test('fehlende Geräte werden nicht als weiterhin bestätigt angezeigt', async () => {
  const timers = fakeTimers();
  const updates = [];
  const polling = createSwitchPolling(async () => [], timers);
  polling.subscribe('Verschwunden', (update) => updates.push(update));
  polling.setForeground(true);
  await polling.tick();
  assert.equal(updates.at(-1).stale, true);
  assert.equal(timers.delays.at(-1), 30_000);
  polling.dispose();
});

test('mehr Geräte werden in begrenzten, nacheinander ausgeführten Anfragen gelesen', async () => {
  const timers = fakeTimers();
  let concurrent = 0;
  let maximum = 0;
  const batches = [];
  const polling = createSwitchPolling(async (names) => {
    concurrent++;
    maximum = Math.max(maximum, concurrent);
    batches.push(names);
    await Promise.resolve();
    concurrent--;
    return names.map((name) => device(name, 'on'));
  }, timers);
  for (let i = 0; i < 19; i++) polling.subscribe(`Lampe_${i}`, () => {});
  polling.setForeground(true);
  assert.equal(timers.tasks.size, 1, 'alle Schalter teilen einen Scheduler');
  await polling.tick();
  assert.deepEqual(batches.map((batch) => batch.length), [8, 8, 3]);
  assert.equal(switchPollBatchSize, 8);
  assert.equal(maximum, 1);
  polling.dispose();
});

test('nach Effect-Cleanup im React-Entwicklungsmodus kann der Scheduler erneut starten', async () => {
  const timers = fakeTimers();
  const polling = createSwitchPolling(async (names) => names.map((name) => device(name, 'on')), timers);
  polling.subscribe('Alt', () => {});
  polling.setForeground(true);
  polling.dispose();
  polling.resume();
  const values = [];
  polling.subscribe('Neu', (update) => values.push(update));
  polling.setForeground(true);
  await polling.tick();
  assert.equal(values.at(-1).device.name, 'Neu');
  polling.dispose();
});
