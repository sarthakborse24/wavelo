import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  workers: process.env.CI ? 2 : 3,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://127.0.0.1:4178',
    trace: 'retain-on-failure',
    launchOptions: process.env.WAVELO_BROWSER
      ? { executablePath: process.env.WAVELO_BROWSER }
      : undefined,
  },
  webServer: {
    command: 'npm run dev -- --port 4178 --strictPort',
    url: 'http://127.0.0.1:4178',
    env: {
      VITE_SUPABASE_URL: 'http://127.0.0.1:4178/test-supabase',
      VITE_SUPABASE_ANON_KEY: 'test-publishable-key',
    },
    reuseExistingServer: false,
    timeout: 45000,
  },
})
