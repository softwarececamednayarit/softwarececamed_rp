import { defineConfig } from '@playwright/test';
import process from 'node:process';

const port = Number(process.env.REGRESION_PUERTO ?? 43755);
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: './tests/regresion',
  timeout: 45_000,
  workers: 1,
  use: {
    baseURL,
    channel: process.env.PLAYWRIGHT_CHANNEL,
    viewport: { width: 1440, height: 900 },
  },
  webServer: {
    command: `npm run dev -- --host 127.0.0.1 --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
    env: { VITE_API_URL: '/api' },
  },
});
