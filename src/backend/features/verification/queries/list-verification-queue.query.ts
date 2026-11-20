import { and, eq, getTableColumns, inArray, isNotNull, lte, ne, or, sql, type AnyColumn, type SQL } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { ResolvedPeriod } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { user } from '../../../db/auth-schema';
import { lkpsTableRegistry } from '../../../lkps/registry/lkps-table-registry';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { entityRegistry } from '../../../lkps/workflow/entity-registry';
import type { EntityConfig } from '../../../lkps/workflow/entity-registry';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';
import { buildSummaryCtx } from '../../../lkps/workflow/build-summary-ctx';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

/**
 * FR-09.1's filter axes. Deliberately not `ListFilters`: criterion, table, owner, age and
 * warnings are none of that contract's `status` / `yearId` / `entri`, and its `countsByStatus`
 * says nothing about a list where every row is `submitted` by definition. `list-audit-logs.query.ts`
 * is the precedent for a screen that is not an entry list carrying its own filter shape.
 */
export type VerificationQueueFilters = {
  criterion?: 1 | 2 | 3 | 4 | 5 | 6;
  tableCode?: string;
  ownerDosenId?: string;
  /** FR-09.1 "Lebih dari 3 hari". */
  olderThan3Days?: boolean;
  /** FR-09.1 "Ada peringatan". */
  withWarnings?: boolean;
  page: number;
  pageSize: 25 | 50 | 100;
};

/**
 * What the FilterBar's two option selects offer (DESIGN §7.8). Computed over the queue with the
 * criterion, age and warning filters applied but *not* the table and owner filters themselves —
 * otherwise picking an owner would collapse the owner list to that one owner, and there would be
 * no way back to the others.
 *
 * `owners` lists only DTPR owners: the filter is by `ownerDosenId`, and a prodi-owned row has no
 * personal owner (PRD §3.3), so offering its submitter would offer a filter that matches nothing.
 */
export type VerificationQueueFacets = {
  tables: { code: string; title: string }[];
  owners: { id: string; name: string }[];
};

export type VerificationQueueRow = {
  entityType: EntityType;
  id: string;
  /** What `verifyEntriesAction` and `returnEntryAction` need back per row. */
  rowVersion: number;
  /** Empty for the three Identitas entities, which feed no numbered table. */
  tableCodes: string[];
  criterion: number | null;
  summary: string;
  ownerName: string;
  submittedAt: Date;
  ageDays: number;
  warningCount: number;
  route: string;
  /** Set when the row is owned by a Dosen, so the queue can offer it as an owner facet. */
  ownerDosenId: string | null;
};

const dayInMs = 24 * 60 * 60 * 1000;
const emptySummaryCtx = { dosenNama: null, yearLabel: null, refLabel: null };

/**
 * Every `submitted` entry of the prodi, across all 25 entities (FR-09.1).
 *
 * Reading, not writing, so `requireCapability` — the redirecting guard a screen wants — rather
 * than `requireActorCapability`. No ownership filter: `entries.verify` is Kaprodi's alone and
 * Kaprodi holds `entries.manage_all`, so the queue is never narrowed to an owner.
 *
 * The status, criterion, age and warning filters are pushed into the database through
 * `listPeriodEntries`' extra-condition slot. The table and owner filters are applied afterwards,
 * in JS, because `facets` has to describe the queue *without* them — a select that only ever
 * offers its own current value is a dead end for the user. One scan serves both, and the scanned
 * set is the queue itself rather than every live row of the prodi.
 */
export async function listVerificationQueueQuery(filters: VerificationQueueFilters): Promise<{ rows: VerificationQueueRow[]; total: number; facets: VerificationQueueFacets }> {
  await requireCapability('entries.verify');
  const prodiId = await getCurrentProdiId();

  const period = await getActivePeriodQuery();
  if (!period) return { rows: [], total: 0, facets: { tables: [], owners: [] } };

  const candidates: VerificationQueueRow[] = [];

  for (const selection of selectEntities(filters)) {
    const config = getEntityConfig(selection.entityType);
    const rows = await listPeriodEntries(db, {
      prodiId,
      period,
      entityType: selection.entityType,
      rowFilter: and(queueFilter(config, filters), selection.rowFilter),
    });
    if (rows.length === 0) continue;

    candidates.push(...(await toQueueRows(config, rows, period)));
  }

  const facets = buildFacets(candidates);

  const matching = candidates.filter(
    (row) => (!filters.tableCode || row.tableCodes.includes(getTableDefinition(filters.tableCode).code)) && (!filters.ownerDosenId || row.ownerDosenId === filters.ownerDosenId),
  );

  // Oldest submission first: what has waited longest is what a verifier wants next, and it is
  // what makes FR-09.1's "Lebih dari 3 hari" worth filtering on. FR-09 names no order.
  matching.sort((left, right) => left.submittedAt.getTime() - right.submittedAt.getTime());

  const start = (filters.page - 1) * filters.pageSize;
  return { rows: matching.slice(start, start + filters.pageSize), total: matching.length, facets };
}

/** Only what the queue actually holds, so neither select ever offers an empty result. */
function buildFacets(candidates: VerificationQueueRow[]): VerificationQueueFacets {
  const tables = new Map<string, string>();
  const owners = new Map<string, string>();

  for (const row of candidates) {
    for (const code of row.tableCodes) tables.set(code, getTableDefinition(code).title);
    if (row.ownerDosenId) owners.set(row.ownerDosenId, row.ownerName);
  }

  return {
    tables: [...tables].map(([code, title]) => ({ code, title })).sort((left, right) => left.code.localeCompare(right.code)),
    owners: [...owners].map(([id, name]) => ({ id, name })).sort((left, right) => left.name.localeCompare(right.name, 'id')),
  };
}

