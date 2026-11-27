// -----------------------------------------------------------------------------
// What a HomePilot device is, read from GET /devices.
//
// Every device of that list is a bag of "capabilities": `{ name, value,
// read_only, timestamp, min_value, max_value, step_size }`. A few of them
// describe the device (ID_DEVICE_LOC, NAME_DEVICE_LOC, DEVICE_TYPE_LOC...),
// the others say what it can do (GOTO_POS_CMD, TURN_ON_CMD...) or report an
// event (KEY_PUSH_CH1_EVT, OBSTACLE_DET_EVT...). The device group
// (DEVICE_TYPE_LOC) decides the kind; the capabilities decide the features.
// -----------------------------------------------------------------------------

/** Names of the capabilities this integration reads or sends. */
export const CAP = {
  // Identity
  ID: 'ID_DEVICE_LOC',
  UID: 'PROT_ID_DEVICE_LOC',
  NAME: 'NAME_DEVICE_LOC',
  GROUP: 'DEVICE_TYPE_LOC',
  PRODUCT: 'PROD_CODE_DEVICE_LOC',
  VERSION: 'VERSION_CFG',
  // Commands
  PING: 'PING_CMD',
  UP: 'POS_UP_CMD',
  DOWN: 'POS_DOWN_CMD',
  STOP: 'STOP_CMD',
  GOTO_POS: 'GOTO_POS_CMD',
  SET_SLAT_POS: 'SET_SLAT_POS_CMD',
  TURN_ON: 'TURN_ON_CMD',
  TURN_OFF: 'TURN_OFF_CMD',
  TARGET_TEMPERATURE: 'TARGET_TEMPERATURE_CFG',
  RGB: 'RGB_CFG',
  SET_RGB: 'SET_RGB_CMD',
  AUTO_MODE: 'AUTO_MODE_CFG',
  // Events
  OBSTACLE: 'OBSTACLE_DET_EVT',
  BLOCKED: 'BLOCK_DET_EVT',
  BATTERY_LOW: 'BATT_LOW_EVT',
  // Measures of the sensors
  TEMPERATURE: 'TEMP_CURR_DEG_MEA',
  WIND_SPEED: 'WIND_SPEED_MS_MEA',
  BRIGHTNESS: 'LIGHT_VAL_LUX_MEA',
  SUN_HEIGHT: 'SUN_HEIGHT_DEG_MEA',
  SUN_DIRECTION: 'SUN_DIRECTION_MEA',
  RAIN: 'RAIN_DETECTION_MEA',
  CONTACT: 'CLOSE_CONTACT_MEA',
  BATTERY: 'BATTERY_LVL_PCT_MEA',
  MOTION: 'MOTION_DETECTION_MEA',
  SMOKE: 'SMOKE_DETECTION_MEA',
};

/** The kinds of device this integration knows how to show in Gladys. */
export const KINDS = {
  COVER: 'cover',
  SWITCH: 'switch',
  DIMMER: 'dimmer',
  LIGHT: 'light',
  THERMOSTAT: 'thermostat',
  SENSOR: 'sensor',
  REMOTE: 'remote',
};

// DEVICE_TYPE_LOC -> kind. Group 8 is a garage door opener: it moves like a
// shutter (up, down, stop, position). Groups 70 to 76 are the light families
// (on/off, dimmable, colour...): their capabilities tell them apart.
const GROUP_KINDS = {
  1: KINDS.SWITCH,
  2: KINDS.COVER,
  3: KINDS.SENSOR,
  4: KINDS.DIMMER,
  5: KINDS.THERMOSTAT,
  8: KINDS.COVER,
  10: KINDS.REMOTE,
  70: KINDS.LIGHT,
  71: KINDS.LIGHT,
  72: KINDS.LIGHT,
  73: KINDS.LIGHT,
  74: KINDS.LIGHT,
  75: KINDS.LIGHT,
  76: KINDS.LIGHT,
};

/** The capabilities of a raw device, by name. */
export function capabilityMap(rawDevice) {
  const map = new Map();
  for (const capability of rawDevice?.capabilities ?? []) {
    if (capability && typeof capability.name === 'string') {
      map.set(capability.name, capability);
    }
  }
  return map;
}

function value(caps, name) {
  const capability = caps.get(name);
  return capability?.value === undefined || capability.value === null
    ? undefined
    : String(capability.value);
}

function numberOr(text, fallback) {
  const number = Number(text);
  return text !== undefined && text !== '' && Number.isFinite(number) ? number : fallback;
}

/** The channels of a wall transmitter: KEY_PUSH_CH<n>_EVT capabilities. */
export function remoteChannels(caps) {
  const channels = [];
  for (const name of caps.keys()) {
    const match = /^KEY_PUSH_CH(\d+)_EVT$/.exec(name);
    if (match) {
      channels.push(Number(match[1]));
    }
  }
  return channels.sort((a, b) => a - b);
}

/**
 * The integration's view of one HomePilot device, or null when its group is
 * not supported (the hub itself, an unknown family).
 * @param {object} rawDevice one entry of GET /devices `payload.devices`
 */
export function describeDevice(rawDevice) {
  const caps = capabilityMap(rawDevice);
  const did =
    value(caps, CAP.ID) ?? (rawDevice?.did === undefined ? undefined : String(rawDevice.did));
  const group = numberOr(value(caps, CAP.GROUP) ?? rawDevice?.deviceGroup, NaN);
  const kind = GROUP_KINDS[group];
  if (did === undefined || !kind) {
    return null;
  }
  const uid = value(caps, CAP.UID) || rawDevice?.uid;
  const target = caps.get(CAP.TARGET_TEMPERATURE);
  return {
    did,
    // The radio address (+ channel) of the device: it survives a reset of the
    // hub, whereas the did is only the hub's own index. External ids are
    // built from it when it exists.
    uid: uid ? String(uid) : undefined,
    name: value(caps, CAP.NAME) || rawDevice?.name || `HomePilot ${did}`,
    product: value(caps, CAP.PRODUCT) || rawDevice?.deviceNumber || '',
    group,
    kind,
    garage: group === 8,
    caps: new Set(caps.keys()),
    channels: kind === KINDS.REMOTE ? remoteChannels(caps) : [],
    targetTemperature: {
      min: numberOr(target?.min_value, 4),
      max: numberOr(target?.max_value, 28),
    },
  };
}

/** The stable part of the external id of a device. */
export function platformIdOf(device) {
  return device.uid ? `uid-${device.uid}` : `did-${device.did}`;
}
