import type { PlotMode } from '../types/fhem';

export const defaultPlotHeight = 600;
export const plotHeightOptions = Array.from({ length: 17 }, (_, index) => 200 + index * 50);
export const plotModeKey = 'fhem.plot.mode.v1'; // Existing key; keep saved Original/Modern choice.
export const plotHeightKey = 'fhem.plot.height.v1';

type SettingsStorage = {
  getItemAsync: (key: string) => Promise<string | null>;
  setItemAsync: (key: string, value: string) => Promise<void>;
};

export async function loadSvgMode(storage: SettingsStorage): Promise<PlotMode> {
  return (await storage.getItemAsync(plotModeKey)) === 'modern' ? 'modern' : 'original';
}

export async function saveSvgMode(storage: SettingsStorage, mode: PlotMode): Promise<void> {
  await storage.setItemAsync(plotModeKey, mode);
}

export async function loadSvgHeight(storage: SettingsStorage): Promise<number> {
  return parsePlotHeight(await storage.getItemAsync(plotHeightKey));
}

export async function saveSvgHeight(storage: SettingsStorage, height: number): Promise<void> {
  if (parsePlotHeight(height) !== height) throw new Error('Ungültige Diagrammhöhe.');
  await storage.setItemAsync(plotHeightKey, String(height));
}

export function parsePlotHeight(value: unknown): number {
  const height = typeof value === 'string' && value.trim() !== '' ? Number(value) : value;
  return typeof height === 'number' && Number.isInteger(height) && height >= 200 && height <= 1000 && height % 50 === 0
    ? height : defaultPlotHeight;
}

export function resolveRoomPlotMode(globalMode: PlotMode, override: { globalMode: PlotMode; mode: PlotMode; serverId: string } | null, serverId: string): PlotMode {
  return override?.globalMode === globalMode && override.serverId === serverId ? override.mode : globalMode;
}
