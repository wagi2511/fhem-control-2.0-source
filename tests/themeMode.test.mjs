import assert from 'node:assert/strict';
import test from 'node:test';
import { isDarkMode, parseThemeMode } from '../src/services/themeMode.ts';

test('ungültige oder fehlende Einstellung folgt dem System', () => {
  assert.equal(parseThemeMode(null), 'automatic');
  assert.equal(parseThemeMode('unknown'), 'automatic');
  assert.equal(parseThemeMode('light'), 'light');
  assert.equal(parseThemeMode('dark'), 'dark');
});

test('Hell und Dunkel überschreiben nur bei manueller Auswahl das System', () => {
  assert.equal(isDarkMode('automatic', 'dark'), true);
  assert.equal(isDarkMode('automatic', 'light'), false);
  assert.equal(isDarkMode('dark', 'light'), true);
  assert.equal(isDarkMode('light', 'dark'), false);
});
