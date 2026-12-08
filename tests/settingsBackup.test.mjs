import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { makeSettingsBackup, parseSettingsBackup, backupServerStore, restoreSettingsBackup, maxBackupBytes } = await import('../src/services/settingsBackup.ts');
const { parseLegacyServerConfig, parseServerStore } = await import('../src/services/serverProfiles.ts');
const server = (id, name, password) => ({ id, name, url: `https://${id}.example.org/fhem`, username: 'admin', password });
const profiles = [server('one', 'Zuhause', 'secret-one'), server('two', 'Garten', 'secret-two')];
const favorites = [
  { serverId: 'two', roomName: 'Garten', deviceName: 'SVG', kind: 'svg', label: 'Diagramm' },
  { serverId: 'one', roomName: 'Wohnzimmer', deviceName: 'Lampe', kind: 'switch', label: 'Lampe' },
  { serverId: 'two', roomName: 'Garten', deviceName: 'Licht', kind: 'switch', label: 'Licht' },
];
const backup = () => makeSettingsBackup({ profiles, activeId: 'two' }, favorites, 'dark', 'modern', 350);
function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  let failOn = 0;
  let writes = 0;
  return {
    values,
    failAt(number) { failOn = number; writes = 0; },
    async getItemAsync(key) { return values.get(key) ?? null; },
    async setItemAsync(key, value) { if (++writes === failOn) throw new Error('private storage error'); values.set(key, value); },
    async deleteItemAsync(key) { values.delete(key); },
  };
}

test('Export und Import mehrerer Server, aktiver Server, Favoritenreihenfolge und SVG/Design-Einstellungen', async () => {
  const document = backup();
  const text = JSON.stringify(document);
  assert.equal(document.version, 1);
  assert.equal(text.includes('secret-one'), false);
  assert.equal(text.includes('secret-two'), false);
  assert.equal(text.includes('password'), false);
  assert.equal(text.includes('admin'), false);
  assert.equal(text.includes('username'), false);
  assert.deepEqual(document.favorites, favorites);
  const parsed = parseSettingsBackup(text);
  assert.equal(parsed.servers.activeId, 'two');
  assert.deepEqual(parsed.appearance, { theme: 'dark' });
  assert.deepEqual(parsed.svg, { mode: 'modern', height: 350 });
  assert.deepEqual(backupServerStore(parsed).profiles.map((item) => item.password), ['', '']);
  assert.deepEqual(backupServerStore(parsed).profiles.map((item) => item.username), ['', '']);
  const storage = memoryStorage();
  await restoreSettingsBackup(storage, parsed);
  assert.equal(JSON.parse(storage.values.get('fhem.servers.v1')).activeId, 'two');
  assert.deepEqual(JSON.parse(storage.values.get('fhem.favorites.v1')), favorites);
  assert.equal(storage.values.get('fhem.theme.mode.v1'), 'dark');
  assert.equal(storage.values.get('fhem.plot.mode.v1'), 'modern');
  assert.equal(storage.values.get('fhem.plot.height.v1'), '350');
  assert.equal([...storage.values.values()].join(' ').includes('secret'), false);
});

test('ältere Einzelserver-Konfiguration wird vor dem Export als Profil migriert, nie mit Passwort exportiert', () => {
  const legacy = { name: 'Alt', url: 'https://legacy.example.org/fhem', username: 'user', password: 'legacy-secret' };
  const store = parseServerStore(null, parseLegacyServerConfig(JSON.stringify(legacy)), legacy);
  const document = makeSettingsBackup(store, [], 'automatic', 'original', 200);
  assert.equal(document.servers.profiles.length, 1);
  assert.equal(document.servers.profiles[0].name, 'Alt');
  assert.equal(JSON.stringify(document).includes('legacy-secret'), false);
  assert.equal(JSON.stringify(document).includes('username'), false);
  assert.deepEqual(backupServerStore(document).profiles.map((profile) => profile.password), ['']);
});

