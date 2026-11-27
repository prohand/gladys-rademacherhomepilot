// -----------------------------------------------------------------------------
// The link between one HomePilot and Gladys.
//
// HomePilot has no push channel a third party can subscribe to: everything is
// read. One loop, at the interval of the configuration, does:
//   1. GET /v4/devices (actuators, sensors, transmitters: three requests for
//      the whole house) -> publishChangedStates, only what changed;
//   2. GET /devices/{did} for the few devices whose events matter (wall
//      transmitters, shutters with obstacle detection) -> scene triggers;
//   3. the connection status, the transport badge of every device and the
//      `connection_changed` trigger when the hub goes away or comes back.
// The device list itself (GET /devices) is read at start, on a "scan" from
// Gladys and when a state shows a device the list did not have.
//
// After an order, two extra reads (2 s and 10 s later) show the new position
// of a shutter without waiting for the next lap.
// -----------------------------------------------------------------------------

import { createLogger, DEVICE_TRANSPORTS } from '@gladysassistant/integration-sdk';
import { fireTrigger, SCENE_TRIGGERS } from '../capabilities/triggers.js';
import { buildGladysDevice, commandFor, featureKeyOf, idsOf, statesOf } from '../devices/index.js';
import { channelKey, BUTTON_CLICK } from '../devices/remote.js';
import { stateOfPosition, toGladysPosition, SHUTTER_STATE } from '../devices/cover.js';
import { connectionErrorMessage } from '../messages.js';
import { HomePilotClient, HomePilotError } from './client.js';
import { CAP, KINDS, capabilityMap, describeDevice } from './model.js';

const logger = createLogger({ name: 'homepilot' });

// An unchanged value is re-sent every 30 minutes, so it stays recently dated.
const STATE_HEARTBEAT_MS = 30 * 60 * 1000;
// Extra reads after an order: a shutter needs a few seconds to get going.
const FOLLOW_UP_DELAYS_MS = [2000, 10000];
// A device seen in the states but not in the list triggers a new discovery,
// at most this often.
const REDISCOVERY_MIN_INTERVAL_MS = 10 * 60 * 1000;

const OBSTRUCTIONS = [
  { cap: CAP.OBSTACLE, kind: 'obstacle' },
  { cap: CAP.BLOCKED, kind: 'blocked' },
];

function isTrue(value) {
  return value === true || value === 'true' || value === 1 || value === '1';
}

/** The devices whose events need their full capability list at every lap. */
function watchesEvents(device) {
  return (
    (device.kind === KINDS.REMOTE && device.channels.length > 0) ||
    (device.kind === KINDS.COVER && OBSTRUCTIONS.some(({ cap }) => device.caps.has(cap)))
  );
}

function normalizeName(text) {
  return String(text ?? '')
    .trim()
    .toLowerCase();
}

export class HomePilotSync {
  /**
   * @param {object} options
   * @param {import('@gladysassistant/integration-sdk').GladysIntegration} options.gladys
   * @param {(config: object) => HomePilotClient} [options.createClient] injectable for the tests
   * @param {{ setTimeout: Function, clearTimeout: Function }} [options.timers] injectable for the tests
   * @param {() => void} [options.onChange] called when what the widget shows may have changed
   */
  constructor({ gladys, createClient, timers, onChange } = {}) {
    this.gladys = gladys;
    this.createClient =
      createClient ??
      ((config) => new HomePilotClient({ host: config.host, password: config.password }));
    this.timers = timers ?? { setTimeout, clearTimeout };
    this.onChange = onChange ?? (() => {});
    this.config = null;
    this.client = null;
    this.running = false;
    this.timer = null;
    this.followUps = [];
    this.lap = null;
    this.reset();
  }

  reset() {
    /** @type {Map<string, ReturnType<typeof describeDevice>>} did -> device */
    this.devices = new Map();
    /** @type {Map<string, object>} did -> last state read */
    this.states = new Map();
    /** Last seen value of every watched event capability, `${did}:${cap}`. */
    this.events = new Map();
    this.scenes = [];
    this.firmware = null;
    this.connected = null;
    this.lastError = null;
    this.lastTransports = '';
    this.lastRefreshAt = null;
    this.needsDiscovery = false;
    this.lastDiscoveryAt = null;
  }

  // --- Lifecycle -------------------------------------------------------------

  /** (Re)start with a configuration: forget everything, discover, then loop. */
  async start(config) {
    this.stop();
    this.reset();
    this.config = config;
    try {
      this.client = this.createClient(config);
    } catch (err) {
      this.client = null;
      await this.markDisconnected(err);
      return;
    }
    this.running = true;
    await this.runLap({ discover: true });
  }

