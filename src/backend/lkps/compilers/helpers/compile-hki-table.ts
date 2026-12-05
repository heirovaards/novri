import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildEvidenceCell } from './build-evidence-cell';
import { buildTsHeader } from './build-ts-header';
import { buildYearRank } from './build-year-rank';
import { loadEntryEvidenceMap } from './load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 8;
const CODE: Record<'penelitian' | 'pkm', string> = { penelitian: '3.C.3', pkm: '4.C.3' };

/**
 * The shared body of Tabel 3.C.3 Perolehan HKI (Granted) and 4.C.3's own twin (PRD §8.26/§8.31) —
 * one `hki` row per `kind`. "Tahun Perolehan" is a single `year`-anchored column, printed as a
 * checkmark against whichever of TS-2/TS-1/TS it matches (PRD's own "Beri Tanda √"), the same
 * shape `table-2b1-isi-pembelajaran.compiler.ts` already uses for a per-column check. Order:
 * Tahun, then Judul.
 */
export async function compileHkiTable(tx: typeof db | Tx, ctx: CompileCtx, kind: 'penelitian' | 'pkm'): Promise<CompiledTableCore> {
  const definition = getTableDefinition(CODE[kind]);
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: hkiTable.id,
      status: hkiTable.status,
      judul: hkiTable.judul,
      jenisLabel: refOptionTable.label,
      dosenNama: dosenTable.nama,
      academicYearId: hkiTable.academicYearId,
    })
    .from(hkiTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, hkiTable.jenisId))
    .innerJoin(dosenTable, eq(dosenTable.id, hkiTable.dosenId))
    .where(and(eq(hkiTable.prodiId, ctx.prodiId), eq(hkiTable.kind, kind), isNull(hkiTable.deletedAt), inArray(hkiTable.status, statuses)))
    .orderBy(buildYearRank(hkiTable.academicYearId, ctx.period), asc(hkiTable.judul));

  const ids = records.map((record) => record.id);
  const evidenceMap = await loadEntryEvidenceMap(tx, 'hki', ids);

  const checkCell = (checked: boolean): Cell => ({ v: checked ? '√' : null, kind: 'check', align: 'center' });

  const rows: BodyRow[] = records.map((record, index) => {
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'hki', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.judul, kind: 'text', align: 'left' },
        { v: record.jenisLabel, kind: 'text', align: 'left' },
        { v: record.dosenNama, kind: 'text', align: 'left' },
        checkCell(record.academicYearId === ctx.period.ts2.id),
        checkCell(record.academicYearId === ctx.period.ts1.id),
        checkCell(record.academicYearId === ctx.period.ts.id),
        buildEvidenceCell(files),
      ],
    };
  });

  const verified = records.filter((record) => record.status === 'verified');
  const countFor = (academicYearId: string): Cell => ({ v: verified.filter((record) => record.academicYearId === academicYearId).length, kind: 'int', align: 'center', bold: true });

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [{ label: 'No.', rowSpan: 2 }, { label: 'Judul', rowSpan: 2 }, { label: 'Jenis HKI', rowSpan: 2 }, { label: 'Nama DTPR', rowSpan: 2 }, { label: 'Tahun Perolehan (Beri Tanda √)', colSpan: 3 }, { label: 'Link Bukti', rowSpan: 2 }],
      buildTsHeader(ctx.period, 'ts2_ts'),
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [{ label: 'Jumlah HKI', labelColSpan: 4, cells: [countFor(ctx.period.ts2.id), countFor(ctx.period.ts1.id), countFor(ctx.period.ts.id), { v: null, kind: 'text', align: 'left' }] }],
    notes: [],
  };
}
