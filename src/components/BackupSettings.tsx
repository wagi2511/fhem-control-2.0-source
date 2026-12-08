import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';
import { maxBackupBytes, makeSettingsBackup, parseSettingsBackup, restoreSettingsBackup } from '../services/settingsBackup';
import type { SettingsBackup } from '../services/settingsBackup';
import { useFavorites } from './FavoritesProvider';
import { useFhem } from './FhemProvider';
import { useTheme } from './theme';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeBackupDiagnostic } from '../i18n/diagnostics';
import { messages } from '../i18n/messages';
import { localDataStorage } from '../services/localDataStorage';

export function BackupSettings({ onImported }: { onImported: (activeId: string) => void }) {
  const { colors, mode: theme, ready: themeReady, acceptBackup: acceptTheme } = useTheme();
  const { t } = useLanguage();
  const { profiles, activeProfileId, ready, plotMode, plotHeight, svgReady, acceptBackup: acceptServers } = useFhem();
  const { items, ready: favoritesReady, busy: favoritesBusy, error: favoritesError, acceptBackup: acceptFavorites } = useFavorites();
  const [preview, setPreview] = useState<SettingsBackup | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const available = !localDataStorage.isLocked && ready && themeReady && svgReady && favoritesReady && !favoritesBusy && !favoritesError && !busy;
  const safeError = (error: unknown, fallback: string) => {
    const message = error instanceof Error ? error.message : '';
    return localizeBackupDiagnostic(message) ?? fallback;
  };

  const exportBackup = async () => {
    if (!available || pending.current) return;
    pending.current = true;
    setBusy(true);
    let file: File | null = null;
    try {
       if (!await Sharing.isAvailableAsync()) throw new Error(t('shareUnavailable'));
      if (localDataStorage.isLocked) return;
      const backup = makeSettingsBackup({ profiles, activeId: activeProfileId }, items, theme, plotMode, plotHeight);
      if (localDataStorage.isLocked) return;
      file = new File(Paths.cache, `fhem-control-einstellungen-${Date.now()}.json`);
      file.create();
      await file.write(JSON.stringify(backup));
      if (localDataStorage.isLocked) return;
       await Sharing.shareAsync(file.uri, { dialogTitle: t('exportSettings') });
    } catch {
       Alert.alert(t('exportFailed'), t('exportFailedBody'));
    } finally {
      try { if (file?.exists) file.delete(); } catch { /* Cache is cleared by the operating system. */ }
      pending.current = false;
      setBusy(false);
    }
  };

  const chooseBackup = async () => {
    if (!available || pending.current) return;
    pending.current = true;
    setBusy(true);
    setPreview(null);
    try {
      const selection = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true, multiple: false });
      if (selection.canceled) return;
      const asset = selection.assets[0];
       if (!asset) throw new Error(t('noFile'));
      const file = new File(asset.uri);
      try {
        if ((asset.size !== undefined && asset.size > maxBackupBytes) || file.size > maxBackupBytes) throw new Error(messages.de.backupTooLarge);
        const text = await file.text();
        if (!localDataStorage.isLocked) setPreview(parseSettingsBackup(text));
      } finally {
        try { if (file.uri.startsWith(Paths.cache.uri) && file.exists) file.delete(); } catch { /* Temporary copy. */ }
      }
    } catch (error) {
       Alert.alert(t('unreadableBackup'), safeError(error, t('invalidBackup')));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  const confirmImport = (selected: SettingsBackup) => {
    if (!available || pending.current) return;
     Alert.alert(t('replaceSettings'), t('replaceWarning'), [
       { text: t('cancel'), style: 'cancel' },
       { text: t('restoreNow'), style: 'destructive', onPress: () => {
        if (pending.current) return;
        pending.current = true;
        setBusy(true);
        void (async () => {
          try {
             await restoreSettingsBackup(localDataStorage, selected);
             if (localDataStorage.isLocked) return;
            acceptTheme(selected.appearance.theme);
            acceptFavorites(selected.favorites);
            acceptServers(selected);
            setPreview(null);
            onImported(selected.servers.activeId);
             Alert.alert(t('restoreComplete'), t('restoreCompleteBody'));
          } catch (error) {
             Alert.alert(t('restoreFailed'), safeError(error, t('restoreFailedBody')));
          } finally {
            pending.current = false;
            setBusy(false);
          }
        })();
      } },
    ]);
  };

  return <View style={styles.section}>
     <Text style={[styles.title, { color: colors.text }]}>{t('backup')}</Text>
     <Text style={[styles.hint, { color: colors.secondary }]}>{t('backupHint')}</Text>
    <Pressable accessibilityRole="button" disabled={!available} onPress={() => void exportBackup()} style={[styles.button, { backgroundColor: colors.card }]}>
       <Text style={{ color: colors.accent }}>{t('exportSettings')}</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={!available} onPress={() => void chooseBackup()} style={[styles.button, { backgroundColor: colors.card }]}>
       <Text style={{ color: colors.accent }}>{t('restoreSettings')}</Text>
    </Pressable>
    {preview && <View style={[styles.preview, { backgroundColor: colors.card }]}>
       <Text style={[styles.title, { color: colors.text }]}>{t('backupPreview')}</Text>
       <Text style={{ color: colors.text }}>{t('backupCounts', { version: preview.version, servers: preview.servers.profiles.length, favorites: preview.favorites.length })}</Text>
       <Text style={{ color: colors.secondary }}>{t('activeProfile', { name: preview.servers.profiles.find((profile) => profile.id === preview.servers.activeId)?.name ?? '' })}</Text>
      {preview.servers.profiles.map((profile) => <Text key={profile.id} style={{ color: colors.secondary }}>• {profile.name}</Text>)}
       <Text style={{ color: colors.secondary }}>{t('backupAppearance', { theme: t(preview.appearance.theme), mode: t(preview.svg.mode), height: preview.svg.height })}</Text>
       <Text style={{ color: colors.text }}>{t('backupReplaceHint')}</Text>
      <View style={styles.actions}>
         <Pressable accessibilityRole="button" disabled={busy} onPress={() => setPreview(null)} style={styles.button}><Text style={{ color: colors.secondary }}>{t('cancel')}</Text></Pressable>
         <Pressable accessibilityRole="button" disabled={!available} onPress={() => confirmImport(preview)} style={styles.button}><Text style={{ color: colors.accent }}>{t('confirmImport')}</Text></Pressable>
      </View>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  section: { marginTop: 32, gap: 10 }, title: { fontSize: 20, fontWeight: '700' }, hint: { fontSize: 13, lineHeight: 20 },
  button: { minHeight: 44, paddingHorizontal: 16, borderRadius: 12, justifyContent: 'center' },
  preview: { borderRadius: 16, padding: 16, gap: 9 }, actions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },
});
