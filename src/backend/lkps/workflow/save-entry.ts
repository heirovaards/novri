import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { EntityType } from '@shared/types/entity-type.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { RuleViolation } from '@shared/types/action-result.type';
import type { SessionUser } from '@shared/types/session-user.type';
import { assertEntryAccess } from '../../auth/assert-entry-access';
import { logAppEvent } from '../../features/audit/lib/log-app-event';
import { dispatchWorkflowNotification } from '../../features/notifications/lib/dispatch-workflow-notification';
import { assertPeriodOpen } from '../../features/period/lib/assert-period-open';
import { syncEntryEvidence } from '../../features/evidence/lib/sync-entry-evidence';
import { periodTableFlagTable } from '../../db/tables/period-table-flag.table';
import { DomainError } from '../../shared/domain-error';
import { withActor } from '../../shared/with-actor';
import type { db } from '../../db/client';
import { getTableDefinition } from '../registry/get-table-definition';
import { runEntryRules } from '../validation/run-entry-rules';
import { checkUniqueWithinTable } from '../validation/check-unique-within-table';
import { getEntityConfig } from './get-entity-config';
import { getPeriodYearIds } from './get-period-year-ids';
import { revalidateTablePaths } from './revalidate-table-paths';
import { transitionEntryStatus } from './transition-entry-status';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type SaveEntryInput = {
  user: SessionUser;
  entityType: EntityType;
  intent: 'draft' | 'submit';
  /** Absent on create; both of these are required together on update. */
  id?: string;
  rowVersion?: number;
  ownerDosenId?: string | null;
  values: Record<string, unknown>;
  /** Replaces the entry's child rows. Runs inside the same transaction, after the parent exists. */
  children?: (tx: Tx, entryId: string) => Promise<void>;
  /** Slot name to file ids. A slot left out is not touched; a slot set to `[]` is cleared. */
  evidence?: Record<string, string[]>;
  /** Rule id to the note answering that warning (FR-11.1). */
  warningNotes?: Record<string, string>;
};

export type SaveEntryResult = {
  id: string;
  status: EntryStatus;
  rowVersion: number;
  violations: RuleViolation[];
};

/**
 * The only write path for an entry (TRD §3.4). Every table's create and update action is a thin
 * parse-and-map in front of this, so the eight steps below happen identically for all 31 tables.
 *
 * Everything runs in one `withActor` transaction, which is both what the audit trigger needs to
 * know who acted and what makes a failed validation leave no trace: a submit that breaks a rule
 * rolls the row back rather than saving a half-valid entry.
 */
