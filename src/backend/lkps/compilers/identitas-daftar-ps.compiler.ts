import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { uppsProgramTable } from '../../db/tables/upps-program.table';
import { buildNihilRow } from './helpers/build-nihil-row';
import { sumCells } from './helpers/sum-cells';
import { formatDateInstrument } from '@shared/format/format-date-instrument';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 7;

/**
 * Daftar Program Studi di UPPS (PRD §8.2). Seven columns, with the merged header group
 * "Akreditasi Program Studi" over Status/Peringkat, No. dan Tgl. SK and Tgl. Kadaluarsa, and a
 * JUMLAH footer over Jumlah Mahasiswa saat TS.
 *
 * The footer sums **verified** rows only in both modes (TRD §15.2 rule 2), so a preview's total
 * never counts a row nobody has verified yet.
 *
 * Rows are ordered by Nama Program Studi: PRD §8.2 gives no order, and alphabetical is the one
 * order that does not change when a row is edited.
 */
export async function compileIdentitasDaftarPs(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: uppsProgramTable.id,
      status: uppsProgramTable.status,
      jenisProgram: uppsProgramTable.jenisProgram,
      namaPs: uppsProgramTable.namaPs,
      peringkatLabel: refOptionTable.label,
      skNomor: uppsProgramTable.skNomor,
      skTanggal: uppsProgramTable.skTanggal,
      tanggalKadaluarsa: uppsProgramTable.tanggalKadaluarsa,
      jumlahMahasiswaTs: uppsProgramTable.jumlahMahasiswaTs,
    })
    .from(uppsProgramTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, uppsProgramTable.peringkatId))
    .where(
      and(eq(uppsProgramTable.prodiId, ctx.prodiId), eq(uppsProgramTable.periodId, ctx.period.id), isNull(uppsProgramTable.deletedAt), inArray(uppsProgramTable.status, statuses)),
    )
    .orderBy(asc(uppsProgramTable.namaPs));

  const rows: BodyRow[] = records.map((record, index) => ({
    variant: 'data',
    entry: { entityType: 'upps_program', id: record.id, status: record.status as EntryStatus },
    cells: [
      { v: index + 1, kind: 'int', align: 'center' },
      { v: record.jenisProgram ?? null, kind: 'text', align: 'left' },
      { v: record.namaPs ?? null, kind: 'text', align: 'left' },
      { v: record.peringkatLabel ?? null, kind: 'text', align: 'left' },
      { v: joinNomorAndTanggal(record.skNomor, record.skTanggal), kind: 'text', align: 'left' },
      { v: formatDateInstrument(record.tanggalKadaluarsa), kind: 'text', align: 'left' },
      { v: record.jumlahMahasiswaTs ?? null, kind: 'int', align: 'right' },
    ],
  }));

  const verified = records.filter((record) => record.status === 'verified');

  return {
    code: 'Daftar PS',
    title: 'Daftar Program Studi di UPPS',
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Jenis Program', rowSpan: 2 },
        { label: 'Nama Program Studi', rowSpan: 2 },
        { label: 'Akreditasi Program Studi', colSpan: 3 },
        { label: 'Jumlah Mahasiswa saat TS', rowSpan: 2 },
      ],
      [{ label: 'Status/Peringkat' }, { label: 'No. dan Tgl. SK' }, { label: 'Tgl. Kadaluarsa' }],
    ],
    columnCount: COLUMN_COUNT,
    rows: rows.length === 0 ? [buildNihilRow(COLUMN_COUNT)] : rows,
    footer: [{ label: 'JUMLAH', labelColSpan: COLUMN_COUNT - 1, cells: [sumCells(verified.map((record) => record.jumlahMahasiswaTs))] }],
    notes: ['4) Diisi dengan jumlah mahasiswa aktif di masing-masing PS saat TS.'],
  };
}

/** The instrument's "No. dan Tgl. SK" is one cell; either part alone still prints. */
function joinNomorAndTanggal(nomor: string | null, tanggal: string | null): Cell['v'] {
  const parts = [nomor, formatDateInstrument(tanggal)].filter((part): part is string => typeof part === 'string' && part.length > 0);
  return parts.length === 0 ? null : parts.join(', ');
}
