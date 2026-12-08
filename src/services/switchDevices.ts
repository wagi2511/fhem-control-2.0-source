import type { Device } from '../types/fhem';

export type SwitchState = 'on' | 'off' | 'unknown';

// Only standalone no-argument commands are safe to represent as binary switches.
// A setList of "state:on,off" is NOT the same as "set <device> on/off".
function hasBinaryCommands(value: string): boolean {
  const commands = new Set(value.split(/\s+/).map((token) => token.toLowerCase()).filter(Boolean));
  const supports = (command: string) => commands.has(command) || commands.has(`${command}:noarg`);
  return supports('on') && supports('off');
}

export function isSwitchDevice(device: Device): boolean {
  return !!device.possibleSets && hasBinaryCommands(device.possibleSets) &&
    (device.setList === undefined || hasBinaryCommands(device.setList));
}

export function switchState(device: Device): SwitchState {
  const stateReading = device.readings.find((reading) => reading.name === 'state');
  const value = (stateReading?.value ?? device.state)?.trim().toLowerCase();
  return value === 'on' || value === 'off' ? value : 'unknown';
}

export function displayedSwitchState(device: Device, canControl: boolean, isDemo: boolean,
  visible: boolean, stale: boolean, unknown: boolean, busy: boolean): SwitchState {
  return !canControl || (unknown && !busy) || (!isDemo && (stale || !visible))
    ? 'unknown' : switchState(device);
}
