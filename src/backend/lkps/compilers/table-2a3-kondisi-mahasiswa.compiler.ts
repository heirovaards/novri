import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedYear } from '@shared/types/period.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { mhsKondisiTable } from '../../db/tables/mhs-kondisi.table';
import { loadVerifiedMhsData } from '../../features/kriteria-2/lib/load-verified-mhs-data';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildTsHeader } from './helpers/build-ts-header';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 5; // (blank) · TS-2 · TS-1 · TS · Jumlah

/**
 * Tabel 2.A.3 Kondisi Jumlah Mahasiswa (PRD §8.13): rows are the four fixed measures, columns are
 * the three cohorts (TS-2, TS-1, TS) plus "Jumlah" summing across them — the transpose of every
 * other type-Y table, where rows are years. Self-contained rather than built on
 * `compileDanaTable` or `table-2a1-data-mahasiswa.compiler.ts`'s per-year-row shape, for the same
 * reason `table-2a2-asal-mahasiswa.compiler.ts` is self-contained: neither fits.
 *
 * No row carries a `BodyRow.entry`: a measure's three cohort cells each come from a different
 * `mhs_kondisi` row (one per cohort), so there is no single entity a whole row could point at —
 * unlike every other compiler here, where one row is one entry. A cohort missing from the
 * requested statuses, or never entered, prints "—" in that cell rather than the row going
 * italic/unverified, which is the same effect without a status this row shape cannot carry.
 *
 * "Mahasiswa Baru" is never read from `mhs_kondisi` — it has no such column — but from 2.A.1's
 * **verified** total via `loadVerifiedMhsData`, in both preview and export mode, the same source
 * the form's `DerivedField` and V-13 read (PRD §9, §10).
 */
export async function compileTable2a3KondisiMahasiswa(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.A.3');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];
  const years: ResolvedYear[] = [ctx.period.ts2, ctx.period.ts1, ctx.period.ts];
  const cohortYearIds = years.map((year) => year.id);

  const [records, verified] = await Promise.all([
    tx
      .select()
      .from(mhsKondisiTable)
      .where(and(eq(mhsKondisiTable.prodiId, ctx.prodiId), inArray(mhsKondisiTable.cohortYearId, cohortYearIds), isNull(mhsKondisiTable.deletedAt), inArray(mhsKondisiTable.status, statuses))),
    loadVerifiedMhsData(tx, ctx.prodiId, cohortYearIds),
  ]);

  const byCohort = new Map(records.map((record) => [record.cohortYearId, record]));

  const intCell = (value: number | null): Cell => ({ v: value, kind: 'int', align: 'right' });

  /** "Jumlah" (a column here, not a footer): sum of the three cohort cells, `null` when none is present. */
  function jumlahCell(values: (number | null)[]): Cell {
    const present = values.filter((value): value is number => value !== null);
    return { v: present.length === 0 ? null : present.reduce((total, value) => total + value, 0), kind: 'int', align: 'right' };
  }

  function measureRow(label: string, valueOf: (year: ResolvedYear) => number | null): BodyRow {
    const values = years.map(valueOf);
    return { variant: 'data', cells: [{ v: label, kind: 'text', align: 'left' }, ...values.map(intCell), jumlahCell(values)] };
  }

  const rows: BodyRow[] = [
    measureRow('Mahasiswa Baru', (year) => verified[year.id]?.totalBaru ?? null),
    measureRow('Mahasiswa Aktif pada saat TS', (year) => byCohort.get(year.id)?.aktifTs ?? null),
    measureRow('Lulus pada saat TS', (year) => byCohort.get(year.id)?.lulusTs ?? null),
    measureRow('Mengundurkan Diri/DO pada saat TS', (year) => byCohort.get(year.id)?.doTs ?? null),
  ];

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: '' }, ...buildTsHeader(ctx.period, 'ts2_ts'), { label: 'Jumlah' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: [],
  };
}
