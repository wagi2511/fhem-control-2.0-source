import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { ViewInstance } from 'react-native';
import { displayedSwitchState, isSwitchDevice } from '../services/switchDevices';
import { demoLabel } from '../services/demoSource';
import { gridItemWidth } from '../services/responsiveLayout';
import type { Device, ServerConfig } from '../types/fhem';
import { useFavorites } from './FavoritesProvider';
import { useFhem } from './FhemProvider';
import { usePageVisible } from './Page';
import { useSwitchPolling } from './SwitchPollingProvider';
import { useTheme } from './theme';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';
import { messages } from '../i18n/messages';

const switchOn = '#198754';
const switchOff = '#777777';

export function SwitchDeviceCard({ device, config, canControl, active, favorite, onToggleFavorite }: {
  device: Device; config: ServerConfig; canControl: boolean; active: boolean; favorite?: boolean; onToggleFavorite?: () => void;
}) {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { width: windowWidth } = useWindowDimensions();
  const polling = useSwitchPolling();
  const { isDemo, dataSource } = useFhem();
  const card = useRef<ViewInstance>(null);
  const { visible, check } = usePageVisible(card, active);
  const [latest, setLatest] = useState(device);
  const [unknown, setUnknown] = useState(false);
  const [stale, setStale] = useState(false);
  const [pollError, setPollError] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pending = useRef(false);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; request.current?.abort(); };
  }, []);
  useEffect(() => { if (!canControl) request.current?.abort(); }, [canControl]);
  useEffect(() => { if (isDemo) setLatest(device); }, [device, isDemo]);
  useEffect(() => {
    if (isDemo || !visible || !canControl) return;
    return polling.subscribe(device.name, (update) => {
      setStale(update.stale);
      setPollError(!!update.error);
      if (update.device) { setLatest(update.device); setUnknown(false); }
    });
  }, [isDemo, visible, canControl, device.name, polling]);
  // Keep the last FHEM-confirmed position visible while a request is pending.
  const state = displayedSwitchState(latest, canControl, isDemo, visible, stale, unknown, busy);
  const alias = latest.alias?.trim() || device.alias?.trim();
  const name = isDemo ? demoLabel(alias || device.name, language) : alias || device.name;

  const run = (target?: 'on' | 'off') => {
    if (!canControl || pending.current) return;
    pending.current = true;
    if (!isDemo) polling.beginSwitch(device.name);
    setBusy(true);
    setUnknown(true);
    setError(null);
    const controller = new AbortController();
    request.current = controller;
    void Promise.resolve().then(() => {
      if (controller.signal.aborted) throw new Error('Anfrage abgebrochen.');
      return target ? dataSource.switchDevice(latest, target, controller.signal) : dataSource.refreshDevice(latest, controller.signal);
    }).then((updated) => {
      if (mounted.current && !controller.signal.aborted) { setLatest(updated); setUnknown(false); }
      if (!isDemo) polling.endSwitch(device.name, controller.signal.aborted ? undefined : updated);
    }).catch((cause: unknown) => {
      if (!isDemo) polling.endSwitch(device.name);
       if (mounted.current) setError(controller.signal.aborted ? t('abortedConnection')
         : cause instanceof Error ? cause.message : t('fhemRequestFailed'));
    }).finally(() => {
      pending.current = false;
      if (mounted.current) setBusy(false);
      if (request.current === controller) request.current = null;
    });
  };

  return (
    <View ref={card} collapsable={false} onLayout={check} style={[styles.card, { backgroundColor: colors.card }]}>
      <View style={styles.label}>
        <Text style={[styles.title, { color: colors.text }]} numberOfLines={windowWidth >= 700 ? undefined : alias ? 2 : 1}>{name}</Text>
        <View style={styles.stateRow}>
          <Text style={[styles.state, { color: state === 'on' && !busy ? colors.accent : colors.secondary }]}>
             {t(busy ? 'checking' : error?.startsWith(messages.de.stateUnconfirmed) ? 'stateUnconfirmed' : state === 'unknown' ? 'unknownState' : state === 'on' ? 'on' : 'off')}
          </Text>
           <Pressable accessibilityRole="button" accessibilityLabel={t('checkDeviceState', { name })} disabled={!canControl || busy} onPress={() => run()} style={styles.refresh}>
            {busy ? <ActivityIndicator size="small" color={colors.accent} />
              : <Ionicons name="refresh-outline" size={18} color={canControl ? colors.accent : colors.secondary} />}
          </Pressable>
        </View>
         {error && <Text style={[styles.error, { color: colors.secondary }]}>{localizeDiagnostic(error)}</Text>}
         {pollError && !error && <Text style={[styles.error, { color: colors.secondary }]}>{t('pollingFailed')}</Text>}
      </View>
       {onToggleFavorite && <Pressable accessibilityRole="button" accessibilityLabel={t(favorite ? 'removeFavorite' : 'addFavorite', { name })}
        onPress={onToggleFavorite} style={styles.refresh}>
        <Ionicons name={favorite ? 'star' : 'star-outline'} size={20} color={colors.accent} />
      </Pressable>}
      {state === 'unknown' ? (
         <View accessibilityLabel={t('unknownState')} style={[styles.unknown, { backgroundColor: colors.muted }]}>
          <Text style={{ color: colors.secondary }}>?</Text>
        </View>
      ) : (
        <Pressable accessibilityRole="switch" accessibilityLabel={name}
          accessibilityState={{ checked: state === 'on', disabled: !canControl || busy || !isSwitchDevice(latest) }}
          disabled={!canControl || busy || !isSwitchDevice(latest)}
          onPress={() => run(state === 'on' ? 'off' : 'on')} style={styles.switchTouch}>
          <View style={[styles.switchTrack, state === 'on' ? styles.switchTrackOn : styles.switchTrackOff,
            { backgroundColor: state === 'on' ? switchOn : switchOff }]}>
            <View style={styles.switchThumb} />
          </View>
        </Pressable>
      )}
    </View>
  );
}

