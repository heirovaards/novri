import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { PeriodAttachmentKind } from '@shared/constants/period-attachment-kinds';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { fileTable } from '../../../db/tables/file.table';
import { periodAttachmentTable } from '../../../db/tables/period-attachment.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import { tridharmaDanaTable } from '../../../db/tables/tridharma-dana.table';
import { tridharmaDosenTable } from '../../../db/tables/tridharma-dosen.table';
import { tridharmaMahasiswaTable } from '../../../db/tables/tridharma-mahasiswa.table';
import { tridharmaTable } from '../../../db/tables/tridharma.table';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildEvidenceCell } from './build-evidence-cell';
import { buildTsHeader } from './build-ts-header';
import { loadEntryEvidenceMap } from './load-entry-evidence-map';
import { sumCells } from './sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 11;

export type TridharmaTableLabels = {
  code: string;
  roadmapKind: PeriodAttachmentKind;
  dtprColumnLabel: string;
  judulColumnLabel: string;
  jenisHibahColumnLabel: string;
  sumberColumnLabel: string;
  jumlahJenisHibahFooterLabel: string;
  jumlahRowsFooterLabel: string;
  /**
   * PRD §8.22's footer order (distinct-Jenis-Hibah count before row count) differs from §8.28's
   * (row count before distinct-Jenis-Hibah count) — the two counts are swapped, not just
   * relabelled. Defaults to the existing 3.A.2 order so every call site that predates this field
   * renders byte-identical output.
   */
  footerOrder?: 'jenisHibahFirst' | 'rowsFirst';
};

const LINGKUP_LABEL: Record<'L' | 'N' | 'I', string> = { L: 'L', N: 'N', I: 'I' };

/**
 * The shared body of Tabel 3.A.2 Penelitian and 4.A.2 PkM (PRD §8.22/§8.28) — one `tridharma` row
 * per `kind`, with its Ketua, Jenis Hibah label, Mahasiswa count, Pendanaan per year and evidence
 * all joined in, the same "one shared body, two thin registered compilers" shape
 * `compileDanaTable` already uses for 1.A.2/1.A.3.
 *
 * "A research item appears when it has funding entered for at least one of TS-2..TS" (PRD §8.22):
 * a row with zero `tridharma_dana` rows is filtered out entirely, not shown with blank Pendanaan
 * cells — in practice this never actually excludes a `verified`/`submitted` row, since V-17a
 * already blocks "Ajukan" without funding, but the filter stays as the literal PRD rule rather
 * than relying on that rule never changing.
 *
 * Footers ("Jumlah Dana" per year, the distinct-Jenis-Hibah count, the row count) are computed
 * from **verified** rows only in both modes (TRD §15.2 rule 2), the same as every other table's
 * footer. Order: Ketua A–Z, then Judul.
 */
