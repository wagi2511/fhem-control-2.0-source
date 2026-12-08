import { localDataStorage } from './localDataStorage';
import { readFavorites, writeFavorites } from './favorites';
import type { Favorite } from './favorites';

export async function loadFavorites(): Promise<Favorite[]> {
  return readFavorites(localDataStorage);
}

export async function saveFavorites(items: Favorite[]): Promise<void> {
  await writeFavorites(localDataStorage, items);
}
