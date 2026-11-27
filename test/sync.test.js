import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SCENE_TRIGGERS } from '../src/capabilities/triggers.js';
import { FakeHomePilot } from './helpers/fakeHomePilot.js';
import { discovered, featureId, startSync } from './helpers/setup.js';

test('start: devices discovered, states published, connection reported', async () => {
  const { gladys, sync, timers } = await startSync();
  assert.deepEqual(
    gladys.fake.discoveredDevices.map((d) => d.name),
    [
      'Living room shutter',
      'Garage',
      'Plug',
      'Dimmer',
      'Color bulb',
      'Bathroom thermostat',
      'Weather sensor',
      'Window contact',
      'Wall switch',
    ],
  );
  assert.equal(gladys.fake.lastState(featureId(gladys, 'Living room shutter', 'position')), 100);
  assert.equal(gladys.fake.lastState(featureId(gladys, 'Weather sensor', 'temperature')), 2.5);
  assert.equal(gladys.fake.connectionStatus.connected, true);
  assert.equal(sync.connected, true);
  assert.equal(sync.firmware.version, '5.4.10');
  // Next lap at the configured interval.
  assert.deepEqual(timers.delays, [30_000]);
});

test('transport badges: local, unreachable for a device the hub cannot reach', async () => {
  const { gladys } = await startSync();
  // Every entry ever published, the last one of a device wins.
  const byId = Object.fromEntries(
    gladys.fake.transports.map((t) => [t.device_external_id, t.transport]),
  );
  assert.equal(byId[discovered(gladys, 'Plug').external_id], 'local');
  // statusValid: false in the sample house.
  assert.equal(byId[discovered(gladys, 'Bathroom thermostat').external_id], 'unreachable');
});

test('a lap publishes only what changed', async () => {
  const { gladys, hub, timers } = await startSync();
  const before = gladys.fake.states.length;
  await timers.fire(30_000);
  assert.equal(gladys.fake.states.length, before, 'nothing changed, nothing sent');
  hub.state(3).statusesMap.Position = 0;
  await timers.fire(30_000);
  assert.equal(gladys.fake.states.length, before + 1);
  assert.equal(gladys.fake.lastState(featureId(gladys, 'Plug', 'on-off')), 0);
});

test('an order from Gladys reaches the hub, then two quick reads follow', async () => {
  const { gladys, hub, sync, timers } = await startSync();
  const shutter = discovered(gladys, 'Living room shutter');
  const position = shutter.features.find((f) => f.external_id.endsWith(':position'));
  assert.deepEqual(await gladys.fake.setValue(shutter, position, 25), { success: true });
  assert.deepEqual(hub.commands.at(-1), { did: '1', name: 'GOTO_POS_CMD', value: 75 });
  assert.deepEqual(timers.delays, [2000, 10000, 30_000]);

  hub.state(1).statusesMap.Position = 75;
  await timers.fire(2000);
  assert.equal(gladys.fake.lastState(position.external_id), 25);
  assert.equal(sync.connected, true);
});

test('an order on a read-only feature or an unknown device fails', async () => {
  const { gladys } = await startSync();
  const sensor = discovered(gladys, 'Weather sensor');
  const result = await gladys.fake.setValue(sensor, sensor.features[0], 1);
  assert.equal(result.success, false);
  const ghost = await gladys.fake.setValue(
    { external_id: 'ext:test-integration:device:uid-nope' },
    { external_id: 'ext:test-integration:device:uid-nope:state' },
    1,
  );
  assert.equal(ghost.success, false);
});

test('a wall switch press fires the trigger and clicks the button, once', async () => {
  const { gladys, hub, timers } = await startSync();
  assert.equal(gladys.fake.sceneEvents.length, 0, 'presses before the start are not replayed');
  hub.setCapability(9, 'KEY_PUSH_CH2_EVT', { timestamp: 2000 });
  await timers.fire(30_000);
  const remote = discovered(gladys, 'Wall switch');
  assert.deepEqual(gladys.fake.sceneEvents, [
    {
      key: SCENE_TRIGGERS.REMOTE_BUTTON_PRESSED,
      data: { device: remote.external_id, device_name: 'Wall switch', channel: 2 },
    },
  ]);
  assert.equal(gladys.fake.lastState(`${remote.external_id}:channel-2`), 1);
  await timers.fire(30_000);
  assert.equal(gladys.fake.sceneEvents.length, 1, 'no new press, no new event');
});

test('an obstacle on a shutter fires cover_obstruction on the rising edge', async () => {
  const { gladys, hub, timers } = await startSync();
  hub.setCapability(1, 'OBSTACLE_DET_EVT', { value: 'true' });
  await timers.fire(30_000);
  await timers.fire(30_000);
  const events = gladys.fake.sceneEvents.filter((e) => e.key === SCENE_TRIGGERS.COVER_OBSTRUCTION);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].data, {
    device: discovered(gladys, 'Living room shutter').external_id,
    device_name: 'Living room shutter',
    kind: 'obstacle',
  });
});

