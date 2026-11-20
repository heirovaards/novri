import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BodyRow } from '@shared/types/table-model.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { getTestDb } from '../../../../tests/helpers/get-test-db';
import { clearEntryTables } from '../../../../tests/helpers/clear-entry-tables';
import { createTestUserRow } from '../../../../tests/helpers/create-test-user-row';
import { seedAcademicYears } from '../../db/seed/seed-academic-years';
import { seedOrganisation } from '../../db/seed/seed-organisation';
import { academicYearTable } from '../../db/tables/academic-year.table';
import { identitasPengusulTable } from '../../db/tables/identitas-pengusul.table';
import { lkpsPeriodTable } from '../../db/tables/lkps-period.table';
import { periodAttachmentTable } from '../../db/tables/period-attachment.table';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { prodiTable } from '../../db/tables/prodi.table';
import { timPenyusunTable } from '../../db/tables/tim-penyusun.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { resolvePeriodYears } from '../../features/period/lib/resolve-period-years';
import { compileIdentitasTimPenyusun } from './identitas-tim-penyusun.compiler';

const db = getTestDb();
const USER_ID = 'tim-penyusun-compiler-cmp';
let prodiId: string;
let period: ResolvedPeriod;

const KETUA = { nama: '[Nama Dosen 1]', nidn: '0012345678', jabatan: 'Ketua Tim', tanggalPengisian: '2026-02-01', createdAt: new Date('2026-01-01T00:00:00Z') };
const ANGGOTA = { nama: '[Nama Dosen 2]', nidn: '0087654321', jabatan: 'Anggota', tanggalPengisian: '2026-02-02', createdAt: new Date('2026-01-02T00:00:00Z') };

function memberRow(member: typeof KETUA, status: 'draft' | 'submitted' | 'verified' | 'returned', overrides: Record<string, unknown> = {}) {
  return { prodiId, periodId: period.id, status, sudahTandaTangan: false, ...member, ...overrides };
}

function labelRow(label: string, value: string | null, entry: BodyRow['entry']): BodyRow {
  return {
    variant: 'data',
    entry,
    cells: [
      { v: label, kind: 'text', align: 'left' },
      { v: value, kind: 'text', align: 'left' },
    ],
  };
}

/** One block per member, exactly as PRD §8.3 lists it, with Tanda Tangan left blank. */
function expectedBlock(member: typeof KETUA, exportedDate: string, entry: BodyRow['entry']): BodyRow[] {
  return [
    labelRow('Nama', member.nama, entry),
    labelRow('NIDN', member.nidn, entry),
    labelRow('Jabatan', member.jabatan, entry),
    labelRow('Tanggal Pengisian', exportedDate, entry),
    labelRow('Tanda Tangan', '', entry),
  ];
}

beforeAll(async () => {
  await seedOrganisation(db);
  await seedAcademicYears(db);
  const [prodi] = await db.select({ id: prodiTable.id }).from(prodiTable).limit(1);
  prodiId = prodi!.id;
  await createTestUserRow({ id: USER_ID, email: `${USER_ID}@test.local`, name: 'Tim Penyusun Compiler' });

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

describe('compileIdentitasTimPenyusun', () => {
  it('compiles one block per verified member in export mode, with Tanda Tangan left blank', async () => {
    const inserted = await db
      .insert(timPenyusunTable)
      .values([memberRow(KETUA, 'verified'), memberRow(ANGGOTA, 'submitted')])
      .returning({ id: timPenyusunTable.id, nama: timPenyusunTable.nama });
    const idOf = (nama: string) => inserted.find((row) => row.nama === nama)!.id;

    const model = await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'export' });

    expect(model).toEqual({
      code: 'Tim Penyusun',
      title: 'Identitas Tim Penyusun',
      header: [],
      columnCount: 2,
      rows: expectedBlock(KETUA, '01-02-2026', { entityType: 'tim_penyusun', id: idOf(KETUA.nama), status: 'verified' }),
      footer: [],
      notes: [],
    });
  });

  it('adds the submitted member in preview mode, in insertion order, after the verified one', async () => {
    const inserted = await db
      .insert(timPenyusunTable)
      .values([memberRow(ANGGOTA, 'submitted'), memberRow(KETUA, 'verified')])
      .returning({ id: timPenyusunTable.id, nama: timPenyusunTable.nama });
    const idOf = (nama: string) => inserted.find((row) => row.nama === nama)!.id;

    const model = await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'preview' });

    expect(model).toEqual({
      code: 'Tim Penyusun',
      title: 'Identitas Tim Penyusun',
      header: [],
      columnCount: 2,
      rows: [
        ...expectedBlock(KETUA, '01-02-2026', { entityType: 'tim_penyusun', id: idOf(KETUA.nama), status: 'verified' }),
        ...expectedBlock(ANGGOTA, '02-02-2026', { entityType: 'tim_penyusun', id: idOf(ANGGOTA.nama), status: 'submitted' }),
      ],
      footer: [],
      notes: [],
    });
  });

  it('shows "Tidak ada data" when no member qualifies, ignoring draft and deleted members', async () => {
    await db.insert(timPenyusunTable).values([memberRow(KETUA, 'draft'), memberRow(ANGGOTA, 'verified', { deletedAt: new Date() })]);

    const model = await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'preview' });

    expect(model.rows).toEqual([{ variant: 'derived', cells: [{ v: 'Tidak ada data', align: 'center', colSpan: 2 }] }]);
    expect(model.footer).toEqual([]);
    expect(model.notes).toEqual([]);
  });

  it('prints "—" for a member with no Tanggal Pengisian but keeps Tanda Tangan blank', async () => {
    const [row] = await db
      .insert(timPenyusunTable)
      .values(memberRow(KETUA, 'verified', { tanggalPengisian: null }))
      .returning({ id: timPenyusunTable.id });

    const model = await compileIdentitasTimPenyusun(db, { prodiId, period, mode: 'export' });

    expect(model.rows[3]!.cells[1]).toEqual({ v: null, kind: 'text', align: 'left' });
    expect(model.rows[4]!.cells[1]).toEqual({ v: '', kind: 'text', align: 'left' });
    expect(model.rows[4]!.entry).toEqual({ entityType: 'tim_penyusun', id: row!.id, status: 'verified' });
  });
});
