// -----------------------------------------------------------------------------
// Dashboard widget "HomePilot" (manifest `widgets`, Gladys 5.1+).
//
// The content is declarative (SDK widget vocabulary): the core renders it with
// its own theme, dark mode and translations. It shows what no device feature
// carries — is the hub reachable, which firmware, how many shutters are open —
// and three buttons: open all, close all, run a HomePilot scene (a small form
// asks for the scene).
// -----------------------------------------------------------------------------

import { createLogger, WIDGET_COLORS } from '@gladysassistant/integration-sdk';
import { localize, pick } from '../i18n.js';

const logger = createLogger({ name: 'widget' });

export const OVERVIEW_WIDGET = 'homepilot_overview';

export const WIDGET_ACTIONS = {
  OPEN_ALL: 'open_all',
  CLOSE_ALL: 'close_all',
  RUN_SCENE: 'run_scene',
};

const T = {
  connection: { en: 'HomePilot', fr: 'HomePilot', de: 'HomePilot', es: 'HomePilot' },
  connected: { en: 'Connected', fr: 'Connecté', de: 'Verbunden', es: 'Conectado' },
  unreachable: { en: 'Unreachable', fr: 'Injoignable', de: 'Nicht erreichbar', es: 'Inaccesible' },
  starting: { en: 'Starting…', fr: 'Démarrage…', de: 'Startet…', es: 'Iniciando…' },
  firmware: { en: 'Firmware', fr: 'Micrologiciel', de: 'Firmware', es: 'Firmware' },
  devices: { en: 'Devices', fr: 'Appareils', de: 'Geräte', es: 'Dispositivos' },
  shutters: {
    en: 'Open shutters',
    fr: 'Volets ouverts',
    de: 'Offene Rollläden',
    es: 'Persianas abiertas',
  },
  openAll: { en: 'Open all', fr: 'Tout ouvrir', de: 'Alle öffnen', es: 'Abrir todo' },
  closeAll: { en: 'Close all', fr: 'Tout fermer', de: 'Alle schließen', es: 'Cerrar todo' },
  runScene: {
    en: 'Run a scene',
    fr: 'Lancer une scène',
    de: 'Szene starten',
    es: 'Iniciar escena',
  },
  scene: { en: 'Scene', fr: 'Scène', de: 'Szene', es: 'Escena' },
  scenePlaceholder: {
    en: 'Name or number',
    fr: 'Nom ou numéro',
    de: 'Name oder Nummer',
    es: 'Nombre o número',
  },
};

function connectionItem(sync) {
  if (sync.connected === true) {
    return { value: T.connected, color: WIDGET_COLORS.SUCCESS };
  }
  if (sync.connected === false) {
    return { value: T.unreachable, color: WIDGET_COLORS.DANGER };
  }
  return { value: T.starting, color: WIDGET_COLORS.NEUTRAL };
}

/** The widget content for the current state of the sync. */
export function overviewContent(sync) {
  const covers = sync.coverSummary();
  const items = [
    { label: T.connection, icon: 'wifi', ...connectionItem(sync) },
    {
      label: T.devices,
      icon: 'cpu',
      value: String(sync.devices.size),
      color: WIDGET_COLORS.NEUTRAL,
    },
  ];
  if (covers.total > 0) {
    items.push({
      label: T.shutters,
      icon: 'sun',
      value: `${covers.open} / ${covers.total}`,
      color: covers.open > 0 ? WIDGET_COLORS.INFO : WIDGET_COLORS.NEUTRAL,
    });
  }
  if (sync.firmware?.version) {
    items.push({
      label: T.firmware,
      icon: 'info',
      value: String(sync.firmware.version),
      color: WIDGET_COLORS.NEUTRAL,
    });
  }
  const components = [{ type: 'status', items }];
  if (covers.total > 0) {
    components.push(
      {
        type: 'button',
        label: T.openAll,
        icon: 'chevrons-up',
        style: 'secondary',
        action: { key: WIDGET_ACTIONS.OPEN_ALL },
      },
      {
        type: 'button',
        label: T.closeAll,
        icon: 'chevrons-down',
        style: 'secondary',
        action: { key: WIDGET_ACTIONS.CLOSE_ALL },
      },
    );
  }
  components.push({
    type: 'button',
    label: T.runScene,
    icon: 'play',
    style: 'primary',
    action: {
      key: WIDGET_ACTIONS.RUN_SCENE,
      fields: [
        {
          key: 'scene',
          type: 'string',
          label: T.scene,
          placeholder: T.scenePlaceholder,
          required: true,
        },
      ],
    },
  });
  return {
    // The computed rows follow the hub: index.js nudges the widget when the
    // connection changes, the TTL is the safety net for the shutter count.
    ttl_seconds: 60,
    components,
  };
}

