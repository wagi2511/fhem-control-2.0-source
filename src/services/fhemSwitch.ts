import { encodeBasicAuth, mapDevice, normalizeFhemUrl, parseJsonList } from './fhem';
import { isSwitchDevice, switchState } from './switchDevices';
import type { Device, ServerConfig } from '../types/fhem';

// Separate write path: the existing connection and SVG request paths stay untouched.
export class FhemSwitchClient {
  private readonly url: string;
  private readonly authorization?: string;
  private csrfToken?: string;

  constructor(config: ServerConfig) {
    this.url = normalizeFhemUrl(config.url);
    if (config.username || config.password) {
      if (!config.username || this.url.startsWith('http://')) throw new Error('Zugangsdaten erfordern Benutzername und HTTPS.');
      this.authorization = encodeBasicAuth(config.username, config.password);
    }
  }

  private async request(params: URLSearchParams, method: 'GET' | 'POST', signal?: AbortSignal): Promise<string> {
    const controller = new AbortController();
    let cancel: (reason: Error) => void = () => {};
    const cancelled = new Promise<never>((_resolve, reject) => { cancel = reject; });
    const abort = () => { controller.abort(); cancel(new Error('Anfrage abgebrochen.')); };
    const timer = setTimeout(abort, 15000);
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) controller.abort();
    try {
      const response = await Promise.race([fetch(method === 'GET' ? `${this.url}?${params.toString()}` : this.url, {
        method,
        headers: {
          ...(this.authorization ? { Authorization: this.authorization } : {}),
          ...(method === 'POST' ? { 'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8' } : {}),
        },
        ...(method === 'POST' ? { body: params.toString() } : {}),
        signal: controller.signal,
      }), cancelled]);
      const token = response.headers.get('X-FHEM-csrfToken');
      if (token && token !== 'none') this.csrfToken = token;
      const text = await Promise.race([response.text(), cancelled]);
      if (!response.ok) throw new Error(`FHEM hat die Anfrage abgelehnt (HTTP ${response.status}).`);
      return text;
    } catch (cause) {
      if (signal?.aborted) throw new Error('Anfrage abgebrochen.');
      if (controller.signal.aborted) throw new Error('FHEM antwortet nicht (Zeitüberschreitung).');
      if (cause instanceof Error && cause.message.startsWith('FHEM hat')) throw cause;
      throw new Error(this.url.startsWith('https://')
        ? 'FHEM über HTTPS nicht erreichbar. Adresse, Port und Zertifikat auf dem Gerät prüfen. Es wurde kein weiterer Schaltbefehl gesendet.'
        : 'FHEM nicht erreichbar. Es wurde kein weiterer Schaltbefehl gesendet.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }

  private async readDevice(name: string, signal?: AbortSignal): Promise<Device> {
    const params = new URLSearchParams({ cmd: `jsonlist2 ${name}`, XHR: '1', fwcsrf: this.csrfToken! });
    const text = await this.request(params, 'GET', signal);
    let data: unknown;
    try { data = JSON.parse(text); } catch { throw new Error('FHEM hat keine gültigen Gerätedaten geliefert.'); }
    const list = parseJsonList(data);
    if (list.Results.length !== 1 || list.Results[0].Name !== name) throw new Error('Das angeforderte Gerät wurde nicht eindeutig gefunden.');
    return mapDevice(list.Results[0]);
  }

  private async confirmState(name: string, target: 'on' | 'off', signal?: AbortSignal): Promise<Device> {
    // A stalled fetch or response.text() must not leave the UI waiting forever.
    // This deadline applies only to the read after set, not to the working set path.
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let timedOut = false;
    const abort = () => controller.abort();
    signal?.addEventListener('abort', abort);
    if (signal?.aborted) controller.abort();
    const deadline = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        timedOut = true;
        reject(new Error('Zustand nicht bestätigt (Zeitüberschreitung nach 10 Sekunden).'));
        controller.abort();
      }, 10000);
    });
    try {
      const check = async () => {
        while (!controller.signal.aborted) {
          const updated = await this.readDevice(name, controller.signal);
          if (switchState(updated) === target) return updated;
          // FHEM devices may update their state reading after acknowledging set.
          await new Promise<void>((resolve) => setTimeout(resolve, 750));
        }
        throw new Error('Anfrage abgebrochen.');
      };
      const updated = await Promise.race([check(), deadline]);
      if (signal?.aborted) throw new Error('Anfrage abgebrochen.');
      return updated;
    } catch (cause) {
      if (signal?.aborted) throw new Error('Anfrage abgebrochen.');
      if (timedOut) throw new Error('Zustand nicht bestätigt (Zeitüberschreitung nach 10 Sekunden).');
      if (cause instanceof Error && cause.message.startsWith('Zustand nicht bestätigt')) throw cause;
      throw new Error('Zustand nicht bestätigt. Die erneute Abfrage bei FHEM ist fehlgeschlagen.');
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      controller.abort();
    }
  }

  async refreshDevice(device: Device, signal?: AbortSignal): Promise<Device> {
    if (!/^[\p{L}\p{N}_.:-]+$/u.test(device.name)) throw new Error('Ungültiger Gerätename.');
    this.csrfToken = undefined;
    await this.request(new URLSearchParams({ XHR: '1' }), 'GET', signal);
    if (!this.csrfToken) throw new Error('FHEM hat keinen CSRF-Token geliefert.');
    return this.readDevice(device.name, signal);
  }

  async switchDevice(device: Device, target: 'on' | 'off', signal?: AbortSignal): Promise<Device> {
    if (!isSwitchDevice(device) || (target !== 'on' && target !== 'off')) throw new Error('Dieses Gerät ist nicht sicher schaltbar.');
    const current = await this.refreshDevice(device, signal);
    if (!isSwitchDevice(current)) throw new Error('FHEM meldet keine on/off-Befehle mehr für dieses Gerät.');
    if (signal?.aborted) throw new Error('Anfrage abgebrochen.');
    const token = this.csrfToken;
    if (!token) throw new Error('FHEM hat keinen CSRF-Token geliefert. Schalten wurde abgebrochen.');
    const params = new URLSearchParams({ cmd: `set ${device.name} ${target}`, fwcsrf: token, XHR: '1' });
    const answer = await this.request(params, 'POST', signal);
    if (answer.trim()) throw new Error(`FHEM meldet einen Fehler beim Schalten: ${answer.trim()}`);
    return this.confirmState(device.name, target, signal);
  }
}
