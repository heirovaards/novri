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

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-journey-04-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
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

test('Journey 04: Admin Prodi completes one table of each input type (E 1.A.2, Y 2.A.1, S 6, M 2.B.1, D 5.2) and Kaprodi verifies all', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const labName = 'Lab Komputer Journey 04';

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);

  // 1. Type E (Entry list + sheet) — 1.A.2 Sumber Dana
  await page.goto('/kriteria-1/sumber-dana');
  await expect(page.getByRole('heading', { name: 'Sumber Pendanaan UPPS/PS' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah Sumber Dana' }).first().click();
  const danaSheet = page.getByRole('dialog');
  await danaSheet.locator('#kategoriId').click();
  await page.getByRole('option', { name: 'Mahasiswa (SPP)', exact: true }).click();
  await danaSheet.getByLabel(/^TS-2 ·/).fill('300000000');
  await danaSheet.getByLabel(/^TS-1 ·/).fill('320000000');
  await danaSheet.getByLabel(/^TS ·/).fill('350000000');
  await uploadEvidence(page, 'j04-sumber-dana');
  await danaSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(danaSheet).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: 'Mahasiswa (SPP)' })).toBeVisible();

  // 2. Type Y (Year tabs) — 2.A.1 Data Mahasiswa (fill missing TS-3 year)
  await page.goto('/kriteria-2/data-mahasiswa');
  await expect(page.getByRole('heading', { name: 'Data Mahasiswa' })).toBeVisible();
  await page.getByRole('button', { name: /^TS-3\s/ }).click();
  await expect(page.getByText(/Data Mahasiswa — TS-3/)).toBeVisible();
  const mhsValues: Record<string, string> = {
    dayaTampung: '80',
    pendaftar: '60',
    pendaftarAfirmasi: '3',
    pendaftarKk: '1',
    baruRegDiterima: '40',
    baruRegAfirmasi: '2',
    baruRegKk: '1',
    baruRplDiterima: '3',
    baruRplAfirmasi: '0',
    baruRplKk: '0',
    aktifRegDiterima: '35',
    aktifRegAfirmasi: '2',
    aktifRegKk: '1',
    aktifRplDiterima: '2',
    aktifRplAfirmasi: '0',
    aktifRplKk: '0',
  };
  for (const [id, value] of Object.entries(mhsValues)) {
    await page.locator(`#${id}`).fill(value);
  }
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.').first()).toBeVisible();

  // 3. Type S (Singleton) — 6 Visi Misi
  await page.goto('/kriteria-6/visi-misi');
  await expect(page.getByRole('heading', { name: 'Kesesuaian Visi, Misi' })).toBeVisible();
  await page.locator('#visiPt').fill('Visi PT Journey 04 untuk keunggulan akademik.');
  await page.locator('#visiUpps').fill('Visi UPPS Journey 04 untuk inovasi teknologi.');
  await page.locator('#visiKeilmuanPs').fill('Visi Keilmuan PS Sistem Informasi Journey 04.');
  await page.locator('#misiPt').fill('Misi PT Journey 04 menyelenggarakan pendidikan tinggi.');
  await page.locator('#misiUpps').fill('Misi UPPS Journey 04 menyelenggarakan tridharma.');
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.').first()).toBeVisible();

  // 4. Type M (Matrix) — 2.B.1 Isi Pembelajaran + submit Pemetaan Kurikulum
  await page.goto('/kriteria-2/isi-pembelajaran');
  await expect(page.getByRole('heading', { name: 'Isi Pembelajaran' })).toBeVisible();
  const matrixCell = page.getByRole('checkbox', { name: 'MK003 · [Mata Kuliah 3] – PL 1' });
  await expect(matrixCell).not.toBeChecked();
  // Wait for the toggle's own Server Action response, then reload, before submitting the mapping.
  // The matrix flips the cell optimistically and never awaits the action, and every cell write
  // bumps the `kurikulum_pemetaan` row version (`touchKurikulumPemetaan`) — so both the cell's
  // checked state and the V-23 line are true before the write has landed, and a submit that
  // follows them carries the pre-toggle version and is answered with CONFLICT. That race is a
  // real defect for a fast user (this phase's Out of scope records it and recommends the fix);
  // the journey waits it out rather than papering over it, so it tests the flow, not the race.
  await Promise.all([
    page.waitForResponse((response) => response.request().method() === 'POST' && response.url().includes('/kriteria-2/isi-pembelajaran')),
    matrixCell.click(),
  ]);
  await expect(matrixCell).toBeChecked();
  await expect(page.getByText('1 mata kuliah belum terpetakan sepenuhnya.')).toBeVisible();
  await page.reload();
  await page.getByLabel('Catatan untuk Kaprodi').fill('MK008 belum ditawarkan pada semester berjalan.');
  await page.getByRole('button', { name: 'Ajukan Pemetaan' }).click();
  await expect(page.getByText('Pemetaan Kurikulum diajukan.')).toBeVisible();

  // 5. Type D (Multi-usage shared entity) — 5.2 Sarana Pendidikan
  await page.goto('/kriteria-5/sarana-pendidikan');
  await expect(page.getByRole('heading', { name: 'Sarana Pendidikan' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah Prasarana' }).first().click();
  const prasaranaSheet = page.getByRole('dialog');
  await prasaranaSheet.locator('#nama').fill(labName);
  await prasaranaSheet.locator('#dayaTampung').fill('40');
  await prasaranaSheet.locator('#luasM2').fill('110');
  await prasaranaSheet.locator('#kepemilikan').click();
  await page.getByRole('option', { name: 'Milik sendiri', exact: true }).click();
  await prasaranaSheet.locator('#lisensi').click();
  await page.getByRole('option', { name: 'Berlisensi', exact: true }).click();
  await prasaranaSheet.locator('#perangkat').fill('40 PC Workstation, proyektor, jaringan 1 Gbps');
  await uploadEvidence(page, 'j04-prasarana');
  await prasaranaSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(prasaranaSheet).toHaveCount(0);
  await expect(page.getByRole('row').filter({ hasText: labName })).toBeVisible();

  // 6. Kaprodi bulk-verifies all five entries and confirms they render in the official previews.
  const kaprodiContext = await browser.newContext();
  try {
    const kaprodiPage = await kaprodiContext.newPage();
    await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
    await kaprodiPage.goto('/verifikasi');
    await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

    const rowsToVerify = [
      kaprodiPage.getByRole('row').filter({ hasText: 'Mahasiswa (SPP)' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Data Mahasiswa TS-3' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Kesesuaian Visi, Misi' }),
      kaprodiPage.getByRole('row').filter({ hasText: 'Pemetaan Kurikulum' }),
      kaprodiPage.getByRole('row').filter({ hasText: labName }),
    ];

    for (const row of rowsToVerify) {
      await expect(row).toBeVisible();
      await row.getByRole('checkbox').click();
    }

    await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
    await expect(kaprodiPage.getByText('5 entri terverifikasi.')).toBeVisible();

    await kaprodiPage.goto('/kriteria-1/pratinjau');
    await kaprodiPage.getByRole('button', { name: /1\.A\.2/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /1\.A\.2/ }).getByText('Mahasiswa (SPP)')).toBeVisible();

    await kaprodiPage.goto('/kriteria-2/pratinjau');
    await kaprodiPage.getByRole('button', { name: /2\.B\.1/ }).click();
    await expect(kaprodiPage.getByRole('row').filter({ hasText: '[Mata Kuliah 3]' }).getByText('√', { exact: true }).first()).toBeVisible();

    await kaprodiPage.goto('/kriteria-5/pratinjau');
    await kaprodiPage.getByRole('button', { name: /5\.2/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /5\.2/ }).getByText(labName)).toBeVisible();

    await kaprodiPage.goto('/kriteria-6/pratinjau');
    await kaprodiPage.getByRole('button', { name: /^6/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /^6/ }).getByText('Visi PT Journey 04 untuk keunggulan akademik.')).toBeVisible();
  } finally {
    await kaprodiContext.close();
  }
});
