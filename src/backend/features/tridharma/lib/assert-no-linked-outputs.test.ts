import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { assertNoLinkedOutputs } from './assert-no-linked-outputs';

const db = getTestDb();
let prodiId: string;
let dosenId: string;
let academicYearId: string;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [year] = await db.select({ id: academicYearTable.id }).from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  academicYearId = year!.id;

  await clearEntryTables();
  const [dosen] = await db.insert(dosenTable).values({ prodiId, nidn: '0401019099', nama: 'Dr. Linked' }).returning({ id: dosenTable.id });
  dosenId = dosen!.id;
});

beforeEach(async () => {
  await db.delete(diseminasiTable);
  await db.delete(hkiTable);
  await db.delete(publikasiTable);
  await db.delete(tridharmaTable);
});

afterAll(async () => {
  await clearEntryTables();
  await db.delete(dosenTable);
});

async function insertTridharma(): Promise<string> {
  const [row] = await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', judul: 'Penelitian Tertaut', status: 'verified' }).returning({ id: tridharmaTable.id });
  return row!.id;
}

describe('assertNoLinkedOutputs', () => {
  it('returns 0 when nothing links to it', async () => {
    const tridharmaId = await insertTridharma();
    expect(await assertNoLinkedOutputs(db, tridharmaId)).toBe(0);
  });

  it('counts live Publikasi, HKI and Diseminasi rows that link to it', async () => {
    const tridharmaId = await insertTridharma();
    await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Publikasi A', academicYearId, tridharmaId, status: 'draft' });
    await db.insert(hkiTable).values({ prodiId, kind: 'penelitian', dosenId, academicYearId, tridharmaId, status: 'draft' });
    await db.insert(diseminasiTable).values({ prodiId, academicYearId, tridharmaId, status: 'draft' });

    expect(await assertNoLinkedOutputs(db, tridharmaId)).toBe(3);
  });

  it('ignores a soft-deleted linking row', async () => {
    const tridharmaId = await insertTridharma();
    await db.insert(publikasiTable).values({ prodiId, dosenId, judul: 'Publikasi Terhapus', academicYearId, tridharmaId, status: 'draft', deletedAt: new Date() });

    expect(await assertNoLinkedOutputs(db, tridharmaId)).toBe(0);
  });
});
