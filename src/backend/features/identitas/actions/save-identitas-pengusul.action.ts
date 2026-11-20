'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { identitasPengusulSchema } from '@shared/schemas/identitas/identitas-pengusul.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { identitasPengusulTable } from '../../../db/tables/identitas-pengusul.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * Identitas Pengusul (PRD §8.1, FR-07.1) — type S, so the period holds at most one row and this
 * one action both creates and updates it.
 *
 * Gated on `entries.manage_all`: all three Identitas entities are prodi-owned, and
 * `assertEntryAccess` inside `saveEntry` refuses anyone without that capability on a prodi-owned
 * entity anyway. Checking it here means a DTPR is turned away before any row is read.
 *
 * The three SK attachments are not form fields: they are period attachments written by
 * `savePeriodAttachmentAction`, and V-02's `extraEvidenceCheck` on this entity is what refuses a
 * submit while any of them is missing.
 */
export async function saveIdentitasPengusulAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = identitasPengusulSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    // A form opened before the row existed carries no id and would insert a second one, which
    // `identitas_pengusul_period_key` refuses in Postgres. Answering CONFLICT asks for the
    // reload that a stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: identitasPengusulTable.id })
        .from(identitasPengusulTable)
        .where(and(eq(identitasPengusulTable.periodId, period.id), isNull(identitasPengusulTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    const { id, rowVersion, intent, warningNotes, ...values } = data;

    return saveEntry({
      user: actor,
      entityType: 'identitas_pengusul',
      intent,
      id,
      rowVersion,
      values: { ...values, periodId: period.id },
      warningNotes,
    });
  });
}
