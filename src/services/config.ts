import { LEGACY_SERVER_CONFIG_KEY } from './configKeys';
import { localDataStorage } from './localDataStorage';
import type { PlotMode, ServerConfig } from '../types/fhem';
import { loadSvgHeight, loadSvgMode, saveSvgHeight, saveSvgMode } from './svgSettings';

export { LEGACY_SERVER_CONFIG_KEY } from './configKeys';

// New installations must configure their own server; stored profiles stay intact.
export const defaultServerConfig: ServerConfig = {
  name: 'Zuhause', url: '', username: '', password: '',
};

export async function loadServerConfig(): Promise<ServerConfig> {
  const stored = await localDataStorage.getItemAsync(LEGACY_SERVER_CONFIG_KEY);
  if (!stored) return { ...defaultServerConfig };
  try {
    const value: unknown = JSON.parse(stored);
    if (typeof value === 'object' && value !== null &&
      'name' in value && typeof value.name === 'string' &&
      'url' in value && typeof value.url === 'string' &&
      'username' in value && typeof value.username === 'string' &&
      'password' in value && typeof value.password === 'string') return value as ServerConfig;
  } catch {
    // Old/invalid local data is not used for requests.
  }
  throw new Error('Gespeicherte Serverkonfiguration ist ungültig.');
}

export async function saveServerConfig(config: ServerConfig): Promise<void> {
  await localDataStorage.setItemAsync(LEGACY_SERVER_CONFIG_KEY, JSON.stringify(config));
}

export async function loadPlotMode(): Promise<PlotMode> {
  return loadSvgMode(localDataStorage);
}

export async function savePlotMode(mode: PlotMode): Promise<void> {
  await saveSvgMode(localDataStorage, mode);
}

export async function loadPlotHeight(): Promise<number> {
  return loadSvgHeight(localDataStorage);
}

export async function savePlotHeight(height: number): Promise<void> {
  await saveSvgHeight(localDataStorage, height);
}
