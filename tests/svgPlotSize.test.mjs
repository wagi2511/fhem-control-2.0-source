import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { ReadOnlyFhemClient } = await import('../src/services/fhem.ts');

const svgDevice = { Name: 'SVG_AC', Internals: { TYPE: 'SVG', LOGDEVICE: 'Log_AC', GPLOTFILE: 'AC', LOGFILE: 'CURRENT' }, Attributes: { room: 'Solar', alias: 'AC Leistungen' } };
const list = (items) => JSON.stringify({ Results: items, totalResultsReturned: items.length });
const reply = (body) => new Response(body, { headers: { 'X-FHEM-csrfToken': 'csrf_123' } });
const svgXml = '<svg width="800" height="600"></svg>';

async function fetchFirstPlotUrl(config, roomHtml) {
  const requests = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    requests.push(parsed);
    if (parsed.pathname.endsWith('/SVG_showLog')) return reply(svgXml);
    if (parsed.searchParams.get('room') === 'Solar') return reply(roomHtml);
    return reply(list([svgDevice]));
  };
  const reader = new ReadOnlyFhemClient(config);
  const rooms = await reader.getRooms();
  const discovery = await reader.getSvgPlots(rooms[0]);
  await reader.getSvgGraphic(discovery.plots[0]);
  return requests.find((request) => request.pathname.endsWith('/SVG_showLog'));
}

