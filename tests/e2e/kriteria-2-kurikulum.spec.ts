import { test, expect, type Page } from '@playwright/test';

const DOSEN1 = { email: 'dosen1@lkps.local', password: 'Lkps#2026demo' };
const ADMIN_PRODI = { email: 'admin.prodi@lkps.local', password: 'Lkps#2026demo' };
const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  // A hard page.goto on the next line races the session cookie without this wait.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

// The seed (`seed-demo-data.ts`) maps every Mata Kuliah but MK008 to at least one Profil
// Lulusan, every CPL to a PL and every CPMK to a Mata Kuliah, and leaves the one shared
// "Pemetaan Kurikulum" record in `draft` — a genuine gap, like 2.A.1's TS-3, for this test to
// carry through a real map → submit → verify cycle. MK003 ("[Mata Kuliah 3]") is one of
// `dosen1@lkps.local`'s own courses and starts mapped only to PL 3, leaving PL 1 free to toggle.
test('Kurikulum: Dosen maps own course in 2.B.1, Admin Prodi submits 2.B.2 with a V-23 note, Kaprodi verifies, preview shows √ cells', async ({ page, browser }) => {
  await signIn(page, DOSEN1.email, DOSEN1.password);
  await page.goto('/kriteria-2/isi-pembelajaran');
  await expect(page.getByRole('heading', { name: 'Isi Pembelajaran' })).toBeVisible();

  const cell = page.getByRole('checkbox', { name: 'MK003 · [Mata Kuliah 3] – PL 1' });
  await expect(cell).not.toBeChecked();
  await cell.click();
  await expect(cell).toBeChecked();

  // Admin Prodi submits from 2.B.2 (already fully mapped by the seed, Prodi-only), in a separate
  // browser context so the Dosen's own session is untouched.
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();
  await signIn(adminPage, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await adminPage.goto('/kriteria-2/pemetaan-cpl-pl');
  await expect(adminPage.getByRole('heading', { name: 'Pemetaan CPL dan PL' })).toBeVisible();

  // MK008 is the one Mata Kuliah the seed leaves wholly unmapped, so V-23 is already showing —
  // FR-11.1 requires a note of at least 5 characters on every warning before it can be submitted.
  await expect(adminPage.getByText('1 mata kuliah belum terpetakan sepenuhnya.')).toBeVisible();
  await adminPage.getByLabel('Catatan untuk Kaprodi').fill('MK008 belum ditawarkan semester ini.');
  await adminPage.getByRole('button', { name: 'Ajukan Pemetaan' }).click();
  await expect(adminPage.getByText('Pemetaan Kurikulum diajukan.')).toBeVisible();

  // Kaprodi verifies, in its own context.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  const queueRow = kaprodiPage.getByRole('row').filter({ hasText: 'Pemetaan Kurikulum' });
  await expect(queueRow).toBeVisible();
  // Every Mata Kuliah but MK008 (7), every CPL (4) and every CPMK (8) are mapped per the seed.
  await expect(queueRow).toContainText('7 MK · 4 CPL · 8 CPMK');
  await queueRow.click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi', exact: true }).click();
  await expect(kaprodiPage.getByText('1 entri terverifikasi.')).toBeVisible();

  // Preview: 2.A.1 opens first by default, so 2.B.1 needs an explicit expand. MK001 maps to PL 1
  // in the seed, so its row's first PL column shows "√" now that the record is verified.
  await kaprodiPage.goto('/kriteria-2/pratinjau');
  await kaprodiPage.getByRole('button', { name: /2\.B\.1/ }).click();
  const mk001Row = kaprodiPage.getByRole('row').filter({ hasText: '[Mata Kuliah 1]' });
  await expect(mk001Row).toBeVisible();
  await expect(mk001Row.getByText('√', { exact: true }).first()).toBeVisible();

  await adminContext.close();
  await kaprodiContext.close();
});
