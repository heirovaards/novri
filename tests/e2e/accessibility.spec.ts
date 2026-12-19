import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const DEMO_PASSWORD = process.env.SEED_DEMO_PASSWORD ?? 'Lkps#2026demo';

const KAPRODI_ROUTES = [
  '/dashboard',
  '/ganti-kata-sandi',
  '/identitas/pengusul',
  '/identitas/tim-penyusun',
  '/kriteria-1/struktur-organisasi',
  '/kriteria-1/pimpinan-unit',
  '/kriteria-1/sumber-dana',
  '/kriteria-1/penggunaan-dana',
  '/kriteria-1/ewmp',
  '/kriteria-1/kualifikasi-tendik',
  '/kriteria-1/unit-spmi',
  '/kriteria-1/pratinjau',
  '/kriteria-2/data-mahasiswa',
  '/kriteria-2/asal-mahasiswa',
  '/kriteria-2/kondisi-mahasiswa',
  '/kriteria-2/isi-pembelajaran',
  '/kriteria-2/pemetaan-cpl-pl',
  '/kriteria-2/peta-pemenuhan-cpl',
  '/kriteria-2/data-lulusan',
  '/kriteria-2/kepuasan-pengguna',
  '/kriteria-2/fleksibilitas-pembelajaran',
  '/kriteria-2/rekognisi-lulusan',
  '/kriteria-2/pratinjau',
  '/kriteria-3/sarana-penelitian',
  '/kriteria-3/penelitian',
  '/kriteria-3/pengembangan-dtpr',
  '/kriteria-3/kerjasama-penelitian',
  '/kriteria-3/publikasi',
  '/kriteria-3/hki-penelitian',
  '/kriteria-3/pratinjau',
  '/kriteria-4/sarana-pkm',
  '/kriteria-4/pkm',
  '/kriteria-4/diseminasi-pkm',
  '/kriteria-4/kerjasama-pkm',
  '/kriteria-4/hki-pkm',
  '/kriteria-4/pratinjau',
  '/kriteria-5/sarana-pendidikan',
  '/kriteria-5/tata-kelola',
  '/kriteria-5/pratinjau',
  '/kriteria-6/visi-misi',
  '/kriteria-6/pratinjau',
  '/master/dosen',
  '/master/mahasiswa',
  '/master/mitra',
  '/master/mata-kuliah',
  '/master/profil-lulusan',
  '/master/cpl-cpmk',
  '/bukti',
  '/verifikasi',
  '/ekspor',
  '/impor',
  '/periode',
  '/pengaturan/validasi',
  '/forbidden',
  '/halaman-tidak-ditemukan',
];

const ADMIN_ROUTES = ['/admin/pengguna', '/admin/referensi', '/admin/audit'];

async function signIn(page: Page, email: string, expectedUrlPattern: RegExp) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Masuk' }).click();
  await page.waitForURL(expectedUrlPattern);
}

async function scanRoute(page: Page, route: string) {
  await page.goto(route, { waitUntil: 'networkidle' });
  const results = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const severe = results.violations.filter((v) => v.impact === 'critical' || v.impact === 'serious');
  const other = results.violations.filter((v) => v.impact !== 'critical' && v.impact !== 'serious');
  return { route, severe, other };
}

