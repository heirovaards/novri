import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import ExcelJS from 'exceljs';
import { test, expect, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

const ADMIN_SISTEM = { email: 'admin.sistem@lkps.local', password: 'Lkps#2026demo' };
const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };
const INITIAL_PASSWORD = 'Lkps#Setup2026';
const UPDATED_PASSWORD = 'Lkps#SetupBaru2026';

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

async function buildDosenWorkbook(): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Dosen');
  sheet.addRow(['NIDN', 'Nama', 'Pendidikan Terakhir', 'Jabatan Fungsional', 'DTPR pada TS', 'Jabatan Struktural']);
  sheet.addRow(['1800000001', '[Journey Dosen 1]', 'S3', 'Lektor Kepala', 'Y', 'Sekretaris Jurusan/Kepala Lab/Ketua PS']);
  sheet.addRow(['1800000002', '[Journey Dosen 2]', 'S3', 'Lektor', 'Y', '']);
  sheet.addRow(['1800000003', '[Journey Dosen 3]', 'S2', 'Asisten Ahli', 'N', '']);

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-journey-01-dosen-'));
  const filePath = path.join(dir, 'dosen.xlsx');
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

async function buildMahasiswaWorkbook(): Promise<string> {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Mahasiswa');
  sheet.addRow(['NIM', 'Nama', 'Angkatan', 'Jalur', 'Afirmasi', 'Kebutuhan Khusus', 'Status']);
  sheet.addRow(['2510100001', '[Journey Mahasiswa 1]', '2025', 'Reguler', 'N', 'N', 'Aktif']);
  sheet.addRow(['2510100002', '[Journey Mahasiswa 2]', '2024', 'RPL', 'Y', 'N', 'Aktif']);
  sheet.addRow(['2510100003', '[Journey Mahasiswa 3]', '2023', 'Reguler', 'N', 'N', 'Aktif']);

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-journey-01-mhs-'));
  const filePath = path.join(dir, 'mahasiswa.xlsx');
  await workbook.xlsx.writeFile(filePath);
  return filePath;
}

let releaseDb: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  // Start with org, years, reference lists and base accounts only — no pre-seeded period or master
  // rows — so Kaprodi creates TS 2025/2026 from scratch and Admin Prodi populates master data.
  releaseDb = await prepareJourneyDatabase({ baseOnly: true });
});

test.afterAll(async () => {
  await releaseDb?.();
});

test('Journey 01: Admin Sistem creates users, Kaprodi creates the period, Admin Prodi imports Dosen and Mahasiswa', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const newProdiEmail = 'journey1.prodi@lkps.local';

  // 1. Admin Sistem creates a new Admin Prodi user.
  await signIn(page, ADMIN_SISTEM.email, ADMIN_SISTEM.password);
  await expect(page).toHaveURL(/\/admin\/pengguna$/);

  await page.getByRole('button', { name: 'Tambah Pengguna' }).click();
  await page.getByLabel('Nama').fill('[Journey Admin Prodi]');
  await page.getByLabel('Email').fill(newProdiEmail);
  await page.getByRole('dialog').getByText('Admin Prodi', { exact: true }).click();
  await page.getByLabel('Kata sandi awal').fill(INITIAL_PASSWORD);
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText(newProdiEmail)).toBeVisible();

  // 2. Kaprodi creates the TS 2025/2026 period on /periode.
  const kaprodiContext = await browser.newContext();
  try {
    const kaprodiPage = await kaprodiContext.newPage();
    await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
    await kaprodiPage.goto('/periode');
    await expect(kaprodiPage.getByRole('heading', { name: 'Periode', exact: true })).toBeVisible();

    await kaprodiPage.getByRole('button', { name: 'Buat Periode', exact: true }).click();
    const dialog = kaprodiPage.getByRole('dialog');
    await dialog.locator('#tsYearId').click();
    await kaprodiPage.getByRole('option', { name: '2025/2026' }).click();
    // Scoped to a span: Radix's Select mirrors every option into a hidden native <select> for form
    // submission, so a bare `getByText` also matches `<option>2022/2023</option>`. The visible
    // derived-years row is the span.
    await expect(dialog.locator('span', { hasText: /^2022\/2023$/ })).toBeVisible();
    await dialog.getByRole('button', { name: 'Buat Periode', exact: true }).click();

    await expect(kaprodiPage.getByText('Periode dibuat.')).toBeVisible();
    await expect(kaprodiPage.getByRole('banner').getByText('TS 2025/2026')).toBeVisible();
    await expect(kaprodiPage.getByRole('banner').getByText('Terbuka')).toBeVisible();
  } finally {
    await kaprodiContext.close();
  }

  // 3. The newly created Admin Prodi signs in, completes forced password change, and imports Dosen & Mahasiswa.
  const adminProdiContext = await browser.newContext();
  try {
    const adminProdiPage = await adminProdiContext.newPage();
    await signIn(adminProdiPage, newProdiEmail, INITIAL_PASSWORD);
    await expect(adminProdiPage).toHaveURL(/\/ganti-kata-sandi$/);

    await adminProdiPage.getByLabel('Kata sandi saat ini').fill(INITIAL_PASSWORD);
    await adminProdiPage.getByLabel('Kata sandi baru', { exact: true }).fill(UPDATED_PASSWORD);
    await adminProdiPage.getByLabel('Ulangi kata sandi baru').fill(UPDATED_PASSWORD);
    await adminProdiPage.getByRole('button', { name: 'Simpan Kata Sandi' }).click();
    await expect(adminProdiPage).toHaveURL(/\/dashboard$/);

    // Import Dosen
    await adminProdiPage.goto('/master/dosen');
    await adminProdiPage.getByRole('button', { name: 'Impor Excel' }).click();
    await adminProdiPage.locator('input[type="file"]').setInputFiles(await buildDosenWorkbook());
    await adminProdiPage.getByRole('button', { name: 'Tinjau' }).click();
    await expect(adminProdiPage.getByText('Valid: 3')).toBeVisible();
    await adminProdiPage.getByRole('button', { name: 'Impor' }).click();
    await expect(adminProdiPage.getByText('3 ditambahkan · 0 diperbarui · 0 dilewati')).toBeVisible();
    await adminProdiPage.getByRole('button', { name: 'Selesai' }).click();
    await expect(adminProdiPage.getByText('[Journey Dosen 1]')).toBeVisible();
    await expect(adminProdiPage.getByText('[Journey Dosen 3]')).toBeVisible();

    // Import Mahasiswa
    await adminProdiPage.goto('/master/mahasiswa');
    await adminProdiPage.getByRole('button', { name: 'Impor Excel' }).click();
    await adminProdiPage.locator('input[type="file"]').setInputFiles(await buildMahasiswaWorkbook());
    await adminProdiPage.getByRole('button', { name: 'Tinjau' }).click();
    await expect(adminProdiPage.getByText('Valid: 3')).toBeVisible();
    await adminProdiPage.getByRole('button', { name: 'Impor' }).click();
    await expect(adminProdiPage.getByText('3 ditambahkan · 0 diperbarui · 0 dilewati')).toBeVisible();
    await adminProdiPage.getByRole('button', { name: 'Selesai' }).click();
    await expect(adminProdiPage.getByText('[Journey Mahasiswa 1]')).toBeVisible();
    await expect(adminProdiPage.getByText('[Journey Mahasiswa 3]')).toBeVisible();
  } finally {
    await adminProdiContext.close();
  }
});
