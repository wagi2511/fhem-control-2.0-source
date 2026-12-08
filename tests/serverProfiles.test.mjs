import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const {
  addServerProfile, findActiveProfile, parseLegacyServerConfig, parseServerStore,
  removeServerProfile, selectServerProfile, updateServerProfile,
} = await import('../src/services/serverProfiles.ts');

const fallback = { name: 'Zuhause', url: '', username: '', password: '' };

test('ohne gespeicherten Multi-Server-Stand wird die bisherige Einzelserver-Konfiguration unveraendert uebernommen', () => {
  const legacyRaw = JSON.stringify({ name: 'Zuhause', url: 'http://192.0.2.32:8083/fhem', username: 'user', password: 'geheim' });
  const legacy = parseLegacyServerConfig(legacyRaw);
  const store = parseServerStore(null, legacy, fallback);
  assert.equal(store.profiles.length, 1);
  const [profile] = store.profiles;
  assert.equal(profile.name, 'Zuhause');
  assert.equal(profile.url, 'http://192.0.2.32:8083/fhem');
  assert.equal(profile.username, 'user');
  assert.equal(profile.password, 'geheim');
  assert.ok(profile.id);
  assert.equal(store.activeId, profile.id);
});

test('ohne gespeicherte Konfiguration ist kein privater Standardserver vorbelegt', () => {
  const store = parseServerStore(null, null, fallback);
  assert.equal(store.profiles.length, 1);
  assert.equal(store.profiles[0].url, '');
});

test('ungueltiges oder leeres Legacy-JSON wird nicht als Konfiguration uebernommen', () => {
  assert.equal(parseLegacyServerConfig(null), null);
  assert.equal(parseLegacyServerConfig('{nicht json'), null);
  assert.equal(parseLegacyServerConfig(JSON.stringify({ name: 'x' })), null);
});

test('ein bereits migrierter Multi-Server-Stand wird unveraendert gelesen, Legacy-Daten werden ignoriert', () => {
  const raw = JSON.stringify({
    profiles: [
      { id: 'srv_a', name: 'Zuhause', url: 'http://192.0.2.32:8083/fhem', username: '', password: '' },
      { id: 'srv_b', name: 'Buero', url: 'https://buero.example.org:8443/fhem', username: 'bob', password: 'geheim' },
    ],
    activeId: 'srv_b',
  });
  const store = parseServerStore(raw, { name: 'sollte-ignoriert-werden', url: 'http://anderer', username: '', password: '' }, fallback);
  assert.equal(store.profiles.length, 2);
  assert.equal(store.activeId, 'srv_b');
  assert.equal(findActiveProfile(store).name, 'Buero');
});

test('ein aktiver Server, der nicht mehr existiert, faellt deterministisch auf das erste Profil zurueck', () => {
  const raw = JSON.stringify({
    profiles: [{ id: 'srv_a', name: 'A', url: 'http://a', username: '', password: '' }],
    activeId: 'srv_unbekannt',
  });
  const store = parseServerStore(raw, null, fallback);
  assert.equal(store.activeId, 'srv_a');
});

test('Hinzufuegen, Bearbeiten und Loeschen von Serverprofilen', () => {
  let store = parseServerStore(null, null, fallback);
  const firstId = store.activeId;

  store = addServerProfile(store, { name: 'Zweitserver', url: 'https://zweit.example.org:8443/fhem', username: '', password: '' });
  assert.equal(store.profiles.length, 2);
  assert.equal(store.activeId, firstId, 'Hinzufuegen aendert den aktiven Server nicht');
  const secondId = store.profiles[1].id;
  assert.notEqual(secondId, firstId);

  store = updateServerProfile(store, secondId, { name: 'Zweitserver (umbenannt)', url: 'https://zweit.example.org:8443/fhem', username: 'u', password: 'p' });
  assert.equal(store.profiles.find((profile) => profile.id === secondId).name, 'Zweitserver (umbenannt)');
  assert.equal(store.profiles.find((profile) => profile.id === secondId).id, secondId, 'Bearbeiten behaelt die id bei');

  assert.throws(() => updateServerProfile(store, 'nicht-vorhanden', fallback), /nicht gefunden/);

  store = selectServerProfile(store, secondId);
  assert.equal(store.activeId, secondId);

  store = removeServerProfile(store, firstId);
  assert.equal(store.profiles.length, 1);
  assert.equal(store.activeId, secondId, 'Loeschen eines inaktiven Profils aendert den aktiven Server nicht');

  assert.throws(() => removeServerProfile(store, secondId), /mindestens ein Serverprofil/);
});

test('Loeschen des aktiven Servers waehlt automatisch ein verbleibendes Profil', () => {
  let store = parseServerStore(null, null, fallback);
  const firstId = store.activeId;
  store = addServerProfile(store, { name: 'Zweit', url: 'http://zweit', username: '', password: '' });
  const secondId = store.profiles[1].id;
  store = removeServerProfile(store, firstId);
  assert.equal(store.profiles.length, 1);
  assert.equal(store.activeId, secondId);
});

test('HTTP- und HTTPS-Profile bleiben unabhaengig voneinander erhalten', () => {
  let store = parseServerStore(null, null, fallback);
  store = addServerProfile(store, { name: 'HTTP-Server', url: 'http://http.example.invalid/fhem', username: '', password: '' });
  store = addServerProfile(store, { name: 'HTTPS-Server', url: 'https://sicher.example.org:8443/fhem', username: 'alice', password: 'geheim' });
  const httpProfile = store.profiles.find((profile) => profile.url.startsWith('http://'));
  const httpsProfile = store.profiles.find((profile) => profile.url.startsWith('https://'));
  assert.ok(httpProfile && httpsProfile);
  assert.equal(httpsProfile.username, 'alice');
  assert.equal(httpProfile.username, '');
});

test('Auswaehlen eines unbekannten Profils schlaegt fehl, ohne den Stand zu veraendern', () => {
  const store = parseServerStore(null, null, fallback);
  assert.throws(() => selectServerProfile(store, 'unbekannt'), /nicht gefunden/);
});
