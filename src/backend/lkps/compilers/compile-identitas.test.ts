import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { seedReferenceLists } from '../../db/seed/seed-reference-lists';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileIdentitas } from './compile-identitas';
import { compileIdentitasDaftarPs } from './identitas-daftar-ps.compiler';
import { compileIdentitasPengusul } from './identitas-pengusul.compiler';
import { compileIdentitasTimPenyusun } from './identitas-tim-penyusun.compiler';

const db = getTestDb();
const USER_ID = 'compile-identitas-cmp';
let prodiId: string;
let peringkatId: string;
let period: ResolvedPeriod;

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  await seedReferenceLists(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  const [peringkat] = await db.select({ id: refOptionTable.id }).from(refOptionTable).where(eq(refOptionTable.label, 'Baik Sekali')).limit(1);
  peringkatId = peringkat!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Compile Identitas' });

  // Not the earliest year: `resolvePeriodYears` needs TS-1, TS-2 and TS-3 behind the anchor.
  const [tsYear] = await db.select().from(academicYearTable).where(eq(academicYearTable.startYear, 2025)).limit(1);
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
  const [row] = await db.insert(lkpsPeriodTable).values({ prodiId, tsYearId: tsYear!.id, status: 'open', createdBy: USER_ID }).returning();
  period = await resolvePeriodYears(db, row!);
});

beforeEach(async () => {
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
});

afterAll(async () => {
  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(identitasPengusulTable);
  await db.delete(uppsProgramTable);
  await db.delete(timPenyusunTable);
  await clearEntryTables();
});

async function seedVerifiedIdentitas() {
  await db.insert(identitasPengusulTable).values({
    prodiId,
    periodId: period.id,
    status: 'verified',
    perguruanTinggi: 'Universitas Katolik Indonesia Atma Jaya',
    upps: 'Fakultas Biosains, Teknologi, dan Inovasi',
    jenisProgram: 'Sarjana',
    namaPs: 'Sistem Informasi',
    peringkatId,
  });
  await db
    .insert(uppsProgramTable)
    .values({ prodiId, periodId: period.id, status: 'verified', jenisProgram: 'Sarjana', namaPs: 'Sistem Informasi', peringkatId, isSelf: true, jumlahMahasiswaTs: 120 });
  await db.insert(timPenyusunTable).values({ prodiId, periodId: period.id, status: 'verified', nama: '[Nama Dosen 1]', nidn: '0012345678', jabatan: 'Ketua Tim', tanggalPengisian: '2026-02-01' });
}

describe('compileIdentitas', () => {
  it('returns the three Identitas sheets keyed by part, in export mode', async () => {
    await seedVerifiedIdentitas();

    const models = await compileIdentitas(db, { prodiId, period, mode: 'export' });

    expect(Object.keys(models)).toEqual(['pengusul', 'daftarPs', 'timPenyusun']);
    expect([models.pengusul.code, models.daftarPs.code, models.timPenyusun.code]).toEqual(['Identitas', 'Daftar PS', 'Tim Penyusun']);
    expect([models.pengusul.title, models.daftarPs.title, models.timPenyusun.title]).toEqual(['Identitas Pengusul', 'Daftar Program Studi di UPPS', 'Identitas Tim Penyusun']);
    expect([models.pengusul.columnCount, models.daftarPs.columnCount, models.timPenyusun.columnCount]).toEqual([2, 7, 2]);
    expect(models).toEqual({
      pengusul: await compileIdentitasPengusul(db, { prodiId, period, mode: 'export' }),
      daftarPs: await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'export' }),
      timPenyusun: await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'export' }),
    });
  });

  it('matches the three compilers in preview mode, where submitted rows also appear', async () => {
    await db.insert(uppsProgramTable).values({ prodiId, periodId: period.id, status: 'submitted', jenisProgram: 'Sarjana', namaPs: 'Bioteknologi', peringkatId, jumlahMahasiswaTs: 80 });
    await db.insert(timPenyusunTable).values({ prodiId, periodId: period.id, status: 'submitted', nama: '[Nama Dosen 2]', nidn: '0087654321', jabatan: 'Anggota', tanggalPengisian: '2026-02-02' });

    const preview = await compileIdentitas(db, { prodiId, period, mode: 'preview' });
    const exported = await compileIdentitas(db, { prodiId, period, mode: 'export' });

    expect(preview).toEqual({
      pengusul: await compileIdentitasPengusul(db, { prodiId, period, mode: 'preview' }),
      daftarPs: await compileIdentitasDaftarPs(db, { prodiId, period, mode: 'preview' }),
      timPenyusun: await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'preview' }),
    });
    expect(preview.daftarPs.rows).toHaveLength(1);
    expect(preview.timPenyusun.rows).toHaveLength(5);
    // Nothing is verified, so the export sheets are the Nihil row and an empty JUMLAH.
    expect(exported.daftarPs.rows).toEqual([{ variant: 'derived', cells: [{ v: 'Tidak ada data', align: 'center', colSpan: 7 }] }]);
    expect(exported.timPenyusun.rows).toEqual([{ variant: 'derived', cells: [{ v: 'Tidak ada data', align: 'center', colSpan: 2 }] }]);
    expect(exported.daftarPs.footer).toEqual([{ label: 'JUMLAH', labelColSpan: 6, cells: [{ v: null, kind: 'int', align: 'right', bold: true }] }]);
  });
});
