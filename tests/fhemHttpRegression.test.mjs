import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { describeFhemAddress, describeFhemError, normalizeFhemUrl, ReadOnlyFhemClient } = await import('../src/services/fhem.ts');

const url = 'http://192.0.2.32:8083/fhem';
const config = { name: 'Zuhause', url, username: '', password: '' };
const csrf = () => new Response('', { headers: { 'X-FHEM-csrfToken': 'csrf_test' } });

test('bestehende HTTP-Adresse fragt CSRF und jsonlist2 unverändert per GET ab', async () => {
  const requests = [];
  globalThis.fetch = async (requestUrl, options) => {
    requests.push({ requestUrl, options });
    if (requests.length === 1) return csrf();
    return new Response(JSON.stringify({ Results: [{ Name: 'Sensor_1', Internals: { TYPE: 'dummy' }, Attributes: { room: 'Solar' } }], totalResultsReturned: 1 }));
  };
  const rooms = await new ReadOnlyFhemClient(config).getRooms();
  assert.equal(rooms[0].name, 'Solar');
  assert.equal(normalizeFhemUrl(`${url}/`), url);
  assert.deepEqual(requests.map(({ requestUrl }) => requestUrl), [
    `${url}?XHR=1`, `${url}?cmd=jsonlist2&XHR=1&fwcsrf=csrf_test`,
  ]);
  assert.ok(requests.every(({ options }) => options.method === 'GET' && options.headers === undefined && options.signal instanceof AbortSignal));
});

test('HTTP-Verbindungsfehler benennt den tatsächlich scheiternden Schritt', async () => {
  globalThis.fetch = async () => { throw new TypeError('Network request failed'); };
  await assert.rejects(() => new ReadOnlyFhemClient(config).getRooms(), (error) => {
    assert.equal(error.step, 'csrf');
    assert.match(describeFhemError(error), /CSRF-Abfrage: FHEM nicht erreichbar/);
    return true;
  });

  let calls = 0;
  globalThis.fetch = async () => { if (++calls === 1) return csrf(); throw new TypeError('Network request failed'); };
  await assert.rejects(() => new ReadOnlyFhemClient(config).getRooms(), (error) => {
    assert.equal(error.step, 'json');
    assert.match(describeFhemError(error), /FHEM-JSON: FHEM nicht erreichbar/);
    return true;
  });
  assert.equal(calls, 2);
});

test('angezeigte Adresse enthält weder Zugangsdaten noch CSRF-Parameter', () => {
  assert.equal(describeFhemAddress(url), url);
  const unsafe = 'http://user:passwort@192.0.2.32:8083/fhem?fwcsrf=geheim';
  assert.equal(describeFhemAddress(unsafe), 'Ungültige Serveradresse');
});
