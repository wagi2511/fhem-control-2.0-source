import { LEGACY_SERVER_CONFIG_KEY } from './configKeys';
import { favoritesKey } from './favorites';
import { DEMO_CHOICE_KEY, SERVERS_KEY, THEME_MODE_KEY } from './storageKeys';
import { plotHeightKey, plotModeKey } from './svgSettings';

export const localDataKeys = [
  SERVERS_KEY, LEGACY_SERVER_CONFIG_KEY, favoritesKey, THEME_MODE_KEY, plotModeKey, plotHeightKey, DEMO_CHOICE_KEY,
] as const;

export function confirmLocalDataDeletion(confirmed: boolean, deleteAll: () => Promise<void>): Promise<void> {
  return confirmed ? deleteAll() : Promise.resolve();
}

export type LocalDataStorage = {
  getItemAsync(key: string): Promise<string | null>;
  setItemAsync(key: string, value: string): Promise<void>;
  deleteItemAsync(key: string): Promise<void>;
};

// A one-way barrier: no write issued before or after confirmation may restore
// Keychain entries in this process. A fresh launch can create new, empty data.
export class LocalDataController {
  private locked = false;
  private writes: Promise<void> = Promise.resolve();
  private clearing: Promise<string[]> | null = null;

  constructor(private readonly storage: LocalDataStorage) {}

  get isLocked(): boolean { return this.locked; }

  async getItemAsync(key: string): Promise<string | null> {
    if (this.locked) return null;
    const value = await this.storage.getItemAsync(key);
    return this.locked ? null : value;
  }

  private enqueueWrite(operation: () => Promise<void>): Promise<void> {
    if (this.locked) return Promise.reject(new Error('Local data deletion is in progress; restart the app before saving.'));
    const task = this.writes.catch(() => {}).then(() => {
      if (this.locked) throw new Error('Local data deletion is in progress; restart the app before saving.');
      return operation();
    });
    this.writes = task.catch(() => {});
    return task;
  }

  setItemAsync(key: string, value: string): Promise<void> {
    return this.enqueueWrite(() => this.storage.setItemAsync(key, value));
  }

  deleteItemAsync(key: string): Promise<void> {
    return this.enqueueWrite(() => this.storage.deleteItemAsync(key));
  }

  async deleteAll(): Promise<string[]> {
    if (this.clearing) return this.clearing;
    this.locked = true; // Synchronous: deny late writes before the first await.
    const clearing = (async () => {
      await this.writes;
      const failed: string[] = [];
      for (const key of localDataKeys) {
        try {
          await this.storage.deleteItemAsync(key);
        } catch {
          failed.push(key);
        }
      }
      return failed;
    })();
    this.clearing = clearing;
    try { return await clearing; } finally { this.clearing = null; }
  }
}
