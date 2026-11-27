// -----------------------------------------------------------------------------
// A HomePilotSync wired to the SDK's fake Gladys and an in-memory HomePilot.
// -----------------------------------------------------------------------------

import { createFakeGladys } from '@gladysassistant/integration-sdk/testing';
import { normalizeConfig } from '../../src/config.js';
import { HomePilotClient } from '../../src/homepilot/client.js';
import { registerHandlers } from '../../src/app.js';
import { FakeHomePilot } from './fakeHomePilot.js';
import { createFakeTimers } from './fakeTimers.js';

export async function startSync({ hub = new FakeHomePilot(), config = {}, start = true } = {}) {
  const gladys = createFakeGladys();
  const timers = createFakeTimers();
  // The same handlers as index.js, on the fake Gladys.
  const sync = registerHandlers(gladys, {
    timers,
    createClient: (cfg) =>
      new HomePilotClient({ host: cfg.host, password: cfg.password, fetch: hub.fetch }),
  });
  const fullConfig = normalizeConfig({ host: '192.168.1.20', ...config });
  if (start) {
    await sync.start(fullConfig);
  }
  return {
    gladys,
    hub,
    sync,
    timers,
    config: fullConfig,
  };
}

/** The discovered device whose name is given. */
export function discovered(gladys, name) {
  return gladys.fake.discoveredDevices.find((device) => device.name === name);
}

/** The external id of a feature of a discovered device, by feature key. */
export function featureId(gladys, name, key) {
  return `${discovered(gladys, name).external_id}:${key}`;
}
