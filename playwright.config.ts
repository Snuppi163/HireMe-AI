import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

process.env.HIREME_TEST_TOKEN ??= randomBytes(32).toString('hex');
export default defineConfig({
  testDir: './tests',
  testMatch: '*.spec.ts',
  workers: 1,
  use: {
    baseURL: 'http://127.0.0.1:4173',
    launchOptions: { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE },
  },
  webServer: [
    { command: 'node scripts/e2e-worker.mjs', url: 'http://127.0.0.1:8788/api/health', timeout: 90000, gracefulShutdown: { signal: 'SIGTERM', timeout: 4000 } },
    { command: 'npm run dev -w @hireme/web -- --port 4173 --bypass-lock', url: 'http://127.0.0.1:4173', env: { VITE_API_URL: 'http://127.0.0.1:8788' }, timeout: 60000 },
  ],
});
