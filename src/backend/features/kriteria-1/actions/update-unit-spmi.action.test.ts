import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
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

const { updateUnitSpmiAction } = await import('./update-unit-spmi.action');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertUnit(values: Partial<typeof spmiUnitTable.$inferInsert> = {}): Promise<string> {
  const [row] = await db
    .insert(spmiUnitTable)
    .values({ prodiId, periodId, level: 'PS', nama: 'SPMI Program Studi', status: 'draft', ...values })
    .returning({ id: spmiUnitTable.id });
  return row!.id;
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: `${name}-${Math.random()}`, uploadedBy: 'kaprodi-spmi-u' })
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
  const [tsYear] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = tsYear!.id;
  await createTestUserRow({ id: 'kaprodi-spmi-u', email: 'kaprodi-spmi-u@test.local', name: 'Kaprodi SPMI U' });
  await createTestUserRow({ id: 'adminprodi-spmi-u', email: 'adminprodi-spmi-u@test.local', name: 'Admin Prodi SPMI U' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-spmi-u' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('adminprodi-spmi-u', ['admin_prodi']));
});

afterAll(clearPeriodScopedRows);

describe('updateUnitSpmiAction', () => {
  it('rewrites the row and bumps its version', async () => {
    const id = await insertUnit();

    const result = await updateUnitSpmiAction({ intent: 'draft', id, rowVersion: 1, level: 'UPPS', nama: 'SPMI UPPS' });

    expect(result).toMatchObject({ ok: true, data: { id, rowVersion: 2 } });
    const [row] = await db.select().from(spmiUnitTable).where(eq(spmiUnitTable.id, id));
    expect(row).toMatchObject({ level: 'UPPS', nama: 'SPMI UPPS', rowVersion: 2 });
  });

  it('requires Unit SPMI (Lainnya) once Unit SPMI is switched to "Lainnya" on submit', async () => {
    const id = await insertUnit({ jumlahAuditor: 2, certified: 1, nonCertified: 1, frekuensiPerTahun: 1 });

    const withoutCustom = await updateUnitSpmiAction({ intent: 'submit', id, rowVersion: 1, level: 'Lainnya', nama: 'SPMI', jumlahAuditor: 2, certified: 1, nonCertified: 1, frekuensiPerTahun: 1 });
    expect(withoutCustom).toMatchObject({ ok: false, code: 'INVALID_INPUT' });

    const withCustom = await updateUnitSpmiAction({
      intent: 'submit',
      id,
      rowVersion: 1,
      level: 'Lainnya',
      levelCustom: 'Gugus Kendali Mutu Fakultas',
      nama: 'SPMI',
      jumlahAuditor: 2,
      certified: 1,
      nonCertified: 1,
      frekuensiPerTahun: 1,
      dokumenSpmiFileIds: [await uploadFile('dokumen-spmi.pdf')],
      buktiCertifiedFileIds: [await uploadFile('bukti-certified.pdf')],
      laporanAuditFileIds: [await uploadFile('laporan-audit.pdf')],
    });
    expect(withCustom).toMatchObject({ ok: true, data: { status: 'submitted' } });
  });

  it('resyncs a slot to a new file set, leaving the other slots alone', async () => {
    const dokumenId = await uploadFile('dokumen-spmi.pdf');
    const laporanId = await uploadFile('laporan-audit.pdf');
    const id = await insertUnit({ jumlahAuditor: 1, certified: 0, nonCertified: 1, frekuensiPerTahun: 1 });
    await db.insert(evidenceLinkTable).values([
      { fileId: dokumenId, entityType: 'spmi_unit', entityId: id, slot: 'dokumen_spmi', createdBy: 'kaprodi-spmi-u' },
      { fileId: laporanId, entityType: 'spmi_unit', entityId: id, slot: 'laporan_audit', createdBy: 'kaprodi-spmi-u' },
    ]);

    const replacementId = await uploadFile('dokumen-spmi-v2.pdf');
    const result = await updateUnitSpmiAction({
      intent: 'draft',
      id,
      rowVersion: 1,
      level: 'PS',
      dokumenSpmiFileIds: [replacementId],
      laporanAuditFileIds: [laporanId],
    });
    expect(result.ok).toBe(true);

    const links = await db.select().from(evidenceLinkTable).where(eq(evidenceLinkTable.entityId, id));
    expect(links.map((link) => ({ slot: link.slot, fileId: link.fileId }))).toEqual(
      expect.arrayContaining([
        { slot: 'dokumen_spmi', fileId: replacementId },
        { slot: 'laporan_audit', fileId: laporanId },
      ]),
    );
    expect(links.some((link) => link.fileId === dokumenId)).toBe(false);
  });

  it('refuses an update without an id or without a version', async () => {
    const id = await insertUnit();

    expect(await updateUnitSpmiAction({ intent: 'draft', level: 'PS' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
    expect(await updateUnitSpmiAction({ intent: 'draft', id, level: 'PS' })).toMatchObject({ ok: false, code: 'INVALID_INPUT' });
  });

  it('refuses a stale version and an unknown id', async () => {
    const id = await insertUnit();

    expect(await updateUnitSpmiAction({ intent: 'draft', id, rowVersion: 7, level: 'PS' })).toMatchObject({ ok: false, code: 'CONFLICT' });
    expect(await updateUnitSpmiAction({ intent: 'draft', id: randomUUID(), rowVersion: 1, level: 'PS' })).toMatchObject({ ok: false, code: 'NOT_FOUND' });
  });
});
