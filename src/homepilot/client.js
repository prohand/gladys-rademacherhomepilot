// -----------------------------------------------------------------------------
// HTTP client of the Rademacher HomePilot local API.
//
// The HomePilot (9496, Start2Smart, and the "bridge" firmware) exposes a
// JSON API on the LAN, the one its own web interface uses. It comes in two
// flavours that differ only by a path prefix:
//   - ''    : the classic HomePilot firmware (http://<host>/devices);
//   - '/hp' : the newer firmware (http://<host>/hp/devices).
// The prefix is detected once, on the first request, from the authentication
// endpoint both flavours expose.
//
// Authentication is optional (only when the user set a password on the hub):
//   1. POST /authentication/password_salt -> { password_salt }
//   2. POST /authentication/login { password: sha256(salt + sha256(pwd)),
//      password_salt } -> a session cookie, sent with every later request.
// A hub without password answers the salt request with HTTP 500 (error_code
// 5007): that is how "no password needed" is recognized.
//
// No dependency: Node 22+ global fetch, AbortSignal.timeout, node:crypto.
// Nothing here logs the password, the salt or the cookie.
// -----------------------------------------------------------------------------

import { createHash } from 'node:crypto';

/** Every error of the HomePilot API: unreachable hub, bad answer, refused order. */
export class HomePilotError extends Error {
  constructor(message, { status, code, cause } = {}) {
    super(message, { cause });
    this.name = 'HomePilotError';
    this.status = status;
    this.code = code;
  }
}

/** The hub refused the password (or needs one that was not given). */
export class HomePilotAuthError extends HomePilotError {
  constructor(message, options) {
    super(message, options);
    this.name = 'HomePilotAuthError';
  }
}

/** The path prefixes of the two API flavours, the classic one first. */
export const API_PREFIXES = ['', '/hp'];

const DEFAULT_TIMEOUT_MS = 10_000;

