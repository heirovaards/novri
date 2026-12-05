import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { dosenTable } from '../../db/tables/dosen.table';
import { publikasiTable } from '../../db/tables/publikasi.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { buildTsHeader } from './helpers/build-ts-header';
import { buildYearRank } from './helpers/build-year-rank';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 8; // No. · Nama DTPR · Judul Publikasi · Jenis Publikasi · 3 Tahun Terbit (√) · Link Bukti

const NOTES = [
  '1. IB: Internasional Bereputasi, I: Internasional tidak Bereputasi',
  '2. S1: Jurnal Sinta 1, S2: Jurnal Sinta 2, S3: Jurnal Sinta 3, S4: Jurnal Sinta 4, T: Tidak Terakreditasi',
];

/**
 * Tabel 3.C.2 Publikasi Penelitian (PRD §8.25) — self-contained, unlike 3.A.2/3.C.1/3.C.3: there
 * is no 4.x PkM twin to share a helper with (Criterion 4 has no publication table). "Jenis
 * Publikasi" prints the bare instrument code (PRD's own column heading
 * "(IB/I/S1,S2,S3,S4,T)"), not a looked-up label, since `publikasi.jenis` already stores the code
 * as the DB enum value. "Tahun Terbit" is a single `year`-anchored column, printed as a checkmark
 * against whichever of TS-2/TS-1/TS it matches, the same shape `compileHkiTable` uses for its own
 * "Tahun Perolehan". Order: Nama DTPR, then Tahun, then Judul (PRD §8.25).
 */
export async function compileTable3c2Publikasi(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('3.C.2');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: publikasiTable.id,
      status: publikasiTable.status,
      judul: publikasiTable.judul,
      jenis: publikasiTable.jenis,
      dosenNama: dosenTable.nama,
      academicYearId: publikasiTable.academicYearId,
    })
    .from(publikasiTable)
    .innerJoin(dosenTable, eq(dosenTable.id, publikasiTable.dosenId))
    .where(and(eq(publikasiTable.prodiId, ctx.prodiId), isNull(publikasiTable.deletedAt), inArray(publikasiTable.status, statuses)))
    .orderBy(asc(dosenTable.nama), buildYearRank(publikasiTable.academicYearId, ctx.period), asc(publikasiTable.judul));

  const ids = records.map((record) => record.id);
  const evidenceMap = await loadEntryEvidenceMap(tx, 'publikasi', ids);

  const checkCell = (checked: boolean): Cell => ({ v: checked ? '√' : null, kind: 'check', align: 'center' });

  const rows: BodyRow[] = records.map((record, index) => {
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'publikasi', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.dosenNama, kind: 'text', align: 'left' },
        { v: record.judul, kind: 'text', align: 'left' },
        { v: record.jenis, kind: 'text', align: 'center' },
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
      [{ label: 'No.', rowSpan: 2 }, { label: 'Nama DTPR', rowSpan: 2 }, { label: 'Judul Publikasi', rowSpan: 2 }, { label: 'Jenis Publikasi', rowSpan: 2 }, { label: 'Tahun Terbit (beri tanda √)', colSpan: 3 }, { label: 'Link Bukti', rowSpan: 2 }],
      buildTsHeader(ctx.period, 'ts2_ts'),
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [{ label: 'Jumlah Publikasi', labelColSpan: 4, cells: [countFor(ctx.period.ts2.id), countFor(ctx.period.ts1.id), countFor(ctx.period.ts.id), { v: null, kind: 'text', align: 'left' }] }],
    notes: NOTES,
  };
}
