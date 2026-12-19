import { readdirSync } from 'node:fs';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ActionResult } from '@shared/types/action-result.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { importJobTable } from '../../../db/tables/import-job.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const db = getTestDb();

const FEATURES_ROOT = path.resolve(process.cwd(), 'src/backend/features');

function walkActionFiles(dir: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...walkActionFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.action.ts') && !entry.name.endsWith('.test.ts')) {
      found.push(path.relative(FEATURES_ROOT, full).replace(/\\/g, '/'));
    }
  }
  return found.sort();
}

/**
 * Every action under `src/backend/features/<feature>/actions/*.action.ts` that is deliberately
 * exempt from `PERIOD_LOCKED`, with its PRD/TRD justification (Phase 17 step 4).
 */
const ALLOWED_NON_LOCKED_ACTIONS: Record<string, string> = {
  // Admin: user & reference-list management (FR-02, FR-06; period-independent).
  'admin/actions/create-ref-option.action.ts': 'Admin reference-list management (FR-06, period-independent)',
  'admin/actions/create-user.action.ts': 'Admin user management (FR-02, period-independent)',
  'admin/actions/reorder-ref-options.action.ts': 'Admin reference-list ordering (FR-06, period-independent)',
  'admin/actions/reset-user-password.action.ts': 'Admin password reset (FR-02, period-independent)',
  'admin/actions/set-ref-option-active.action.ts': 'Admin reference-list activation (FR-06, period-independent)',
  'admin/actions/set-user-active.action.ts': 'Admin user activation (FR-02, period-independent)',
  'admin/actions/update-ref-option.action.ts': 'Admin reference-list update (FR-06, period-independent)',
  'admin/actions/update-user.action.ts': 'Admin user update (FR-02, period-independent)',

  // Auth: session and password flows must remain usable while locked.
  'auth/actions/change-password.action.ts': 'Authentication flow (period-independent)',
  'auth/actions/sign-in.action.ts': 'Authentication flow (period-independent)',
  'auth/actions/sign-out.action.ts': 'Authentication flow (period-independent)',

  // Evidence library: unlinked files are period-independent (FR-10, FR-15 AC4).
  'evidence/actions/delete-unlinked-file.action.ts': 'Evidence library cleanup for unlinked files (FR-10, FR-15 AC4)',

  // Master data & Excel import: FR-15 AC4 explicitly keeps master data editable while locked.
  'import/actions/commit-dosen-import.action.ts': 'Master-data Excel import (FR-05, FR-15 AC4)',
  'import/actions/commit-mahasiswa-import.action.ts': 'Master-data Excel import (FR-05, FR-15 AC4)',
  'master/actions/archive-master-record.action.ts': 'Master-data archive (FR-04, FR-15 AC4)',
  'master/actions/create-cpl.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-cpmk.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-dosen.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-mahasiswa.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-mata-kuliah.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-mitra.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/create-profil-lulusan.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-cpl.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-cpmk.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-dosen.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-mahasiswa.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-mata-kuliah.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-mitra.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',
  'master/actions/update-profil-lulusan.action.ts': 'Master-data CRUD (FR-04, FR-15 AC4)',

  // Period lifecycle transitions that MUST execute when no open period exists.
  'period/actions/create-period.action.ts': 'Creates a new period only when no period is open (FR-03 AC2)',
  'period/actions/reopen-period.action.ts': 'Reopens a locked period (FR-15 AC5)',

  // Notifications: delivery settings, user preferences, and push subscriptions (FR-17.3, period-independent).
  'notifications/actions/delete-push-subscription.action.ts': 'User push subscription management (FR-17.3, period-independent)',
  'notifications/actions/save-push-subscription.action.ts': 'User push subscription management (FR-17.3, period-independent)',
  'notifications/actions/update-my-notification-preferences.action.ts': 'Per-user notification preferences (FR-17.3, period-independent)',
  'notifications/actions/update-notification-settings.action.ts': 'Prodi notification delivery settings (FR-17.3, period-independent)',

  // Settings: validation thresholds & scoring weights are prodi settings, not period entries (FR-06, D-20).
  'settings/actions/update-scoring-weights.action.ts': 'Prodi accreditation scoring weights (D-20, period-independent)',
  'settings/actions/update-validation-settings.action.ts': 'Prodi validation settings (FR-06, period-independent)',

  // Read-only form prefill helpers (write nothing).
  'kriteria-1/actions/get-dosen-prefill.action.ts': 'Read-only Dosen prefill lookup for form picker',
  'kriteria-1/actions/get-suggested-sks-manajemen.action.ts': 'Read-only EWMP SKS suggestion lookup',
};

