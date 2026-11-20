import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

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

/** A real PDF whose bytes are unique per run, so de-duplication cannot reuse an earlier file. */
function writeUniquePdf(marker: string): string {
  const body = ['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj', `% ${marker}`, 'trailer<</Root 1 0 R>>', '%%EOF', ''].join('\n');

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-identitas-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadAttachment(page: Page, label: string, marker: string) {
  await page.getByLabel(`${label}: pilih file`).setInputFiles(writeUniquePdf(marker));
  // Must wait for THIS upload's own file name, not just "any Hapus button" — with three
  // uploaders on one page, a button from an earlier upload already satisfies a generic wait,
  // so the next upload can still be in flight when the test moves on.
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

// Identitas Pengusul is a singleton per period (type S), so its lifecycle — missing attachment
// refused, completed, submitted, verified, then visible in the preview with its verified value —
// has to be one ordered test rather than independent ones that would fight over the same row.
test('Identitas Pengusul: refused without all three SK files, then submitted, verified, and previewed', async ({ page, browser }) => {
  const run = `${Date.now()}`;
  const telepon = `021-5555${run.slice(-4)}`;

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/identitas/pengusul');
  await expect(page.getByRole('heading', { name: 'Identitas Pengusul' })).toBeVisible();

  // The seed leaves this record a draft with placeholders and no attachments, so the fields the
  // instrument names are already filled; this fills the one value the preview assertion later
  // looks for.
  await page.getByLabel('Nomor Telepon').fill(telepon);

  // Two of the three, so V-02 reports the third through `extraEvidenceCheck`.
  await uploadAttachment(page, 'SK Pendirian PT', `sk-pendirian-${run}`);
  await uploadAttachment(page, 'SK Pembukaan PS', `sk-pembukaan-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('SK Akreditasi wajib diunggah sebelum diajukan.')).toBeVisible();
  // Still a draft: the primary button has not switched to the post-submit label.
  await expect(page.getByRole('button', { name: 'Ajukan', exact: true })).toBeVisible();

  await uploadAttachment(page, 'SK Akreditasi', `sk-akreditasi-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();
  // A submitted entry's primary button relabels per DESIGN §6.1; this is the only on-screen
  // signal of the new status, since this entity has no visible per-entry StatusBadge.
  await expect(page.getByRole('button', { name: 'Simpan & Ajukan Ulang', exact: true })).toBeVisible();

  // Kaprodi picks it up from the queue, in a separate context — a second signIn on the same
  // page would hit /login while already authenticated as Admin Prodi and never see the form,
  // since an authenticated visit to /login redirects straight to the landing page.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  const row = kaprodiPage.getByRole('row').filter({ hasText: 'Identitas Pengusul' });
  await expect(row).toBeVisible();
  await row.click();

  await kaprodiPage.getByRole('button', { name: 'Verifikasi', exact: true }).click();
  await expect(kaprodiPage.getByText('1 entri terverifikasi.')).toBeVisible();
  await kaprodiContext.close();

  // The compiled table reads verified rows, so the value only appears here once it is verified.
  await page.goto('/identitas/pengusul');
  await page.getByRole('button', { name: 'Pratinjau' }).click();

  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: /Identitas Pengusul/ })).toBeVisible();
  await expect(dialog.getByText(telepon)).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /Daftar Program Studi di UPPS/ })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: /Identitas Tim Penyusun/ })).toBeVisible();
});

test('Tim Penyusun lists the seeded members and opens an entry sheet', async ({ page }) => {
  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/identitas/tim-penyusun');

  await expect(page.getByRole('heading', { name: 'Identitas Tim Penyusun' })).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'Ketua Tim' })).toBeVisible();

  await page.getByRole('row').filter({ hasText: 'Ketua Tim' }).click();
  await expect(page.getByRole('dialog').or(page.getByRole('complementary'))).toBeVisible();
  await expect(page.getByLabel('Jabatan')).toHaveValue('Ketua Tim');
});
