import ExcelJS from 'exceljs';
import { test, expect, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };

const CRITERION_PREVIEWS = [
  { path: '/kriteria-1/pratinjau', heading: 'Pratinjau Tabel Resmi — 1. Budaya Mutu', exportLabel: 'Ekspor Kriteria 1 (.xlsx)' },
  { path: '/kriteria-2/pratinjau', heading: 'Pratinjau Tabel Resmi — 2. Relevansi Pendidikan', exportLabel: 'Ekspor Kriteria 2 (.xlsx)' },
  { path: '/kriteria-3/pratinjau', heading: 'Pratinjau Tabel Resmi — 3. Relevansi Penelitian', exportLabel: 'Ekspor Kriteria 3 (.xlsx)' },
  { path: '/kriteria-4/pratinjau', heading: 'Pratinjau Tabel Resmi — 4. Relevansi PkM', exportLabel: 'Ekspor Kriteria 4 (.xlsx)' },
  { path: '/kriteria-5/pratinjau', heading: 'Pratinjau Tabel Resmi — 5. Akuntabilitas', exportLabel: 'Ekspor Kriteria 5 (.xlsx)' },
  { path: '/kriteria-6/pratinjau', heading: 'Pratinjau Tabel Resmi — 6. Diferensiasi Misi', exportLabel: 'Ekspor Kriteria 6 (.xlsx)' },
] as const;

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

let releaseDb: (() => Promise<void>) | undefined;

test.beforeAll(async () => {
  test.setTimeout(180_000);
  releaseDb = await prepareJourneyDatabase();
});

test.afterAll(async () => {
  await releaseDb?.();
});

test('Journey 05: previews of all six criteria render and full LKPS workbook downloads cleanly', async ({ page }) => {
  test.setTimeout(90_000);
  await signIn(page, KAPRODI.email, KAPRODI.password);

  for (const preview of CRITERION_PREVIEWS) {
    await page.goto(preview.path);
    await expect(page.getByRole('heading', { name: preview.heading })).toBeVisible();
    await expect(page.getByRole('link', { name: preview.exportLabel })).toBeVisible();
    await expect(page.getByRole('table').first()).toBeVisible();
  }

  await page.goto('/ekspor');
  await expect(page.getByRole('heading', { name: 'Pratinjau & Ekspor LKPS' })).toBeVisible();
  await expect(page.getByText(/\/ 31/)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('link', { name: 'Ekspor LKPS Lengkap (.xlsx)' }).click(),
  ]);

  expect(download.suggestedFilename()).toMatch(/^LKPS - Sistem Informasi - TS \d{4}-\d{4} - Lengkap - \d{4}-\d{2}-\d{2}\.xlsx$/);
  const downloadedPath = await download.path();
  expect(downloadedPath).not.toBeNull();

  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.readFile(downloadedPath!);
  expect(workbook.worksheets.length).toBeGreaterThanOrEqual(31);
  expect(workbook.worksheets.some((sheet) => sheet.name.includes('1.A.1'))).toBe(true);
  expect(workbook.worksheets.some((sheet) => sheet.name.includes('6'))).toBe(true);
});
