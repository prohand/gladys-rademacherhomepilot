// -----------------------------------------------------------------------------
// The integration, wired to a Gladys client.
//
// Kept apart from index.js (which only creates the real client and connects)
// so the tests can wire the very same handlers to the SDK's fake Gladys.
// Every handler is registered BEFORE connect().
// -----------------------------------------------------------------------------

import { logger } from '@gladysassistant/integration-sdk';
import { ACTIONS } from './capabilities/actions.js';
import { SCENE_ACTIONS } from './capabilities/scenes.js';
import { WIDGETS, refreshWidgets } from './capabilities/widget.js';
import { normalizeConfig } from './config.js';
import { HomePilotSync } from './homepilot/sync.js';

/**
 * Register every handler on `gladys` and return the HomePilot link.
 * @param {import('@gladysassistant/integration-sdk').GladysIntegration} gladys
 * @param {object} [options] passed to HomePilotSync (createClient, timers), for the tests
 */
export function registerHandlers(gladys, options = {}) {
  const sync = new HomePilotSync({ ...options, gladys, onChange: () => refreshWidgets(gladys) });

  // --- Discovery: the user opens the Discovery tab ---------------------------
  gladys.onScanRequest(async () => {
    logger.info('onScanRequest -> reading the HomePilot device list');
    await sync.runLap({ discover: true });
  });

  // --- Orders on a device feature --------------------------------------------
  // Throwing acks the order as failed, and Gladys shows the error.
  gladys.onSetValue(async (device, feature, value) => {
    logger.info(`onSetValue <- ${feature.external_id} = ${value}`);
    await sync.setValue(device, feature, value);
  });

  // --- Configuration screen buttons (manifest `actions`) ---------------------
  for (const [key, handler] of Object.entries(ACTIONS)) {
    gladys.onAction(key, (fields) => handler(sync, fields));
  }

  // --- Scene actions (manifest `scene_actions`, Gladys 5.1+) -----------------
  // Scene TRIGGERS need no handler: the sync loop fires them
  // (src/capabilities/triggers.js).
  for (const [key, handler] of Object.entries(SCENE_ACTIONS)) {
    gladys.onSceneAction(key, (fields) => handler(sync, fields));
  }

  // --- Dashboard widget (manifest `widgets`, Gladys 5.1+) --------------------
  for (const [key, widget] of Object.entries(WIDGETS)) {
    gladys.onWidgetGet(key, () => widget.get(sync));
    gladys.onWidgetAction(key, (actionKey, params, { values } = {}) =>
      widget.action(sync, { actionKey, params, values }),
    );
  }

  // --- Configuration saved by the user ---------------------------------------
  gladys.onConfigUpdated(async (newConfig) => {
    logger.info('onConfigUpdated -> restarting the HomePilot link');
    await sync.start(normalizeConfig(newConfig));
    refreshWidgets(gladys);
  });

  // --- Connection lifecycle --------------------------------------------------
  // The SDK logs the WebSocket lifecycle itself (under `gladys-sdk`).
  gladys.on('connected', async () => {
    try {
      await sync.start(normalizeConfig(await gladys.getConfig()));
      // The nudges sent while the socket was down were dropped: re-sync the
      // open dashboards.
      refreshWidgets(gladys);
    } catch (err) {
      logger.error('Post-connection initialization failed', err);
      await gladys
        .setConnectionStatus(false, {
          en: 'Initialization failed, check the integration logs.',
          fr: "L'initialisation a échoué, consultez les logs de l'intégration.",
          de: 'Die Initialisierung ist fehlgeschlagen, prüfe die Logs der Integration.',
          es: 'La inicialización ha fallado, consulte los registros de la integración.',
        })
        .catch(() => {});
    }
  });

  gladys.on('disconnected', () => {
    sync.stop();
  });

  // --- Graceful shutdown (SIGTERM / SIGINT from the supervisor) --------------
  gladys.handleShutdown((signal) => {
    logger.info(`Received ${signal} -> graceful shutdown`);
    sync.stop();
  });

  return sync;
}