export function SwitchDevicesSection({ devices, config, canControl, active, serverId, roomName }: {
  devices: Device[]; config: ServerConfig; canControl: boolean; active: boolean; serverId: string; roomName: string;
}) {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { isDemo } = useFhem();
  const favorites = useFavorites();
  const [width, setWidth] = useState(0);
  const groups = new Map<string, Device[]>();
  for (const device of devices.filter(isSwitchDevice)) {
     const group = device.group?.split(',')[0]?.trim() || t('otherDevices');
    groups.set(group, [...(groups.get(group) ?? []), device]);
  }
  if (groups.size === 0) return null;

  return (
    <View style={styles.section} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
       <Text style={[styles.heading, { color: colors.text }]}>{t('devices')}</Text>
      {[...groups].map(([group, items]) => (
        <View key={group}>
           {group !== t('otherDevices') && <Text style={[styles.group, { color: colors.secondary }]}>{isDemo ? demoLabel(group, language) : group}</Text>}
          <View style={styles.grid}>{items.map((device) => {
            const target = { serverId, roomName, kind: 'switch' as const, deviceName: device.name, label: device.alias?.trim() || device.name };
            return <View key={device.name} style={{ width: width ? gridItemWidth(width, 330) : '100%' }}><SwitchDeviceCard device={device} config={config} canControl={canControl} active={active}
              favorite={favorites.contains(target)} onToggleFavorite={favorites.ready && !favorites.busy && !favorites.error ? () => void favorites.toggle(target) : undefined} /></View>;
          })}</View>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginTop: 20 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16 },
  heading: { fontSize: 20, fontWeight: '700', marginBottom: 10 },
  group: { fontSize: 13, fontWeight: '600', marginBottom: 7, marginTop: 6 },
  card: { borderRadius: 16, paddingHorizontal: 14, paddingVertical: 9, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 64 },
  label: { flex: 1, minWidth: 0 },
  title: { fontSize: 15, fontWeight: '600', lineHeight: 20 },
  stateRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 44 },
  state: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  error: { fontSize: 12, marginTop: 5 },
  refresh: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  switchTouch: { width: 56, height: 44, alignItems: 'center', justifyContent: 'center' },
  switchTrack: { width: 54, height: 32, borderRadius: 16, paddingHorizontal: 3, flexDirection: 'row', alignItems: 'center' },
  switchTrackOn: { justifyContent: 'flex-end' },
  switchTrackOff: { justifyContent: 'flex-start' },
  switchThumb: { width: 26, height: 26, borderRadius: 13, backgroundColor: '#FFFFFF' },
  unknown: { width: 48, height: 30, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
