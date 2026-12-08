import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });

const { appLicenseStatus } = await import('../src/services/appLicense.ts');

test('eigene App-Lizenz ist entschieden (MIT) und stimmt mit der LICENSE-Datei überein', () => {
  assert.equal(appLicenseStatus.decided, true);
  assert.equal(appLicenseStatus.license, 'MIT');
  assert.match(appLicenseStatus.copyrightNotice, /^© 2026 Jochen Wagenblatt$/);
  const license = readFileSync(new URL('../LICENSE', import.meta.url), 'utf8');
  assert.match(license, /^MIT License/);
  assert.match(license, /Copyright \(c\) 2026 Jochen Wagenblatt/);
  assert.doesNotMatch(license, /650 Industries/);
});

test('package.json deklariert dieselbe Lizenz wie LICENSE und appLicenseStatus', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.license, appLicenseStatus.license);
});
