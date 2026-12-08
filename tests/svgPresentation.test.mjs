import assert from 'node:assert/strict';
import test from 'node:test';
import { inlineSvgHeight, svgDocument, svgGutter, svgPanActive } from '../src/services/svgPresentation.ts';

const graphic = { xml: '<svg width="800" height="400"><text x="0" y="0">Achse</text></svg>', width: 800, height: 400 };

test('Kartenansicht reserviert Rand für Achsen und erhält das Seitenverhältnis', () => {
  assert.equal(inlineSvgHeight(graphic, 400), 218);
  const { html } = svgDocument(graphic, 'original');
  assert.match(html, /viewBox="0 0 800 400"/);
  assert.match(html, new RegExp(`padding:${svgGutter}px`));
  assert.match(html, /overflow:visible!important/);
});

test('Vollbild passt beide Achsen ein und belässt 1:1 bei Originalgröße', () => {
  const fit = svgDocument(graphic, 'original', 'fit', { width: 400, height: 300 });
  assert.match(fit.html, /svg\{width:368px!important;height:184px!important/);
  assert.match(fit.html, /svg,svg \*\{touch-action:pan-x pan-y pinch-zoom\}/);
  assert.match(fit.html, /overscroll-behavior:none/);
  const native = svgDocument(graphic, 'original', 'native', { width: 400, height: 300 });
  assert.match(native.html, /svg\{width:800px!important;height:400px!important/);
  assert.match(native.html, /touch-action:pan-x pan-y pinch-zoom/);
});

test('Karten-Scrollen bleibt bei 1:1 frei und wird bei vergrößertem SVG gesperrt', () => {
  const viewport = { width: 400, height: 220 };
  assert.equal(svgPanActive({ zoomScale: 1, contentSize: { width: 400, height: 218 }, layoutMeasurement: viewport }), false);
  assert.equal(svgPanActive({ zoomScale: 2, contentSize: viewport, layoutMeasurement: viewport }), true);
  assert.equal(svgPanActive({ zoomScale: 1, contentSize: { width: 430, height: 220 }, layoutMeasurement: viewport }), false);
  assert.equal(svgPanActive({ contentSize: { width: 700, height: 220 }, layoutMeasurement: viewport }), true);
  assert.equal(svgPanActive({ zoomScale: 1, contentSize: viewport, layoutMeasurement: viewport }), false);
});

test('Original-SVG bleibt auch im Dark Mode unverändert und Modern erhält dunkle Farben', () => {
  const original = svgDocument(graphic, 'original', 'fit', undefined, true);
  assert.equal(original.modernApplied, false);
  assert.doesNotMatch(original.html, /#1B1E22/);
  const fhemGraphic = { ...graphic, xml: '<svg width="800" height="400" data-origin="FHEM"><style>.SVGplot.l0{} .vgrid{} .hgrid{} .border{}</style></svg>' };
  const modern = svgDocument(fhemGraphic, 'modern', 'fit', undefined, true);
  assert.equal(modern.modernApplied, true);
  assert.match(modern.html, /background:#1B1E22/);
  assert.match(modern.html, /#DDE4EA/);
});

test('FHEM-Titel, Achsen, Legende und Messkurve behalten in allen Darstellungen ihre Originalkoordinaten', () => {
  const xml = `<svg width="800" height="600" data-origin="FHEM"><style>.SVGplot.l0{} .vgrid{} .hgrid{} .border{}</style>` +
    `<rect x="48" y="19.2" width="704" height="561.6" class="border"/>` +
    `<text id="svg_title" x="400" y="14.4" class="title" text-anchor="middle">AC Leistungen</text>` +
    `<text class="ylabel" transform="rotate(270,12,300)">Leistung</text>` +
    `<text x="48" y="590" class="ylabel">0</text>` +
    `<text line_id="line_0" x="56" y="616" class="legend">Bezug Netz</text>` +
    `<text line_id="line_1" x="56" y="632" class="legend">DC Leistungen</text>` +
    `<polyline class="SVGplot l0" points="48,500 400,200 752,300"/></svg>`;
  const fhem = { xml, width: 800, height: 600 };
  for (const mode of ['original', 'modern']) {
    for (const layout of ['fit', 'native']) {
      const viewport = { width: 400, height: 300 };
      const actual = svgDocument(fhem, mode, layout, viewport, mode === 'modern');
      assert.match(actual.html, /viewBox="0 0 800 600"/);
      assert.match(actual.html, /x="400" y="14.4" class="title"/);
      assert.match(actual.html, /transform="rotate\(270,12,300\)"/);
      assert.match(actual.html, /line_id="line_1" x="56" y="632"/);
      assert.match(actual.html, /points="48,500 400,200 752,300"/);
      assert.doesNotMatch(actual.html, /transform-box|transform:\s*scale/);
      assert.equal(inlineSvgHeight(fhem, 400), 310);
    }
  }
});
