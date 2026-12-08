import assert from 'node:assert/strict';
import test from 'node:test';
import { switchInViewport } from '../src/services/switchVisibility.ts';

test('nur teilweise oder vollständig sichtbare Karten lösen Zustands-Polling aus', () => {
  assert.equal(switchInViewport(100, 60, 50, 200), true);
  assert.equal(switchInViewport(40, 30, 50, 200), true);
  assert.equal(switchInViewport(230, 40, 50, 200), true);
  assert.equal(switchInViewport(250, 40, 50, 200), false);
  assert.equal(switchInViewport(0, 50, 50, 200), false);
  assert.equal(switchInViewport(100, 0, 50, 200), false);
});

test('unbrauchbare Messungen dürfen keine Geräte anmelden', () => {
  assert.equal(switchInViewport(NaN, 60, 0, 300), false);
  assert.equal(switchInViewport(20, 60, 0, 0), false);
});
