import Ionicons from '@expo/vector-icons/Ionicons';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '../components/BackHeader';
import { useFhem } from '../components/FhemProvider';
import { Page } from '../components/Page';
import { SvgPlotsSection } from '../components/SvgPlotsSection';
import { SvgPeriodControls } from '../components/SvgPeriodControls';
import { SwitchDevicesSection } from '../components/SwitchDevicesSection';
import { useTheme } from '../components/theme';
import { useAppForeground } from '../components/useAppForeground';
import { isSwitchDevice } from '../services/switchDevices';
import { demoLabel } from '../services/demoSource';
import { resolveRoomPlotMode } from '../services/svgSettings';
import type { PlotMode } from '../types/fhem';
import { useLanguage } from '../i18n/LanguageProvider';

export default function RoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isFocused = useIsFocused();
  const foreground = useAppForeground();
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { rooms, isDemo, config, plotMode, plotHeight, svgReady, status, activeProfileId } = useFhem();
  // A room-only override is never persisted. A new global mode or server
  // selection takes precedence over any override from the previous view.
  const [modeOverride, setModeOverride] = useState<{ globalMode: PlotMode; mode: PlotMode; serverId: string } | null>(null);
  const mode = resolveRoomPlotMode(plotMode, modeOverride, activeProfileId);
  const [period, setPeriod] = useState({ serverId: activeProfileId, offset: 0 });
  const offset = period.serverId === activeProfileId ? period.offset : 0;
  const [zoomedPlots, setZoomedPlots] = useState<string[]>([]);
  const onPlotZoomChange = useCallback((deviceName: string, zoomed: boolean) => {
    setZoomedPlots((current) => zoomed
      ? current.includes(deviceName) ? current : [...current, deviceName]
      : current.includes(deviceName) ? current.filter((name) => name !== deviceName) : current);
  }, []);
  const room = rooms.find((item) => item.id === id);
  const hasSvg = !!room?.devices.some((device) => device.type === 'SVG');
  const hasSwitches = !!room?.devices.some(isSwitchDevice);
  const busy = status === 'connecting' || status === 'loading';

  return (
    <Page compact scrollEnabled={zoomedPlots.length === 0}>
       <BackHeader label={t('rooms')} compact />
      {!room ? (
        <View style={[styles.card, { backgroundColor: colors.card }]}>
           <Text style={[styles.title, { color: colors.text }]}>{t(busy ? 'establishingConnection' : 'roomNotFound')}</Text>
          <Text style={[styles.description, { color: colors.secondary }]}>
             {t(busy ? 'loadingRoomDevices' : 'roomGone')}
          </Text>
        </View>
      ) : (
        <>
          <Text style={[styles.title, { color: colors.text }]}>{isDemo ? demoLabel(room.name, language) : room.name}{isDemo ? ` · ${t('demoBadge')}` : ''}</Text>
          {isDemo && room.devices.filter((device) => device.type !== 'SVG' && !isSwitchDevice(device)).map((device) =>
            <View key={device.name} style={[styles.readingCard, { backgroundColor: colors.card }]}>
              <Text style={{ color: colors.secondary, fontSize: 14 }}>{demoLabel(device.alias ?? device.name, language)}</Text>
              <Text style={{ color: colors.text, fontSize: 19, fontWeight: '700' }}>
                {device.readings.map((reading) => `${reading.value} ${reading.unit ?? ''}`.trim()).join(' · ')}
              </Text>
            </View>)}
          {isFocused && foreground && hasSvg && svgReady && (
            <View style={styles.widePlots}>
              <View style={styles.modeRow}>
                {(['original', 'modern'] as const).map((option) => (
                  <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: mode === option }}
                    onPress={() => setModeOverride({ globalMode: plotMode, mode: option, serverId: activeProfileId })} style={[styles.modeButton, { backgroundColor: mode === option ? colors.accentSoft : colors.card }]}>
                     <Text style={{ color: mode === option ? colors.accent : colors.secondary }}>{t(option)}</Text>
                  </Pressable>
                ))}
              </View>
              <SvgPeriodControls offset={offset} onChange={(next) => setPeriod({ serverId: activeProfileId, offset: next })} inset />
              <SvgPlotsSection key={`${activeProfileId}:${room.id}:${plotHeight}:${offset}`} room={room} config={config} serverId={activeProfileId} mode={mode}
                height={plotHeight} offset={offset} onZoomChange={onPlotZoomChange} />
            </View>
          )}
          {isFocused && <SwitchDevicesSection key={`${activeProfileId}:${room.id}`} devices={room.devices} config={config}
            canControl={status === 'online'} active={isFocused && foreground} serverId={activeProfileId} roomName={room.name} />}
          {!hasSvg && !hasSwitches && (
            <View style={[styles.emptyCard, { backgroundColor: colors.card }]}>
              <Ionicons name="analytics-outline" size={28} color={colors.secondary} />
              <Text style={[styles.emptyText, { color: colors.secondary }]}>
                  {t('emptyRoom')}
              </Text>
            </View>
          )}
        </>
      )}
    </Page>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.5, lineHeight: 33 },
  description: { fontSize: 14, marginTop: 8 },
  card: { borderRadius: 22, padding: 18, marginBottom: 12 },
  widePlots: { marginHorizontal: -24 },
  modeRow: { flexDirection: 'row', gap: 8, paddingHorizontal: 24, marginTop: 14 },
  modeButton: { minHeight: 44, paddingHorizontal: 18, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  emptyCard: { borderRadius: 18, padding: 24, marginTop: 18, alignItems: 'center', gap: 12 },
  emptyText: { fontSize: 14, lineHeight: 21, textAlign: 'center' },
  readingCard: { borderRadius: 16, padding: 16, marginTop: 10, gap: 4 },
});

