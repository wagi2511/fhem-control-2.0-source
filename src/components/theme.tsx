import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { Appearance, useColorScheme } from 'react-native';
import { loadThemeMode, saveThemeMode } from '../services/themeStorage';
import { isDarkMode } from '../services/themeMode';
import type { ThemeMode } from '../services/themeMode';

const light = {
  background: '#F5F7F5', card: '#FFFFFF', text: '#17221B', secondary: '#68766D',
  line: '#E8EDE8', accent: '#23865B', accentSoft: '#E7F4EC', muted: '#F0F3F0', onAccent: '#FFFFFF',
};

const dark = {
  background: '#0D0F12', card: '#1B1E22', text: '#F3F5F5', secondary: '#ADB7B5',
  line: '#32363B', accent: '#71DEA4', accentSoft: '#1E3930', muted: '#292E32', onAccent: '#102017',
};

type ThemeContextValue = {
  colors: typeof light;
  isDark: boolean;
  mode: ThemeMode;
  ready: boolean;
  changeMode: (mode: ThemeMode) => Promise<void>;
  acceptBackup: (mode: ThemeMode) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setMode] = useState<ThemeMode>('automatic');
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    void loadThemeMode().then((stored) => {
      if (active) setMode(stored);
    }).catch(() => {
      // Use the system appearance when local preferences cannot be read.
    }).finally(() => {
      if (active) setReady(true);
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    Appearance.setColorScheme(mode === 'automatic' ? 'unspecified' : mode);
  }, [mode]);
  useEffect(() => () => Appearance.setColorScheme('unspecified'), []);

  const changeMode = useCallback(async (next: ThemeMode) => {
    await saveThemeMode(next);
    setMode(next);
  }, []);
  const acceptBackup = useCallback((next: ThemeMode) => setMode(next), []);
  const isDark = isDarkMode(mode, systemScheme);
  const value = useMemo(() => ({ colors: isDark ? dark : light, isDark, mode, ready, changeMode, acceptBackup }),
    [isDark, mode, ready, changeMode, acceptBackup]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const theme = useContext(ThemeContext);
  if (!theme) throw new Error('ThemeProvider fehlt.');
  return theme;
}
