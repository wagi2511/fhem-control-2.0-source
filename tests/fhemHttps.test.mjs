import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { normalizeFhemUrl, ReadOnlyFhemClient } = await import('../src/services/fhem.ts');
const { FhemSwitchClient } = await import('../src/services/fhemSwitch.ts');

const config = { name: 'Test', url: 'https://fhem.example.org:8443/custom/fhem', username: 'alice', password: 'geheim' };
const svgDevice = { Name: 'SVG_AC', Internals: { TYPE: 'SVG', LOGDEVICE: 'Log_AC', GPLOTFILE: 'AC', LOGFILE: 'CURRENT' }, Attributes: { room: 'Solar', alias: 'AC Leistungen' } };
const switchDevice = (state) => ({ Name: 'Relais_1', PossibleSets: 'on off', Internals: { TYPE: 'dummy', STATE: state },
  Attributes: { room: 'Solar' }, Readings: { state: { Value: state } } });
const list = (items) => JSON.stringify({ Results: items, totalResultsReturned: items.length });
const reply = (body) => new Response(body, { headers: { 'X-FHEM-csrfToken': 'csrf_123' } });

test('URL akzeptiert HTTP-Bestand und frei wählbare HTTPS-Hosts, IPs, Ports und Pfade', () => {
  assert.equal(normalizeFhemUrl('http://192.0.2.32:8083/fhem/'), 'http://192.0.2.32:8083/fhem');
  assert.equal(normalizeFhemUrl('https://fhem.example.org:8443/custom/fhem/'), config.url);
  assert.equal(normalizeFhemUrl('https://192.0.2.32:8443/fhem'), 'https://192.0.2.32:8443/fhem');
  assert.equal(normalizeFhemUrl('https://[2001:db8::1]:8443/fhem'), 'https://[2001:db8::1]:8443/fhem');
  assert.throws(() => normalizeFhemUrl('ftp://fhem.example.org/fhem'), /HTTP- oder HTTPS-URL/);
  assert.throws(() => normalizeFhemUrl('https://user:password@fhem.example.org/fhem'), /ohne Zugangsdaten/);
});

test('CSRF, jsonlist2, Raum, SVG, set und Zustandsprüfung verwenden durchgängig HTTPS', async () => {
  const requests = [];
  let switched = false;
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url);
    requests.push({ parsed, options });
    assert.equal(parsed.protocol, 'https:');
    assert.equal(parsed.host, 'fhem.example.org:8443');
    assert.equal(options.headers?.Authorization, 'Basic YWxpY2U6Z2VoZWlt');
    if (options.method === 'POST') {
      assert.equal(new URLSearchParams(options.body).get('cmd'), 'set Relais_1 on');
      assert.equal(new URLSearchParams(options.body).get('fwcsrf'), 'csrf_123');
      switched = true;
      return reply('');
    }
    if (parsed.pathname.endsWith('/SVG_showLog')) return reply('<svg width="800" height="400"></svg>');
    if (parsed.searchParams.get('room') === 'Solar') return reply('<img data-dev="SVG_AC" src="http://fhem.example.org:8083/custom/fhem/SVG_showLog?dev=SVG_AC&logdev=Log_AC&gplotfile=AC&logfile=CURRENT">');
    if (parsed.searchParams.get('cmd') === 'jsonlist2 Relais_1') return reply(list([switchDevice(switched ? 'on' : 'off')]));
    if (parsed.searchParams.get('cmd') === 'jsonlist2') return reply(list([svgDevice, switchDevice('off')]));
    return reply('');
  };

  const reader = new ReadOnlyFhemClient(config);
  const rooms = await reader.getRooms();
  assert.equal(rooms[0].name, 'Solar');
  const discovery = await reader.getSvgPlots(rooms[0]);
  assert.equal(discovery.plots[0].title, 'AC Leistungen');
  assert.ok(discovery.plots[0].url.startsWith(`${config.url}/SVG_showLog?`));
  assert.equal((await reader.getSvgGraphic(discovery.plots[0])).width, 800);
  const updated = await new FhemSwitchClient(config).switchDevice(rooms[0].devices.find((item) => item.name === 'Relais_1'), 'on');
  assert.equal(updated.readings.find((reading) => reading.name === 'state').value, 'on');
  assert.deepEqual(requests.map(({ options }) => options.method), ['GET', 'GET', 'GET', 'GET', 'GET', 'GET', 'POST', 'GET']);
  assert.equal(requests[1].parsed.searchParams.get('fwcsrf'), 'csrf_123');
  assert.equal(requests[7].parsed.searchParams.get('fwcsrf'), 'csrf_123');
  assert.ok(requests.every(({ options }) => options.agent === undefined));
});

test('bestehender HTTP-Pfad bleibt unverändert und HTTPS-Netzfehler werden verständlich gemeldet', async () => {
  const requests = [];
  globalThis.fetch = async (url) => { requests.push(url); return reply(list([])); };
  await new ReadOnlyFhemClient({ ...config, url: 'http://192.0.2.32:8083/fhem', username: '', password: '' }).getRooms();
  assert.equal(requests[0], 'http://192.0.2.32:8083/fhem?XHR=1');
  assert.equal(new URL(requests[1]).searchParams.get('cmd'), 'jsonlist2');
  globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
  await assert.rejects(() => new ReadOnlyFhemClient(config).getRooms(), /HTTPS.*Zertifikat/);
});

test('HTTPS-Netzfehler beim SVG-Abruf und vor dem Schalten bleiben sichtbar und senden keinen set-Befehl', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, method: options.method });
    if (new URL(url).pathname.endsWith('/SVG_showLog')) throw new TypeError('TLS handshake failed');
    return reply('');
  };
  const plot = { deviceName: 'SVG_AC', url: `${config.url}/SVG_showLog?dev=SVG_AC` };
  await assert.rejects(() => new ReadOnlyFhemClient(config).getSvgGraphic(plot), /HTTPS-Verbindung.*Zertifikatsvertrauen/);
  globalThis.fetch = async (url, options) => {
    requests.push({ url, method: options.method });
    throw new TypeError('TLS handshake failed');
  };
  await assert.rejects(() => new FhemSwitchClient(config).switchDevice({ name: 'Relais_1', possibleSets: 'on off', readings: [] }, 'on'), /HTTPS.*Zertifikat/);
  assert.ok(requests.every((request) => request.method === 'GET' && request.url.startsWith('https://')));
});
