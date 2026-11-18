import { defineConfig } from '@playwright/test';
import { E2E_PORT } from './tests/e2e/constants.ts';

export default defineConfig({
  testDir: 'tests/e2e',
  // One shared throwaway server and database: run serially for reproducible data.
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${E2E_PORT}`,
    trace: 'off',
    // Optional: a preinstalled Chromium (e.g. in the cloud container). Normally unset.
    launchOptions: process.env.PW_CHROMIUM_PATH ? { executablePath: process.env.PW_CHROMIUM_PATH } : {},
  },
  projects: [
    { name: 'mobile', use: { browserName: 'chromium', viewport: { width: 375, height: 812 } } },
    { name: 'desktop', use: { browserName: 'chromium', viewport: { width: 1280, height: 800 } } },
  ],
  webServer: {
    command: `npm run build && node tests/e2e/server.ts --port ${E2E_PORT}`,
    url: `http://127.0.0.1:${E2E_PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
