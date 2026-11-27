// -----------------------------------------------------------------------------
// Entry point of the Rademacher HomePilot integration for Gladys Assistant.
//
// The Gladys supervisor injects GLADYS_HOST_API_URL, GLADYS_INTEGRATION_TOKEN
// and GLADYS_INTEGRATION_SELECTOR: `new GladysIntegration()` reads them. Every
// handler lives in src/app.js; on each (re)connection it reads the config and
// (re)starts the link with the hub (src/homepilot/sync.js).
// -----------------------------------------------------------------------------

import { GladysIntegration, logger } from '@gladysassistant/integration-sdk';
import { registerHandlers } from './src/app.js';

const gladys = new GladysIntegration();
registerHandlers(gladys);

logger.info('Starting the Rademacher HomePilot integration...');
gladys.connect().catch((err) => {
  logger.error('Initial connection failed', err);
  process.exit(1);
});
