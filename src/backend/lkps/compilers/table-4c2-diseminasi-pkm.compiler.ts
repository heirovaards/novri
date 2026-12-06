import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { diseminasiTable } from '../../db/tables/diseminasi.table';
import { dosenTable } from '../../db/tables/dosen.table';
import { tridharmaTable } from '../../db/tables/tridharma.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { buildTsHeader } from './helpers/build-ts-header';
import { buildYearRank } from './helpers/build-year-rank';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 8; // No. · Nama DTPR (Ketua) · Judul · Diseminasi Hasil PkM (L/N/I) · 3 Tahun Akademik (√) · Link Bukti

/**
 * Tabel 4.C.2 Diseminasi Hasil PkM (PRD §8.30) — self-contained, no twin table to share a helper
 * with (same class as 3.A.3 Pengembangan DTPR). One row per Diseminasi entry, laid out on
 * `compileTable3c2Publikasi`'s per-row year-check shape rather than 3.A.3's grouped one: like
 * Publikasi, `diseminasi.anchor` is `'year'` and each row is its own line, never merged with
 * another. "Nama DTPR (Ketua)" is read off `diseminasiTable.ownerDosenId` directly — always the
 * linked PkM's current Ketua by construction (`getTridharmaKetua` at save time,
 * `updatePkmAction`'s cascade afterwards), so no separate join through `tridharma_dosen` is
 * needed here just to display it. Order: Nama DTPR, then Judul, then Tahun (PRD §8.30).
 */
export async function compileTable4c2DiseminasiPkm(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('4.C.2');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: diseminasiTable.id,
      status: diseminasiTable.status,
      tridharmaId: diseminasiTable.tridharmaId,
      pkmJudul: tridharmaTable.judul,
      dosenNama: dosenTable.nama,
      lingkup: diseminasiTable.lingkup,
      academicYearId: diseminasiTable.academicYearId,
    })
    .from(diseminasiTable)
    .innerJoin(tridharmaTable, eq(tridharmaTable.id, diseminasiTable.tridharmaId))
    .innerJoin(dosenTable, eq(dosenTable.id, diseminasiTable.ownerDosenId))
    .where(and(eq(diseminasiTable.prodiId, ctx.prodiId), isNull(diseminasiTable.deletedAt), inArray(diseminasiTable.status, statuses)))
    .orderBy(asc(dosenTable.nama), asc(tridharmaTable.judul), buildYearRank(diseminasiTable.academicYearId, ctx.period));

  const ids = records.map((record) => record.id);
  const evidenceMap = await loadEntryEvidenceMap(tx, 'diseminasi', ids);

  const checkCell = (checked: boolean): Cell => ({ v: checked ? '√' : null, kind: 'check', align: 'center' });

  const rows: BodyRow[] = records.map((record, index) => {
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'diseminasi', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.dosenNama, kind: 'text', align: 'left' },
        { v: record.pkmJudul, kind: 'text', align: 'left' },
        { v: record.lingkup, kind: 'text', align: 'center' },
        checkCell(record.academicYearId === ctx.period.ts2.id),
        checkCell(record.academicYearId === ctx.period.ts1.id),
        checkCell(record.academicYearId === ctx.period.ts.id),
        buildEvidenceCell(files),
      ],
    };
  });

  const verified = records.filter((record) => record.status === 'verified');
  const intCell = (value: number): Cell => ({ v: value === 0 ? null : value, kind: 'int', align: 'right', bold: true });
  const singleValueFooter = (label: string, value: number) => ({ label, labelColSpan: 7, cells: [intCell(value)] });

  const jumlahJudulPkm = new Set(verified.map((record) => record.tridharmaId)).size;
  const countByLingkup = (lingkup: 'L' | 'N' | 'I'): number => verified.filter((record) => record.lingkup === lingkup).length;

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [{ label: 'No.', rowSpan: 2 }, { label: 'Nama DTPR (Ketua)', rowSpan: 2 }, { label: 'Judul', rowSpan: 2 }, { label: 'Diseminasi Hasil PkM', rowSpan: 2 }, { label: 'Tahun Akademik (Beri Tanda √)', colSpan: 3 }, { label: 'Link Bukti', rowSpan: 2 }],
      buildTsHeader(ctx.period, 'ts2_ts'),
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      singleValueFooter('Jumlah Judul PkM', jumlahJudulPkm),
      singleValueFooter('Jumlah Diseminasi Hasil PkM', verified.length),
      singleValueFooter('Jumlah PkM Lokal', countByLingkup('L')),
      singleValueFooter('Jumlah PkM Nasional', countByLingkup('N')),
      singleValueFooter('Jumlah PkM Internasional', countByLingkup('I')),
    ],
    notes: ['L: Lokal/Wilayah, N: Nasional, I : Internasional'],
  };
}
