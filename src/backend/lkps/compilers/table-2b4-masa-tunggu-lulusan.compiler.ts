import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { ResolvedYear } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { sumCells } from './helpers/sum-cells';
import { weightedAverage } from './helpers/weighted-average';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 4; // Tahun Lulus · Jumlah Lulusan · Jumlah Lulusan yang Terlacak · Rata-rata Waktu Tunggu

/**
 * Tabel 2.B.4 Rata-rata Masa Tunggu Lulusan untuk Bekerja Pertama Kali (PRD §8.17): Tahun Lulus ·
 * Jumlah Lulusan · Jumlah Lulusan yang Terlacak · Rata-rata Waktu Tunggu (Bulan), rows TS-2..TS,
 * footer "Jumlah" = sum, sum, and the waiting-time average weighted by Jumlah Lulusan yang
 * Terlacak.
 *
 * Modelled on `compileTable2a1DataMahasiswa`: one row per period year, and a year with no
 * matching row renders every data cell `{ v: null }` rather than being special-cased. Reads
 * `lulusanTable` directly, never `loadVerifiedLulusan` — that reader is for *other* tables'
 * cross-reads only, not this entity's own compiler.
 *
 * `rataTungguBulan` is a pg `numeric` column, so Drizzle returns it as a string; every read here
 * casts it to a number before it reaches a `Cell` or the weighted-average pairs.
 */
export async function compileTable2b4MasaTungguLulusan(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.4');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const years: ResolvedYear[] = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  const yearIds = years.map((year) => year.id);

  const records = await tx
    .select()
    .from(lulusanTable)
    .where(and(eq(lulusanTable.prodiId, ctx.prodiId), inArray(lulusanTable.academicYearId, yearIds), isNull(lulusanTable.deletedAt), inArray(lulusanTable.status, statuses)));

  const byYear = new Map(records.map((record) => [record.academicYearId, record]));

  const intCell = (value: number | null): Cell => ({ v: value, kind: 'int', align: 'right' });
  const decCell = (value: string | null): Cell => ({ v: value === null ? null : Number(value), kind: 'dec', align: 'right' });

  const rows: BodyRow[] = years.map((year) => {
    const record = byYear.get(year.id);
    const cells: Cell[] = [
      { v: year.label, kind: 'text', align: 'left' },
      intCell(record ? record.jumlahLulusan : null),
      intCell(record ? record.jumlahTerlacak : null),
      decCell(record ? record.rataTungguBulan : null),
    ];
    return record ? { variant: 'data', entry: { entityType: 'lulusan', id: record.id, status: record.status as EntryStatus }, cells } : { variant: 'data', cells };
  });

  const verified = records.filter((record) => record.status === 'verified');

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Tahun Lulus' }, { label: 'Jumlah Lulusan' }, { label: 'Jumlah Lulusan yang Terlacak' }, { label: 'Rata-rata Waktu Tunggu (Bulan)' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      {
        label: 'Jumlah',
        labelColSpan: 1,
        cells: [
          sumCells(verified.map((record) => record.jumlahLulusan)),
          sumCells(verified.map((record) => record.jumlahTerlacak)),
          weightedAverage(verified.map((record) => ({ value: record.rataTungguBulan === null ? null : Number(record.rataTungguBulan), weight: record.jumlahTerlacak }))),
        ],
      },
    ],
    notes: [],
  };
}
