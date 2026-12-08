import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const lock = JSON.parse(readFileSync(new URL('../package-lock.json', import.meta.url), 'utf8'));

function versionsOf(name) {
  return Object.entries(lock.packages)
    .filter(([path]) => path.endsWith(`node_modules/${name}`))
    .map(([, value]) => value.version);
}

function atLeast(version, minimum) {
  const parse = (value) => {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
    assert.ok(match, `Version ${value} muss vor einer Sicherheitsfreigabe geprüft werden`);
    return match.slice(1).map(Number);
  };
  const actual = parse(version);
  const required = parse(minimum);
  for (let i = 0; i < required.length; i++) {
    if (actual[i] !== required[i]) return actual[i] > required[i];
  }
  return true;
}

test('bekannte verwundbare URL-Decoder-Versionen werden nicht wieder eingeführt', () => {
  for (const version of versionsOf('decode-uri-component')) {
    assert.ok(atLeast(version, '0.5.1'), `decode-uri-component ${version}: GHSA-vcc3-ghjq-m6fr / GHSA-qr28-fpjm-wq7f`);
  }
});

test('Zertifikats- und UUID-Abhängigkeiten bleiben oberhalb der bekannten Advisory-Grenzen', () => {
  for (const version of versionsOf('node-forge')) {
    assert.ok(atLeast(version, '1.4.1'), `node-forge ${version}: GHSA-86w9-cpqp-85rv`);
  }
  for (const version of versionsOf('uuid')) {
    assert.ok(atLeast(version, '11.1.1'), `uuid ${version}: GHSA-w5hq-g745-h8pq`);
  }
});