test('plotsize=800,600 wird beim SVG-Abruf ergaenzt, vorhandene Parameter bleiben erhalten', async () => {
  const config = { name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' };
  const roomHtml = '<img data-dev="SVG_AC" src="/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT&pos=zoom%3Dday%3Boff%3D0&zoom=day&off=0">';
  const plotRequest = await fetchFirstPlotUrl(config, roomHtml);
  assert.equal(plotRequest.searchParams.get('plotsize'), '800,600');
  assert.equal(plotRequest.searchParams.get('dev'), 'SVG_AC');
  assert.equal(plotRequest.searchParams.get('logdev'), 'Log_AC');
  assert.equal(plotRequest.searchParams.get('gplotfile'), 'AC');
  assert.equal(plotRequest.searchParams.get('logfile'), 'CURRENT');
  assert.equal(plotRequest.searchParams.get('pos'), 'zoom=day;off=0');
  assert.equal(plotRequest.searchParams.get('zoom'), 'day');
  assert.equal(plotRequest.searchParams.get('off'), '0');
});

test('ein bereits vorhandener plotsize-Parameter wird ersetzt, nicht verdoppelt', async () => {
  const config = { name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' };
  const roomHtml = '<img data-dev="SVG_AC" src="/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT&pos=&plotsize=640,200">';
  const plotRequest = await fetchFirstPlotUrl(config, roomHtml);
  assert.deepEqual(plotRequest.searchParams.getAll('plotsize'), ['800,600']);
  assert.ok(!plotRequest.toString().includes('640'), 'die alte Groesse darf nicht mehr vorkommen');
});

test('plotsize=800,600 wird sowohl bei HTTP- als auch bei HTTPS-Servern ergaenzt', async () => {
  const roomHtml = '<img data-dev="SVG_AC" src="/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT&pos=">';
  const httpRequest = await fetchFirstPlotUrl({ name: 'HTTP', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' }, roomHtml);
  assert.equal(httpRequest.protocol, 'http:');
  assert.equal(httpRequest.searchParams.get('plotsize'), '800,600');

  const httpsRoomHtml = '<img data-dev="SVG_AC" src="/custom/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT&pos=">';
  const httpsRequest = await fetchFirstPlotUrl({ name: 'HTTPS', url: 'https://fhem.example.org:8443/custom/fhem', username: '', password: '' }, httpsRoomHtml);
  assert.equal(httpsRequest.protocol, 'https:');
  assert.equal(httpsRequest.searchParams.get('plotsize'), '800,600');
});

test('ohne Raum-HTML (Fallback-URL) wird plotsize beim tatsaechlichen Abruf trotzdem ergaenzt', async () => {
  const config = { name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' };
  const requests = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    requests.push(parsed);
    if (parsed.pathname.endsWith('/SVG_showLog')) return reply(svgXml);
    if (parsed.searchParams.has('room')) throw new TypeError('Raumseite nicht erreichbar');
    return reply(list([svgDevice]));
  };
  const reader = new ReadOnlyFhemClient(config);
  const rooms = await reader.getRooms();
  const discovery = await reader.getSvgPlots(rooms[0]);
  assert.ok(discovery.warning, 'ohne Raum-HTML wird die Fallback-URL verwendet');
  await reader.getSvgGraphic(discovery.plots[0]);
  const plotRequest = requests.find((request) => request.pathname.endsWith('/SVG_showLog'));
  assert.equal(plotRequest.searchParams.get('plotsize'), '800,600');
  assert.equal(plotRequest.searchParams.get('dev'), 'SVG_AC');
  assert.equal(plotRequest.searchParams.get('gplotfile'), 'AC');
});

test('normale FHEM-Anfragen (CSRF, jsonlist2, Raumseite) bleiben ohne plotsize unveraendert', async () => {
  const config = { name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' };
  const roomHtml = '<img data-dev="SVG_AC" src="/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT&pos=">';
  const requests = [];
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    requests.push(parsed);
    if (parsed.pathname.endsWith('/SVG_showLog')) return reply(svgXml);
    if (parsed.searchParams.get('room') === 'Solar') return reply(roomHtml);
    return reply(list([svgDevice]));
  };
  const reader = new ReadOnlyFhemClient(config);
  const rooms = await reader.getRooms();
  await reader.getSvgPlots(rooms[0]);
  const nonSvgRequests = requests.filter((request) => !request.pathname.endsWith('/SVG_showLog'));
  assert.ok(nonSvgRequests.length >= 3, 'CSRF-, jsonlist2- und Raum-Anfrage sollen erfolgt sein');
  for (const request of nonSvgRequests) assert.equal(request.searchParams.get('plotsize'), null);
});

test('neue Höhe wird bei jedem Abruf verwendet, ohne bestehende Plot-Parameter zu verlieren', async () => {
  const config = { name: 'Test', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' };
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(new URL(url)); return reply(svgXml); };
  const plot = { deviceName: 'SVG_AC', url: `${config.url}/SVG_showLog?dev=SVG_AC&pos=zoom%3Dweek%3Boff%3D-1&plotsize=640,200` };
  const reader = new ReadOnlyFhemClient(config);
  await reader.getSvgGraphic(plot, undefined, 750);
  await reader.getSvgGraphic(plot, undefined, 300);
  assert.deepEqual(urls.map((url) => url.searchParams.getAll('plotsize')), [['800,750'], ['800,300']]);
  assert.ok(urls.every((url) => url.searchParams.get('pos') === 'zoom=week;off=-1'));
  assert.equal(plot.url.includes('640,200'), true, 'gespeicherte Plot-URL wird nicht mutiert');
});

test('Höhe gilt für jeden aktiven Server, aber nicht für normale FHEM-Anfragen', async () => {
  const urls = [];
  globalThis.fetch = async (url) => { urls.push(new URL(url)); return reply(svgXml); };
  for (const base of ['http://192.0.2.32:8083/fhem', 'https://fhem.example.org:8443/fhem']) {
    const client = new ReadOnlyFhemClient({ name: 'Test', url: base, username: '', password: '' });
    await client.getSvgGraphic({ deviceName: 'SVG_AC', url: `${base}/SVG_showLog?dev=SVG_AC` }, undefined, 950);
  }
  assert.deepEqual(urls.map((url) => url.searchParams.get('plotsize')), ['800,950', '800,950']);
  assert.deepEqual(urls.map((url) => url.protocol), ['http:', 'https:']);
});
