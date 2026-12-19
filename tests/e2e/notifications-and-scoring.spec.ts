import { test, expect, type Page } from '@playwright/test';

const KAPRODI = { email: 'kaprodi@lkps.local', password: 'Lkps#2026demo' };
const DTPR1 = { email: 'dtpr1@lkps.local', password: 'Lkps#2026demo' };

async function signIn(page: Page, email: string, password: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Masuk' }).click();
  // Wait for navigation off /login before issuing a hard page.goto so the session cookie settles.
  await page.waitForURL((url) => !url.pathname.startsWith('/login'));
}

test('Dashboard renders AccreditationScoreCard distinctly from IndicatorValuesCard with inline raw inputs', async ({
  page,
}) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // Raw §11 indicator card remains untouched and explicitly un-scored.
  await expect(page.getByRole('heading', { name: 'Nilai Indikator' })).toBeVisible();
  await expect(page.getByText('Angka mentah dari data terverifikasi · tanpa penilaian')).toBeVisible();

  // Separate accreditation score card with [CONFIRM] disclaimer, /400 score, and 6-criterion raw inputs.
  await expect(page.getByRole('heading', { name: 'Estimasi Skor Akreditasi (Internal)' })).toBeVisible();
  await expect(page.getByText('Estimasi Internal · [CONFIRM]')).toBeVisible();
  await expect(
    page.getByText('Simulasi bobot 6 kriteria (skala 0–4) dari data LKPS terverifikasi · terpisah dari Nilai Indikator mentah'),
  ).toBeVisible();
  await expect(page.getByText('/ 400')).toBeVisible();
  await expect(page.getByText(/Skala 0–4:/)).toBeVisible();

  for (const criterionHeading of [
    '1. Budaya Mutu',
    '2. Relevansi Pendidikan',
    '3. Relevansi Penelitian',
    '4. Relevansi PkM',
    '5. Akuntabilitas',
    '6. Diferensiasi Misi',
  ]) {
    await expect(page.getByRole('heading', { name: criterionHeading })).toBeVisible();
  }

  // Traceability: raw inputs and source table labels appear inline under criteria.
  await expect(page.getByText('Kelengkapan tabel Kriteria 1')).toBeVisible();
  await expect(page.getByText('(Tabel 1.A.4)')).toBeVisible();
  await expect(page.getByText('(Tabel 2.A.1 ÷ DTPR)')).toBeVisible();
  await expect(page.getByText('(Tabel 3.A.2 ÷ DTPR)')).toBeVisible();
  await expect(page.getByText('(Tabel 4.A.2 ÷ DTPR)')).toBeVisible();
  await expect(page.getByText('(Tabel 5.1)')).toBeVisible();
  await expect(page.getByText('(Tabel 6 (Kesesuaian Visi, Misi))')).toBeVisible();

  // Kaprodi sees the link to configure scoring weights.
  await expect(page.getByRole('link', { name: 'Atur bobot kriteria' })).toBeVisible();
});

test('DTPR sees the dashboard scoring card without the Kaprodi-only weight-config link', async ({ page }) => {
  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/dashboard');

  await expect(page.getByRole('heading', { name: 'Nilai Indikator' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Estimasi Skor Akreditasi (Internal)' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Atur bobot kriteria' })).not.toBeVisible();
});

