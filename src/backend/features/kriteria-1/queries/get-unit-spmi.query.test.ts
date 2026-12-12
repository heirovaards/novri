import { randomUUID } from 'node:crypto';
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

const { getUnitSpmiQuery } = await import('./get-unit-spmi.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let periodId: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function insertUnit(values: Partial<typeof spmiUnitTable.$inferInsert>): Promise<string> {
  const [row] = await db.insert(spmiUnitTable).values({ prodiId, periodId, level: 'PS', status: 'draft', ...values }).returning({ id: spmiUnitTable.id });
  return row!.id;
}

async function uploadFile(name: string): Promise<string> {
  const [file] = await db
    .insert(fileTable)
    .values({ prodiId, storageKey: `test/${name}`, originalName: name, mime: 'application/pdf', sizeBytes: 100, sha256: `${name}-${Math.random()}`, uploadedBy: 'kaprodi-spmi-gq' })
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
  await createTestUserRow({ id: 'kaprodi-spmi-gq', email: 'kaprodi-spmi-gq@test.local', name: 'Kaprodi SPMI GQ' });
  await createTestUserRow({ id: 'dosen-spmi-gq', email: 'dosen-spmi-gq@test.local', name: 'Dosen SPMI GQ' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  const [period] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-spmi-gq' }).returning({ id: lkpsPeriodTable.id });
  periodId = period!.id;

  getSessionUser.mockResolvedValue(actor('kaprodi-spmi-gq', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('getUnitSpmiQuery', () => {
  it('returns the row and resolves each evidence slot separately', async () => {
    const id = await insertUnit({ level: 'PT', nama: 'SPMI Universitas', jumlahAuditor: 2, certified: 1, nonCertified: 1, frekuensiPerTahun: 2, returnNote: 'Lengkapi laporan.' });
    const dokumenId = await uploadFile('dokumen-spmi.pdf');
    const buktiId = await uploadFile('bukti-certified.pdf');
    await db.insert(evidenceLinkTable).values([
      { fileId: dokumenId, entityType: 'spmi_unit', entityId: id, slot: 'dokumen_spmi', createdBy: 'kaprodi-spmi-gq' },
      { fileId: buktiId, entityType: 'spmi_unit', entityId: id, slot: 'bukti_certified', createdBy: 'kaprodi-spmi-gq' },
    ]);

    expect(await getUnitSpmiQuery(id)).toEqual({
      id,
      level: 'PT',
      levelCustom: null,
      nama: 'SPMI Universitas',
      jumlahAuditor: 2,
      certified: 1,
      nonCertified: 1,
      frekuensiPerTahun: 2,
      status: 'draft',
      rowVersion: 1,
      returnNote: 'Lengkapi laporan.',
      evidence: {
        dokumenSpmi: [{ id: dokumenId, name: 'dokumen-spmi.pdf', size: 100, mime: 'application/pdf' }],
        buktiCertified: [{ id: buktiId, name: 'bukti-certified.pdf', size: 100, mime: 'application/pdf' }],
        laporanAudit: [],
      },
    });
  });

  it('returns null for an unknown and for a deleted row', async () => {
    expect(await getUnitSpmiQuery(randomUUID())).toBeNull();

    const id = await insertUnit({ deletedAt: new Date() });
    expect(await getUnitSpmiQuery(id)).toBeNull();
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    const id = await insertUnit({});
    getSessionUser.mockResolvedValue(actor('dosen-spmi-gq', ['dosen']));

    await expect(getUnitSpmiQuery(id)).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(getUnitSpmiQuery(id)).rejects.toThrow();
  });
});
