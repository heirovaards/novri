import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { refOptionTable } from '../../db/tables/ref-option.table';
import { tataKelolaTable } from '../../db/tables/tata-kelola.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 6; // No. · Jenis Tata Kelola · Nama Sistem Informasi · Akses · Unit Kerja/SDM Pengelola · Link Bukti

const AKSES_LABEL: Record<'lokal' | 'internet', string> = { lokal: 'Lokal', internet: 'Internet' };

/**
 * Tabel 5.1 Sistem Tata Kelola (PRD §8.32) — self-contained, no twin table to share a helper
 * with. No footer (PRD §8.32 names none, same as 3.A.1/4.A.1/5.2). Order: reference-list order of
 * Jenis (`ref_option.sort`), then Nama Sistem A–Z — several rows may share one Jenis, by design
 * (PRD §8.32's own note; confirmed absent from `unique-keys.ts`'s V-22 map).
 */
export async function compileTable51TataKelola(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('5.1');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select({
      id: tataKelolaTable.id,
      status: tataKelolaTable.status,
      jenisCustom: tataKelolaTable.jenisCustom,
      namaSistem: tataKelolaTable.namaSistem,
      akses: tataKelolaTable.akses,
      unitPengelola: tataKelolaTable.unitPengelola,
      refLabel: refOptionTable.label,
    })
    .from(tataKelolaTable)
    .leftJoin(refOptionTable, eq(refOptionTable.id, tataKelolaTable.jenisId))
    .where(and(eq(tataKelolaTable.prodiId, ctx.prodiId), isNull(tataKelolaTable.deletedAt), inArray(tataKelolaTable.status, statuses)))
    .orderBy(asc(refOptionTable.sort), asc(tataKelolaTable.namaSistem));

  const ids = records.map((record) => record.id);
  const evidenceMap = await loadEntryEvidenceMap(tx, 'tata_kelola', ids);

  const rows: BodyRow[] = records.map((record, index) => {
    const files = evidenceMap.get(record.id)?.bukti ?? [];

    return {
      variant: 'data',
      entry: { entityType: 'tata_kelola', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: index + 1, kind: 'int', align: 'center' },
        { v: record.refLabel ?? record.jenisCustom, kind: 'text', align: 'left' },
        { v: record.namaSistem, kind: 'text', align: 'left' },
        { v: record.akses ? AKSES_LABEL[record.akses] : null, kind: 'text', align: 'center' },
        { v: record.unitPengelola, kind: 'text', align: 'left' },
        buildEvidenceCell(files),
      ],
    };
  });

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'No.' }, { label: 'Jenis Tata Kelola' }, { label: 'Nama Sistem Informasi' }, { label: 'Akses' }, { label: 'Unit Kerja/SDM Pengelola' }, { label: 'Link Bukti' }]],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: [],
  };
}
