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

/** PRD §8.17's eight data fields, addressed by id — each `FormField`'s `id` is the schema key. */
async function fillDataLulusan(
  page: Page,
  values: {
    jumlahLulusan: string;
    jumlahTerlacak: string;
    rataTungguBulan: string;
    infokom: string;
    nonInfokom: string;
    multinasional: string;
    nasional: string;
    wirausaha: string;
  },
) {
  for (const [key, value] of Object.entries(values)) {
    await page.locator(`#${key}`).fill(value);
  }
}

// The seed (`seed-demo-data.ts`) leaves Data Lulusan's TS row empty on purpose (same "one genuine
// gap" pattern as 2.A.1's TS-3), so this is a real create that satisfies all three of V-14's
// containment checks: Terlacak (42) <= Jumlah Lulusan (50); Infokom + NON Infokom (24+14=38) <=
// Terlacak (42); Multinasional + Nasional + Wirausaha (7+28+7=42) <= Terlacak (42).
test('Data Lulusan: Admin Prodi fills TS, Kaprodi verifies, both previews show the TS row and the footers', async ({ page, browser }) => {
  await signIn(page, ADMIN_PRODI.email, ADMIN_PRODI.password);
  await page.goto('/kriteria-2/data-lulusan');
  await expect(page.getByRole('heading', { name: 'Data Lulusan' })).toBeVisible();

  await page.getByRole('button', { name: /^TS\s/ }).click();
  await expect(page.getByText(/Data Lulusan — TS\b/)).toBeVisible();

  await fillDataLulusan(page, {
    jumlahLulusan: '50',
    jumlahTerlacak: '42',
    rataTungguBulan: '3.8',
    infokom: '24',
    nonInfokom: '14',
    multinasional: '7',
    nasional: '28',
    wirausaha: '7',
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

  const queueRow = kaprodiPage.getByRole('row').filter({ hasText: 'Data Lulusan' });
  await expect(queueRow).toBeVisible();
  await expect(queueRow).toContainText('TS');
  await queueRow.click();
  await kaprodiPage.getByRole('button', { name: 'Verifikasi', exact: true }).click();
  await expect(kaprodiPage.getByText('1 entri terverifikasi.')).toBeVisible();

  // Both 2.B.4 and 2.B.5 share this one entity's status (A-03), so verifying it completes both.
  await kaprodiPage.goto('/kriteria-2/pratinjau');

  // `getByRole('row', { name })` matches the row's *accessible name* (ARIA accname, which joins
  // cell text with whitespace), not its raw `textContent` the way `.filter({ hasText })` does —
  // adjacent `<td>`s have no text node between them, so a pattern spanning a cell boundary (like
  // "TS" followed by its next cell's value) only matches through the accessible-name route.
  await kaprodiPage.getByRole('button', { name: /2\.B\.4/ }).click();
  const masaTungguTable = kaprodiPage.getByRole('table', { name: /Rata-rata Masa Tunggu Lulusan/ });
  const masaTungguTsRow = masaTungguTable.getByRole('row', { name: /^TS\s/ });
  await expect(masaTungguTsRow).toBeVisible();
  await expect(masaTungguTsRow).toContainText('50');
  await expect(masaTungguTsRow).toContainText('42');
  await expect(masaTungguTable.getByRole('row', { name: /^Jumlah\s/ })).toBeVisible();

  await kaprodiPage.getByRole('button', { name: /2\.B\.5/ }).click();
  const bidangKerjaTable = kaprodiPage.getByRole('table', { name: /Kesesuaian Bidang Kerja Lulusan/ });
  const bidangKerjaTsRow = bidangKerjaTable.getByRole('row', { name: /^TS\s/ });
  await expect(bidangKerjaTsRow).toBeVisible();
  await expect(bidangKerjaTsRow).toContainText('50');
  await expect(bidangKerjaTsRow).toContainText('24');
  await expect(bidangKerjaTable.getByRole('row', { name: /^Jumlah\s/ })).toBeVisible();

  await kaprodiContext.close();
});
