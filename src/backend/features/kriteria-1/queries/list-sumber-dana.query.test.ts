import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SessionUser } from '@shared/types/session-user.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listSumberDanaQuery } = await import('./list-sumber-dana.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts2YearId: string;
let hibahId: string;
let hibahLabel: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(danaTahunTable);
  await db.delete(danaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  const [ts2] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2023)).limit(1);
  tsYearId = ts!.id;
  ts2YearId = ts2!.id;
  const [hibah] = await db.select({ id: refOptionTable.id, label: refOptionTable.label }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_dana')).limit(1);
  hibahId = hibah!.id;
  hibahLabel = hibah!.label;

  await createTestUserRow({ id: 'kaprodi-dana-lsd', email: 'kaprodi-dana-lsd@test.local', name: 'Kaprodi Dana LSD' });
  await createTestUserRow({ id: 'dosen-dana-lsd', email: 'dosen-dana-lsd@test.local', name: 'Dosen Dana LSD' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-dana-lsd' });

  getSessionUser.mockResolvedValue(actor('kaprodi-dana-lsd', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listSumberDanaQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    await clearEntryTables();
    expect(await listSumberDanaQuery()).toEqual([]);
  });

  it('orders reference rows by ref_option.sort, then custom labels alphabetically, and resolves TS-2/TS-1/TS', async () => {
    const [refRow] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', kategoriId: hibahId, status: 'verified' }).returning({ id: danaTable.id });
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Beasiswa Alumni', status: 'draft' });
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Alumni Mandiri', status: 'draft' });
    await db.insert(danaTahunTable).values({ danaId: refRow!.id, academicYearId: ts2YearId, amountRp: 5_000_000 });

    const rows = await listSumberDanaQuery();

    expect(rows.map((row) => row.label)).toEqual([hibahLabel, 'Alumni Mandiri', 'Beasiswa Alumni']);
    expect(rows[0]).toMatchObject({ kategoriId: hibahId, ts2: 5_000_000, ts1: null, ts: null, status: 'verified', evidenceCount: 0 });
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Hibah Internal', status: 'draft' }).returning({ id: danaTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-dana-lsd' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'dana', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-dana-lsd' });

    const rows = await listSumberDanaQuery();
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a Tabel 1.A.3 (penggunaan) row and a deleted row', async () => {
    await db.insert(danaTable).values({ prodiId, kind: 'penggunaan', labelCustom: 'Belanja', status: 'draft' });
    await db.insert(danaTable).values({ prodiId, kind: 'sumber', labelCustom: 'Dihapus', status: 'draft', deletedAt: new Date() });

    expect(await listSumberDanaQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-dana-lsd', ['dosen']));

    await expect(listSumberDanaQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listSumberDanaQuery()).rejects.toThrow();
  });
});
