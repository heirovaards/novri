import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const ADMIN_PRODI = { email: 'admin.prodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

/**
 * A real PDF, with a unique marker so each run's bytes hash differently — identical bytes would
 * be de-duplicated against a previous run's file instead of creating a new row.
 */
function writeUniquePdf(marker: string): { filePath: string; fileName: string } {
  const body = ['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj', `% ${marker}`, 'trailer<</Root 1 0 R>>', '%%EOF', ''].join('\n');

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-evidence-'));
  const fileName = `bukti-${marker}.pdf`;
  const filePath = path.join(dir, fileName);
  writeFileSync(filePath, body, 'utf8');
  return { filePath, fileName };
}

test('Admin Prodi uploads a PDF, sees it unlinked, and deletes it', async ({ page }) => {
  const { filePath, fileName } = writeUniquePdf(`${Date.now()}`);

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/bukti');
  await expect(page.getByRole('heading', { name: 'Pustaka Bukti' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Unggah Berkas', exact: true })).toBeEnabled();

  await page.getByLabel('Unggah berkas bukti').setInputFiles(filePath);

  const row = page.getByRole('row').filter({ hasText: fileName });
  await expect(row).toBeVisible();
  await expect(row.getByText('Tidak tertaut')).toBeVisible();
  // Exact, because the file name itself ends in ".pdf".
  await expect(row.getByRole('cell', { name: 'PDF', exact: true })).toBeVisible();

  await row.getByRole('button', { name: `Hapus ${fileName}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus' }).click();

  await expect(page.getByRole('row').filter({ hasText: fileName })).toHaveCount(0);
});

test('the "Tidak tertaut" filter keeps unlinked files visible', async ({ page }) => {
  const { filePath, fileName } = writeUniquePdf(`filter-${Date.now()}`);

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/bukti');
  // The upload button only works once the client wrapper has hydrated.
  await expect(page.getByRole('button', { name: 'Unggah Berkas', exact: true })).toBeEnabled();
  await page.getByLabel('Unggah berkas bukti').setInputFiles(filePath);
  await expect(page.getByRole('row').filter({ hasText: fileName })).toBeVisible();

  await page.getByRole('switch', { name: 'Tidak tertaut' }).click();
  await expect(page.getByRole('row').filter({ hasText: fileName })).toBeVisible();

  // Clean up so repeated runs do not accumulate rows.
  const row = page.getByRole('row').filter({ hasText: fileName });
  await row.getByRole('button', { name: `Hapus ${fileName}` }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Hapus' }).click();
  await expect(page.getByRole('row').filter({ hasText: fileName })).toHaveCount(0);
});

test('a text file renamed .pdf is rejected', async ({ page }) => {
  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-evidence-bad-'));
  const filePath = path.join(dir, 'menyamar.pdf');
  writeFileSync(filePath, 'ini hanya teks biasa, bukan PDF.\n', 'utf8');

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/bukti');
  await expect(page.getByRole('button', { name: 'Unggah Berkas', exact: true })).toBeEnabled();
  await page.getByLabel('Unggah berkas bukti').setInputFiles(filePath);

  await expect(page.getByText('Jenis file tidak didukung.')).toBeVisible();
  await expect(page.getByRole('row').filter({ hasText: 'menyamar.pdf' })).toHaveCount(0);
});
