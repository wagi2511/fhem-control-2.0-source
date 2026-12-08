// A room/height generation owns its requests. On unmount (including a height
// or server change), cancel in-flight fetches and ignore late native replies.
export function createSvgGeneration() {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    get current() { return !controller.signal.aborted; },
    dispose() { controller.abort(); },
  };
}
