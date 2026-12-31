import { defineConfig, devices } from '@playwright/test';

// Set PORT to run two projects side by side without sharing a server.
const url = `http://127.0.0.1:${process.env.PORT ?? 4179}/any-repo-name/`;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  timeout: 20_000,
  reporter: 'list',
  use: { baseURL: url, actionTimeout: 5_000, trace: 'retain-on-failure' },
  webServer: { command: 'node scripts/serve-subpath.mjs', url, reuseExistingServer: false },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
});
