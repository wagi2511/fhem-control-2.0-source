import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';
import { useLanguage } from '../i18n/LanguageProvider';

export function BackHeader({ label, compact = false }: { label: string; compact?: boolean }) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  return (
    <View style={[styles.row, compact && styles.compactRow]}>
       <Pressable accessibilityRole="button" accessibilityLabel={t('back')} onPress={() => router.back()} style={styles.back}>
        <Ionicons name="chevron-back" size={24} color={colors.accent} />
         <Text style={[styles.label, { color: colors.accent }]}>{t('back')}</Text>
      </Pressable>
      <Text style={[styles.title, { color: colors.secondary }]} numberOfLines={1}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 34, minHeight: 44 },
  compactRow: { marginBottom: 8 },
  back: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingRight: 10 },
  label: { fontSize: 16, fontWeight: '600' }, title: { fontSize: 14, fontWeight: '600', flexShrink: 1 },
});
