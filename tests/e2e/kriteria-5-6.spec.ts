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

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-kriteria-5-6-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

// Kriteria 5 and 6 are the last two criteria, both `entries.manage_all`-only (no DTPR-reachable
// page at all, unlike every criterion before them) — so this test signs in as Admin Prodi
// throughout rather than a DTPR. Tabel 6 is this codebase's first singleton screen: visiting it
// edits the one row `pnpm db:seed` already created (draft, placeholder text) rather than adding a
// new one, so there is no "Tambah" step for it.
test('Kriteria 5 & 6: Admin Prodi submits a Tata Kelola entry and the Visi Misi record, Kaprodi verifies, both previews show them', async ({ page, browser }) => {
  const run = `${Date.now()}`;
  const namaSistem = `SIAKAD E2E ${run}`;

  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/kriteria-5/tata-kelola');
  await expect(page.getByRole('heading', { name: 'Sistem Tata Kelola' })).toBeVisible();

  // Two rows already exist from the seed, so the list is non-empty — only the header's own
  // "Tambah Sistem Tata Kelola" button is on screen, no need to scope to `.first()`.
  await page.getByRole('button', { name: 'Tambah Sistem Tata Kelola' }).click();

  await page.locator('#jenisId').click();
  await page.getByRole('option', { name: 'SDM' }).click();

  await page.locator('#namaSistem').fill(namaSistem);

  await page.locator('#akses').click();
  await page.getByRole('option', { name: 'Internet' }).click();

  await page.locator('#unitPengelola').fill('UPT TIK');

  await uploadEvidence(page, `tata-kelola-${run}`);

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Tabel 6 is a singleton: the page already shows the seeded draft row's placeholder text, and
  // "Ajukan" here edits that same row rather than creating a second one.
  await page.goto('/kriteria-6/visi-misi');
  await expect(page.getByRole('heading', { name: 'Kesesuaian Visi, Misi' })).toBeVisible();

  await page.locator('#visiPt').fill('Menjadi program studi unggul di bidang sistem informasi.');
  await page.locator('#visiUpps').fill('Menjadi fakultas unggul di bidang biosains, teknologi dan inovasi.');
  await page.locator('#visiKeilmuanPs').fill('Unggul dalam keilmuan sistem informasi berbasis riset.');
  await page.locator('#misiPt').fill('Menyelenggarakan pendidikan tinggi berkualitas.');
  await page.locator('#misiUpps').fill('Menyelenggarakan tridharma perguruan tinggi di bidang teknologi.');

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Kaprodi bulk-verifies both from the verification queue, in a separate context — a second
  // signIn on the same page would hit /login while already authenticated as Admin Prodi.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  // The queue row's visible text is `entityRegistry`'s own `summary`: for `tata_kelola` that is
  // "{Jenis} · {Nama Sistem}", for `visi_misi` always the literal "Kesesuaian Visi, Misi" (no
  // field is ever interpolated into it) — there is only ever one Visi Misi row, so that text is
  // unambiguous on its own.
  const tataKelolaRow = kaprodiPage.getByRole('row').filter({ hasText: `SDM · ${namaSistem}` });
  const visiMisiRow = kaprodiPage.getByRole('row').filter({ hasText: 'Kesesuaian Visi, Misi' });
  await expect(tataKelolaRow).toBeVisible();
  await expect(visiMisiRow).toBeVisible();

  await tataKelolaRow.getByRole('checkbox').click();
  await visiMisiRow.getByRole('checkbox').click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi Semua' }).click();
  await expect(kaprodiPage.getByText('2 entri terverifikasi.')).toBeVisible();

  // The 5.1 and 6 previews (Kaprodi/Admin Prodi only) show the new row and the edited record.
  await kaprodiPage.goto('/kriteria-5/pratinjau');
  await kaprodiPage.getByRole('button', { name: /5\.1/ }).click();
  await expect(kaprodiPage.getByRole('region', { name: /5\.1/ }).getByText(namaSistem)).toBeVisible();

  await kaprodiPage.goto('/kriteria-6/pratinjau');
  await kaprodiPage.getByRole('button', { name: /^6/ }).click();
  await expect(kaprodiPage.getByRole('region', { name: /^6/ }).getByText('Menjadi program studi unggul di bidang sistem informasi.')).toBeVisible();

  await kaprodiContext.close();
});
