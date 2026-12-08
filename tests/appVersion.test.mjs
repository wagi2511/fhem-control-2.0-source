import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const readJson = (path) => JSON.parse(readFileSync(new URL(`../${path}`, import.meta.url), 'utf8'));

test('offizielle App-Version stimmt mit der Paketversion überein', () => {
  const app = readJson('app.json').expo;
  const pkg = readJson('package.json');
  assert.match(app.version, /^\d+\.\d+\.\d+$/);
  assert.equal(pkg.version, app.version);
  assert.match(app.ios.buildNumber, /^[1-9]\d*$/);
});

test('Store-Builds übernehmen die manuell festgelegte iOS-Build-Nummer', () => {
  const eas = readJson('eas.json');
  assert.equal(eas.cli.appVersionSource, 'local');
  assert.equal(eas.build.preview.distribution, 'internal');
  assert.notEqual(eas.build.preview.developmentClient, true);
  assert.notEqual(eas.build.preview.autoIncrement, true);
  assert.equal(eas.build.production.distribution, 'store');
  assert.equal(eas.build.production.autoIncrement, false);
});
