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

/** The sixteen counts of Tabel 2.A.1 (PRD §8.11), addressed by id — each `FormField`'s `id` is the schema key. */
async function fillDataMahasiswa(
  page: Page,
  values: {
    dayaTampung: string;
    pendaftar: string;
    pendaftarAfirmasi: string;
    pendaftarKk: string;
    baruRegDiterima: string;
    baruRegAfirmasi: string;
    baruRegKk: string;
    baruRplDiterima: string;
    baruRplAfirmasi: string;
    baruRplKk: string;
    aktifRegDiterima: string;
    aktifRegAfirmasi: string;
    aktifRegKk: string;
    aktifRplDiterima: string;
    aktifRplAfirmasi: string;
    aktifRplKk: string;
  },
) {
  for (const [key, value] of Object.entries(values)) {
    await page.locator(`#${key}`).fill(value);
  }
}

// The seed leaves TS-3 of 2.A.1 with no row at all (see `seed-demo-data.ts`'s own comment), so
// this is a real create — once verified, all four years (TS-3..TS) are verified and the table
// turns "Lengkap". 2.A.3's three cohort cards read their "Mahasiswa Baru" straight from 2.A.1's
// already-seeded verified TS-2/TS-1/TS rows, independent of this test's own TS-3 submission.
test('Data Mahasiswa: Admin Prodi fills TS-3, Kaprodi verifies, the table turns Lengkap, and 2.A.3 shows Mahasiswa Baru per cohort', async ({ page, browser }) => {
  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/kriteria-2/data-mahasiswa');
  await expect(page.getByRole('heading', { name: 'Data Mahasiswa' })).toBeVisible();

  await page.getByRole('button', { name: /^TS-3\s/ }).click();
  // `CardTitle` is a plain styled `<div>` (shadcn), not a semantic heading, so this is `getByText`.
  await expect(page.getByText(/Data Mahasiswa — TS-3/)).toBeVisible();

  await fillDataMahasiswa(page, {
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
  });

  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  // Kaprodi verifies, in a separate context — a second signIn on the same page would hit /login
  // while already authenticated as Admin Prodi and never see the queue.
  const kaprodiContext = await browser.newContext();
  const kaprodiPage = await kaprodiContext.newPage();
  await signIn(kaprodiPage, KAPRODI.email, KAPRODI.password);
  await kaprodiPage.goto('/verifikasi');
  await expect(kaprodiPage.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();

  const queueRow = kaprodiPage.getByRole('row').filter({ hasText: 'Data Mahasiswa TS-3' });
  await expect(queueRow).toBeVisible();
  await queueRow.click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi', exact: true }).click();
  await expect(kaprodiPage.getByText('1 entri terverifikasi.')).toBeVisible();

  // All four years (TS-3..TS) are now verified, so 2.A.1 turns "Lengkap".
  await kaprodiPage.goto('/kriteria-2/data-mahasiswa');
  await expect(kaprodiPage.getByRole('heading', { name: 'Data Mahasiswa' }).locator('..').getByText('Lengkap', { exact: true })).toBeVisible();

  // 2.A.3's three cohort cards each read their "Mahasiswa Baru" from 2.A.1's verified rows —
  // TS-2/TS-1/TS come from the seed (58/63/70), independent of the TS-3 row just verified above.
  await kaprodiPage.goto('/kriteria-2/kondisi-mahasiswa');

  await kaprodiPage.getByRole('button', { name: /^TS-2\s/ }).click();
  await expect(kaprodiPage.getByText('58', { exact: true })).toBeVisible();

  await kaprodiPage.getByRole('button', { name: /^TS-1\s/ }).click();
  await expect(kaprodiPage.getByText('63', { exact: true })).toBeVisible();

  await kaprodiPage.getByRole('button', { name: /^TS\s/ }).click();
  await expect(kaprodiPage.getByText('70', { exact: true })).toBeVisible();

  await kaprodiContext.close();
});
