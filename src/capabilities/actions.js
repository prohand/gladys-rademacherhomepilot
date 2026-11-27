// -----------------------------------------------------------------------------
// Manifest actions: the buttons of the Configuration screen. Each handler
// resolves the multi-language message displayed under the button.
// -----------------------------------------------------------------------------

import { localize, pick } from '../i18n.js';
import { connectionErrorMessage } from '../messages.js';

export const ACTION_KEYS = { TEST_CONNECTION: 'test_connection', LIST_SCENES: 'list_scenes' };

// An action message stays short: the list of scenes is cut beyond this.
const MAX_LISTED_SCENES = 20;

export const ACTIONS = {
  /** Read everything again and say what was found. */
  async [ACTION_KEYS.TEST_CONNECTION](sync) {
    if (!sync.client) {
      return connectionErrorMessage(sync.lastError);
    }
    await sync.runLap({ discover: true });
    if (sync.connected !== true) {
      return connectionErrorMessage(sync.lastError);
    }
    const devices = sync.devices.size;
    const scenes = sync.scenes.length;
    const version = sync.firmware?.version ? ` (firmware ${sync.firmware.version})` : '';
    return localize((l) =>
      pick(l, {
        en: `HomePilot connected${version}: ${devices} device(s), ${scenes} scene(s). Find the devices in the Discovery tab.`,
        fr: `HomePilot connecté${version.replace('firmware', 'micrologiciel')} : ${devices} appareil(s), ${scenes} scène(s). Retrouvez les appareils dans l'onglet Découverte.`,
        de: `HomePilot verbunden${version}: ${devices} Gerät(e), ${scenes} Szene(n). Die Geräte findest du im Tab Erkennung.`,
        es: `HomePilot conectado${version}: ${devices} dispositivo(s), ${scenes} escena(s). Encontrará los dispositivos en la pestaña Descubrimiento.`,
      }),
    );
  },

  /** The scenes of the hub, with their number: what the scene actions accept. */
  async [ACTION_KEYS.LIST_SCENES](sync) {
    if (!sync.client) {
      return connectionErrorMessage(sync.lastError);
    }
    sync.scenes = await sync.client.getScenes();
    const scenes = sync.runnableScenes();
    if (scenes.length === 0) {
      return localize((l) =>
        pick(l, {
          en: 'No scene can be started from Gladys: create one in the HomePilot app, with "manual start" allowed.',
          fr: "Aucune scène ne peut être lancée depuis Gladys : créez-en une dans l'application HomePilot, avec le lancement manuel autorisé.",
          de: 'Keine Szene kann aus Gladys gestartet werden: Lege eine in der HomePilot-App an, mit erlaubtem manuellem Start.',
          es: 'Ninguna escena puede iniciarse desde Gladys: cree una en la app HomePilot, con el inicio manual permitido.',
        }),
      );
    }
    const shown = scenes.slice(0, MAX_LISTED_SCENES).map((scene) => `${scene.id}: ${scene.name}`);
    const more = scenes.length - shown.length;
    const list = shown.join(' · ');
    return localize((l) => {
      const tail = more > 0 ? ` (+${more})` : '';
      return `${pick(l, {
        en: 'Scenes',
        fr: 'Scènes',
        de: 'Szenen',
        es: 'Escenas',
      })} — ${list}${tail}`;
    });
  },
};
