import type { Device, ServerProfile } from '../types/fhem';

export const switchPollIntervalMs = 15_000;
export const switchPollBatchSize = 8;
const maxRetryMs = 120_000;

export function canPollSwitches(profile: ServerProfile, connected: ServerProfile | null,
  status: string, foreground: boolean, isDemo: boolean): boolean {
  return foreground && status === 'online' && !isDemo && profile === connected;
}

export type SwitchPollUpdate = { device?: Device; stale: boolean; error?: boolean };
type Listener = (update: SwitchPollUpdate) => void;
type Entry = { listeners: Set<Listener>; version: number; busy: boolean };

// One scheduler per active server. A cycle issues at most one request at a
// time, never asks for the full room list, and ignores obsolete generations.
export function createSwitchPolling(
  read: (names: string[], signal: AbortSignal) => Promise<Device[]>,
  timers = { set: (task: () => void, delay: number) => setTimeout(task, delay), clear: (id: ReturnType<typeof setTimeout>) => clearTimeout(id) },
) {
  const entries = new Map<string, Entry>();
  let generation = 0;
  let foreground = false;
  let disposed = false;
  let running = false;
  let rerun = false;
  let failures = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;

  const clearTimer = () => {
    if (timer !== undefined) timers.clear(timer);
    timer = undefined;
  };
  const emit = (name: string, update: SwitchPollUpdate) => {
    entries.get(name)?.listeners.forEach((listener) => listener(update));
  };
  const schedule = (delay: number) => {
    clearTimer();
    if (!foreground || disposed || entries.size === 0) return;
    if (running) { rerun = rerun || delay === 0; return; }
    timer = timers.set(() => { timer = undefined; void tick(); }, delay);
  };
  const tick = async () => {
    if (!foreground || disposed || running || entries.size === 0) return;
    clearTimer();
    running = true;
    const current = new AbortController();
    controller = current;
    let failed = false;
    const names = [...entries].filter(([, entry]) => !entry.busy).map(([name]) => name);
    try {
      for (let start = 0; start < names.length && foreground && !current.signal.aborted; start += switchPollBatchSize) {
        const batch = names.slice(start, start + switchPollBatchSize);
        const versions = new Map(batch.map((name) => [name, entries.get(name)?.version]));
        try {
          const results = await read(batch, current.signal);
          if (!foreground || current.signal.aborted || disposed) break;
          const byName = new Map(results.filter((item) => versions.has(item.name)).map((item) => [item.name, item]));
          for (const name of batch) {
            const entry = entries.get(name);
            if (!entry || entry.busy || entry.version !== versions.get(name)) continue;
            const device = byName.get(name);
            emit(name, device ? { device, stale: false } : { stale: true });
            if (!device) failed = true;
          }
        } catch {
          if (current.signal.aborted || !foreground || disposed) break;
          failed = true;
          for (const name of batch) {
            const entry = entries.get(name);
            if (entry && !entry.busy && entry.version === versions.get(name)) emit(name, { stale: true, error: true });
          }
        }
      }
    } finally {
      running = false;
      if (controller === current) controller = undefined;
      if (!foreground || disposed) return;
      failures = failed ? Math.min(failures + 1, 3) : 0;
      const immediate = rerun;
      rerun = false;
      schedule(immediate ? 0 : Math.min(switchPollIntervalMs * (2 ** failures), maxRetryMs));
    }
  };

  return {
    resume() { disposed = false; },
    subscribe(name: string, listener: Listener) {
      let entry = entries.get(name);
      if (!entry) {
        entry = { listeners: new Set(), version: ++generation, busy: false };
        entries.set(name, entry);
      }
      entry.listeners.add(listener);
      listener({ stale: true });
      schedule(0);
      return () => {
        const current = entries.get(name);
        current?.listeners.delete(listener);
        if (current && current.listeners.size === 0) entries.delete(name);
        if (entries.size === 0) clearTimer();
      };
    },
    setForeground(active: boolean) {
      if (disposed || foreground === active) return;
      foreground = active;
      if (!active) {
        clearTimer();
        controller?.abort();
        for (const name of entries.keys()) emit(name, { stale: true });
      } else {
        failures = 0;
        schedule(0);
      }
    },
    beginSwitch(name: string) {
      const entry = entries.get(name);
      if (!entry) return;
      entry.version = ++generation;
      entry.busy = true;
      emit(name, { stale: true });
    },
    endSwitch(name: string, device?: Device) {
      const entry = entries.get(name);
      if (!entry) return;
      entry.version = ++generation;
      entry.busy = false;
      emit(name, device && foreground ? { device, stale: false } : { stale: true });
      if (!device) schedule(0);
    },
    dispose() {
      disposed = true;
      foreground = false;
      clearTimer();
      controller?.abort();
      entries.clear();
    },
    tick,
  };
}
