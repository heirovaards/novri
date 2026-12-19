import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { test, expect, type Page } from '@playwright/test';

const DTPR1 = { email: 'dtpr1@lkps.local', password: 'Lkps#2026demo' };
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

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-kriteria-3-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

// Kriteria 3 is the first criterion where a DTPR creates the research record (3.A.2) AND a
// second entity that links back to it (3.C.2, PRD §7.2 rule 4's own linking direction) — this
// test runs that chain end to end through a real DTPR login, then exercises D-18 (no preview for
// DTPR) and the bulk-verify path a Kaprodi uses for both rows at once.
test('Kriteria 3: DTPR adds a Penelitian and a linked Publikasi, reaches the preview, and Kaprodi bulk-verifies both', async ({ page, browser }) => {
  const run = `${Date.now()}`;
  const judulPenelitian = `Penelitian E2E ${run}`;
  const judulPublikasi = `Publikasi E2E ${run}`;

  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/kriteria-3/penelitian');
  await expect(page.getByRole('heading', { name: 'Penelitian DTPR, Hibah dan Pembiayaan Penelitian' })).toBeVisible();

  // Two buttons share this name while the list is non-empty from the seed, so scope to the header's.
  await page.getByRole('button', { name: 'Tambah Penelitian' }).first().click();
  // Every role gets the searchable owner picker under PRD §5 D-21 — nothing is preselected, so a
  // DTPR picks themselves as Ketua. The options render in a portal, hence the page-level locator.
  await page.getByRole('dialog').getByRole('button', { name: 'Cari nama atau NIDN…' }).first().click();
  await page.getByPlaceholder('Cari nama atau NIDN…').fill('Dosen 2');
  await page.getByRole('option', { name: /\[Nama Dosen 2\]/ }).click();
  await expect(page.getByRole('dialog').getByText('[Nama Dosen 2]')).toBeVisible();

  await page.locator('#judul').fill(judulPenelitian);

  await page.locator('#jenisHibahId').click();
  await page.getByRole('option', { name: 'Hibah Internal PT' }).click();

  await page.locator('#sumberLingkup').click();
  await page.getByRole('option', { name: 'L — Lokal/Wilayah' }).click();

  await page.locator('#durasiTahun').fill('1');
  // Only TS is funded; TS-2/TS-1 stay blank on purpose (PRD §8.22's "a blank year prints '—'").
  await page.getByLabel(/^TS ·/).fill('20000000');

  await uploadEvidence(page, `penelitian-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Publikasi, linked back to the Penelitian just created (V-19's duplicate-title check does not
  // apply across entities, so the near-identical judul strings for the two rows are unrelated).
  await page.goto('/kriteria-3/publikasi');
  await page.getByRole('button', { name: 'Tambah Publikasi' }).first().click();
  // Same owner picker as Penelitian above (PRD §5 D-21): nothing is preselected on any form.
  await page.getByRole('dialog').getByRole('button', { name: 'Cari nama atau NIDN…' }).first().click();
  await page.getByPlaceholder('Cari nama atau NIDN…').fill('Dosen 2');
  await page.getByRole('option', { name: /\[Nama Dosen 2\]/ }).click();
  await expect(page.getByRole('dialog').getByText('[Nama Dosen 2]')).toBeVisible();

  await page.locator('#judul').fill(judulPublikasi);

  await page.locator('#jenis').click();
  await page.getByRole('option', { name: 'S2 — Jurnal Sinta 2' }).click();

  await page.locator('#academicYearId').click();
  await page.getByRole('option', { name: /^TS ·/ }).click();

  await page.getByRole('button', { name: 'Cari judul penelitian…' }).click();
  await page.getByPlaceholder('Cari judul penelitian…').fill(judulPenelitian);
  await page.getByRole('option', { name: judulPenelitian }).click();

  await uploadEvidence(page, `publikasi-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // A DTPR reaches the Kriteria 3 preview too (PRD §5 D-21 reversed D-18's preview restriction).
  await page.goto('/kriteria-3/pratinjau');
  await expect(page).toHaveURL(/\/kriteria-3\/pratinjau$/);
  await expect(page.getByRole('heading', { name: 'Pratinjau Tabel Resmi — 3. Relevansi Penelitian' })).toBeVisible();

  // Kaprodi bulk-verifies both from the verification queue, in a separate context — a second
  // signIn on the same page would hit /login while already authenticated as DTPR.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  const penelitianRow = kaprodiPage.getByRole('row').filter({ hasText: judulPenelitian });
  const publikasiRow = kaprodiPage.getByRole('row').filter({ hasText: judulPublikasi });
  await expect(penelitianRow).toBeVisible();
  await expect(publikasiRow).toBeVisible();

  await penelitianRow.getByRole('checkbox').click();
  await publikasiRow.getByRole('checkbox').click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
  await expect(kaprodiPage.getByText('2 entri terverifikasi.')).toBeVisible();

  // The 3.A.2 and 3.C.2 previews show the two new rows. Neither is the
  // first table in instrument order, so both accordion items start collapsed.
  await kaprodiPage.goto('/kriteria-3/pratinjau');
  await kaprodiPage.getByRole('button', { name: /3\.A\.2/ }).click();
  await expect(kaprodiPage.getByRole('region', { name: /3\.A\.2/ }).getByText(judulPenelitian)).toBeVisible();

  await kaprodiPage.getByRole('button', { name: /3\.C\.2/ }).click();
  await expect(kaprodiPage.getByRole('region', { name: /3\.C\.2/ }).getByText(judulPublikasi)).toBeVisible();

  await kaprodiContext.close();
});
