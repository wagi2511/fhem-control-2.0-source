import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { FhemProvider, useFhem } from '../components/FhemProvider';
import { FavoritesProvider } from '../components/FavoritesProvider';
import { SwitchPollingProvider } from '../components/SwitchPollingProvider';
import { ThemeProvider, useTheme } from '../components/theme';
import { LanguageProvider, useLanguage } from '../i18n/LanguageProvider';
import { LocalDataProvider, useLocalData } from '../components/LocalDataProvider';

function WelcomeChoice() {
  const { showWelcome, enterDemo, chooseServerSetup } = useFhem();
  const { colors } = useTheme();
  const { t } = useLanguage();
  const router = useRouter();
  const choose = async (demo: boolean) => {
    try {
      if (demo) await enterDemo();
      else {
        await chooseServerSetup();
        router.replace('/settings');
      }
    } catch {
      Alert.alert(t('demoWelcome'), t('saveFailed'));
    }
  };
  return <Modal visible={showWelcome} animationType="fade" onRequestClose={() => {}}>
    <View style={{ flex: 1, justifyContent: 'center', padding: 24, backgroundColor: colors.background }}>
      <Text style={{ color: colors.text, fontSize: 29, fontWeight: '700', marginBottom: 14 }}>{t('demoWelcome')}</Text>
      <Text style={{ color: colors.secondary, fontSize: 16, lineHeight: 24, marginBottom: 28 }}>{t('demoWelcomeHint')}</Text>
      <Pressable accessibilityRole="button" onPress={() => void choose(false)}
        style={{ padding: 18, borderRadius: 16, backgroundColor: colors.card, marginBottom: 12 }}>
        <Text style={{ color: colors.accent, fontSize: 17, fontWeight: '700' }}>{t('connectFhem')}</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => void choose(true)}
        style={{ padding: 18, borderRadius: 16, backgroundColor: colors.card }}>
        <Text style={{ color: colors.accent, fontSize: 17, fontWeight: '700' }}>{t('tryDemo')}</Text>
      </Pressable>
    </View>
  </Modal>;
}

function AppNavigator() {
  const { colors, isDark } = useTheme();
  return (
    <FhemProvider>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SwitchPollingProvider>
        <FavoritesProvider>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
          <WelcomeChoice />
        </FavoritesProvider>
      </SwitchPollingProvider>
    </FhemProvider>
  );
}

function AppShell() {
  const { revision } = useLocalData();
  return <ThemeProvider key={revision}><AppNavigator /></ThemeProvider>;
}

export default function RootLayout() {
  return <LanguageProvider><LocalDataProvider><AppShell /></LocalDataProvider></LanguageProvider>;
}
