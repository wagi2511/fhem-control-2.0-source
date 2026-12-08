import type { PlotMode, SvgGraphic } from '../types/fhem';

// Space for labels drawn just outside the SVG viewport (axes and legends).
export const svgGutter = 16;

export function inlineSvgHeight(graphic: SvgGraphic, width: number): number {
  return (width - 2 * svgGutter) * graphic.height / graphic.width + 2 * svgGutter + 2;
}

export function svgPanActive(scroll: {
  zoomScale?: number;
  contentSize: { width: number; height: number };
  layoutMeasurement: { width: number; height: number };
}): boolean {
  // WebKit reports zoomScale; content size also covers WebViews that omit it.
  const { contentSize, layoutMeasurement, zoomScale } = scroll;
  if (typeof zoomScale === 'number') return zoomScale > 1.02;
  return contentSize.width > layoutMeasurement.width * 1.05 ||
    contentSize.height > layoutMeasurement.height * 1.05;
}

const modernCss = `
svg text { font-family: -apple-system, system-ui, Arial, sans-serif !important; font-size: 13px !important; fill: #344458 !important; }
svg text.title { font-size: 17px !important; font-weight: 600 !important; fill: #182B3C !important; }
svg .border { fill: #F7F9FC !important; stroke: #CAD4E0 !important; }
svg .vgrid, svg .hgrid { stroke: #D8E1EA !important; }
svg .SVGplot.l0 { stroke: #2474BA !important; }
svg .SVGplot.l1 { stroke: #179478 !important; }
svg .SVGplot.l2 { stroke: #B35F9F !important; }
svg .SVGplot.l3 { stroke: #D97736 !important; }
svg .SVGplot.l4 { stroke: #6F68B2 !important; }
svg .SVGplot.l5 { stroke: #467A53 !important; }
svg .SVGplot.l6 { stroke: #A55656 !important; }
svg .SVGplot.l7 { stroke: #577388 !important; }
`;

const modernDarkCss = `
svg text { fill: #DDE4EA !important; }
svg text.title { fill: #F4F7F8 !important; }
svg .border { fill: #1B1E22 !important; stroke: #525B61 !important; }
svg .vgrid, svg .hgrid { stroke: #414A50 !important; }
svg .SVGplot.l0 { stroke: #70BEF4 !important; }
svg .SVGplot.l1 { stroke: #53D0A7 !important; }
svg .SVGplot.l2 { stroke: #DB90CD !important; }
svg .SVGplot.l4 { stroke: #A8A0E6 !important; }
svg .SVGplot.l5 { stroke: #81C993 !important; }
svg .SVGplot.l6 { stroke: #DF9999 !important; }
svg .SVGplot.l7 { stroke: #95BBD0 !important; }
`;

export function svgDocument(graphic: SvgGraphic, mode: PlotMode, layout: 'fit' | 'native' = 'fit', viewport?: { width: number; height: number }, darkTheme = false): { html: string; modernApplied: boolean } {
  const root = graphic.xml.match(/<svg\b[^>]*>/i)?.[0];
  // FHEM commonly omits viewBox. Only add scaling metadata: all geometry and
  // series stay at their original coordinates and aspect ratio.
  const svg = root && !/\bviewBox\s*=/i.test(root)
    ? graphic.xml.replace(root, root.replace(/>$/, ` viewBox="0 0 ${graphic.width} ${graphic.height}">`))
    : graphic.xml;
  const recognized = !!root && /\bdata-origin=["'](?:FHEM|Demo)["']/i.test(root) &&
    /\.SVGplot\.l0\b/.test(svg) && /\.vgrid\b/.test(svg) && /\.hgrid\b/.test(svg) && /\.border\b/.test(svg);
  const modernApplied = mode === 'modern' && recognized;
  const extraCss = modernApplied ? modernCss + (darkTheme ? modernDarkCss : '') : '';
  // SVG geometry stays unchanged. In fullscreen, fit both axes without cropping;
  // native mode keeps one SVG pixel per CSS pixel and permits scrolling.
  const scale = viewport && layout === 'fit'
    ? Math.max(0, Math.min((viewport.width - 2 * svgGutter) / graphic.width, (viewport.height - 2 * svgGutter) / graphic.height))
    : 1;
  const sizeCss = layout === 'native'
    ? `svg{width:${graphic.width}px!important;height:${graphic.height}px!important;display:block;overflow:visible!important}`
    : viewport
      ? `svg{width:${graphic.width * scale}px!important;height:${graphic.height * scale}px!important;display:block;overflow:visible!important}`
      : 'svg{width:100%!important;height:auto!important;display:block;overflow:visible!important}';
  const bodyCss = layout === 'native' ? 'width:max-content' : viewport ? 'width:100%;height:100vh;display:flex;align-items:center;justify-content:center' : 'width:100%';
  const panCss = `${viewport ? 'html,body{overscroll-behavior:none}' : ''}svg,svg *{touch-action:pan-x pan-y pinch-zoom}`;
  const background = modernApplied && darkTheme ? '#1B1E22' : 'transparent';
  const html = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1,minimum-scale=0.5,maximum-scale=8,user-scalable=yes"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:"><style>html,body{margin:0;padding:0;background:${background}}body{box-sizing:border-box;padding:${svgGutter}px;${bodyCss}}${sizeCss}${panCss}${extraCss}</style></head><body>${svg}</body></html>`;
  return { html, modernApplied };
}
