import { and, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { visiMisiTable } from '../../db/tables/visi-misi.table';
import { getTableDefinition } from '../registry/get-table-definition';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

const COLUMN_COUNT = 3;

function textCell(value: string | null | undefined): Cell {
  return { v: value ?? null, kind: 'text', align: 'left' };
}

/**
 * Tabel 6 Kesesuaian Visi, Misi (PRD §8.34) — self-contained, the first table shaped as a fixed
 * label/value grid rather than a list of rows, same class as `compileIdentitasPengusul`'s own
 * "always print the fixed layout" rule: the four rows always render, with "—" standing in for an
 * absent value, even when no row qualifies for the current mode (export: verified only).
 *
 * No column-number row and no footer (PRD §8.34 names neither). Line breaks inside each text are
 * preserved as typed — `OfficialTable`'s own cell rendering already applies
 * `whitespace-pre-line` to every cell, so nothing here needs to re-encode them.
 */
export async function compileTable6VisiMisi(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('6');
  const statuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['verified', 'submitted'];

  const [record] = await tx
    .select()
    .from(visiMisiTable)
    .where(and(eq(visiMisiTable.prodiId, ctx.prodiId), eq(visiMisiTable.periodId, ctx.period.id), isNull(visiMisiTable.deletedAt), inArray(visiMisiTable.status, statuses)))
    .limit(1);

  const entry: BodyRow['entry'] | undefined = record ? { entityType: 'visi_misi', id: record.id, status: record.status as EntryStatus } : undefined;

  const rows: BodyRow[] = [
    { variant: 'subheader', cells: [textCell('Visi PT'), textCell('Visi UPPS'), textCell('Visi Keilmuan PS')] },
    { variant: 'data', ...(entry ? { entry } : {}), cells: [textCell(record?.visiPt), textCell(record?.visiUpps), textCell(record?.visiKeilmuanPs)] },
    { variant: 'subheader', cells: [textCell('Misi PT'), textCell('Misi UPPS'), textCell(null)] },
    { variant: 'data', ...(entry ? { entry } : {}), cells: [textCell(record?.misiPt), textCell(record?.misiUpps), textCell(null)] },
  ];

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [],
    columnCount: COLUMN_COUNT,
    rows,
    footer: [],
    notes: [],
  };
}
