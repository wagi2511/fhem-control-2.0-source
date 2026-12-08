import { isSwitchDevice } from './switchDevices';
import type { Device, Room, SvgGraphic } from '../types/fhem';

export type Favorite = {
  serverId: string;
  roomName: string;
  kind: 'svg' | 'switch';
  deviceName: string;
  label: string;
};

export function favoriteKey(item: Pick<Favorite, 'serverId' | 'roomName' | 'kind' | 'deviceName'>): string {
  return JSON.stringify([item.serverId, item.roomName, item.kind, item.deviceName]);
}

export function parseFavorites(raw: string | null): Favorite[] {
  if (!raw) return [];
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const seen = new Set<string>();
    return data.filter((value): value is Favorite => {
      if (!value || typeof value !== 'object' ||
        typeof value.serverId !== 'string' || !value.serverId ||
        typeof value.roomName !== 'string' || !value.roomName ||
        !['svg', 'switch'].includes(value.kind) ||
        typeof value.deviceName !== 'string' || !value.deviceName ||
        typeof value.label !== 'string') return false;
      const key = favoriteKey(value);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } catch { return []; }
}

export const favoritesKey = 'fhem.favorites.v1';
type FavoriteStorage = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
};

export async function readFavorites(storage: FavoriteStorage): Promise<Favorite[]> {
  return parseFavorites(await storage.getItemAsync(favoritesKey));
}

export async function writeFavorites(storage: FavoriteStorage, items: Favorite[]): Promise<void> {
  await storage.setItemAsync(favoritesKey, JSON.stringify(items));
}

export function toggleFavorite(items: Favorite[], target: Favorite): Favorite[] {
  const key = favoriteKey(target);
  return items.some((item) => favoriteKey(item) === key)
    ? items.filter((item) => favoriteKey(item) !== key) : [...items, target];
}

export function favoritesForServer(items: Favorite[], serverId: string): Favorite[] {
  return items.filter((item) => item.serverId === serverId);
}

export function moveFavorite(items: Favorite[], target: Favorite, direction: -1 | 1): Favorite[] {
  const indexes = items.flatMap((item, index) => item.serverId === target.serverId ? [index] : []);
  const at = indexes.findIndex((index) => favoriteKey(items[index]) === favoriteKey(target));
  if (at < 0 || at + direction < 0 || at + direction >= indexes.length) return items;
  const next = [...items];
  [next[indexes[at]], next[indexes[at + direction]]] = [next[indexes[at + direction]], next[indexes[at]]];
  return next;
}

export function resolveFavorite(item: Favorite, activeServerId: string, rooms: Room[]): { room: Room; device: Device } | null {
  if (item.serverId !== activeServerId) return null;
  const room = rooms.find((entry) => entry.name === item.roomName);
  const device = room?.devices.find((entry) => entry.name === item.deviceName);
  if (!room || !device || (item.kind === 'svg' ? device.type !== 'SVG' : !isSwitchDevice(device))) return null;
  return { room, device };
}

export function canOpenFavoriteSvg(graphic: SvgGraphic | undefined, error: string | undefined): boolean {
  return !!graphic && !error;
}
