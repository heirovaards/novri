import { test, expect, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };
const ADMIN_PRODI = { email: 'admin.prodi@lkps.local', password: 'Lkps#2026demo' };
const ADMIN_SISTEM = { email: 'admin.sistem@lkps.local', password: 'Lkps#2026demo' };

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

test('Journey 06: Kaprodi submits and locks, screens turn read-only while export works, Admin Sistem reopens, editing resumes', async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);

  // 1. Kaprodi submits and locks the open period.
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/periode');
  await expect(page.getByRole('heading', { name: 'Periode', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Ajukan & Kunci LKPS', exact: true }).click();
  const submitDialog = page.getByRole('dialog');
  await expect(submitDialog.getByRole('heading', { name: 'Ajukan & Kunci LKPS', exact: true })).toBeVisible();

  const confirmLockButton = submitDialog.getByRole('button', { name: 'Ajukan & Kunci', exact: true });
  const gapCheckbox = submitDialog.getByRole('checkbox', { name: 'Saya memahami masih ada data yang belum lengkap' });
  if ((await gapCheckbox.count()) > 0) {
    await expect(confirmLockButton).toBeDisabled();
    await gapCheckbox.check();
  }
  await expect(confirmLockButton).toBeEnabled();
  await confirmLockButton.click();

  await expect(page.getByText('LKPS diajukan dan periode dikunci.')).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('banner').getByText('Terkunci')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unduh Snapshot #1', exact: true })).toBeVisible();

  // 2. Admin Prodi sees read-only forms and locked banner, and can still download exports & snapshots.
  const lockedContext = await browser.newContext();
  try {
    const lockedPage = await lockedContext.newPage();
    await signIn(lockedPage, ADMIN_PRODI.email, ADMIN_PRODI.password);

    await lockedPage.goto('/kriteria-6/visi-misi');
    await expect(lockedPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toBeVisible();
    await expect(lockedPage.getByLabel(/Visi PT/)).toBeDisabled();
    await expect(lockedPage.getByRole('button', { name: 'Simpan Draf' })).toHaveCount(0);

    await lockedPage.goto('/kriteria-1/pimpinan-unit');
    await expect(lockedPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toBeVisible();
    await expect(lockedPage.getByRole('button', { name: 'Tambah Pimpinan' })).toHaveCount(0);

    await lockedPage.goto('/periode');
    const [snapshotDownload] = await Promise.all([
      lockedPage.waitForEvent('download'),
      lockedPage.getByRole('link', { name: 'Unduh Snapshot #1', exact: true }).click(),
    ]);
    expect(snapshotDownload.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(await snapshotDownload.path()).not.toBeNull();
  } finally {
    await lockedContext.close();
  }

  // 3. Admin Sistem reopens the period with a valid reason (>= 10 characters); Snapshot #1 stays.
  const adminSistemContext = await browser.newContext();
  try {
    const adminSistemPage = await adminSistemContext.newPage();
    await signIn(adminSistemPage, ADMIN_SISTEM.email, ADMIN_SISTEM.password);
    await adminSistemPage.goto('/periode');
    await adminSistemPage.getByRole('button', { name: 'Buka Kembali Periode', exact: true }).click();

    const reopenDialog = adminSistemPage.getByRole('dialog');
    const reasonInput = reopenDialog.getByLabel(/Alasan pembukaan kembali/);
    const reopenSubmit = reopenDialog.getByRole('button', { name: 'Buka Kembali Periode', exact: true });

    await reasonInput.fill('Terlalu');
    await reopenSubmit.click();
    await expect(reopenDialog.getByText('Alasan pembukaan kembali minimal 10 karakter.')).toBeVisible();

    await reasonInput.fill('Perlu revisi dokumen bukti sebelum pengajuan final ke LAM INFOKOM.');
    await reopenSubmit.click();

    await expect(adminSistemPage.getByText('Periode dibuka kembali.')).toBeVisible();
    await expect(adminSistemPage.getByRole('banner').getByText('Terbuka')).toBeVisible();
    await expect(adminSistemPage.getByRole('link', { name: 'Unduh Snapshot #1', exact: true })).toBeVisible();
  } finally {
    await adminSistemContext.close();
  }

  // 4. Admin Prodi can edit forms again after reopening.
  const reopenedContext = await browser.newContext();
  try {
    const reopenedPage = await reopenedContext.newPage();
    await signIn(reopenedPage, ADMIN_PRODI.email, ADMIN_PRODI.password);

    await reopenedPage.goto('/kriteria-6/visi-misi');
    await expect(reopenedPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toHaveCount(0);
    await expect(reopenedPage.getByLabel(/Visi PT/)).toBeEnabled();
    await expect(reopenedPage.getByRole('button', { name: /^(Ajukan|Simpan & Ajukan Ulang)$/ })).toBeVisible();
  } finally {
    await reopenedContext.close();
  }
});
