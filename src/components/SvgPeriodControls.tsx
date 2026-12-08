import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTheme } from './theme';
import { useLanguage } from '../i18n/LanguageProvider';

export function SvgPeriodControls({ offset, onChange, inset = false }: {
  offset: number; onChange: (offset: number) => void; inset?: boolean;
}) {
  const { colors } = useTheme();
  const { t } = useLanguage();
  return <View style={[styles.row, inset && styles.inset]}>
     <Pressable accessibilityRole="button" accessibilityLabel={t('periodBackA11y')} onPress={() => onChange(offset - 1)} style={styles.button}>
       <Text style={{ color: colors.accent }}>{t('periodBack')}</Text>
    </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={t('periodCurrentA11y')} accessibilityState={{ selected: offset === 0 }}
      onPress={() => onChange(0)} style={styles.button}>
       <Text style={{ color: colors.accent }}>{t('today')}</Text>
    </Pressable>
     <Pressable accessibilityRole="button" accessibilityLabel={t('periodForwardA11y')} disabled={offset === 0}
      onPress={() => onChange(offset + 1)} style={styles.button}>
       <Text style={{ color: offset === 0 ? colors.secondary : colors.accent }}>{t('periodForward')}</Text>
    </Pressable>
     {offset < 0 && <Text style={[styles.hint, { color: colors.secondary }]}>{offset === -1 ? t('onePeriodBack') : t('periodsBack', { count: -offset })}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 12, marginBottom: 8 },
  inset: { marginHorizontal: 24 },
  button: { minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' },
  hint: { fontSize: 12 },
});
