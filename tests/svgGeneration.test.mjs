import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { ReadOnlyFhemClient } = await import('../src/services/fhem.ts');
const { createSvgGeneration } = await import('../src/services/svgGeneration.ts');

test('späte SVG-Antwort der alten Höhe wird verworfen; neue Anforderung bleibt sequenziell', async () => {
  const requests = [];
  let releaseOld;
  let oldStarted;
  const started = new Promise((resolve) => { oldStarted = resolve; });
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url);
    requests.push({ height: parsed.searchParams.get('plotsize'), signal: options.signal });
    if (parsed.searchParams.get('plotsize') === '800,600') {
      oldStarted();
      // A native fetch may deliver a response despite AbortController.
      await new Promise((resolve) => { releaseOld = resolve; });
    }
    return new Response(`<svg width="800" height="${parsed.searchParams.get('plotsize').split(',')[1]}"></svg>`);
  };
  const client = new ReadOnlyFhemClient({ name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' });
  const plot = { deviceName: 'SVG_A', url: 'http://192.0.2.32:8083/fhem/SVG_showLog?dev=SVG_A' };
  const displayed = [];
  const old = createSvgGeneration();
  const first = client.getSvgGraphic(plot, old.signal, 600).then((graphic) => {
    if (old.current) displayed.push(graphic.height);
  }).catch(() => {});
  await started;
  old.dispose();
  assert.equal(requests[0].signal.aborted, true);
  const current = createSvgGeneration();
  const second = client.getSvgGraphic(plot, current.signal, 750).then((graphic) => {
    if (current.current) displayed.push(graphic.height);
  });
  assert.equal(requests.length, 1, 'der nächste Plot wartet auf den laufenden Request');
  releaseOld();
  await Promise.all([first, second]);
  assert.deepEqual(requests.map((request) => request.height), ['800,600', '800,750']);
  assert.deepEqual(displayed, [750]);
});

test('Serverwechsel verwirft eine verspätete SVG-Vorschau des alten Servers', async () => {
  const requestedHosts = [];
  let finishOld;
  let oldStarted;
  const started = new Promise((resolve) => { oldStarted = resolve; });
  globalThis.fetch = async (url) => {
    const host = new URL(url).host;
    requestedHosts.push(host);
    if (host === 'server-a:8083') {
      oldStarted();
      await new Promise((resolve) => { finishOld = resolve; });
    }
    return new Response('<svg width="800" height="600"></svg>');
  };
  const displayed = [];
  const old = createSvgGeneration();
  const oldClient = new ReadOnlyFhemClient({ name: 'A', url: 'http://server-a:8083/fhem', username: '', password: '' });
  const first = oldClient.getSvgGraphic({ deviceName: 'SVG_1', url: 'http://server-a:8083/fhem/SVG_showLog?dev=SVG_1' }, old.signal)
    .then(() => { if (old.current) displayed.push('A'); }).catch(() => {});
  await started;
  old.dispose();
  const current = createSvgGeneration();
  const newClient = new ReadOnlyFhemClient({ name: 'B', url: 'https://server-b:8443/fhem', username: '', password: '' });
  const second = newClient.getSvgGraphic({ deviceName: 'SVG_1', url: 'https://server-b:8443/fhem/SVG_showLog?dev=SVG_1' }, current.signal)
    .then(() => { if (current.current) displayed.push('B'); });
  assert.deepEqual(requestedHosts, ['server-a:8083']);
  finishOld();
  await Promise.all([first, second]);
  assert.deepEqual(displayed, ['B']);
  assert.deepEqual(requestedHosts, ['server-a:8083', 'server-b:8443']);
});
