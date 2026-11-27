import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { AsalMahasiswa } from '@shared/constants/asal-mahasiswa-values';
import { asalMahasiswaValues } from '@shared/constants/asal-mahasiswa-values';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { mhsAsalTable } from '../../db/tables/mhs-asal.table';
import { mhsAsalTahunTable } from '../../db/tables/mhs-asal-tahun.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { buildTsHeader } from './helpers/build-ts-header';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 5; // Asal Mahasiswa · TS-2 · TS-1 · TS · Link Bukti

type Record_ = { id: string; status: EntryStatus; kategori: AsalMahasiswa; rincian: string | null };

/**
 * Tabel 2.A.2 Keragaman Asal Mahasiswa (PRD §8.12). Self-contained rather than built on
 * `compileDanaTable`: that helper has no grouping, no footer and no `group`-variant row, so it
 * cannot produce this table's category grouping or its "Jumlah" footer without being rewritten —
 * out of scope for this phase (the PRD's build order keeps `compile-dana-table.ts` untouched).
 *
 * Rows are grouped by the six fixed categories, in `asalMahasiswaValues`'s instrument order
 * (never alphabetically or by entry count). Within a category:
 * - exactly one entry with no Rincian prints as a single flat row, labelled with the category
 *   name (PRD §8.12's first sentence) — there is nothing to group.
 * - every other case (more than one entry, or a lone entry that does carry a Rincian) prints a
 *   `group` row — one cell spanning every column, so it carries no numbers at all, matching
 *   DESIGN §7.6's "group rows bold without numbers" — followed by one indented row per entry,
 *   labelled with that entry's own Rincian.
 *
 * A category with no live entry in the requested statuses is left out entirely: like every other
 * type-E table, this table shows only what was reported, not a fixed six-row skeleton.
 *
 * "Jumlah" sums every entry's TS-2/TS-1/TS counts, across categories, from **verified** rows only
 * in both modes (TRD §15.2 rule 2) — the grouping is a display concern only, the footer does not
 * sub-total per category because PRD §8.12 names one footer, not six.
 */
export async function compileTable2a2AsalMahasiswa(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.A.2');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records: Record_[] = await tx
    .select({ id: mhsAsalTable.id, status: mhsAsalTable.status, kategori: mhsAsalTable.kategori, rincian: mhsAsalTable.rincian })
    .from(mhsAsalTable)
    .where(and(eq(mhsAsalTable.prodiId, ctx.prodiId), isNull(mhsAsalTable.deletedAt), inArray(mhsAsalTable.status, statuses)));

  const ids = records.map((record) => record.id);
  const years =
    ids.length === 0
      ? []
      : await tx.select({ mhsAsalId: mhsAsalTahunTable.mhsAsalId, academicYearId: mhsAsalTahunTable.academicYearId, jumlah: mhsAsalTahunTable.jumlah }).from(mhsAsalTahunTable).where(inArray(mhsAsalTahunTable.mhsAsalId, ids));

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.mhsAsalId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.mhsAsalId, byYear);
  }

  const evidenceMap = await loadEntryEvidenceMap(tx, 'mhs_asal', ids);

  const intCell = (value: number | undefined): Cell => ({ v: value ?? null, kind: 'int', align: 'right' });

  const dataRow = (record: Record_, categoryLabel: string, indent: boolean): BodyRow => {
    const byYear = amountsByEntry.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];
    return {
      variant: 'data',
      entry: { entityType: 'mhs_asal', id: record.id, status: record.status },
      cells: [
        { v: indent ? record.rincian : categoryLabel, kind: 'text', align: 'left', indent },
        intCell(byYear?.get(ctx.period.ts2.id)),
        intCell(byYear?.get(ctx.period.ts1.id)),
        intCell(byYear?.get(ctx.period.ts.id)),
        buildEvidenceCell(files),
      ],
    };
  };

  const rows: BodyRow[] = [];
  for (const option of asalMahasiswaValues) {
    const entries = records.filter((record) => record.kategori === option.value).sort((a, b) => (a.rincian ?? '').localeCompare(b.rincian ?? ''));
    if (entries.length === 0) continue;

    if (entries.length === 1 && entries[0]!.rincian === null) {
      rows.push(dataRow(entries[0]!, option.label, false));
      continue;
    }

    rows.push({ variant: 'group', cells: [{ v: option.label, kind: 'text', align: 'left', colSpan: COLUMN_COUNT }] });
    for (const entry of entries) rows.push(dataRow(entry, option.label, true));
  }

  const verifiedIds = records.filter((record) => record.status === 'verified').map((record) => record.id);
  const columnValues = (yearId: string): (number | null)[] => verifiedIds.map((id) => amountsByEntry.get(id)?.get(yearId) ?? null);

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Asal Mahasiswa' }, ...buildTsHeader(ctx.period, 'ts2_ts'), { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      {
        label: 'Jumlah',
        labelColSpan: 1,
        cells: [sumCells(columnValues(ctx.period.ts2.id)), sumCells(columnValues(ctx.period.ts1.id)), sumCells(columnValues(ctx.period.ts.id)), { v: null, kind: 'text', align: 'left' }],
      },
    ],
    notes: [],
  };
}