export async function saveEntry(input: SaveEntryInput): Promise<SaveEntryResult> {
  const config = getEntityConfig(input.entityType);
  const prodiId = input.user.prodiId;

  const { saveResult, tableLabel } = await withActor(input.user.id, async (tx) => {
    // 1. The period gate. Master data stays editable in a locked period; entries do not.
    const period = await assertPeriodOpen(tx, prodiId);

    const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;
    const idColumn = columns.id;
    const prodiColumn = columns.prodiId;
    const deletedAtColumn = columns.deletedAt;
    if (!idColumn || !prodiColumn || !deletedAtColumn) throw new DomainError('UNEXPECTED', `Tabel entitas ${input.entityType} tidak memakai workflowColumns().`);

    const existing = input.id ? await loadExisting(tx, config.table, idColumn, prodiColumn, input.id, prodiId) : null;
    if (input.id && !existing) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

    // 2. Authorise. `assertEntryAccess` folds the capability check and the ownership check
    // together; on a create the owner being claimed is what gets checked.
    //
    // `input.ownerDosenId` has to be checked against `undefined` specifically, not with `??`:
    // for a `dosen_or_prodi` entity, a Kaprodi/Admin Prodi clearing "Penanggung Jawab" back to a
    // Prodi-owned row sends `ownerDosenId: null` on purpose, and `null ?? existing.ownerDosenId`
    // would silently keep the old owner instead of clearing it — `??` cannot tell "cleared" apart
    // from "not sent". Found by this phase's own `kerjasama` update tests, the first entity to
    // ever need the owner column cleared back to `null` on an existing row.
    const ownerDosenId = input.ownerDosenId !== undefined ? input.ownerDosenId : ((existing?.ownerDosenId as string | null | undefined) ?? null);
    assertEntryAccess(input.user, config, ownerDosenId);

    const currentStatus = (existing?.status as EntryStatus | undefined) ?? null;
    const patch = transitionEntryStatus({ current: currentStatus, transition: input.intent === 'submit' ? 'submit' : 'save_draft', user: input.user });

    assertYearsInPeriod(config, input.values, period);

    // V-22's own partial unique index enforces this on every write regardless of intent, so the
    // check has to run here too, before the write — `runEntryRules` (steps 6/7) only ever sees a
    // row that is already in the table, which is one write too late for a rule backed by a
    // database constraint. Without this, a second colliding row dies as a raw Postgres error
    // instead of PRD §10's Indonesian message (see `v22-unique-within-table.rule.ts`'s doc
    // comment on `checkUniqueWithinTable`).
    const uniqueConflict = await checkUniqueWithinTable(tx, prodiId, input.entityType, { ...existing, ...input.values, id: existing?.id });
    if (uniqueConflict) throw new DomainError('VALIDATION_FAILED', 'Perbaiki galat sebelum mengajukan.', { violations: [uniqueConflict] });

    // 3. Insert or update. An update without the version it was read at cannot be safe, and a
    // stale one loses to whoever wrote first (PRD §7.2 rule 5).
    const entryId = existing ? await updateRow(tx, config.table, idColumn, input, existing, ownerDosenId, patch) : await insertRow(tx, config.table, input, prodiId, ownerDosenId, patch);

    // 4. Children, then 5. evidence — both need the parent to exist.
    if (input.children) await input.children(tx, entryId);
    for (const [slot, fileIds] of Object.entries(input.evidence ?? {})) {
      await syncEntryEvidence(tx, { prodiId, entityType: input.entityType, entityId: entryId, slot, fileIds, actorId: input.user.id });
    }

    const saved = await loadExisting(tx, config.table, idColumn, prodiColumn, entryId, prodiId);
    const row = saved ?? {};

    // 6 and 7. The rules run either way. On "Ajukan" they decide whether the entry may land;
    // on "Simpan Draf" they are advice the form shows without blocking (FR-11.2).
    const violations = await runEntryRules({ tx, prodiId, period, entityType: input.entityType, row });

    if (input.intent === 'submit') {
      const errors = violations.filter((violation) => violation.severity === 'error');
      if (errors.length > 0) throw new DomainError('VALIDATION_FAILED', 'Perbaiki galat sebelum mengajukan.', { violations });

      const unanswered = violations.filter((violation) => violation.severity === 'warning' && !(input.warningNotes?.[violation.ruleId] ?? '').trim());
      if (unanswered.length > 0) throw new DomainError('WARNING_NOTE_REQUIRED', 'Setiap peringatan memerlukan catatan.', { violations });

      await tx
        .update(config.table)
        .set({ warningNotes: input.warningNotes ?? {} })
        .where(eq(idColumn, entryId));

      await logAppEvent(tx, {
        action: patch.status === 'verified' ? 'verify' : 'submit',
        actorUserId: input.user.id,
        entityType: input.entityType,
        entityId: entryId,
        prodiId,
        meta: { selfVerified: patch.selfVerified },
      });
    }

    // An entry existing contradicts "nothing to report", so the flag goes (PRD §4.7, D-19).
    const tableCodes = config.tableCodes(row);
    await clearNihilFlags(tx, tableCodes, period.id, input.user.id, prodiId);

    // 8.
    revalidateTablePaths(input.entityType, row);

    const firstCode = tableCodes[0];
    const tableDef = firstCode ? getTableDefinition(firstCode) : null;
    const label = tableDef ? `Tabel ${tableDef.code} (${tableDef.title})` : undefined;

    return {
      saveResult: {
        id: entryId,
        status: patch.status,
        rowVersion: Number(row.rowVersion ?? 1),
        violations,
      } satisfies SaveEntryResult,
      tableLabel: label,
    };
  });

  if (saveResult.status === 'submitted') {
    await dispatchWorkflowNotification({
      kind: 'submitted',
      prodiId,
      entityType: input.entityType,
      entityId: saveResult.id,
      actorUserId: input.user.id,
      actorName: input.user.name,
      tableLabel,
    });
  }

  return saveResult;
}

