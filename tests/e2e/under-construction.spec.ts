import { test, expect, type Page } from '@playwright/test';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

// Phase 16 shipped `/ekspor`, the last remaining entry in `planned-pages.ts`, so the two former
// "Segera" / "Sedang dibangun" assertions have no unbuilt route left to target. The catch-all
// route itself stays intact and these specs verify that unknown URLs still render 404 while built
// pages are unaffected.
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
