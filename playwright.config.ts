import { defineConfig, devices } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';

function hasBundledChromium(): boolean {
  const localAppData = process.env.LOCALAPPDATA;
  if (!localAppData) return false;
  const cacheDir = path.join(localAppData, 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return false;
  return fs
    .readdirSync(cacheDir)
    .some((name) => name.startsWith('chromium-'));
}

const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const edgePath = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const useChannel = hasBundledChromium()
  ? undefined
  : fs.existsSync(chromePath)
  ? 'chrome'
  : fs.existsSync(edgePath)
  ? 'msedge'
  : undefined;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  timeout: 60_000,
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      use: {
        ...devices['Desktop Chrome'],
        ...(useChannel ? { channel: useChannel } : {}),
      },
    },
  ],
  webServer: {
    command: 'npm run start -- -p 3000',
    url: 'http://127.0.0.1:3000/api/health',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
