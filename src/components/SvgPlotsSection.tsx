import Ionicons from '@expo/vector-icons/Ionicons';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { describeFhemError } from '../services/fhem';
import { createSvgGeneration } from '../services/svgGeneration';
import { demoLabel } from '../services/demoSource';
import { gridItemWidth } from '../services/responsiveLayout';
import type { PlotMode, Room, ServerConfig, SvgGraphic, SvgPlot, SvgPlotDiscovery } from '../types/fhem';
import { FhemSvg } from './FhemSvg';
import { useFavorites } from './FavoritesProvider';
import { useFhem } from './FhemProvider';
import { useTheme } from './theme';
import { useSvgAutoRefresh } from './useSvgAutoRefresh';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

type PlotEntry = { graphic?: SvgGraphic; error?: string; status: 'queued' | 'loading' | 'done' | 'error' };

export function SvgPlotsSection({ room, config, serverId, mode, height, offset, onZoomChange }: {
  room: Room; config: ServerConfig; serverId: string; mode: PlotMode; height: number; offset: number;
  onZoomChange: (deviceName: string, zoomed: boolean) => void;
}) {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const favorites = useFavorites();
  const { dataSource, isDemo } = useFhem();
  const [result, setResult] = useState<SvgPlotDiscovery | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [revision, setRevision] = useState(0);
  const [width, setWidth] = useState(0);
  const [entries, setEntries] = useState<{ source: SvgPlotDiscovery | null; byName: Record<string, PlotEntry> }>({ source: null, byName: {} });
  const enqueueRef = useRef<((plot: SvgPlot) => void) | null>(null);
  const refreshAllRef = useRef<(() => Promise<void>) | null>(null);
  const refreshAll = useCallback(() => refreshAllRef.current?.() ?? Promise.resolve(), []);

  useEffect(() => {
    const generation = createSvgGeneration();
    dataSource.getSvgPlots(room, generation.signal).then((discovery) => {
      if (generation.current) { setResult(discovery); setError(null); }
    }).catch((cause: unknown) => {
      if (generation.current) setError(describeFhemError(cause));
    });
    return () => generation.dispose();
  }, [room, dataSource, revision]);

  useEffect(() => {
    if (!result) return;
    const generation = createSvgGeneration();
    let running = false;
    let currentName: string | undefined;
    const queue = result.plots.filter((plot) => !!plot.url);
    const updateEntry = (name: string, entry: PlotEntry) => setEntries((previous) => {
      const byName = previous.source === result ? previous.byName : {};
      return { source: result, byName: { ...byName, [name]: {
        ...(entry.status === 'loading' || entry.status === 'queued' ? { graphic: byName[name]?.graphic } : {}), ...entry,
      } } };
    });

    const processQueue = async () => {
      if (running) return;
      running = true;
      // Start after the effect has installed its cleanup and avoid a synchronous
      // state update during effect setup.
      await Promise.resolve();
      try {
        while (generation.current && queue.length > 0) {
          const plot = queue.shift()!;
          currentName = plot.deviceName;
          updateEntry(plot.deviceName, { status: 'loading' });
          try {
            const graphic = await dataSource.getSvgGraphic(plot, generation.signal, height, offset);
            if (generation.current) updateEntry(plot.deviceName, { status: 'done', graphic });
          } catch (cause: unknown) {
            if (generation.current) updateEntry(plot.deviceName, { status: 'error', error: describeFhemError(cause) });
          }
          currentName = undefined;
        }
      } finally {
        running = false;
        if (generation.current && queue.length > 0) void processQueue();
      }
    };

    const enqueue = (plot: SvgPlot) => {
      if (!generation.current || !plot.url || currentName === plot.deviceName || queue.some((item) => item.deviceName === plot.deviceName)) return;
      queue.push(plot);
      updateEntry(plot.deviceName, { status: 'queued' });
      void processQueue();
    };
    enqueueRef.current = enqueue;
    refreshAllRef.current = () => {
      if (!generation.current || running || queue.length > 0) return Promise.resolve();
      queue.push(...result.plots.filter((plot) => !!plot.url));
      return processQueue();
    };
    void processQueue();
    return () => {
      generation.dispose();
      queue.length = 0;
      if (enqueueRef.current === enqueue) enqueueRef.current = null;
      refreshAllRef.current = null;
    };
  }, [result, dataSource, height, offset]);

  useSvgAutoRefresh(!!result && offset === 0, refreshAll);

  const reload = () => {
    setResult(null);
    setError(null);
    setRevision((current) => current + 1);
  };

  let previousGroup: string | undefined;
  return (
    <>
      <View style={styles.sectionHeader}>
         <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('diagrams')}</Text>
         <Pressable accessibilityRole="button" accessibilityLabel={t('refreshChart')} onPress={reload} style={styles.refresh}>
          <Ionicons name="refresh-outline" size={19} color={colors.accent} />
           <Text style={[styles.refreshText, { color: colors.accent }]}>{t('refresh')}</Text>
        </Pressable>
      </View>
       {!result && !error && <View style={styles.loading}><ActivityIndicator color={colors.accent} /><Text style={{ color: colors.secondary }}>{t('loadingCharts')}</Text></View>}
       {error && <Text style={[styles.notice, { color: colors.secondary }]}>{localizeDiagnostic(error)}</Text>}
       {result?.warning && <Text style={[styles.notice, { color: colors.secondary }]}>{localizeDiagnostic(result.warning)}</Text>}
      <View style={styles.grid} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>{result?.plots.map((plot) => {
        const target = { serverId, roomName: room.name, kind: 'svg' as const, deviceName: plot.deviceName, label: plot.title };
        const showGroup = !!plot.group && plot.group !== previousGroup;
         const title = isDemo ? demoLabel(plot.title, language) : plot.title;
        const entry = entries.source === result ? entries.byName[plot.deviceName] : undefined;
        previousGroup = plot.group;
        return (
          <View key={plot.deviceName} style={{ width: width ? gridItemWidth(width, 430) : '100%' }}>
           {showGroup && <Text style={[styles.groupTitle, { color: colors.secondary }]}>{isDemo ? demoLabel(plot.group!, language) : plot.group}</Text>}
            <FhemSvg key={revision} plot={plot} title={title} graphic={entry?.graphic} error={entry?.error ?? plot.error}
              loading={entry?.status === 'loading' && !entry.graphic} queued={(entry?.status === 'queued' && !entry.graphic) || !entry && !!plot.url}
              onReload={() => enqueueRef.current?.(plot)} onZoomChange={onZoomChange} mode={mode}
              favorite={favorites.contains(target)} onToggleFavorite={favorites.ready && !favorites.busy && !favorites.error ? () => void favorites.toggle(target) : undefined} />
          </View>
        );
      })}</View>
       {result?.plots.length === 0 && <Text style={[styles.notice, { color: colors.secondary }]}>{t('noCharts')}</Text>}
    </>
  );
}

const styles = StyleSheet.create({
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12, marginBottom: 8, paddingHorizontal: 24 },
  sectionTitle: { fontSize: 20, fontWeight: '700' },
  refresh: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 44 },
  refreshText: { fontSize: 14, fontWeight: '600' },
  loading: { minHeight: 100, alignItems: 'center', justifyContent: 'center', gap: 10 },
  notice: { fontSize: 13, lineHeight: 19, marginBottom: 14, marginHorizontal: 24 },
  groupTitle: { fontSize: 13, fontWeight: '600', marginBottom: 6, marginTop: 8, marginHorizontal: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
});
