export type SvgLoadPhase = 'loading' | 'rendered' | 'error' | 'aborted';

// Each WebView mount/attempt owns a token. Late native callbacks from a
// released slot, a previous source or an aborted attempt cannot finish it.
export function createSvgInlineLoad(maxRetries = 1) {
  let token = 0;
  let attempt = 0;
  let phase: SvgLoadPhase = 'aborted';
  return {
    start() { phase = 'loading'; return ++token; },
    loaded(request: number) {
      if (request !== token || phase !== 'loading') return false;
      phase = 'rendered';
      return true;
    },
    failed(request: number): 'ignored' | 'retry' | 'error' {
      if (request !== token || phase !== 'loading') return 'ignored';
      ++token;
      if (attempt++ < maxRetries) return 'retry';
      phase = 'error';
      return 'error';
    },
    abort() { ++token; phase = 'aborted'; },
    phase() { return phase; },
  };
}

// React key for a new SVG document without keeping another full HTML string
// in the key. The actual WebView source is still passed separately.
export function svgInlineSourceKey(html: string): string {
  let hash = 2166136261;
  for (let index = 0; index < html.length; index++) hash = Math.imul(hash ^ html.charCodeAt(index), 16777619);
  return `${html.length}:${hash >>> 0}`;
}
