import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({
  resolve(specifier, context, nextResolve) {
    return nextResolve(specifier.startsWith('.') && !/\.(?:[cm]?[jt]sx?|json)$/.test(specifier) ? `${specifier}.ts` : specifier, context);
  },
  load(url, context, nextLoad) {
    return nextLoad(url, url.endsWith('.json') ? { ...context, importAttributes: { ...context.importAttributes, type: 'json' } } : context);
  },
});

const { thirdPartyLicenses, filterThirdPartyLicenses, summarizeLicensesByType } = await import('../src/services/thirdPartyLicenses.ts');
const sbom = JSON.parse(readFileSync(new URL('../sbom/fhem-control-1.4.0-build17-runtime.cdx.json', import.meta.url), 'utf8'));

test('public runtime SBOM matches all offline third-party works', () => {
  const entries = thirdPartyLicenses.components;
  assert.equal(thirdPartyLicenses.targetBuildNumber, '17');
  assert.equal(thirdPartyLicenses.totalComponents, 187);
  assert.equal(thirdPartyLicenses.componentsMissingLicenseText, 0);
  assert.equal(sbom.specVersion, '1.6');
  assert.equal(sbom.components.length, entries.length);
  const key = (c) => `${c.kind}:${c.name}@${c.version}`;
  assert.equal(new Set(entries.map(key)).size, entries.length);
  assert.deepEqual(new Set(entries.map(key)), new Set(sbom.components.map((c) =>
    `${c.properties.find((p) => p.name === 'fhem-control:kind').value}:${c.name}@${c.version}`)));
  assert.deepEqual(
    Object.fromEntries(Object.entries({ 'native-pod-root': 114, 'metro-javascript': 52, 'signed-IPA-asset': 21 })),
    Object.fromEntries(['native-pod-root', 'metro-javascript', 'signed-IPA-asset'].map((kind) =>
      [kind, entries.filter((entry) => entry.kind === kind).length])),
  );
  assert.ok(entries.every((entry) => entry.licenseText?.length && entry.originalSha256?.length && entry.license));
  assert.equal(new Set(entries.flatMap((entry) => entry.originalSha256)).size, 41);
});

test('license lookup and summary work offline', () => {
  const entries = thirdPartyLicenses.components;
  assert.deepEqual(filterThirdPartyLicenses(entries, ''), entries);
  assert.ok(filterThirdPartyLicenses(entries, 'Ionicons').some((entry) => entry.name === 'Ionicons.ttf'));
  assert.equal(summarizeLicensesByType(entries).reduce((sum, group) => sum + group.count, 0), 187);
});
