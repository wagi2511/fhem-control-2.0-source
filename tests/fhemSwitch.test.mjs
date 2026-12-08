import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

// Node's TS stripping does not resolve Metro-style extensionless imports.
registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { FhemSwitchClient } = await import('../src/services/fhemSwitch.ts');
const { mapDevice } = await import('../src/services/fhem.ts');

const config = { name: 'Test', url: 'http://localhost:8083/fhem', username: '', password: '' };
const device = { name: 'Steckdose_1', possibleSets: 'on off', readings: [{ name: 'state', value: 'off' }] };
const json = (possibleSets, state) => JSON.stringify({ totalResultsReturned: 1, Results: [{
  Name: device.name, PossibleSets: possibleSets, Internals: { TYPE: 'dummy', STATE: state },
  Attributes: { setList: 'on off' }, Readings: { state: { Value: state } },
}] });
const response = (body, token = 'csrf_123') => ({ ok: true, status: 200, headers: new Headers(token ? { 'X-FHEM-csrfToken': token } : {}), text: async () => body });

test('liest den FHEM-Alias aus den vorhandenen Gerätedaten', () => {
  const mapped = mapDevice({ Name: 'Beispielgeraet', Internals: { TYPE: 'dummy' }, Attributes: { alias: 'Lesbarer Name' } });
  assert.equal(mapped.alias, 'Lesbarer Name');
});

test('erfolgreiche Zustandsprüfung liest nach set erneut aus FHEM', async () => {
  const requests = [];
  const answers = [response(''), response(json('on off', 'off')), response(''), response(json('on off', 'on'))];
  globalThis.fetch = async (url, options) => { requests.push({ url, options }); return answers.shift(); };
  const actual = await new FhemSwitchClient(config).switchDevice(device, 'on');
  assert.equal(actual.readings.find((reading) => reading.name === 'state').value, 'on');
  assert.deepEqual(requests.map(({ options }) => options.method), ['GET', 'GET', 'POST', 'GET']);
  assert.equal(new URL(requests[3].url).searchParams.get('cmd'), 'jsonlist2 Steckdose_1');
  assert.equal(new URLSearchParams(requests[2].options.body).get('cmd'), 'set Steckdose_1 on');
  assert.equal(new URLSearchParams(requests[2].options.body).get('fwcsrf'), 'csrf_123');
});

test('hängende FHEM-Zustandsantwort endet nach 10 Sekunden ohne weiteren set-Befehl', { timeout: 13000 }, async () => {
  const methods = [];
  const answers = [response(''), response(json('on off', 'off')), response('')];
  globalThis.fetch = async (_url, options) => {
    methods.push(options.method);
    return answers.shift() ?? { ...response(''), text: () => new Promise(() => {}) };
  };
  await assert.rejects(() => new FhemSwitchClient(config).switchDevice(device, 'on'), /Zustand nicht bestätigt.*10 Sekunden/);
  assert.deepEqual(methods, ['GET', 'GET', 'POST', 'GET']);
});

test('Schaltbefehle zweier Server werden auch bei gleichzeitigem Ablauf nie vertauscht', async () => {
  const configA = { name: 'A', url: 'http://server-a:8083/fhem', username: '', password: '' };
  const configB = { name: 'B', url: 'http://server-b:8083/fhem', username: '', password: '' };
  const deviceA = { name: 'Lampe_A', possibleSets: 'on off', readings: [{ name: 'state', value: 'off' }] };
  const deviceB = { name: 'Lampe_B', possibleSets: 'on off', readings: [{ name: 'state', value: 'off' }] };
  const jsonFor = (name, state) => JSON.stringify({ totalResultsReturned: 1, Results: [{
    Name: name, PossibleSets: 'on off', Internals: { TYPE: 'dummy', STATE: state },
    Attributes: { setList: 'on off' }, Readings: { state: { Value: state } },
  }] });
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url);
    const host = parsed.host;
    const token = host === 'server-a:8083' ? 'csrf-a' : 'csrf-b';
    calls.push({ host, method: options.method, body: options.body });
    if (options.method === 'POST') {
      const params = new URLSearchParams(options.body);
      // A set command must only ever be sent to the host its own client was constructed for.
      assert.equal(params.get('fwcsrf'), token, `set-Befehl an ${host} verwendet den falschen CSRF-Token`);
      assert.ok(params.get('cmd').includes(host === 'server-a:8083' ? deviceA.name : deviceB.name));
      return response('');
    }
    if (parsed.searchParams.get('cmd')?.startsWith('jsonlist2')) {
      const name = host === 'server-a:8083' ? deviceA.name : deviceB.name;
      return response(jsonFor(name, 'on'), token);
    }
    return response('', token);
  };
  // Run both switch sequences interleaved (Promise.all) to simulate overlap.
  await Promise.all([
    new FhemSwitchClient(configA).switchDevice(deviceA, 'on'),
    new FhemSwitchClient(configB).switchDevice(deviceB, 'on'),
  ]);
  const postsA = calls.filter((call) => call.host === 'server-a:8083' && call.method === 'POST');
  const postsB = calls.filter((call) => call.host === 'server-b:8083' && call.method === 'POST');
  assert.equal(postsA.length, 1);
  assert.equal(postsB.length, 1);
  assert.ok(new URLSearchParams(postsA[0].body).get('cmd').includes('Lampe_A'));
  assert.ok(new URLSearchParams(postsB[0].body).get('cmd').includes('Lampe_B'));
  assert.ok(calls.every((call) => (call.host === 'server-a:8083') !== (call.host === 'server-b:8083')));
});

test('ein bereits gesendeter set-Befehl wird nach einem Abbruch nie automatisch wiederholt oder erneut gesendet', async () => {
  const controller = new AbortController();
  const methods = [];
  globalThis.fetch = async (_url, options) => {
    methods.push(options.method);
    if (options.method === 'POST') {
      // Simulate the UI aborting (e.g. because a server switch made
      // canControl false) right as FHEM accepts the set command.
      controller.abort();
      return response('');
    }
    return methods.filter((method) => method === 'GET').length === 1 ? response('') : response(json('on off', 'off'));
  };
  await assert.rejects(() => new FhemSwitchClient(config).switchDevice(device, 'on', controller.signal), /abgebrochen/i);
  assert.deepEqual(methods, ['GET', 'GET', 'POST'],
    'der set-Befehl wird genau einmal gesendet; nach dem Abbruch folgt keine automatische Zustandsbestaetigung oder Wiederholung');

  // Give any hidden timer-based retry a chance to fire; none should appear.
  await new Promise((resolve) => setTimeout(resolve, 100));
  assert.deepEqual(methods, ['GET', 'GET', 'POST'], 'auch zeitverzoegert wird kein automatischer erneuter set-Befehl gesendet');
});

test('ohne CSRF-Token oder on/off-Unterstützung wird kein Schaltbefehl gesendet', async () => {
  const requests = [];
  globalThis.fetch = async (_url, options) => { requests.push(options.method); return response('', null); };
  await assert.rejects(() => new FhemSwitchClient(config).switchDevice(device, 'on'), /CSRF-Token/);
  assert.deepEqual(requests, ['GET']);

  requests.length = 0;
  const answers = [response(''), response(json('state:on,off', 'off'))];
  globalThis.fetch = async (_url, options) => { requests.push(options.method); return answers.shift(); };
  await assert.rejects(() => new FhemSwitchClient(config).switchDevice(device, 'on'), /on\/off-Befehle/);
  assert.deepEqual(requests, ['GET', 'GET']);
});
