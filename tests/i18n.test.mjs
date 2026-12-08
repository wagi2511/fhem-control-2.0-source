import assert from 'node:assert/strict';
import test from 'node:test';
import { currentLanguage, formatDate, formatNumber, resolveLanguage, setLanguage, t } from '../src/i18n/core.ts';
import { localizeBackupDiagnostic, localizeDiagnostic } from '../src/i18n/diagnostics.ts';
import { messages } from '../src/i18n/messages.ts';

test('first iOS app locale takes precedence; unsupported locale falls back to English', () => {
  assert.equal(resolveLanguage([{ languageCode: 'de', languageTag: 'de-DE' }]), 'de');
  assert.equal(resolveLanguage([{ languageCode: 'en', languageTag: 'en-GB' }]), 'en');
  assert.equal(resolveLanguage([{ languageCode: 'fr', languageTag: 'fr-FR' }]), 'en');
  assert.equal(resolveLanguage([{ languageCode: 'es' }]), 'en');
  assert.equal(resolveLanguage([{ languageCode: 'fr' }, { languageCode: 'de' }]), 'en');
  assert.equal(resolveLanguage([{ languageTag: 'de-AT' }]), 'de');
  assert.equal(resolveLanguage([]), 'en');
});

test('foreground language switch updates translations and interpolation', () => {
  setLanguage('de');
  assert.equal(t('settings'), 'Einstellungen');
  assert.equal(t('moveUp', { name: 'Lampe' }), 'Lampe nach oben');
  setLanguage('en');
  assert.equal(currentLanguage(), 'en');
  assert.equal(t('settings'), 'Settings');
  assert.equal(t('moveUp', { name: 'Lamp' }), 'Lamp move up');
  assert.throws(() => t('missing-key'));
});

test('date and number formats follow selected app language', () => {
  setLanguage('de');
  assert.match(formatNumber(1234.5), /1.234,5/);
  const deDate = formatDate(new Date('2026-11-14T12:00:00Z'));
  setLanguage('en');
  assert.match(formatNumber(1234.5), /1,234.5/);
  assert.notEqual(formatDate(new Date('2026-11-14T12:00:00Z')), deDate);
});

test('own FHEM errors and diagnostics localize without rewriting server data', () => {
  setLanguage('en');
  assert.equal(localizeDiagnostic('CSRF-Abfrage (15 ms): FHEM antwortet mit HTTP 403.'),
    'CSRF request (15 ms): FHEM responded with HTTP 403.');
  assert.equal(localizeDiagnostic('FHEM hat die Anfrage abgelehnt (HTTP 401).'),
    'FHEM rejected the request (HTTP 401).');
  assert.equal(localizeDiagnostic('FHEM meldet einen Fehler beim Schalten: state unknown'),
    'FHEM reported an error while switching: state unknown');
  assert.equal(localizeDiagnostic('Server cannot parse device 🌡️'), 'Server cannot parse device 🌡️');
  assert.equal(localizeDiagnostic('favoritesUnreadable'), 'Favorites could not be loaded. Changes are disabled.');
  setLanguage('de');
  assert.equal(localizeDiagnostic('favoritesUnreadable'), messages.de.favoritesUnreadable);
});

test('backup failures are allowlisted and never echo untrusted error text', () => {
  setLanguage('en');
  assert.equal(localizeBackupDiagnostic(messages.de.backupTooLarge), messages.en.backupTooLarge);
  assert.equal(localizeBackupDiagnostic(messages.de.rollbackFailed), messages.en.rollbackFailed);
  assert.equal(localizeBackupDiagnostic('token=private'), null);
});

test('dialogs, accessibility and native permission translations exist in both languages', async () => {
  const fs = await import('node:fs');
  for (const language of ['de', 'en']) {
    const native = JSON.parse(fs.readFileSync(new URL(`../locales/${language}.json`, import.meta.url), 'utf8'));
    assert.deepEqual(native.translations, messages[language]);
    assert.ok(native.ios.NSLocalNetworkUsageDescription);
    setLanguage(language);
    assert.ok(t('confirmDeleteServer', { name: 'Lampe' }).includes('Lampe'));
    assert.ok(t('openRoom', { name: 'Wohnzimmer' }).includes('Wohnzimmer'));
    assert.ok(t('replaceWarning').length > 80);
    assert.ok(t('backupCounts', { version: 1, servers: 2, favorites: 3 }).includes('2'));
    assert.ok(t('licenseA11y', { name: 'lib', version: '1.0', license: 'MIT' }).includes('MIT'));
  }
});
