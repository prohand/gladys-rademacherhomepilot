// -----------------------------------------------------------------------------
// Wall transmitters and remote controls (group 10).
//
// A transmitter has no state to read: HomePilot only records, per channel,
// the time of the last key press (the `timestamp` of its KEY_PUSH_CH<n>_EVT
// capability). The sync loop compares those times between two reads and,
// for every channel that changed, publishes a "click" on the channel's
// button feature and fires the `remote_button_pressed` scene trigger.
// Several presses between two reads count as one.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { CAP } from '../homepilot/model.js';
import { clampNumber, feature, toBinary } from './helpers.js';

/** The value Gladys gives a simple click on a button feature. */
export const BUTTON_CLICK = 1;

export function channelKey(channel) {
  return `channel-${channel}`;
}

function hasBatteryLow(device, state) {
  return device.caps.has(CAP.BATTERY_LOW) || state?.batteryLow !== undefined;
}

export const remote = {
  features(device, ids, state) {
    const features = device.channels.map((channel) =>
      feature(ids, channelKey(channel), {
        name: `Button ${channel}`,
        category: DEVICE_FEATURE_CATEGORIES.BUTTON,
        type: DEVICE_FEATURE_TYPES.BUTTON.CLICK,
        min: 0,
        max: 1,
        keep_history: false,
      }),
    );
    if (hasBatteryLow(device, state)) {
      features.push(
        feature(ids, 'battery-low', {
          name: 'Battery low',
          category: DEVICE_FEATURE_CATEGORIES.BATTERY_LOW,
          type: DEVICE_FEATURE_TYPES.BATTERY_LOW.BINARY,
          min: 0,
          max: 1,
        }),
      );
    }
    if (state?.batteryStatus !== undefined) {
      features.push(
        feature(ids, 'battery', {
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
    if (state?.batteryLow !== undefined) {
      result.push({
        device_feature_external_id: ids.feature('battery-low'),
        state: toBinary(state.batteryLow),
      });
    }
    const battery = clampNumber(state?.batteryStatus, 0, 100);
    if (battery !== null) {
      result.push({ device_feature_external_id: ids.feature('battery'), state: battery });
    }
    return result;
  },

  command() {
    return null;
  },
};
