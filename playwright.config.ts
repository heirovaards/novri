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
      testIgnore: [/journeys\//, /period-lock\.spec\.ts/, /demo-mode\.spec\.ts/],
      use: { ...devices['Desktop Chrome'] },
    },
    {
      // Demo mode is a per-process setting, so it needs a server of its own: the main one on
      // port 3000 runs with `demo` set (off) so the other specs are not logged out mid-run.
      name: 'demo-mode',
      testMatch: /demo-mode\.spec\.ts/,
      fullyParallel: false,
      use: { ...devices['Desktop Chrome'], baseURL: 'http://localhost:3101' },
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
  webServer: [
    {
      command: 'pnpm start',
      url: 'http://localhost:3000',
      reuseExistingServer: !process.env.CI,
      // Demo mode is on whenever `demo` is absent, which would force-log-out every spec part way
      // through. The second server below is the one that runs with it on.
      env: { demo: process.env.demo ?? '1' },
    },
    {
      // The demo-mode server: `demo` deliberately left unset, and the window squeezed so the spec
      // waits seconds rather than minutes. `.env` must not define `demo` for this to be demo mode
      // — `next start` loads that file itself, and the demo-mode spec documents the precondition.
      command: 'pnpm exec next start -p 3101',
      url: 'http://localhost:3101',
      reuseExistingServer: !process.env.CI,
      env: { DEMO_LOGOUT_MIN_SECONDS: '5', DEMO_LOGOUT_MAX_SECONDS: '8' },
    },
  ],
});