export async function compileTridharmaTable(tx: typeof db | Tx, ctx: CompileCtx, kind: 'penelitian' | 'pkm', labels: TridharmaTableLabels): Promise<CompiledTableCore> {
  const definition = getTableDefinition(labels.code);
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: tridharmaTable.id,
      status: tridharmaTable.status,
      judul: tridharmaTable.judul,
      jenisHibahId: tridharmaTable.jenisHibahId,
      jenisHibahLabel: refOptionTable.label,
      sumberLingkup: tridharmaTable.sumberLingkup,
      durasiTahun: tridharmaTable.durasiTahun,
      ketuaDosenId: tridharmaDosenTable.dosenId,
      ketuaNama: dosenTable.nama,
    })
    .from(tridharmaTable)
    .innerJoin(tridharmaDosenTable, and(eq(tridharmaDosenTable.tridharmaId, tridharmaTable.id), eq(tridharmaDosenTable.peran, 'ketua')))
    .innerJoin(dosenTable, eq(dosenTable.id, tridharmaDosenTable.dosenId))
    .leftJoin(refOptionTable, eq(refOptionTable.id, tridharmaTable.jenisHibahId))
    .where(and(eq(tridharmaTable.prodiId, ctx.prodiId), eq(tridharmaTable.kind, kind), isNull(tridharmaTable.deletedAt), inArray(tridharmaTable.status, statuses)))
    .orderBy(asc(dosenTable.nama), asc(tridharmaTable.judul));

  const ids = records.map((record) => record.id);

  const [danaRows, mahasiswaRows, evidenceMap] = await Promise.all([
    ids.length === 0
      ? Promise.resolve([])
      : tx.select({ tridharmaId: tridharmaDanaTable.tridharmaId, academicYearId: tridharmaDanaTable.academicYearId, amountRp: tridharmaDanaTable.amountRp }).from(tridharmaDanaTable).where(inArray(tridharmaDanaTable.tridharmaId, ids)),
    ids.length === 0 ? Promise.resolve([]) : tx.select({ tridharmaId: tridharmaMahasiswaTable.tridharmaId }).from(tridharmaMahasiswaTable).where(inArray(tridharmaMahasiswaTable.tridharmaId, ids)),
    loadEntryEvidenceMap(tx, 'tridharma', ids),
  ]);

  const amountsByTridharma = new Map<string, Map<string, number>>();
  for (const dana of danaRows) {
    const byYear = amountsByTridharma.get(dana.tridharmaId) ?? new Map<string, number>();
    byYear.set(dana.academicYearId, dana.amountRp);
    amountsByTridharma.set(dana.tridharmaId, byYear);
  }

  const mahasiswaCountByTridharma = new Map<string, number>();
  for (const row of mahasiswaRows) mahasiswaCountByTridharma.set(row.tridharmaId, (mahasiswaCountByTridharma.get(row.tridharmaId) ?? 0) + 1);

  // PRD §8.22: a row with no funding entered at all does not appear.
  const funded = records.filter((record) => (amountsByTridharma.get(record.id)?.size ?? 0) > 0);

  const moneyCell = (amount: number | undefined): Cell => ({ v: amount ?? null, kind: 'money_juta', align: 'right' });

  const rows: BodyRow[] = funded.map((record, index) => {
    const byYear = amountsByTridharma.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'tridharma', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.ketuaNama, kind: 'text', align: 'left' },
        { v: record.judul, kind: 'text', align: 'left' },
        { v: mahasiswaCountByTridharma.get(record.id) ?? 0, kind: 'int', align: 'right' },
        { v: record.jenisHibahLabel, kind: 'text', align: 'left' },
        { v: record.sumberLingkup ? LINGKUP_LABEL[record.sumberLingkup] : null, kind: 'text', align: 'center' },
        { v: record.durasiTahun, kind: 'int', align: 'right' },
        moneyCell(byYear?.get(ctx.period.ts2.id)),
        moneyCell(byYear?.get(ctx.period.ts1.id)),
        moneyCell(byYear?.get(ctx.period.ts.id)),
        buildEvidenceCell(files),
      ],
    };
  });

  const verified = funded.filter((record) => record.status === 'verified');
  const yearValues = (academicYearId: string): (number | null)[] => verified.map((record) => amountsByTridharma.get(record.id)?.get(academicYearId) ?? null);
  const jumlahJenisHibah = new Set(verified.map((record) => record.jenisHibahId).filter((id): id is string => id !== null)).size;

  const [roadmap] = await tx
    .select({ name: fileTable.originalName, fileId: fileTable.id })
    .from(periodAttachmentTable)
    .innerJoin(fileTable, eq(fileTable.id, periodAttachmentTable.fileId))
    .where(and(eq(periodAttachmentTable.periodId, ctx.period.id), eq(periodAttachmentTable.kind, labels.roadmapKind)))
    .limit(1);
  const roadmapCell: Cell = roadmap ? { v: roadmap.name, kind: 'evidence', align: 'left', evidence: [{ fileId: roadmap.fileId, name: roadmap.name }] } : { v: 'Belum diunggah', kind: 'text', align: 'left' };

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    preamble: [{ label: 'Roadmap', cell: roadmapCell }],
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: labels.dtprColumnLabel, rowSpan: 2 },
        { label: labels.judulColumnLabel, rowSpan: 2 },
        { label: 'Jumlah Mahasiswa yang Terlibat', rowSpan: 2 },
        { label: labels.jenisHibahColumnLabel, rowSpan: 2 },
        { label: labels.sumberColumnLabel, rowSpan: 2 },
        { label: 'Durasi (tahun)', rowSpan: 2 },
        { label: 'Pendanaan (Rp Juta)', colSpan: 3 },
        { label: 'Link Bukti', rowSpan: 2 },
      ],
      buildTsHeader(ctx.period, 'ts2_ts'),
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [
      {
        label: 'Jumlah Dana',
        labelColSpan: 7,
        cells: [sumCells(yearValues(ctx.period.ts2.id), 'money_juta'), sumCells(yearValues(ctx.period.ts1.id), 'money_juta'), sumCells(yearValues(ctx.period.ts.id), 'money_juta'), { v: null, kind: 'text', align: 'left' }],
      },
      ...(labels.footerOrder === 'rowsFirst'
        ? [
            { label: labels.jumlahRowsFooterLabel, labelColSpan: 10, cells: [{ v: verified.length, kind: 'int' as const, align: 'right' as const, bold: true }] },
            { label: labels.jumlahJenisHibahFooterLabel, labelColSpan: 10, cells: [{ v: jumlahJenisHibah, kind: 'int' as const, align: 'right' as const, bold: true }] },
          ]
        : [
            { label: labels.jumlahJenisHibahFooterLabel, labelColSpan: 10, cells: [{ v: jumlahJenisHibah, kind: 'int' as const, align: 'right' as const, bold: true }] },
            { label: labels.jumlahRowsFooterLabel, labelColSpan: 10, cells: [{ v: verified.length, kind: 'int' as const, align: 'right' as const, bold: true }] },
          ]),
    ],
    notes: ['L: Lokal/Wilayah, N: Nasional, I : Internasional'],
  };
}
