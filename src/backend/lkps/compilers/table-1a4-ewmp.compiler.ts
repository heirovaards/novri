import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { dosenTable } from '../../db/tables/dosen.table';
import { ewmpTable } from '../../db/tables/ewmp.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { averageCells } from './helpers/average-cells';
import { computeEwmpTotal } from './helpers/compute-ewmp-total';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 10; // No. · Nama DTPR · 3 Pengajaran · Penelitian · PkM · 2 Manajemen · Total SKS

const NOTES = [
  '1) SKS pengajaran sama dengan sks mata kuliah yang diajarkan.',
  '2) SKS penelitian dan pengabdian kepada masyarakat dihitung sesuai dengan peraturan yang berlaku di Perguruan Tinggi.',
  '3) SKS (beban kerja) manajemen: rektor/direktur politeknik 12 sks; pembantu rektor/dekan/ketua sekolah tinggi/direktur akademi 10 sks; ketua lembaga/kepala UPT 8 sks; pembantu dekan/ketua jurusan/kepala pusat/ketua senat akademik/ketua senat fakultas 6 sks; sekretaris jurusan/sekretaris pusat/sekretaris senat akademik/sekretaris senat universitas/sekretaris senat fakultas/kepala lab. atau studio/kepala balai/ketua PS 4 sks; sekretaris PS 3 sks.',
  '* Diisi dengan jumlah dari masing-masing kolom. ** Diisi dengan rata-rata dari masing-masing kolom.',
];

type SksKey = 'sksPsSendiri' | 'sksPsLainPtSendiri' | 'sksPtLain' | 'sksPenelitian' | 'sksPkm' | 'sksManPtSendiri' | 'sksManPtLain';
const SKS_KEYS: SksKey[] = ['sksPsSendiri', 'sksPsLainPtSendiri', 'sksPtLain', 'sksPenelitian', 'sksPkm', 'sksManPtSendiri', 'sksManPtLain'];

/**
 * Tabel 1.A.4 Rata-rata Beban DTPR per semester (EWMP) pada TS (PRD §8.8): No. · Nama DTPR ·
 * SKS Pengajaran Pada[PS Sendiri, PS Lain PT Sendiri, PT Lain] · SKS Penelitian · SKS Pengabdian
 * kepada Masyarakat · SKS Manajemen[PT Sendiri, PT Lain] · Total SKS, with "Jumlah" and
 * "Rata-rata" footers over each numeric column (2 decimals) and the instrument's four notes.
 *
 * "Total SKS" is never a stored column: `computeEwmpTotal` is the one place it is produced, both
 * per row and for the two footers, exactly as it is for V-05/V-06 and the form's derived field.
 *
 * No Link Bukti column: PRD §8.8 marks evidence "optional internal", so — like
 * `table-1a5-kualifikasi-tendik.compiler.ts` — this compiler never reads the "bukti" evidence
 * slot; it stays an internal-only attachment on the entry.
 *
 * The footers sum/average each column from **verified** rows only in both modes (TRD §15.2 rule
 * 2), matching every other table's footer. Rows order by Nama DTPR A–Z (PRD §8.8), read straight
 * from the query's own `order by` rather than sorted again here.
 */
export async function compileTable1a4Ewmp(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('1.A.4');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: ewmpTable.id,
      status: ewmpTable.status,
      dosenNama: dosenTable.nama,
      sksPsSendiri: ewmpTable.sksPsSendiri,
      sksPsLainPtSendiri: ewmpTable.sksPsLainPtSendiri,
      sksPtLain: ewmpTable.sksPtLain,
      sksPenelitian: ewmpTable.sksPenelitian,
      sksPkm: ewmpTable.sksPkm,
      sksManPtSendiri: ewmpTable.sksManPtSendiri,
      sksManPtLain: ewmpTable.sksManPtLain,
    })
    .from(ewmpTable)
    .innerJoin(dosenTable, eq(dosenTable.id, ewmpTable.dosenId))
    .where(and(eq(ewmpTable.prodiId, ctx.prodiId), eq(ewmpTable.academicYearId, ctx.period.ts.id), isNull(ewmpTable.deletedAt), inArray(ewmpTable.status, statuses)))
    .orderBy(asc(dosenTable.nama));

  const decCell = (value: string | number | null): Cell => ({ v: value === null ? null : Number(value), kind: 'dec', align: 'right' });

  const rows: BodyRow[] = records.map((record, index) => ({
    variant: 'data',
    entry: { entityType: 'ewmp', id: record.id, status: record.status as EntryStatus },
    cells: [
      { v: index + 1, kind: 'int', align: 'center' },
      { v: record.dosenNama, kind: 'text', align: 'left' },
      ...SKS_KEYS.map((key) => decCell(record[key])),
      decCell(computeEwmpTotal(record)),
    ],
  }));

  const verified = records.filter((record) => record.status === 'verified');
  const columnValues = (key: SksKey): (number | null)[] => verified.map((record) => (record[key] === null ? null : Number(record[key])));
  const totalValues: (number | null)[] = verified.map((record) => computeEwmpTotal(record));

  const footerCells = (reducer: (values: (number | null | undefined)[]) => Cell): Cell[] => [...SKS_KEYS.map((key) => reducer(columnValues(key))), reducer(totalValues)];

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Nama DTPR', rowSpan: 2 },
        { label: 'SKS Pengajaran Pada', colSpan: 3 },
        { label: 'SKS Penelitian', rowSpan: 2 },
        { label: 'SKS Pengabdian kepada Masyarakat', rowSpan: 2 },
        { label: 'SKS Manajemen', colSpan: 2 },
        { label: 'Total SKS', rowSpan: 2 },
      ],
      [{ label: 'PS Sendiri' }, { label: 'PS Lain, PT Sendiri' }, { label: 'PT Lain' }, { label: 'PT Sendiri' }, { label: 'PT Lain' }],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      { label: 'Jumlah', labelColSpan: 2, cells: footerCells((values) => sumCells(values, 'dec')) },
      { label: 'Rata-rata', labelColSpan: 2, cells: footerCells((values) => averageCells(values)) },
    ],
    notes: NOTES,
  };
}
