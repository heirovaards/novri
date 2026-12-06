import { eq } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { mkDosenTable } from '../../../db/tables/mk-dosen.table';
import { computeKurikulumCoverage } from '../../kriteria-2/lib/compute-kurikulum-coverage';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import type { SummaryCtx } from '../../../lkps/workflow/entity-registry';
import { buildSummaryCtx } from '../../../lkps/workflow/build-summary-ctx';
import { loadAllEntryResults } from '../../../lkps/workflow/load-all-entry-results';
import type { TableRuleResult } from '../../../lkps/validation/run-table-rules';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type MyTaskRow = {
  entityType: EntityType;
  id: string;
  /** The entry's first official table code (DESIGN §7.2's own row shape), `null` for the three Identitas entities. */
  tableCode: string | null;
  summary: string;
  status: EntryStatus;
  returnNoteExcerpt: string | null;
  href: string;
};

export type MyTasksResult = {
  returned: MyTaskRow[];
  drafts: MyTaskRow[];
  missingEvidence: MyTaskRow[];
  /** Non-null only when the pengampu has a reason to look at Kurikulum (PRD §8.16/§8.17): the
   * shared mapping was returned, or one of their own Mata Kuliah is still unmapped to a PL. */
  pengampuNote: string | null;
};

const RETURN_NOTE_EXCERPT_LENGTH = 80;

function excerptOf(note: unknown): string | null {
  if (typeof note !== 'string' || note.length === 0) return null;
  return note.length > RETURN_NOTE_EXCERPT_LENGTH ? `${note.slice(0, RETURN_NOTE_EXCERPT_LENGTH)}…` : note;
}

async function toMyTaskRows(rows: TableRuleResult[], period: ResolvedPeriod): Promise<MyTaskRow[]> {
  const byEntity = new Map<EntityType, Record<string, unknown>[]>();
  for (const result of rows) (byEntity.get(result.entityType) ?? byEntity.set(result.entityType, []).get(result.entityType)!).push(result.row);

  const ctxByEntity = new Map<EntityType, Map<string, SummaryCtx>>();
  for (const [entityType, entityRows] of byEntity) {
    const config = getEntityConfig(entityType);
    ctxByEntity.set(entityType, await buildSummaryCtx(db, config, entityRows, period));
  }

  return rows.map((result) => {
    const config = getEntityConfig(result.entityType);
    const ctx = ctxByEntity.get(result.entityType)?.get(result.id);
    return {
      entityType: result.entityType,
      id: result.id,
      tableCode: config.tableCodes(result.row)[0] ?? null,
      summary: config.summary(result.row, ctx ?? { dosenNama: null, yearLabel: null, refLabel: null }),
      status: result.row.status as EntryStatus,
      returnNoteExcerpt: excerptOf(result.row.returnNote),
      href: `${config.routeFor(result.row)}?entri=${result.id}`,
    };
  });
}

/**
 * "Tugas Saya" (PRD FR-14.2, DESIGN §7.2): own returned entries, own drafts, own entries missing
 * required evidence, across every Dosen-ownable entity — plus the one pengampu-specific line
 * Kurikulum needs, since `kurikulum_pemetaan` has no personal owner at all (`ownerMode:
 * 'dosen_or_prodi'`, one shared row) and "own" there means "my own Mata Kuliah via `mk_dosen`".
 *
 * `requires dashboard.my_tasks`; `null` with no linked Dosen (Kaprodi/Admin Prodi who are not
 * also a DTPR) or no active period — shown full width for DTPR/Dosen, alongside the full view for
 * a Kaprodi/Admin Prodi who is also linked.
 */
export async function getMyTasksQuery(): Promise<MyTasksResult | null> {
  const user = await requireCapability('dashboard.my_tasks');
  if (!user.dosenId) return null;

  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  const resultsByEntity = await loadAllEntryResults(db, { prodiId, period });
  const myRows = [...resultsByEntity.values()].flat().filter((result) => result.row.ownerDosenId === user.dosenId);

  const returnedRows = myRows.filter((result) => result.row.status === 'returned');
  const draftRows = myRows.filter((result) => result.row.status === 'draft');
  const missingEvidenceRows = myRows.filter((result) => result.violations.some((violation) => violation.ruleId === 'V-02'));

  const [returned, drafts, missingEvidence] = await Promise.all([
    toMyTaskRows(returnedRows, period),
    toMyTaskRows(draftRows, period),
    toMyTaskRows(missingEvidenceRows, period),
  ]);

  const pengampuNote = await buildPengampuNote(prodiId, user.dosenId, resultsByEntity.get('kurikulum_pemetaan') ?? []);

  return { returned, drafts, missingEvidence, pengampuNote };
}

async function buildPengampuNote(prodiId: string, dosenId: string, kurikulumRows: TableRuleResult[]): Promise<string | null> {
  const myMkRows = await db.select({ mataKuliahId: mkDosenTable.mataKuliahId }).from(mkDosenTable).where(eq(mkDosenTable.dosenId, dosenId));
  if (myMkRows.length === 0) return null; // not a pengampu of anything — no line to show

  const myMkIds = new Set(myMkRows.map((row) => row.mataKuliahId));
  const coverage = await computeKurikulumCoverage(db, prodiId);
  const myUnmapped = coverage.mk.unmapped.filter((item) => myMkIds.has(item.id));

  const isReturned = kurikulumRows[0]?.row.status === 'returned';
  if (!isReturned && myUnmapped.length === 0) return null;

  if (isReturned && myUnmapped.length > 0) {
    return `Pemetaan Kurikulum dikembalikan Kaprodi, dan ${myUnmapped.length} mata kuliah Anda belum dipetakan ke PL.`;
  }
  if (isReturned) return 'Pemetaan Kurikulum dikembalikan Kaprodi.';
  return `${myUnmapped.length} mata kuliah Anda (${myUnmapped.map((item) => item.kode).join(', ')}) belum dipetakan ke PL.`;
}