function sha256(text) {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * The hashed password HomePilot expects: sha256(salt + sha256(password)).
 * @param {string} password the clear-text password typed by the user
 * @param {string} salt the salt returned by the hub
 */
export function saltPassword(password, salt) {
  return sha256(`${salt}${sha256(password)}`);
}

/**
 * The base URL of the hub, from what the user typed: "192.168.1.20",
 * "homepilot.local:8080", "http://192.168.1.20/" all work. Only http and https
 * are accepted, and the path is ignored (the API lives at the root).
 * @param {string} host
 * @returns {string} e.g. "http://192.168.1.20"
 */
export function normalizeBaseUrl(host) {
  const text = String(host ?? '').trim();
  if (!text) {
    throw new HomePilotError('No HomePilot address configured', { code: 'NO_HOST' });
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `http://${text}`;
  let url;
  try {
    url = new URL(withScheme);
  } catch (cause) {
    throw new HomePilotError('Invalid HomePilot address', { code: 'BAD_HOST', cause });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new HomePilotError('Invalid HomePilot address', { code: 'BAD_HOST' });
  }
  if (url.username || url.password) {
    throw new HomePilotError('Do not put credentials in the HomePilot address', {
      code: 'BAD_HOST',
    });
  }
  return `${url.protocol}//${url.host}`;
}

/** The `name=value` pairs of the Set-Cookie headers of a response. */
function readCookies(response) {
  const headers = response.headers;
  const raw =
    typeof headers.getSetCookie === 'function'
      ? headers.getSetCookie()
      : [headers.get('set-cookie')].filter(Boolean);
  return raw
    .map((line) => line.split(';')[0].trim())
    .filter((pair) => pair.includes('='))
    .join('; ');
}

async function readJson(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export class HomePilotClient {
  /**
   * @param {object} options
   * @param {string} options.host address of the hub (see normalizeBaseUrl)
   * @param {string} [options.password] web interface password, if any
   * @param {number} [options.timeoutMs] timeout of every request
   * @param {typeof fetch} [options.fetch] injectable for the tests
   */
  constructor({ host, password = '', timeoutMs = DEFAULT_TIMEOUT_MS, fetch: fetchImpl } = {}) {
    this.baseUrl = normalizeBaseUrl(host);
    this.password = password ?? '';
    this.timeoutMs = timeoutMs;
    this.fetch = fetchImpl ?? globalThis.fetch;
    // Detected on the first request: '' or '/hp'.
    this.prefix = null;
    this.authRequired = false;
    this.cookie = '';
    this.session = null;
  }

  async raw(method, path, body) {
    const headers = { Accept: 'application/json' };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    if (this.cookie) {
      headers.Cookie = this.cookie;
    }
    let response;
    try {
      response = await this.fetch(`${this.baseUrl}${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
        redirect: 'manual',
      });
    } catch (cause) {
      const timedOut = cause?.name === 'TimeoutError' || cause?.name === 'AbortError';
      throw new HomePilotError(
        timedOut ? 'The HomePilot did not answer in time' : 'The HomePilot cannot be reached',
        { code: timedOut ? 'TIMEOUT' : 'UNREACHABLE', cause },
      );
    }
    return { status: response.status, data: await readJson(response), response };
  }

  /**
   * Find which API flavour the hub speaks and whether it wants a password.
   * Resolves the salt when it does, so the login does not ask for it twice.
   */
  async detect() {
    for (const prefix of API_PREFIXES) {
      const { status, data } = await this.raw('POST', `${prefix}/authentication/password_salt`);
      if (status === 200 && typeof data?.password_salt === 'string') {
        this.prefix = prefix;
        this.authRequired = true;
        return data.password_salt;
      }
      // HTTP 500 + error_code 5007: "no password set on this hub".
      if (status === 500) {
        this.prefix = prefix;
        this.authRequired = false;
        return null;
      }
    }
    throw new HomePilotError('This address does not answer like a HomePilot', {
      code: 'NOT_HOMEPILOT',
    });
  }

  async login(knownSalt) {
    if (!this.password) {
      throw new HomePilotAuthError('The HomePilot asks for a password', {
        code: 'PASSWORD_REQUIRED',
      });
    }
    let salt = knownSalt;
    if (!salt) {
      const { status, data } = await this.raw(
        'POST',
        `${this.prefix}/authentication/password_salt`,
      );
      if (status !== 200 || typeof data?.password_salt !== 'string') {
        throw new HomePilotError('The HomePilot refused to start a session', { status });
      }
      salt = data.password_salt;
    }
    const { status, response } = await this.raw('POST', `${this.prefix}/authentication/login`, {
      password: saltPassword(this.password, salt),
      password_salt: salt,
    });
    if (status !== 200) {
      throw new HomePilotAuthError('The HomePilot refused the password', {
        status,
        code: 'BAD_PASSWORD',
      });
    }
    this.cookie = readCookies(response);
  }

  /** Detect the API and log in, once; concurrent callers share the attempt. */
  async ensureSession() {
    if (this.prefix !== null && (!this.authRequired || this.cookie)) {
      return;
    }
    if (!this.session) {
      this.session = (async () => {
        const salt = this.prefix === null ? await this.detect() : null;
        if (this.authRequired) {
          await this.login(salt);
        }
      })().finally(() => {
        this.session = null;
      });
    }
    await this.session;
  }

  /** Forget the session: the next request detects and logs in again. */
  reset() {
    this.cookie = '';
    this.prefix = null;
  }

  /**
   * One API request, with the session handled: a 401 (expired session, hub
   * rebooted) logs in again and retries once.
   */
  async request(method, path, body) {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      await this.ensureSession();
      const result = await this.raw(method, `${this.prefix}${path}`, body);
      if (result.status === 401 || result.status === 403) {
        this.reset();
        if (attempt === 0) {
          continue;
        }
        throw new HomePilotAuthError('The HomePilot refused the session', {
          status: result.status,
          code: 'BAD_PASSWORD',
        });
      }
      if (result.status < 200 || result.status >= 300) {
        throw new HomePilotError(`HomePilot answered HTTP ${result.status}`, {
          status: result.status,
        });
      }
      return result.data;
    }
    // Not reached: the second attempt either returns or throws.
    throw new HomePilotError('The HomePilot refused the session', { code: 'BAD_PASSWORD' });
  }

  /** Every device known to the hub, with its capabilities (GET /devices). */
  async getDevices() {
    const data = await this.request('GET', '/devices');
    if (data?.error_code !== undefined && data.error_code !== 0) {
      throw new HomePilotError('The HomePilot could not list its devices', {
        code: data.error_code,
      });
    }
    return Array.isArray(data?.payload?.devices) ? data.payload.devices : [];
  }

  /** One device with its capabilities (GET /devices/{did}). */
  async getDevice(did) {
    const data = await this.request('GET', `/devices/${encodeURIComponent(did)}`);
    return data?.payload?.device ?? null;
  }

  /**
   * The live state of every device, keyed by did (string): actuators carry a
   * `statusesMap`, sensors `readings`, transmitters (wall switches) little
   * more than their battery.
   * @returns {Promise<Map<string, object>>}
   */
  async getStates() {
    const states = new Map();
    const kinds = [
      { devtype: 'Actuator', key: 'devices' },
      { devtype: 'Sensor', key: 'meters' },
      { devtype: 'Transmitter', key: 'transmitters' },
    ];
    for (const { devtype, key } of kinds) {
      const data = await this.request('GET', `/v4/devices?devtype=${devtype}`);
      for (const entry of Array.isArray(data?.[key]) ? data[key] : []) {
        if (entry && entry.did !== undefined) {
          states.set(String(entry.did), entry);
        }
      }
    }
    return states;
  }

  /**
   * Send one command to a device (PUT /devices/{did}): POS_UP_CMD,
   * GOTO_POS_CMD with a value, TURN_ON_CMD...
   */
  async sendCommand(did, name, value) {
    const body = value === undefined ? { name } : { name, value };
    const data = await this.request('PUT', `/devices/${encodeURIComponent(did)}`, body);
    if (data?.error_code !== undefined && data.error_code !== 0) {
      throw new HomePilotError(`The HomePilot refused ${name}`, { code: data.error_code });
    }
    return data;
  }

  /** The scenes of the hub, ids as strings. */
  async getScenes() {
    const data = await this.request('GET', '/scenes');
    const scenes = Array.isArray(data?.scenes) ? data.scenes : [];
    return scenes
      .filter((scene) => scene && scene.id !== undefined)
      .map((scene) => ({ ...scene, id: String(scene.id) }));
  }

  /** Run a scene now, as the "play" button of the HomePilot app does. */
  async executeScene(sid) {
    return this.request('POST', `/scenes/${encodeURIComponent(sid)}/actions`, {
      request_type: 'EXECUTESCENE',
      trigger_event: 'TRIGGER_SCENE_MANUALLY_EVT',
    });
  }

  /** Enable or disable the automatic triggering of a scene. */
  async setSceneEnabled(sid, enabled) {
    return this.request('POST', `/scenes/${encodeURIComponent(sid)}/actions`, {
      request_type: 'SWITCHSCENE',
      trigger_event: 'SCENE_MODE_CMD',
      value: enabled === true,
    });
  }

  /** Firmware of the hub: `{ version, hw_platform, sw_platform, ... }`. */
  async getFirmware() {
    return (await this.request('GET', '/service/system-update-image/version')) ?? {};
  }
}
