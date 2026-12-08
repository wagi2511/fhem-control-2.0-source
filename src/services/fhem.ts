import type { Device, FhemJsonDevice, FhemJsonList, Reading, Room, ServerConfig, SvgGraphic, SvgPlot, SvgPlotDiscovery } from '../types/fhem';
import { defaultPlotHeight, parsePlotHeight } from './svgSettings';
import { svgUrlAtOffset } from './svgTimeNavigation';

export type FhemErrorCode = 'url' | 'network' | 'timeout' | 'auth' | 'http' | 'csrf' | 'invalid';
export type FhemRequestStep = 'csrf' | 'json' | 'room' | 'svg';

export class FhemError extends Error {
  constructor(public readonly code: FhemErrorCode, message: string,
    public readonly step?: FhemRequestStep, public readonly elapsedMs?: number) {
    super(message);
    this.name = 'FhemError';
  }
}

export function describeFhemError(error: unknown): string {
  if (!(error instanceof FhemError)) return error instanceof Error ? error.message : 'Unbekannter Fehler.';
  const step = error.step && { csrf: 'CSRF-Abfrage', json: 'FHEM-JSON', room: 'Raumansicht', svg: 'SVG-Plot' }[error.step];
  const duration = error.elapsedMs !== undefined ? ` (${error.elapsedMs} ms)` : '';
  return `${step ? `${step}${duration}: ` : ''}${error.message}`;
}

export interface FhemService {
  getDevices(): Promise<Device[]>;
  getRooms(onReachable?: () => void, signal?: AbortSignal): Promise<Room[]>;
  getSwitchDevices(names: string[], signal?: AbortSignal): Promise<Device[]>;
  getSvgPlots(room: Room, signal?: AbortSignal): Promise<SvgPlotDiscovery>;
  getSvgGraphic(plot: SvgPlot, signal?: AbortSignal, height?: number, offset?: number): Promise<SvgGraphic>;
}

// Pilot phase: at most one generated SVG request at a time, independent of
// the existing room-discovery and connection-test request path.
let activePlots = 0;
const waitingPlots: (() => void)[] = [];

function releasePlotSlot() {
  const next = waitingPlots.shift();
  if (next) next(); // Hand over the reserved slot, without decrementing.
  else activePlots--;
}

async function withPlotLimit<T>(work: () => Promise<T>, signal?: AbortSignal): Promise<T> {
  if (activePlots >= 1) await new Promise<void>((resolve) => waitingPlots.push(resolve));
  else activePlots++;
  if (signal?.aborted) {
    releasePlotSlot();
    throw new FhemError('network', 'Plot-Abruf abgebrochen.');
  }
  try {
    return await work();
  } finally {
    releasePlotSlot();
  }
}

export function normalizeFhemUrl(input: string): string {
  const trimmed = input.trim().replace(/\/+$/, '');
  if (!/^https?:\/\//i.test(trimmed)) throw new FhemError('url', 'Bitte eine HTTP- oder HTTPS-URL eingeben.');
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new FhemError('url', 'Die FHEM-URL ist ungültig.');
  }
  if (!parsed.hostname || parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new FhemError('url', 'Bitte eine FHEM-URL ohne Zugangsdaten oder Parameter eingeben.');
  }
  const path = parsed.pathname.replace(/\/+$/, '');
  parsed.pathname = path === '' || path === '/' ? '/fhem' : path;
  return parsed.toString().replace(/\/$/, '');
}

