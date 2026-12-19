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
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { rekognisiTable } from '../../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../../db/tables/rekognisi-tahun.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { listRekognisiLulusanQuery } = await import('./list-rekognisi-lulusan.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts2YearId: string;
let sumberA: string;
let sumberB: string;

function actor(id: string, roles: SessionUser['roles']): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId: null, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(evidenceLinkTable);
  await db.delete(fileTable);
  await db.delete(rekognisiTahunTable);
  await db.delete(rekognisiTable);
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

  const sumberRows = await db.select({ id: refOptionTable.id, sort: refOptionTable.sort }).from(refOptionTable).where(eq(refOptionTable.type, 'sumber_rekognisi')).orderBy(refOptionTable.sort).limit(2);
  sumberA = sumberRows[0]!.id;
  sumberB = sumberRows[1]!.id;

  await createTestUserRow({ id: 'kaprodi-rek-lsa', email: 'kaprodi-rek-lsa@test.local', name: 'Kaprodi Rekognisi LSA' });
  await createTestUserRow({ id: 'dosen-rek-lsa', email: 'dosen-rek-lsa@test.local', name: 'Dosen Rekognisi LSA' });
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-rek-lsa' });

  getSessionUser.mockResolvedValue(actor('kaprodi-rek-lsa', ['kaprodi']));
});

afterAll(clearPeriodScopedRows);

describe('listRekognisiLulusanQuery', () => {
  it('returns an empty list with no period and with no rows', async () => {
    await clearEntryTables();
    expect(await listRekognisiLulusanQuery()).toEqual([]);
  });

  it('orders by ref_option.sort, then Jenis Pengakuan A-Z within the same Sumber, custom labels last', async () => {
    const [refZ] = await db.insert(rekognisiTable).values({ prodiId, sumberId: sumberA, jenisPengakuan: 'Zebra Award', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [refA] = await db.insert(rekognisiTable).values({ prodiId, sumberId: sumberA, jenisPengakuan: 'Alpha Award', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [refB] = await db.insert(rekognisiTable).values({ prodiId, sumberId: sumberB, jenisPengakuan: 'Beta Award', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [customB] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas B', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });
    const [customA] = await db.insert(rekognisiTable).values({ prodiId, sumberCustom: 'Komunitas A', jenisPengakuan: 'Penghargaan', status: 'verified' }).returning({ id: rekognisiTable.id });
    await db.insert(rekognisiTahunTable).values({ rekognisiId: refA!.id, academicYearId: ts2YearId, jumlah: 2 });

    const rows = await listRekognisiLulusanQuery();

    expect(rows.map((row) => row.id)).toEqual([refA!.id, refZ!.id, refB!.id, customA!.id, customB!.id]);
    expect(rows.find((row) => row.id === refA!.id)).toMatchObject({ ts2: 2, ts1: null, ts: null, status: 'verified', evidenceCount: 0 });
  });

  it('counts linked evidence files', async () => {
    const [row] = await db.insert(rekognisiTable).values({ prodiId, sumberId: sumberA, jenisPengakuan: 'Juara', status: 'draft' }).returning({ id: rekognisiTable.id });
    const [file] = await db
      .insert(fileTable)
      .values({ prodiId, storageKey: 'test/bukti.pdf', originalName: 'bukti.pdf', mime: 'application/pdf', sizeBytes: 10, sha256: 'x', uploadedBy: 'kaprodi-rek-lsa' })
      .returning({ id: fileTable.id });
    await db.insert(evidenceLinkTable).values({ fileId: file!.id, entityType: 'rekognisi', entityId: row!.id, slot: 'bukti', createdBy: 'kaprodi-rek-lsa' });

    const rows = await listRekognisiLulusanQuery();
    expect(rows[0]).toMatchObject({ evidenceCount: 1 });
  });

  it('leaves out a deleted row', async () => {
    await db.insert(rekognisiTable).values({ prodiId, sumberId: sumberA, jenisPengakuan: 'Juara', status: 'draft', deletedAt: new Date() });

    expect(await listRekognisiLulusanQuery()).toEqual([]);
  });

  it('allows every signed-in role and turns an unauthenticated reader away', async () => {
    getSessionUser.mockResolvedValue(actor('dosen-rek-lsa', ['dosen']));

    await expect(listRekognisiLulusanQuery()).resolves.toBeDefined();

    getSessionUser.mockResolvedValue(null);
    await expect(listRekognisiLulusanQuery()).rejects.toThrow();
  });
});
