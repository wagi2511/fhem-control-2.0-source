import { localDataStorage } from './localDataStorage';
import { parseThemeMode } from './themeMode';
import type { ThemeMode } from './themeMode';
import { THEME_MODE_KEY } from './storageKeys';


export async function loadThemeMode(): Promise<ThemeMode> {
  return parseThemeMode(await localDataStorage.getItemAsync(THEME_MODE_KEY));
}

export async function saveThemeMode(mode: ThemeMode): Promise<void> {
  await localDataStorage.setItemAsync(THEME_MODE_KEY, mode);
}