  stop() {
    this.running = false;
    if (this.timer) {
      this.timers.clearTimeout(this.timer);
      this.timer = null;
    }
    for (const timer of this.followUps) {
      this.timers.clearTimeout(timer);
    }
    this.followUps = [];
  }

  schedule() {
    if (!this.running) {
      return;
    }
    if (this.timer) {
      this.timers.clearTimeout(this.timer);
    }
    // The callback returns the lap, so a test driving the timers can await it.
    this.timer = this.timers.setTimeout(() => {
      this.timer = null;
      return this.runLap().catch((err) => logger.error('Refresh failed', err));
    }, this.config.refresh_interval * 1000);
  }

  /**
   * One lap of the loop; laps never overlap (a lap asked while one runs waits
   * for it, then runs).
   */
  async runLap({ discover = false } = {}) {
    const previous = this.lap ?? Promise.resolve();
    const lap = previous
      .catch(() => {})
      .then(async () => {
        if (!this.client) {
          return;
        }
        try {
          if (discover || this.needsDiscovery || this.lastDiscoveryAt === null) {
            await this.discover();
          }
          await this.refresh();
        } catch (err) {
          await this.markDisconnected(err);
        } finally {
          this.schedule();
        }
      });
    this.lap = lap;
    try {
      await lap;
    } finally {
      if (this.lap === lap) {
        this.lap = null;
      }
    }
  }

  /** Two extra reads soon after an order, to show its effect quickly. */
  followUp() {
    for (const timer of this.followUps) {
      this.timers.clearTimeout(timer);
    }
    this.followUps = FOLLOW_UP_DELAYS_MS.map((delay) =>
      this.timers.setTimeout(() => {
        if (!this.running) {
          return undefined;
        }
        return this.runLap().catch((err) => logger.error('Refresh failed', err));
      }, delay),
    );
  }

  // --- Reading ---------------------------------------------------------------

  /** Read the device list, the scenes and the firmware; publish the devices. */
  async discover() {
    const rawDevices = await this.client.getDevices();
    const states = await this.client.getStates();
    const devices = new Map();
    for (const raw of rawDevices) {
      const device = describeDevice(raw);
      if (!device) {
        continue;
      }
      devices.set(device.did, device);
      await this.rememberEvents(device, capabilityMap(raw), { fire: false });
    }
    this.devices = devices;
    this.states = states;
    this.needsDiscovery = false;
    this.lastDiscoveryAt = Date.now();
    this.scenes = await this.client.getScenes().catch((err) => {
      logger.warn(`Scenes not read: ${err.message}`);
      return this.scenes;
    });
    this.firmware = await this.client.getFirmware().catch(() => this.firmware);
    logger.info(`HomePilot: ${devices.size} device(s), ${this.scenes.length} scene(s)`);
    // A refusal of Gladys is not a HomePilot failure: log it, the next scan
    // or (re)connection publishes the list again.
    await this.gladys
      .publishDiscoveredDevices(this.discoveredDevices())
      .catch((err) => logger.error('Device list refused by Gladys', err));
  }

  /** The discovery payload of every supported device. */
  discoveredDevices() {
    return [...this.devices.values()]
      .map((device) => buildGladysDevice(this.gladys, device, this.states.get(device.did)))
      .filter(Boolean);
  }

  /** Read every state, publish what changed, then the watched events. */
  async refresh() {
    const states = await this.client.getStates();
    this.states = states;
    this.lastRefreshAt = new Date();
    const published = [];
    for (const device of this.devices.values()) {
      published.push(...statesOf(this.gladys, device, states.get(device.did)));
    }
    if (published.length > 0) {
      // A refusal of Gladys (429, restart) is not a HomePilot failure: the
      // SDK only remembers what Gladys accepted, so the next lap sends it again.
      await this.gladys
        .publishChangedStates(published, { heartbeat: STATE_HEARTBEAT_MS })
        .catch((err) => logger.warn(`States not published: ${err.message}`));
    }
    await this.markConnected();
    await this.pollEvents();
    await this.publishTransports();
    // A device paired on the hub since the last discovery: read the list again
    // at the next lap (at most every 10 minutes), so it shows up in the
    // Gladys discovery tab without a restart.
    const unknown = [...states.values()].some(
      (state) =>
        !this.devices.has(String(state.did)) &&
        describeDevice({ did: state.did, deviceGroup: state.deviceGroup }) !== null,
    );
    const elapsed = Date.now() - (this.lastDiscoveryAt ?? 0);
    this.needsDiscovery = unknown && elapsed >= REDISCOVERY_MIN_INTERVAL_MS;
  }

