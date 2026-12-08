import { I18n } from 'i18n-js';
import { messages, type MessageKey } from './messages.ts';

export type AppLanguage = keyof typeof messages;

// The first preferred locale is authoritative; an unsupported first choice falls back to English.
export function resolveLanguage(locales: readonly { languageCode?: string | null; languageTag?: string }[]): AppLanguage {
  const first = locales[0];
  const code = (first?.languageCode || first?.languageTag?.split('-')[0] || '').toLowerCase();
  return code === 'de' ? 'de' : 'en';
}

const i18n = new I18n(messages);
i18n.defaultLocale = 'en';
i18n.enableFallback = false;
i18n.missingBehavior = 'error';
let language: AppLanguage = 'en';

export function setLanguage(next: AppLanguage) {
  language = next;
  i18n.locale = next;
}

export function currentLanguage() { return language; }

export function t(key: MessageKey, values?: Record<string, string | number>): string {
  return i18n.t(key, values);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat(language).format(value);
}

export function formatDate(value: Date): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(value);
}
