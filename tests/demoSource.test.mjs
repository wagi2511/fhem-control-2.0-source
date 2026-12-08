import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { registerHooks } from 'node:module';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });
const { DemoSource, demoConfig, demoFavorites, demoLabel, demoProfileId } = await import('../src/services/demoSource.ts');
const { favoritesForServer, resolveFavorite, toggleFavorite } = await import('../src/services/favorites.ts');
const { displayedSwitchState, isSwitchDevice, switchState } = await import('../src/services/switchDevices.ts');
const { localDataKeys } = await import('../src/services/localData.ts');
const { DEMO_CHOICE_KEY } = await import('../src/services/storageKeys.ts');
const { svgDocument } = await import('../src/services/svgPresentation.ts');

test('synthetic demo covers required areas with valid chart and switch devices', async () => {
  const source = new DemoSource();
  const rooms = source.getRooms();
  assert.equal(rooms.length, 6);
  assert.deepEqual(rooms.map((room) => room.id), [
    'demo:heating', 'demo:solar', 'demo:energy', 'demo:water', 'demo:rooms', 'demo:switches',
  ]);
  assert.equal(demoConfig.url, '');
  assert.equal(demoConfig.password, '');
  assert.equal(demoLabel('Photovoltaik', 'en'), 'Solar power');
  assert.equal(demoLabel('Photovoltaik', 'de'), 'Photovoltaik');
  assert.equal(demoLabel('Demo_Wohnzimmer', 'en'), 'Living room');
  for (const room of rooms) {
    for (const item of room.devices.filter((device) => device.type === 'SVG')) {
      const plots = await source.getSvgPlots(room);
      assert.ok(plots.plots.some((plot) => plot.deviceName === item.name));
    }
  }
  assert.equal(rooms.flatMap((room) => room.devices).filter((device) => device.possibleSets).length, 3);
});

test('every displayed demo name and generated SVG label is English in English mode', async () => {
  const source = new DemoSource();
  const rooms = source.getRooms();
  const displayed = new Set([demoLabel(demoConfig.name, 'en')]);
  for (const room of rooms) {
    displayed.add(demoLabel(room.name, 'en'));
    for (const device of room.devices) {
      displayed.add(demoLabel(device.alias ?? device.name, 'en'));
      if (device.group) displayed.add(demoLabel(device.group, 'en'));
    }
    for (const plot of (await source.getSvgPlots(room)).plots) {
      displayed.add(demoLabel(plot.title, 'en'));
      if (plot.group) displayed.add(demoLabel(plot.group, 'en'));
      const { xml } = await source.getSvgGraphic(plot);
      const svgText = [...xml.matchAll(/<text\b[^>]*>([^<]*)<\/text>/g)].map((match) => match[1]);
      assert.equal(svgText.length, 4);
      assert.ok(svgText.every((text) => /^(?:\d+(?:\.\d+)? (?:°C|kW|l)|23:00|\d{4}-\d{2}-\d{2} · Demo)$/.test(text)));
    }
  }
  for (const favorite of demoFavorites) {
    displayed.add(demoLabel(favorite.roomName, 'en'));
    displayed.add(demoLabel(favorite.label, 'en'));
  }
  assert.deepEqual([...displayed].sort(), [
    'Bathroom', 'Bedroom', 'Energy', 'Energy use', 'Energy use – history', 'Heating',
    'Heating circuit – history', 'Hot water', 'Hot water & water use', 'Household consumption',
    'Living room', 'Living room light', 'Power outlet', 'Return temperature',
    'Room climate', 'Room temperatures', 'Room temperatures – history', 'Solar output',
    'Solar output – history', 'Solar power', 'Solar yield', 'Supply temperature',
    'Switchable devices', 'Water', 'Water today', 'Water use – history', 'Daily use', 'Demo home',
    'Garden pump',
  ].sort());
});

test('demo charts navigate through historical days with SVG for existing fullscreen and zoom views', async () => {
  const source = new DemoSource();
  const plots = await source.getSvgPlots(source.getRooms()[1]);
  const current = await source.getSvgGraphic(plots.plots[0], undefined, 600, 0);
  const previous = await source.getSvgGraphic(plots.plots[0], undefined, 600, -2);
  assert.equal(current.width, 800);
  assert.equal(current.height, 600);
  assert.match(current.xml, /<svg .*viewBox="0 0 800 600"/);
  assert.match(current.xml, /<polyline/);
  assert.equal(svgDocument(current, 'modern').modernApplied, true);
  assert.notEqual(previous.xml, current.xml);
  await assert.rejects(source.getSvgGraphic(plots.plots[0], undefined, 600, 1));
  await assert.rejects(source.getSvgGraphic({ ...plots.plots[0], url: 'https://example.invalid' }));
});

