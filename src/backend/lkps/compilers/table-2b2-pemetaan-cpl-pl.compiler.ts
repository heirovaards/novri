import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { BodyRow, Cell, CompileCtx, CompiledTableCore } from '@shared/types/table-model.type';
import type { db } from '../../db/client';
import { cplTable } from '../../db/tables/cpl.table';
import { cplPlTable } from '../../db/tables/cpl-pl.table';
import { kurikulumPemetaanTable } from '../../db/tables/kurikulum-pemetaan.table';
import { profilLulusanTable } from '../../db/tables/profil-lulusan.table';
import { getTableDefinition } from '../registry/get-table-definition';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Tabel 2.B.2 Pemetaan CPL-PL (PRD §8.15): rows are active CPL, columns active PL, both ordered by
 * Kode. Row/column structure always renders from master data; only the mapping content (the
 * checkmarks) is gated by the shared `kurikulum_pemetaan` record's status — the phase file's own
 * wording is "shows **mappings** only when...", not "shows rows only when...", and the row list
 * is master data independent of the one shared workflow status (leader's ruling, workgroup thread
 * msg #75, matching 2.B.1/2.B.3's same reading). A row carries `entry` whenever that record
 * exists at all, any status, so `OfficialTable`'s existing unverified-italic/status-badge marking
 * reflects the record's real state even while still `draft`.
 */
export async function compileTable2b2PemetaanCplPl(tx: typeof db | Tx, ctx: CompileCtx): Promise<CompiledTableCore> {
  const definition = getTableDefinition('2.B.2');
  const allowedStatuses: EntryStatus[] = ctx.mode === 'export' ? ['verified'] : ['submitted', 'verified'];

  const [mapping, cplRows, plColumns] = await Promise.all([
    tx
      .select()
      .from(kurikulumPemetaanTable)
      .where(and(eq(kurikulumPemetaanTable.periodId, ctx.period.id), isNull(kurikulumPemetaanTable.deletedAt)))
      .limit(1)
      .then(([row]) => row),
    tx
      .select({ id: cplTable.id, kode: cplTable.kode })
      .from(cplTable)
      .where(and(eq(cplTable.prodiId, ctx.prodiId), isNull(cplTable.archivedAt)))
      .orderBy(asc(cplTable.kode)),
    tx
      .select({ id: profilLulusanTable.id, kode: profilLulusanTable.kode })
      .from(profilLulusanTable)
      .where(and(eq(profilLulusanTable.prodiId, ctx.prodiId), isNull(profilLulusanTable.archivedAt)))
      .orderBy(asc(profilLulusanTable.kode)),
  ]);

  const qualifies = mapping !== undefined && allowedStatuses.includes(mapping.status as EntryStatus);
  const entry = mapping ? { entityType: 'kurikulum_pemetaan' as const, id: mapping.id, status: mapping.status as EntryStatus } : undefined;

  const cplIds = cplRows.map((row) => row.id);
  const mappedRows =
    !qualifies || cplIds.length === 0 ? [] : await tx.select({ cplId: cplPlTable.cplId, profilLulusanId: cplPlTable.profilLulusanId }).from(cplPlTable).where(inArray(cplPlTable.cplId, cplIds));
  const mapped = new Set(mappedRows.map((row) => `${row.cplId}::${row.profilLulusanId}`));

  const checkCell = (checked: boolean): Cell => ({ v: checked ? (true as unknown as number) : null, kind: 'check' });

  const rows: BodyRow[] = cplRows.map((cpl) => ({
    variant: 'data',
    ...(entry ? { entry } : {}),
    cells: [{ v: cpl.kode, kind: 'text', align: 'left' }, ...plColumns.map((pl) => checkCell(mapped.has(`${cpl.id}::${pl.id}`)))],
  }));

  return {
    code: definition.code,
    title: `Tabel ${definition.code} ${definition.title}`,
    header: [[{ label: 'CPL' }, ...plColumns.map((pl) => ({ label: pl.kode }))]],
    columnCount: 1 + plColumns.length,
    rows,
    footer: [],
    notes: [],
  };
}