test('Kaprodi updates scoring weights and prodi notification settings under /pengaturan/validasi', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/dashboard');

  await page.getByRole('link', { name: 'Atur bobot kriteria' }).click();
  await expect(page).toHaveURL(/\/pengaturan\/validasi$/);
  await expect(page.getByRole('heading', { name: 'Validasi' })).toBeVisible();
  await expect(page.getByText('Rentang Wajar Total SKS EWMP')).toBeVisible();
  await expect(page.getByText('Bobot Estimasi Skor Akreditasi [CONFIRM]')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pengaturan Notifikasi Prodi' })).toBeVisible();

  // Update K1 (15 -> 18) and K2 (30 -> 27) so total remains 100% and values are unique across all 6 criteria.
  const k1Input = page.getByLabel('Kriteria 1 — Budaya Mutu (%) *');
  const k2Input = page.getByLabel('Kriteria 2 — Relevansi Pendidikan (%) *');
  await k1Input.fill('18');
  await k2Input.fill('27');
  await expect(page.getByText('100% / 100%')).toBeVisible();

  await page.getByRole('button', { name: 'Simpan Bobot' }).click();
  await expect(page.getByText('Bobot penilaian akreditasi disimpan.')).toBeVisible();

  // Reload and confirm custom weights persisted.
  await page.reload();
  await expect(k1Input).toHaveValue('18');
  await expect(k2Input).toHaveValue('27');

  // Verify dashboard reflects the custom weights.
  await page.goto('/dashboard');
  await expect(page.getByText('Bobot 18%')).toBeVisible();
  await expect(page.getByText('Bobot 27%')).toBeVisible();
  await expect(page.getByText('Saat ini menggunakan bobot khusus yang disimpan Kaprodi.')).toBeVisible();

  // Return to /pengaturan/validasi and test prodi notification switches.
  await page.goto('/pengaturan/validasi');
  const prodiEmailSwitch = page.getByRole('switch', { name: 'Notifikasi Email Prodi' });
  const prodiSubmittedSwitch = page.getByRole('switch', { name: 'Kirim saat Entri Diajukan' });

  await expect(prodiEmailSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(prodiSubmittedSwitch).toHaveAttribute('aria-checked', 'true');

  await prodiEmailSwitch.click();
  await prodiSubmittedSwitch.click();
  await expect(prodiEmailSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(prodiSubmittedSwitch).toHaveAttribute('aria-checked', 'false');

  await page.getByRole('button', { name: 'Simpan Pengaturan Notifikasi' }).click();
  await expect(page.getByText('Pengaturan notifikasi prodi disimpan.')).toBeVisible();

  await page.reload();
  await expect(prodiEmailSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(prodiSubmittedSwitch).toHaveAttribute('aria-checked', 'false');

  // Restore defaults so later tests run against clean prodi settings.
  await prodiEmailSwitch.click();
  await prodiSubmittedSwitch.click();
  await page.getByRole('button', { name: 'Simpan Pengaturan Notifikasi' }).click();
  await expect(page.getByText('Pengaturan notifikasi prodi disimpan.')).toBeVisible();

  await page.getByRole('button', { name: 'Kembalikan Bobot Bawaan' }).click();
  await page.getByRole('button', { name: 'Simpan Bobot' }).click();
  await expect(page.getByText('Bobot penilaian akreditasi disimpan.')).toBeVisible();
});

test('User opens /notifikasi from UserMenu and updates personal notification preferences', async ({ page }) => {
  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/dashboard');

  await page.getByRole('button', { name: /Menu pengguna:/ }).click();
  await page.getByRole('menuitem', { name: 'Preferensi Notifikasi' }).click();

  await expect(page).toHaveURL(/\/notifikasi$/);
  await expect(page.getByRole('heading', { name: 'Preferensi Notifikasi' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Saluran Notifikasi Pribadi' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Langganan Web Push Perangkat Ini' })).toBeVisible();
  await expect(page.getByText(/\d+ perangkat/)).toBeVisible();

  const emailSwitch = page.getByRole('switch', { name: 'Notifikasi Email' });
  const pushSwitch = page.getByRole('switch', { name: 'Notifikasi Push Browser' });
  await expect(emailSwitch).toHaveAttribute('aria-checked', 'true');
  await expect(pushSwitch).toHaveAttribute('aria-checked', 'true');

  // Turn off personal email notifications and verify persistence across reload.
  await emailSwitch.click();
  await expect(emailSwitch).toHaveAttribute('aria-checked', 'false');

  await page.getByRole('button', { name: 'Simpan Preferensi' }).click();
  await expect(page.getByText('Preferensi notifikasi disimpan.')).toBeVisible();

  await page.reload();
  await expect(emailSwitch).toHaveAttribute('aria-checked', 'false');
  await expect(pushSwitch).toHaveAttribute('aria-checked', 'true');

  // Restore personal email notifications back to enabled.
  await emailSwitch.click();
  await page.getByRole('button', { name: 'Simpan Preferensi' }).click();
  await expect(page.getByText('Preferensi notifikasi disimpan.')).toBeVisible();
});