test('demo switches update immediately without FHEM requests or changing another source', async () => {
  const source = new DemoSource();
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw Error('network access in demo'); };
  try {
    const roomsBefore = source.getRooms();
    const device = roomsBefore[5].devices[0];
    const updated = await source.switchDevice(device, 'on');
    assert.equal(updated.readings[0].value, 'on');
    assert.equal((await source.refreshDevice(device)).state, 'on');
    assert.equal(source.getRooms()[5].devices[0].state, 'on');
    assert.equal(roomsBefore[5].devices[0].state, 'off');
    const plot = (await source.getSvgPlots(source.getRooms()[1])).plots[0];
    await source.getSvgGraphic(plot, undefined, 800, -1);
    assert.equal(requests, 0);
    source.reset();
    assert.equal(source.getRooms()[5].devices[0].state, 'off');
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('all demo switches display their initial state without polling or viewport measurement', () => {
  const devices = new DemoSource().getRooms()[5].devices;
  assert.deepEqual(devices.map(switchState), ['off', 'on', 'off']);
  for (const device of devices) {
    assert.equal(isSwitchDevice(device), true);
    assert.equal(device.readings.find((reading) => reading.name === 'state')?.value, device.state);
    assert.equal(displayedSwitchState(device, true, true, false, true, false, false), device.state);
    assert.equal(displayedSwitchState(device, true, false, false, true, false, false), 'unknown');
  }
  const card = readFileSync(new URL('../src/components/SwitchDevicesSection.tsx', import.meta.url), 'utf8');
  assert.match(card, /displayedSwitchState\(latest, canControl, isDemo, visible, stale, unknown, busy\)/);
  assert.match(card, /if \(isDemo \|\| !visible \|\| !canControl\) return;/);
});

test('demo switch toggles, refreshes and favorites share local state across views without network', async () => {
  let published = [];
  const source = new DemoSource((rooms) => { published = rooms; });
  const initial = source.getRooms();
  const production = [{ serverId: 'server', roomName: 'Living room', kind: 'switch', deviceName: 'Lamp', label: 'Lamp' }];
  const originalFetch = globalThis.fetch;
  let requests = 0;
  globalThis.fetch = async () => { requests++; throw Error('unexpected network access'); };
  try {
    for (const startingDevice of initial[5].devices) {
      for (const target of ['on', 'off', 'on', 'off']) {
        const updated = await source.switchDevice(startingDevice, target);
        assert.equal(displayedSwitchState(updated, true, true, false, false, false, false), target);
        assert.equal(switchState(await source.refreshDevice(startingDevice)), target);
        assert.equal(switchState(source.getRooms()[5].devices.find((item) => item.name === startingDevice.name)), target);
        assert.equal(switchState(published[5].devices.find((item) => item.name === startingDevice.name)), target);
        const favorite = { serverId: demoProfileId, roomName: 'Schalter', kind: 'switch', deviceName: startingDevice.name, label: startingDevice.alias };
        const match = resolveFavorite(favorite, demoProfileId, source.getRooms());
        assert.equal(switchState(match.device), target);
      }
    }
    assert.equal(requests, 0);
    assert.deepEqual(production, [{ serverId: 'server', roomName: 'Living room', kind: 'switch', deviceName: 'Lamp', label: 'Lamp' }]);
    assert.equal(favoritesForServer(production, demoProfileId).length, 0);
    assert.deepEqual(initial[5].devices.map(switchState), ['off', 'on', 'off']);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('demo favorites and mode choice are isolated from stored server favorites and cleared with local data', () => {
  const production = [{ serverId: 'srv_existing', roomName: 'Kitchen', kind: 'switch', deviceName: 'Lamp', label: 'Lamp' }];
  const demo = toggleFavorite(demoFavorites, demoFavorites[0]);
  assert.equal(favoritesForServer(demo, demoProfileId).length, demoFavorites.length - 1);
  assert.deepEqual(favoritesForServer(production, 'srv_existing'), production);
  assert.equal(favoritesForServer(production, demoProfileId).length, 0);
  assert.ok(localDataKeys.includes(DEMO_CHOICE_KEY));
  const provider = readFileSync(new URL('../src/components/FhemProvider.tsx', import.meta.url), 'utf8');
  assert.match(provider, /if \(choice === 'demo'\)[\s\S]*?else if \(profile\.url\)/);
  const settings = readFileSync(new URL('../src/screens/SettingsScreen.tsx', import.meta.url), 'utf8');
  assert.match(settings, /ready && !isDemo \? \(\s*<ServerManager/);
  assert.match(settings, /\{!isDemo && <BackupSettings/);
});
