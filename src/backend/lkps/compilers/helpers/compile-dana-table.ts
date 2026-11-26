import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildTsHeader } from './build-ts-header';
import { buildEvidenceCell } from './build-evidence-cell';
import { loadEntryEvidenceMap } from './load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 5;

/**
 * The shared body of Tabel 1.A.2 (Sumber Pendanaan) and 1.A.3 (Penggunaan Dana) — PRD §8.6/§8.7
 * are the same table with a different `kind` and a different reference list, so this is one
 * function parameterised by `kind` rather than two near-duplicate compilers. The two registered
 * compilers are each a two-line call into this.
 *
 * Neither table has a footer. Rows order reference-list entries first, by `ref_option.sort`,
 * then custom ("Lainnya") labels alphabetically — PRD §8.6 gives that order and it is the one
 * order a `kategoriId` row and a `labelCustom` row can both be placed in without a shared key.
 */
export async function compileDanaTable(tx: typeof db | Tx, ctx: CompileCtx, kind: 'sumber' | 'penggunaan'): Promise<CompiledTableCore> {
  const code = kind === 'sumber' ? '1.A.2' : '1.A.3';
  const columnLabel = kind === 'sumber' ? 'Sumber Pendanaan' : 'Penggunaan Dana';
  const definition = getTableDefinition(code);

  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: danaTable.id,
      status: danaTable.status,
      kategoriId: danaTable.kategoriId,
      labelCustom: danaTable.labelCustom,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(danaTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, danaTable.kategoriId))
    .where(and(eq(danaTable.prodiId, ctx.prodiId), eq(danaTable.kind, kind), isNull(danaTable.deletedAt), inArray(danaTable.status, statuses)))
    .orderBy(asc(refOptionTable.sort), asc(danaTable.labelCustom));

  const danaIds = records.map((record) => record.id);
  const years =
    danaIds.length === 0 ? [] : await tx.select({ danaId: danaTahunTable.danaId, academicYearId: danaTahunTable.academicYearId, amountRp: danaTahunTable.amountRp }).from(danaTahunTable).where(inArray(danaTahunTable.danaId, danaIds));

  const amountsByDana = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByDana.get(year.danaId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.amountRp);
    amountsByDana.set(year.danaId, byYear);
  }

  const evidenceMap = await loadEntryEvidenceMap(tx, 'dana', danaIds);

  // Reference rows first (already in `ref_option.sort` order from the query), then custom labels
  // alphabetically — the two groups never compare against each other, only within themselves.
  const sorted = [...records].sort((a, b) => {
    if (a.kategoriId && b.kategoriId) return 0; // already ordered by the query
    if (a.kategoriId && !b.kategoriId) return -1;
    if (!a.kategoriId && b.kategoriId) return 1;
    return (a.labelCustom ?? '').localeCompare(b.labelCustom ?? '');
  });

  const moneyCell = (amount: number | undefined): Cell => ({ v: amount ?? null, kind: 'money_juta', align: 'right' });

  const rows: BodyRow[] = sorted.map((record) => {
    const byYear = amountsByDana.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'dana', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: record.refLabel ?? record.labelCustom ?? null, kind: 'text', align: 'left' },
        moneyCell(byYear?.get(ctx.period.ts2.id)),
        moneyCell(byYear?.get(ctx.period.ts1.id)),
        moneyCell(byYear?.get(ctx.period.ts.id)),
        buildEvidenceCell(files),
      ],
    };
  });

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: columnLabel }, ...buildTsHeader(ctx.period, 'ts2_ts'), { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: ['Keterangan: Data ditulis dalam jutaan rupiah'],
  };
}
