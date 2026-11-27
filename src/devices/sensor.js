// -----------------------------------------------------------------------------
// Sensors (group 3): weather and sun sensors, door/window contacts, motion
// detectors, smoke alarms...
//
// A sensor gets one Gladys feature per measure it has: the capability says so
// (TEMP_CURR_DEG_MEA...), and so does a reading already present in its state
// (some firmwares omit the capability). The values come from the `readings`
// of GET /v4/devices?devtype=Sensor, the battery from `batteryStatus`.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES as CATEGORIES,
  DEVICE_FEATURE_TYPES as TYPES,
  DEVICE_FEATURE_UNITS as UNITS,
} from '@gladysassistant/integration-sdk';
import { CAP } from '../homepilot/model.js';
import { clampNumber, feature, readings, toBinary } from './helpers.js';

// Gladys reads an opening sensor as 1 = closed, 0 = open. HomePilot says
// "closed", "tilted" or "open": a tilted window is not closed.
function contactValue(text) {
  return text === 'closed' ? 1 : 0;
}

/** Every measure a HomePilot sensor can report, in the order shown in Gladys. */
export const MEASURES = [
  {
    key: 'temperature',
    cap: CAP.TEMPERATURE,
    reading: 'temperature_primary',
    name: 'Temperature',
    category: CATEGORIES.TEMPERATURE_SENSOR,
    type: TYPES.SENSOR.DECIMAL,
    unit: UNITS.CELSIUS,
    min: -40,
    max: 80,
  },
  {
    key: 'wind-speed',
    cap: CAP.WIND_SPEED,
    reading: 'wind_speed',
    name: 'Wind speed',
    category: CATEGORIES.SPEED_SENSOR,
    type: TYPES.SPEED_SENSOR.DECIMAL,
    unit: UNITS.METER_PER_SECOND,
    min: 0,
    max: 60,
  },
  {
    key: 'brightness',
    cap: CAP.BRIGHTNESS,
    reading: 'sun_brightness',
    name: 'Brightness',
    category: CATEGORIES.LIGHT_SENSOR,
    type: TYPES.SENSOR.DECIMAL,
    unit: UNITS.LUX,
    min: 0,
    max: 150000,
  },
  {
    key: 'sun-height',
    cap: CAP.SUN_HEIGHT,
    reading: 'sun_elevation',
    name: 'Sun elevation',
    category: CATEGORIES.ANGLE_SENSOR,
    type: TYPES.SENSOR.DECIMAL,
    unit: UNITS.DEGREE,
    min: -90,
    max: 90,
  },
  {
    key: 'sun-direction',
    cap: CAP.SUN_DIRECTION,
    reading: 'sun_direction',
    name: 'Sun direction',
    category: CATEGORIES.ANGLE_SENSOR,
    type: TYPES.SENSOR.DECIMAL,
    unit: UNITS.DEGREE,
    min: 0,
    max: 360,
  },
  {
    key: 'rain',
    cap: CAP.RAIN,
    reading: 'rain_detected',
    name: 'Rain',
    category: CATEGORIES.RAIN_SENSOR,
    type: TYPES.SENSOR.BINARY,
    min: 0,
    max: 1,
    convert: toBinary,
  },
  {
    key: 'contact',
    cap: CAP.CONTACT,
    reading: 'contact_state',
    name: 'Opening',
    category: CATEGORIES.OPENING_SENSOR,
    type: TYPES.SENSOR.BINARY,
    min: 0,
    max: 1,
    convert: contactValue,
  },
  {
    key: 'motion',
    cap: CAP.MOTION,
    reading: 'movement_detected',
    name: 'Motion',
    category: CATEGORIES.MOTION_SENSOR,
    type: TYPES.SENSOR.BINARY,
    min: 0,
    max: 1,
    convert: toBinary,
  },
  {
    key: 'smoke',
    cap: CAP.SMOKE,
    reading: 'smoke_detected',
    name: 'Smoke',
    category: CATEGORIES.SMOKE_SENSOR,
    type: TYPES.SENSOR.BINARY,
    min: 0,
    max: 1,
    convert: toBinary,
  },
];

const BATTERY = { key: 'battery', cap: CAP.BATTERY };

function measuresOf(device, state) {
  const values = readings(state);
  return MEASURES.filter((measure) => {
    // A motion detector reports a brightness too, but only to decide when to
    // react: it is not a light sensor worth a feature (same choice as the
    // HomePilot app).
    if (measure.key === 'brightness' && device.caps.has(CAP.MOTION)) {
      return false;
    }
    return device.caps.has(measure.cap) || values[measure.reading] !== undefined;
  });
}

function hasBattery(device, state) {
  return device.caps.has(BATTERY.cap) || state?.batteryStatus !== undefined;
}

export const sensor = {
  features(device, ids, state) {
    const features = measuresOf(device, state).map((measure) =>
      feature(ids, measure.key, {
        name: measure.name,
        category: measure.category,
        type: measure.type,
        ...(measure.unit ? { unit: measure.unit } : {}),
        min: measure.min,
        max: measure.max,
      }),
    );
    if (hasBattery(device, state)) {
      features.push(
        feature(ids, BATTERY.key, {
          name: 'Battery',
          category: CATEGORIES.BATTERY,
          type: TYPES.BATTERY.INTEGER,
          unit: UNITS.PERCENT,
          min: 0,
          max: 100,
        }),
      );
    }
    return features;
  },

  states(device, ids, state) {
    const values = readings(state);
    const result = [];
    for (const measure of measuresOf(device, state)) {
      const raw = values[measure.reading];
      if (raw === undefined || raw === null) {
        continue;
      }
      const value = measure.convert ? measure.convert(raw) : clampNumber(raw, -1e9, 1e9);
      if (value !== null) {
        result.push({ device_feature_external_id: ids.feature(measure.key), state: value });
      }
    }
    const battery = clampNumber(state?.batteryStatus, 0, 100);
    if (battery !== null) {
      result.push({ device_feature_external_id: ids.feature(BATTERY.key), state: battery });
    }
    return result;
  },

  command() {
    return null;
  },
};
