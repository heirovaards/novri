import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { rekognisiTable } from '../../db/tables/rekognisi.table';
import { rekognisiTahunTable } from '../../db/tables/rekognisi-tahun.table';
import { loadVerifiedLulusan } from '../../features/kriteria-2/lib/load-verified-lulusan';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { buildTsHeader } from './helpers/build-ts-header';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';
import { percentOf } from './helpers/percent-of';
import { sumCells } from './helpers/sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 6; // Sumber Rekognisi · Jenis Pengakuan Lulusan (Rekognisi) · TS-2 · TS-1 · TS · Link Bukti

type Record_ = {
  id: string;
  status: EntryStatus;
  sumberId: string | null;
  sumberCustom: string | null;
  jenisPengakuan: string | null;
  refLabel: string | null;
  refSort: number | null;
};

/**
 * Tabel 2.D Rekognisi dan Apresiasi Kompetensi Lulusan (PRD §8.20). Self-contained rather than
 * built on `compileDanaTable`: this table carries a two-column key (Sumber + Jenis Pengakuan) and
 * a three-line footer `compileDanaTable` has no shape for, so it borrows that helper's
 * ref-then-custom row-ordering idea inline instead of importing it, same reasoning
 * `compileTable2cFleksibilitasPembelajaran` gives for not sharing a "two near-duplicate
 * compilers" helper.
 *
 * Rows order Sumber first (`ref_option.sort`, then "Lainnya" labels alphabetically — the same
 * split `compileDanaTable` uses), then Jenis Pengakuan A–Z **within** an equal Sumber — the one
 * way two rows can repeat a key, since PRD §8.20 asks for no uniqueness here (no `unique-keys.ts`
 * entry for `rekognisi`, unlike `fleksibilitas`/`mhs_asal`'s V-22).
 *
 * Footer: "Jumlah Rekognisi" sums each year column from **verified** rows only in both modes
 * (TRD §15.2 rule 2); "Jumlah Lulusan" reads `loadVerifiedLulusan` — the cross-table reader, since
 * this is *another* table's data, unlike 2.B.4/2.B.5's own compilers reading `lulusanTable`
 * directly; "Persentase" divides the two per year via `percentOf`, which already renders `null`
 * ("—") for a zero or missing divisor rather than Infinity.
 */
