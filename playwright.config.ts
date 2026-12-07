import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests run against the production static export served by
 * `npm start` (run `npm run build` first). WebGL is provided by the GPU when
 * available and by SwiftShader otherwise, so the 3D checks also work on CI
 * machines without a graphics card (slowly).
 */
const PORT = Number(process.env.E2E_PORT ?? 4173);
const baseURL = process.env.E2E_BASE_URL ?? `http://127.0.0.1:${PORT}`;

const gpuArgs = ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-unsafe-swiftshader'];
const launchOptions = { args: process.platform === 'win32' ? gpuArgs : ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'] };

export default defineConfig({
  testDir: './tests/e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: process.env.CI ? 1 : 2,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    // Reduced motion keeps scroll-driven animations deterministic.
    reducedMotion: 'reduce',
  },
  projects: [
    {
      name: 'desktop',
      testIgnore: /mobile\.spec\.ts/,
      use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, launchOptions },
    },
    {
      name: 'mobile',
      testMatch: /mobile\.spec\.ts|navigation\.spec\.ts/,
      use: { ...devices['Pixel 7'], launchOptions },
    },
    {
      // Portrait tablet layout checks (Chromium with a tablet viewport and touch).
      name: 'tablet',
      testMatch: /navigation\.spec\.ts/,
      use: { browserName: 'chromium', viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, launchOptions },
    },
  ],
  webServer: process.env.E2E_BASE_URL
    ? undefined
    : {
        command: 'node scripts/serve-static.mjs',
        url: `${baseURL}/`,
        env: { PORT: String(PORT) },
        reuseExistingServer: !process.env.CI,
        timeout: 30_000,
      },
});
