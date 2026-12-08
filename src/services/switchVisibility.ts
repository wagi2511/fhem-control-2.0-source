// Compare measured screen coordinates, not mounted ScrollView children: an
// off-screen switch must not generate FHEM polling traffic.
export function switchInViewport(viewTop: number, viewHeight: number, viewportTop: number, viewportHeight: number): boolean {
  return Number.isFinite(viewTop) && Number.isFinite(viewHeight) && Number.isFinite(viewportTop) && Number.isFinite(viewportHeight) &&
    viewHeight > 0 && viewportHeight > 0 && viewTop < viewportTop + viewportHeight && viewTop + viewHeight > viewportTop;
}

export function viewportOverlap(viewTop: number, viewHeight: number, viewportTop: number, viewportHeight: number): number {
  if (!switchInViewport(viewTop, viewHeight, viewportTop, viewportHeight)) return 0;
  return Math.max(0, Math.min(viewTop + viewHeight, viewportTop + viewportHeight) - Math.max(viewTop, viewportTop));
}
