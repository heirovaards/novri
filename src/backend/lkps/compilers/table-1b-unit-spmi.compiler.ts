import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { spmiUnitTable } from '../../db/tables/spmi-unit.table';
import { getTableDefinition } from '../registry/get-table-definition';
import { buildEvidenceCell } from './helpers/build-evidence-cell';
import { loadEntryEvidenceMap } from './helpers/load-entry-evidence-map';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const CODE = '1.B';
const COLUMN_COUNT = 9;

/** PT < UPPS < PS < Lainnya (PRD §8.10's own order) — not alphabetical, where "Lainnya" would
 * sort before "PS". */
const LEVEL_ORDER: Record<string, number> = { PT: 0, UPPS: 1, PS: 2, Lainnya: 3 };

/**
 * Tabel 1.B Unit SPMI dan SDM (PRD §8.10) — the one official table with three Link Bukti columns,
 * interleaved with the data columns rather than grouped at the end, in the instrument's own order.
 *
 * No footer (PRD §8.10 says so explicitly), unlike most type-E tables in this criterion.
 */
export async function compileTable1bUnitSpmi(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition(CODE);

  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const records = await tx
    .select()
    .from(spmiUnitTable)
    .where(and(eq(spmiUnitTable.prodiId, ctx.prodiId), eq(spmiUnitTable.periodId, ctx.period.id), isNull(spmiUnitTable.deletedAt)));

  const live = records.filter((record) => statuses.includes(record.status));
  const sorted = [...live].sort((a, b) => (LEVEL_ORDER[a.level ?? ''] ?? 99) - (LEVEL_ORDER[b.level ?? ''] ?? 99));

  const evidenceMap = await loadEntryEvidenceMap(tx, 'spmi_unit', sorted.map((record) => record.id));

  const intCell = (value: number | null): Cell => ({ v: value ?? null, kind: 'int', align: 'right' });

  const rows: BodyRow[] = sorted.map((record) => {
    const files = evidenceMap.get(record.id) ?? {};
    const unitLabel = record.level === 'Lainnya' ? (record.levelCustom ?? 'Lainnya') : (record.level ?? null);

    return {
      variant: 'data',
      entry: { entityType: 'spmi_unit', id: record.id, status: record.status as EntryStatus },
      cells: [
        { v: unitLabel, kind: 'text', align: 'left' },
        { v: record.nama, kind: 'text', align: 'left' },
        buildEvidenceCell(files.dokumen_spmi ?? []),
        intCell(record.jumlahAuditor),
        intCell(record.certified),
        intCell(record.nonCertified),
        intCell(record.frekuensiPerTahun),
        buildEvidenceCell(files.bukti_certified ?? []),
        buildEvidenceCell(files.laporan_audit ?? []),
      ],
    };
  });

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [
      [
        { label: 'Unit SPMI' },
        { label: 'Nama Unit SPMI' },
        { label: 'Dokumen SPMI' },
        { label: 'Jumlah Auditor Mutu Internal' },
        { label: 'Certified' },
        { label: 'Non Certified' },
        { label: 'Frekuensi audit/monev per tahun' },
        { label: 'Bukti Certified Auditor' },
        { label: 'Laporan Audit' },
      ],
    ],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: [],
  };
}
