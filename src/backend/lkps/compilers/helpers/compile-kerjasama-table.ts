import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { kerjasamaDanaTable } from '../../../db/tables/kerjasama-dana.table';
import { kerjasamaTable } from '../../../db/tables/kerjasama.table';
import { mitraTable } from '../../../db/tables/mitra.table';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildEvidenceCell } from './build-evidence-cell';
import { buildTsHeader } from './build-ts-header';
import { loadEntryEvidenceMap } from './load-entry-evidence-map';
import { sumCells } from './sum-cells';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 9;
const CODE: Record<'penelitian' | 'pkm', string> = { penelitian: '3.C.1', pkm: '4.C.1' };
const LINGKUP_LABEL: Record<'L' | 'N' | 'I', string> = { L: 'L', N: 'N', I: 'I' };

/**
 * The shared body of Tabel 3.C.1 Kerjasama Penelitian and 4.C.1 Kerjasama PkM (PRD §8.24/§8.29) —
 * one `kerjasama` row per `kind`. No Ketua/DTPR column at all: PRD §8.24's own "Official columns"
 * list has none, unlike `tridharma`'s twin — "Penanggung Jawab" is tracked on the row
 * (`ownerDosenId`) but never printed. Order: Judul A–Z.
 *
 * §8.29 is "identical to §8.24" for every field and column, but **not** for the second footer:
 * §8.24's "Jumlah Mitra Kerjasama" counts distinct Mitra, §8.29's "Jumlah Kerjasama" counts rows —
 * `kind` (already needed for the table code) picks which one applies.
 */
export async function compileKerjasamaTable(tx: typeof db | Tx, ctx: CompileCtx, kind: 'penelitian' | 'pkm'): Promise<CompiledTableCore> {
  const definition = getTableDefinition(CODE[kind]);
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: kerjasamaTable.id,
      status: kerjasamaTable.status,
      judul: kerjasamaTable.judul,
      mitraId: kerjasamaTable.mitraId,
      mitraNama: mitraTable.nama,
      sumberLingkup: kerjasamaTable.sumberLingkup,
      durasiTahun: kerjasamaTable.durasiTahun,
    })
    .from(kerjasamaTable)
    .leftJoin(mitraTable, eq(mitraTable.id, kerjasamaTable.mitraId))
    .where(and(eq(kerjasamaTable.prodiId, ctx.prodiId), eq(kerjasamaTable.kind, kind), isNull(kerjasamaTable.deletedAt), inArray(kerjasamaTable.status, statuses)))
    .orderBy(asc(kerjasamaTable.judul));

  const ids = records.map((record) => record.id);
  const [danaRows, evidenceMap] = await Promise.all([
    ids.length === 0 ? Promise.resolve([]) : tx.select({ kerjasamaId: kerjasamaDanaTable.kerjasamaId, academicYearId: kerjasamaDanaTable.academicYearId, amountRp: kerjasamaDanaTable.amountRp }).from(kerjasamaDanaTable).where(inArray(kerjasamaDanaTable.kerjasamaId, ids)),
    loadEntryEvidenceMap(tx, 'kerjasama', ids),
  ]);

  const amountsByKerjasama = new Map<string, Map<string, number>>();
  for (const dana of danaRows) {
    const byYear = amountsByKerjasama.get(dana.kerjasamaId) ?? new Map<string, number>();
    byYear.set(dana.academicYearId, dana.amountRp);
    amountsByKerjasama.set(dana.kerjasamaId, byYear);
  }

  // Same PRD rule as `tridharma`: a row with no funding entered at all does not appear.
  const funded = records.filter((record) => (amountsByKerjasama.get(record.id)?.size ?? 0) > 0);

  const moneyCell = (amount: number | undefined): Cell => ({ v: amount ?? null, kind: 'money_juta', align: 'right' });

  const rows: BodyRow[] = funded.map((record, index) => {
    const byYear = amountsByKerjasama.get(record.id);
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'kerjasama', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.judul, kind: 'text', align: 'left' },
        { v: record.mitraNama, kind: 'text', align: 'left' },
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
  const yearValues = (academicYearId: string): (number | null)[] => verified.map((record) => amountsByKerjasama.get(record.id)?.get(academicYearId) ?? null);
  // PRD §8.24's second footer ("Jumlah Mitra Kerjasama") counts distinct Mitra; §8.29's own
  // ("Jumlah Kerjasama") counts rows instead — not a relabelling, a different number. `kind`
  // already determines which PRD section applies, the same way it already picks the table code.
  const secondFooter = kind === 'penelitian' ? { label: 'Jumlah Mitra Kerjasama', value: new Set(verified.map((record) => record.mitraId).filter((id): id is string => id !== null)).size } : { label: 'Jumlah Kerjasama', value: verified.length };

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'No.', rowSpan: 2 },
        { label: 'Judul Kerjasama', rowSpan: 2 },
        { label: 'Mitra Kerja Sama', rowSpan: 2 },
        { label: 'Sumber', rowSpan: 2 },
        { label: 'Durasi (Tahun)', rowSpan: 2 },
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
        labelColSpan: 5,
        cells: [sumCells(yearValues(ctx.period.ts2.id), 'money_juta'), sumCells(yearValues(ctx.period.ts1.id), 'money_juta'), sumCells(yearValues(ctx.period.ts.id), 'money_juta'), { v: null, kind: 'text', align: 'left' }],
      },
      { label: secondFooter.label, labelColSpan: 8, cells: [{ v: secondFooter.value, kind: 'int', align: 'right', bold: true }] },
    ],
    notes: ['L: Lokal/Wilayah, N: Nasional, I : Internasional'],
  };
}
