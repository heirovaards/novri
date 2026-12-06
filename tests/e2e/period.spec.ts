import { test, expect, type Page } from '@playwright/test';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };
const ADMIN_SISTEM = { email: 'admin.sistem@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
}

// `pnpm db:seed` (run by this spec's own `pnpm db:reset` prerequisite) already creates the TS
// 2025/2026 demo period as `open`, per this phase's own Handoff note. That makes the phase file's
// literal E2E wording ("Kaprodi creates TS 2025/2026") impossible to run as written — FR-03 AC2
// rejects a second open period, and the TS year is already taken either way. This spec instead
// verifies the topbar chip against that seeded period, and proves AC2 holds by checking the create
// button is correctly withheld while a period is open — see the phase log for this deviation.
test('the top bar and Periode screen show the active seeded period, and creation is withheld while it is open', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  // Scoped to the top bar: Phase 15's own dashboard breadcrumb also prints "TS · Terbuka · ..."
  // on the same landing page, so an unscoped `getByText('Terbuka')` is no longer unique.
  const topBar = page.getByRole('banner');
  await expect(topBar.getByText('TS 2025/2026')).toBeVisible();
  await expect(topBar.getByText('Terbuka')).toBeVisible();

  await page.goto('/periode');
  await expect(page.getByRole('main').getByText('TS 2025/2026')).toBeVisible();
  await expect(page.getByText('TS-3 · 2022/2023')).toBeVisible();
  await expect(page.getByText('TS · 2025/2026')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Buat Periode' })).toHaveCount(0);
});

test('Admin Sistem renames a reference option and sees the audit record with the diff', async ({ page }) => {
  await signIn(page, ADMIN_SISTEM.email, ADMIN_SISTEM.password);
  await expect(page).toHaveURL(/\/admin\/pengguna$/);

  await page.goto('/admin/referensi');

  await page.getByRole('button', { name: 'Ubah Baik Sekali' }).click();
  await page.getByLabel('Label').fill('Baik Sekali (Revisi)');
  await page.getByRole('button', { name: 'Simpan' }).click();
  await expect(page.getByText('Baik Sekali (Revisi)', { exact: true })).toBeVisible();

  await page.goto('/admin/audit');
  const latestRow = page.getByRole('row').filter({ hasText: 'ref_option' }).first();
  await expect(latestRow).toContainText('Diperbarui');
  await latestRow.click();

  const drawer = page.getByRole('dialog');
  await expect(drawer.getByText('label:')).toBeVisible();
  await expect(drawer.getByText('Baik Sekali (Revisi)')).toBeVisible();
});
