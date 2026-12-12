import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, type Locator, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

const DTPR1 = { email: 'dtpr1@lkps.local', password: 'Lkps#2026demo' };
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

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-journey-03-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

async function pickDosen(page: Page, container: Locator, dosenName: string) {
  await container.getByRole('button', { name: 'Cari nama atau NIDN…' }).first().click();
  await page.getByPlaceholder('Cari nama atau NIDN…').fill(dosenName);
  await page.getByRole('option', { name: new RegExp(dosenName.replace(/[[\]]/g, '\\$&')) }).click();
}

async function fillSks(
  page: Page,
  values: {
    sksPsSendiri: string;
    sksPsLainPtSendiri: string;
    sksPtLain: string;
    sksPenelitian: string;
    sksPkm: string;
    sksManPtSendiri: string;
    sksManPtLain: string;
  },
) {
  for (const [key, value] of Object.entries(values)) {
    await page.locator(`#${key}`).fill(value);
  }
}

let releaseDb: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  releaseDb = await prepareJourneyDatabase();
});

test.afterAll(async () => {
  await releaseDb?.();
});

test('Journey 03: DTPR enters EWMP, Penelitian, and Publikasi; Kaprodi returns EWMP; DTPR fixes and resubmits; Kaprodi verifies all', async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const judulPenelitian = 'Penelitian Journey 03';
  const judulPublikasi = 'Publikasi Journey 03';
  const returnNote = 'Mohon sesuaikan rincian SKS agar berada pada rentang wajar.';

  await signIn(page, DTPR1.email, DTPR1.password);

  // 1. EWMP: DTPR creates a row for [Nama Dosen 2] totaling 18 SKS (V-06 warning) and submits with a note.
  await page.goto('/kriteria-1/ewmp');
  await expect(page.getByRole('heading', { name: 'Rata-rata Beban DTPR per semester (EWMP) pada TS' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah EWMP' }).first().click();
  const ewmpSheet = page.getByRole('dialog');
  await pickDosen(page, ewmpSheet, '[Nama Dosen 2]');

  await fillSks(page, {
    sksPsSendiri: '6',
    sksPsLainPtSendiri: '3',
    sksPtLain: '2',
    sksPenelitian: '3',
    sksPkm: '2',
    sksManPtSendiri: '2',
    sksManPtLain: '0',
  });
  await ewmpSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(ewmpSheet.getByText('Total SKS 18 di luar rentang 12–16.')).toBeVisible();
  await ewmpSheet.getByLabel('Catatan untuk Kaprodi').fill('Beban tambahan semester berjalan.');
  await ewmpSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.').first()).toBeVisible();
  await expect(ewmpSheet).toHaveCount(0);

  // 2. Penelitian (3.A.2): DTPR creates and submits Penelitian linked to evidence.
  await page.goto('/kriteria-3/penelitian');
  await expect(page.getByRole('heading', { name: 'Penelitian DTPR, Hibah dan Pembiayaan Penelitian' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah Penelitian' }).first().click();
  const penelitianSheet = page.getByRole('dialog');
  await penelitianSheet.locator('#judul').fill(judulPenelitian);
  await pickDosen(page, penelitianSheet, '[Nama Dosen 2]');
  await penelitianSheet.locator('#jenisHibahId').click();
  await page.getByRole('option', { name: 'Hibah Internal PT' }).click();
  await penelitianSheet.locator('#sumberLingkup').click();
  await page.getByRole('option', { name: 'L — Lokal/Wilayah' }).click();
  await penelitianSheet.locator('#durasiTahun').fill('1');
  await penelitianSheet.getByLabel(/^TS ·/).fill('20000000');
  await uploadEvidence(page, 'j03-penelitian');
  await penelitianSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(penelitianSheet).toHaveCount(0);

  // 3. Publikasi (3.C.2): DTPR creates and submits Publikasi linked to Penelitian Journey 03.
  await page.goto('/kriteria-3/publikasi');
  await expect(page.getByRole('heading', { name: 'Publikasi Penelitian' })).toBeVisible();
  await page.getByRole('button', { name: 'Tambah Publikasi' }).first().click();
  const publikasiSheet = page.getByRole('dialog');
  await pickDosen(page, publikasiSheet, '[Nama Dosen 2]');
  await publikasiSheet.locator('#judul').fill(judulPublikasi);
  await publikasiSheet.locator('#jenis').click();
  await page.getByRole('option', { name: 'S2 — Jurnal Sinta 2' }).click();
  await publikasiSheet.locator('#academicYearId').click();
  await page.getByRole('option', { name: /^TS ·/ }).click();
  await publikasiSheet.getByRole('button', { name: 'Cari judul penelitian…' }).click();
  await page.getByPlaceholder('Cari judul penelitian…').fill(judulPenelitian);
  await page.getByRole('option', { name: judulPenelitian }).click();
  await uploadEvidence(page, 'j03-publikasi');
  await publikasiSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(publikasiSheet).toHaveCount(0);

  // 4. Kaprodi returns the EWMP entry with a note.
  const kaprodiReturnContext = await browser.newContext();
  try {
    const kaprodiPage = await kaprodiReturnContext.newPage();
    await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
    await kaprodiPage.goto('/verifikasi');
    await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

    const ewmpQueueRow = kaprodiPage.getByRole('row').filter({ hasText: 'EWMP [Nama Dosen 2]' });
    await expect(ewmpQueueRow).toBeVisible();
    await ewmpQueueRow.click();

    await kaprodiPage.getByRole('button', { name: 'Kembalikan', exact: true }).click();
    const returnDialog = kaprodiPage.getByRole('dialog');
    await returnDialog.getByLabel('Catatan untuk pemilik entri').fill(returnNote);
    await returnDialog.getByRole('button', { name: 'Kembalikan', exact: true }).click();
    await expect(kaprodiPage.getByText('Entri dikembalikan ke pemilik.')).toBeVisible();
  } finally {
    await kaprodiReturnContext.close();
  }

  // 5. DTPR sees the return note, fixes SKS to 14 (within 12-16), and resubmits cleanly.
  await page.goto('/kriteria-1/ewmp');
  await page.getByRole('row').filter({ hasText: '[Nama Dosen 2]' }).click();
  const fixSheet = page.getByRole('dialog');
  await expect(fixSheet.getByText(returnNote)).toBeVisible();
  await fillSks(page, {
    sksPsSendiri: '6',
    sksPsLainPtSendiri: '2',
    sksPtLain: '0',
    sksPenelitian: '3',
    sksPkm: '2',
    sksManPtSendiri: '1',
    sksManPtLain: '0',
  });
  await fixSheet.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(fixSheet).toHaveCount(0);

  // 6. Kaprodi bulk-verifies EWMP, Penelitian, and Publikasi and confirms they render in previews.
  const kaprodiVerifyContext = await browser.newContext();
  try {
    const kaprodiPage = await kaprodiVerifyContext.newPage();
    await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
    await kaprodiPage.goto('/verifikasi');

    const rowsToVerify = [
      kaprodiPage.getByRole('row').filter({ hasText: 'EWMP [Nama Dosen 2]' }),
      kaprodiPage.getByRole('row').filter({ hasText: judulPenelitian }),
      kaprodiPage.getByRole('row').filter({ hasText: judulPublikasi }),
    ];

    for (const row of rowsToVerify) {
      await expect(row).toBeVisible();
      await row.getByRole('checkbox').click();
    }

    await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
    await expect(kaprodiPage.getByText('3 entri terverifikasi.')).toBeVisible();

    await kaprodiPage.goto('/kriteria-1/pratinjau');
    await kaprodiPage.getByRole('button', { name: /1\.A\.4/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /1\.A\.4/ }).getByText('[Nama Dosen 2]')).toBeVisible();

    await kaprodiPage.goto('/kriteria-3/pratinjau');
    await kaprodiPage.getByRole('button', { name: /3\.A\.2/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /3\.A\.2/ }).getByText(judulPenelitian)).toBeVisible();

    await kaprodiPage.getByRole('button', { name: /3\.C\.2/ }).click();
    await expect(kaprodiPage.getByRole('region', { name: /3\.C\.2/ }).getByText(judulPublikasi)).toBeVisible();
  } finally {
    await kaprodiVerifyContext.close();
  }
});
