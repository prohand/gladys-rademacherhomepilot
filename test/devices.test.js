import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { buildGladysDevice, commandFor, statesOf } from '../src/devices/index.js';
import { formatRgb, parseRgb } from '../src/devices/light.js';
import { describeDevice, KINDS } from '../src/homepilot/model.js';
import { sampleHouse } from './helpers/fakeHomePilot.js';

const house = sampleHouse();
const states = new Map(
  [...house.actuators, ...house.meters, ...house.transmitters].map((s) => [String(s.did), s]),
);
const devices = house.devices.map(describeDevice).filter(Boolean);
const byName = (name) => devices.find((d) => d.name === name);

function stateMap(gladys, device) {
  return Object.fromEntries(
    statesOf(gladys, device, states.get(device.did)).map((s) => [
      s.device_feature_external_id.split(':').pop(),
      s.state,
    ]),
  );
}

test('the device groups map to the supported kinds; the hub and unknown ones are left out', () => {
  assert.deepEqual(
    devices.map((d) => [d.name, d.kind]),
    [
      ['Living room shutter', KINDS.COVER],
      ['Garage', KINDS.COVER],
      ['Plug', KINDS.SWITCH],
      ['Dimmer', KINDS.DIMMER],
      ['Color bulb', KINDS.LIGHT],
      ['Bathroom thermostat', KINDS.THERMOSTAT],
      ['Weather sensor', KINDS.SENSOR],
      ['Window contact', KINDS.SENSOR],
      ['Wall switch', KINDS.REMOTE],
    ],
  );
  assert.equal(byName('Garage').garage, true);
  assert.deepEqual(byName('Wall switch').channels, [1, 2]);
});

test('Gladys accepts the discovery payload of every device', async () => {
  const gladys = createFakeGladys();
  const payload = devices.map((d) => buildGladysDevice(gladys, d, states.get(d.did)));
  await gladys.publishDiscoveredDevices(payload);
  assert.equal(gladys.fake.discoveredDevices.length, devices.length);
});

test('every feature carries the columns Gladys needs to create it', () => {
  const gladys = createFakeGladys();
  for (const device of devices) {
    for (const feature of buildGladysDevice(gladys, device, states.get(device.did)).features) {
      const where = `${device.name} / ${feature.name}`;
      assert.ok(typeof feature.name === 'string' && feature.name.length > 0, `${where}: name`);
      assert.ok(Number.isFinite(feature.min), `${where}: min`);
      assert.ok(Number.isFinite(feature.max), `${where}: max`);
      assert.ok(feature.min <= feature.max, `${where}: min <= max`);
      assert.equal(typeof feature.read_only, 'boolean', `${where}: read_only`);
      assert.equal(typeof feature.has_feedback, 'boolean', `${where}: has_feedback`);
    }
  }
});

test('external ids come from the radio address, not from the hub index', () => {
  const gladys = createFakeGladys();
  const device = buildGladysDevice(gladys, byName('Living room shutter'), states.get('1'));
  assert.equal(device.external_id, 'ext:test-integration:device:uid-407903_1');
  const noUid = describeDevice({ did: 12, deviceGroup: 1, capabilities: [] });
  assert.equal(
    buildGladysDevice(gladys, noUid, undefined).external_id,
    'ext:test-integration:device:did-12',
  );
});

test('a shutter position is mirrored: HomePilot 0 (top) is Gladys 100 (open)', () => {
  const gladys = createFakeGladys();
  const shutter = byName('Living room shutter');
  assert.deepEqual(stateMap(gladys, shutter), { state: 1, position: 100 });
  assert.deepEqual(stateMap(gladys, byName('Garage')), { state: -1, position: 0 });
  states.get('1').statusesMap.Position = 70;
  assert.deepEqual(stateMap(gladys, shutter), { state: 0, position: 30 });
  states.get('1').statusesMap.Position = 0;

  assert.deepEqual(commandFor(shutter, 'state', 1), { name: 'POS_UP_CMD' });
  assert.deepEqual(commandFor(shutter, 'state', -1), { name: 'POS_DOWN_CMD' });
  assert.deepEqual(commandFor(shutter, 'state', 0), { name: 'STOP_CMD' });
  assert.deepEqual(commandFor(shutter, 'position', 30), { name: 'GOTO_POS_CMD', value: 70 });
  assert.deepEqual(commandFor(shutter, 'position', 150), { name: 'GOTO_POS_CMD', value: 0 });
  assert.throws(() => commandFor(shutter, 'position', 'abc'), /Invalid position/);
});

