// -----------------------------------------------------------------------------
// Integration configuration.
//
// Filled in by the user in Gladys from the `config_schema` of the manifest; the
// SDK fetches it (`gladys.getConfig()`) and notifies every change
// (`gladys.onConfigUpdated()`). This module only provides the defaults and
// normalizes the received object, so the rest of the code never deals with
// `undefined` or with numbers typed as strings.
// -----------------------------------------------------------------------------

// Defaults: they MUST stay consistent with the `default` values of the
// manifest `config_schema` (test/manifest.test.js checks it).
export const DEFAULT_CONFIG = {
  // Address of the HomePilot on the LAN: IP or host name, optionally with a
  // scheme and a port. Empty until the user fills it in.
  host: '',
  // Password of the HomePilot web interface, only when one is set on the hub.
  password: '',
  // Seconds between two reads of the device states.
  refresh_interval: 30,
  // Whether the scenes that HomePilot marks as "not manually executable" can
  // still be started from Gladys.
  include_automatic_scenes: false,
};

/** Bounds of `refresh_interval`, mirrored by the manifest `min`/`max`. */
export const REFRESH_INTERVAL_BOUNDS = { min: 5, max: 3600 };

function toNumber(value, fallback) {
  const number = Number(value);
  return Number.isFinite(number) ? number : fallback;
}

function clamp(value, { min, max }) {
  return Math.min(max, Math.max(min, value));
}

/**
 * Merge the user config with the defaults.
 * @param {Record<string, unknown>} raw config returned by the SDK
 */
export function normalizeConfig(raw = {}) {
  const source = raw ?? {};
  return {
    ...DEFAULT_CONFIG,
    ...source,
    host: typeof source.host === 'string' ? source.host.trim() : DEFAULT_CONFIG.host,
    password: typeof source.password === 'string' ? source.password : DEFAULT_CONFIG.password,
    refresh_interval: clamp(
      Math.round(toNumber(source.refresh_interval, DEFAULT_CONFIG.refresh_interval)),
      REFRESH_INTERVAL_BOUNDS,
    ),
    include_automatic_scenes: source.include_automatic_scenes === true,
  };
}