test('ungültige Dateien, zukünftige Versionen, doppelte Profile und unbekannte Felder werden abgelehnt', () => {
  assert.throws(() => parseSettingsBackup('{bad'), /JSON/);
  assert.throws(() => parseSettingsBackup('{}'), /keine FHEM/);
  const document = backup();
  const invalid = (patch) => parseSettingsBackup(JSON.stringify({ ...document, ...patch }));
  assert.throws(() => invalid({ version: 2 }), /version/i);
  assert.throws(() => invalid({ servers: { ...document.servers, activeId: 'missing' } }), /aktive/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [document.servers.profiles[0], document.servers.profiles[0]] } }), /Doppelte/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [{ ...document.servers.profiles[0], id: 'new' }, document.servers.profiles[0]] } }), /Doppelte/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [{ ...document.servers.profiles[0], password: 'oops' }, document.servers.profiles[1]] } }), /ungültige Felder/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [{ ...document.servers.profiles[0], username: 'admin' }, document.servers.profiles[1]] } }), /ungültige Felder/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [{ ...document.servers.profiles[0], url: 'https://name:secret@example.org/fhem?fwcsrf=secret' }, document.servers.profiles[1]] } }), /Serveradresse/);
  assert.throws(() => invalid({ favorites: [{ ...favorites[0], serverId: 'missing' }] }), /Favoriten/);
  assert.throws(() => invalid({ favorites: [favorites[0], favorites[0]] }), /Doppelter/);
  assert.throws(() => invalid({ svg: { mode: 'original', height: -1 } }), /Einstellungen/);
  assert.throws(() => invalid({ appearance: { theme: ['dark'] } }), /Einstellungen/);
  assert.throws(() => invalid({ svg: { mode: ['modern'], height: 350 } }), /Einstellungen/);
  assert.throws(() => invalid({ favorites: [{ ...favorites[0], kind: ['svg'] }] }), /Favoriten/);
  assert.throws(() => invalid({ appearance: { theme: { toString: 'dark' } } }), /Einstellungen/);
  assert.throws(() => invalid({ svg: { mode: 'modern', height: '350' } }), /Einstellungen/);
  assert.throws(() => parseSettingsBackup(JSON.stringify(document).replace('"format":', '"__proto__":{"polluted":true},"format":')), /ungültige Felder/);
  assert.throws(() => invalid({ servers: { ...document.servers, profiles: [{ ...document.servers.profiles[0], url: 'https://one.example.org/fhem#fwcsrf=secret' }, document.servers.profiles[1]] } }), /Serveradresse/);
  assert.throws(() => parseSettingsBackup(' '.repeat(maxBackupBytes + 1)), /zu groß/);
  assert.throws(() => parseSettingsBackup(JSON.stringify({ ...document, appearance: { theme: 'hell', token: 'secret' } })), /ungültige Felder/);
});

test('abgebrochene Vorschau verändert keinen Speicher; bei Schreibfehler wird jeder Schlüssel wiederhergestellt', async () => {
  const old = {
    'fhem.servers.v1': JSON.stringify({ profiles, activeId: 'one' }),
    'fhem.favorites.v1': JSON.stringify([favorites[1]]),
    'fhem.theme.mode.v1': 'light',
    'fhem.plot.mode.v1': 'original',
    'fhem.plot.height.v1': '200',
  };
  const storage = memoryStorage(old);
  parseSettingsBackup(JSON.stringify(backup())); // preview only
  assert.deepEqual(Object.fromEntries(storage.values), old);
  for (let at = 1; at <= 5; at++) {
    storage.failAt(at);
    await assert.rejects(restoreSettingsBackup(storage, backup()), /bisherigen Einstellungen/);
    assert.deepEqual(Object.fromEntries(storage.values), old);
  }
});

test('Rollback löscht zuvor fehlende Schlüssel; unvollständige Rücknahme wird ohne Geheimnisse gemeldet', async () => {
  const storage = memoryStorage();
  storage.failAt(3);
  await assert.rejects(restoreSettingsBackup(storage, backup()), /bisherigen Einstellungen/);
  assert.equal(storage.values.size, 0);
  const failing = { ...storage, async deleteItemAsync() { throw new Error('secret backend'); } };
  failing.failAt(2);
  await assert.rejects(restoreSettingsBackup(failing, backup()), (error) => error.message.includes('nicht vollständig zurückgesetzt') && !error.message.includes('secret'));
});

test('bei fehlgeschlagener Vorab-Sicherung und erneut ungültiger Vorschau wird nichts geschrieben', async () => {
  let writes = 0;
  const unreadable = {
    async getItemAsync() { throw new Error('storage unavailable'); },
    async setItemAsync() { writes++; },
    async deleteItemAsync() { writes++; },
  };
  await assert.rejects(restoreSettingsBackup(unreadable, backup()), /storage unavailable/);
  assert.equal(writes, 0);
  const changed = { ...backup(), version: 3 };
  await assert.rejects(restoreSettingsBackup(unreadable, changed), /version/i);
  assert.equal(writes, 0);
  for (const modified of [{ ...backup(), appearance: { theme: ['dark'] } }, { ...backup(), favorites: [{ ...favorites[0], kind: ['svg'] }] }]) {
    await assert.rejects(restoreSettingsBackup(unreadable, modified), /Einstellungen|Favoriten/);
    assert.equal(writes, 0);
  }
});
