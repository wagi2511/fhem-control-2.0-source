import assert from 'node:assert/strict';
import test from 'node:test';
import { isSwitchDevice, switchState } from '../src/services/switchDevices.ts';

const device = (overrides = {}) => ({ name: 'Beliebiges Geraet', possibleSets: 'on off toggle', readings: [], ...overrides });

test('erkennt nur echte on/off-Befehle ohne zusätzliche Parameter', () => {
  assert.equal(isSwitchDevice(device()), true);
  assert.equal(isSwitchDevice(device({ possibleSets: 'on:noArg off:noArg' })), true);
  assert.equal(isSwitchDevice(device({ possibleSets: 'on-for-timer off toggle' })), false);
  assert.equal(isSwitchDevice(device({ possibleSets: 'state:on,off' })), false);
  assert.equal(isSwitchDevice(device({ possibleSets: 'on:slider,0,1,100 off' })), false);
  assert.equal(isSwitchDevice(device({ possibleSets: undefined, state: 'on' })), false);
});

test('beachtet setList zusätzlich zu PossibleSets', () => {
  assert.equal(isSwitchDevice(device({ setList: 'on off' })), true);
  assert.equal(isSwitchDevice(device({ setList: 'state:on,off' })), false);
  assert.equal(isSwitchDevice(device({ setList: 'on' })), false);
});

test('zeigt bei unklarem Zustand weder Ein noch Aus an', () => {
  assert.equal(switchState(device({ state: 'on', readings: [{ name: 'state', value: 'off' }] })), 'off');
  assert.equal(switchState(device({ state: 'off', readings: [{ name: 'state', value: 'pending' }] })), 'unknown');
  assert.equal(switchState(device({ state: 'set_on' })), 'unknown');
  assert.equal(switchState(device({ state: 'ON' })), 'on');
});
