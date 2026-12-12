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

/** The seven SKS fields of Tabel 1.A.4 (PRD §8.8), addressed by id rather than label: "PT Lain"
 * is not a unique label (both "SKS Pengajaran Pada" and "SKS Manajemen" have a "PT Lain" column). */
async function fillSks(page: Page, values: { sksPsSendiri: string; sksPsLainPtSendiri: string; sksPtLain: string; sksPenelitian: string; sksPkm: string; sksManPtSendiri: string; sksManPtLain: string }) {
  for (const [key, value] of Object.entries(values)) {
    await page.locator(`#${key}`).fill(value);
  }
}

// EWMP (1.A.4) is the one table of this criterion owned by DTPR rather than Prodi, so its
// lifecycle is scripted through an actual DTPR login rather than Admin Prodi — the role that
// uses it in practice, even though PRD §5 D-21 lets every role write every table.
// The seed deliberately leaves dtpr1's own Dosen (`DOSEN_SEED[1]`, "[Nama Dosen 2]") with no EWMP
// row for TS yet (see `seed-demo-data.ts`'s own comment), so this test's "Tambah EWMP" is a real
// create, not an edit of an already-verified row.
test('EWMP: DTPR submits with a warning, Kaprodi returns it, DTPR resubmits, Kaprodi verifies, and the preview shows it', async ({ page, browser }) => {
  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/kriteria-1/ewmp');
  await expect(page.getByRole('heading', { name: 'Rata-rata Beban DTPR per semester (EWMP) pada TS' })).toBeVisible();

  // Two buttons share this name while the list is empty (the header's and `EmptyState`'s own).
  await page.getByRole('button', { name: 'Tambah EWMP' }).first().click();
  // Every role gets the searchable owner picker under PRD §5 D-21 — nothing is preselected, so a
  // DTPR picks their own Dosen. The options render in a portal, hence the page-level locator.
  await page.getByRole('dialog').getByRole('button', { name: 'Cari nama atau NIDN…' }).first().click();
  await page.getByPlaceholder('Cari nama atau NIDN…').fill('Dosen 2');
  await page.getByRole('option', { name: /\[Nama Dosen 2\]/ }).click();
  await expect(page.getByRole('dialog').getByText('[Nama Dosen 2]')).toBeVisible();

  // Sums to 18, outside the default 12–16 range (V-06) — `sksManPtSendiri` departing from its
  // pre-filled 0 never triggers V-07 either, since this Dosen holds no Jabatan Struktural.
  await fillSks(page, { sksPsSendiri: '6', sksPsLainPtSendiri: '3', sksPtLain: '2', sksPenelitian: '3', sksPkm: '2', sksManPtSendiri: '2', sksManPtLain: '0' });
  await expect(page.getByText('Dihitung otomatis dari jumlah ketujuh kolom SKS di atas.')).toBeVisible();

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Total SKS 18 di luar rentang 12–16.')).toBeVisible();

  await page.getByLabel('Catatan untuk Kaprodi').fill('Beban tambahan semester ini karena merangkap tugas penelitian.');
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Kaprodi picks it up from the queue, in a separate context — a second signIn on the same page
  // would hit /login while already authenticated as DTPR and never see the queue.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  // 'EWMP ' disambiguates from Phase 12's own Kriteria 3 queue rows for the same Dosen (a
  // submitted Penelitian/Publikasi where dtpr1 is Ketua/owner also matches a bare dosen-name filter).
  const queueRow = kaprodiPage.getByRole('row').filter({ hasText: 'EWMP [Nama Dosen 2]' });
  await expect(queueRow).toBeVisible();
  await queueRow.click();

  await kaprodiPage.getByRole('button', { name: 'Kembalikan', exact: true }).click();
  const returnNote = 'Mohon periksa kembali rincian SKS manajemen sebelum diajukan ulang.';
  await kaprodiPage.getByRole('dialog').getByLabel('Catatan untuk pemilik entri').fill(returnNote);
  await kaprodiPage.getByRole('dialog').getByRole('button', { name: 'Kembalikan', exact: true }).click();
  await expect(kaprodiPage.getByText('Entri dikembalikan ke pemilik.')).toBeVisible();
  await kaprodiContext.close();

  // Back as DTPR: the return note shows at the top of the form, and resubmitting re-triggers the
  // same V-06 warning since the SKS values were never changed — a fresh note is written again,
  // since `warningNotes` is never persisted or pre-filled across a resubmit.
  await page.goto('/kriteria-1/ewmp');
  await page.getByRole('row').filter({ hasText: '[Nama Dosen 2]' }).click();
  await expect(page.getByText(returnNote)).toBeVisible();

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Total SKS 18 di luar rentang 12–16.')).toBeVisible();
  await page.getByLabel('Catatan untuk Kaprodi').fill('Nilai sudah diperiksa kembali; tetap di atas rentang karena beban tambahan.');
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Kaprodi verifies.
  const verifyContext = await browser.newContext();
  const verifyPage = await verifyContext.newPage();
  await signIn(verifyPage, KAPRODI.email, KAPRODI.password);
  await verifyPage.goto('/verifikasi');
  await verifyPage.getByRole('row').filter({ hasText: 'EWMP [Nama Dosen 2]' }).click();
  await verifyPage.getByRole('button', { name: 'Verifikasi', exact: true }).click();
  await expect(verifyPage.getByText('1 entri terverifikasi.')).toBeVisible();

  // The 1.A.4 preview shows the row, its Total SKS, and both footers.
  // 1.A.4 is not the first table in instrument order, so its accordion item starts collapsed.
  await verifyPage.goto('/kriteria-1/pratinjau');
  await verifyPage.getByRole('button', { name: /1\.A\.4/ }).click();
  // `OfficialTable`'s own scrollable wrapper carries `role="region"` labelled with the table's
  // full instrument title, which is a more precise scope than the accordion item around it.
  const tableSection = verifyPage.getByRole('region', { name: /1\.A\.4/ });
  await expect(tableSection.getByText('[Nama Dosen 2]')).toBeVisible();
  // `getByText` is substring and case-insensitive, so plain "Jumlah"/"Rata-rata" also match the
  // instrument notes below the table ("* Diisi dengan jumlah dari...", "** ... rata-rata dari...");
  // the footer row headers are the only exact, case-sensitive match.
  await expect(tableSection.getByRole('rowheader', { name: 'Jumlah', exact: true })).toBeVisible();
  await expect(tableSection.getByRole('rowheader', { name: 'Rata-rata', exact: true })).toBeVisible();
  await verifyContext.close();
});