type EntitySelection = { entityType: EntityType; rowFilter?: SQL };

/**
 * Which entities to read, and how to narrow each to the criterion's tables.
 *
 * Only the criterion narrows here. The table filter deliberately does not, even though
 * `rowFilter` would make it free: `facets.tables` has to list every table in the queue, and an
 * entity excluded from the scan cannot appear in it. With no criterion the walk is over
 * `entityRegistry` rather than the table registry — the three Identitas entities feed no numbered
 * table and would otherwise never reach the queue at all.
 */
function selectEntities(filters: VerificationQueueFilters): EntitySelection[] {
  if (filters.criterion === undefined) {
    return entityRegistry.map((config) => ({ entityType: config.entityType }));
  }

  const definitions = lkpsTableRegistry.filter((definition) => definition.criterion === filters.criterion);

  // `undefined` means "every row of this entity": one definition without a `rowFilter` already
  // covers the whole table, so no sibling condition can narrow it further.
  const byEntity = new Map<EntityType, SQL[] | undefined>();
  for (const definition of definitions) {
    if (!byEntity.has(definition.entityType)) {
      byEntity.set(definition.entityType, definition.rowFilter ? [definition.rowFilter] : undefined);
      continue;
    }
    const existing = byEntity.get(definition.entityType);
    if (existing && definition.rowFilter) existing.push(definition.rowFilter);
    else byEntity.set(definition.entityType, undefined);
  }

  return [...byEntity].map(([entityType, conditions]) => ({ entityType, rowFilter: conditions ? or(...conditions) : undefined }));
}

/**
 * The status, age and warning filters as one condition on the entity's own table. The owner
 * filter is not here for the same reason the table filter is not: `facets.owners` must survive
 * it.
 */
function queueFilter(config: EntityConfig, filters: VerificationQueueFilters): SQL | undefined {
  const columns = getTableColumns(config.table) as Record<string, AnyColumn | undefined>;
  const { status, submittedAt, warningNotes } = columns;

  const conditions: (SQL | undefined)[] = [status ? eq(status, 'submitted') : sql`false`];

  if (filters.olderThan3Days && submittedAt) conditions.push(lte(submittedAt, new Date(Date.now() - 3 * dayInMs)));
  if (filters.withWarnings && warningNotes) conditions.push(and(isNotNull(warningNotes), ne(warningNotes, sql`'{}'::jsonb`)));

  return and(...conditions);
}

async function toQueueRows(config: EntityConfig, rows: Record<string, unknown>[], period: ResolvedPeriod): Promise<VerificationQueueRow[]> {
  const [summaryCtx, ownerNames] = await Promise.all([buildSummaryCtx(db, config, rows, period), loadOwnerNames(rows)]);
  const now = Date.now();

  return rows.map((row) => {
    const id = String(row.id);
    const tableCodes = config.tableCodes(row);
    const submittedAt = row.submittedAt instanceof Date ? row.submittedAt : new Date(now);

    return {
      entityType: config.entityType,
      id,
      rowVersion: Number(row.rowVersion ?? 1),
      tableCodes,
      criterion: tableCodes[0] ? getTableDefinition(tableCodes[0]).criterion : null,
      summary: config.summary(row, summaryCtx.get(id) ?? emptySummaryCtx),
      ownerName: ownerNames.get(id) ?? '—',
      submittedAt,
      ageDays: Math.floor((now - submittedAt.getTime()) / dayInMs),
      warningCount: countWarnings(row.warningNotes),
      route: config.routeFor(row),
      ownerDosenId: typeof row.ownerDosenId === 'string' ? row.ownerDosenId : null,
    } satisfies VerificationQueueRow;
  });
}

/**
 * PRD §3.3: a DTPR-owned row's owner is its linked Dosen; a prodi-owned row has no personal
 * owner, so the queue names whoever submitted it rather than leaving the column blank.
 */
async function loadOwnerNames(rows: Record<string, unknown>[]): Promise<Map<string, string>> {
  const idsOf = (key: string): string[] => [...new Set(rows.map((row) => row[key]).filter((value): value is string => typeof value === 'string'))];
  const dosenIds = idsOf('ownerDosenId');
  const userIds = idsOf('submittedBy');

  const [dosenRows, userRows] = await Promise.all([
    dosenIds.length === 0 ? Promise.resolve([]) : db.select({ id: dosenTable.id, nama: dosenTable.nama }).from(dosenTable).where(inArray(dosenTable.id, dosenIds)),
    userIds.length === 0 ? Promise.resolve([]) : db.select({ id: user.id, name: user.name }).from(user).where(inArray(user.id, userIds)),
  ]);

  const dosenNames = new Map(dosenRows.map((row) => [row.id, row.nama]));
  const userNames = new Map(userRows.map((row) => [row.id, row.name]));

  const result = new Map<string, string>();
  for (const row of rows) {
    const owner = typeof row.ownerDosenId === 'string' ? dosenNames.get(row.ownerDosenId) : undefined;
    const submitter = typeof row.submittedBy === 'string' ? userNames.get(row.submittedBy) : undefined;
    const name = owner ?? submitter;
    if (name) result.set(String(row.id), name);
  }
  return result;
}

function countWarnings(warningNotes: unknown): number {
  if (!warningNotes || typeof warningNotes !== 'object') return 0;
  return Object.keys(warningNotes as Record<string, unknown>).length;
}