function coversToast(direction, { sent, failed }) {
  return localize((l) => {
    const verb = pick(
      l,
      direction === 'up'
        ? { en: 'opening', fr: 'ouverture', de: 'öffnen', es: 'abriendo' }
        : { en: 'closing', fr: 'fermeture', de: 'schließen', es: 'cerrando' },
    );
    const failures =
      failed > 0
        ? pick(l, {
            en: `, ${failed} failed`,
            fr: `, ${failed} en échec`,
            de: `, ${failed} fehlgeschlagen`,
            es: `, ${failed} con error`,
          })
        : '';
    return pick(l, {
      en: `${sent} shutter(s) ${verb}${failures}.`,
      fr: `${sent} volet(s) : ${verb}${failures}.`,
      de: `${sent} Rollladen/-läden ${verb}${failures}.`,
      es: `${sent} persiana(s) ${verb}${failures}.`,
    });
  });
}

function sceneToast(result, reference) {
  if (result.executed) {
    return localize((l) =>
      pick(l, {
        en: `Scene "${result.scene.name}" started.`,
        fr: `Scène « ${result.scene.name} » lancée.`,
        de: `Szene „${result.scene.name}“ gestartet.`,
        es: `Escena «${result.scene.name}» iniciada.`,
      }),
    );
  }
  if (result.reason === 'not_manual') {
    return localize((l) =>
      pick(l, {
        en: `Scene "${result.scene.name}" cannot be started by hand (HomePilot setting).`,
        fr: `La scène « ${result.scene.name} » ne peut pas être lancée à la main (réglage HomePilot).`,
        de: `Szene „${result.scene.name}“ kann nicht manuell gestartet werden (HomePilot-Einstellung).`,
        es: `La escena «${result.scene.name}» no se puede iniciar a mano (ajuste de HomePilot).`,
      }),
    );
  }
  return localize((l) =>
    pick(l, {
      en: `No HomePilot scene named "${reference}".`,
      fr: `Aucune scène HomePilot nommée « ${reference} ».`,
      de: `Keine HomePilot-Szene namens „${reference}“.`,
      es: `Ninguna escena de HomePilot llamada «${reference}».`,
    }),
  );
}

// A toast holds at most 200 characters per language.
function shorten(message) {
  return Object.fromEntries(
    Object.entries(message).map(([language, text]) => [
      language,
      text.length > 200 ? `${text.slice(0, 199)}…` : text,
    ]),
  );
}

export const WIDGETS = {
  [OVERVIEW_WIDGET]: {
    async get(sync) {
      logger.debug(`onWidgetGet <- ${OVERVIEW_WIDGET}`);
      return overviewContent(sync);
    },

    async action(sync, { actionKey, values }) {
      logger.info(`onWidgetAction <- ${OVERVIEW_WIDGET}.${actionKey}`);
      if (actionKey === WIDGET_ACTIONS.OPEN_ALL || actionKey === WIDGET_ACTIONS.CLOSE_ALL) {
        const direction = actionKey === WIDGET_ACTIONS.OPEN_ALL ? 'up' : 'down';
        return shorten(coversToast(direction, await sync.moveAllCovers(direction)));
      }
      if (actionKey === WIDGET_ACTIONS.RUN_SCENE) {
        const reference = String(values?.scene ?? '').slice(0, 80);
        return shorten(sceneToast(await sync.runScene(reference), reference));
      }
      // Throwing acks the action as failed: the message reaches the user.
      throw new Error(`Unknown widget action: ${actionKey}`);
    },
  },
};

/**
 * Ask the core to pull every widget again now (fire-and-forget, rate-limited
 * core-side, dropped while disconnected).
 */
export function refreshWidgets(gladys) {
  for (const key of Object.keys(WIDGETS)) {
    gladys.requestWidgetRefresh(key);
  }
}
