// -----------------------------------------------------------------------------
// An in-memory HomePilot, served through a `fetch`-compatible function.
//
// It answers the endpoints the client uses, the way the real hub does
// (payload shapes, HTTP 500 on the salt request when no password is set,
// session cookie, 401 without it), and records every request. Tests never
// touch the network.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

const sha256 = (text) => createHash('sha256').update(text, 'utf8').digest('hex');

/** A device of GET /devices, from a few fields. */
export function rawDevice({ did, uid, name, group, product = '', caps = {} }) {
  const capabilities = [
    { name: 'ID_DEVICE_LOC', value: String(did) },
    { name: 'PROT_ID_DEVICE_LOC', value: uid },
    { name: 'NAME_DEVICE_LOC', value: name },
    { name: 'DEVICE_TYPE_LOC', value: String(group) },
    { name: 'PROD_CODE_DEVICE_LOC', value: product },
  ];
  for (const [capName, capValue] of Object.entries(caps)) {
    capabilities.push(
      capValue !== null && typeof capValue === 'object'
        ? { name: capName, ...capValue }
        : { name: capName, value: capValue },
    );
  }
  return { capabilities };
}

/** A small house: every kind of device the integration supports. */
export function sampleHouse() {
  return {
    devices: [
      rawDevice({
        did: 1,
        uid: '407903_1',
        name: 'Living room shutter',
        group: 2,
        product: '14234511',
        caps: {
          GOTO_POS_CMD: '',
          POS_UP_CMD: '',
          POS_DOWN_CMD: '',
          STOP_CMD: '',
          AUTO_MODE_CFG: 'true',
          OBSTACLE_DET_EVT: 'false',
          BLOCK_DET_EVT: 'false',
        },
      }),
      rawDevice({
        did: 2,
        uid: '408000_1',
        name: 'Garage',
        group: 8,
        product: '16901001',
        caps: { POS_UP_CMD: '', POS_DOWN_CMD: '', STOP_CMD: '', GOTO_POS_CMD: '' },
      }),
      rawDevice({
        did: 3,
        uid: '409000_1',
        name: 'Plug',
        group: 1,
        product: '11301001',
        caps: { TURN_ON_CMD: '', TURN_OFF_CMD: '' },
      }),
      rawDevice({
        did: 4,
        uid: '410000_1',
        name: 'Dimmer',
        group: 4,
        product: '11941003',
        caps: { TURN_ON_CMD: '', TURN_OFF_CMD: '', GOTO_POS_CMD: '' },
      }),
      rawDevice({
        did: 5,
        uid: '411000_1',
        name: 'Color bulb',
        group: 72,
        product: '',
        caps: { TURN_ON_CMD: '', TURN_OFF_CMD: '', GOTO_POS_CMD: '', RGB_CFG: '0xFF0000' },
      }),
      rawDevice({
        did: 6,
        uid: '412000_1',
        name: 'Bathroom thermostat',
        group: 5,
        product: '13501001_A',
        caps: { TARGET_TEMPERATURE_CFG: { value: '21.5', min_value: '4', max_value: '28' } },
      }),
      rawDevice({
        did: 7,
        uid: '692187_S_1',
        name: 'Weather sensor',
        group: 3,
        product: '32000064_S',
        caps: {
          TEMP_CURR_DEG_MEA: '2.5',
          WIND_SPEED_MS_MEA: '0',
          LIGHT_VAL_LUX_MEA: '0',
          SUN_HEIGHT_DEG_MEA: '-7',
          SUN_DIRECTION_MEA: '87',
          RAIN_DETECTION_MEA: 'true',
        },
      }),
      rawDevice({
        did: 8,
        uid: '500000_1',
        name: 'Window contact',
        group: 3,
        product: '32003164',
        caps: { CLOSE_CONTACT_MEA: 'closed', BATTERY_LVL_PCT_MEA: '54' },
      }),
      rawDevice({
        did: 9,
        uid: '600000_1',
        name: 'Wall switch',
        group: 10,
        product: '12501006',
        caps: {
          KEY_PUSH_CH1_EVT: { value: 'true', timestamp: 1000 },
          KEY_PUSH_CH2_EVT: { value: 'true', timestamp: 1000 },
          BATT_LOW_EVT: 'false',
        },
      }),
      // The hub itself and an unknown family: not shown in Gladys.
      rawDevice({ did: -1, uid: 'hub', name: 'HomePilot', group: -1 }),
      rawDevice({ did: 99, uid: '999_1', name: 'Unknown', group: 42 }),
    ],
    actuators: [
      {
        did: 1,
        deviceGroup: 2,
        statusValid: true,
        statusesMap: { Manuellbetrieb: 0, Position: 0 },
      },
      { did: 2, deviceGroup: 8, statusValid: true, statusesMap: { Position: 100 } },
      { did: 3, deviceGroup: 1, statusValid: true, statusesMap: { Position: 100 } },
      { did: 4, deviceGroup: 4, statusValid: true, statusesMap: { Position: 40 } },
      {
        did: 5,
        deviceGroup: 72,
        statusValid: true,
        statusesMap: { Position: 80, rgb: '0x00FF00' },
      },
      {
        did: 6,
        deviceGroup: 5,
        statusValid: false,
        batteryStatus: 80,
        statusesMap: { Position: 215, acttemperatur: 198 },
      },
    ],
    meters: [
      {
        did: 7,
        deviceGroup: 3,
        statusValid: true,
        readings: {
          sun_detected: false,
          sun_brightness: 1200,
          sun_direction: 87.0,
          sun_elevation: -7,
          wind_speed: 2.5,
          rain_detected: true,
          temperature_primary: 2.5,
        },
      },
      {
        did: 8,
        deviceGroup: 3,
        statusValid: true,
        batteryStatus: 54,
        readings: { contact_state: 'tilted' },
      },
    ],
    transmitters: [{ did: 9, deviceGroup: 10, statusValid: true, batteryLow: false }],
    scenes: [
      { id: 1, name: 'Good night', description: '', is_enabled: 1, is_manual_executable: 1 },
      { id: 2, name: 'Sunrise', description: '', is_enabled: 1, is_manual_executable: 0 },
    ],
  };
}

