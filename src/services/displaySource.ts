import { ReadOnlyFhemClient } from './fhem';
import { FhemSwitchClient } from './fhemSwitch';
import type { DisplaySource } from './demoSource';
import type { Device, Room, ServerConfig, SvgPlot } from '../types/fhem';

// Keep the existing production clients and request paths unchanged.
export function liveDisplaySource(config: ServerConfig): DisplaySource {
  return {
    getSvgPlots: (room: Room, signal?: AbortSignal) =>
      new ReadOnlyFhemClient(config).getSvgPlots(room, signal),
    getSvgGraphic: (plot: SvgPlot, signal?: AbortSignal, height?: number, offset?: number) =>
      new ReadOnlyFhemClient(config).getSvgGraphic(plot, signal, height, offset),
    refreshDevice: (device: Device, signal?: AbortSignal) =>
      new FhemSwitchClient(config).refreshDevice(device, signal),
    switchDevice: (device: Device, target: 'on' | 'off', signal?: AbortSignal) =>
      new FhemSwitchClient(config).switchDevice(device, target, signal),
  };
}
