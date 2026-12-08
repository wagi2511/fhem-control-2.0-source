export const svgRefreshIntervalMs = 60_000;

// A timer never starts a second cycle while the first is still running.
// Callers own request cancellation when the screen, server or height changes.
export function createSvgAutoRefresh(refresh: () => Promise<void>, timers = {
  set: (tick: () => void, interval: number) => setInterval(tick, interval),
  clear: (id: ReturnType<typeof setInterval>) => clearInterval(id),
}) {
  let active = false;
  let running = false;
  let interval: ReturnType<typeof setInterval> | undefined;

  const tick = async () => {
    if (!active || running) return;
    running = true;
    try {
      await refresh();
    } catch {
      // The caller displays individual request errors. Keep the timer alive.
    } finally {
      running = false;
    }
  };

  return {
    start() {
      if (active) return;
      active = true;
      interval = timers.set(() => { void tick(); }, svgRefreshIntervalMs);
    },
    stop() {
      active = false;
      if (interval !== undefined) timers.clear(interval);
      interval = undefined;
    },
    tick,
  };
}
