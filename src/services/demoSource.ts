import type { Favorite } from './favorites';
import { isSwitchDevice } from './switchDevices';
import type { Device, Room, SvgGraphic, SvgPlot, SvgPlotDiscovery } from '../types/fhem';

export const demoProfileId = 'demo:offline';
export const demoConfig = { id: demoProfileId, name: 'Demohaus', url: '', username: '', password: '' };

const englishNames: Record<string, string> = {
  Demohaus: 'Demo home',
  Heizung: 'Heating',
  Photovoltaik: 'Solar power',
  Energieverbrauch: 'Energy use',
  'Warmwasser & Wasserverbrauch': 'Hot water & water use',
  Raumtemperaturen: 'Room temperatures',
  Schalter: 'Switchable devices',
  'Heizkreis – Verlauf': 'Heating circuit – history',
  'PV-Leistung – Verlauf': 'Solar output – history',
  'Verbrauch – Verlauf': 'Energy use – history',
  'Wasserverbrauch – Verlauf': 'Water use – history',
  'Raumtemperaturen – Verlauf': 'Room temperatures – history',
  Heizung_Chart: 'Heating chart',
  Vorlauf: 'Supply temperature',
  Ruecklauf: 'Return temperature',
  PV_Leistung: 'Solar output',
  PV_Ertrag: 'Solar yield',
  Hausverbrauch: 'Household consumption',
  Tagesverbrauch: 'Daily use',
  Warmwasser: 'Hot water',
  Wasser_Heute: 'Water today',
  Wohnzimmer: 'Living room',
  Schlafzimmer: 'Bedroom',
  Bad: 'Bathroom',
  Wohnzimmerlicht: 'Living room light',
  Gartenpumpe: 'Garden pump',
  Steckdose: 'Power outlet',
  Raumklima: 'Room climate',
  Energie: 'Energy',
  Wasser: 'Water',
};

export function demoLabel(value: string, language: 'de' | 'en'): string {
  const name = value.replace(/^Demo_/, '').replace(/_/g, ' ');
  return language === 'en' ? englishNames[value] ?? englishNames[value.replace(/^Demo_/, '')] ?? englishNames[name] ?? name : name;
}

const plot = (name: string, alias: string, group: string): Device => ({
  name, alias, group, type: 'SVG', readings: [],
});
const sensor = (name: string, value: string, unit: string): Device => ({
  name, readings: [{ name: 'value', value, unit }],
});
const binary = (name: string, alias: string, value: 'on' | 'off'): Device => ({
  name, alias, group: 'Schalter', possibleSets: 'on off', state: value,
  readings: [{ name: 'state', value, status: value === 'on' ? 'active' : 'inactive' }],
});

// These names, values and time series are invented and shipped with the app.
const initialRooms: Room[] = [
  { id: 'demo:heating', name: 'Heizung', icon: 'heat', devices: [
    sensor('Demo_Vorlauf', '38.4', '°C'), sensor('Demo_Ruecklauf', '31.2', '°C'),
    plot('Demo_Heizung_Chart', 'Heizkreis – Verlauf', 'Heizung'),
  ] },
  { id: 'demo:solar', name: 'Photovoltaik', icon: 'solar', devices: [
    sensor('Demo_PV_Leistung', '3.4', 'kW'), sensor('Demo_PV_Ertrag', '18.6', 'kWh'),
    plot('Demo_PV_Chart', 'PV-Leistung – Verlauf', 'Photovoltaik'),
  ] },
  { id: 'demo:energy', name: 'Energieverbrauch', icon: 'energy', devices: [
    sensor('Demo_Hausverbrauch', '1.2', 'kW'), sensor('Demo_Tagesverbrauch', '9.8', 'kWh'),
    plot('Demo_Energie_Chart', 'Verbrauch – Verlauf', 'Energie'),
  ] },
  { id: 'demo:water', name: 'Warmwasser & Wasserverbrauch', icon: 'water', devices: [
    sensor('Demo_Warmwasser', '48.2', '°C'), sensor('Demo_Wasser_Heute', '143', 'l'),
    plot('Demo_Wasser_Chart', 'Wasserverbrauch – Verlauf', 'Wasser'),
  ] },
  { id: 'demo:rooms', name: 'Raumtemperaturen', icon: 'weather', devices: [
    sensor('Demo_Wohnzimmer', '21.4', '°C'), sensor('Demo_Schlafzimmer', '19.2', '°C'),
    sensor('Demo_Bad', '22.6', '°C'),
    plot('Demo_Raeume_Chart', 'Raumtemperaturen – Verlauf', 'Raumklima'),
  ] },
  { id: 'demo:switches', name: 'Schalter', icon: 'logic', devices: [
    binary('Demo_Licht', 'Wohnzimmerlicht', 'off'),
    binary('Demo_Pumpe', 'Gartenpumpe', 'on'),
    binary('Demo_Steckdose', 'Steckdose', 'off'),
  ] },
];

