import { and, eq, inArray } from 'drizzle-orm';
import type { EntityType } from '@shared/types/entity-type.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { dosenTable } from '../../../db/tables/dosen.table';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { fileTable } from '../../../db/tables/file.table';
import { user } from '../../../db/auth-schema';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { listPeriodEntries } from '../../../lkps/workflow/list-period-entries';
import { buildSummaryCtx } from '../../../lkps/workflow/build-summary-ctx';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { getEntryHistoryQuery } from '../../audit/queries/get-entry-history.query';
import type { EntryHistoryRow } from '../../audit/queries/get-entry-history.query';

export type VerificationDetailField = { key: string; label: string; value: string | null };

export type VerificationDetailEvidence = { fileId: string; name: string; mime: string; sizeBytes: number; slot: string; slotLabel: string };

export type VerificationDetail = {
  entityType: EntityType;
  id: string;
  rowVersion: number;
  status: EntryStatus;
  tableCodes: string[];
  summary: string;
  ownerName: string;
  submittedAt: Date | null;
  fields: VerificationDetailField[];
  evidence: VerificationDetailEvidence[];
  warningNotes: { ruleId: string; note: string }[];
  returnNote: string | null;
  history: EntryHistoryRow[];
};

/**
 * One entry as the verification panel shows it (FR-09.2): every labelled field, its evidence,
 * the notes answering its warnings, and its history.
 *
 * `fields` comes from `EntityConfig.fields`, the entity's one label source, rendered in the
 * instrument's order — so this query holds no field list and no per-entity branch of its own.
 *
 * Values are stringified here rather than in the panel because the row is `unknown` by the time
 * it leaves the registry: a `Date` becomes an ISO string, a `null` stays `null` so the panel can
 * tell "empty" from "the text 'null'".
 */
export async function getVerificationDetailQuery(entityType: EntityType, id: string): Promise<VerificationDetail | null> {
  await requireCapability('entries.verify');
  const prodiId = await getCurrentProdiId();

  const period = await getActivePeriodQuery();
  if (!period) return null;

  const config = getEntityConfig(entityType);
  // Through `listPeriodEntries` rather than a direct select, so the prodi, the soft-delete and
  // the period's anchor rules are the same ones every other reader applies.
  const rows = await listPeriodEntries(db, { prodiId, period, entityType });
  const row = rows.find((candidate) => String(candidate.id) === id);
  if (!row) return null;

  const [summaryCtx, evidence, ownerName, history, fields] = await Promise.all([
    buildSummaryCtx(db, config, [row], period),
    loadEvidence(config.evidenceSlots, entityType, id),
    loadOwnerName(row),
    getEntryHistoryQuery(entityType, id),
    config.computedFields ? config.computedFields(db, row) : Promise.resolve(config.fields.map((field) => ({ key: field.key, label: field.label, value: toDisplayValue(row[field.key]) }))),
  ]);

  return {
    entityType,
    id,
    rowVersion: Number(row.rowVersion ?? 1),
    status: row.status as EntryStatus,
    tableCodes: config.tableCodes(row),
    summary: config.summary(row, summaryCtx.get(id) ?? { dosenNama: null, yearLabel: null, refLabel: null }),
    ownerName,
    submittedAt: row.submittedAt instanceof Date ? row.submittedAt : null,
    fields,
    evidence,
    warningNotes: toWarningNotes(row.warningNotes),
    returnNote: typeof row.returnNote === 'string' ? row.returnNote : null,
    history,
  };
}

async function loadEvidence(slots: { slot: string; label: string }[], entityType: EntityType, id: string): Promise<VerificationDetailEvidence[]> {
  const links = await db
    .select({ slot: evidenceLinkTable.slot, fileId: fileTable.id, name: fileTable.originalName, mime: fileTable.mime, sizeBytes: fileTable.sizeBytes })
    .from(evidenceLinkTable)
    .innerJoin(fileTable, eq(fileTable.id, evidenceLinkTable.fileId))
    .where(and(eq(evidenceLinkTable.entityType, entityType), eq(evidenceLinkTable.entityId, id)));

  const labels = new Map(slots.map((slot) => [slot.slot, slot.label]));
  return links.map((link) => ({ ...link, slotLabel: labels.get(link.slot) ?? link.slot }));
}

/** Same rule as the queue's owner column: the linked Dosen, else whoever submitted it. */
async function loadOwnerName(row: Record<string, unknown>): Promise<string> {
  if (typeof row.ownerDosenId === 'string') {
    const [dosen] = await db.select({ nama: dosenTable.nama }).from(dosenTable).where(inArray(dosenTable.id, [row.ownerDosenId])).limit(1);
    if (dosen) return dosen.nama;
  }
  if (typeof row.submittedBy === 'string') {
    const [submitter] = await db.select({ name: user.name }).from(user).where(inArray(user.id, [row.submittedBy])).limit(1);
    if (submitter) return submitter.name;
  }
  return '—';
}

function toDisplayValue(value: unknown): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

function toWarningNotes(warningNotes: unknown): { ruleId: string; note: string }[] {
  if (!warningNotes || typeof warningNotes !== 'object') return [];
  return Object.entries(warningNotes as Record<string, unknown>)
    .filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    .map(([ruleId, note]) => ({ ruleId, note }));
}
