import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import type { ServerConfig, ServerProfile } from '../types/fhem';
import { useTheme } from './theme';
import { useLanguage } from '../i18n/LanguageProvider';
import { localizeDiagnostic } from '../i18n/diagnostics';

type Field = { key: keyof ServerConfig; label: 'fieldName' | 'fieldUrl' | 'fieldUsername' | 'fieldPassword'; placeholder: 'placeholderHome' | 'placeholderUrl' | 'placeholderUsername' | 'placeholderPassword'; secure?: boolean };

const fields: Field[] = [
  { key: 'name', label: 'fieldName', placeholder: 'placeholderHome' },
  { key: 'url', label: 'fieldUrl', placeholder: 'placeholderUrl' },
  { key: 'username', label: 'fieldUsername', placeholder: 'placeholderUsername' },
  { key: 'password', label: 'fieldPassword', placeholder: 'placeholderPassword', secure: true },
];

const blankDraft: ServerConfig = { name: '', url: '', username: '', password: '' };
const danger = '#D64545';

export function ServerManager({ profiles, activeProfileId, switching, onSelect, onAdd, onUpdate, onRemove, promptPasswordProfileId }: {
  profiles: ServerProfile[];
  activeProfileId: string;
  switching: boolean;
  onSelect: (id: string) => Promise<void>;
  onAdd: (config: ServerConfig) => Promise<void>;
  onUpdate: (id: string, config: ServerConfig) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
  promptPasswordProfileId?: string;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  const [editingId, setEditingId] = useState<string | 'new' | null>(promptPasswordProfileId ?? null);
  const [draft, setDraft] = useState<ServerConfig>(() => {
    const profile = profiles.find((item) => item.id === promptPasswordProfileId);
    return profile ? { name: profile.name, url: profile.url, username: profile.username, password: '' } : blankDraft;
  });
  const [rowBusy, setRowBusy] = useState<{ id: string; action: 'select' | 'delete' } | null>(null);
  const [formBusy, setFormBusy] = useState<'save' | null>(null);

  const startEdit = (profile: ServerProfile) => {
    setEditingId(profile.id);
    setDraft({ name: profile.name, url: profile.url, username: profile.username, password: profile.password });
  };
  const startAdd = () => { setEditingId('new'); setDraft(blankDraft); };
  const cancelEdit = () => { setEditingId(null); setDraft(blankDraft); };
  const update = (key: keyof ServerConfig, value: string) => setDraft((previous) => ({ ...previous, [key]: value }));

  const runRowAction = async (profile: ServerProfile, action: 'select' | 'delete', task: () => Promise<void>) => {
    setRowBusy({ id: profile.id, action });
    try {
      await task();
    } finally {
      setRowBusy(null);
    }
  };

  const onSelectRow = (profile: ServerProfile) => runRowAction(profile, 'select', () => onSelect(profile.id));

  const onDeleteRow = (profile: ServerProfile) => {
     Alert.alert(t('deleteServer'), t('confirmDeleteServer', { name: profile.name }), [
       { text: t('cancel'), style: 'cancel' },
      {
         text: t('delete'), style: 'destructive', onPress: () => {
          void runRowAction(profile, 'delete', async () => {
            try {
              await onRemove(profile.id);
            } catch (error) {
               Alert.alert(t('deleteFailed'), error instanceof Error ? localizeDiagnostic(error.message) : t('removeFailed'));
            }
          });
        },
      },
    ]);
  };

  const onSaveDraft = async () => {
    setFormBusy('save');
    try {
      if (editingId === 'new') await onAdd(draft);
      else if (editingId) await onUpdate(editingId, draft);
      cancelEdit();
    } catch (error) {
       Alert.alert(t('saveFailedTitle'), error instanceof Error ? localizeDiagnostic(error.message) : t('profileSaveFailed'));
    } finally {
      setFormBusy(null);
    }
  };

  return (
    <View>
       <Text style={[styles.section, { color: colors.text }]}>{t('serverSection')}</Text>
       <Text style={[styles.hint, { color: colors.secondary }]}>{t('serverHint')}</Text>

      <View style={[styles.list, { backgroundColor: colors.card }]}>
        {profiles.map((profile, index) => {
          const isActive = profile.id === activeProfileId;
          const busy = rowBusy?.id === profile.id ? rowBusy.action : null;
          const anyRowBusy = rowBusy !== null || switching;
          return (
            <View key={profile.id} style={[styles.row, index < profiles.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
              <View style={styles.rowHeader}>
                <Text style={[styles.name, { color: colors.text }]} numberOfLines={1}>{profile.name}</Text>
                 {isActive && <View style={[styles.badge, { backgroundColor: colors.accentSoft }]}><Text style={[styles.badgeText, { color: colors.accent }]}>{t('active')}</Text></View>}
              </View>
                <Text style={[styles.address, { color: colors.secondary }]} numberOfLines={1}>{profile.url || t('noAddress')}</Text>
                {!profile.password && <Text style={{ color: colors.secondary }}>{t('reenterCredentials')}</Text>}
              <View style={styles.actions}>
                {!isActive && (
                   <Pressable accessibilityRole="button" accessibilityLabel={t('selectOption', { name: profile.name })} disabled={anyRowBusy}
                    onPress={() => void onSelectRow(profile)} style={[styles.actionButton, { backgroundColor: colors.accentSoft, opacity: anyRowBusy ? 0.6 : 1 }]}>
                     {busy === 'select' ? <ActivityIndicator size="small" color={colors.accent} /> : <Text style={[styles.actionText, { color: colors.accent }]}>{t('choose')}</Text>}
                  </Pressable>
                )}
                 <Pressable accessibilityRole="button" accessibilityLabel={t('editNamed', { name: profile.name })} disabled={anyRowBusy}
                  onPress={() => startEdit(profile)} style={[styles.actionButton, { backgroundColor: colors.muted, opacity: anyRowBusy ? 0.6 : 1 }]}>
                   <Text style={[styles.actionText, { color: colors.text }]}>{t('edit')}</Text>
                </Pressable>
                {profiles.length > 1 && (
                   <Pressable accessibilityRole="button" accessibilityLabel={t('deleteNamed', { name: profile.name })} disabled={anyRowBusy}
                    onPress={() => onDeleteRow(profile)} style={[styles.actionButton, { backgroundColor: colors.muted, opacity: anyRowBusy ? 0.6 : 1 }]}>
                     {busy === 'delete' ? <ActivityIndicator size="small" color={danger} /> : <Text style={[styles.actionText, { color: danger }]}>{t('delete')}</Text>}
                  </Pressable>
                )}
              </View>
            </View>
          );
        })}
      </View>

      {editingId === null && (
         <Pressable accessibilityRole="button" accessibilityLabel={t('addServer')} onPress={startAdd}
          style={[styles.addButton, { borderColor: colors.line, backgroundColor: colors.card }]}>
          <Ionicons name="add-circle-outline" size={20} color={colors.accent} />
           <Text style={[styles.addButtonText, { color: colors.accent }]}>{t('addServer')}</Text>
        </Pressable>
      )}

      {editingId !== null && (
        <View style={[styles.form, { backgroundColor: colors.card }]}>
           <Text style={[styles.formTitle, { color: colors.text }]}>{t(editingId === 'new' ? 'newServer' : 'editServer')}</Text>
          {fields.map((field, index) => (
            <View key={field.key} style={[styles.field, index < fields.length - 1 && { borderBottomWidth: 1, borderBottomColor: colors.line }]}>
               <Text style={[styles.label, { color: colors.secondary }]}>{t(field.label)}</Text>
              <TextInput
                 accessibilityLabel={t(field.label)}
                style={[styles.input, { color: colors.text }]}
                 placeholder={t(field.placeholder)}
                placeholderTextColor={colors.secondary}
                value={draft[field.key]}
                onChangeText={(value) => update(field.key, value)}
                secureTextEntry={field.secure}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType={field.key === 'url' ? 'url' : 'default'}
                textContentType={field.key === 'password' ? 'password' : field.key === 'username' ? 'username' : undefined}
              />
            </View>
          ))}
          <View style={styles.formActions}>
            <Pressable accessibilityRole="button" disabled={formBusy !== null} onPress={() => void onSaveDraft()}
              style={[styles.button, { backgroundColor: colors.accent }]}>
               <Text style={[styles.buttonText, { color: colors.onAccent }]}>{t(formBusy === 'save' ? 'saving' : 'save')}</Text>
              {formBusy === 'save' && <ActivityIndicator color={colors.onAccent} />}
            </Pressable>
            <Pressable accessibilityRole="button" disabled={formBusy !== null} onPress={cancelEdit}
              style={[styles.button, styles.outline, { borderColor: colors.line, backgroundColor: colors.background }]}>
               <Text style={[styles.buttonText, { color: colors.secondary }]}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  section: { fontSize: 22, fontWeight: '700', marginTop: 38, marginBottom: 10 },
  hint: { fontSize: 13, lineHeight: 18, marginBottom: 14 },
  list: { borderRadius: 22, marginBottom: 14, overflow: 'hidden' },
  row: { paddingHorizontal: 18, paddingVertical: 14, gap: 6 },
  rowHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  name: { fontSize: 16, fontWeight: '700', flexShrink: 1 },
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8 },
  badgeText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  address: { fontSize: 13 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  actionButton: { minHeight: 38, paddingHorizontal: 12, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  actionText: { fontSize: 13, fontWeight: '700' },
  addButton: { minHeight: 54, borderRadius: 17, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 20 },
  addButtonText: { fontSize: 16, fontWeight: '700' },
  form: { borderRadius: 22, padding: 18, marginBottom: 20, gap: 4 },
  formTitle: { fontSize: 17, fontWeight: '700', marginBottom: 6 },
  field: { paddingVertical: 12 }, label: { fontSize: 12, fontWeight: '600', marginBottom: 6 },
  input: { fontSize: 16, minHeight: 28, padding: 0 },
  formActions: { marginTop: 14, gap: 10 },
  button: { minHeight: 50, borderRadius: 15, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 9 },
  outline: { borderWidth: 1 }, buttonText: { fontSize: 15, fontWeight: '700' },
});
