import { favoriteKey, favoritesKey } from './favorites';
import type { Favorite } from './favorites';
import { normalizeFhemUrl } from './fhem';
import { SERVERS_KEY, THEME_MODE_KEY } from './storageKeys';
import type { ServerStore } from './serverProfiles';
import { plotHeightKey, plotHeightOptions, plotModeKey } from './svgSettings';
import type { ThemeMode } from './themeMode';
import type { PlotMode, ServerProfile } from '../types/fhem';

export const maxBackupBytes = 256 * 1024;
export function utf8Bytes(text: string): number {
  let count = 0;
  for (const character of text) {
    const point = character.codePointAt(0)!;
    count += point < 0x80 ? 1 : point < 0x800 ? 2 : point < 0x10000 ? 3 : 4;
  }
  return count;
}
export type BackupProfile = Pick<ServerProfile, 'id' | 'name' | 'url'>;
export type SettingsBackup = {
  format: 'fhem-control-settings'; version: 1;
  servers: { profiles: BackupProfile[]; activeId: string };
  favorites: Favorite[];
  appearance: { theme: ThemeMode };
  svg: { mode: PlotMode; height: number };
};

function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
function fields(value: Record<string, unknown>, names: string[]) {
  if (Object.keys(value).some((key) => !names.includes(key)) || names.some((key) => !(key in value))) throw new Error('Die Sicherungsdatei enthält ungültige Felder.');
}
function nonempty(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0 && value.length <= 512;
}

export function makeSettingsBackup(store: ServerStore, favorites: Favorite[], theme: ThemeMode, mode: PlotMode, height: number): SettingsBackup {
  // Construct a strict allowlist; never serialize a ServerProfile (which holds
  // the password) or any connection/client object directly.
  const backup: SettingsBackup = {
    format: 'fhem-control-settings', version: 1,
    servers: { profiles: store.profiles.map(({ id, name, url }) => ({ id, name, url })), activeId: store.activeId },
    favorites: favorites.map(({ serverId, roomName, kind, deviceName, label }) => ({ serverId, roomName, kind, deviceName, label })),
    appearance: { theme }, svg: { mode, height },
  };
  return parseSettingsBackup(JSON.stringify(backup));
}

export function parseSettingsBackup(text: string): SettingsBackup {
  if (utf8Bytes(text) > maxBackupBytes) throw new Error('Die Sicherungsdatei ist zu groß (maximal 256 KB).');
  let value: unknown;
  try { value = JSON.parse(text); } catch { throw new Error('Die Datei enthält kein gültiges JSON.'); }
  if (!record(value) || value.format !== 'fhem-control-settings') throw new Error('Dies ist keine FHEM-Control-Sicherung.');
  if (value.version !== 1) throw new Error('Diese Sicherungsversion wird nicht unterstützt.');
  fields(value, ['format', 'version', 'servers', 'favorites', 'appearance', 'svg']);
  if (!record(value.servers) || !record(value.appearance) || !record(value.svg) || !Array.isArray(value.favorites)) throw new Error('Die Sicherung ist unvollständig.');
  fields(value.servers, ['profiles', 'activeId']);
  fields(value.appearance, ['theme']);
  fields(value.svg, ['mode', 'height']);
  if (!Array.isArray(value.servers.profiles) || !value.servers.profiles.length || !nonempty(value.servers.activeId) ||
    typeof value.appearance.theme !== 'string' || !['light', 'dark', 'automatic'].includes(value.appearance.theme) ||
    typeof value.svg.mode !== 'string' || !['original', 'modern'].includes(value.svg.mode) ||
    !plotHeightOptions.includes(value.svg.height as number)) throw new Error('Die Sicherung enthält ungültige Einstellungen.');
  const ids = new Set<string>();
  const endpoints = new Set<string>();
  for (const profile of value.servers.profiles) {
    if (!record(profile)) throw new Error('Ungültiges Serverprofil.');
    fields(profile, ['id', 'name', 'url']);
    if (!nonempty(profile.id) || !nonempty(profile.name) || !nonempty(profile.url)) throw new Error('Ungültiges Serverprofil.');
    let url: string;
    try { url = normalizeFhemUrl(profile.url); } catch { throw new Error('Ungültige Serveradresse in der Sicherung.'); }
    const endpoint = url.toLowerCase();
    if (ids.has(profile.id) || endpoints.has(endpoint)) throw new Error('Doppelte Serverprofile in der Sicherung.');
    ids.add(profile.id);
    endpoints.add(endpoint);
  }
  if (!ids.has(value.servers.activeId)) throw new Error('Das aktive Serverprofil fehlt.');
  const seen = new Set<string>();
  for (const item of value.favorites) {
    if (!record(item)) throw new Error('Ungültiger Favorit.');
    fields(item, ['serverId', 'roomName', 'kind', 'deviceName', 'label']);
    if (!nonempty(item.serverId) || !ids.has(item.serverId) || !nonempty(item.roomName) ||
      typeof item.kind !== 'string' || !['svg', 'switch'].includes(item.kind) || !nonempty(item.deviceName) ||
      typeof item.label !== 'string' || item.label.length > 512) throw new Error('Favoriten und Serverprofile passen nicht zusammen.');
    const key = favoriteKey(item as Favorite);
    if (seen.has(key)) throw new Error('Doppelter Favorit in der Sicherung.');
    seen.add(key);
  }
  return value as SettingsBackup;
}

export function backupServerStore(backup: SettingsBackup): ServerStore {
  return { profiles: backup.servers.profiles.map((profile) => ({ ...profile, username: '', password: '' })), activeId: backup.servers.activeId };
}

type Storage = { getItemAsync(key: string): Promise<string | null>; setItemAsync(key: string, value: string): Promise<void>; deleteItemAsync(key: string): Promise<void> };
const keys = [favoritesKey, THEME_MODE_KEY, plotModeKey, plotHeightKey, SERVERS_KEY];

export async function restoreSettingsBackup(storage: Storage, backup: SettingsBackup): Promise<void> {
  // Revalidate at the write boundary, even if callers hold a stale preview.
  const safe = parseSettingsBackup(JSON.stringify(backup));
  const previous = await Promise.all(keys.map((key) => storage.getItemAsync(key)));
  const values = [JSON.stringify(safe.favorites), safe.appearance.theme, safe.svg.mode, String(safe.svg.height), JSON.stringify(backupServerStore(safe))];
  const attempted: number[] = [];
  try {
    for (let index = 0; index < keys.length; index++) {
      attempted.push(index);
      await storage.setItemAsync(keys[index], values[index]);
    }
  } catch {
    let rollbackFailed = false;
    for (const index of attempted.reverse()) {
      try {
        if (previous[index] === null) await storage.deleteItemAsync(keys[index]);
        else await storage.setItemAsync(keys[index], previous[index]!);
      } catch { rollbackFailed = true; }
    }
    throw new Error(rollbackFailed
      ? 'Wiederherstellung fehlgeschlagen. Der vorige Stand konnte nicht vollständig zurückgesetzt werden; bitte die Einstellungen prüfen.'
      : 'Wiederherstellung fehlgeschlagen. Die bisherigen Einstellungen wurden beibehalten.');
  }
}
