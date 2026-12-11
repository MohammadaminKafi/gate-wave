import { defineConfig, devices } from '@playwright/test';

// End-to-end tests run against a production build served by scripts/serve.mjs (the public
// server, with its security headers) under the GitHub Pages sub-path, on a spare port, so a
// server already running on 59500 is not touched.
// Set E2E_BASE_URL to test an already running server instead (e.g. http://<ip>:59500/).
const PORT = Number(process.env.E2E_PORT ?? 59517);
const BASE = process.env.E2E_BASE_PATH ?? '/gate-wave/';
const external = process.env.E2E_BASE_URL;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list']],
  use: {
    baseURL: external ?? `http://127.0.0.1:${PORT}${BASE}`,
    trace: 'retain-on-failure',
    acceptDownloads: true,
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: external
    ? undefined
    : {
        command: `npx vite build --outDir dist-e2e && npx vite build --mode single && node scripts/serve.mjs`,
        env: { BASE_PATH: BASE, ROOT: 'dist-e2e', HOST: '127.0.0.1', PORT: String(PORT) },
        url: `http://127.0.0.1:${PORT}${BASE}`,
        reuseExistingServer: false,
        timeout: 180_000,
      },
});
