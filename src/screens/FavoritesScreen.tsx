import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { FavoriteSvgPreviews } from '../components/FavoriteSvgPreviews';
import { useFavorites } from '../components/FavoritesProvider';
import { useFhem } from '../components/FhemProvider';
import { Page } from '../components/Page';
import { SwitchDeviceCard } from '../components/SwitchDevicesSection';
import { SvgPeriodControls } from '../components/SvgPeriodControls';
import { useTheme } from '../components/theme';
import { useAppForeground } from '../components/useAppForeground';
import { favoriteKey, favoritesForServer, resolveFavorite } from '../services/favorites';
import { demoLabel } from '../services/demoSource';
import type { Favorite } from '../services/favorites';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

export default function FavoritesScreen() {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const focused = useIsFocused();
  const foreground = useAppForeground();
  const { items, ready, busy: saving, error: favoritesError, toggle, move } = useFavorites();
  const { activeProfileId, config, rooms, status, isDemo, plotMode, plotHeight, svgReady } = useFhem();
  const favorites = favoritesForServer(items, activeProfileId);
  const [period, setPeriod] = useState({ serverId: activeProfileId, offset: 0 });
  const offset = period.serverId === activeProfileId ? period.offset : 0;
  const online = status === 'online';

  const controls = (item: Favorite) => {
    const position = favorites.findIndex((entry) => favoriteKey(entry) === favoriteKey(item));
    const label = isDemo ? demoLabel(item.label, language) : item.label;
    return <View style={[styles.controls, { backgroundColor: colors.card }]}>
       <Text style={[styles.caption, { color: colors.secondary }]} numberOfLines={1}>{isDemo ? demoLabel(item.roomName, language) : item.roomName} · {t(item.kind === 'svg' ? 'chart' : 'device')}</Text>
       <Pressable accessibilityRole="button" accessibilityLabel={t('moveUp', { name: label })} disabled={!ready || saving || !!favoritesError || position <= 0}
        onPress={() => void move(item, -1)} style={styles.button}>
        <Ionicons name="arrow-up" size={19} color={position <= 0 ? colors.secondary : colors.accent} />
      </Pressable>
       <Pressable accessibilityRole="button" accessibilityLabel={t('moveDown', { name: label })} disabled={!ready || saving || !!favoritesError || position >= favorites.length - 1}
        onPress={() => void move(item, 1)} style={styles.button}>
        <Ionicons name="arrow-down" size={19} color={position >= favorites.length - 1 ? colors.secondary : colors.accent} />
      </Pressable>
       <Pressable accessibilityRole="button" accessibilityLabel={t('removeFavorite', { name: label })} disabled={!ready || saving || !!favoritesError}
        onPress={() => void toggle(item)} style={styles.button}>
        <Ionicons name="star" size={20} color={colors.accent} />
      </Pressable>
    </View>;
  };

  return <Page>
    <View style={[styles.header, width < 480 && styles.narrowHeader]}>
      <View style={[styles.heading, width < 480 && styles.narrowHeading]}>
        <Text style={[styles.eyebrow, { color: colors.accent }]}>FHEM CONTROL 2.0</Text>
         <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{t('favorites')}{isDemo ? ` · ${t('demoBadge')}` : ''}</Text>
      </View>
       <Link href="/settings" asChild><Pressable accessibilityRole="button" style={styles.nav}><Text style={{ color: colors.accent }}>{t('settings')}</Text></Pressable></Link>
    </View>
    <View style={styles.navRow}>
      <Link href="/rooms" asChild><Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.nav, { backgroundColor: colors.card }])}>
         <Text style={{ color: colors.accent }}>{t('roomsOpen')}</Text>
      </Pressable></Link>
      <Text style={[styles.serverName, { color: colors.secondary }]} numberOfLines={1}>{isDemo ? demoLabel(config.name, language) : config.name}</Text>
    </View>
     {!ready && <Text style={{ color: colors.secondary }}>{t('favoritesLoading')}</Text>}
     {favoritesError && <Text style={[styles.notice, { color: colors.secondary }]}>{localizeDiagnostic(favoritesError)}</Text>}
    {ready && !favorites.length && <View style={[styles.empty, { backgroundColor: colors.card }]}>
      <Ionicons name="star-outline" size={32} color={colors.secondary} />
       <Text style={{ color: colors.text }}>{t('noFavorites')}</Text>
       <Text style={{ color: colors.secondary }}>{t('favoritesHint')}</Text>
    </View>}
    {ready && !online && !!favorites.length && <Text style={[styles.notice, { color: colors.secondary }]}>
       {t(status === 'connecting' || status === 'loading' ? 'serverLoading' : 'serverDisconnected')}
    </Text>}
    {ready && online && svgReady && favorites.some((item) => item.kind === 'svg') &&
      <SvgPeriodControls offset={offset} onChange={(next) => setPeriod({ serverId: activeProfileId, offset: next })} />}
    {ready && online && svgReady && <FavoriteSvgPreviews key={`${activeProfileId}:${plotHeight}`} favorites={favorites} rooms={rooms}
      config={config} serverId={activeProfileId} height={plotHeight} offset={offset} mode={plotMode} active={focused && foreground}
      renderControls={controls} renderDevice={(item) => {
        const match = resolveFavorite(item, activeProfileId, rooms);
        return match ? <SwitchDeviceCard key={favoriteKey(item)} device={match.device} config={config} canControl={online} active={focused && foreground} />
           : <Text style={[styles.notice, { color: colors.secondary }]}>{t('deviceUnavailable')}</Text>;
      }} />}
  </Page>;
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 18 },
  narrowHeader: { flexDirection: 'column', alignItems: 'flex-start' },
  heading: { flex: 1 }, eyebrow: { fontSize: 11, letterSpacing: 2, fontWeight: '800', marginBottom: 8 },
  narrowHeading: { flex: 0 },
  title: { fontSize: 34, fontWeight: '700' },
  navRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 22, gap: 10 },
  serverName: { flexShrink: 1 },
  nav: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 10, borderRadius: 12 },
  empty: { borderRadius: 18, padding: 24, gap: 12 },
  notice: { fontSize: 13, paddingVertical: 12 },
  controls: { borderRadius: 14, flexDirection: 'row', alignItems: 'center', paddingLeft: 10, marginBottom: 4 },
  caption: { flex: 1, fontSize: 12 },
  button: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
});
