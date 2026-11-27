// -----------------------------------------------------------------------------
// Scene actions (manifest `scene_actions`, Gladys 5.1+).
//
// Each handler receives the RESOLVED fields (scene variables substituted,
// defaults applied; a `"source": "devices"` field is the chosen device
// external_id) and resolves the declared `outputs` (scalars only). A scene
// action is never a condition: a scene that cannot run, a device without
// automatic mode... are outputs, not failures — the scene author gates on
// them. Throwing (hub unreachable) fails this action only.
// -----------------------------------------------------------------------------

import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'scenes' });

export const SCENE_ACTION_KEYS = {
  RUN_SCENE: 'run_homepilot_scene',
  SET_SCENE_ENABLED: 'set_homepilot_scene_enabled',
  SET_AUTOMATIC_MODE: 'set_automatic_mode',
  MOVE_ALL_COVERS: 'move_all_covers',
};

/** Directions accepted by `move_all_covers`, as declared in the manifest. */
export const COVER_DIRECTIONS = ['up', 'down', 'stop'];

/**
 * The scene action handlers, keyed by manifest key. Each one is called as
 * `handler(sync, fields)`; index.js registers them with onSceneAction.
 */
export const SCENE_ACTIONS = {
  async [SCENE_ACTION_KEYS.RUN_SCENE](sync, { scene }) {
    const result = await sync.runScene(scene);
    if (!result.executed) {
      logger.warn(`Scene "${scene}" not started (${result.reason})`);
    }
    return { executed: result.executed, scene_name: result.scene?.name ?? '' };
  },

  async [SCENE_ACTION_KEYS.SET_SCENE_ENABLED](sync, { scene, enabled }) {
    const result = await sync.setSceneEnabled(scene, enabled === true);
    return { applied: result.applied };
  },

  async [SCENE_ACTION_KEYS.SET_AUTOMATIC_MODE](sync, { device, enabled }) {
    const applied = await sync.setAutomaticMode(device, enabled === true);
    return { applied };
  },

  async [SCENE_ACTION_KEYS.MOVE_ALL_COVERS](sync, { direction }) {
    const { sent, failed } = await sync.moveAllCovers(
      COVER_DIRECTIONS.includes(direction) ? direction : 'stop',
    );
    return { moved: sent, failed };
  },
};