export const demoFavorites: Favorite[] = [
  { serverId: demoProfileId, roomName: 'Photovoltaik', kind: 'svg', deviceName: 'Demo_PV_Chart', label: 'PV-Leistung – Verlauf' },
  { serverId: demoProfileId, roomName: 'Raumtemperaturen', kind: 'svg', deviceName: 'Demo_Raeume_Chart', label: 'Raumtemperaturen – Verlauf' },
  { serverId: demoProfileId, roomName: 'Schalter', kind: 'switch', deviceName: 'Demo_Licht', label: 'Wohnzimmerlicht' },
];

export interface DisplaySource {
  getSvgPlots(room: Room, signal?: AbortSignal): Promise<SvgPlotDiscovery>;
  getSvgGraphic(plot: SvgPlot, signal?: AbortSignal, height?: number, offset?: number): Promise<SvgGraphic>;
  refreshDevice(device: Device, signal?: AbortSignal): Promise<Device>;
  switchDevice(device: Device, target: 'on' | 'off', signal?: AbortSignal): Promise<Device>;
}

function checkSignal(signal?: AbortSignal) {
  if (signal?.aborted) throw new Error('Anfrage abgebrochen.');
}

// An in-memory source: no URL, fetch, FHEM client, SecureStore or real profile.
export class DemoSource implements DisplaySource {
  private current: Room[] = initialRooms;
  constructor(private readonly onChange: (rooms: Room[]) => void = () => {}) {}

  getRooms(): Room[] { return this.current; }
  reset(): void { this.current = initialRooms; this.onChange(this.current); }

  async getSvgPlots(room: Room, signal?: AbortSignal): Promise<SvgPlotDiscovery> {
    checkSignal(signal);
    return { plots: room.devices.filter((device) => device.type === 'SVG').map((device) => ({
      deviceName: device.name, title: device.alias ?? device.name, group: device.group,
      url: `demo:plot:${device.name}`,
    })) };
  }

