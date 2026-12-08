import type { ServerConfig, ServerProfile } from '../types/fhem';

export type ServerStore = { profiles: ServerProfile[]; activeId: string };

export function createServerId(): string {
  return `srv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isServerConfigShape(value: unknown): value is ServerConfig {
  return isRecord(value) &&
    typeof value.name === 'string' && typeof value.url === 'string' &&
    typeof value.username === 'string' && typeof value.password === 'string';
}

function isServerProfile(value: unknown): value is ServerProfile {
  return isServerConfigShape(value) && typeof (value as Record<string, unknown>).id === 'string' &&
    (value as ServerProfile).id.length > 0;
}

// Reads the single-server configuration saved by versions before multi-server
// support. Returns null for missing or unreadable data; nothing is deleted.
export function parseLegacyServerConfig(raw: string | null): ServerConfig | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    return isServerConfigShape(value) ? value : null;
  } catch {
    return null;
  }
}

// Builds a valid multi-server store from the raw persisted JSON. Falls back,
// in order, to: the previously saved single-server configuration (carried
// over unchanged into one profile) and finally to `fallback`. Never discards
// a readable legacy configuration, and never returns zero profiles.
export function parseServerStore(raw: string | null, legacy: ServerConfig | null, fallback: ServerConfig): ServerStore {
  if (raw) {
    try {
      const value: unknown = JSON.parse(raw);
      if (isRecord(value) && Array.isArray(value.profiles)) {
        const profiles = value.profiles.filter(isServerProfile);
        if (profiles.length > 0) {
          const activeId = typeof value.activeId === 'string' ? value.activeId : '';
          return { profiles, activeId: profiles.some((profile) => profile.id === activeId) ? activeId : profiles[0].id };
        }
      }
    } catch {
      // Falls through to migration/default below.
    }
  }
  const initial: ServerProfile = { ...(legacy ?? fallback), id: createServerId() };
  return { profiles: [initial], activeId: initial.id };
}

export function findActiveProfile(store: ServerStore): ServerProfile {
  return store.profiles.find((profile) => profile.id === store.activeId) ?? store.profiles[0];
}

export function addServerProfile(store: ServerStore, config: ServerConfig): ServerStore {
  const profile: ServerProfile = { ...config, id: createServerId() };
  return { profiles: [...store.profiles, profile], activeId: store.activeId };
}

export function updateServerProfile(store: ServerStore, id: string, config: ServerConfig): ServerStore {
  if (!store.profiles.some((profile) => profile.id === id)) throw new Error('Serverprofil wurde nicht gefunden.');
  return { ...store, profiles: store.profiles.map((profile) => (profile.id === id ? { ...config, id } : profile)) };
}

// At least one profile must always remain so the app never loses its only
// known server connection.
export function removeServerProfile(store: ServerStore, id: string): ServerStore {
  if (store.profiles.length <= 1) throw new Error('Es muss mindestens ein Serverprofil erhalten bleiben.');
  if (!store.profiles.some((profile) => profile.id === id)) throw new Error('Serverprofil wurde nicht gefunden.');
  const profiles = store.profiles.filter((profile) => profile.id !== id);
  return { profiles, activeId: store.activeId === id ? profiles[0].id : store.activeId };
}

export function selectServerProfile(store: ServerStore, id: string): ServerStore {
  if (!store.profiles.some((profile) => profile.id === id)) throw new Error('Serverprofil wurde nicht gefunden.');
  return { ...store, activeId: id };
}
