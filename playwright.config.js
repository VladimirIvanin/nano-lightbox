import { defineConfig } from '@playwright/test';
const baseURL = `http://127.0.0.1:${process.env.NL_TEST_PORT || 4173}`;
export default defineConfig({
  testDir: './tests/browser',
  use: { baseURL, reducedMotion: 'reduce' },
  workers: process.env.NL_TEST_WORKERS ? Number(process.env.NL_TEST_WORKERS) : undefined,
  projects: ['chromium', 'firefox', 'webkit'].map(browserName => ({ name: browserName, use: { browserName } })),
  webServer: { command: 'node scripts/serve.js', url: `${baseURL}/examples/modal.html` }
});
