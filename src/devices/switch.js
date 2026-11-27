// -----------------------------------------------------------------------------
// Switching actuators and smart plugs (group 1): on/off only.
// HomePilot reports them through the same `Position` as a shutter: 0 = off,
// anything else = on.
// -----------------------------------------------------------------------------

import { DEVICE_FEATURE_CATEGORIES, DEVICE_FEATURE_TYPES } from '@gladysassistant/integration-sdk';
import { CAP } from '../homepilot/model.js';
import { feature, statuses } from './helpers.js';

const FEATURE = { ON_OFF: 'on-off' };

export const switchDevice = {
  features(device, ids) {
    return [
      feature(ids, FEATURE.ON_OFF, {
        name: 'On/Off',
        category: DEVICE_FEATURE_CATEGORIES.SWITCH,
        type: DEVICE_FEATURE_TYPES.SWITCH.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
      }),
    ];
  },

  states(device, ids, state) {
    const position = statuses(state).Position;
    if (position === undefined || position === null) {
      return [];
    }
    return [
      {
        device_feature_external_id: ids.feature(FEATURE.ON_OFF),
        state: Number(position) !== 0 ? 1 : 0,
      },
    ];
  },

  command(device, featureKey, value) {
    if (featureKey !== FEATURE.ON_OFF) {
      return null;
    }
    return { name: Number(value) === 1 ? CAP.TURN_ON : CAP.TURN_OFF };
  },
};
