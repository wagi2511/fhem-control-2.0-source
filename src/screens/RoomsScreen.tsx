import Ionicons from '@expo/vector-icons/Ionicons';
import { Link } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useFhem } from '../components/FhemProvider';
import { Page } from '../components/Page';
import { RoomIcon } from '../components/RoomIcon';
import { roomColumns, roomRows } from '../services/responsiveLayout';
import { demoLabel } from '../services/demoSource';
import { useTheme } from '../components/theme';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

export default function RoomsScreen() {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const { width } = useWindowDimensions();
  const columns = roomColumns(width);
  const { config, status, error, connectionUrl, rooms, isDemo, refresh } = useFhem();
  const busy = status === 'connecting' || status === 'loading';
  return (
    <Page>
      <View style={[styles.top, width < 480 && styles.narrowTop]}>
        <View style={[styles.heading, width < 480 && styles.narrowHeading]}>
          <Text style={[styles.eyebrow, { color: colors.accent }]}>FHEM CONTROL 2.0</Text>
           <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{t('rooms')}</Text>
        </View>
        <View style={[styles.navLinks, width < 480 && styles.narrowNavLinks]}>
          <Link href="/" asChild>
             <Pressable accessibilityRole="button" accessibilityLabel={t('openFavorites')} style={styles.settingsLink}>
               <Text style={[styles.settingsText, { color: colors.accent }]}>{t('favorites')}</Text>
            </Pressable>
          </Link>
          <Link href="/settings" asChild>
             <Pressable accessibilityRole="button" accessibilityLabel={t('openSettings')} style={styles.settingsLink}>
               <Text style={[styles.settingsText, { color: colors.accent }]}>{t('settings')}</Text>
            </Pressable>
          </Link>
        </View>
      </View>

      <View style={[styles.connection, { backgroundColor: colors.card }]}>
        <View style={[styles.connectionIcon, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="home-outline" size={23} color={colors.accent} />
        </View>
        <View style={styles.connectionText}>
          <Text style={[styles.server, { color: colors.text }]} numberOfLines={1}>{isDemo ? demoLabel(config.name, language) : config.name}</Text>
          <View style={styles.statusLine}>
            <View style={[styles.dot, { backgroundColor: status === 'online' ? colors.accent : colors.secondary }]} />
            <Text style={[styles.status, { color: colors.secondary }]}>
                {t(isDemo ? 'demoActive' : status === 'online' ? 'connected' : status === 'connecting' ? 'connecting' : status === 'loading' ? 'loadingFhem' : 'disconnected')}
            </Text>
          </View>
        </View>
        {busy ? <ActivityIndicator color={colors.accent} /> : isDemo ? <Text style={[styles.demo, { color: colors.secondary, backgroundColor: colors.muted }]}>{t('demoBadge')}</Text> : null}
      </View>
      {(error || busy) && (
        <View style={[styles.notice, { backgroundColor: colors.accentSoft }]}>
            <Text style={[styles.noticeText, { color: colors.text }]}>{error ? localizeDiagnostic(error) : t('loadingRooms')}</Text>
           {error && <Text selectable style={[styles.noticeText, { color: colors.secondary }]}>{t('addressUsed', { address: connectionUrl ? localizeDiagnostic(connectionUrl) : t('noRequest') })}</Text>}
           {error && <Pressable accessibilityRole="button" onPress={() => void refresh()}><Text style={[styles.retry, { color: colors.accent }]}>{t('retry')}</Text></Pressable>}
        </View>
      )}

      <View style={styles.sectionHeader}>
         <Text style={[styles.sectionTitle, { color: colors.text }]}>{t('allRooms')}</Text>
         <Text style={[styles.sectionHint, { color: colors.secondary }]}>{busy ? t('loading') : isDemo ? t('sampleData') : t('areas', { count: rooms.length })}</Text>
      </View>
       {!busy && rooms.length === 0 && <Text style={[styles.empty, { color: colors.secondary }]}>{t('noRooms')}</Text>}
      <View style={[styles.roomList, columns === 2 && styles.roomGrid, columns === 1 && { backgroundColor: colors.card }]}>
        {roomRows(rooms, columns).map((row, rowIndex) => (
          <View key={row[0].id} style={columns === 2 ? styles.roomGridRow : undefined}>
            {row.map((room) => (
              <View key={room.id} style={columns === 2 ? styles.roomGridCell : styles.roomCell}>
                <Link href={{ pathname: '/room/[id]', params: { id: room.id } }} asChild>
                    <Pressable accessibilityRole="button" accessibilityLabel={t('openRoom', { name: isDemo ? demoLabel(room.name, language) : room.name })}
                    style={[styles.roomRow, columns === 2 && { backgroundColor: colors.card, borderRadius: 16 }]}>
                    <View style={[styles.roomIcon, { backgroundColor: colors.muted }]}>
                      <RoomIcon type={room.icon} color={colors.accent} />
                    </View>
                    <View style={[styles.roomText, columns === 1 && rowIndex < rooms.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
                      <Text style={[styles.roomName, { color: colors.text }]}>{isDemo ? demoLabel(room.name, language) : room.name}</Text>
                      <Ionicons name="chevron-forward" size={18} color={colors.secondary} style={styles.chevron} />
                    </View>
                  </Pressable>
                </Link>
              </View>
            ))}
            {columns === 2 && row.length === 1 && <View style={styles.roomGridCell} />}
          </View>
        ))}
      </View>
        {isDemo && <Text style={[styles.footer, { color: colors.secondary }]}>{t('demoOfflineHint')}</Text>}
    </Page>
  );
}

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28 },
  narrowTop: { flexDirection: 'column', alignItems: 'stretch' },
  heading: { flex: 1 }, eyebrow: { fontSize: 11, letterSpacing: 2, fontWeight: '800', marginBottom: 8 },
  narrowHeading: { flex: 0 },
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -1.2 },
  navLinks: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end' },
  narrowNavLinks: { justifyContent: 'flex-start', marginTop: 8 },
  settingsLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12 },
  settingsText: { fontSize: 14, fontWeight: '600' },
  connection: { borderRadius: 24, padding: 18, flexDirection: 'row', alignItems: 'center' },
  connectionIcon: { width: 52, height: 52, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  connectionText: { flex: 1, marginLeft: 14 }, server: { fontSize: 17, fontWeight: '700', marginBottom: 5 },
  statusLine: { flexDirection: 'row', alignItems: 'center', gap: 7 }, dot: { width: 7, height: 7, borderRadius: 4 },
  status: { fontSize: 13 }, demo: { fontSize: 10, fontWeight: '800', letterSpacing: 0.5, paddingVertical: 6, paddingHorizontal: 8, borderRadius: 8 },
  sectionHeader: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 26, marginBottom: 16 },
  sectionTitle: { fontSize: 23, fontWeight: '700', letterSpacing: -0.5 }, sectionHint: { fontSize: 13 },
  roomList: { width: '100%', borderRadius: 22, overflow: 'hidden' },
  roomGrid: { gap: 12 },
  roomGridRow: { flexDirection: 'row', alignItems: 'stretch', gap: 16 },
  roomGridCell: { flex: 1, minWidth: 330 },
  roomCell: { width: '100%' },
  roomRow: { width: '100%', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 8, minHeight: 64 },
  roomIcon: { width: 40, height: 40, borderRadius: 13, alignItems: 'center', justifyContent: 'center', marginRight: 12, flexShrink: 0 },
  roomText: { flex: 1, minWidth: 0, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: 10 },
  roomName: { fontSize: 16, fontWeight: '600', flex: 1, minWidth: 0 },
  chevron: { flexShrink: 0 },
  footer: { textAlign: 'center', fontSize: 12, marginTop: 28 },
  notice: { borderRadius: 17, marginTop: 12, padding: 16, gap: 10 },
  noticeText: { fontSize: 13, lineHeight: 19 }, retry: { fontSize: 14, fontWeight: '700' },
  empty: { fontSize: 14, paddingVertical: 16 },
});

