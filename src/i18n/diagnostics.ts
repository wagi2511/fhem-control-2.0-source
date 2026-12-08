import { messages, type MessageKey } from './messages.ts';
import { currentLanguage, t } from './core.ts';

const ownMessages = new Map<string, MessageKey>(Object.entries(messages.de).map(([key, value]) => [value, key as MessageKey]));
const ownSteps = ['stepCsrf', 'stepJson', 'stepRoom', 'stepSvg'] as const;
const storedKeys = ['missingPassword', 'settingsUnreadable', 'credentialsAfterRestore', 'favoritesUnreadable', 'favoritesUnwritable'] as const;
const backupKeys = [
  'backupTooLarge', 'invalidJsonBackup', 'notOurBackup', 'unsupportedBackup',
  'invalidBackupFields', 'incompleteBackup', 'invalidBackupSettings', 'invalidProfile',
  'invalidBackupAddress', 'duplicateProfiles', 'missingActiveProfile', 'invalidFavorite',
  'favoritesMismatch', 'duplicateFavorite', 'rollbackFailed', 'rollbackSucceeded',
] as const;

export function localizeBackupDiagnostic(message: string): string | null {
  const key = backupKeys.find((candidate) => messages.de[candidate] === message);
  return key ? t(key) : null;
}

// Translate only app-authored diagnostics. Never translate FHEM payloads, SVG content or names.
export function localizeDiagnostic(message: string): string {
  if (storedKeys.some((key) => key === message)) return t(message as typeof storedKeys[number]);
  if (currentLanguage() === 'de') return message;
  const direct = ownMessages.get(message);
  if (direct) return t(direct);
  for (const key of ownSteps) {
    const prefix = messages.de[key];
    const match = message.match(new RegExp(`^${prefix}( \\(\\d+ ms\\))?: (.*)$`));
    if (match) return `${t(key)}${match[1] ?? ''}: ${localizeDiagnostic(match[2])}`;
  }
  const status = message.match(/^FHEM antwortet mit HTTP (\d+)\.$/);
  if (status) return t('httpStatus', { status: status[1] });
  const rejected = message.match(/^FHEM hat die Anfrage abgelehnt \(HTTP (\d+)\)\.$/);
  if (rejected) return t('requestRejected', { status: rejected[1] });
  const response = message.match(/^FHEM meldet einen Fehler beim Schalten: ([\s\S]*)$/);
  if (response) return t('switchServerError', { response: response[1] });
  // An unknown message can come from the server or a third-party API. Preserve it verbatim.
  return message;
}
