import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e',
  // 30 s is not enough for the heavier specs on this machine: a production build served locally,
  // eight workers on one laptop and several evidence uploads per spec push the slowest of them
  // (Identitas with its three SK files, the axe scans) past it under load. Raised rather than
  // worked around per spec, and still a bound — a hung test fails instead of hanging the run.
  timeout: 60_000,
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: 'html',
  use: {
    baseURL: process.env.PUBLIC_BASE_URL ?? 'http://localhost:3000',
    trace: 'on-first-retry',
  },
  projects: [
    {
      name: 'chromium',
      testIgnore: [/journeys\//, /period-lock\.spec\.ts/],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // `period-lock.spec.ts` submits and locks the one shared period, which turns every screen
      // read-only for every other spec running at that moment — a submit in a parallel spec then
      // fails `assertPeriodOpen` instead of hitting the rule it was testing. It gets its own stage
      // between the parallel pool and the journeys rather than a per-spec workaround.
      name: 'period-lock',
      testMatch: /period-lock\.spec\.ts/,
      dependencies: ['chromium'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Phase 18 journeys each reset the live database in `beforeAll` and acquire a PostgreSQL
      // advisory lock so they never race each other or the parallel phase specs above.
      name: 'journeys',
      testMatch: /journeys\/.*\.spec\.ts/,
      dependencies: ['period-lock'],
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'] },
    },
  ],
  webServer: {
    command: 'pnpm start',
    url: 'http://localhost:3000',
    reuseExistingServer: !process.env.CI,
  },
});