type PayloadCtx = { periodId: string; yearId: string; uuid: string; lkpsImportJobId: string };

/**
 * Valid schema-passing payloads for every LKPS write/period-gated action, so each action clears
 * Zod validation and hits `assertPeriodOpen` -> `PERIOD_LOCKED`.
 */
const LKPS_LOCKED_ACTION_PAYLOADS: Record<string, (ctx: PayloadCtx) => unknown> = {
  // Generic LKPS table import (period-gated for Identitas & LKPS tables; Master Data stays editable)
  'import/actions/commit-table-import.action.ts': ({ lkpsImportJobId }) => ({ jobId: lkpsImportJobId, updateExisting: false }),

  // Identitas
  'identitas/actions/save-identitas-pengusul.action.ts': () => ({ intent: 'draft', perguruanTinggi: 'Universitas Uji' }),
  'identitas/actions/create-program-studi-upps.action.ts': () => ({ intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi' }),
  'identitas/actions/update-program-studi-upps.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi' }),
  'identitas/actions/create-tim-penyusun.action.ts': () => ({ intent: 'draft', nama: 'Penyusun Uji' }),
  'identitas/actions/update-tim-penyusun.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', nama: 'Penyusun Uji' }),

  // Kriteria 1
  'kriteria-1/actions/create-pimpinan-unit.action.ts': () => ({ intent: 'draft', unitKerja: 'Unit Uji' }),
  'kriteria-1/actions/update-pimpinan-unit.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', unitKerja: 'Unit Uji' }),
  'kriteria-1/actions/create-sumber-dana.action.ts': () => ({ intent: 'draft', labelCustom: 'Sumber Uji' }),
  'kriteria-1/actions/update-sumber-dana.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', labelCustom: 'Sumber Uji' }),
  'kriteria-1/actions/create-penggunaan-dana.action.ts': () => ({ intent: 'draft', labelCustom: 'Penggunaan Uji' }),
  'kriteria-1/actions/update-penggunaan-dana.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', labelCustom: 'Penggunaan Uji' }),
  'kriteria-1/actions/create-ewmp.action.ts': ({ uuid }) => ({ intent: 'draft', dosenId: uuid }),
  'kriteria-1/actions/update-ewmp.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', dosenId: uuid }),
  'kriteria-1/actions/create-kualifikasi-tendik.action.ts': ({ uuid }) => ({ intent: 'draft', jenisId: uuid }),
  'kriteria-1/actions/update-kualifikasi-tendik.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', jenisId: uuid }),
  'kriteria-1/actions/create-unit-spmi.action.ts': () => ({ intent: 'draft', level: 'PS' }),
  'kriteria-1/actions/update-unit-spmi.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', level: 'PS' }),

  // Kriteria 2
  'kriteria-2/actions/save-data-mahasiswa.action.ts': ({ yearId }) => ({ intent: 'draft', academicYearId: yearId }),
  'kriteria-2/actions/create-asal-mahasiswa.action.ts': () => ({ intent: 'draft', kategori: 'kota_sama' }),
  'kriteria-2/actions/update-asal-mahasiswa.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', kategori: 'kota_sama' }),
  'kriteria-2/actions/save-kondisi-mahasiswa.action.ts': ({ yearId }) => ({ intent: 'draft', cohortYearId: yearId }),
  'kriteria-2/actions/toggle-mk-profil-lulusan.action.ts': ({ uuid }) => ({ mataKuliahId: uuid, profilLulusanId: uuid, mapped: true }),
  'kriteria-2/actions/toggle-cpl-profil-lulusan.action.ts': ({ uuid }) => ({ cplId: uuid, profilLulusanId: uuid, checked: true }),
  'kriteria-2/actions/set-cpmk-mata-kuliah.action.ts': ({ uuid }) => ({ cpmkId: uuid, mataKuliahIds: [uuid] }),
  'kriteria-2/actions/submit-kurikulum-pemetaan.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1 }),
  'kriteria-2/actions/save-data-lulusan.action.ts': ({ yearId }) => ({ intent: 'draft', academicYearId: yearId }),
  'kriteria-2/actions/save-kepuasan-pengguna.action.ts': () => ({ intent: 'draft' }),
  'kriteria-2/actions/create-fleksibilitas-pembelajaran.action.ts': () => ({ intent: 'draft', labelCustom: 'Magang Uji' }),
  'kriteria-2/actions/update-fleksibilitas-pembelajaran.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', labelCustom: 'Magang Uji' }),
  'kriteria-2/actions/create-rekognisi-lulusan.action.ts': () => ({ intent: 'draft', sumberCustom: 'Industri Uji', jenisPengakuan: 'Sertifikasi' }),
  'kriteria-2/actions/update-rekognisi-lulusan.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', sumberCustom: 'Industri Uji', jenisPengakuan: 'Sertifikasi' }),

  // Kriteria 3
  'kriteria-3/actions/create-penelitian.action.ts': ({ uuid }) => ({ intent: 'draft', judul: 'Penelitian Uji', ketuaDosenId: uuid }),
  'kriteria-3/actions/update-penelitian.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'Penelitian Uji', ketuaDosenId: uuid }),
  'kriteria-3/actions/create-pengembangan-dtpr.action.ts': ({ uuid, yearId }) => ({ intent: 'draft', dosenId: uuid, academicYearId: yearId }),
  'kriteria-3/actions/update-pengembangan-dtpr.action.ts': ({ uuid, yearId }) => ({ id: uuid, rowVersion: 1, intent: 'draft', dosenId: uuid, academicYearId: yearId }),
  'kriteria-3/actions/create-kerjasama-penelitian.action.ts': ({ uuid }) => ({ intent: 'draft', judul: 'Kerjasama Uji', mitraId: uuid }),
  'kriteria-3/actions/update-kerjasama-penelitian.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'Kerjasama Uji', mitraId: uuid }),
  'kriteria-3/actions/create-publikasi.action.ts': ({ uuid, yearId }) => ({ intent: 'draft', dosenId: uuid, judul: 'Publikasi Uji', academicYearId: yearId }),
  'kriteria-3/actions/update-publikasi.action.ts': ({ uuid, yearId }) => ({ id: uuid, rowVersion: 1, intent: 'draft', dosenId: uuid, judul: 'Publikasi Uji', academicYearId: yearId }),
  'kriteria-3/actions/create-hki-penelitian.action.ts': ({ uuid, yearId }) => ({ intent: 'draft', judul: 'HKI Uji', dosenId: uuid, academicYearId: yearId }),
  'kriteria-3/actions/update-hki-penelitian.action.ts': ({ uuid, yearId }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'HKI Uji', dosenId: uuid, academicYearId: yearId }),

  // Kriteria 4
  'kriteria-4/actions/create-pkm.action.ts': ({ uuid }) => ({ intent: 'draft', judul: 'PkM Uji', ketuaDosenId: uuid }),
  'kriteria-4/actions/update-pkm.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'PkM Uji', ketuaDosenId: uuid }),
  'kriteria-4/actions/create-kerjasama-pkm.action.ts': ({ uuid }) => ({ intent: 'draft', judul: 'Kerjasama PkM Uji', mitraId: uuid }),
  'kriteria-4/actions/update-kerjasama-pkm.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'Kerjasama PkM Uji', mitraId: uuid }),
  'kriteria-4/actions/create-diseminasi-pkm.action.ts': ({ uuid, yearId }) => ({ intent: 'draft', tridharmaId: uuid, academicYearId: yearId }),
  'kriteria-4/actions/update-diseminasi-pkm.action.ts': ({ uuid, yearId }) => ({ id: uuid, rowVersion: 1, intent: 'draft', tridharmaId: uuid, academicYearId: yearId }),
  'kriteria-4/actions/create-hki-pkm.action.ts': ({ uuid, yearId }) => ({ intent: 'draft', judul: 'HKI PkM Uji', dosenId: uuid, academicYearId: yearId }),
  'kriteria-4/actions/update-hki-pkm.action.ts': ({ uuid, yearId }) => ({ id: uuid, rowVersion: 1, intent: 'draft', judul: 'HKI PkM Uji', dosenId: uuid, academicYearId: yearId }),

  // Kriteria 5 & Prasarana (3.A.1, 4.A.1, 5.2)
  'kriteria-5/actions/create-tata-kelola.action.ts': () => ({ intent: 'draft', jenisCustom: 'Sistem Uji' }),
  'kriteria-5/actions/update-tata-kelola.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', jenisCustom: 'Sistem Uji' }),
  'prasarana/actions/create-prasarana.action.ts': () => ({ intent: 'draft', nama: 'Lab Uji' }),
  'prasarana/actions/update-prasarana.action.ts': ({ uuid }) => ({ id: uuid, rowVersion: 1, intent: 'draft', nama: 'Lab Uji' }),

  // Kriteria 6
  'kriteria-6/actions/save-visi-misi.action.ts': () => ({ intent: 'draft' }),

  // Period-scoped writes
  'period/actions/save-period-attachment.action.ts': ({ uuid }) => ({ kind: 'org_chart', fileId: uuid }),
  'period/actions/remove-period-attachment.action.ts': () => ({ kind: 'org_chart' }),
  'period/actions/set-table-nihil.action.ts': () => ({ tableCode: '1.A.1', isNihil: true }),
  'period/actions/submit-period.action.ts': ({ periodId }) => ({ periodId, acknowledgeGaps: true }),

  // Verification & workflow actions
  'verification/actions/check-table-entries.action.ts': () => ({ tableCode: '1.A.1' }),
  'verification/actions/delete-entry.action.ts': ({ uuid }) => ({ entityType: 'pimpinan_unit', id: uuid, rowVersion: 1 }),
  'verification/actions/return-entry.action.ts': ({ uuid }) => ({ entityType: 'pimpinan_unit', id: uuid, rowVersion: 1, note: 'Catatan pengembalian minimal sepuluh karakter.' }),
  'verification/actions/submit-entry.action.ts': ({ uuid }) => ({ entityType: 'pimpinan_unit', id: uuid, rowVersion: 1 }),
  'verification/actions/verify-entries.action.ts': ({ uuid }) => ({ entries: [{ entityType: 'pimpinan_unit', id: uuid, rowVersion: 1 }] }),
};

