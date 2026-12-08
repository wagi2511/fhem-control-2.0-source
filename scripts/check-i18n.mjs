import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const root = process.cwd();
const messages = ts.createSourceFile('messages.ts', readFileSync(path.join(root, 'src/i18n/messages.ts'), 'utf8'), ts.ScriptTarget.Latest, true);
const dictionary = messages.statements.find((node) => ts.isVariableStatement(node) && node.declarationList.declarations[0]?.name.getText(messages) === 'messages')
  ?.declarationList.declarations[0]?.initializer;
if (!dictionary || !ts.isAsExpression(dictionary) || !ts.isObjectLiteralExpression(dictionary.expression)) throw Error('Missing messages catalog');
const catalogs = Object.fromEntries(dictionary.expression.properties.map((locale) => [
  locale.name.text,
  Object.fromEntries(locale.initializer.properties.map((entry) => [entry.name.text, entry.initializer.text])),
]));
const en = catalogs.en;
if (!en || !catalogs.de) throw Error('Expected en and de catalogs');
const failures = [];
const keys = Object.keys(en);
for (const locale of ['en', 'de']) {
  const native = JSON.parse(readFileSync(path.join(root, `locales/${locale}.json`), 'utf8'));
  if (JSON.stringify(native.translations) !== JSON.stringify(catalogs[locale]))
    failures.push(`locales/${locale}.json translations differ from the runtime catalog; run npm run sync:locales`);
  if (!native.ios?.NSLocalNetworkUsageDescription) failures.push(`locales/${locale}.json missing iOS permission description`);
}
const placeholders = (text) => [...text.matchAll(/%\{(\w+)\}/g)].map((match) => match[1]).sort().join(',');
for (const [locale, entries] of Object.entries(catalogs)) {
  for (const key of keys) {
    if (!entries[key]?.trim()) failures.push(`${locale}: missing ${key}`);
    else if (placeholders(entries[key]) !== placeholders(en[key])) failures.push(`${locale}: interpolation mismatch for ${key}`);
  }
  for (const key of Object.keys(entries)) if (!en[key]) failures.push(`${locale}: extra ${key}`);
}
function walk(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? walk(target) : /\.(tsx?|jsx?)$/.test(entry.name) ? [target] : [];
  });
}
const usages = new Set();
const diagnosticValues = new Set();
const translatedDiagnostics = new Set(Object.values(catalogs.de));
for (const file of walk(path.join(root, 'src')).filter((name) => !name.endsWith('messages.ts'))) {
  const source = ts.createSourceFile(file, readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true);
  const isUi = /[/\\](components|screens)[/\\]/.test(file);
  function visit(node) {
    if (ts.isCallExpression(node) && ['t', 'translate'].includes(node.expression.getText(source))) {
      const key = node.arguments[0];
      if (key && ts.isStringLiteral(key)) {
        usages.add(key.text);
        if (!en[key.text]) failures.push(`${path.relative(root, file)}: unknown key ${key.text}`);
      }
    }
    if (isUi && ts.isJsxText(node) && /[äöüßÄÖÜ]|\b(?:Räume|Favoriten|Diagramme|Geräte|Server|Abbrechen|Speichern|Einstellungen)\b/.test(node.getText(source).trim()))
      failures.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: untranslated UI text`);
    if (isUi && ts.isJsxAttribute(node) && ['accessibilityLabel', 'placeholder'].includes(node.name.text) &&
      node.initializer && ts.isStringLiteral(node.initializer) && /[äöüßÄÖÜ]|\b(?:Raum|Diagramm|Server|Benutzername|Passwort)\b/.test(node.initializer.text))
      failures.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: untranslated UI attribute`);
    if (ts.isStringLiteral(node) && !/[/\\]i18n[/\\]/.test(file))
      diagnosticValues.add(node.text);
    if (/[/\\]services[/\\]/.test(file) && ts.isStringLiteral(node) &&
      /[äöüßÄÖÜ]/.test(node.text) && !translatedDiagnostics.has(node.text))
      failures.push(`${path.relative(root, file)}:${source.getLineAndCharacterOfPosition(node.pos).line + 1}: missing service diagnostic: ${node.text.slice(0, 70)}`);
    ts.forEachChild(node, visit);
  }
  visit(source);
}
// These keys are deliberately selected by runtime enums, ternaries, field definitions or the
// diagnostic classifier rather than passed as a direct string literal to t().
const dynamic = new Set([
  'chart', 'device', 'serverLoading', 'serverDisconnected', 'light', 'dark', 'automatic', 'original', 'modern',
  'connected', 'connecting', 'loadingFhem', 'disconnected', 'leaveDemo', 'demoActive', 'establishingConnection', 'roomNotFound',
  'loadingRoomDevices', 'roomGone', 'demoNeedsConnection', 'emptyRoom', 'periodsBack', 'onePeriodBack',
  'removeFavorite', 'addFavorite', 'newServer', 'editServer', 'saving', 'save',
  'choose', 'edit', 'delete', 'checking', 'stateUnconfirmed', 'unknownState', 'on', 'off',
  'sourceRepository', 'sourcePlatform', 'sourceManual', 'sourceMissing',
  'fieldName', 'fieldUrl', 'fieldUsername', 'fieldPassword',
  'placeholderHome', 'placeholderUrl', 'placeholderUsername', 'placeholderPassword',
  'requestRejected', 'httpStatus', 'switchServerError', 'stepCsrf', 'stepJson', 'stepRoom', 'stepSvg',
  'missingPassword', 'settingsUnreadable', 'credentialsAfterRestore', 'favoritesUnreadable', 'favoritesUnwritable',
]);
for (const key of keys) if (!usages.has(key) && !dynamic.has(key) &&
  !diagnosticValues.has(catalogs.de[key]))
  failures.push(`unused translation key: ${key}`);
if (failures.length) {
  console.error(failures.join('\n'));
  process.exitCode = 1;
} else console.log(`i18n: ${keys.length} matching keys, placeholders and static usages checked`);