async function loadExisting(tx: Tx, table: PgTable, idColumn: PgColumn, prodiColumn: PgColumn, id: string, prodiId: string): Promise<Record<string, unknown> | null> {
  const [row] = await tx
    .select()
    .from(table)
    .where(and(eq(idColumn, id), eq(prodiColumn, prodiId)))
    .limit(1);

  const found = row as Record<string, unknown> | undefined;
  if (!found || found.deletedAt !== null) return null;
  return found;
}

async function insertRow(tx: Tx, table: PgTable, input: SaveEntryInput, prodiId: string, ownerDosenId: string | null, patch: Record<string, unknown>): Promise<string> {
  const [created] = await tx
    .insert(table)
    .values({ ...input.values, prodiId, ownerDosenId, createdBy: input.user.id, updatedBy: input.user.id, ...patch })
    .returning();

  const id = (created as Record<string, unknown> | undefined)?.id;
  if (typeof id !== 'string') throw new DomainError('UNEXPECTED', 'Entri gagal dibuat.');
  return id;
}

/**
 * `ownerDosenId` has to be written here too, not only on `insertRow`: without it, re-pointing an
 * existing row's owner (e.g. an Admin Prodi changing "Nama DTPR"/Ketua on edit) updated the
 * domain field in `values` but silently left the workflow ownership column on its old value,
 * even though `assertEntryAccess` above already validated against the *intended* new owner.
 * Found by Phase 12's own update tests on two different entities.
 */
async function updateRow(tx: Tx, table: PgTable, idColumn: PgColumn, input: SaveEntryInput, existing: Record<string, unknown>, ownerDosenId: string | null, patch: Record<string, unknown>): Promise<string> {
  if (input.rowVersion === undefined) throw new DomainError('INVALID_INPUT', 'Versi entri wajib disertakan saat mengubah.');
  if (Number(existing.rowVersion) !== input.rowVersion) {
    throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
  }

  const id = existing.id as string;
  await tx
    .update(table)
    .set({ ...input.values, ownerDosenId, ...patch, updatedBy: input.user.id, updatedAt: new Date(), rowVersion: input.rowVersion + 1 })
    .where(eq(idColumn, id));

  return id;
}

/**
 * A `year_values` payload is keyed by academic-year id, and nothing stops a caller sending a year
 * outside the period. V-03 deliberately covers only `year`-anchored entities, so the check for
 * the keyed kind lives here, at the write.
 */
function assertYearsInPeriod(config: { anchor: string; yearRange?: 'ts' | 'ts2_ts' | 'ts3_ts' }, values: Record<string, unknown>, period: Parameters<typeof getPeriodYearIds>[0]): void {
  if (config.anchor !== 'year_values') return;

  const allowed = new Set(getPeriodYearIds(period, config.yearRange));
  for (const value of Object.values(values)) {
    if (value === null || typeof value !== 'object' || Array.isArray(value)) continue;
    for (const key of Object.keys(value as Record<string, unknown>)) {
      if (!allowed.has(key)) throw new DomainError('INVALID_INPUT', 'Tahun akademik di luar rentang periode aktif.');
    }
  }
}

async function clearNihilFlags(tx: Tx, tableCodes: string[], periodId: string, actorId: string, prodiId: string): Promise<void> {
  for (const code of tableCodes) {
    const definition = getTableDefinition(code);
    const [cleared] = await tx
      .update(periodTableFlagTable)
      .set({ isNihil: false, updatedBy: actorId, updatedAt: new Date() })
      .where(and(eq(periodTableFlagTable.periodId, periodId), eq(periodTableFlagTable.tableCode, definition.code), eq(periodTableFlagTable.isNihil, true)))
      .returning({ id: periodTableFlagTable.id });

    if (!cleared) continue;
    await logAppEvent(tx, { action: 'nihil_clear', actorUserId: actorId, entityType: 'period_table_flag', entityId: cleared.id, prodiId, meta: { tableCode: definition.code, reason: 'entry_added' } });
  }
}
