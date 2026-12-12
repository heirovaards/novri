'use server';

import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn } from 'drizzle-orm/pg-core';
import type { ActionResult, RuleViolation } from '@shared/types/action-result.type';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { submitEntrySchema } from '@shared/schemas/verification/submit-entry.schema';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { assertEntryAccess } from '../../../auth/assert-entry-access';
import { runAction } from '../../../shared/run-action';
import { withActor } from '../../../shared/with-actor';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getTableDefinition } from '../../../lkps/registry/get-table-definition';
import { getEntityConfig } from '../../../lkps/workflow/get-entity-config';
import { loadEntry } from '../../../lkps/workflow/load-entry';
import { transitionEntryStatus } from '../../../lkps/workflow/transition-entry-status';
import { revalidateTablePaths } from '../../../lkps/workflow/revalidate-table-paths';
import { runEntryRules } from '../../../lkps/validation/run-entry-rules';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';
import { logAppEvent } from '../../audit/lib/log-app-event';
import { dispatchWorkflowNotification } from '../../notifications/lib/dispatch-workflow-notification';

export type SubmitEntryResult = { id: string; status: EntryStatus; rowVersion: number; violations: RuleViolation[] };

/** FR-11.1: a warning may be submitted past, but only with a note of at least five characters. */
const minimumWarningNote = 5;

/**
 * "Ajukan" for an entry that already exists, from a list rather than from its form (TRD §13.4).
 * The form's own path is `saveEntry`, which validates the values being written; this one submits
 * the row as stored.
 *
 * Gated on `entries.manage_all` (PRD §5 D-21).
 *
 * D-12: a Kaprodi's submit lands on `verified` with `self_verified`, so the result carries the
 * status that was actually reached rather than assuming `submitted`.
 */
export async function submitEntryAction(input: unknown): Promise<ActionResult<SubmitEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = submitEntrySchema.parse(input);
    const config = getEntityConfig(data.entityType);

    const { submitResult, tableLabel } = await withActor(actor.id, async (tx) => {
      const period = await assertPeriodOpen(tx, prodiId);

      const entry = await loadEntry(tx, { entityType: data.entityType, id: data.id, prodiId });
      if (!entry) throw new DomainError('NOT_FOUND', 'Entri tidak ditemukan.');

      assertEntryAccess(actor, config, (entry.row.ownerDosenId as string | null) ?? null);

      const currentVersion = Number(entry.row.rowVersion ?? 1);
      if (currentVersion !== data.rowVersion) {
        throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
      }

      const violations = await runEntryRules({ tx, prodiId, period, entityType: data.entityType, row: entry.row });
      const errors = violations.filter((violation) => violation.severity === 'error');
      if (errors.length > 0) throw new DomainError('VALIDATION_FAILED', 'Entri belum memenuhi aturan validasi.', { violations: errors });

      const warnings = violations.filter((violation) => violation.severity === 'warning');
      const unanswered = warnings.filter((warning) => (data.warningNotes[warning.ruleId]?.trim().length ?? 0) < minimumWarningNote);
      if (unanswered.length > 0) {
        throw new DomainError('WARNING_NOTE_REQUIRED', 'Setiap peringatan memerlukan catatan minimal 5 karakter.', { violations: unanswered });
      }

      const patch = transitionEntryStatus({ current: entry.row.status as EntryStatus, transition: 'submit', user: actor });
      const nextVersion = currentVersion + 1;

      const columns = getTableColumns(config.table) as Record<string, PgColumn | undefined>;
      const idColumn = columns.id;
      const prodiColumn = columns.prodiId;
      if (!idColumn || !prodiColumn) throw new DomainError('UNEXPECTED', `Tabel entitas ${data.entityType} tidak memakai workflowColumns().`);

      await tx
        .update(config.table)
        .set({ ...patch, warningNotes: data.warningNotes, updatedBy: actor.id, updatedAt: new Date(), rowVersion: nextVersion })
        .where(and(eq(idColumn, data.id), eq(prodiColumn, prodiId)));

      await logAppEvent(tx, { action: 'submit', actorUserId: actor.id, entityType: data.entityType, entityId: data.id, prodiId });
      // D-12 collapses submit and verify into one step for Kaprodi; the history shows both so a
      // self-verified entry is not indistinguishable from one nobody checked.
      if (patch.status === 'verified') {
        await logAppEvent(tx, { action: 'verify', actorUserId: actor.id, entityType: data.entityType, entityId: data.id, prodiId, meta: { selfVerified: true } });
      }

      const firstCode = config.tableCodes(entry.row)[0];
      const tableDef = firstCode ? getTableDefinition(firstCode) : null;
      return {
        submitResult: { id: data.id, status: patch.status, rowVersion: nextVersion, violations: warnings } satisfies SubmitEntryResult,
        tableLabel: tableDef ? `Tabel ${tableDef.code} (${tableDef.title})` : undefined,
      };
    });

    revalidateTablePaths(data.entityType);

    if (submitResult.status === 'submitted') {
      await dispatchWorkflowNotification({
        kind: 'submitted',
        prodiId,
        entityType: data.entityType,
        entityId: submitResult.id,
        actorUserId: actor.id,
        actorName: actor.name,
        tableLabel,
      });
    }

    return submitResult;
  });
}
