// FHEMWEB/SVG_showLog reads the plot position from `pos`, not from the
// standalone `zoom` and `off` query fields. FHEM applies the offset in units
// of the plot's own zoom (hour, day, week, month, year, ...).
export function svgUrlAtOffset(url: string, offset: number): string {
  if (!Number.isSafeInteger(offset) || offset > 0) throw new Error('Ungültiger Diagrammzeitraum.');
  const parsed = new URL(url);
  const position = new Map((parsed.searchParams.get('pos') ?? '').split(';').filter(Boolean).map((part) => {
    const [name, ...value] = part.split('=');
    return [name, value.join('=')] as const;
  }));
  const zoom = position.get('zoom') || parsed.searchParams.get('zoom') || 'day';
  position.set('zoom', zoom);
  position.set('off', String(offset));
  parsed.searchParams.set('pos', [...position].map(([name, value]) => `${name}=${value}`).join(';'));
  // Some FHEM URLs contain these redundant fields. Keep them consistent with pos.
  if (parsed.searchParams.has('zoom')) parsed.searchParams.set('zoom', zoom);
  if (parsed.searchParams.has('off')) parsed.searchParams.set('off', String(offset));
  return parsed.toString();
}
