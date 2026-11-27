// -----------------------------------------------------------------------------
// Room thermostats and radiator valves (group 5).
//
// HomePilot reports temperatures in tenths of a degree: the set point in
// `statusesMap.Position` (215 = 21.5 °C) and the measured one in
// `statusesMap.acttemperatur`. The set point is written in degrees with
// TARGET_TEMPERATURE_CFG, within the min/max the capability declares.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { CAP } from '../homepilot/model.js';
import { clampNumber, feature, statuses } from './helpers.js';

const FEATURE = { TARGET: 'target-temperature', TEMPERATURE: 'temperature', BATTERY: 'battery' };

function tenths(value) {
  const number = clampNumber(value, -1000, 1000);
  return number === null ? null : Math.round(number) / 10;
}

export const thermostat = {
  features(device, ids, state) {
    const features = [
      feature(ids, FEATURE.TARGET, {
        name: 'Set point',
        category: DEVICE_FEATURE_CATEGORIES.THERMOSTAT,
        type: DEVICE_FEATURE_TYPES.THERMOSTAT.TARGET_TEMPERATURE,
        unit: DEVICE_FEATURE_UNITS.CELSIUS,
        min: device.targetTemperature.min,
        max: device.targetTemperature.max,
        read_only: false,
        has_feedback: true,
      }),
      feature(ids, FEATURE.TEMPERATURE, {
        name: 'Temperature',
        category: DEVICE_FEATURE_CATEGORIES.TEMPERATURE_SENSOR,
        type: DEVICE_FEATURE_TYPES.SENSOR.DECIMAL,
        unit: DEVICE_FEATURE_UNITS.CELSIUS,
        min: -20,
        max: 60,
      }),
    ];
    if (state?.batteryStatus !== undefined) {
      features.push(
        feature(ids, FEATURE.BATTERY, {
          name: 'Battery',
          category: DEVICE_FEATURE_CATEGORIES.BATTERY,
          type: DEVICE_FEATURE_TYPES.BATTERY.INTEGER,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
        }),
      );
    }
    return features;
  },

  states(device, ids, state) {
    const result = [];
    const target = tenths(statuses(state).Position);
    if (target !== null) {
      result.push({ device_feature_external_id: ids.feature(FEATURE.TARGET), state: target });
    }
    const temperature = tenths(statuses(state).acttemperatur);
    if (temperature !== null) {
      result.push({
        device_feature_external_id: ids.feature(FEATURE.TEMPERATURE),
        state: temperature,
      });
    }
    const battery = clampNumber(state?.batteryStatus, 0, 100);
    if (battery !== null) {
      result.push({ device_feature_external_id: ids.feature(FEATURE.BATTERY), state: battery });
    }
    return result;
  },

  command(device, featureKey, value) {
    if (featureKey !== FEATURE.TARGET) {
      return null;
    }
    const { min, max } = device.targetTemperature;
    const target = clampNumber(value, min, max);
    if (target === null) {
      throw new Error(`Invalid set point: ${value}`);
    }
    // HomePilot thermostats step by 0.5 °C.
    return { name: CAP.TARGET_TEMPERATURE, value: Math.round(target * 2) / 2 };
  },
};
