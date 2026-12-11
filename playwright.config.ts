import { defineConfig, devices } from '@playwright/test';

const E2E_API_PORT = 4100;
const E2E_WEB_PORT = 5174;

export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: false,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${E2E_WEB_PORT}`,
    trace: 'on-first-retry',
    launchOptions: {
      args: ['--no-proxy-server'],
    },
  },
  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: [
    {
      command: 'npx tsx src/index.ts',
      cwd: './apps/api',
      port: E2E_API_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        PORT: String(E2E_API_PORT),
        NODE_ENV: 'test',
        ALLOW_DEV_AUTH_TOKEN: 'true',
        ALLOWED_ORIGINS: `http://127.0.0.1:${E2E_WEB_PORT},http://localhost:${E2E_WEB_PORT}`,
      },
    },
    {
      command: `npx vite --host 127.0.0.1 --port ${E2E_WEB_PORT} --strictPort`,
      cwd: './apps/web',
      port: E2E_WEB_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 30_000,
      env: {
        VITE_API_BASE_URL: `http://127.0.0.1:${E2E_API_PORT}`,
        VITE_CACHE_DIR: 'node_modules/.vite-e2e',
      },
    },
  ],
});
