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

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-kriteria-4-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

// Kriteria 4 is Criterion 3's own shape again (DTPR creates the PkM record, 4.A.2, same as
// 3.A.2) plus the one genuinely new link direction this phase adds: a Diseminasi (4.C.2) whose
// *entire ownership* is derived from the PkM it picks, never entered directly — so this test
// picks the just-created PkM from the OptionPicker and checks the derived Ketua/Judul fields
// fill from it, not just that the row saves.
test('Kriteria 4: DTPR adds a PkM and a linked Diseminasi, submits both; Kaprodi verifies; the previews show them with the footers', async ({ page, browser }) => {
  const run = `${Date.now()}`;
  const judulPkm = `PkM E2E ${run}`;

  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/kriteria-4/pkm');
  await expect(page.getByRole('heading', { name: 'PkM DTPR, Hibah dan Pembiayaan PkM' })).toBeVisible();

  // Two buttons share this name while the list is non-empty from the seed, so scope to the header's.
  await page.getByRole('button', { name: 'Tambah PkM' }).first().click();
  // Every role gets the searchable owner picker under PRD §5 D-21 — nothing is preselected, so a
  // DTPR picks themselves as Ketua. The options render in a portal, hence the page-level locator.
  await page.getByRole('dialog').getByRole('button', { name: 'Cari nama atau NIDN…' }).first().click();
  await page.getByPlaceholder('Cari nama atau NIDN…').fill('Dosen 2');
  await page.getByRole('option', { name: /\[Nama Dosen 2\]/ }).click();
  await expect(page.getByRole('dialog').getByText('[Nama Dosen 2]')).toBeVisible();

  await page.locator('#judul').fill(judulPkm);

  await page.locator('#jenisHibahId').click();
  await page.getByRole('option', { name: 'Hibah Internal PT' }).click();

  await page.locator('#sumberLingkup').click();
  await page.getByRole('option', { name: 'L — Lokal/Wilayah' }).click();

  await page.locator('#durasiTahun').fill('1');
  await page.getByLabel(/^TS ·/).fill('15000000');

  await uploadEvidence(page, `pkm-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Diseminasi, linked to the PkM just created via its own OptionPicker (owner is server-resolved
  // from the picked PkM's Ketua — never entered on this form at all).
  await page.goto('/kriteria-4/diseminasi-pkm');
  await page.getByRole('button', { name: 'Tambah Diseminasi' }).first().click();

  await page.getByRole('button', { name: 'Cari judul PkM…' }).click();
  await page.getByPlaceholder('Cari judul PkM…').fill(judulPkm);
  await page.getByRole('option', { name: judulPkm }).click();

  // The derived fields fill from the picked PkM — Ketua is the dtpr1 Dosen picked above.
  // `judulPkm` appears twice in the dialog once picked: the OptionPicker's own selected-option
  // chip, then the "Judul" `DerivedField` below it — `.last()` is the latter. Scoped to the
  // dialog throughout: the PkM list behind it also has dtpr1's own name in its own rows.
  await expect(page.getByRole('dialog').getByText('[Nama Dosen 2]')).toBeVisible();
  await expect(page.getByRole('dialog').getByText(judulPkm).last()).toBeVisible();

  await page.locator('#lingkup').click();
  await page.getByRole('option', { name: 'N — Nasional' }).click();

  await page.locator('#academicYearId').click();
  await page.getByRole('option', { name: /^TS ·/ }).click();

  await page.locator('#bentuk').fill(`Seminar Nasional E2E ${run}`);

  await uploadEvidence(page, `diseminasi-pkm-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // A DTPR reaches the Kriteria 4 preview too (PRD §5 D-21 reversed D-18's preview restriction).
  await page.goto('/kriteria-4/pratinjau');
  await expect(page).toHaveURL(/\/kriteria-4\/pratinjau$/);
  await expect(page.getByRole('heading', { name: 'Pratinjau Tabel Resmi — 4. Relevansi PkM' })).toBeVisible();

  // Kaprodi bulk-verifies both from the verification queue, in a separate context — a second
  // signIn on the same page would hit /login while already authenticated as DTPR.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  // The queue row shows `entityRegistry`'s own `summary` for each entity, not every field — for
  // `diseminasi` that is "Diseminasi {lingkup} · {dosenNama}", never `bentuk` or the PkM's judul.
  const pkmRow = kaprodiPage.getByRole('row').filter({ hasText: judulPkm });
  const diseminasiRow = kaprodiPage.getByRole('row').filter({ hasText: 'Diseminasi N · [Nama Dosen 2]' });
  await expect(pkmRow).toBeVisible();
  await expect(diseminasiRow).toBeVisible();

  await pkmRow.getByRole('checkbox').click();
  await diseminasiRow.getByRole('checkbox').click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
  await expect(kaprodiPage.getByText('2 entri terverifikasi.')).toBeVisible();

  // The 4.A.2 and 4.C.2 previews show the two new rows and their own
  // footers. Neither is the first table in instrument order, so both accordion items start
  // collapsed.
  await kaprodiPage.goto('/kriteria-4/pratinjau');
  await kaprodiPage.getByRole('button', { name: /4\.A\.2/ }).click();
  const pkmRegion = kaprodiPage.getByRole('region', { name: /4\.A\.2/ });
  await expect(pkmRegion.getByText(judulPkm)).toBeVisible();
  await expect(pkmRegion.getByText('Jumlah PkM')).toBeVisible();
  await expect(pkmRegion.getByText('Jumlah Jenis Hibah PKM')).toBeVisible();

  await kaprodiPage.getByRole('button', { name: /4\.C\.2/ }).click();
  const diseminasiRegion = kaprodiPage.getByRole('region', { name: /4\.C\.2/ });
  await expect(diseminasiRegion.getByText(judulPkm)).toBeVisible();
  await expect(diseminasiRegion.getByText('Jumlah Judul PkM')).toBeVisible();
  await expect(diseminasiRegion.getByText('Jumlah Diseminasi Hasil PkM')).toBeVisible();

  await kaprodiContext.close();
});
