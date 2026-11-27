import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { ResolvedYear } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { mhsDataTable } from '../../db/tables/mhs-data.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 17; // TS · Daya Tampung · 3 Calon · 3+3 Baru Reg/RPL · 3+3 Aktif Reg/RPL

const NOTES = [
  '1. Mahasiswa (baru/aktif) transfer adalah mahasiswa pindahan/alih jenjang dari PS dalam institusi sendiri atau institusi lain. Mahasiswa tersebut tidak mengikuti program PS mulai dari awal, karena ada sejumlah SKS yang diakui, yang diperoleh dari PS asal.',
  '2. RPL (Rekognisi Pembelajaran Lampau) yang dimaksud adalah RPL tipe A-1 berupa rekognisi dari pendidikan formal, misalnya untuk mahasiswa yang pindah program studi.',
];

/** The sixteen data columns, in PRD §8.11's official column order. */
type DataKey =
  | 'dayaTampung'
  | 'pendaftar'
  | 'pendaftarAfirmasi'
  | 'pendaftarKk'
  | 'baruRegDiterima'
  | 'baruRegAfirmasi'
  | 'baruRegKk'
  | 'baruRplDiterima'
  | 'baruRplAfirmasi'
  | 'baruRplKk'
  | 'aktifRegDiterima'
  | 'aktifRegAfirmasi'
  | 'aktifRegKk'
  | 'aktifRplDiterima'
  | 'aktifRplAfirmasi'
  | 'aktifRplKk';

const DATA_KEYS: DataKey[] = [
  'dayaTampung',
  'pendaftar',
  'pendaftarAfirmasi',
  'pendaftarKk',
  'baruRegDiterima',
  'baruRegAfirmasi',
  'baruRegKk',
  'baruRplDiterima',
  'baruRplAfirmasi',
  'baruRplKk',
  'aktifRegDiterima',
  'aktifRegAfirmasi',
  'aktifRegKk',
  'aktifRplDiterima',
  'aktifRplAfirmasi',
  'aktifRplKk',
];

/**
 * Tabel 2.A.1 Data Mahasiswa (PRD §8.11): TS · Daya Tampung · Jumlah Calon Mahasiswa[Pendaftar,
 * Pendaftar Afirmasi, Pendaftar Kebutuhan Khusus] · Jumlah Mahasiswa Baru[Reguler[Diterima,
 * Afirmasi, Kebutuhan Khusus], RPL[…]] · Jumlah Mahasiswa Aktif[Reguler[…], RPL[…]], rows TS-3..TS,
 * footer "Jumlah" over every column including Daya Tampung.
 *
 * Modelled on `compileTable1a4Ewmp`: one row per period year rather than per Dosen, and a year
 * with no matching row renders every data cell `{ v: null }` rather than being special-cased — the
 * `Cell` model already turns that into "—", which is exactly PRD §8.11's instruction for a missing
 * year.
 *
 * "Total Mahasiswa Baru" and "Total Mahasiswa Aktif" are never columns here: PRD §8.11 marks them
 * "computed, shown in the form" `[A-01]`, separately from the "Official columns" list this compiler
 * follows verbatim — so `computeTotalMahasiswaBaru`/`computeTotalMahasiswaAktif` are never called
 * from this file.
 *
 * No Link Bukti column: PRD §8.11 marks evidence "optional internal", the same exemption
 * `table-1a4-ewmp.compiler.ts`/`table-1a5-kualifikasi-tendik.compiler.ts` already use.
 */
export async function compileTable2a1DataMahasiswa(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.A.1');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const years: ResolvedYear[] = [ctx.period.ts3, ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  const yearIds = years.map((year) => year.id);

  const records = await tx
    .select()
    .from(mhsDataTable)
    .where(and(eq(mhsDataTable.prodiId, ctx.prodiId), inArray(mhsDataTable.academicYearId, yearIds), isNull(mhsDataTable.deletedAt), inArray(mhsDataTable.status, statuses)));

  const byYear = new Map(records.map((record) => [record.academicYearId, record]));

  const intCell = (value: number | null): Cell => ({ v: value, kind: 'int', align: 'right' });

  const rows: BodyRow[] = years.map((year) => {
    const record = byYear.get(year.id);
    const cells: Cell[] = [{ v: year.label, kind: 'text', align: 'left' }, ...DATA_KEYS.map((key) => intCell(record ? record[key] : null))];
    return record ? { variant: 'data', entry: { entityType: 'mhs_data', id: record.id, status: record.status as EntryStatus }, cells } : { variant: 'data', cells };
  });

  const verified = records.filter((record) => record.status === 'verified');
  const columnValues = (key: DataKey): (number | null)[] => verified.map((record) => record[key]);

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'TS', rowSpan: 3 },
        { label: 'Daya Tampung', rowSpan: 3 },
        { label: 'Jumlah Calon Mahasiswa', colSpan: 3 },
        { label: 'Jumlah Mahasiswa Baru', colSpan: 6 },
        { label: 'Jumlah Mahasiswa Aktif', colSpan: 6 },
      ],
      [
        { label: 'Pendaftar', rowSpan: 2 },
        { label: 'Pendaftar Afirmasi', rowSpan: 2 },
        { label: 'Pendaftar Kebutuhan Khusus', rowSpan: 2 },
        { label: 'Reguler', colSpan: 3 },
        { label: 'RPL', colSpan: 3 },
        { label: 'Reguler', colSpan: 3 },
        { label: 'RPL', colSpan: 3 },
      ],
      [
        { label: 'Diterima' },
        { label: 'Afirmasi' },
        { label: 'Kebutuhan Khusus' },
        { label: 'Diterima' },
        { label: 'Afirmasi' },
        { label: 'Kebutuhan Khusus' },
        { label: 'Diterima' },
        { label: 'Afirmasi' },
        { label: 'Kebutuhan Khusus' },
        { label: 'Diterima' },
        { label: 'Afirmasi' },
        { label: 'Kebutuhan Khusus' },
      ],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [{ label: 'Jumlah', labelColSpan: 1, cells: DATA_KEYS.map((key) => sumCells(columnValues(key))) }],
    notes: NOTES,
  };
}
