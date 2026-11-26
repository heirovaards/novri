import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { spmiUnitTable } from '../../../db/tables/spmi-unit.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { createUnitSpmiAction } = await import('./create-unit-spmi.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

/** Every field PRD §8.10 marks required on "Ajukan", for an ordinary (not "Lainnya") row. */
function completeUnit(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    level: 'PS',
    nama: 'Satuan Penjaminan Mutu Internal Program Studi',
    jumlahAuditor: 3,
    certified: 2,
    nonCertified: 1,
    frekuensiPerTahun: 2,
    ...overrides,
  };
}

/** Dokumen SPMI and Laporan Audit are unconditionally required (PRD §8.10); Bukti Certified
 * Auditor is covered by its own tests below. */
async function requiredEvidence(): Promise<Record<string, unknown>> {
  return { dokumenSpmiFileIds: [await uploadFile('dokumen-spmi.pdf')], laporanAuditFileIds: [await uploadFile('laporan-audit.pdf')] };
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: `${name}-${Math.random()}`, uploadedBy: 'kaprodi-spmi-c' })
    .returning({ id: fileTable.id });
  return file!.id;
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  // Not the earliest year: `assertPeriodOpen` needs TS-1, TS-2 and TS-3 behind the anchor (2025+).
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-spmi-c', email: 'kaprodi-spmi-c@test.local', name: 'Kaprodi SPMI C' });
  await createTestUserRow({ id: 'adminprodi-spmi-c', email: 'adminprodi-spmi-c@test.local', name: 'Admin Prodi SPMI C' });
  await createTestUserRow({ id: 'dtpr-spmi-c', email: 'dtpr-spmi-c@test.local', name: 'DTPR SPMI C' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-spmi-c' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-spmi-c', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('createUnitSpmiAction', () => {
  it('creates a draft from Unit SPMI alone', async () => {
    const result = await createUnitSpmiAction({ intent: 'draft', level: 'PT' });

    expect(result).toMatchObject({ ok: true, data: { status: 'draft', rowVersion: 1 } });
    const [row] = await db.select().from(spmiUnitTable);
    expect(row).toMatchObject({ periodId, prodiId, level: 'PT', nama: null });
  });

  it('submits a complete row', async () => {
    const result = await createUnitSpmiAction({ intent: 'submit', ...completeUnit(), ...(await requiredEvidence()), buktiCertifiedFileIds: [await uploadFile('bukti-certified.pdf')] });
    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('V-08: refuses certified + non certified not equal to jumlah auditor', async () => {
    const result = await createUnitSpmiAction({ intent: 'submit', ...completeUnit({ jumlahAuditor: 5, certified: 2, nonCertified: 1 }) });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-08', severity: 'error', field: 'certified', message: 'Jumlah certified + non-certified (3) harus sama dengan jumlah auditor (5).' });
    expect(await db.select().from(spmiUnitTable)).toHaveLength(0);
  });

  it('V-08: accepts certified + non certified equal to jumlah auditor', async () => {
    const result = await createUnitSpmiAction({
      intent: 'submit',
      ...completeUnit({ jumlahAuditor: 4, certified: 3, nonCertified: 1 }),
      ...(await requiredEvidence()),
      buktiCertifiedFileIds: [await uploadFile('bukti-certified.pdf')],
    });
    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('Bukti Certified Auditor is optional when Certified is 0', async () => {
    const result = await createUnitSpmiAction({
      intent: 'submit',
      ...completeUnit({ jumlahAuditor: 1, certified: 0, nonCertified: 1 }),
      dokumenSpmiFileIds: [await uploadFile('dokumen-spmi.pdf')],
      laporanAuditFileIds: [await uploadFile('laporan-audit.pdf')],
    });

    expect(result).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('Bukti Certified Auditor is required (V-02) once Certified is above 0', async () => {
    const result = await createUnitSpmiAction({
      intent: 'submit',
      ...completeUnit({ jumlahAuditor: 3, certified: 2, nonCertified: 1 }),
      dokumenSpmiFileIds: [await uploadFile('dokumen-spmi.pdf')],
      laporanAuditFileIds: [await uploadFile('laporan-audit.pdf')],
    });

    expect(result).toMatchObject({ ok: false, code: 'VALIDATION_FAILED' });
    if (result.ok) return;
    expect(result.violations).toContainEqual({ ruleId: 'V-02', severity: 'error', field: 'bukti_certified', message: 'Bukti Certified Auditor wajib diunggah sebelum diajukan.' });
  });

  it('links each of the three evidence slots to the row it saves', async () => {
    const dokumenId = await uploadFile('dokumen-spmi.pdf');
    const buktiId = await uploadFile('bukti-certified.pdf');
    const laporanId = await uploadFile('laporan-audit.pdf');

    const result = await createUnitSpmiAction({
      intent: 'submit',
      ...completeUnit(),
      dokumenSpmiFileIds: [dokumenId],
      buktiCertifiedFileIds: [buktiId],
      laporanAuditFileIds: [laporanId],
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    const links = await db.select().from(evidenceLinkTable).where(eq(evidenceLinkTable.entityId, result.data.id));
    expect(links.map((link) => ({ slot: link.slot, fileId: link.fileId }))).toEqual(
      expect.arrayContaining([
        { slot: 'dokumen_spmi', fileId: dokumenId },
        { slot: 'bukti_certified', fileId: buktiId },
        { slot: 'laporan_audit', fileId: laporanId },
      ]),
    );
  });

  it('refuses a DTPR (spmi_unit is owner Prodi) and an absent session', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-spmi-c', ['dtpr']));
    expect(await createUnitSpmiAction({ intent: 'draft', level: 'PT' })).toMatchObject({ ok: false, code: 'FORBIDDEN' });

    getSessionUser.mockResolvedValue(null);
    expect(await createUnitSpmiAction({ intent: 'draft', level: 'PT' })).toMatchObject({ ok: false, code: 'UNAUTHENTICATED' });
  });

  it('refuses a locked period and a missing one', async () => {
    await db.update(lkpsPeriodTable).set({ status: 'locked', lockedAt: new Date() }).where(eq(lkpsPeriodTable.id, periodId));
    expect(await createUnitSpmiAction({ intent: 'draft', level: 'PT' })).toMatchObject({ ok: false, code: 'PERIOD_LOCKED' });

    await clearEntryTables();
    expect(await createUnitSpmiAction({ intent: 'draft', level: 'PT' })).toMatchObject({ ok: false, code: 'NO_ACTIVE_PERIOD' });
  });
});