test.describe('Phase 18 — Accessibility, keyboard, responsive & security headers', () => {
  test('security headers are present on live responses', async ({ request }) => {
    const response = await request.get('/login');
    expect(response.status()).toBe(200);
    const headers = response.headers();
    expect(headers['x-frame-options']).toBe('DENY');
    expect(headers['x-content-type-options']).toBe('nosniff');
    expect(headers['referrer-policy']).toBe('same-origin');
    expect(headers['content-security-policy']).toContain("default-src 'self'");
    expect(headers['content-security-policy']).toContain("script-src 'self' 'unsafe-inline'");
    expect(headers['content-security-policy']).toContain("frame-ancestors 'none'");
  });

  test('axe WCAG 2.1 AA scan on /login has zero serious or critical violations', async ({ page }) => {
    const { severe } = await scanRoute(page, '/login');
    expect(severe, `Serious/critical violations on /login: ${JSON.stringify(severe, null, 2)}`).toEqual([]);
  });

  test('axe WCAG 2.1 AA scan across all 54 Kaprodi-accessible pages has zero serious or critical violations', async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, 'kaprodi@lkps.local', /\/dashboard$/);

    const failures: Array<{ route: string; violations: unknown[] }> = [];
    for (const route of KAPRODI_ROUTES) {
      const { severe } = await scanRoute(page, route);
      if (severe.length > 0) {
        failures.push({
          route,
          violations: severe.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.html) })),
        });
      }
    }

    expect(failures, `Axe serious/critical findings:\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
  });

  test('axe WCAG 2.1 AA scan across all 3 Admin Sistem pages has zero serious or critical violations', async ({ page }) => {
    await signIn(page, 'admin.sistem@lkps.local', /\/admin\/pengguna$/);

    const failures: Array<{ route: string; violations: unknown[] }> = [];
    for (const route of ADMIN_ROUTES) {
      const { severe } = await scanRoute(page, route);
      if (severe.length > 0) {
        failures.push({
          route,
          violations: severe.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.map((n) => n.html) })),
        });
      }
    }

    expect(failures, `Axe serious/critical findings:\n${JSON.stringify(failures, null, 2)}`).toEqual([]);
  });

  test('keyboard pass: login, entry sheet + unsaved guard (close & route), matrix arrows, verification queue, submit dialog', async ({ page }) => {
    // 1. Login via keyboard
    await page.goto('/login');
    await page.getByLabel('Email').focus();
    await page.keyboard.type('kaprodi@lkps.local');
    await page.keyboard.press('Tab');
    await page.keyboard.type(DEMO_PASSWORD);
    await page.keyboard.press('Enter');
    await page.waitForURL(/\/dashboard$/);

    // 2. Entry sheet + evidence uploader + unsaved changes guard (close & route change) + Escape focus return
    await page.goto('/kriteria-1/pimpinan-unit');
    const addButton = page.getByRole('button', { name: 'Tambah' });
    await addButton.focus();
    await page.keyboard.press('Enter');
    const sheet = page.getByRole('dialog');
    await expect(sheet).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Pilih file', exact: true })).toBeVisible();

    // Dirty the form, verify Escape triggers unsaved-changes confirm dialog
    await sheet.getByLabel(/Nama Ketua/i).fill('Uji Keyboard');
    await page.keyboard.press('Escape');
    const confirmDialog = page.getByRole('alertdialog');
    await expect(confirmDialog).toBeVisible();
    await confirmDialog.getByRole('button', { name: 'Batal', exact: true }).click();
    await expect(sheet).toBeVisible();
    await page.keyboard.press('Escape');
    await page.getByRole('alertdialog').getByRole('button', { name: 'Buang', exact: true }).click();
    await expect(sheet).toBeHidden();

    // Verify clean Escape closes sheet and returns focus to opener
    const opener = page.getByRole('button', { name: 'Tambah' });
    await opener.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toBeHidden();
    await expect(opener).toBeFocused();

    // Verify in-app route-change unsaved-changes guard on an inline form
    await page.goto('/pengaturan/validasi');
    const minInput = page.getByLabel(/Minimum/i);
    await minInput.fill('11');
    await page.getByRole('link', { name: 'Dashboard' }).click();
    await expect(page.getByRole('alertdialog')).toBeVisible();
    await page.getByRole('alertdialog').getByRole('button', { name: 'Tinggalkan' }).click();
    await page.waitForURL(/\/dashboard$/);

    // 3. Matrix editor keyboard navigation (arrows + accessible names)
    await page.goto('/kriteria-2/isi-pembelajaran');
    const checkboxes = page.locator('table button[role="checkbox"]');
    if ((await checkboxes.count()) >= 2) {
      const first = checkboxes.nth(0);
      const second = checkboxes.nth(1);
      await expect(first).toHaveAttribute('aria-label', /.+ – .+/);
      await first.focus();
      await page.keyboard.press('ArrowRight');
      await expect(second).toBeFocused();
    }

    // 4. Verification queue keyboard reachability
    await page.goto('/verifikasi');
    await expect(page.getByRole('heading', { name: /Verifikasi/i })).toBeVisible();

    // 5. Submit dialog open + Escape closes and returns focus
    await page.goto('/periode');
    const submitTrigger = page.getByRole('button', { name: /Ajukan & Kunci/i });
    if (await submitTrigger.isVisible()) {
      await submitTrigger.click();
      await expect(page.getByRole('dialog')).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.getByRole('dialog')).toBeHidden();
      await expect(submitTrigger).toBeFocused();
    }
  });

  test('responsive pass at 1280, 1024 and 768 px on shell, work screen, preview and dashboard', async ({ page }) => {
    // Three viewports x three `networkidle` navigations, plus the sidebar and sheet checks, do not
    // fit the 30 s default on a production build.
    test.setTimeout(120_000);
    await signIn(page, 'kaprodi@lkps.local', /\/dashboard$/);

    const viewports = [
      { name: '1280px desktop', width: 1280, height: 800 },
      { name: '1024px compact', width: 1024, height: 768 },
      { name: '768px tablet', width: 768, height: 1024 },
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });

      for (const route of ['/dashboard', '/kriteria-1/pimpinan-unit', '/kriteria-1/pratinjau']) {
        await page.goto(route, { waitUntil: 'networkidle' });
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `Horizontal overflow on ${route} at ${vp.name}`).toBeLessThanOrEqual(2);
      }

      if (vp.width === 1280) {
        const asideWidth = await page.locator('aside').evaluate((el) => el.getBoundingClientRect().width);
        expect(asideWidth).toBeGreaterThanOrEqual(240);
      } else if (vp.width === 1024) {
        const asideWidth = await page.locator('aside').evaluate((el) => el.getBoundingClientRect().width);
        expect(asideWidth).toBeLessThanOrEqual(72);
      } else if (vp.width === 768) {
        // Sidebar starts hidden in overlay mode; toggle opens it; Escape closes it
        await expect(page.locator('aside')).toHaveCount(0);
        await page.getByRole('button', { name: 'Buka/tutup sidebar' }).click();
        await expect(page.locator('aside')).toHaveCount(1);
        await page.keyboard.press('Escape');
        await expect(page.locator('aside')).toHaveCount(0);

        // Work-screen sheet opens full-width at 768 px
        await page.goto('/kriteria-1/pimpinan-unit');
        await page.getByRole('button', { name: 'Tambah' }).click();
        const sheetWidth = await page.getByRole('dialog').evaluate((el) => el.getBoundingClientRect().width);
        expect(sheetWidth).toBeGreaterThanOrEqual(750);
        await page.keyboard.press('Escape');
      }
    }
  });
});
