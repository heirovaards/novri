import { test, expect, type Page } from '@playwright/test';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('a planned but unbuilt page explains that it is still being built', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  // `/kriteria-2/data-lulusan` was this fixture until phase 11 built it; `/kriteria-3/sarana-penelitian`
  // (phase 12) is the next still-genuinely-unbuilt page.
  await page.goto('/kriteria-3/sarana-penelitian');

  await expect(page.getByText('Sedang dibangun')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tabel 3.A.1 Sarana Penelitian' })).toBeVisible();
  await expect(page.getByText(/Fase 12/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Kembali ke Dashboard' })).toBeVisible();
});

test('the lecturer can reach an unbuilt page from the sidebar, which marks it "Segera"', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);

  const link = page.getByRole('link', { name: /3\. Relevansi Penelitian/ });
  await expect(link).toBeVisible();
  await expect(link.getByText('Segera')).toBeVisible();

  await link.click();
  await expect(page.getByText('Sedang dibangun')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tabel 3.A.1 Sarana Penelitian' })).toBeVisible();
});

test('a URL that is not planned at all is a real 404, not "under construction"', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/kriteria-9/tidak-ada');

  await expect(page.getByText('Halaman tidak ditemukan')).toBeVisible();
  await expect(page.getByText('Sedang dibangun')).toHaveCount(0);
});

test('a built page is unaffected by the catch-all', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/master/dosen');

  await expect(page.getByRole('heading', { name: 'Dosen' })).toBeVisible();
  await expect(page.getByText('Sedang dibangun')).toHaveCount(0);
});
