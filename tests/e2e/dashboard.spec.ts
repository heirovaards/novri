import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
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

/** A real PDF whose bytes are unique per run, so de-duplication cannot reuse an earlier file. */
function writeUniquePdf(marker: string): string {
  const body = ['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj', `% ${marker}`, 'trailer<</Root 1 0 R>>', '%%EOF', ''].join('\n');

  const dir = mkdtempSync(path.join(tmpdir(), 'lkps-dashboard-'));
  const filePath = path.join(dir, `${marker}.pdf`);
  writeFileSync(filePath, body, 'utf8');
  return filePath;
}

async function uploadEvidence(page: Page, marker: string) {
  await page.getByLabel('Link Bukti: pilih file').setInputFiles(writeUniquePdf(marker));
  await expect(page.getByRole('link', { name: `${marker}.pdf` })).toBeVisible();
}

test('Kaprodi sees Tabel Lengkap x/31 on the dashboard and opens the verification queue from the Menunggu Verifikasi KPI', async ({ page }) => {
  await signIn(page, KAPRODI.email, KAPRODI.password);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await expect(page.getByText(/^\d+ \/ 31$/)).toBeVisible();

  // Menunggu Verifikasi always links to /verifikasi (PRD FR-14.1), empty queue or not.
  await page.getByText('Menunggu Verifikasi').click();
  await expect(page).toHaveURL(/\/verifikasi$/);
  await expect(page.getByRole('heading', { name: 'Verifikasi' })).toBeVisible();
});

// The seed's own "Penelitian 5" (`PENELITIAN_SEED[4]`, `ketuaIndex: 1`) is dtpr1's own returned
// Tridharma row (`[Nama Dosen 2]`, the same Dosen the EWMP and Kriteria 3 e2e specs use) — no new
// seed data needed, confirming item 4's own check that the existing seed already drives a
// non-trivial dashboard (3 submitted, 2 returned entries project-wide per `seed-demo-data.ts`).
test('DTPR sees a returned entry in Tugas Saya, opens it from there, and the bell count drops after resubmission', async ({ page }) => {
  await signIn(page, DTPR1.email, DTPR1.password);
  await page.goto('/dashboard');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await expect(page.getByRole('heading', { name: 'Tugas Saya' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Dikembalikan' })).toBeVisible();
  // The same row also lacks evidence, so it appears a second time under "Belum ada bukti" — both
  // point at the same entry, so either is fine to open.
  const taskRow = page.locator('.justify-between').filter({ hasText: '[Judul Penelitian 5] · Ketua: [Nama Dosen 2]' }).first();
  await expect(taskRow).toBeVisible();

  // The bell shows this DTPR's own single returned row before resubmission. The label is
  // `Notifikasi: 1`, not `Notifikasi (1)`: axe strips parentheticals from an accessible name
  // before comparing it with the visible badge text (see `notification-bell.component.tsx`).
  await expect(page.getByRole('link', { name: 'Notifikasi: 1' })).toBeVisible();

  await taskRow.getByRole('link', { name: 'Buka' }).click();
  await expect(page).toHaveURL(/\/kriteria-3\/penelitian\?entri=/);
  // This seeded row's `returnedBy`/`returnedAt` were never set (a pre-existing seed gap shared by
  // every `status: 'returned'` seed row in this project, not something this phase introduced), so
  // `ReturnNoteAlert`'s own three-way guard keeps it hidden here — asserting the dialog opened on
  // the right record via its pre-filled Judul field instead.
  await expect(page.getByRole('textbox', { name: 'Judul Penelitian *' })).toHaveValue('[Judul Penelitian 5]');

  await uploadEvidence(page, `penelitian5-${Date.now()}`);
  await page.getByRole('button', { name: 'Ajukan', exact: true }).click();
  await expect(page.getByText('Diajukan ke Kaprodi.')).toBeVisible();

  await page.goto('/dashboard');
  await expect(page.getByText('[Judul Penelitian 5] · Ketua: [Nama Dosen 2]')).not.toBeVisible();
  // At zero the count leaves the label entirely, so the name is the bare word.
  await expect(page.getByRole('link', { name: 'Notifikasi', exact: true })).toBeVisible();
});
