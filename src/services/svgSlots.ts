// Every positive viewport overlap activates its own inline WebView. Leaving
// the viewport is briefly debounced to avoid mount churn at the pixel boundary.
export const svgExitDelayMs = 120;
export function createSvgVisibility(
  delay = svgExitDelayMs,
  timers = { set: (task: () => void, ms: number) => setTimeout(task, ms), clear: (id: ReturnType<typeof setTimeout>) => clearTimeout(id) },
) {
  const visible = new Set<symbol>();
  const leaving = new Map<symbol, ReturnType<typeof setTimeout>>();
  const subscribers = new Set<() => void>();
  const notify = () => subscribers.forEach((listener) => listener());
  const set = (id: symbol, overlap: number) => {
    if (Number.isFinite(overlap) && overlap > 0) {
      const pending = leaving.get(id);
      if (pending !== undefined) { timers.clear(pending); leaving.delete(id); }
      if (!visible.has(id)) { visible.add(id); notify(); }
    } else if (visible.has(id) && !leaving.has(id)) {
      const timer = timers.set(() => {
        if (leaving.get(id) !== timer) return;
        leaving.delete(id);
        if (visible.delete(id)) notify();
      }, delay);
      leaving.set(id, timer);
    }
  };
  return {
    set,
    remove(id: symbol) {
      const pending = leaving.get(id);
      if (pending !== undefined) { timers.clear(pending); leaving.delete(id); }
      if (visible.delete(id)) notify();
    },
    has(id: symbol) { return visible.has(id); },
    subscribe(listener: () => void) { subscribers.add(listener); return () => { subscribers.delete(listener); }; },
  };
}

// measureInWindow is asynchronous; callbacks from older scroll positions must
// not re-activate a card after a newer measurement or after screen unmount.
export function createSvgMeasurement(update: (overlap: number) => void) {
  let request = 0;
  let disposed = false;
  return {
    start() {
      const current = ++request;
      return (overlap: number) => { if (!disposed && current === request) update(overlap); };
    },
    dispose() { disposed = true; ++request; },
  };
}