  async getSvgGraphic(plot: SvgPlot, signal?: AbortSignal, height = 600, offset = 0): Promise<SvgGraphic> {
    checkSignal(signal);
    if (!Number.isSafeInteger(offset) || offset > 0 || offset < -3650 || !this.current.some((room) =>
      room.devices.some((device) => device.type === 'SVG' && device.name === plot.deviceName && plot.url === `demo:plot:${device.name}`))) {
      throw new Error('Demo-Diagramm nicht gefunden.');
    }
    const width = 800;
    const safeHeight = Number.isFinite(height) && height >= 200 && height <= 1600 ? height : 600;
    const metrics: Record<string, { min: number; max: number; unit: string; reading: (hour: number) => number }> = {
      Demo_Heizung_Chart: { min: 25, max: 50, unit: '°C', reading: (h) => 36 + 5 * Math.cos(h * Math.PI / 12) },
      Demo_PV_Chart: { min: 0, max: 6, unit: 'kW', reading: (h) => 5.2 * Math.max(0, Math.sin((h - 6) * Math.PI / 12)) },
      Demo_Energie_Chart: { min: 0, max: 3, unit: 'kW', reading: (h) => 0.8 + 0.6 * Math.exp(-Math.pow((h - 8) / 2, 2)) + 1.3 * Math.exp(-Math.pow((h - 19) / 3, 2)) },
      Demo_Wasser_Chart: { min: 0, max: 250, unit: 'l', reading: (h) => 5 + 105 * Math.exp(-Math.pow((h - 7) / 2, 2)) + 65 * Math.exp(-Math.pow((h - 19) / 2, 2)) },
      Demo_Raeume_Chart: { min: 16, max: 26, unit: '°C', reading: (h) => 20.5 + 1.6 * Math.sin((h - 8) * Math.PI / 12) },
    };
    const metric = metrics[plot.deviceName];
    if (!metric) throw new Error('Demo-Diagramm nicht gefunden.');
    const points = Array.from({ length: 25 }, (_, i) => {
      const variation = Math.sin(i * 1.7 + offset * 1.3) * (metric.max - metric.min) * 0.025;
      const value = Math.max(metric.min, Math.min(metric.max, metric.reading(i) + variation));
      return `${55 + i * 29},${Math.round(70 + (safeHeight - 135) * (1 - (value - metric.min) / (metric.max - metric.min)))}`;
    }).join(' ');
    const date = new Date();
    date.setUTCDate(date.getUTCDate() + offset);
    const label = date.toISOString().slice(0, 10);
    const xml = `<svg xmlns="http://www.w3.org/2000/svg" data-origin="Demo" width="${width}" height="${safeHeight}" viewBox="0 0 ${width} ${safeHeight}">
      <style>.SVGplot.l0{stroke:#176f9e}.vgrid,.hgrid{stroke:#e1e8ee}.border{fill:#fff;stroke:#637788}</style>
      <rect class="border" width="${width}" height="${safeHeight}"/>
      <path class="hgrid" stroke-width="1" d="M55 70H755 M55 ${safeHeight / 2}H755 M55 ${safeHeight - 65}H755"/>
      <path class="vgrid" stroke-width="1" d="M55 60V${safeHeight - 65}"/>
      <path d="M55 60V${safeHeight - 65}H755" fill="none" stroke="#637788" stroke-width="2"/>
      <g fill="#263d50" font-size="14"><text x="60" y="55">${metric.max} ${metric.unit}</text>
        <text x="60" y="${safeHeight - 70}">${metric.min} ${metric.unit}</text>
        <text x="650" y="${safeHeight - 70}">23:00</text></g>
      <polyline class="SVGplot l0" points="${points}" fill="none" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>
      <text x="55" y="${safeHeight - 22}" fill="#263d50" font-size="17">${label} · Demo</text>
    </svg>`;
    checkSignal(signal);
    return { xml, width, height: safeHeight };
  }

  async refreshDevice(device: Device, signal?: AbortSignal): Promise<Device> {
    checkSignal(signal);
    const found = this.current.flatMap((room) => room.devices).find((entry) => entry.name === device.name && isSwitchDevice(entry));
    if (!found) throw new Error('Demo-Gerät nicht gefunden.');
    return found;
  }

  async switchDevice(device: Device, target: 'on' | 'off', signal?: AbortSignal): Promise<Device> {
    checkSignal(signal);
    if (!isSwitchDevice(device) || !['on', 'off'].includes(target)) throw new Error('Dieses Gerät ist nicht schaltbar.');
    const found = await this.refreshDevice(device, signal);
    const updated: Device = {
      ...found, state: target,
      readings: found.readings.map((reading) => reading.name === 'state'
        ? { ...reading, value: target, status: target === 'on' ? 'active' as const : 'inactive' as const } : reading),
    };
    checkSignal(signal);
    this.current = this.current.map((room) => ({ ...room, devices: room.devices.map((entry) =>
      entry.name === device.name ? updated : entry) }));
    this.onChange(this.current);
    return updated;
  }
}
