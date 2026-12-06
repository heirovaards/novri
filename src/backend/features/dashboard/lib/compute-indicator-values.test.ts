import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../../tests/helpers/create-test-user-row';
import { seedOrganisation } from '../../../db/seed/seed-organisation';
import { seedAcademicYears } from '../../../db/seed/seed-academic-years';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { dosenTable } from '../../../db/tables/dosen.table';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { ewmpTable } from '../../../db/tables/ewmp.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { lulusanTable } from '../../../db/tables/lulusan.table';
import { mhsDataTable } from '../../../db/tables/mhs-data.table';
import { prodiTable } from '../../../db/tables/prodi.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { resolvePeriodYears } from '../../period/lib/resolve-period-years';
import { computeIndicatorValues } from './compute-indicator-values';

const db = getTestDb();
const USER_ID = 'indicator-values-cmp';
let prodiId: string;
let period: ResolvedPeriod;

const mhsRow = {
  dayaTampung: 100,
  pendaftar: 50,
  pendaftarAfirmasi: 0,
  pendaftarKk: 0,
  baruRegDiterima: 20,
  baruRegAfirmasi: 0,
  baruRegKk: 0,
  baruRplDiterima: 0,
  baruRplAfirmasi: 0,
  baruRplKk: 0,
  aktifRegDiterima: 40,
  aktifRegAfirmasi: 0,
  aktifRegKk: 0,
  aktifRplDiterima: 0,
  aktifRplAfirmasi: 0,
  aktifRplKk: 0,
};

async function clearAll(): Promise<void> {
  await db.delete(dosenYearTable);
  await db.delete(mhsDataTable);
  await db.delete(ewmpTable);
  await db.delete(tridharmaTable);
  await db.delete(publikasiTable);
  await db.delete(lulusanTable);
  await db.delete(dosenTable);
  await clearEntryTables();
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Indicator Values' });

  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await clearAll();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(dosenYearTable);
  await db.delete(mhsDataTable);
  await db.delete(ewmpTable);
  await db.delete(tridharmaTable);
  await db.delete(publikasiTable);
  await db.delete(lulusanTable);
  await db.delete(dosenTable);
});

afterAll(clearAll);

function byLabel(values: Awaited<ReturnType<typeof computeIndicatorValues>>, label: string): string | null {
  return values.find((value) => value.label === label)?.value ?? null;
}

describe('computeIndicatorValues', () => {
  it('renders every indicator as "—" (null) except the plain DTPR count, when no source data exists', async () => {
    const values = await computeIndicatorValues(db, prodiId, period);

    expect(values).toHaveLength(10);
    // "Jumlah DTPR" is a genuine count, not a ratio or a missing-source read: 0 is a real answer.
    expect(byLabel(values, 'Jumlah DTPR (TS)')).toBe('0');
    for (const value of values) {
      if (value.label === 'Jumlah DTPR (TS)') continue;
      expect(value.value).toBeNull();
    }
  });

  it('computes every indicator from a known, verified fixture', async () => {
    const [dosen1] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000101', nama: '[Dosen Indikator 1]' }).returning({ id: dosenTable.id });
    const [dosen2] = await db.insert(dosenTable).values({ prodiId, nidn: '1000000102', nama: '[Dosen Indikator 2]' }).returning({ id: dosenTable.id });
    await db.insert(dosenYearTable).values({ dosenId: dosen1!.id, academicYearId: period.ts.id, isDtpr: true });
    await db.insert(dosenYearTable).values({ dosenId: dosen2!.id, academicYearId: period.ts.id, isDtpr: true });

    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', ...mhsRow });

    await db.insert(ewmpTable).values({ prodiId, dosenId: dosen1!.id, academicYearId: period.ts.id, status: 'verified', sksPsSendiri: '10', sksPenelitian: '4' });
    await db.insert(ewmpTable).values({ prodiId, dosenId: dosen2!.id, academicYearId: period.ts.id, status: 'verified', sksPsSendiri: '12', sksPenelitian: '2' });

    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', status: 'verified' });
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', status: 'verified' });
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', status: 'draft' }); // excluded: not verified
    await db.insert(tridharmaTable).values({ prodiId, kind: 'pkm', status: 'verified' });

    await db.insert(publikasiTable).values({ prodiId, dosenId: dosen1!.id, academicYearId: period.ts1.id, status: 'verified' });
    await db.insert(publikasiTable).values({ prodiId, dosenId: dosen2!.id, academicYearId: period.ts.id, status: 'verified' });

    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts1.id, status: 'verified', jumlahLulusan: 10, jumlahTerlacak: 8, rataTungguBulan: '3.00', infokom: 6, nonInfokom: 2 });
    await db.insert(lulusanTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', jumlahLulusan: 12, jumlahTerlacak: 10, rataTungguBulan: '5.00', infokom: 8, nonInfokom: 2 });

    const values = await computeIndicatorValues(db, prodiId, period);

    expect(byLabel(values, 'Jumlah DTPR (TS)')).toBe('2');
    expect(byLabel(values, 'Mahasiswa aktif (TS)')).toBe('40');
    expect(byLabel(values, 'Rasio pendaftar : mahasiswa baru (TS)')).toBe('2,5 : 1'); // 50 / 20
    expect(byLabel(values, 'Rasio mahasiswa aktif : DTPR (TS)')).toBe('20,0 : 1'); // 40 / 2
    expect(byLabel(values, 'Rata-rata EWMP (TS)')).toBe('14,00'); // avg(14, 14)
    expect(byLabel(values, 'Penelitian per DTPR (TS-2..TS)')).toBe('1,00'); // 2 verified / 2 DTPR
    expect(byLabel(values, 'Publikasi per DTPR (TS-2..TS)')).toBe('1,00'); // 2 / 2
    expect(byLabel(values, 'PkM per DTPR (TS-2..TS)')).toBe('0,50'); // 1 / 2
    // weighted: (3*8 + 5*10) / 18 = 74/18 = 4.111...
    expect(byLabel(values, 'Rata-rata masa tunggu lulusan (bulan)')).toBe('4,11');
    // (6+8) / (8+10) * 100 = 77.777...
    expect(byLabel(values, 'Lulusan bekerja di bidang Infokom')).toBe('77,8%');
  });

  it('returns null for a ratio when its divisor is 0 (no DTPR)', async () => {
    await db.insert(mhsDataTable).values({ prodiId, academicYearId: period.ts.id, status: 'verified', ...mhsRow });
    await db.insert(tridharmaTable).values({ prodiId, kind: 'penelitian', status: 'verified' });

    const values = await computeIndicatorValues(db, prodiId, period);

    expect(byLabel(values, 'Jumlah DTPR (TS)')).toBe('0');
    expect(byLabel(values, 'Rasio mahasiswa aktif : DTPR (TS)')).toBeNull();
    expect(byLabel(values, 'Penelitian per DTPR (TS-2..TS)')).toBeNull();
  });
});
