import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createSvgMeasurement, createSvgVisibility, svgExitDelayMs } from '../src/services/svgSlots.ts';
import { createSvgInlineLoad, svgInlineSourceKey } from '../src/services/svgInlineLoad.ts';
import { viewportOverlap } from '../src/services/switchVisibility.ts';

function fakeTimers() {
  let next = 0;
  const tasks = new Map();
  const canceled = new Map();
  return {
    tasks, canceled,
    set(task, ms) { assert.equal(ms, svgExitDelayMs); const id = ++next; tasks.set(id, task); return id; },
    clear(id) { canceled.set(id, tasks.get(id)); tasks.delete(id); },
    fire() { for (const [id, task] of [...tasks]) { tasks.delete(id); task(); } },
  };
}

test('ein, zwei, drei und vier gleichzeitig sichtbare Diagramme werden ohne Wartelimit sofort aktiviert', () => {
  const visibility = createSvgVisibility();
  const ids = Array.from({ length: 4 }, (_, index) => Symbol(`svg-${index}`));
  ids.forEach((id, index) => {
    visibility.set(id, index === 0 ? 1 : 500);
    assert.deepEqual(ids.slice(0, index + 1).map(visibility.has), Array(index + 1).fill(true));
  });
  assert.equal(ids.filter(visibility.has).length, 4);
  ids.forEach((id) => visibility.remove(id));
});

test('positive Überlappung aktiviert auch das teilweise sichtbare Heizleistungs-Diagramm auf iPhone und iPad', () => {
  for (const height of [520, 900, 1200]) {
    const visibility = createSvgVisibility();
    const ids = [Symbol('Warmwasser'), Symbol('Heizleistung'), Symbol('Zusatz'), Symbol('iPad-Spalte')];
    const positions = [[-height + 3, height], [height - 1, height], [40, 120], [130, 250]];
    ids.forEach((id, index) => visibility.set(id, viewportOverlap(...positions[index], 0, height)));
    assert.deepEqual(ids.map(visibility.has), [true, true, true, true], `Fensterhöhe ${height}`);
    visibility.remove(ids[0]);
    assert.deepEqual(ids.slice(1).map(visibility.has), [true, true, true]);
  }
});

test('nur vollständig unsichtbare WebViews werden nach kurzer Frist deaktiviert; Randflackern verzögert keine Aktivierung', () => {
  const timers = fakeTimers();
  const visibility = createSvgVisibility(svgExitDelayMs, timers);
  const id = Symbol('Heizleistung');
  let changes = 0;
  const unsubscribe = visibility.subscribe(() => changes++);
  visibility.set(id, 1);
  assert.equal(visibility.has(id), true);
  visibility.set(id, 0);
  visibility.set(id, 0);
  assert.equal(timers.tasks.size, 1, 'kein neuer Timer pro Scroll-Event');
  visibility.set(id, 2);
  assert.equal(timers.tasks.size, 0);
  for (const late of timers.canceled.values()) late();
  assert.equal(visibility.has(id), true, 'abgebrochener alter Null-Timer darf neue Sichtbarkeit nicht löschen');
  visibility.set(id, 0);
  assert.equal(visibility.has(id), true);
  timers.fire();
  assert.equal(visibility.has(id), false);
  assert.equal(changes, 2, 'React wird nur bei echten Zustandswechseln benachrichtigt');
  unsubscribe();
});

test('schnelles Scrollen nach unten und oben verwirft veraltete asynchrone Messungen', () => {
  const visibility = createSvgVisibility();
  const id = Symbol('plot');
  const meter = createSvgMeasurement((overlap) => visibility.set(id, overlap));
  const beforeScroll = meter.start();
  const afterScroll = meter.start();
  afterScroll(400);
  beforeScroll(0);
  assert.equal(visibility.has(id), true);
  const oldDownward = meter.start();
  const latestUpward = meter.start();
  latestUpward(1);
  oldDownward(0);
  assert.equal(visibility.has(id), true);
  meter.dispose();
  meter.start()(0);
  assert.equal(visibility.has(id), true);
  visibility.remove(id);
});

test('Layoutwechsel, Split View und wiederholtes Scrollen lassen keine WebViews dauerhaft außerhalb des Fensters', () => {
  const timers = fakeTimers();
  const visibility = createSvgVisibility(svgExitDelayMs, timers);
  const ids = Array.from({ length: 6 }, (_, index) => Symbol(`plot-${index}`));
  for (const height of [900, 390, 1200, 520, 900]) {
    ids.forEach((id, index) => visibility.set(id, viewportOverlap(index * 140 - 200, 260, 0, height)));
    timers.fire();
    ids.forEach((id, index) => assert.equal(visibility.has(id), viewportOverlap(index * 140 - 200, 260, 0, height) > 0));
  }
  ids.forEach((id) => visibility.remove(id));
  assert.equal(ids.filter(visibility.has).length, 0);
});

test('lange Diagrammlisten aktivieren alle sichtbaren Karten, nicht pauschal alle gemounteten WebViews', () => {
  const visibility = createSvgVisibility();
  const ids = Array.from({ length: 100 }, (_, index) => Symbol(`plot-${index}`));
  ids.forEach((id, index) => visibility.set(id, index < 5 ? 100 : 0));
  assert.equal(ids.filter(visibility.has).length, 5);
  for (let start = 0; start < 98; start++) {
    ids.forEach((id, index) => {
      if (index < start || index >= start + 3) visibility.remove(id);
      else visibility.set(id, 250);
    });
    assert.equal(ids.filter(visibility.has).length, 3);
  }
  ids.forEach((id) => visibility.remove(id));
  assert.equal(ids.filter(visibility.has).length, 0);
});

test('Raum-/Favoritenwechsel und Unmount räumen auch ausstehende Abschalt-Timer zuverlässig ab', () => {
  const timers = fakeTimers();
  const room = createSvgVisibility(svgExitDelayMs, timers);
  const favorites = createSvgVisibility(svgExitDelayMs, timers);
  const id = Symbol('Warmwasser');
  room.set(id, 300);
  room.set(id, 0);
  room.remove(id);
  favorites.set(id, 250);
  assert.equal(room.has(id), false);
  assert.equal(favorites.has(id), true);
  timers.fire();
  assert.equal(favorites.has(id), true);
  favorites.remove(id);
  assert.equal(timers.tasks.size, 0);
});

test('B2-Ladefehler und abgebrochene WebView-Callbacks bleiben ohne FHEM-Neuabruf beherrscht', () => {
  const load = createSvgInlineLoad();
  const first = load.start();
  assert.equal(load.phase(), 'loading');
  assert.equal(load.failed(first), 'retry');
  const second = load.start();
  assert.equal(load.loaded(first), false);
  assert.equal(load.loaded(second), true);
  assert.equal(load.phase(), 'rendered');
  load.abort();
  assert.equal(load.loaded(second), false);
  const failure = createSvgInlineLoad();
  assert.equal(failure.failed(failure.start()), 'retry');
  assert.equal(failure.failed(failure.start()), 'error');
  assert.equal(failure.phase(), 'error');
  const remount = createSvgInlineLoad();
  assert.equal(remount.loaded(remount.start()), true);
  assert.notEqual(svgInlineSourceKey('<svg>heute</svg>'), svgInlineSourceKey('<svg>gestern</svg>'));
});

test('die Raumkarte enthält keine künstliche Slot-Wartemeldung mehr', () => {
  const source = readFileSync(new URL('../src/components/FhemSvg.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /Wartet auf Anzeige/);
  assert.match(source, /\{visible && <SvgInlineWebView/);
});