test('a shutter with slats gets a slat feature, mirrored too', () => {
  const gladys = createFakeGladys();
  const raw = sampleHouse().devices[0];
  raw.capabilities.push({ name: 'SET_SLAT_POS_CMD', value: '' });
  const blind = describeDevice(raw);
  const state = { statusesMap: { Position: 20, slatposition: 25 } };
  const keys = buildGladysDevice(gladys, blind, state).features.map((f) =>
    f.external_id.split(':').pop(),
  );
  assert.deepEqual(keys, ['state', 'position', 'slat']);
  const values = statesOf(gladys, blind, state).map((s) => s.state);
  assert.deepEqual(values, [0, 80, 75]);
  assert.deepEqual(commandFor(blind, 'slat', 100), { name: 'SET_SLAT_POS_CMD', value: 0 });
});

test('switches, dimmers and colour lights', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(stateMap(gladys, byName('Plug')), { 'on-off': 1 });
  assert.deepEqual(commandFor(byName('Plug'), 'on-off', 0), { name: 'TURN_OFF_CMD' });
  assert.deepEqual(stateMap(gladys, byName('Dimmer')), { 'on-off': 1, brightness: 40 });
  assert.deepEqual(commandFor(byName('Dimmer'), 'brightness', 55.4), {
    name: 'GOTO_POS_CMD',
    value: 55,
  });
  assert.deepEqual(stateMap(gladys, byName('Color bulb')), {
    'on-off': 1,
    brightness: 80,
    color: 0x00ff00,
  });
  assert.deepEqual(commandFor(byName('Color bulb'), 'color', 0x0000ff), {
    name: 'SET_RGB_CMD',
    value: '0x0000FF',
  });
  assert.equal(parseRgb('0xff8800'), 0xff8800);
  assert.equal(parseRgb('#FF8800'), 0xff8800);
  assert.equal(parseRgb('nope'), null);
  assert.equal(formatRgb(0x10), '0x000010');
});

test('thermostats read tenths of a degree and write half degrees within bounds', () => {
  const gladys = createFakeGladys();
  const thermostat = byName('Bathroom thermostat');
  assert.deepEqual(stateMap(gladys, thermostat), {
    'target-temperature': 21.5,
    temperature: 19.8,
    battery: 80,
  });
  assert.deepEqual(commandFor(thermostat, 'target-temperature', 20.3), {
    name: 'TARGET_TEMPERATURE_CFG',
    value: 20.5,
  });
  assert.deepEqual(commandFor(thermostat, 'target-temperature', 40), {
    name: 'TARGET_TEMPERATURE_CFG',
    value: 28,
  });
  assert.equal(commandFor(thermostat, 'temperature', 20), null, 'a measure takes no order');
});

test('sensors: one feature per measure, a tilted window is open', () => {
  const gladys = createFakeGladys();
  assert.deepEqual(stateMap(gladys, byName('Weather sensor')), {
    temperature: 2.5,
    'wind-speed': 2.5,
    brightness: 1200,
    'sun-height': -7,
    'sun-direction': 87,
    rain: 1,
  });
  assert.deepEqual(stateMap(gladys, byName('Window contact')), { contact: 0, battery: 54 });
  states.get('8').readings.contact_state = 'closed';
  assert.deepEqual(stateMap(gladys, byName('Window contact')), { contact: 1, battery: 54 });
  assert.equal(commandFor(byName('Window contact'), 'contact', 1), null);
});

test('a motion detector reports no light sensor', () => {
  const gladys = createFakeGladys();
  const detector = describeDevice({
    did: 30,
    deviceGroup: 3,
    capabilities: [
      { name: 'MOTION_DETECTION_MEA', value: 'false' },
      { name: 'LIGHT_VAL_LUX_MEA', value: '20' },
    ],
  });
  const keys = buildGladysDevice(gladys, detector, { readings: {} }).features.map((f) =>
    f.external_id.split(':').pop(),
  );
  assert.deepEqual(keys, ['motion']);
});

test('a sensor with no known measure is not shown', () => {
  const gladys = createFakeGladys();
  const empty = describeDevice({ did: 31, deviceGroup: 3, capabilities: [] });
  assert.equal(buildGladysDevice(gladys, empty, { readings: {} }), null);
});

test('wall transmitters: one button per key, battery low', () => {
  const gladys = createFakeGladys();
  const remote = byName('Wall switch');
  const features = buildGladysDevice(gladys, remote, states.get('9')).features;
  assert.deepEqual(
    features.map((f) => [f.external_id.split(':').pop(), f.category, f.type]),
    [
      ['channel-1', 'button', 'click'],
      ['channel-2', 'button', 'click'],
      ['battery-low', 'battery-low', 'binary'],
    ],
  );
  assert.deepEqual(stateMap(gladys, remote), { 'battery-low': 0 });
});
