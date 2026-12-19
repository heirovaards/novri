import { test, expect, type Page } from '@playwright/test';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };
const DTPR = { email: 'dtpr1@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('Kaprodi downloads the full LKPS workbook from /ekspor with the standard filename', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);

  const navLink = page.getByRole('link', { name: 'Pratinjau & Ekspor' });
  await expect(navLink).toBeVisible();
  await navLink.click();

  await expect(page).toHaveURL(/\/ekspor$/);
  await expect(page.getByRole('heading', { name: 'Pratinjau & Ekspor LKPS' })).toBeVisible();
  await expect(page.getByText(/\/ 31/)).toBeVisible();
  await expect(page.getByText(/Tautan bukti pada ekspor \.xlsx hanya dapat dibuka dari jaringan ini/)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Ekspor LKPS Lengkap (.xlsx)' }).click(),
  ]);

  expect(download.suggestedFilename()).toMatch(/^LKPS - Sistem Informasi - TS \d{4}-\d{4} - Lengkap - \d{4}-\d{2}-\d{2}\.xlsx$/);
  const downloadedPath = await download.path();
  expect(downloadedPath).not.toBeNull();
});

test('Criterion preview page exposes criterion and per-table export links', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/kriteria-1/pratinjau');

  await expect(page.getByRole('heading', { name: 'Pratinjau Tabel Resmi — 1. Budaya Mutu' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ekspor Kriteria 1 (.xlsx)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ekspor Tabel 1.A.1' })).toBeVisible();
});

test('DTPR reaches /ekspor and may export (PRD §5 D-21)', async ({ page }) => {
  await signIn(page, DTPR.email, DTPR.password);
  await page.goto('/ekspor');

  await expect(page).toHaveURL(/\/ekspor$/);
  await expect(page.getByRole('heading', { name: 'Pratinjau & Ekspor LKPS' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Ekspor LKPS Lengkap (.xlsx)' })).toBeVisible();
});
