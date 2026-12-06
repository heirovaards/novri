import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../../db/client';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import type { PrasaranaUsage } from '../../../features/prasarana/queries/list-prasarana-by-usage.query';
import { getTableDefinition } from '../../registry/get-table-definition';
import { buildEvidenceCell } from './build-evidence-cell';
import { loadEntryEvidenceMap } from './load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 7;

const USAGE_COLUMN: Record<PrasaranaUsage, AnyColumn> = {
  penelitian: prasaranaTable.usePenelitian,
  pkm: prasaranaTable.usePkm,
  pendidikan: prasaranaTable.usePendidikan,
};

const KEPEMILIKAN_LABEL: Record<'M' | 'W', string> = { M: 'M', W: 'W' };
const LISENSI_LABEL: Record<'L' | 'P' | 'T', string> = { L: 'L', P: 'P', T: 'T' };

/**
 * The instrument's own notes, which differ slightly in wording between the three tables this one
 * shared `prasarana` row feeds (PRD §8.21, §8.27, §8.33).
 */
const USAGE_NOTES: Record<PrasaranaUsage, string[]> = {
  penelitian: ['Prasarana diisi nama laboratorium.', 'Perangkat yang dimiliki diisi perangkat keras, perangkat lunak, bandwidth, device, tool dan lain-lain.'],
  pkm: ['Prasarana diisi nama laboratorium, nama bengkel dan lain-lain.', 'Perangkat yang dimiliki diisi perangkat keras, perangkat lunak, bandwidth, device, tool dan lain-lain.'],
  pendidikan: [
    'Prasarana diisi prasarana untuk pembelajaran, misal: ruang kelas, nama laboratorium, ruang perpustakaan/ruang baca, dsb.',
    'Perangkat yang dimiliki diisi perangkat keras, perangkat lunak, bandwidth, device, tool dan bahan pustaka, dll.',
  ],
};

const USAGE_CODE: Record<PrasaranaUsage, string> = { penelitian: '3.A.1', pkm: '4.A.1', pendidikan: '5.2' };

/**
 * The shared body of Tabel 3.A.1, 4.A.1 and 5.2 — one `prasarana` row with up to three usage
 * booleans ticked (PRD §8.21), each table filtering on its own boolean exactly like
 * `compileDanaTable` filters on `kind`. No footer (PRD §8.21/§8.27 name none) and no "No." column
 * — the instrument's own "Official columns" list for 3.A.1/4.A.1 starts at "Nama Prasarana",
 * unlike every table in Criterion 3 that follows it. Order: Nama A–Z.
 */
export async function compilePrasaranaTable(tx: typeof db | Tx, ctx: CompileCtx, usage: PrasaranaUsage): Promise<CompiledTableCore> {
  const code = USAGE_CODE[usage];
  const definition = getTableDefinition(code);
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select()
    .from(prasaranaTable)
    .where(and(eq(prasaranaTable.prodiId, ctx.prodiId), eq(USAGE_COLUMN[usage], true), isNull(prasaranaTable.deletedAt), inArray(prasaranaTable.status, statuses)))
    .orderBy(asc(prasaranaTable.nama));

  const ids = records.map((record) => record.id);
  const evidenceMap = await loadEntryEvidenceMap(tx, 'prasarana', ids);

  const rows: BodyRow[] = records.map((record) => {
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'prasarana', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: record.nama, kind: 'text', align: 'left' },
        { v: record.dayaTampung, kind: 'int', align: 'right' },
        { v: record.luasM2 === null ? null : Number(record.luasM2), kind: 'dec', align: 'right' },
        { v: record.kepemilikan ? KEPEMILIKAN_LABEL[record.kepemilikan] : null, kind: 'text', align: 'center' },
        { v: record.lisensi ? LISENSI_LABEL[record.lisensi] : null, kind: 'text', align: 'center' },
        { v: record.perangkat, kind: 'text', align: 'left' },
        buildEvidenceCell(files),
      ] as Cell[],
    };
  });

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'Nama Prasarana' }, { label: 'Daya Tampung' }, { label: 'Luas Ruang (m²)' }, { label: 'M/W' }, { label: 'L/P/T' }, { label: 'Perangkat' }, { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: USAGE_NOTES[usage],
  };
}
