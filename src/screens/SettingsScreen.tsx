import Ionicons from '@expo/vector-icons/Ionicons';
import * as Application from 'expo-application';
import { Link } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { BackHeader } from '../components/BackHeader';
import { BackupSettings } from '../components/BackupSettings';
import { useFhem } from '../components/FhemProvider';
import { Page } from '../components/Page';
import { ServerManager } from '../components/ServerManager';
import { useTheme } from '../components/theme';
import { appLicenseStatus } from '../services/appLicense';
import type { ThemeMode } from '../services/themeMode';
import { plotHeightOptions } from '../services/svgSettings';
import { thirdPartyLicenses } from '../services/thirdPartyLicenses';
import type { PlotMode } from '../types/fhem';
import { useLanguage } from '../i18n/LanguageProvider';
import { useLocalData } from '../components/LocalDataProvider';
import { confirmLocalDataDeletion } from '../services/localData';

const themeOptions: ThemeMode[] = ['light', 'dark', 'automatic'];
const privacyPolicyUrl = 'https://wagi2511.github.io/fhem-control-privacy/';

export default function SettingsScreen() {
  const { t } = useLanguage();
  const { phase: deletionPhase, failedKeys, cacheFailed, deleteAll } = useLocalData();
  const { colors, mode: themeMode, ready: themeReady, changeMode } = useTheme();
  const { profiles, activeProfileId, ready, status, isDemo, enterDemo, exitDemo, selectServer, addServer, updateServer, removeServer,
    plotMode, plotHeight, svgReady, changePlotMode, changePlotHeight } = useFhem();
  const [themeBusy, setThemeBusy] = useState(false);
  const [svgBusy, setSvgBusy] = useState(false);
  const [imported, setImported] = useState<{ activeId: string; revision: number } | null>(null);

  const onThemeChange = async (next: ThemeMode) => {
    if (!themeReady || themeBusy || next === themeMode) return;
    setThemeBusy(true);
    try {
      await changeMode(next);
    } catch {
      Alert.alert(t('appearance'), t('saveFailed'));
    } finally {
      setThemeBusy(false);
    }
  };

  const switching = status === 'connecting' || status === 'loading';

  const changeSvgSetting = async (update: () => Promise<void>) => {
    if (svgBusy) return;
    setSvgBusy(true);
    try {
      await update();
    } catch {
      Alert.alert(t('svgCharts'), t('saveFailed'));
    } finally {
      setSvgBusy(false);
    }
  };

  const confirmDeleteAll = () => {
    if (deletionPhase === 'deleting' || deletionPhase === 'deleted') return;
    Alert.alert(t('deleteAllLocalData'), t('deleteAllLocalDataWarning'), [
      { text: t('cancel'), style: 'cancel', onPress: () => void confirmLocalDataDeletion(false, deleteAll) },
      { text: t('deleteAllData'), style: 'destructive', onPress: () => void confirmLocalDataDeletion(true, deleteAll) },
    ]);
  };

  const openPrivacyPolicy = async () => {
    try {
      await Linking.openURL(privacyPolicyUrl);
    } catch {
      Alert.alert(t('privacyPolicy'), t('privacyPolicyOpenFailed'));
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.background }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Page>
         <BackHeader label={t('settings')} />
        <View style={[styles.icon, { backgroundColor: colors.accentSoft }]}>
          <Ionicons name="server-outline" size={28} color={colors.accent} />
        </View>
         <Text style={[styles.title, { color: colors.text }]}>{t('serverSetup')}</Text>
         <Text style={[styles.subtitle, { color: colors.secondary }]}>{t('serverCredentials')}</Text>

        {deletionPhase === 'idle' && <>
          <Text style={[styles.themeSection, { color: colors.text }]}>{t('appearance')}</Text>
        <View style={[styles.themeChoices, { backgroundColor: colors.card }]}>
           {themeOptions.map((option) => {
             const label = t(option);
            const selected = option === themeMode;
            return (
               <Pressable key={option} accessibilityRole="button" accessibilityLabel={t('selectOption', { name: label })}
                accessibilityState={{ selected, disabled: !themeReady || themeBusy }} disabled={!themeReady || themeBusy}
                onPress={() => void onThemeChange(option)}
                style={[styles.themeChoice, { backgroundColor: selected ? colors.accentSoft : colors.card }]}>
                <Text style={[styles.themeChoiceText, { color: selected ? colors.accent : colors.secondary }]}>{label}</Text>
              </Pressable>
            );
          })}
        </View>

         <Text style={[styles.svgSection, { color: colors.text }]}>{t('svgCharts')}</Text>
         <Text style={[styles.svgLabel, { color: colors.secondary }]}>{t('display')}</Text>
        <View style={[styles.themeChoices, { backgroundColor: colors.card }]}>
          {(['original', 'modern'] as const).map((option: PlotMode) => (
            <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: plotMode === option, disabled: svgBusy || !svgReady }}
              disabled={svgBusy || !svgReady} onPress={() => void changeSvgSetting(() => changePlotMode(option))}
              style={[styles.themeChoice, { backgroundColor: plotMode === option ? colors.accentSoft : colors.card }]}>
              <Text style={[styles.themeChoiceText, { color: plotMode === option ? colors.accent : colors.secondary }]}>
                 {t(option)}
              </Text>
            </Pressable>
          ))}
        </View>
         <Text style={[styles.svgLabel, { color: colors.secondary }]}>{t('chartHeight', { height: plotHeight })}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.heightOptions}>
          {plotHeightOptions.map((height) => (
             <Pressable key={height} accessibilityRole="button" accessibilityLabel={t('chartHeightA11y', { height })}
              accessibilityState={{ selected: plotHeight === height, disabled: svgBusy || !svgReady }} disabled={svgBusy || !svgReady}
              onPress={() => void changeSvgSetting(() => changePlotHeight(height))}
              style={[styles.heightOption, { backgroundColor: plotHeight === height ? colors.accentSoft : colors.card }]}>
              <Text style={[styles.themeChoiceText, { color: plotHeight === height ? colors.accent : colors.secondary }]}>{height}</Text>
            </Pressable>
          ))}
        </ScrollView>
         {ready && <View style={[styles.demoSection, { backgroundColor: colors.card }]}>
           <Text style={{ color: colors.text, fontWeight: '700' }}>{t(isDemo ? 'demoActive' : 'demoTitle')}</Text>
           <Text style={{ color: colors.secondary }}>{t('demoOfflineHint')}</Text>
           <Pressable accessibilityRole="button" onPress={() => void (isDemo ? exitDemo() : enterDemo())
             .catch(() => Alert.alert(t('demoTitle'), t('saveFailed')))}
             style={[styles.licensesLink, { backgroundColor: colors.accentSoft }]}>
             <Text style={{ color: colors.accent, fontWeight: '700' }}>{t(isDemo ? 'leaveDemo' : 'tryDemo')}</Text>
           </Pressable>
         </View>}
          {ready && !isDemo ? (
           <ServerManager
            key={imported?.revision ?? 0}
            promptPasswordProfileId={imported?.activeId}
            profiles={profiles}
            activeProfileId={activeProfileId}
            switching={switching}
            onSelect={selectServer}
            onAdd={addServer}
            onUpdate={updateServer}
            onRemove={removeServer}
          />
         ) : !ready ? (
            <Text style={[styles.urlHint, { color: colors.secondary, marginTop: 30 }]}>{t('serverListLoading')}</Text>
         ) : null}
         {!isDemo && <BackupSettings onImported={(activeId) => setImported((current) => ({ activeId, revision: (current?.revision ?? 0) + 1 }))} />}
        </>}

        <View style={styles.deleteSection}>
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: deletionPhase === 'deleting' || deletionPhase === 'deleted' }}
            disabled={deletionPhase === 'deleting' || deletionPhase === 'deleted'} onPress={confirmDeleteAll}
            style={[styles.licensesLink, { backgroundColor: colors.card }]}>
            <Text style={{ color: colors.text, fontWeight: '600' }}>{t('deleteAllLocalData')}</Text>
          </Pressable>
          {deletionPhase === 'deleting' && <Text style={{ color: colors.secondary }}>{t('deletingLocalData')}</Text>}
          {deletionPhase === 'deleted' && <Text style={{ color: colors.text }}>{t('localDataDeleted')}</Text>}
          {deletionPhase === 'failed' && <Text accessibilityRole="alert" style={{ color: colors.text }}>
            {t('localDataDeleteFailed', { details: [...failedKeys, ...(cacheFailed ? ['cache'] : [])].join(', ') })}
          </Text>}
        </View>

         <Text style={[styles.aboutSection, { color: colors.text }]}>{t('about')}</Text>
         <View style={[styles.aboutCard, { backgroundColor: colors.card }]}>
           <Text style={[styles.aboutTitle, { color: colors.text }]}>FHEM Control 2.0</Text>
           <Text style={[styles.aboutText, { color: colors.text }]}>{t('aboutPurpose')}</Text>
           <Text style={[styles.aboutText, { color: colors.text }]}>{t('aboutProvider')}</Text>
           <Text style={[styles.aboutText, { color: colors.text }]}>{t('aboutAssociation')}</Text>
           <View style={styles.aboutRow}>
             <Text style={{ color: colors.secondary }}>{t('appName')}</Text>
             <Text style={[styles.aboutValue, { color: colors.text }]}>{Application.applicationName ?? t('unavailable')}</Text>
          </View>
          <View style={styles.aboutRow}>
             <Text style={{ color: colors.secondary }}>{t('version')}</Text>
             <Text style={[styles.aboutValue, { color: colors.text }]}>{Application.nativeApplicationVersion ?? t('unavailable')}</Text>
          </View>
          <View style={styles.aboutRow}>
             <Text style={{ color: colors.secondary }}>{t('buildNumber')}</Text>
             <Text style={[styles.aboutValue, { color: colors.text }]}>{Application.nativeBuildVersion ?? t('unavailable')}</Text>
          </View>
           <View style={[styles.aboutRow, styles.copyrightRow, { borderTopColor: colors.line }]}>
            <Text style={{ color: colors.secondary }}>{appLicenseStatus.copyrightNotice}</Text>
            <Text style={[styles.aboutValue, { color: colors.text }]}>
               {appLicenseStatus.decided ? t('license', { name: appLicenseStatus.license }) : t('licenseUndecided')}
            </Text>
           </View>
           <View style={[styles.copyrightRow, { borderTopColor: colors.line }]}>
             <Text style={{ color: colors.secondary }}>{t('projectContact')}</Text>
             <Text selectable style={[styles.aboutText, { color: colors.text }]}>fhem-control@wagenblatt.de</Text>
           </View>
         </View>

        <Pressable accessibilityRole="link" onPress={() => void openPrivacyPolicy()}
          style={StyleSheet.flatten([styles.licensesLink, { backgroundColor: colors.card }])}>
          <Text style={{ color: colors.accent, fontWeight: '600' }}>{t('privacyPolicy')}</Text>
        </Pressable>

        <Link href="/third-party-licenses" asChild>
          <Pressable accessibilityRole="button" style={StyleSheet.flatten([styles.licensesLink, { backgroundColor: colors.card }])}>
             <Text style={{ color: colors.accent, fontWeight: '600' }}>{t('thirdPartyLicenses')}</Text>
             <Text style={[styles.licensesLinkHint, { color: colors.secondary }]}>{t('componentsOffline', { count: thirdPartyLicenses.totalComponents })}</Text>
          </Pressable>
        </Link>
      </Page>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  icon: { width: 60, height: 60, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title: { fontSize: 34, fontWeight: '700', letterSpacing: -1 }, subtitle: { fontSize: 14, marginTop: 8 },
  themeSection: { fontSize: 20, fontWeight: '700', marginTop: 30, marginBottom: 12 },
  themeChoices: { flexDirection: 'row', padding: 4, borderRadius: 16 },
  themeChoice: { flex: 1, minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  themeChoiceText: { fontSize: 13, fontWeight: '600' },
  svgSection: { fontSize: 22, fontWeight: '700', marginTop: 32, marginBottom: 14 },
  svgLabel: { fontSize: 14, fontWeight: '600', marginBottom: 10, marginTop: 14 },
  heightOptions: { gap: 8, paddingBottom: 8 },
  heightOption: { minWidth: 56, minHeight: 44, paddingHorizontal: 10, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  aboutSection: { fontSize: 20, fontWeight: '700', marginTop: 32, marginBottom: 12 },
   aboutCard: { borderRadius: 16, padding: 16, gap: 12 },
   aboutTitle: { fontSize: 18, fontWeight: '700' },
   aboutText: { fontSize: 14, lineHeight: 21, flexShrink: 1 },
   aboutRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 12 },
   aboutValue: { fontWeight: '600', textAlign: 'right', flexShrink: 1 },
  copyrightRow: { borderTopWidth: 1, paddingTop: 12 },
  licensesLink: { borderRadius: 16, padding: 16, marginTop: 10, gap: 4 },
  licensesLinkHint: { fontSize: 12 },
  deleteSection: { marginTop: 32, gap: 12 },
  urlHint: { fontSize: 13, lineHeight: 18, marginBottom: 12 },
  demoSection: { borderRadius: 18, padding: 16, gap: 8, marginTop: 24 },
});
