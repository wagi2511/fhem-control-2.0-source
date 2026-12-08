import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { canOpenFavoriteSvg, favoriteKey, favoritesForServer, moveFavorite, parseFavorites,
  readFavorites, resolveFavorite, toggleFavorite, writeFavorites } = await import('../src/services/favorites.ts');

const svg = { serverId: 'A', roomName: 'Solar', kind: 'svg', deviceName: 'SVG_1', label: 'Solarertrag' };
const device = { serverId: 'A', roomName: 'Solar', kind: 'switch', deviceName: 'Lampe', label: 'Licht' };
const other = { ...device, serverId: 'B' };
const room = { id: 'live:Solar', name: 'Solar', icon: 'system', devices: [
  { name: 'SVG_1', type: 'SVG', readings: [] },
  { name: 'Lampe', possibleSets: 'on off', setList: 'on off', readings: [{ name: 'state', value: 'off' }] },
] };

test('Favoriten speichern und wiederherstellen, ungültige und doppelte Einträge ignorieren', () => {
  const items = [svg, device, svg, { ...device, serverId: '' }, { ...device, kind: 'other' }];
  assert.deepEqual(parseFavorites(JSON.stringify(items)), [svg, device]);
  assert.deepEqual(parseFavorites('{broken'), []);
  assert.deepEqual(parseFavorites(JSON.stringify([svg, other])), [svg, other]);
  assert.notEqual(favoriteKey(device), favoriteKey(other));
});

test('Favoriten werden über denselben Speicher-Schlüssel wiederhergestellt', async () => {
  const saved = new Map();
  const store = {
    getItemAsync: async (key) => saved.get(key) ?? null,
    setItemAsync: async (key, value) => { saved.set(key, value); },
  };
  await writeFavorites(store, [svg, device, other]);
  assert.deepEqual(await readFavorites(store), [svg, device, other]);
  await writeFavorites(store, moveFavorite(await readFavorites(store), device, -1));
  assert.deepEqual(await readFavorites(store), [device, svg, other]);
  assert.equal(saved.size, 1);
});

test('Hinzufügen, Entfernen und Sortieren sind serverbezogen', () => {
  let items = [svg, other];
  items = toggleFavorite(items, device);
  assert.deepEqual(favoritesForServer(items, 'A'), [svg, device]);
  assert.deepEqual(favoritesForServer(items, 'B'), [other]);
  items = moveFavorite(items, device, -1);
  assert.deepEqual(favoritesForServer(items, 'A'), [device, svg]);
  assert.deepEqual(favoritesForServer(items, 'B'), [other]);
  items = toggleFavorite(items, svg);
  assert.deepEqual(favoritesForServer(items, 'A'), [device]);
});

test('Vollbild nur für geladene SVGs; Zuordnung bei Serverwechsel und fehlenden Geräten sicher', () => {
  assert.equal(canOpenFavoriteSvg(undefined, undefined), false);
  assert.equal(canOpenFavoriteSvg({ xml: '<svg/>', width: 800, height: 600 }, undefined), true);
  assert.equal(canOpenFavoriteSvg({ xml: '<svg/>', width: 800, height: 600 }, 'Fehler'), false);
  assert.equal(resolveFavorite(svg, 'B', [room]), null);
  assert.equal(resolveFavorite(device, 'B', [room]), null);
  assert.equal(resolveFavorite(device, 'A', [room])?.device.name, 'Lampe');
  assert.equal(resolveFavorite(svg, 'A', [room])?.device.name, 'SVG_1');
  assert.equal(resolveFavorite({ ...device, deviceName: 'Entfernt' }, 'A', [room]), null);
  assert.equal(resolveFavorite({ ...svg, deviceName: 'Entfernt' }, 'A', [room]), null);
});