test('connection lost then restored: status, badges, triggers', async () => {
  const { gladys, hub, sync, timers } = await startSync();
  hub.reachable = false;
  await timers.fire(30_000);
  assert.equal(sync.connected, false);
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.fr, /injoignable/);
  const badges = Object.fromEntries(
    gladys.fake.transports.map((t) => [t.device_external_id, t.transport]),
  );
  assert.ok(Object.values(badges).every((transport) => transport === 'unreachable'));
  hub.reachable = true;
  await timers.fire(30_000);
  assert.equal(sync.connected, true);
  assert.deepEqual(
    gladys.fake.sceneEvents
      .filter((e) => e.key === SCENE_TRIGGERS.CONNECTION_CHANGED)
      .map((e) => e.data.state),
    ['lost', 'restored'],
  );
});

test('no address: a clear status, no request, no loop', async () => {
  const hub = new FakeHomePilot();
  const { gladys, timers } = await startSync({ hub, config: { host: '' } });
  assert.equal(gladys.fake.connectionStatus.connected, false);
  assert.match(gladys.fake.connectionStatus.message.en, /Enter the address/);
  assert.equal(hub.requests.length, 0);
  assert.deepEqual(timers.delays, []);
});

test('a wrong password says so', async () => {
  const hub = new FakeHomePilot({ password: 'secret' });
  const { gladys } = await startSync({ hub, config: { password: 'oops' } });
  assert.match(gladys.fake.connectionStatus.message.de, /Passwort abgelehnt/);
});

test('moveAllCovers moves the shutters, never the garage door', async () => {
  const { hub, sync } = await startSync();
  assert.deepEqual(await sync.moveAllCovers('down'), { sent: 1, failed: 0 });
  assert.deepEqual(hub.commands, [{ did: '1', name: 'POS_DOWN_CMD' }]);
  await assert.rejects(sync.moveAllCovers('sideways'), /Unknown direction/);
});

test('coverSummary counts the open shutters', async () => {
  const { sync } = await startSync();
  assert.deepEqual(sync.coverSummary(), { total: 1, open: 1, closed: 0, partial: 0 });
});

test('scenes: by name or number, manual ones only unless allowed', async () => {
  const { hub, sync } = await startSync();
  assert.equal((await sync.runScene(' good NIGHT ')).executed, true);
  assert.equal((await sync.runScene('1')).executed, true);
  assert.deepEqual(await sync.runScene('Nope'), {
    executed: false,
    scene: null,
    reason: 'not_found',
  });
  const automatic = await sync.runScene('Sunrise');
  assert.equal(automatic.reason, 'not_manual');
  assert.deepEqual(
    hub.sceneActions.map((a) => a.sid),
    ['1', '1'],
  );

  const open = await startSync({ config: { include_automatic_scenes: true } });
  assert.equal((await open.sync.runScene('Sunrise')).executed, true);
});

test('a scene created after the start is found by reading the list again', async () => {
  const { hub, sync } = await startSync();
  hub.house.scenes.push({ id: 7, name: 'Party', is_manual_executable: 1 });
  assert.equal((await sync.runScene('party')).executed, true);
});

test('automatic mode only on devices that have one', async () => {
  const { gladys, hub, sync } = await startSync();
  assert.equal(
    await sync.setAutomaticMode(discovered(gladys, 'Living room shutter').external_id, false),
    true,
  );
  assert.deepEqual(hub.commands.at(-1), { did: '1', name: 'AUTO_MODE_CFG', value: false });
  assert.equal(await sync.setAutomaticMode(discovered(gladys, 'Plug').external_id, true), false);
});

test('a device paired later is discovered at the next lap', async () => {
  const { gladys, hub, sync, timers } = await startSync();
  sync.lastDiscoveryAt = 0; // pretend the last discovery is old enough
  hub.house.devices.push(
    (await import('./helpers/fakeHomePilot.js')).rawDevice({
      did: 40,
      uid: '777_1',
      name: 'New plug',
      group: 1,
      caps: { TURN_ON_CMD: '' },
    }),
  );
  hub.house.actuators.push({ did: 40, deviceGroup: 1, statusesMap: { Position: 0 } });
  await timers.fire(30_000); // sees the unknown did
  await timers.fire(30_000); // discovers it
  assert.ok(discovered(gladys, 'New plug'));
});

test('stop() cancels every timer', async () => {
  const { sync, timers } = await startSync();
  sync.followUp();
  sync.stop();
  assert.deepEqual(timers.delays, []);
});

test('a refusal of Gladys does not mark the HomePilot unreachable', async (t) => {
  const { gladys, hub, sync, timers } = await startSync();
  t.mock.method(gladys, 'publishChangedStates', async () => {
    throw new Error('429 TOO_MANY_REQUESTS');
  });
  hub.state(3).statusesMap.Position = 0;
  await timers.fire(30_000);
  assert.equal(sync.connected, true);
  assert.equal(gladys.fake.connectionStatus.connected, true);
});

test('a hub without any supported device is not listed again at every lap', async () => {
  const hub = new FakeHomePilot();
  hub.house.devices = [];
  hub.house.actuators = [];
  hub.house.meters = [];
  hub.house.transmitters = [];
  const { timers } = await startSync({ hub });
  const lists = () => hub.calls.filter((c) => c === 'GET /devices').length;
  assert.equal(lists(), 1);
  await timers.fire(30_000);
  assert.equal(lists(), 1);
});
