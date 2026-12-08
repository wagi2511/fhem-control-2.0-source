import { useCallback, useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { describeFhemError } from '../services/fhem';
import { favoriteKey, resolveFavorite } from '../services/favorites';
import { demoLabel } from '../services/demoSource';
import type { Favorite } from '../services/favorites';
import { createSvgGeneration } from '../services/svgGeneration';
import { gridItemWidth } from '../services/responsiveLayout';
import type { PlotMode, Room, ServerConfig, SvgGraphic, SvgPlot } from '../types/fhem';
import { FhemSvg } from './FhemSvg';
import { useFhem } from './FhemProvider';
import { useTheme } from './theme';
import { useSvgAutoRefresh } from './useSvgAutoRefresh';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

type Preview = { plot?: SvgPlot; graphic?: SvgGraphic; error?: string };

export function FavoriteSvgPreviews({ favorites, rooms, config, serverId, height, offset, mode, active, renderDevice, renderControls }: {
  favorites: Favorite[]; rooms: Room[]; config: ServerConfig; serverId: string; height: number; offset: number; mode: PlotMode; active: boolean;
  renderDevice: (item: Favorite) => ReactNode;
  renderControls: (item: Favorite) => ReactNode;
}) {
  const { colors } = useTheme();
  const { language, t: translate } = useLanguage();
  const { dataSource, isDemo } = useFhem();
  const [result, setResult] = useState<{ source: string; previews: Record<string, Preview> }>({ source: '', previews: {} });
  const [width, setWidth] = useState(0);
  const refreshRef = useRef<(() => Promise<void>) | null>(null);
  const refresh = useCallback(() => refreshRef.current?.() ?? Promise.resolve(), []);
  const ids = JSON.stringify(favorites.filter((item) => item.kind === 'svg').map(favoriteKey).sort());
  const source = JSON.stringify([serverId, config.url, height, offset, ids]);

  useEffect(() => {
    if (!active || ids === '[]') return;
    const generation = createSvgGeneration();
    let running = false;
    const publish = (key: string, preview: Preview) => {
      if (generation.current) setResult((previous) => ({ source, previews: {
        ...(previous.source === source ? previous.previews : {}), [key]: preview,
      } }));
    };
    const load = async () => {
      if (running || !generation.current) return;
      running = true;
      // One discovery request per room and only one generated SVG at a time.
      const discovered = new Map<string, SvgPlot[]>();
      try {
        for (const item of favorites) {
          if (item.kind !== 'svg') continue;
          if (!generation.current) break;
          const key = favoriteKey(item);
          const match = resolveFavorite(item, serverId, rooms);
          if (!match) continue;
          try {
            if (!discovered.has(match.room.name)) {
              discovered.set(match.room.name, (await dataSource.getSvgPlots(match.room, generation.signal)).plots);
            }
            if (!generation.current) break;
            const plot = discovered.get(match.room.name)?.find((entry) => entry.deviceName === item.deviceName);
             if (!plot?.url) { publish(key, { error: translate('chartUnavailable') }); continue; }
            const graphic = await dataSource.getSvgGraphic(plot, generation.signal, height, offset);
            publish(key, { plot, graphic });
          } catch (error) {
            publish(key, { error: describeFhemError(error) });
          }
        }
      } finally {
        running = false;
      }
    };
    refreshRef.current = load;
    void load();
    return () => { generation.dispose(); refreshRef.current = null; };
    // ids changes only when the SVG favorites themselves change, not on reorder.
    // eslint-disable-next-line react-hooks/exhaustive-deps
   }, [active, ids, rooms, config, serverId, height, offset, source, language, translate, dataSource]);

  useSvgAutoRefresh(active && offset === 0 && ids !== '[]', refresh);

  return <View style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
    {favorites.map((item) => {
      const key = favoriteKey(item);
      const itemStyle = { width: width ? gridItemWidth(width, 430) : '100%' as const };
      if (item.kind === 'switch') return <View key={key} style={itemStyle}>{renderControls(item)}{renderDevice(item)}</View>;
      const preview = result.source === source ? result.previews[key] : undefined;
      const match = resolveFavorite(item, serverId, rooms);
       if (!match) return <View key={key} style={itemStyle}>{renderControls(item)}<Text style={{ color: colors.secondary }}>{translate('chartMissing')}</Text></View>;
       const rawTitle = match.device.alias?.trim() || match.device.name;
       const title = isDemo ? demoLabel(rawTitle, language) : rawTitle;
      return <View key={key} style={itemStyle}>
        {renderControls(item)}
        <View style={width && gridItemWidth(width, 430) < width ? undefined : styles.widePlot}>
           <FhemSvg key={offset} preview active={active} plot={preview?.plot ?? { deviceName: item.deviceName, title }} title={title}
             graphic={preview?.graphic} error={preview?.error && localizeDiagnostic(preview.error)} loading={active && !preview?.graphic && !preview?.error}
            queued={false} onReload={() => {}} onZoomChange={() => {}} mode={mode} />
        </View>
      </View>;
    })}
  </View>;
}

const styles = StyleSheet.create({ grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 }, widePlot: { marginHorizontal: -24 } });
