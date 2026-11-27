// -----------------------------------------------------------------------------
// Dimmers (group 4) and lights (groups 70 to 76).
//
// The brightness is the `Position` of the device (0 to 100), set with
// GOTO_POS_CMD. A colour light also carries RGB_CFG: its colour reads as
// "0xRRGGBB" in `statusesMap.rgb` and is set with SET_RGB_CMD in the same
// format; Gladys stores it as the integer 0xRRGGBB.
// -----------------------------------------------------------------------------

import {
  DEVICE_FEATURE_CATEGORIES,
  DEVICE_FEATURE_TYPES,
  DEVICE_FEATURE_UNITS,
} from '@gladysassistant/integration-sdk';
import { CAP, KINDS } from '../homepilot/model.js';
import { clampNumber, feature, statuses } from './helpers.js';

const FEATURE = { ON_OFF: 'on-off', BRIGHTNESS: 'brightness', COLOR: 'color' };

const MAX_COLOR = 0xffffff;

function hasBrightness(device) {
  return device.kind === KINDS.DIMMER || device.caps.has(CAP.GOTO_POS);
}

function hasColor(device) {
  return device.caps.has(CAP.RGB) || device.caps.has(CAP.SET_RGB);
}

/** 0xRRGGBB from "0xRRGGBB" (or "RRGGBB", "#RRGGBB"), null otherwise. */
export function parseRgb(text) {
  if (typeof text !== 'string') {
    return null;
  }
  const match = /^(?:0x|#)?([0-9a-f]{6})$/i.exec(text.trim());
  return match ? Number.parseInt(match[1], 16) : null;
}

/** "0xRRGGBB" from 0xRRGGBB. */
export function formatRgb(color) {
  return `0x${Math.round(color).toString(16).toUpperCase().padStart(6, '0')}`;
}

export const light = {
  features(device, ids) {
    const features = [
      feature(ids, FEATURE.ON_OFF, {
        name: 'On/Off',
        category: DEVICE_FEATURE_CATEGORIES.LIGHT,
        type: DEVICE_FEATURE_TYPES.LIGHT.BINARY,
        min: 0,
        max: 1,
        read_only: false,
        has_feedback: true,
      }),
    ];
    if (hasBrightness(device)) {
      features.push(
        feature(ids, FEATURE.BRIGHTNESS, {
          name: 'Brightness',
          category: DEVICE_FEATURE_CATEGORIES.LIGHT,
          type: DEVICE_FEATURE_TYPES.LIGHT.BRIGHTNESS,
          unit: DEVICE_FEATURE_UNITS.PERCENT,
          min: 0,
          max: 100,
          read_only: false,
          has_feedback: true,
        }),
      );
    }
    if (hasColor(device)) {
      features.push(
        feature(ids, FEATURE.COLOR, {
          name: 'Color',
          category: DEVICE_FEATURE_CATEGORIES.LIGHT,
          type: DEVICE_FEATURE_TYPES.LIGHT.COLOR,
          min: 0,
          max: MAX_COLOR,
          read_only: false,
          has_feedback: true,
        }),
      );
    }
    return features;
  },

  states(device, ids, state) {
    const result = [];
    const position = clampNumber(statuses(state).Position, 0, 100);
    if (position !== null) {
      result.push({
        device_feature_external_id: ids.feature(FEATURE.ON_OFF),
        state: position > 0 ? 1 : 0,
      });
      if (hasBrightness(device)) {
        result.push({
          device_feature_external_id: ids.feature(FEATURE.BRIGHTNESS),
          state: Math.round(position),
        });
      }
    }
    const color = parseRgb(statuses(state).rgb);
    if (color !== null && hasColor(device)) {
      result.push({ device_feature_external_id: ids.feature(FEATURE.COLOR), state: color });
    }
    return result;
  },

  command(device, featureKey, value) {
    if (featureKey === FEATURE.ON_OFF) {
      return { name: Number(value) === 1 ? CAP.TURN_ON : CAP.TURN_OFF };
    }
    if (featureKey === FEATURE.BRIGHTNESS) {
      const brightness = clampNumber(value, 0, 100);
      if (brightness === null) {
        throw new Error(`Invalid brightness: ${value}`);
      }
      return { name: CAP.GOTO_POS, value: Math.round(brightness) };
    }
    if (featureKey === FEATURE.COLOR) {
      const color = clampNumber(value, 0, MAX_COLOR);
      if (color === null) {
        throw new Error(`Invalid color: ${value}`);
      }
      return { name: CAP.SET_RGB, value: formatRgb(color) };
    }
    return null;
  },
};
