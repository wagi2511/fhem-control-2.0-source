import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));

test('neutralisierter Export für Build 17 hat konsistente Versionen ohne private Build-Zuordnung', () => {
  const { expo } = read('../app.json');
  const pkg = read('../package.json');
  const lock = read('../package-lock.json');
  const eas = read('../eas.json');
  assert.equal(expo.version, '1.4.0');
  assert.equal(pkg.version, expo.version);
  assert.equal(lock.version, expo.version);
  assert.equal(lock.packages[''].version, expo.version);
  assert.equal(expo.ios.buildNumber, '17');
  assert.equal(expo.ios.bundleIdentifier, 'org.example.fhemcontrol');
  assert.equal(expo.owner, undefined);
  assert.deepEqual(expo.extra.router, {});
  assert.equal(expo.extra.eas, undefined);
  assert.equal(eas.submit, undefined);
  assert.equal(eas.cli.appVersionSource, 'local');
  assert.equal(eas.build.production.autoIncrement, false);
  assert.equal(eas.build.production.distribution, 'store');
  assert.equal(eas.build.preview.distribution, 'internal');
  assert.equal(pkg.private, true);
});

test('SDK 58, iPad-Unterstützung und native Dateimodule bleiben konfiguriert', () => {
  const { expo } = read('../app.json');
  const pkg = read('../package.json');
  assert.match(pkg.dependencies.expo, /^~58\./);
  for (const name of ['expo-document-picker', 'expo-file-system', 'expo-sharing']) {
    assert.match(pkg.dependencies[name], /^~58\./);
  }
  assert.equal(expo.orientation, 'portrait');
  assert.equal(expo.ios.supportsTablet, true);
  assert.notEqual(expo.ios.requireFullScreen, true);
});
