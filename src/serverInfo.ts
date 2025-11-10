import { AirweaveSDKClient } from '@airweave/sdk';
import { log } from '@tigerdata/mcp-boilerplate';
import { ServerContext } from './types.js';

export const serverInfo = {
  name: 'airweave-mcp',
  version: '1.0.0',
} as const;

const AIRWEAVE_API_KEY = process.env.AIRWEAVE_API_KEY;
if (!AIRWEAVE_API_KEY) {
  throw new Error('AIRWEAVE_API_KEY environment variable is required.');
}

const AIRWEAVE_BASE_URL = process.env.AIRWEAVE_BASE_URL || 'http://localhost:8001';

const AIRWEAVE_REQUEST_RETRIES = process.env.AIRWEAVE_REQUEST_RETRIES
  ? parseInt(process.env.AIRWEAVE_REQUEST_RETRIES)
  : 2;

const AIRWEAVE_TIMEOUT_SECONDS = process.env.AIRWEAVE_TIMEOUT_SECONDS
  ? parseInt(process.env.AIRWEAVE_TIMEOUT_SECONDS)
  : 30;

log.info('Initializing Airweave SDK client', {
  baseUrl: AIRWEAVE_BASE_URL,
  retries: AIRWEAVE_REQUEST_RETRIES,
  timeout: AIRWEAVE_TIMEOUT_SECONDS,
});

// Initialize Airweave SDK client
const airweaveClient = new AirweaveSDKClient({
  apiKey: AIRWEAVE_API_KEY,
  baseUrl: AIRWEAVE_BASE_URL,
});

export const context: ServerContext = {
  airweaveClient,
  baseUrl: AIRWEAVE_BASE_URL,
};
