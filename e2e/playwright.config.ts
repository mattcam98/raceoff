import { defineConfig } from '@playwright/test';
import { browser, software } from '../scripts/harness';

export default defineConfig({
  testDir: '.',
  outputDir: '../test-results',
  fullyParallel: true,
  // Several races drawn at once on one graphics card (or, in CI, on the processor) only slow each other down.
  workers: software ? 2 : 3,
  timeout: software ? 180_000 : 60_000,
  expect: { timeout: software ? 30_000 : 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [['list'], ['github']] : 'list',
  use: { launchOptions: browser, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
});
