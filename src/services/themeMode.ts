export type ThemeMode = 'light' | 'dark' | 'automatic';

export function parseThemeMode(value: unknown): ThemeMode {
  return value === 'light' || value === 'dark' ? value : 'automatic';
}

export function isDarkMode(mode: ThemeMode, systemScheme: 'light' | 'dark' | 'unspecified' | null): boolean {
  return mode === 'dark' || (mode === 'automatic' && systemScheme === 'dark');
}
