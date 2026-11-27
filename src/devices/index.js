// -----------------------------------------------------------------------------
// Device registry: from a HomePilot device (src/homepilot/model.js) to what
// Gladys sees.
//
// Each kind lives in its own module and exposes the same shape:
//   - features(device, ids, state): the Gladys features of the device. Every
//     feature carries `name`, `min`, `max`, `read_only` and `has_feedback`
//     (NOT NULL in Gladys, see helpers.js);
//   - states(device, ids, state): the feature values read from a HomePilot
//     state (GET /v4/devices), in the publishStates format;
//   - command(device, featureKey, value): the HomePilot command for a Gladys
//     order, `{ name, value? }`, or null when the feature takes no order.
// -----------------------------------------------------------------------------

import { KINDS, platformIdOf } from '../homepilot/model.js';
import { cover } from './cover.js';
import { light } from './light.js';
import { remote } from './remote.js';
import { sensor } from './sensor.js';
import { switchDevice } from './switch.js';
import { thermostat } from './thermostat.js';

export const KIND_MODULES = {
  [KINDS.COVER]: cover,
  [KINDS.SWITCH]: switchDevice,
  [KINDS.DIMMER]: light,
  [KINDS.LIGHT]: light,
  [KINDS.THERMOSTAT]: thermostat,
  [KINDS.SENSOR]: sensor,
  [KINDS.REMOTE]: remote,
};

// One namespace for every kind: the external id must not change if a future
// version classifies a device differently (a dimmer read as a light...).
const EXTERNAL_ID_TYPE = 'device';

/** The external ids of a HomePilot device: `{ device, feature(key) }`. */
export function idsOf(gladys, device) {
  return gladys.externalIds(EXTERNAL_ID_TYPE, platformIdOf(device));
}

/**
 * The discovery payload of one device, or null when it has nothing to show
 * (a sensor whose measures are all unknown to Gladys).
 */
export function buildGladysDevice(gladys, device, state) {
  const module = KIND_MODULES[device.kind];
  const ids = idsOf(gladys, device);
  const features = module.features(device, ids, state);
  if (features.length === 0) {
    return null;
  }
  return {
    name: device.name,
    external_id: ids.device,
    features,
    params: [
      { name: 'homepilot_did', value: device.did },
      { name: 'homepilot_product', value: device.product || 'unknown' },
    ],
  };
}

/** The states of one device, in the publishStates format. */
export function statesOf(gladys, device, state) {
  if (!state) {
    return [];
  }
  return KIND_MODULES[device.kind].states(device, idsOf(gladys, device), state);
}

/** The key of a feature (the part after the device id), from its external id. */
export function featureKeyOf(gladys, device, featureExternalId) {
  const prefix = `${idsOf(gladys, device).device}:`;
  return featureExternalId.startsWith(prefix) ? featureExternalId.slice(prefix.length) : null;
}

/** The HomePilot command of a Gladys order, or null when the feature takes none. */
export function commandFor(device, featureKey, value) {
  return KIND_MODULES[device.kind].command(device, featureKey, value);
}