  /** Read the capabilities of the watched devices and fire their events. */
  async pollEvents() {
    for (const device of this.devices.values()) {
      if (!watchesEvents(device)) {
        continue;
      }
      try {
        const raw = await this.client.getDevice(device.did);
        if (raw) {
          await this.rememberEvents(device, capabilityMap(raw), { fire: true });
        }
      } catch (err) {
        logger.debug(`Events of ${device.name} not read: ${err.message}`);
      }
    }
  }

  /**
   * Compare the event capabilities with the last values seen. The first sight
   * of a value only records it: a key pressed before Gladys started is not a
   * new press.
   */
  async rememberEvents(device, caps, { fire }) {
    const ids = idsOf(this.gladys, device);
    if (device.kind === KINDS.REMOTE) {
      for (const channel of device.channels) {
        const key = `${device.did}:KEY_PUSH_CH${channel}`;
        const stamp = caps.get(`KEY_PUSH_CH${channel}_EVT`)?.timestamp;
        const previous = this.events.get(key);
        if (stamp === undefined || stamp === null) {
          continue;
        }
        this.events.set(key, stamp);
        if (fire && previous !== undefined && previous !== stamp) {
          logger.info(`${device.name}: button ${channel} pressed`);
          await this.gladys
            .publishState(ids.feature(channelKey(channel)), BUTTON_CLICK)
            .catch((err) => logger.warn(`Button state not published: ${err.message}`));
          await fireTrigger(this.gladys, SCENE_TRIGGERS.REMOTE_BUTTON_PRESSED, {
            device: ids.device,
            device_name: device.name,
            channel,
          });
        }
      }
    }
    if (device.kind === KINDS.COVER) {
      for (const { cap, kind } of OBSTRUCTIONS) {
        if (!caps.has(cap)) {
          continue;
        }
        const key = `${device.did}:${cap}`;
        const now = isTrue(caps.get(cap).value);
        const previous = this.events.get(key);
        this.events.set(key, now);
        if (fire && previous === false && now) {
          logger.warn(`${device.name}: ${kind} detected`);
          await fireTrigger(this.gladys, SCENE_TRIGGERS.COVER_OBSTRUCTION, {
            device: ids.device,
            device_name: device.name,
            kind,
          });
        }
      }
    }
  }

  // --- Connection ------------------------------------------------------------

  async markConnected() {
    const wasLost = this.connected === false;
    if (this.connected === true) {
      return;
    }
    this.connected = true;
    this.lastError = null;
    logger.info('HomePilot reachable');
    await this.gladys.setConnectionStatus(true).catch(() => {});
    if (wasLost) {
      await fireTrigger(this.gladys, SCENE_TRIGGERS.CONNECTION_CHANGED, { state: 'restored' });
    }
    this.onChange();
  }

  async markDisconnected(error) {
    const wasConnected = this.connected === true;
    this.lastError = error;
    if (this.connected === false) {
      return;
    }
    this.connected = false;
    const detail = error instanceof HomePilotError ? error.message : String(error?.message);
    logger.warn(`HomePilot unavailable: ${detail}`);
    await this.gladys.setConnectionStatus(false, connectionErrorMessage(error)).catch(() => {});
    await this.publishTransports();
    if (wasConnected) {
      await fireTrigger(this.gladys, SCENE_TRIGGERS.CONNECTION_CHANGED, { state: 'lost' });
    }
    this.onChange();
  }

  /**
   * The transport badge of every device: `local` when the hub answers and
   * reports the device as reachable, `unreachable` otherwise. Only sent when
   * it changed.
   */
  async publishTransports() {
    const entries = [...this.devices.values()].map((device) => {
      const state = this.states.get(device.did);
      const reachable = this.connected === true && state?.statusValid !== false;
      return {
        external_id: idsOf(this.gladys, device).device,
        transport: reachable ? DEVICE_TRANSPORTS.LOCAL : DEVICE_TRANSPORTS.UNREACHABLE,
      };
    });
    const signature = JSON.stringify(entries);
    if (entries.length === 0 || signature === this.lastTransports) {
      return;
    }
    try {
      await this.gladys.publishTransports(entries);
      this.lastTransports = signature;
    } catch (err) {
      logger.debug(`Transports not published: ${err.message}`);
    }
  }

  // --- Orders ----------------------------------------------------------------

  /** The HomePilot device behind a Gladys external id. */
  findByExternalId(externalId) {
    for (const device of this.devices.values()) {
      if (idsOf(this.gladys, device).device === externalId) {
        return device;
      }
    }
    return null;
  }

  requireClient() {
    if (!this.client) {
      throw new Error('HomePilot not configured');
    }
    return this.client;
  }

