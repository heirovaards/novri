import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { test, expect, type Page } from '@playwright/test';

const ADMIN_PRODI = { email: 'admin.prodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function buildDosenUploadFile(): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Dosen');
  sheet.addRow(['NIDN', 'Nama', 'Pendidikan Terakhir', 'Jabatan Fungsional', 'DTPR pada TS', 'Jabatan Struktural']);
  sheet.addRow(['1900000001', '[Impor Dosen 1]', 'S3', 'Lektor', 'Y', '']);
  sheet.addRow(['1900000002', '[Impor Dosen 2]', 'S2', 'Asisten Ahli', 'N', '']);
  sheet.addRow(['1900000003', '[Impor Dosen 3]', 'S3', 'Lektor Kepala', 'Y', '']);
  sheet.addRow(['123', '[Impor Dosen Invalid]', 'S2', 'Asisten Ahli', 'N', '']); // invalid NIDN
  sheet.addRow(['1000000001', '[Nama Dosen 1]', 'S3', 'Lektor', 'Y', '']); // duplicate: already seeded

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-import-'));
  const filePath = path.join(dir, 'dosen-import.xlsx');
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

test('Admin Prodi imports Dosen from an Excel file with valid, invalid and duplicate rows', async ({ page }) => {
  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/master/dosen');

  await page.getByRole('button', { name: 'Impor Excel' }).click();

  const templateDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Unduh templat' }).click();
  expect((await templateDownload).suggestedFilename()).toMatch(/\.xlsx$/);

  const filePath = await buildDosenUploadFile();
  await page.locator('input[type="file"]').setInputFiles(filePath);
  await page.getByRole('button', { name: 'Tinjau' }).click();

  await expect(page.getByText('Valid: 3')).toBeVisible();
  await expect(page.getByText('Galat: 1')).toBeVisible();
  await expect(page.getByText('Duplikat: 1')).toBeVisible();

  const reportDownload = page.waitForEvent('download');
  await page.getByRole('link', { name: 'Unduh laporan galat' }).click();
  expect((await reportDownload).suggestedFilename()).toMatch(/\.xlsx$/);

  await page.getByRole('button', { name: 'Impor' }).click();
  await expect(page.getByText('3 ditambahkan · 0 diperbarui · 2 dilewati')).toBeVisible();

  await page.getByRole('button', { name: 'Selesai' }).click();
  await page.getByPlaceholder('Cari…').fill('[Impor Dosen 1]');
  await expect(page.getByText('[Impor Dosen 1]')).toBeVisible();
});
