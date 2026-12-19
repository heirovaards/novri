import { test, expect, type Page } from '@playwright/test';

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

test('Kaprodi submits and locks, Admin Prodi sees read-only screens and can export, Admin Sistem reopens, Admin Prodi edits again', async ({
  page,
  browser,
}) => {
  // 1. Kaprodi opens /periode, reviews gaps, acknowledges them, and locks the period.
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/periode');
  await expect(page.getByRole('heading', { name: 'Periode', exact: true })).toBeVisible();

  await page.getByRole('button', { name: 'Ajukan & Kunci LKPS', exact: true }).click();
  const submitDialog = page.getByRole('dialog');
  await expect(submitDialog.getByRole('heading', { name: 'Ajukan & Kunci LKPS', exact: true })).toBeVisible();
  await expect(submitDialog.getByText(/Setelah dikunci, data tidak dapat diubah\./)).toBeVisible();

  const confirmLockButton = submitDialog.getByRole('button', { name: 'Ajukan & Kunci', exact: true });
  const gapCheckbox = submitDialog.getByRole('checkbox', { name: 'Saya memahami masih ada data yang belum lengkap' });
  if ((await gapCheckbox.count()) > 0) {
    await expect(confirmLockButton).toBeDisabled();
    await gapCheckbox.check();
    await expect(gapCheckbox).toBeChecked();
  }
  await expect(confirmLockButton).toBeEnabled();
  await confirmLockButton.click();

  await expect(page.getByText('LKPS diajukan dan periode dikunci.')).toBeVisible({ timeout: 15_000 });
  await expect(submitDialog).toHaveCount(0);
  await expect(page.getByRole('banner').getByText('Terkunci')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Ajukan & Kunci LKPS' })).toHaveCount(0);
  await expect(page.getByText('Daftar Snapshot')).toBeVisible();
  await expect(page.getByRole('link', { name: 'Unduh Snapshot #1', exact: true })).toBeVisible();

  // Kaprodi sees the locked banner and empty state on /verifikasi.
  await page.goto('/verifikasi');
  await expect(page.getByText(/Data hanya dapat dilihat dan diekspor\./)).toBeVisible();
  await expect(page.getByText('Periode terkunci.', { exact: true })).toBeVisible();

  // 2. Admin Prodi sees the locked banner and read-only forms, and can still export & download snapshot.
  const adminProdiLockedContext = await browser.newContext();
  try {
    const adminProdiPage = await adminProdiLockedContext.newPage();
    await signIn(adminProdiPage, ADMIN_PRODI.email, ADMIN_PRODI.password);

    await adminProdiPage.goto('/kriteria-6/visi-misi');
    await expect(adminProdiPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toBeVisible();
    await expect(adminProdiPage.getByLabel(/Visi PT/)).toBeDisabled();
    await expect(adminProdiPage.getByRole('button', { name: 'Simpan Draf' })).toHaveCount(0);
    await expect(adminProdiPage.getByRole('button', { name: /^(Ajukan|Simpan & Ajukan Ulang)$/ })).toHaveCount(0);

    await adminProdiPage.goto('/kriteria-1/pimpinan-unit');
    await expect(adminProdiPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toBeVisible();
    await expect(adminProdiPage.getByRole('button', { name: 'Tambah Pimpinan' })).toHaveCount(0);

    await adminProdiPage.goto('/ekspor');
    const [fullExportDownload] = await Promise.all([
      adminProdiPage.waitForEvent('download'),
      adminProdiPage.getByRole('link', { name: 'Ekspor LKPS Lengkap (.xlsx)' }).click(),
    ]);
    expect(fullExportDownload.suggestedFilename()).toMatch(
      /^LKPS - Sistem Informasi - TS \d{4}-\d{4} - Lengkap - \d{4}-\d{2}-\d{2}\.xlsx$/,
    );
    expect(await fullExportDownload.path()).not.toBeNull();

    await adminProdiPage.goto('/periode');
    const [snapshotDownload] = await Promise.all([
      adminProdiPage.waitForEvent('download'),
      adminProdiPage.getByRole('link', { name: 'Unduh Snapshot #1', exact: true }).click(),
    ]);
    expect(snapshotDownload.suggestedFilename()).toMatch(/\.xlsx$/);
    expect(await snapshotDownload.path()).not.toBeNull();
  } finally {
    await adminProdiLockedContext.close();
  }

  // 3. Admin Sistem reopens the locked period with a mandatory reason (>= 10 characters); snapshot #1 stays.
  const adminSistemContext = await browser.newContext();
  try {
    const adminSistemPage = await adminSistemContext.newPage();
    await signIn(adminSistemPage, ADMIN_SISTEM.email, ADMIN_SISTEM.password);

    await adminSistemPage.goto('/periode');
    await adminSistemPage.getByRole('button', { name: 'Buka Kembali Periode', exact: true }).click();

    const reopenDialog = adminSistemPage.getByRole('dialog');
    await expect(reopenDialog.getByRole('heading', { name: 'Buka Kembali Periode', exact: true })).toBeVisible();

    const reasonInput = reopenDialog.getByLabel(/Alasan pembukaan kembali/);
    const reopenSubmitButton = reopenDialog.getByRole('button', { name: 'Buka Kembali Periode', exact: true });

    await reasonInput.fill('Singkat');
    await reopenSubmitButton.click();
    await expect(reopenDialog.getByText('Alasan pembukaan kembali minimal 10 karakter.')).toBeVisible();

    await reasonInput.fill('Perlu melengkapi bukti dan revisi data sebelum pengajuan final.');
    await reopenSubmitButton.click();

    await expect(adminSistemPage.getByText('Periode dibuka kembali.')).toBeVisible();
    await expect(reopenDialog).toHaveCount(0);
    await expect(adminSistemPage.getByRole('banner').getByText('Terbuka')).toBeVisible();
    await expect(adminSistemPage.getByRole('button', { name: 'Buka Kembali Periode' })).toHaveCount(0);
    await expect(adminSistemPage.getByRole('link', { name: 'Unduh Snapshot #1', exact: true })).toBeVisible();
  } finally {
    await adminSistemContext.close();
  }

  // 4. Admin Prodi can edit forms again once the period is reopened.
  const adminProdiReopenedContext = await browser.newContext();
  try {
    const adminProdiPage = await adminProdiReopenedContext.newPage();
    await signIn(adminProdiPage, ADMIN_PRODI.email, ADMIN_PRODI.password);

    await adminProdiPage.goto('/kriteria-6/visi-misi');
    await expect(adminProdiPage.getByText(/Data hanya dapat dilihat dan diekspor\./)).toHaveCount(0);
    await expect(adminProdiPage.getByLabel(/Visi PT/)).toBeEnabled();
    await expect(adminProdiPage.getByRole('button', { name: /^(Ajukan|Simpan & Ajukan Ulang)$/ })).toBeVisible();

    await adminProdiPage.goto('/kriteria-1/pimpinan-unit');
    await expect(adminProdiPage.getByRole('button', { name: 'Tambah Pimpinan' }).first()).toBeVisible();
  } finally {
    await adminProdiReopenedContext.close();
  }
});
