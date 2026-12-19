import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

const ADMIN_PRODI = { email: 'admin.prodi@lkps.local', password: 'Lkps#2026demo' };
const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

function writeUniquePdf(marker: string): string {
  const body = [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj',
    `% ${marker}`,
    'trailer<</Root 1 0 R>>',
    '%%EOF',
    '',
  ].join('\n');

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-journey-02-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadAttachment(page: Page, label: string, marker: string) {
  await page.getByLabel(`${label}: pilih file`).setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

let releaseDb: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  releaseDb = await prepareJourneyDatabase();
});

test.afterAll(async () => {
  await releaseDb?.();
});

test('Journey 02: Identitas Pengusul, Daftar PS di UPPS, and Tim Penyusun submitted and verified', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const telepon = '021-55502026';

  // 1. Admin Prodi completes and submits Identitas Pengusul (with all 3 SK attachments).
  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/identitas/pengusul');
  await expect(page.getByRole('heading', { name: 'Identitas Pengusul' })).toBeVisible();

  await page.getByLabel('Nomor Telepon').fill(telepon);
  await uploadAttachment(page, 'SK Pendirian PT', 'j02-sk-pt');
  await uploadAttachment(page, 'SK Pembukaan PS', 'j02-sk-ps');
  await uploadAttachment(page, 'SK Akreditasi', 'j02-sk-akred');

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // 2. Admin Prodi submits the seeded self PS row and adds + submits a second UPPS program.
  await page.getByRole('row').filter({ hasText: 'Sistem Informasi' }).click();
  const selfSheet = page.getByRole('dialog');
  await expect(selfSheet.getByRole('heading', { name: 'Ubah Program Studi' })).toBeVisible();
  await selfSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.').first()).toBeVisible();
  await expect(selfSheet).toHaveCount(0);

  await page.getByRole('button', { name: 'Tambah Program Studi' }).click();
  const addPsSheet = page.getByRole('dialog');
  await expect(addPsSheet.getByRole('heading', { name: 'Tambah Program Studi' })).toBeVisible();
  await addPsSheet.locator('#jenisProgram').click();
  await page.getByRole('option', { name: 'Sarjana', exact: true }).click();
  await addPsSheet.locator('#namaPs').fill('Teknik Informatika');
  await addPsSheet.locator('#peringkatId').click();
  await page.getByRole('option', { name: 'Baik Sekali', exact: true }).click();
  await addPsSheet.locator('#skNomor').fill('SK-TI-2026');
  await addPsSheet.locator('#skTanggal').fill('2022-01-10');
  await addPsSheet.locator('#tanggalKadaluarsa').fill('2027-01-10');
  await addPsSheet.locator('#jumlahMahasiswaTs').fill('180');
  await addPsSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(addPsSheet).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Teknik Informatika' })).toBeVisible();

  // 3. Admin Prodi submits Tim Penyusun on /identitas/tim-penyusun.
  await page.goto('/identitas/tim-penyusun');
  await expect(page.getByRole('heading', { name: 'Identitas Tim Penyusun' })).toBeVisible();
  await page.getByRole('row').filter({ hasText: 'Ketua Tim' }).click();
  const timSheet = page.getByRole('dialog');
  await expect(timSheet.getByRole('heading', { name: 'Ubah Anggota Tim' })).toBeVisible();
  await timSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(timSheet).toHaveCount(0);

  // 4. Kaprodi bulk-verifies Identitas Pengusul, both Daftar PS rows, and Tim Penyusun.
  const kaprodiContext = await browser.newContext();
  try {
    const kaprodiPage = await kaprodiContext.newPage();
    await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
    await kaprodiPage.goto('/verifikasi');
    await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

    const rowsToVerify = [
      kaprodiPage.getByRole('row').filter({ hasText: 'Identitas Pengusul' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Sistem Informasi' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Teknik Informatika' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Ketua Tim' }),
    ];

    for (const row of rowsToVerify) {
      await expect(row).toBeVisible();
      await row.getByRole('checkbox').click();
    }

    await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
    await expect(kaprodiPage.getByText('4 entri terverifikasi.')).toBeVisible();
  } finally {
    await kaprodiContext.close();
  }

  // 5. Identitas preview reflects all three verified tables.
  await page.goto('/identitas/pengusul');
  await page.getByRole('button', { name: 'Pratinjau' }).click();
  const previewDialog = page.getByRole('dialog');
  await expect(previewDialog.getByRole('heading', { name: /Identitas Pengusul/ })).toBeVisible();
  await expect(previewDialog.getByText(telepon)).toBeVisible();
  await expect(previewDialog.getByRole('heading', { name: /Daftar Program Studi di UPPS/ })).toBeVisible();
  await expect(previewDialog.getByText('Teknik Informatika')).toBeVisible();
  await expect(previewDialog.getByRole('heading', { name: /Identitas Tim Penyusun/ })).toBeVisible();
  await expect(previewDialog.getByText('[Nama Dosen 1]')).toBeVisible();
});
