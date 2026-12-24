import { defineConfig } from '@playwright/test';
const baseURL = `http://127.0.0.1:${process.env.NL_TEST_PORT || 4173}`;
export default defineConfig({
  testDir: './tests/docs',
  use: { baseURL, reducedMotion: 'reduce' },
  projects: [
    { name: 'chromium', use: { browserName: 'chromium' } },
    { name: 'firefox', testMatch: '**/sticky-scroll-lock.spec.js', use: { browserName: 'firefox' } },
    { name: 'webkit', testMatch: '**/backdrop-tap.spec.js', use: { browserName: 'webkit' } },
  ],
  webServer: { command: 'node scripts/serve.js', url: `${baseURL}/site-dist/` }
});
