import { defineConfig, devices } from '@playwright/test';

const executablePath = process.env.PLAYWRIGHT_CHROMIUM;
const chromium = executablePath ? { launchOptions: { executablePath } } : {};

/** Lo que depende del navegador. El service worker y Drive se prueban en Chromium. */
const portable = {
  testMatch: /(classroom|navigation|preview|review|shell|studio|vault|writing)\.spec\.ts/,
  // En la CI, Firefox y WebKit van más despacio.
  timeout: 60_000,
  expect: { timeout: 10_000 },
};

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:4173',
    locale: 'es-ES',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], ...chromium } },
    {
      name: 'tablet',
      use: {
        ...devices['Desktop Chrome'],
        ...chromium,
        viewport: { width: 820, height: 1180 },
        hasTouch: true,
      },
    },
    { name: 'movil', use: { ...devices['Pixel 7'], ...chromium } },
    { name: 'firefox', ...portable, use: { serviceWorkers: 'block', ...devices['Desktop Firefox'] } },
    { name: 'webkit', ...portable, use: { serviceWorkers: 'block', ...devices['Desktop Safari'] } },
    { name: 'iphone', ...portable, use: { serviceWorkers: 'block', ...devices['iPhone 15'] } },
  ],
  webServer: {
    command: 'npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173',
    reuseExistingServer: !process.env.CI,
  },
});
