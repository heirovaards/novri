import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { ResolvedYear } from '@shared/types/period.type';
import type { db } from '../../db/client';
import { lulusanTable } from '../../db/tables/lulusan.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 8; // Tahun Lulus · Jumlah Lulusan · Terlacak · Infokom · NON Infokom · Multinasional · Nasional · Wirausaha

/** The six data columns, in PRD §8.17's official column order (after Tahun Lulus). */
type DataKey = 'jumlahLulusan' | 'jumlahTerlacak' | 'infokom' | 'nonInfokom' | 'multinasional' | 'nasional' | 'wirausaha';

const DATA_KEYS: DataKey[] = ['jumlahLulusan', 'jumlahTerlacak', 'infokom', 'nonInfokom', 'multinasional', 'nasional', 'wirausaha'];

/**
 * Tabel 2.B.5 Kesesuaian Bidang Kerja Lulusan (PRD §8.17): Tahun Lulus · Jumlah Lulusan · Jumlah
 * Lulusan yang Terlacak · Profesi Kerja Bidang Infokom · Profesi Kerja Bidang NON Infokom ·
 * Lingkup Tempat Kerja[Multinasional/Internasional, Nasional, Wirausaha], rows TS-2..TS, footer
 * "Jumlah" = plain `sumCells` per column.
 *
 * Modelled on `compileTable2a1DataMahasiswa`: one row per period year, and a year with no
 * matching row renders every data cell `{ v: null }` rather than being special-cased. Reads
 * `lulusanTable` directly, never `loadVerifiedLulusan` — that reader is for *other* tables'
 * cross-reads only, not this entity's own compiler. Shares its row source with
 * `compileTable2b4MasaTungguLulusan` (both read the same `lulusan` entry), but is a separate,
 * self-contained compiler rather than a shared helper — PRD §8.17 gives the two tables different
 * column sets and a different footer shape (weighted average vs. plain sums).
 */
export async function compileTable2b5BidangKerjaLulusan(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.5');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const years: ResolvedYear[] = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  const yearIds = years.map((year) => year.id);

  const records = await tx
    .select()
    .from(lulusanTable)
    .where(and(eq(lulusanTable.prodiId, ctx.prodiId), inArray(lulusanTable.academicYearId, yearIds), isNull(lulusanTable.deletedAt), inArray(lulusanTable.status, statuses)));

  const byYear = new Map(records.map((record) => [record.academicYearId, record]));

  const intCell = (value: number | null): Cell => ({ v: value, kind: 'int', align: 'right' });

  const rows: BodyRow[] = years.map((year) => {
    const record = byYear.get(year.id);
    const cells: Cell[] = [{ v: year.label, kind: 'text', align: 'left' }, ...DATA_KEYS.map((key) => intCell(record ? record[key] : null))];
    return record ? { variant: 'data', entry: { entityType: 'lulusan', id: record.id, status: record.status as EntryStatus }, cells } : { variant: 'data', cells };
  });

  const verified = records.filter((record) => record.status === 'verified');
  const columnValues = (key: DataKey): (number | null)[] => verified.map((record) => record[key]);

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'Tahun Lulus', rowSpan: 2 },
        { label: 'Jumlah Lulusan', rowSpan: 2 },
        { label: 'Jumlah Lulusan yang Terlacak', rowSpan: 2 },
        { label: 'Profesi Kerja Bidang Infokom', rowSpan: 2 },
        { label: 'Profesi Kerja Bidang NON Infokom', rowSpan: 2 },
        { label: 'Lingkup Tempat Kerja', colSpan: 3 },
      ],
      [{ label: 'Multinasional/Internasional' }, { label: 'Nasional' }, { label: 'Wirausaha' }],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [{ label: 'Jumlah', labelColSpan: 1, cells: DATA_KEYS.map((key) => sumCells(columnValues(key))) }],
    notes: [],
  };
}
