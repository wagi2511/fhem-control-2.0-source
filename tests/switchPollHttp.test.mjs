import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { ReadOnlyFhemClient } = await import('../src/services/fhem.ts');
const config = { name: 'Test', url: 'https://fhem.example.org/fhem', username: 'test', password: 'example' };
const data = (names) => JSON.stringify({ Results: names.map((name) => ({ Name: name, PossibleSets: 'on off', Internals: { TYPE: 'dummy', STATE: 'on' }, Readings: { state: { Value: 'on' } } })), totalResultsReturned: names.length });

test('gezielte jsonlist2-Abfrage nutzt eine gemeinsame CSRF-Abfrage für mehrere Zyklen', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url);
    requests.push({ parsed, options });
    const names = parsed.searchParams.get('cmd')?.slice('jsonlist2 '.length).split(',') ?? [];
    return new Response(parsed.searchParams.has('cmd') ? data(names) : '', { headers: { 'X-FHEM-csrfToken': 'token_fixture' } });
  };
  const reader = new ReadOnlyFhemClient(config);
  const first = await reader.getSwitchDevices(['Lampe', 'Steckdose']);
  const second = await reader.getSwitchDevices(['Lampe']);
  assert.equal(first.length, 2);
  assert.equal(second[0].name, 'Lampe');
  assert.equal(requests.length, 3, 'eine CSRF-Anfrage und je eine gebündelte Zustandsabfrage');
  assert.deepEqual(requests.map(({ parsed }) => parsed.searchParams.get('cmd')), [null, 'jsonlist2 Lampe,Steckdose', 'jsonlist2 Lampe']);
  assert.equal(requests[1].parsed.searchParams.get('fwcsrf'), 'token_fixture');
  assert.ok(requests.every(({ options }) => options.method === 'GET'));
  assert.ok(requests.every(({ options }) => options.headers.Authorization?.startsWith('Basic ')));
});

test('Gerätenamen werden validiert und unerwartete FHEM-Geräte nicht übernommen', async () => {
  const reader = new ReadOnlyFhemClient({ ...config, username: '', password: '' });
  await assert.rejects(reader.getSwitchDevices(['Schalter;set global']), /Ungültiger Gerätename/);
  globalThis.fetch = async (url) => new Response(new URL(url).searchParams.has('cmd') ? data(['Fremd']) : '', { headers: { 'X-FHEM-csrfToken': 'token_fixture' } });
  await assert.rejects(reader.getSwitchDevices(['Lampe']), /unerwartete Geräte/);
});

test('abgelaufener CSRF-Token wird nach Ablehnung beim nächsten Zyklus neu geholt', async () => {
  let visits = 0;
  let reads = 0;
  globalThis.fetch = async (url) => {
    if (!new URL(url).searchParams.has('cmd')) {
      visits++;
      return new Response('', { headers: { 'X-FHEM-csrfToken': `token_${visits}` } });
    }
    if (++reads === 1) return new Response('csrf token invalid', { status: 403 });
    return new Response(data(['Lampe']));
  };
  const reader = new ReadOnlyFhemClient({ ...config, username: '', password: '' });
  await assert.rejects(reader.getSwitchDevices(['Lampe']), /CSRF|csrf/);
  const current = await reader.getSwitchDevices(['Lampe']);
  assert.equal(current.length, 1);
  assert.equal(visits, 2);
});

test('gezielte Zustandsabfrage bleibt auch über lokales HTTP ein lesender GET', async () => {
  const urls = [];
  globalThis.fetch = async (url, options) => {
    urls.push({ url: new URL(url), method: options.method });
    return new Response(new URL(url).searchParams.has('cmd') ? data(['Schalter']) : '');
  };
  const reader = new ReadOnlyFhemClient({ name: 'LAN', url: 'http://localhost:8083/fhem', username: '', password: '' });
  const devices = await reader.getSwitchDevices(['Schalter']);
  assert.equal(devices[0].name, 'Schalter');
  assert.deepEqual(urls.map((entry) => entry.method), ['GET', 'GET']);
  assert.equal(urls[1].url.searchParams.get('cmd'), 'jsonlist2 Schalter');
});

test('auch ein ungenauer HTTP-403-Text verwirft den alten Polling-CSRF-Token', async () => {
  let visits = 0;
  let reads = 0;
  globalThis.fetch = async (url) => {
    if (!new URL(url).searchParams.has('cmd')) {
      visits++;
      return new Response('', { headers: { 'X-FHEM-csrfToken': `token_${visits}` } });
    }
    return ++reads === 1 ? new Response('forbidden', { status: 403 }) : new Response(data(['Lampe']));
  };
  const reader = new ReadOnlyFhemClient({ ...config, username: '', password: '' });
  await assert.rejects(reader.getSwitchDevices(['Lampe']), /HTTP 403/);
  await reader.getSwitchDevices(['Lampe']);
  assert.equal(visits, 2);
});
