// -----------------------------------------------------------------------------
// Roller shutters, awnings, blinds and garage doors (groups 2 and 8).
//
// HomePilot counts the position from the top: 0 = fully open, 100 = fully
// closed. Gladys counts the other way (100 = open), so every position is
// mirrored on the way in and on the way out. The Gladys shutter state is
// 1 = open, 0 = stopped (somewhere in between), -1 = closed.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { CAP } from '../homepilot/model.js';
import { clampNumber, feature, statuses } from './helpers.js';

export const SHUTTER_STATE = { OPEN: 1, STOP: 0, CLOSED: -1 };

const FEATURE = { STATE: 'state', POSITION: 'position', SLAT: 'slat' };

/** Gladys position (100 = open) from a HomePilot one (0 = open). */
export function toGladysPosition(homePilotPosition) {
  const position = clampNumber(homePilotPosition, 0, 100);
  return position === null ? null : 100 - Math.round(position);
}

/** The shutter state shown for a Gladys position. */
export function stateOfPosition(position) {
  if (position >= 100) {
    return SHUTTER_STATE.OPEN;
  }
  if (position <= 0) {
    return SHUTTER_STATE.CLOSED;
  }
  return SHUTTER_STATE.STOP;
}

function hasSlat(device, state) {
  return device.caps.has(CAP.SET_SLAT_POS) && statuses(state).slatposition !== undefined;
}

export const cover = {
  features(device, ids, state) {
    const features = [
      feature(ids, FEATURE.STATE, {
        name: device.garage ? 'Door' : 'State',
        category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
        type: DEVICE_FEATURE_TYPES.SHUTTER.STATE,
        min: -1,
        max: 1,
        read_only: false,
      }),
    ];
    if (device.caps.has(CAP.GOTO_POS) || statuses(state).Position !== undefined) {
      features.push(
        feature(ids, FEATURE.POSITION, {
          name: 'Position',
          category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
          type: DEVICE_FEATURE_TYPES.SHUTTER.POSITION,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: !device.caps.has(CAP.GOTO_POS),
          has_feedback: true,
        }),
      );
    }
    if (hasSlat(device, state)) {
      features.push(
        feature(ids, FEATURE.SLAT, {
          name: 'Slat position',
          category: DEVICE_FEATURE_CATEGORIES.SHUTTER,
          type: DEVICE_FEATURE_TYPES.SHUTTER.POSITION,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: false,
          has_feedback: true,
        }),
      );
    }
    return features;
  },

  states(device, ids, state) {
    const position = toGladysPosition(statuses(state).Position);
    if (position === null) {
      return [];
    }
    const result = [
      { device_feature_external_id: ids.feature(FEATURE.STATE), state: stateOfPosition(position) },
      { device_feature_external_id: ids.feature(FEATURE.POSITION), state: position },
    ];
    const slat = toGladysPosition(statuses(state).slatposition);
    if (slat !== null && hasSlat(device, state)) {
      result.push({ device_feature_external_id: ids.feature(FEATURE.SLAT), state: slat });
    }
    return result;
  },

  command(device, featureKey, value) {
    if (featureKey === FEATURE.STATE) {
      const order = Number(value);
      if (order === SHUTTER_STATE.OPEN) {
        return { name: CAP.UP };
      }
      if (order === SHUTTER_STATE.CLOSED) {
        return { name: CAP.DOWN };
      }
      return { name: CAP.STOP };
    }
    if (featureKey === FEATURE.POSITION || featureKey === FEATURE.SLAT) {
      const position = clampNumber(value, 0, 100);
      if (position === null) {
        throw new Error(`Invalid position: ${value}`);
      }
      return {
        name: featureKey === FEATURE.POSITION ? CAP.GOTO_POS : CAP.SET_SLAT_POS,
        value: 100 - Math.round(position),
      };
    }
    return null;
  },
};
