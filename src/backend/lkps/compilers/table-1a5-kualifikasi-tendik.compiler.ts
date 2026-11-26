import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { tendikKualifikasiTable } from '../../db/tables/tendik-kualifikasi.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 11; // No. · Jenis Tenaga Kependidikan · 8 education columns · Unit Kerja

const PUSTAKAWAN_NOTE = '*) Pustakawan adalah staf perpustakaan yang memiliki ijazah atau sertifikat kompetensi pada bidang ilmu perpustakaan.';

type EducationKey = 'nS3' | 'nS2' | 'nS1' | 'nD4' | 'nD3' | 'nD2' | 'nD1' | 'nSma';
const EDUCATION_KEYS: EducationKey[] = ['nS3', 'nS2', 'nS1', 'nD4', 'nD3', 'nD2', 'nD1', 'nSma'];

/**
 * Tabel 1.A.5 Kualifikasi Tenaga Kependidikan (PRD §8.9): No. · Jenis Tenaga Kependidikan ·
 * Jumlah Tenaga Kependidikan dengan Pendidikan Terakhir[S3, S2, S1, D4, D3, D2, D1, SMA/SMK/MA] ·
 * Unit Kerja, with a "Total" footer over the eight education columns and the Pustakawan footnote.
 *
 * Rows are ordered by `ref_option.sort` (Pustakawan, Laboran/Teknisi, Administrasi, Lainnya); the
 * row whose jenis resolves to "Pustakawan" prints its label with the instrument's footnote marker
 * ("Pustakawan *)"). No "Lainnya" free-text branch exists for this entity (PRD §8.9: the
 * `jenis_tendik` reference list has no custom-label column), unlike 1.A.2/1.A.3/2.C.
 *
 * The footer sums each education column from **verified** rows only in both modes (TRD §15.2
 * rule 2), matching every other table's footer. No Link Bukti column: PRD §8.9's official columns
 * list none, so — like `table-1a1-pimpinan-unit.compiler.ts` — this compiler never reads the
 * "bukti" evidence slot at all; it stays an internal-only attachment on the entry.
 */
export async function compileTable1a5KualifikasiTendik(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('1.A.5');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: tendikKualifikasiTable.id,
      status: tendikKualifikasiTable.status,
      jenisLabel: refOptionTable.label,
      nS3: tendikKualifikasiTable.nS3,
      nS2: tendikKualifikasiTable.nS2,
      nS1: tendikKualifikasiTable.nS1,
      nD4: tendikKualifikasiTable.nD4,
      nD3: tendikKualifikasiTable.nD3,
      nD2: tendikKualifikasiTable.nD2,
      nD1: tendikKualifikasiTable.nD1,
      nSma: tendikKualifikasiTable.nSma,
      unitKerja: tendikKualifikasiTable.unitKerja,
    })
    .from(tendikKualifikasiTable)
    .innerJoin(refOptionTable, eq(refOptionTable.id, tendikKualifikasiTable.jenisId))
    .where(
      and(
        eq(tendikKualifikasiTable.prodiId, ctx.prodiId),
        eq(tendikKualifikasiTable.academicYearId, ctx.period.ts.id),
        isNull(tendikKualifikasiTable.deletedAt),
        inArray(tendikKualifikasiTable.status, statuses),
      ),
    )
    .orderBy(asc(refOptionTable.sort));

  const intCell = (value: number | null): Cell => ({ v: value, kind: 'int', align: 'right' });

  const rows: BodyRow[] = records.map((record, index) => ({
    variant: 'data',
    entry: { entityType: 'tendik_kualifikasi', id: record.id, status: record.status as EntryStatus },
    cells: [
      { v: index + 1, kind: 'int', align: 'center' },
      { v: record.jenisLabel === 'Pustakawan' ? 'Pustakawan *)' : record.jenisLabel, kind: 'text', align: 'left' },
      intCell(record.nS3),
      intCell(record.nS2),
      intCell(record.nS1),
      intCell(record.nD4),
      intCell(record.nD3),
      intCell(record.nD2),
      intCell(record.nD1),
      intCell(record.nSma),
      { v: record.unitKerja, kind: 'text', align: 'left' },
    ],
  }));

  const verified = records.filter((record) => record.status === 'verified');
  const footerCells = EDUCATION_KEYS.map((key) => sumCells(verified.map((record) => record[key])));

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Jenis Tenaga Kependidikan', rowSpan: 2 },
        { label: 'Jumlah Tenaga Kependidikan dengan Pendidikan Terakhir', colSpan: 8 },
        { label: 'Unit Kerja', rowSpan: 2 },
      ],
      [{ label: 'S3' }, { label: 'S2' }, { label: 'S1' }, { label: 'D4' }, { label: 'D3' }, { label: 'D2' }, { label: 'D1' }, { label: 'SMA/SMK/MA' }],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [{ label: 'Total', labelColSpan: 2, cells: [...footerCells, { v: null, kind: 'text', align: 'left' }] }],
    notes: [PUSTAKAWAN_NOTE],
  };
}
