import { defaultServerConfig, LEGACY_SERVER_CONFIG_KEY } from './config';
import { localDataStorage } from './localDataStorage';
import { parseLegacyServerConfig, parseServerStore } from './serverProfiles';
import type { ServerStore } from './serverProfiles';
import { SERVERS_KEY } from './storageKeys';


export async function loadServerStore(): Promise<ServerStore> {
  const [raw, legacyRaw] = await Promise.all([
    localDataStorage.getItemAsync(SERVERS_KEY),
    localDataStorage.getItemAsync(LEGACY_SERVER_CONFIG_KEY),
  ]);
  const store = parseServerStore(raw, parseLegacyServerConfig(legacyRaw), defaultServerConfig);
  // Do not recreate a default Keychain entry during the deletion lock.
  if (!raw && !localDataStorage.isLocked) await saveServerStore(store);
  return store;
}

export async function saveServerStore(store: ServerStore): Promise<void> {
  await localDataStorage.setItemAsync(SERVERS_KEY, JSON.stringify(store));
}
