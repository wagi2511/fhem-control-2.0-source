import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });

const { svgUrlAtOffset } = await import('../src/services/svgTimeNavigation.ts');
const { ReadOnlyFhemClient } = await import('../src/services/fhem.ts');
const { createSvgGeneration } = await import('../src/services/svgGeneration.ts');

test('FHEM pos verschiebt die Periode in Einheiten des ursprünglichen Zooms', () => {
  const original = 'https://fhem.example.org/fhem/SVG_showLog?dev=SVG_A&logdev=Log_A&gplotfile=A&logfile=CURRENT&pos=zoom%3Dweek%3Boff%3D0&zoom=week&off=0';
  const past = new URL(svgUrlAtOffset(original, -2));
  assert.equal(past.searchParams.get('pos'), 'zoom=week;off=-2');
  assert.equal(past.searchParams.get('zoom'), 'week');
  assert.equal(past.searchParams.get('off'), '-2');
  assert.equal(past.searchParams.get('logfile'), 'CURRENT');
  assert.equal(past.searchParams.get('logdev'), 'Log_A');
  assert.equal(new URL(svgUrlAtOffset(original, 0)).searchParams.get('pos'), 'zoom=week;off=0');
  assert.ok(original.includes('off%3D0'), 'die FHEM-Original-URL bleibt unverändert');
});

test('Fallback verwendet day und unterstützt FHEM-Zeiträume ohne eigene Datumsrechnung', () => {
  const base = 'http://server-a:8083/fhem/SVG_showLog?dev=SVG_A&pos=';
  assert.equal(new URL(svgUrlAtOffset(base, -1)).searchParams.get('pos'), 'zoom=day;off=-1');
  for (const zoom of ['hour', 'qday', 'day', 'week', 'month', 'year', '7day', '10years']) {
    const url = `${base}zoom%3D${zoom}%3Boff%3D0`;
    assert.equal(new URL(svgUrlAtOffset(url, -1)).searchParams.get('pos'), `zoom=${zoom};off=-1`);
  }
  assert.throws(() => svgUrlAtOffset(base, 1), /Ungültiger/);
  assert.throws(() => svgUrlAtOffset(base, -0.5), /Ungültiger/);
});

test('Plot-Abruf verwendet FHEM pos und behält globale Höhe sowie Plotparameter', async () => {
  const requested = [];
  globalThis.fetch = async (url) => {
    requested.push(new URL(url));
    return new Response('<svg width="800" height="750"></svg>');
  };
  const config = { name: 'Test', url: 'https://fhem.example.org/fhem', username: '', password: '' };
  const client = new ReadOnlyFhemClient(config);
  const plot = { deviceName: 'SVG_A', url: `${config.url}/SVG_showLog?dev=SVG_A&logdev=Log_A&pos=zoom%3Dmonth%3Boff%3D0` };
  await client.getSvgGraphic(plot, undefined, 750, -1);
  await client.getSvgGraphic(plot, undefined, 750, 0);
  assert.deepEqual(requested.map((url) => url.searchParams.get('pos')), ['zoom=month;off=-1', 'zoom=month;off=0']);
  assert.deepEqual(requested.map((url) => url.searchParams.get('plotsize')), ['800,750', '800,750']);
  assert.ok(requested.every((url) => url.searchParams.get('logdev') === 'Log_A'));
});

test('späte Antwort des vorherigen Zeitraums wird nach Auswahl von Heute verworfen', async () => {
  let finishOld;
  let oldStarted;
  const started = new Promise((resolve) => { oldStarted = resolve; });
  globalThis.fetch = async (url) => {
    const off = new URL(url).searchParams.get('pos');
    if (off?.includes('off=-1')) {
      oldStarted();
      await new Promise((resolve) => { finishOld = resolve; });
    }
    return new Response('<svg width="800" height="600"></svg>');
  };
  const client = new ReadOnlyFhemClient({ name: 'A', url: 'http://server-a:8083/fhem', username: '', password: '' });
  const plot = { deviceName: 'SVG_A', url: 'http://server-a:8083/fhem/SVG_showLog?dev=SVG_A&pos=zoom%3Dday%3Boff%3D0' };
  const shown = [];
  const old = createSvgGeneration();
  const previous = client.getSvgGraphic(plot, old.signal, 600, -1).then(() => { if (old.current) shown.push('gestern'); }).catch(() => {});
  await started;
  old.dispose();
  const current = createSvgGeneration();
  const today = client.getSvgGraphic(plot, current.signal, 600, 0).then(() => { if (current.current) shown.push('heute'); });
  finishOld();
  await Promise.all([previous, today]);
  assert.deepEqual(shown, ['heute']);
});
