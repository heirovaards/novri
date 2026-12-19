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
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';

const { getSessionUser } = vi.hoisted(() => ({ getSessionUser: vi.fn() }));
vi.mock('../../../auth/get-session-user', () => ({ getSessionUser }));

const { getHkiPenelitianQuery } = await import('./get-hki-penelitian.query');

const db = getTestDb();
let prodiId: string;
let tsYearId: string;
let ts1YearId: string;
let ownDosenId: string;
let otherDosenId: string;
let hkiId: string;
let tridharmaId: string;
let jenisHkiId: string;

function actor(id: string, roles: SessionUser['roles'], dosenId: string | null = null): SessionUser {
  return { id, name: `User ${id}`, email: `${id}@test.local`, roles, prodiId, dosenId, mustChangePassword: false };
}

async function clearPeriodScopedRows(): Promise<void> {
  await db.delete(hkiTable);
  await db.delete(tridharmaTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [ts] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  tsYearId = ts!.id;
  const [ts1] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2024)).limit(1);
  ts1YearId = ts1!.id;

  const [jenis] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.type, 'jenis_hki')).orderBy(refOptionTable.sort).limit(1);
  jenisHkiId = jenis!.id;

  await createTestUserRow({ id: 'kaprodi-hki-gpq', email: 'kaprodi-hki-gpq@test.local', name: 'Kaprodi Hki GPQ' });

  const [own] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019110', nama: 'Dr. Own Get Hki' }).returning({ id: dosenTable.id });
  const [other] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019111', nama: 'Dr. Other Get Hki' }).returning({ id: dosenTable.id });
  ownDosenId = own!.id;
  otherDosenId = other!.id;
});

beforeEach(async () => {
  await clearPeriodScopedRows();
  await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId, status: 'open', createdBy: 'kaprodi-hki-gpq' });
  getSessionUser.mockResolvedValue(actor('kaprodi-hki-gpq', ['kaprodi']));

  const [tridharma] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Riset Terkait Hki', ownerDosenId: ownDosenId, status: 'draft' }).returning({ id: tridharmaTable.id });
  tridharmaId = tridharma!.id;

  const [row] = await db
    .insert(hkiTable)
    .values({ prodiId, kind: 'penelitian', judul: 'HKI Detail', jenisId: jenisHkiId, dosenId: ownDosenId, academicYearId: ts1YearId, tridharmaId, ownerDosenId: ownDosenId, status: 'draft' })
    .returning({ id: hkiTable.id });
  hkiId = row!.id;
});

afterAll(async () => {
  await clearPeriodScopedRows();
  await db.delete(dosenTable);
});

describe('getHkiPenelitianQuery', () => {
  it('returns the row with its Nama DTPR, Jenis HKI label and Penelitian terkait', async () => {
    const detail = await getHkiPenelitianQuery(hkiId);

    expect(detail).toMatchObject({
      judul: 'HKI Detail',
      jenisId: jenisHkiId,
      jenisLabel: 'Hak Cipta',
      academicYearId: ts1YearId,
      dosenNama: 'Dr. Own Get Hki',
      tridharmaId,
      tridharmaJudul: 'Riset Terkait Hki',
    });
  });

  it('returns null for an unknown id and for the other kind', async () => {
    expect(await getHkiPenelitianQuery('11111111-1111-4111-8111-111111111111')).toBeNull();

    const [pkm] = await db.insert(hkiTable).values({ prodiId, kind: 'pkm', judul: 'HKI PkM', dosenId: ownDosenId, academicYearId: ts1YearId, ownerDosenId: ownDosenId, status: 'draft' }).returning({ id: hkiTable.id });
    expect(await getHkiPenelitianQuery(pkm!.id)).toBeNull();
  });

  it("lets a DTPR read a row that is not theirs (D-21 removed per-owner filtering)", async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-other-hki', ['dtpr'], otherDosenId));
    expect(await getHkiPenelitianQuery(hkiId)).not.toBeNull();
  });

  it('lets the owning DTPR read their own row', async () => {
    getSessionUser.mockResolvedValue(actor('dtpr-own-hki', ['dtpr'], ownDosenId));
    expect(await getHkiPenelitianQuery(hkiId)).not.toBeNull();
  });
});