export async function compileTable2dRekognisiLulusan(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.D');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records: Record_[] = await tx
    .select({
      id: rekognisiTable.id,
      status: rekognisiTable.status,
      sumberId: rekognisiTable.sumberId,
      sumberCustom: rekognisiTable.sumberCustom,
      jenisPengakuan: rekognisiTable.jenisPengakuan,
      refLabel: refOptionTable.label,
      refSort: refOptionTable.sort,
    })
    .from(rekognisiTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, rekognisiTable.sumberId))
    .where(and(eq(rekognisiTable.prodiId, ctx.prodiId), isNull(rekognisiTable.deletedAt), inArray(rekognisiTable.status, statuses)))
    .orderBy(refOptionTable.sort, rekognisiTable.sumberCustom);

  const ids = records.map((record) => record.id);
  const years =
    ids.length === 0
      ? []
      : await tx.select({ rekognisiId: rekognisiTahunTable.rekognisiId, academicYearId: rekognisiTahunTable.academicYearId, jumlah: rekognisiTahunTable.jumlah }).from(rekognisiTahunTable).where(inArray(rekognisiTahunTable.rekognisiId, ids));

  const amountsByEntry = new Map<string, Map<string, number>>();
  for (const year of years) {
    const byYear = amountsByEntry.get(year.rekognisiId) ?? new Map<string, number>();
    byYear.set(year.academicYearId, year.jumlah);
    amountsByEntry.set(year.rekognisiId, byYear);
  }

  const evidenceMap = await loadEntryEvidenceMap(tx, 'rekognisi', ids);

  // Reference rows are already ordered by `ref_option.sort` from the query (0 keeps that stable
  // order between two *different* reference options); within the same Sumber Jenis Pengakuan
  // breaks the tie. Custom labels sort alphabetically among themselves, then by Jenis Pengakuan.
  const sorted = [...records].sort((a, b) => {
    if (a.sumberId && b.sumberId) return a.sumberId === b.sumberId ? (a.jenisPengakuan ?? '').localeCompare(b.jenisPengakuan ?? '') : 0;
    if (a.sumberId && !b.sumberId) return -1;
    if (!a.sumberId && b.sumberId) return 1;
    const customOrder = (a.sumberCustom ?? '').localeCompare(b.sumberCustom ?? '');
    if (customOrder !== 0) return customOrder;
    return (a.jenisPengakuan ?? '').localeCompare(b.jenisPengakuan ?? '');
  });

  const intCell = (value: number | undefined): Cell => ({ v: value ?? null, kind: 'int', align: 'right' });

  const rows: BodyRow[] = sorted.map((record) => {
    const byYear = amountsByEntry.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'rekognisi', id: record.id, status: record.status },
      cells: [
        { v: record.refLabel ?? record.sumberCustom ?? null, kind: 'text', align: 'left' },
        { v: record.jenisPengakuan, kind: 'text', align: 'left' },
        intCell(byYear?.get(ctx.period.ts2.id)),
        intCell(byYear?.get(ctx.period.ts1.id)),
        intCell(byYear?.get(ctx.period.ts.id)),
        buildEvidenceCell(files),
      ],
    };
  });

  const verifiedIds = records.filter((record) => record.status === 'verified').map((record) => record.id);
  const columnValues = (yearId: string): (number | null)[] => verifiedIds.map((id) => amountsByEntry.get(id)?.get(yearId) ?? null);

  const jumlahRekognisiByYear = {
    ts2: sumCells(columnValues(ctx.period.ts2.id)),
    ts1: sumCells(columnValues(ctx.period.ts1.id)),
    ts: sumCells(columnValues(ctx.period.ts.id)),
  };

  const verifiedLulusan = await loadVerifiedLulusan(tx, ctx.prodiId, [ctx.period.ts2.id, ctx.period.ts1.id, ctx.period.ts.id]);
  const jumlahLulusanCell = (yearId: string): Cell => {
    const entry = verifiedLulusan[yearId];
    return { v: entry ? entry.jumlahLulusan : null, kind: 'int', align: 'right', bold: true };
  };
  const jumlahLulusanByYear = { ts2: jumlahLulusanCell(ctx.period.ts2.id), ts1: jumlahLulusanCell(ctx.period.ts1.id), ts: jumlahLulusanCell(ctx.period.ts.id) };

  const blankCell: Cell = { v: null, kind: 'text', align: 'left' };

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'Sumber Rekognisi', rowSpan: 2 },
        { label: 'Jenis Pengakuan Lulusan (Rekognisi)', rowSpan: 2 },
        { label: 'Tahun Akademik', colSpan: 3 },
        { label: 'Link Bukti', rowSpan: 2 },
      ],
      buildTsHeader(ctx.period, 'ts2_ts'),
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      { label: 'Jumlah Rekognisi', labelColSpan: 2, cells: [jumlahRekognisiByYear.ts2, jumlahRekognisiByYear.ts1, jumlahRekognisiByYear.ts, blankCell] },
      { label: 'Jumlah Lulusan', labelColSpan: 2, cells: [jumlahLulusanByYear.ts2, jumlahLulusanByYear.ts1, jumlahLulusanByYear.ts, blankCell] },
      {
        label: 'Persentase',
        labelColSpan: 2,
        cells: [
          percentOf(jumlahRekognisiByYear.ts2.v as number | null, jumlahLulusanByYear.ts2.v as number | null),
          percentOf(jumlahRekognisiByYear.ts1.v as number | null, jumlahLulusanByYear.ts1.v as number | null),
          percentOf(jumlahRekognisiByYear.ts.v as number | null, jumlahLulusanByYear.ts.v as number | null),
          blankCell,
        ],
      },
    ],
    notes: [],
  };
}
