import { test, expect, request as playwrightRequest, type Page } from '@playwright/test';
import { prepareJourneyDatabase } from '../../helpers/prepare-journey-database';

/**
 * Journey 07 asserts the three-tier access model of PRD §5 D-21, page by page and route by route:
 * input (all five roles), verify (Kaprodi), admin (Admin Sistem), with reference lists and the
 * audit log held by Kaprodi and Admin Sistem together.
 */
const PASSWORD = 'Lkps#2026demo';

const ACCOUNTS = {
  admin_sistem: 'admin.sistem@lkps.local',
  kaprodi: 'kaprodi@lkps.local',
  admin_prodi: 'admin.prodi@lkps.local',
  dtpr: 'dtpr1@lkps.local',
  dosen: 'dosen1@lkps.local',
} as const;

type RoleKey = keyof typeof ACCOUNTS;

const ROLES = Object.keys(ACCOUNTS) as RoleKey[];

/** Reachable by every role: the universal input/report tier. */
const UNIVERSAL_PAGES: { path: string; heading: string }[] = [
  { path: '/dashboard', heading: 'Dashboard' },
  { path: '/identitas/pengusul', heading: 'Identitas Pengusul' },
  { path: '/identitas/tim-penyusun', heading: 'Identitas Tim Penyusun' },
  { path: '/kriteria-1/ewmp', heading: 'Rata-rata Beban DTPR per semester (EWMP) pada TS' },
  { path: '/kriteria-3/penelitian', heading: 'Penelitian DTPR, Hibah dan Pembiayaan Penelitian' },
  { path: '/kriteria-3/pratinjau', heading: 'Pratinjau Tabel Resmi — 3. Relevansi Penelitian' },
  { path: '/master/dosen', heading: 'Dosen' },
  { path: '/bukti', heading: 'Pustaka Bukti' },
  { path: '/ekspor', heading: 'Pratinjau & Ekspor LKPS' },
  { path: '/periode', heading: 'Periode' },
];

/** Each restricted page with the roles allowed to open it; every other role is redirected. */
const RESTRICTED_PAGES: { path: string; heading: string; allowed: RoleKey[] }[] = [
  { path: '/verifikasi', heading: 'Verifikasi', allowed: ['kaprodi'] },
  { path: '/pengaturan/validasi', heading: 'Validasi', allowed: ['kaprodi'] },
  { path: '/admin/pengguna', heading: 'Pengguna', allowed: ['admin_sistem'] },
  { path: '/admin/referensi', heading: 'Referensi', allowed: ['admin_sistem', 'kaprodi'] },
  { path: '/admin/audit', heading: 'Audit', allowed: ['admin_sistem', 'kaprodi'] },
];

async function signIn(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Kata Sandi', { exact: true }).fill(PASSWORD);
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

test('Journey 07: every role reaches the universal screens', async ({ browser }) => {
  test.setTimeout(180_000);

  for (const role of ROLES) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await signIn(page, ACCOUNTS[role]);

      for (const { path, heading } of UNIVERSAL_PAGES) {
        await page.goto(path);
        await expect(page, `${role} should reach ${path}`).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`));
        await expect(page.getByRole('heading', { name: heading }).first(), `${role} on ${path}`).toBeVisible();
      }
    } finally {
      await context.close();
    }
  }
});

test('Journey 07: verification, settings and user administration stay with their own tier', async ({ browser }) => {
  test.setTimeout(180_000);

  for (const role of ROLES) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await signIn(page, ACCOUNTS[role]);

      for (const { path, heading, allowed } of RESTRICTED_PAGES) {
        await page.goto(path);

        if (allowed.includes(role)) {
          await expect(page, `${role} should reach ${path}`).toHaveURL(new RegExp(`${path.replace(/\//g, '\\/')}$`));
          await expect(page.getByRole('heading', { name: heading }).first(), `${role} on ${path}`).toBeVisible();
        } else {
          await expect(page, `${role} should be refused ${path}`).toHaveURL(/\/forbidden$/);
          await expect(page.getByText('Anda tidak memiliki akses ke halaman ini.')).toBeVisible();
        }
      }
    } finally {
      await context.close();
    }
  }
});

test('Journey 07: the sidebar offers exactly what each role may open', async ({ browser }) => {
  test.setTimeout(120_000);

  const expectedExtras: Record<RoleKey, string[]> = {
    admin_sistem: ['Pengguna', 'Referensi', 'Audit'],
    kaprodi: ['Verifikasi', 'Validasi', 'Referensi', 'Audit'],
    admin_prodi: [],
    dtpr: [],
    dosen: [],
  };

  for (const role of ROLES) {
    const context = await browser.newContext();
    try {
      const page = await context.newPage();
      await signIn(page, ACCOUNTS[role]);
      await page.goto('/dashboard');

      const sidebar = page.getByRole('navigation');
      // Universal items every role must see.
      for (const label of ['Dashboard', 'Identitas Pengusul', 'Dosen', 'Pustaka Bukti', 'Pratinjau & Ekspor', 'Periode']) {
        await expect(sidebar.getByRole('link', { name: label, exact: true }), `${role} sidebar: ${label}`).toBeVisible();
      }

      for (const label of ['Verifikasi', 'Validasi', 'Pengguna', 'Referensi', 'Audit']) {
        // Anchored, not exact: the Verifikasi item appends its pending count to its own text, so
        // a Kaprodi with entries waiting sees an accessible name of "Verifikasi 3".
        const link = sidebar.getByRole('link', { name: new RegExp(`^${label}\\b`) });
        if (expectedExtras[role].includes(label)) {
          await expect(link, `${role} sidebar should offer ${label}`).toBeVisible();
        } else {
          await expect(link, `${role} sidebar should hide ${label}`).toHaveCount(0);
        }
      }
    } finally {
      await context.close();
    }
  }
});

test('Journey 07: API routes refuse an unauthenticated caller and a cross-origin write', async ({ browser, baseURL }) => {
  test.setTimeout(120_000);

  // 1. No session at all: every data route answers 401, never a body.
  const anonymous = await playwrightRequest.newContext({ baseURL });
  try {
    for (const path of ['/api/export/lengkap', '/api/export/kriteria/3', '/api/export/tabel/3.A.2', '/api/import/dosen/template']) {
      const response = await anonymous.get(path);
      expect(response.status(), `anonymous GET ${path}`).toBe(401);
      expect(await response.json()).toMatchObject({ code: 'UNAUTHENTICATED' });
    }
  } finally {
    await anonymous.dispose();
  }

  // 2. A Dosen — the lowest tier — may now use every export route (PRD §5 D-21).
  const context = await browser.newContext();
  try {
    const page = await context.newPage();
    await signIn(page, ACCOUNTS.dosen);

    for (const path of ['/api/export/lengkap', '/api/export/kriteria/3', '/api/import/dosen/template']) {
      const response = await page.request.get(path);
      expect(response.status(), `dosen GET ${path}`).toBe(200);
    }

    // 3. A state-changing route refuses a cross-origin caller even with a valid session
    // (TRD §20.3 CSRF control), before any permission check.
    const crossOrigin = await page.request.post('/api/import/dosen/preview', {
      headers: { origin: 'https://evil.example' },
      multipart: { file: { name: 'dosen.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from('not-a-real-workbook') } },
    });
    expect(crossOrigin.status()).toBe(403);
    expect(await crossOrigin.json()).toMatchObject({ code: 'FORBIDDEN' });
  } finally {
    await context.close();
  }
});
