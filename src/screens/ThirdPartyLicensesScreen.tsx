import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BackHeader } from '../components/BackHeader';
import { useTheme } from '../components/theme';
import { filterThirdPartyLicenses, thirdPartyLicenses } from '../services/thirdPartyLicenses';
import type { ThirdPartyLicenseComponent } from '../services/thirdPartyLicenses';
import { useLanguage } from '../i18n/LanguageProvider';
import type { MessageKey } from '../i18n/messages';

const sourceLabel: Record<ThirdPartyLicenseComponent['licenseTextSource'], MessageKey | null> = {
  package: null,
  'repository-sibling': 'sourceRepository',
  'platform-sibling': 'sourcePlatform',
  'manual-upstream': 'sourceManual',
  'not-found': 'sourceMissing',
};

export default function ThirdPartyLicensesScreen() {
  const { colors } = useTheme();
  const { language, t } = useLanguage();
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<ThirdPartyLicenseComponent | null>(null);
  const filtered = useMemo(() => filterThirdPartyLicenses(thirdPartyLicenses.components, query), [query]);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
      <View style={styles.content}>
         <BackHeader label={t('settings')} compact />
         <Text style={[styles.title, { color: colors.text }]}>{t('thirdPartyLicenses')}</Text>
        <Text style={[styles.subtitle, { color: colors.secondary }]}>
           {t('licenseSummary', { count: thirdPartyLicenses.totalComponents, date: new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(new Date(thirdPartyLicenses.generatedAt)) })}
        </Text>
        <Text style={[styles.notice, { color: colors.secondary }]}>{thirdPartyLicenses.scopeNote}</Text>
         <TextInput accessibilityLabel={t('licenseSearch')} style={[styles.search, { backgroundColor: colors.card, color: colors.text }]}
           placeholder={t('licenseSearch')} placeholderTextColor={colors.secondary} value={query} onChangeText={setQuery}
          autoCapitalize="none" autoCorrect={false} />
      </View>
      <FlatList
        data={filtered}
        keyExtractor={(item) => `${item.kind ?? 'package'}:${item.name}@${item.version}`}
        contentContainerStyle={styles.listContent}
         ListEmptyComponent={<Text style={[styles.empty, { color: colors.secondary }]}>{t('noResults')}</Text>}
        renderItem={({ item }) => (
           <Pressable accessibilityRole="button" accessibilityLabel={t('licenseA11y', { name: item.name, version: item.version, license: item.license })}
            onPress={() => setSelected(item)} style={[styles.row, { borderBottomColor: colors.line }]}>
            <View style={styles.rowText}>
              <Text style={[styles.rowName, { color: colors.text }]} numberOfLines={1}>{item.name}</Text>
               <Text style={[styles.rowVersion, { color: colors.secondary }]} numberOfLines={1}>{t('versionValue', { version: item.version })}</Text>
            </View>
            <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}>
              <Text style={[styles.badgeText, { color: colors.accent }]} numberOfLines={1}>{item.license}</Text>
            </View>
          </Pressable>
        )}
      />
      <Modal visible={!!selected} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelected(null)}>
        <SafeAreaView style={[styles.safe, { backgroundColor: colors.background }]} edges={['top', 'bottom']}>
          <View style={styles.detailHeader}>
            <View style={styles.detailHeading}>
              <Text style={[styles.title, { color: colors.text }]} numberOfLines={1}>{selected?.name}</Text>
               <Text style={[styles.subtitle, { color: colors.secondary }]}>{t('versionValue', { version: selected?.version ?? '' })} · {selected?.license}</Text>
            </View>
             <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={() => setSelected(null)} style={styles.closeButton}>
               <Text style={{ color: colors.accent, fontWeight: '600' }}>{t('close')}</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={styles.licenseTextContent}>
            {selected && sourceLabel[selected.licenseTextSource] &&
               <Text style={[styles.notice, { color: colors.secondary }]}>{t(sourceLabel[selected.licenseTextSource]!)}</Text>}
            {selected?.licenseText
              ? <Text style={[styles.licenseText, { color: colors.text }]} selectable>{selected.licenseText}</Text>
               : <Text style={[styles.notice, { color: colors.secondary }]}>{t('licenseMissing')}</Text>}
            {selected?.noticeText && <>
              <Text style={[styles.noticeHeading, { color: colors.text }]}>NOTICE</Text>
              <Text style={[styles.licenseText, { color: colors.text }]} selectable>{selected.noticeText}</Text>
            </>}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  content: { paddingHorizontal: 24, paddingTop: 8 },
  title: { fontSize: 27, fontWeight: '700', letterSpacing: -0.5, lineHeight: 33 },
  subtitle: { fontSize: 13, marginTop: 6, marginBottom: 14, lineHeight: 18 },
  search: { minHeight: 44, borderRadius: 12, paddingHorizontal: 14, marginBottom: 10 },
  listContent: { paddingHorizontal: 24, paddingBottom: 44 },
  empty: { fontSize: 14, paddingVertical: 20, textAlign: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 56, borderBottomWidth: 1, gap: 10 },
  rowText: { flex: 1 },
  rowName: { fontSize: 15, fontWeight: '600' },
  rowVersion: { fontSize: 12, marginTop: 2 },
  badge: { borderRadius: 10, paddingHorizontal: 10, paddingVertical: 6, maxWidth: 150 },
  badgeText: { fontSize: 12, fontWeight: '600' },
  detailHeader: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', paddingHorizontal: 24, paddingTop: 12, gap: 12 },
  detailHeading: { flex: 1 },
  closeButton: { minHeight: 44, justifyContent: 'center' },
  licenseTextContent: { paddingHorizontal: 24, paddingTop: 10, paddingBottom: 44, gap: 16 },
  licenseText: { fontSize: 13, lineHeight: 19, fontFamily: 'Menlo', marginBottom: 4 },
  notice: { fontSize: 13, lineHeight: 19 },
  noticeHeading: { fontSize: 13, fontWeight: '700', marginTop: 8 },
});