describe('all-actions period lock enforcement', () => {
  let prodiId: string;
  let tsYearId: string;
  let kaprodiId: string;
  let lockedPeriodId: string;
  let lkpsImportJobId: string;

  beforeAll(async () => {
    await seedOrganisation(db);
    await seedAcademicYears(db);

    const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).where(eq(prodiTable.kode, 'SI')).limit(1);
    prodiId = prodi!.id;
    const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
    tsYearId = year!.id;
    kaprodiId = await createTestUserRow({ name: 'Kaprodi Lock Audit' });
  });

  beforeEach(async () => {
    await clearEntryTables();
    await db.delete(importJobTable).where(eq(importJobTable.prodiId, prodiId));
    const [locked] = await db
      .insert(lkpsPeriodTable)
      .values({ prodiId, tsYearId, status: 'locked', createdBy: kaprodiId, lockedBy: kaprodiId, lockedAt: new Date() })
      .returning();
    lockedPeriodId = locked!.id;

    const [job] = await db
      .insert(importJobTable)
      .values({
        prodiId,
        entity: '1a2',
        payload: { headers: [], rows: [] },
        createdBy: kaprodiId,
        expiresAt: new Date(Date.now() + 30 * 60 * 1000),
      })
      .returning({ id: importJobTable.id });
    lkpsImportJobId = job!.id;

    const actor: SessionUser = {
      id: kaprodiId,
      name: 'Kaprodi Lock Audit',
      email: `${kaprodiId}@test.local`,
      roles: ['kaprodi'],
      prodiId,
      dosenId: null,
      mustChangePassword: false,
    };
    getSessionUser.mockResolvedValue(actor);
  });

  afterAll(async () => {
    await clearEntryTables();
    await db.delete(importJobTable).where(eq(importJobTable.prodiId, prodiId));
  });

  it('classifies every *.action.ts file under src/backend/features without omissions or stale entries', () => {
    const discovered = walkActionFiles(FEATURES_ROOT);
    const allowList = Object.keys(ALLOWED_NON_LOCKED_ACTIONS);
    const lockedList = Object.keys(LKPS_LOCKED_ACTION_PAYLOADS);

    const overlap = allowList.filter((file) => file in LKPS_LOCKED_ACTION_PAYLOADS);
    expect(overlap).toEqual([]);

    const classified = new Set([...allowList, ...lockedList]);
    const unclassified = discovered.filter((file) => !classified.has(file));
    const stale = [...classified].filter((file) => !discovered.includes(file));

    expect(unclassified).toEqual([]);
    expect(stale).toEqual([]);
  });

  it('returns PERIOD_LOCKED for every LKPS write action when the active period is locked', async () => {
    const ctx: PayloadCtx = { periodId: lockedPeriodId, yearId: tsYearId, uuid: crypto.randomUUID(), lkpsImportJobId };
    const failures: { action: string; result: unknown }[] = [];

    for (const [relPath, buildPayload] of Object.entries(LKPS_LOCKED_ACTION_PAYLOADS)) {
      const mod = (await import(path.join(FEATURES_ROOT, relPath))) as Record<string, unknown>;
      const exportedFns = Object.values(mod).filter((val): val is (input: unknown) => Promise<ActionResult<unknown>> => typeof val === 'function');
      expect(exportedFns, `${relPath} must export one action function`).toHaveLength(1);

      const result = await exportedFns[0]!(buildPayload(ctx));
      if (result.ok !== false || result.code !== 'PERIOD_LOCKED') {
        failures.push({ action: relPath, result });
      }
    }

    expect(failures).toEqual([]);
  });
});
