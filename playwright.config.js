import fs from 'node:fs';
import { defineConfig } from '@playwright/test';

const chromeExe = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const edgeExe = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const launchExecutable = fs.existsSync(chromeExe)
  ? chromeExe
  : fs.existsSync(edgeExe)
    ? edgeExe
    : undefined;

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: 'http://127.0.0.1:4173/',
    headless: true,
    serviceWorkers: 'allow',
    launchOptions: launchExecutable ? { executablePath: launchExecutable } : undefined,
  },
  webServer: {
    command: 'node ./node_modules/vite/bin/vite.js preview --port 4173 --host 127.0.0.1 --strictPort',
    url: 'http://127.0.0.1:4173/',
    reuseExistingServer: !process.env.CI,
    timeout: 20_000,
  },
});