  /** Run a Gladys order (onSetValue) on the hub. */
  async setValue(gladysDevice, gladysFeature, value) {
    const device = this.findByExternalId(gladysDevice.external_id);
    if (!device) {
      throw new Error(`Unknown HomePilot device: ${gladysDevice.external_id}`);
    }
    const key = featureKeyOf(this.gladys, device, gladysFeature.external_id);
    const command = key === null ? null : commandFor(device, key, value);
    if (!command) {
      throw new Error(`${device.name}: this feature takes no order`);
    }
    logger.info(
      `${device.name}: ${command.name}${command.value === undefined ? '' : ` ${command.value}`}`,
    );
    await this.requireClient().sendCommand(device.did, command.name, command.value);
    this.followUp();
  }

  /** The shutters (not the garage doors), with their current Gladys position. */
  covers() {
    return [...this.devices.values()]
      .filter((device) => device.kind === KINDS.COVER && !device.garage)
      .map((device) => ({
        device,
        position: toGladysPosition(this.states.get(device.did)?.statusesMap?.Position),
      }));
  }

  /** How many shutters are open, closed, in between. */
  coverSummary() {
    const summary = { total: 0, open: 0, closed: 0, partial: 0 };
    for (const { position } of this.covers()) {
      summary.total += 1;
      if (position === null) {
        continue;
      }
      const state = stateOfPosition(position);
      if (state === SHUTTER_STATE.OPEN) {
        summary.open += 1;
      } else if (state === SHUTTER_STATE.CLOSED) {
        summary.closed += 1;
      } else {
        summary.partial += 1;
      }
    }
    return summary;
  }

  /**
   * Open, close or stop every shutter (garage doors excluded, on purpose).
   * @param {'up'|'down'|'stop'} direction
   * @returns {Promise<{ sent: number, failed: number }>}
   */
  async moveAllCovers(direction) {
    const name = { up: CAP.UP, down: CAP.DOWN, stop: CAP.STOP }[direction];
    if (!name) {
      throw new Error(`Unknown direction: ${direction}`);
    }
    const client = this.requireClient();
    let sent = 0;
    let failed = 0;
    for (const { device } of this.covers()) {
      try {
        await client.sendCommand(device.did, name);
        sent += 1;
      } catch (err) {
        failed += 1;
        logger.warn(`${device.name}: ${name} failed: ${err.message}`);
      }
    }
    this.followUp();
    return { sent, failed };
  }

  /** Turn the automatic programs of a device (timers, sun, dusk...) on or off. */
  async setAutomaticMode(externalId, enabled) {
    const device = this.findByExternalId(externalId);
    if (!device || !device.caps.has(CAP.AUTO_MODE)) {
      return false;
    }
    await this.requireClient().sendCommand(device.did, CAP.AUTO_MODE, enabled === true);
    return true;
  }

  // --- Scenes ----------------------------------------------------------------

  /** A scene by its id or its name (case and surrounding spaces ignored). */
  findScene(reference) {
    const wanted = normalizeName(reference);
    if (!wanted) {
      return null;
    }
    return (
      this.scenes.find((scene) => scene.id === wanted) ??
      this.scenes.find((scene) => normalizeName(scene.name) === wanted) ??
      null
    );
  }

  /** Same, reading the scene list again when the scene is not known yet. */
  async resolveScene(reference) {
    let scene = this.findScene(reference);
    if (!scene) {
      this.scenes = await this.requireClient().getScenes();
      scene = this.findScene(reference);
    }
    return scene;
  }

  /** The scenes Gladys may start. */
  runnableScenes() {
    return this.scenes.filter(
      (scene) => this.config?.include_automatic_scenes || isTrue(scene.is_manual_executable),
    );
  }

  /**
   * Start a HomePilot scene.
   * @returns {Promise<{ executed: boolean, scene: object|null, reason?: string }>}
   */
  async runScene(reference) {
    const scene = await this.resolveScene(reference);
    if (!scene) {
      return { executed: false, scene: null, reason: 'not_found' };
    }
    if (!this.config?.include_automatic_scenes && !isTrue(scene.is_manual_executable)) {
      return { executed: false, scene, reason: 'not_manual' };
    }
    logger.info(`Scene "${scene.name}" started`);
    await this.requireClient().executeScene(scene.id);
    this.followUp();
    return { executed: true, scene };
  }

  /** Enable or disable the automatic triggering of a HomePilot scene. */
  async setSceneEnabled(reference, enabled) {
    const scene = await this.resolveScene(reference);
    if (!scene) {
      return { applied: false, scene: null };
    }
    await this.requireClient().setSceneEnabled(scene.id, enabled === true);
    scene.is_enabled = enabled === true ? 1 : 0;
    return { applied: true, scene };
  }
}
