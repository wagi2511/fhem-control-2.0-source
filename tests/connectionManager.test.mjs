import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { ConnectionManager } = await import('../src/services/connectionManager.ts');

const configA = { name: 'A', url: 'http://server-a:8083/fhem', username: '', password: '' };
const configB = { name: 'B', url: 'http://server-b:8083/fhem', username: '', password: '' };
const list = (items) => JSON.stringify({ Results: items, totalResultsReturned: items.length });
const device = (room, name) => ({ Name: name, Internals: { TYPE: 'dummy' }, Attributes: { room } });

function deferred() {
  let resolve;
  const promise = new Promise((res) => { resolve = res; });
  return { promise, resolve };
}

function recordingCallbacks(events) {
  return {
    onConnecting: () => events.push('connecting'),
    onLoading: () => events.push('loading'),
    onSuccess: (rooms) => events.push(`success:${rooms.map((room) => room.name).join(',')}`),
    onFailure: (message) => events.push(`failure:${message}`),
  };
}

test('Serverwechsel bricht die laufende Anfrage des alten Servers ab und verwirft ihre verspaetete Antwort', async () => {
  const slowJson = deferred();
  let aAborted = false;
  const calls = [];
  globalThis.fetch = async (url, options) => {
    const parsed = new URL(url);
    calls.push({ host: parsed.host, cmd: parsed.searchParams.get('cmd'), fwcsrf: parsed.searchParams.get('fwcsrf') });
    if (parsed.host === 'server-a:8083') {
      if (parsed.searchParams.get('cmd') === 'jsonlist2') {
        options.signal.addEventListener('abort', () => { aAborted = true; });
        await slowJson.promise;
        if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
        return new Response(list([device('Wohnzimmer', 'A_1')]), { headers: { 'X-FHEM-csrfToken': 'csrf-a' } });
      }
      return new Response('', { headers: { 'X-FHEM-csrfToken': 'csrf-a' } });
    }
    if (parsed.searchParams.get('cmd') === 'jsonlist2') return new Response(list([device('Kueche', 'B_1')]), { headers: { 'X-FHEM-csrfToken': 'csrf-b' } });
    return new Response('', { headers: { 'X-FHEM-csrfToken': 'csrf-b' } });
  };

  const manager = new ConnectionManager();
  const eventsA = [];
  const attemptA = manager.connect(configA, recordingCallbacks(eventsA));
  // Let server A's CSRF request resolve and its (deliberately slow) jsonlist2 request start.
  await new Promise((resolve) => setTimeout(resolve, 10));

  const eventsB = [];
  await manager.connect(configB, recordingCallbacks(eventsB));
  assert.deepEqual(eventsB, ['connecting', 'loading', 'success:Kueche']);
  assert.ok(aAborted, 'die laufende Anfrage des vorherigen Servers haette abgebrochen werden muessen');

  // Server A's slow response arrives only after the switch; it must still be discarded.
  slowJson.resolve();
  await attemptA;
  assert.ok(!eventsA.some((event) => event.startsWith('success') || event.startsWith('failure')),
    'eine verspaetete Antwort des alten Servers darf keinen Zustand mehr setzen');

  const jsonCallsA = calls.filter((call) => call.host === 'server-a:8083' && call.cmd === 'jsonlist2');
  assert.equal(jsonCallsA.length, 1, 'kein automatischer erneuter Versuch fuer den alten Server');

  const jsonCallB = calls.find((call) => call.host === 'server-b:8083' && call.cmd === 'jsonlist2');
  assert.equal(jsonCallB.fwcsrf, 'csrf-b', 'der CSRF-Token des neuen Servers gehoert ausschliesslich zu diesem Server');
});

test('CSRF-Token zweier Server werden nie vermischt, auch bei zeitlich ueberlappenden Verbindungen', async () => {
  globalThis.fetch = async (url) => {
    const parsed = new URL(url);
    const token = parsed.host.includes('server-a') ? 'csrf-a' : 'csrf-b';
    if (parsed.searchParams.get('cmd') === 'jsonlist2') {
      assert.equal(parsed.searchParams.get('fwcsrf'), token);
      return new Response(list([device('Raum', 'X')]), { headers: { 'X-FHEM-csrfToken': token } });
    }
    return new Response('', { headers: { 'X-FHEM-csrfToken': token } });
  };
  const managerA = new ConnectionManager();
  const managerB = new ConnectionManager();
  const eventsA = []; const eventsB = [];
  await Promise.all([
    managerA.connect(configA, recordingCallbacks(eventsA)),
    managerB.connect(configB, recordingCallbacks(eventsB)),
  ]);
  assert.deepEqual(eventsA, ['connecting', 'loading', 'success:Raum']);
  assert.deepEqual(eventsB, ['connecting', 'loading', 'success:Raum']);
});

test('dispose() bricht eine laufende Anfrage ab, ohne dass danach noch ein Ergebnis gemeldet wird', async () => {
  const slow = deferred();
  globalThis.fetch = async (url, options) => {
    if (new URL(url).searchParams.get('cmd') === 'jsonlist2') {
      await slow.promise;
      if (options.signal.aborted) throw new DOMException('Aborted', 'AbortError');
      return new Response(list([]), { headers: { 'X-FHEM-csrfToken': 'csrf' } });
    }
    return new Response('', { headers: { 'X-FHEM-csrfToken': 'csrf' } });
  };
  const manager = new ConnectionManager();
  const events = [];
  const attempt = manager.connect(configA, recordingCallbacks(events));
  await new Promise((resolve) => setTimeout(resolve, 10));
  manager.dispose();
  slow.resolve();
  await attempt;
  assert.deepEqual(events, ['connecting', 'loading']);
});