function json(status, body, headers = {}) {
  return new Response(body === undefined ? '' : JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  });
}

export class FakeHomePilot {
  /**
   * @param {object} [options]
   * @param {''|'/hp'} [options.prefix] API flavour
   * @param {string} [options.password] hub password, '' for none
   */
  constructor({ prefix = '', password = '', house = sampleHouse() } = {}) {
    this.prefix = prefix;
    this.password = password;
    this.house = house;
    this.salt = 'c0ffee';
    this.sessions = new Set();
    this.requests = [];
    this.commands = [];
    this.sceneActions = [];
    this.reachable = true;
    this.firmware = { version: '5.4.10', hw_platform: 'ampere', sw_platform: 'homepilot' };
    this.fetch = this.fetch.bind(this);
  }

  /** Everything the client sent, as `METHOD path` lines. */
  get calls() {
    return this.requests.map(({ method, path }) => `${method} ${path}`);
  }

  device(did) {
    return this.house.devices.find(
      (device) =>
        device.capabilities.find((cap) => cap.name === 'ID_DEVICE_LOC').value === String(did),
    );
  }

  /** Set (or add) a capability of a device, like the hub does on an event. */
  setCapability(did, name, fields) {
    const device = this.device(did);
    const existing = device.capabilities.find((cap) => cap.name === name);
    if (existing) {
      Object.assign(existing, fields);
    } else {
      device.capabilities.push({ name, ...fields });
    }
  }

  state(did) {
    const { actuators, meters, transmitters } = this.house;
    return [...actuators, ...meters, ...transmitters].find((entry) => entry.did === did);
  }

  async fetch(url, init = {}) {
    if (!this.reachable) {
      throw new TypeError('fetch failed');
    }
    const { pathname, search } = new URL(url);
    const method = init.method ?? 'GET';
    const body = init.body ? JSON.parse(init.body) : undefined;
    this.requests.push({ method, path: `${pathname}${search}`, body, headers: init.headers });

    if (!pathname.startsWith(`${this.prefix}/`)) {
      return json(404, { error_code: 404 });
    }
    const path = pathname.slice(this.prefix.length);

    if (method === 'POST' && path === '/authentication/password_salt') {
      if (!this.password) {
        return json(500, { error_code: 5007, error_description: 'NO_PASSWORD_SET' });
      }
      return json(200, { error_code: 0, password_salt: this.salt });
    }
    if (method === 'POST' && path === '/authentication/login') {
      const expected = sha256(`${this.salt}${sha256(this.password)}`);
      if (body?.password !== expected || body?.password_salt !== this.salt) {
        return json(500, { error_code: 5000 });
      }
      const session = `s${this.sessions.size + 1}`;
      this.sessions.add(session);
      return json(200, { error_code: 0 }, { 'set-cookie': `HPSESSION=${session}; Path=/` });
    }
    if (this.password) {
      const cookie = init.headers?.Cookie ?? '';
      const session = /HPSESSION=([^;]+)/.exec(cookie)?.[1];
      if (!session || !this.sessions.has(session)) {
        return json(401, { error_code: 401 });
      }
    }

    if (method === 'GET' && path === '/devices') {
      return json(200, { error_code: 0, payload: { devices: this.house.devices } });
    }
    const deviceMatch = /^\/devices\/(-?\d+)$/.exec(path);
    if (method === 'GET' && deviceMatch) {
      return json(200, { error_code: 0, payload: { device: this.device(deviceMatch[1]) } });
    }
    if (method === 'PUT' && deviceMatch) {
      this.commands.push({ did: deviceMatch[1], ...body });
      return json(200, { error_code: 0 });
    }
    if (method === 'GET' && path === '/v4/devices') {
      const devtype = new URLSearchParams(search).get('devtype');
      const answers = {
        Actuator: { response: 'get_visible_devices', devices: this.house.actuators },
        Sensor: { response: 'get_meters', meters: this.house.meters },
        Transmitter: { response: 'get_transmitters', transmitters: this.house.transmitters },
      };
      return json(200, answers[devtype] ?? {});
    }
    if (method === 'GET' && path === '/scenes') {
      return json(200, { scenes: this.house.scenes });
    }
    const sceneMatch = /^\/scenes\/(\d+)\/actions$/.exec(path);
    if (method === 'POST' && sceneMatch) {
      this.sceneActions.push({ sid: sceneMatch[1], ...body });
      return json(200, { error_code: 0 });
    }
    if (method === 'GET' && path === '/service/system-update-image/version') {
      return json(200, this.firmware);
    }
    return json(404, { error_code: 404 });
  }
}
