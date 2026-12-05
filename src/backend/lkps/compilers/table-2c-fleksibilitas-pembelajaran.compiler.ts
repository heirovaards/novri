import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { fleksibilitasTable } from '../../db/tables/fleksibilitas.table';
import { fleksibilitasTahunTable } from '../../db/tables/fleksibilitas-tahun.table';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { loadVerifiedMhsData } from '../../features/kriteria-2/lib/load-verified-mhs-data';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { buildTsHeader } from './helpers/build-ts-header';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';
import { percentOf } from './helpers/percent-of';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 5; // (row label) · TS-2 · TS-1 · TS · Link Bukti

/**
 * Tabel 2.C Fleksibilitas Dalam Proses Pembelajaran (PRD §8.19). Self-contained rather than built
 * on `compileDanaTable`: that helper has no derived row, no subheader row and no footer, and the
 * PRD's own build order rules out forcing one shared "near-duplicate compilers" helper across 2.C
 * and 2.D (each carries a different derived/footer shape). The reference-then-custom row order is
 * borrowed from `compile-dana-table.ts` inline, not imported, for the same reason.
 *
 * The instrument's official layout literally labels the thead's first column "Tahun Akademik",
 * not "Bentuk Pembelajaran" — the row-identifying label for entries lives in the subheader body
 * row instead (PRD §8.19's own ordering: header row, then "Jumlah Mahasiswa Aktif", then the
 * subheader, then the entries).
 */
export async function compileTable2cFleksibilitasPembelajaran(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.C');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: fleksibilitasTable.id,
      status: fleksibilitasTable.status,
      bentukId: fleksibilitasTable.bentukId,
      labelCustom: fleksibilitasTable.labelCustom,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(fleksibilitasTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, fleksibilitasTable.bentukId))
    .where(and(eq(fleksibilitasTable.prodiId, ctx.prodiId), isNull(fleksibilitasTable.deletedAt), inArray(fleksibilitasTable.status, statuses)))
    .orderBy(asc(refOptionTable.sort), asc(fleksibilitasTable.labelCustom));

  const ids = records.map((record) => record.id);
  const years =
    ids.length === 0
      ? []
      : await tx
          .select({ fleksibilitasId: fleksibilitasTahunTable.fleksibilitasId, academicYearId: fleksibilitasTahunTable.academicYearId, jumlah: fleksibilitasTahunTable.jumlah })
          .from(fleksibilitasTahunTable)
          .where(inArray(fleksibilitasTahunTable.fleksibilitasId, ids));

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.fleksibilitasId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.fleksibilitasId, byYear);
  }

  const evidenceMap = await loadEntryEvidenceMap(tx, 'fleksibilitas', ids);

  const yearIds = [ctx.period.ts2.id, ctx.period.ts1.id, ctx.period.ts.id];
  const aktif = await loadVerifiedMhsData(tx, ctx.prodiId, yearIds);

  const intCell = (value: number | undefined): Cell => ({ v: value ?? null, kind: 'int', align: 'right' });

  // Reference rows first (already in `ref_option.sort` order from the query), then custom labels
  // alphabetically — the two groups never compare against each other, only within themselves.
  const sorted = [...records].sort((a, b) => {
    if (a.bentukId && b.bentukId) return 0;
    if (a.bentukId && !b.bentukId) return -1;
    if (!a.bentukId && b.bentukId) return 1;
    return (a.labelCustom ?? '').localeCompare(b.labelCustom ?? '');
  });

  const dataRows: BodyRow[] = sorted.map((record) => {
    const byYear = amountsByEntry.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'fleksibilitas', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: record.refLabel ?? record.labelCustom ?? null, kind: 'text', align: 'left' },
        intCell(byYear?.get(ctx.period.ts2.id)),
        intCell(byYear?.get(ctx.period.ts1.id)),
        intCell(byYear?.get(ctx.period.ts.id)),
        buildEvidenceCell(files),
      ],
    };
  });

  const aktifCell = (value: number | null | undefined): Cell => ({ v: value ?? null, kind: 'int', align: 'right' });

  const derivedRow: BodyRow = {
    variant: 'derived',
    cells: [
      { v: 'Jumlah Mahasiswa Aktif', kind: 'text', align: 'left' },
      aktifCell(aktif[ctx.period.ts2.id]?.totalAktif),
      aktifCell(aktif[ctx.period.ts1.id]?.totalAktif),
      aktifCell(aktif[ctx.period.ts.id]?.totalAktif),
      { v: null, kind: 'text', align: 'left' },
    ],
  };

  const subheaderRow: BodyRow = {
    variant: 'subheader',
    cells: [
      { v: 'Bentuk Pembelajaran', kind: 'text', align: 'left' },
      { v: 'Jumlah mahasiswa untuk setiap bentuk pembelajaran', kind: 'text', align: 'center', colSpan: 3 },
      { v: null, kind: 'text', align: 'left' },
    ],
  };

  const verified = sorted.filter((record) => record.status === 'verified');
  const verifiedIds = new Set(verified.map((record) => record.id));
  const columnValues = (yearId: string): (number | null)[] => [...verifiedIds].map((id) => amountsByEntry.get(id)?.get(yearId) ?? null);

  const jumlahTs2 = sumCells(columnValues(ctx.period.ts2.id));
  const jumlahTs1 = sumCells(columnValues(ctx.period.ts1.id));
  const jumlahTs = sumCells(columnValues(ctx.period.ts.id));

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Tahun Akademik' }, ...buildTsHeader(ctx.period, 'ts2_ts'), { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows: [derivedRow, subheaderRow, ...dataRows],
    footer: [
      { label: 'Jumlah', labelColSpan: 1, cells: [jumlahTs2, jumlahTs1, jumlahTs, { v: null, kind: 'text', align: 'left' }] },
      {
        label: 'Persentase',
        labelColSpan: 1,
        cells: [
          percentOf(jumlahTs2.v as number | null, aktif[ctx.period.ts2.id]?.totalAktif),
          percentOf(jumlahTs1.v as number | null, aktif[ctx.period.ts1.id]?.totalAktif),
          percentOf(jumlahTs.v as number | null, aktif[ctx.period.ts.id]?.totalAktif),
          { v: null, kind: 'text', align: 'left' },
        ],
      },
    ],
    notes: [],
  };
}
