import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { defaultPlotHeight, loadSvgHeight, loadSvgMode, parsePlotHeight, plotHeightOptions,
  resolveRoomPlotMode, saveSvgHeight, saveSvgMode } = await import('../src/services/svgSettings.ts');

const storage = () => {
  const items = new Map();
  return {
    items,
    getItemAsync: async (key) => items.get(key) ?? null,
    setItemAsync: async (key, value) => { items.set(key, value); },
  };
};

test('SVG-Standardwerte und alle zulässigen Höhenstufen', async () => {
  const store = storage();
  assert.equal(await loadSvgMode(store), 'original');
  assert.equal(await loadSvgHeight(store), defaultPlotHeight);
  assert.deepEqual(plotHeightOptions, Array.from({ length: 17 }, (_, i) => 200 + i * 50));
  for (const invalid of [null, '', 'abc', '250.5', '225', '1050', '-200']) {
    assert.equal(parsePlotHeight(invalid), 600);
  }
});

test('Original/Modern und Höhe bleiben nach erneutem Laden erhalten, ohne Serverprofil zu benutzen', async () => {
  const store = storage();
  await saveSvgMode(store, 'modern');
  await saveSvgHeight(store, 750);
  assert.equal(await loadSvgMode(store), 'modern');
  assert.equal(await loadSvgHeight(store), 750);
  assert.equal(store.items.get('fhem.plot.mode.v1'), 'modern');
  assert.equal(store.items.get('fhem.plot.height.v1'), '750');
  await saveSvgMode(store, 'original');
  assert.equal(await loadSvgMode(store), 'original');
  assert.equal(await loadSvgHeight(store), 750);
  await assert.rejects(saveSvgHeight(store, 751), /Ungültige Diagrammhöhe/);
});

test('Raumumschaltung gilt lokal, globale Änderung und Serverwechsel setzen den Vorrang zurück', () => {
  const local = { globalMode: 'original', mode: 'modern', serverId: 'server-a' };
  assert.equal(resolveRoomPlotMode('original', null, 'server-a'), 'original');
  assert.equal(resolveRoomPlotMode('original', local, 'server-a'), 'modern');
  assert.equal(resolveRoomPlotMode('modern', local, 'server-a'), 'modern');
  assert.equal(resolveRoomPlotMode('modern', { globalMode: 'original', mode: 'original', serverId: 'server-a' }, 'server-a'), 'modern');
  assert.equal(resolveRoomPlotMode('original', local, 'server-b'), 'original');
  const other = { globalMode: 'modern', mode: 'original', serverId: 'server-a' };
  assert.equal(resolveRoomPlotMode('modern', other, 'server-a'), 'original');
  assert.equal(resolveRoomPlotMode('original', other, 'server-a'), 'original');
});
