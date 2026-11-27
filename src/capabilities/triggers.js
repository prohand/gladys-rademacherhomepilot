// -----------------------------------------------------------------------------
// Scene triggers (manifest `scene_triggers`, Gladys 5.1+).
//
// A trigger says "this happened, with these details". It is fired with
// `gladys.publishSceneEvent(key, data)`; the `data` keys must be declared as
// `fields` or `variables` of the trigger in the manifest (the core drops the
// others). No handler to register: the sync loop fires them
// (src/homepilot/sync.js).
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'triggers' });

export const SCENE_TRIGGERS = {
  // A key of a wall transmitter / remote control was pressed.
  REMOTE_BUTTON_PRESSED: 'remote_button_pressed',
  // A shutter stopped on an obstacle, or its motor is blocked.
  COVER_OBSTRUCTION: 'cover_obstruction',
  // The HomePilot stopped answering, or answers again.
  CONNECTION_CHANGED: 'connection_changed',
};

/** Fire a trigger; a refusal of Gladys is logged, never thrown at the loop. */
export async function fireTrigger(gladys, key, data) {
  try {
    await gladys.publishSceneEvent(key, data);
  } catch (err) {
    logger.warn(`Scene trigger ${key} not delivered: ${err.message}`);
  }
}
