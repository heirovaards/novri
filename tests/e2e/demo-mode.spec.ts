import { test, expect } from '@playwright/test';

/**
 * Runs against the second web server in `playwright.config.ts`, started on port 3101 with `demo`
 * left unset and the window squeezed to 5-8 seconds. Every other spec runs against port 3000,
 * where the config sets `demo=1` to keep demo mode off.
 *
 * Precondition: this machine's `.env` must not define `demo`. A developer who has turned demo
 * mode off locally cannot run this spec — `next start` loads `.env` itself, so the setting
 * reaches the demo server too, and the specs below will fail rather than skip quietly.
 */

const DOSEN = { email: 'dosen1@lkps.local', password: 'Lkps#2026demo' };
const CEILING_MS = 12_000;

test.describe.configure({ mode: 'serial' });

test('a signed-in session is thrown back to the login screen with no interaction', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(DOSEN.email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(DOSEN.password);
  await page.getByRole('button', { name: 'Masuk' }).click();

  await expect(page).not.toHaveURL(/\/login$/);

  // No click, no navigation, no typing: the guard's own timer is the only thing acting here.
  await expect(page).toHaveURL(/\/login$/, { timeout: CEILING_MS });
});

test('the deadline is enforced by the server, not only by the browser timer', async ({ page, context }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(DOSEN.email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(DOSEN.password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page).not.toHaveURL(/\/login$/);

  const cookies = await context.cookies();
  expect(cookies.some((cookie) => cookie.name.includes('session_token'))).toBe(true);

  // Close the page so no client timer can run, wait past the ceiling, then come back with the
  // session cookie still in the jar. The redirect can only come from the server rejecting it.
  await page.close();
  const fresh = await context.newPage();
  await new Promise((resolve) => setTimeout(resolve, CEILING_MS));

  await fresh.goto('/dashboard');
  await expect(fresh).toHaveURL(/\/login$/);
});

test('browser storage written during the session does not survive the logout', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email').fill(DOSEN.email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(DOSEN.password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await expect(page).not.toHaveURL(/\/login$/);

  await page.evaluate(() => {
    window.localStorage.setItem('demo-probe', 'typed-by-the-visitor');
    window.sessionStorage.setItem('demo-probe', 'typed-by-the-visitor');
  });

  await expect(page).toHaveURL(/\/login$/, { timeout: CEILING_MS });

  const probes = await page.evaluate(() => [window.localStorage.getItem('demo-probe'), window.sessionStorage.getItem('demo-probe')]);
  expect(probes).toEqual([null, null]);
});