// Only display the normalized endpoint. Never expose credentials, query
// parameters (including fwcsrf) or fragments in connection diagnostics.
export function describeFhemAddress(input: string): string {
  try {
    return normalizeFhemUrl(input);
  } catch {
    return 'Ungültige Serveradresse';
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseJsonList(value: unknown): FhemJsonList {
  if (!isRecord(value) || !Array.isArray(value.Results) ||
    typeof value.totalResultsReturned !== 'number' || value.totalResultsReturned < 0) {
    throw new FhemError('invalid', 'Unerwartete FHEM-Antwort: keine gültige Geräteliste.');
  }
  for (const item of value.Results) {
    if (!isRecord(item) || typeof item.Name !== 'string' || !isRecord(item.Internals) || typeof item.Internals.TYPE !== 'string' ||
      (item.PossibleSets !== undefined && typeof item.PossibleSets !== 'string') ||
      (item.Attributes !== undefined && !isRecord(item.Attributes)) ||
      (item.Readings !== undefined && !isRecord(item.Readings))) {
      throw new FhemError('invalid', 'Unerwartete FHEM-Antwort: ungültige Gerätedaten.');
    }
  }
  return value as FhemJsonList;
}

export function encodeBasicAuth(username: string, password: string): string {
  const bytes = Array.from(unescape(encodeURIComponent(`${username}:${password}`)), (char) => char.charCodeAt(0));
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let encoded = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    encoded += alphabet[(n >> 18) & 63] + alphabet[(n >> 12) & 63] +
      (i + 1 < bytes.length ? alphabet[(n >> 6) & 63] : '=') +
      (i + 2 < bytes.length ? alphabet[n & 63] : '=');
  }
  return `Basic ${encoded}`;
}

function toReading(name: string, value: string): Reading {
  const active = /^(on|open|opened|active|aktiv|true|1)$/i.test(value);
  const inactive = /^(off|closed|inactive|inaktiv|false|0)$/i.test(value);
  return { name, value, ...(active || inactive ? { status: active ? 'active' as const : 'inactive' as const } : {}) };
}

export function mapDevice(item: FhemJsonDevice): Device {
  const readings = Object.entries(item.Readings ?? {}).flatMap(([name, reading]) => {
    if (!isRecord(reading) || !('Value' in reading) || !['string', 'number', 'boolean'].includes(typeof reading.Value)) return [];
    return [toReading(name, String(reading.Value))];
  });
  return {
    name: item.Name,
    type: item.Internals.TYPE,
    alias: typeof item.Attributes?.alias === 'string' ? item.Attributes.alias : undefined,
    group: typeof item.Attributes?.group === 'string' ? item.Attributes.group : undefined,
    sortBy: typeof item.Attributes?.sortby === 'string' ? item.Attributes.sortby : undefined,
    state: typeof item.Internals.STATE === 'string' ? item.Internals.STATE : undefined,
    possibleSets: typeof item.PossibleSets === 'string' ? item.PossibleSets : undefined,
    setList: typeof item.Attributes?.setList === 'string' ? item.Attributes.setList : undefined,
    svg: item.Internals.TYPE === 'SVG' ? {
      logDevice: item.Internals.LOGDEVICE,
      gplotFile: item.Internals.GPLOTFILE,
      logFile: item.Internals.LOGFILE,
    } : undefined,
    readings,
  };
}

function decodeHtml(value: string): string {
  return value.replace(/&(?:amp|quot|apos|lt|gt|#(?:x[\da-f]+|\d+));/gi, (entity) => {
    const named: Record<string, string> = { '&amp;': '&', '&quot;': '"', '&apos;': "'", '&lt;': '<', '&gt;': '>' };
    if (named[entity.toLowerCase()]) return named[entity.toLowerCase()];
    const code = entity.startsWith('&#x') ? parseInt(entity.slice(3, -1), 16) : parseInt(entity.slice(2, -1), 10);
    return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
  });
}

function svgUrlsFromRoomHtml(html: string): { name: string; url: string }[] {
  const urls: { name: string; url: string }[] = [];
  for (const tag of html.matchAll(/<(?:svg|embed|img|object)\b[^>]*>/gi)) {
    const attributes = new Map<string, string>();
    for (const attribute of tag[0].matchAll(/\s([\w-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) {
      attributes.set(attribute[1].toLowerCase(), decodeHtml(attribute[2] ?? attribute[3]));
    }
    const url = attributes.get('data-src') ?? attributes.get('src') ?? attributes.get('data');
    if (!url || !url.includes('SVG_showLog')) continue;
    const name = attributes.get('data-dev') ?? new URLSearchParams(url.split('?')[1] ?? '').get('dev');
    if (name) urls.push({ name, url });
  }
  return urls;
}

function svgSize(xml: string): SvgGraphic {
  const root = xml.match(/<svg\b[^>]*>/i)?.[0];
  if (!root) throw new FhemError('invalid', 'Plot-Antwort enthält kein SVG.');
  const dimension = (name: string) => Number(root.match(new RegExp(`\\b${name}\\s*=\\s*["']([\\d.]+)(?:px)?["']`, 'i'))?.[1]);
  let width = dimension('width');
  let height = dimension('height');
  const viewBox = root.match(/\bviewBox\s*=\s*["']([\d.\s,\-]+)["']/i)?.[1]?.trim().split(/[\s,]+/).map(Number);
  if ((!width || !height) && viewBox?.length === 4) {
    width = width || viewBox[2];
    height = height || viewBox[3];
  }
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
    throw new FhemError('invalid', 'Plot-Antwort enthält keine gültigen SVG-Abmessungen.');
  }
  return { xml, width, height };
}

export function roomsFromJsonList(data: FhemJsonList): Room[] {
  const byName = new Map<string, Room>();
  for (const item of data.Results) {
    const rawRooms = typeof item.Attributes?.room === 'string' ? item.Attributes.room : '';
    for (const name of rawRooms.split(',').map((room) => room.trim()).filter((room) => room && room.toLowerCase() !== 'hidden')) {
      if (!byName.has(name)) byName.set(name, { id: `live:${name}`, name, icon: 'system', devices: [] });
      byName.get(name)!.devices.push(mapDevice(item));
    }
  }
  return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name, 'de', { numeric: true, sensitivity: 'base' }));
}

export class ReadOnlyFhemClient implements FhemService {
  private readonly baseUrl: string;
  private readonly authorization?: string;
  private csrfToken?: string;

  constructor(config: ServerConfig) {
    this.baseUrl = normalizeFhemUrl(config.url);
    if (config.username || config.password) {
      if (!config.username) throw new FhemError('auth', 'Bitte einen Benutzernamen eingeben.');
      if (this.baseUrl.startsWith('http://')) throw new FhemError('auth', 'Zugangsdaten nur mit HTTPS verwenden. HTTP überträgt Passwörter unverschlüsselt.');
      this.authorization = encodeBasicAuth(config.username, config.password);
    }
  }

  private async requestText(url: string, step: FhemRequestStep, timeoutMs: number, signal?: AbortSignal): Promise<{ text: string; elapsedMs: number }> {
    const controller = new AbortController();
    const started = Date.now();
    let timedOut = false;
    let headersReceived = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => { timedOut = true; controller.abort(); reject(new Error('Request deadline exceeded')); }, timeoutMs);
    });
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) controller.abort();
    try {
      const response = await Promise.race([fetch(url, {
        method: 'GET',
        headers: this.authorization ? { Authorization: this.authorization } : undefined,
        signal: controller.signal,
      }), deadline]);
      headersReceived = true;
      const token = response.headers.get('X-FHEM-csrfToken');
      if (token && token !== 'none') this.csrfToken = token;
      const text = await Promise.race([response.text(), deadline]);
      const elapsedMs = Date.now() - started;
      if (response.status === 401) throw new FhemError('auth', 'FHEM-Anmeldung fehlgeschlagen (HTTP 401).', step, elapsedMs);
      if (response.status === 403 && /csrf|fwcsrf/i.test(text)) throw new FhemError('csrf', 'FHEM hat den CSRF-Token abgelehnt (HTTP 403).', step, elapsedMs);
      if (!response.ok) throw new FhemError('http', `FHEM antwortet mit HTTP ${response.status}.`, step, elapsedMs);
      return { text, elapsedMs };
    } catch (error) {
      if (error instanceof FhemError) throw error;
      const elapsedMs = Date.now() - started;
      if (timedOut) throw new FhemError('timeout', headersReceived
        ? 'Zeitüberschreitung beim Lesen der FHEM-Antwort.'
        : 'Zeitüberschreitung vor der HTTP-Antwort (kein Status empfangen).', step, elapsedMs);
      if (signal?.aborted) throw new FhemError('network', 'Request wurde abgebrochen.', step, elapsedMs);
      throw new FhemError('network', this.baseUrl.startsWith('https://')
        ? 'HTTPS-Verbindung fehlgeschlagen. Server, Port und Zertifikatsvertrauen des Geräts prüfen.'
        : 'Netzwerkfehler. Lokales Netz und HTTP-Freigabe prüfen.', step, elapsedMs);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  // Pre-SVG connection path. Kept separate from the plot request pipeline so
  // room discovery uses the original fetch behavior.
  // An optional external signal lets a server switch cancel an in-flight
  // request without changing the timeout/error behavior used elsewhere.
  private async request(url: string, step: 'csrf' | 'json', signal?: AbortSignal): Promise<Response> {
    const controller = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; controller.abort(); }, 10000);
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) controller.abort();
    try {
      const response = await fetch(url, {
        method: 'GET',
        headers: this.authorization ? { Authorization: this.authorization } : undefined,
        signal: controller.signal,
      });
      const token = response.headers.get('X-FHEM-csrfToken');
      if (token && token !== 'none') this.csrfToken = token;
      if (response.status === 401) throw new FhemError('auth', 'FHEM-Anmeldung fehlgeschlagen.', step);
      if (response.status === 403) throw new FhemError('csrf', 'FHEM verweigert den Lesezugriff (CSRF oder Berechtigung).', step);
      if (!response.ok) throw new FhemError('http', `FHEM antwortet mit HTTP ${response.status}.`, step);
      return response;
    } catch (error) {
      if (error instanceof FhemError) throw error;
      if (timedOut) throw new FhemError('timeout', 'FHEM nicht erreichbar (Zeitüberschreitung).', step);
      if (signal?.aborted) throw new FhemError('network', 'Anfrage abgebrochen (Serverwechsel).', step);
      throw new FhemError('network', this.baseUrl.startsWith('https://')
        ? 'FHEM über HTTPS nicht erreichbar. Adresse, Port, Netzwerk und Zertifikat auf dem Gerät prüfen.'
        : 'FHEM nicht erreichbar. Netzwerk, Expo-Go-Lokalnetzberechtigung und HTTP-Freigabe prüfen.', step);
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  private async fetchList(onReachable?: () => void, signal?: AbortSignal): Promise<FhemJsonList> {
    // A read-only landing request acquires the CSRF header; no commands are sent here.
    this.csrfToken = undefined;
    await this.request(`${this.baseUrl}?XHR=1`, 'csrf', signal);
    onReachable?.();
    const params = new URLSearchParams({ cmd: 'jsonlist2', XHR: '1' });
    if (this.csrfToken) params.set('fwcsrf', this.csrfToken);
    const response = await this.request(`${this.baseUrl}?${params.toString()}`, 'json', signal);
    let json: unknown;
    try {
      json = await response.json();
    } catch {
      throw new FhemError('invalid', 'Unerwartete FHEM-Antwort: kein gültiges JSON.', 'json');
    }
    try {
      return parseJsonList(json);
    } catch (error) {
      if (error instanceof FhemError) throw new FhemError(error.code, error.message, 'json');
      throw error;
    }
  }

  async getDevices(): Promise<Device[]> {
    return (await this.fetchList()).Results.map(mapDevice);
  }

  // One read-only, targeted jsonlist2 request for the visible switches. The
  // landing request obtains CSRF once per client/server, not once per device.
  async getSwitchDevices(names: string[], signal?: AbortSignal): Promise<Device[]> {
    const selected = [...new Set(names)];
    if (selected.length === 0) return [];
    if (selected.some((name) => !/^[\p{L}\p{N}_.:-]+$/u.test(name))) {
      throw new FhemError('invalid', 'Ungültiger Gerätename für die Zustandsabfrage.');
    }
    if (!this.csrfToken) await this.requestText(`${this.baseUrl}?XHR=1`, 'csrf', 10000, signal);
    const params = new URLSearchParams({ cmd: `jsonlist2 ${selected.join(',')}`, XHR: '1' });
    if (this.csrfToken) params.set('fwcsrf', this.csrfToken);
    let text: string;
    try {
      ({ text } = await this.requestText(`${this.baseUrl}?${params.toString()}`, 'json', 15000, signal));
    } catch (error) {
      if (error instanceof FhemError && error.step === 'json' &&
        (error.code === 'csrf' || (error.code === 'http' && error.message.includes('HTTP 403')))) this.csrfToken = undefined;
      throw error;
    }
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new FhemError('invalid', 'FHEM hat keine gültigen Gerätedaten geliefert.', 'json'); }
    const list = parseJsonList(data);
    const wanted = new Set(selected);
    if (list.Results.some((item) => !wanted.has(item.Name)) || new Set(list.Results.map((item) => item.Name)).size !== list.Results.length) {
      throw new FhemError('invalid', 'FHEM hat unerwartete Geräte zurückgegeben.', 'json');
    }
    return list.Results.map(mapDevice);
  }

  async getRooms(onReachable?: () => void, signal?: AbortSignal): Promise<Room[]> {
    return roomsFromJsonList(await this.fetchList(onReachable, signal));
  }

  private plotUrl(url: string, deviceName: string, height = defaultPlotHeight): string {
    let parsed: URL;
    try {
      parsed = new URL(url, `${this.baseUrl}/`);
    } catch {
      throw new FhemError('invalid', 'Ungültige FHEM-Plot-URL.');
    }
    const base = new URL(this.baseUrl);
    // FHEMWEB behind an HTTPS proxy can advertise its own HTTP origin in the
    // room HTML. Only upgrade links for this same host and plot path; never
    // fetch a plot over HTTP when the configured server uses HTTPS.
    if (base.protocol === 'https:' && parsed.protocol === 'http:' &&
      parsed.hostname === base.hostname && parsed.pathname === `${base.pathname}/SVG_showLog` &&
      !parsed.username && !parsed.password) {
      parsed.protocol = base.protocol;
      parsed.port = base.port;
    }
    if (parsed.origin !== base.origin || parsed.pathname !== `${base.pathname}/SVG_showLog` || parsed.searchParams.get('dev') !== deviceName) {
      throw new FhemError('invalid', 'Plot-URL gehört nicht zum konfigurierten FHEM-Server.');
    }
    // Ask FHEM to render a taller canvas for this request only. set() replaces
    // an existing plotsize instead of appending a duplicate, and leaves every
    // other parameter (dev, logdev, gplotfile, logfile, pos, zoom, off, ...)
    // untouched.
    parsed.searchParams.set('plotsize', `800,${height}`);
    return parsed.toString();
  }

  async getSvgPlots(room: Room, signal?: AbortSignal): Promise<SvgPlotDiscovery> {
    const svgDevices = room.devices.filter((device) => device.type === 'SVG');
    if (svgDevices.length === 0) return { plots: [] };
    const byName = new Map(svgDevices.map((device) => [device.name, device]));
    const plots: SvgPlot[] = [];
    let warning: string | undefined;
    try {
      const params = new URLSearchParams({ room: room.name });
      const { text: html } = await this.requestText(`${this.baseUrl}?${params.toString()}`, 'room', 15000, signal);
      for (const found of svgUrlsFromRoomHtml(html)) {
        const device = byName.get(found.name);
        if (!device || plots.some((plot) => plot.deviceName === device.name)) continue;
        plots.push({ deviceName: device.name, title: device.alias || device.name, group: device.group, url: this.plotUrl(found.url, device.name) });
      }
    } catch {
      if (signal?.aborted) throw new FhemError('network', 'Raum-Abfrage abgebrochen.', 'room');
      warning = 'Die FHEM-Raumansicht konnte nicht geladen werden. Die Plot-Reihenfolge kann abweichen.';
    }

    // Prefer the exact FHEMWEB order above. sortby is only a fallback for plots
    // missing from the room HTML (or when the room page cannot be read).
    for (const device of [...svgDevices].sort((a, b) =>
      (a.sortBy || a.alias || a.name).localeCompare(b.sortBy || b.alias || b.name, 'de', { numeric: true }))) {
      if (plots.some((plot) => plot.deviceName === device.name)) continue;
      const plot: SvgPlot = { deviceName: device.name, title: device.alias || device.name, group: device.group };
      if (device.svg?.logDevice && device.svg.gplotFile && device.svg.logFile) {
        const params = new URLSearchParams({ dev: device.name, logdev: device.svg.logDevice, gplotfile: device.svg.gplotFile, logfile: device.svg.logFile, pos: '' });
        plot.url = `${this.baseUrl}/SVG_showLog?${params.toString()}`;
      } else {
        plot.error = 'FHEM hat keine vollständige Plot-URL geliefert.';
      }
      plots.push(plot);
    }
    return { plots, warning };
  }

  async getSvgGraphic(plot: SvgPlot, signal?: AbortSignal, height = defaultPlotHeight, offset?: number): Promise<SvgGraphic> {
    if (!plot.url) throw new FhemError('invalid', plot.error ?? 'Keine Plot-URL verfügbar.');
    if (parsePlotHeight(height) !== height) throw new FhemError('invalid', 'Ungültige Diagrammhöhe.');
    const originalUrl = this.plotUrl(plot.url, plot.deviceName, height);
    const url = offset === undefined ? originalUrl : svgUrlAtOffset(originalUrl, offset);
    return withPlotLimit(async () => {
      const { text: xml } = await this.requestText(url, 'svg', 30000, signal);
      return svgSize(xml);
    }, signal);
  }
}
