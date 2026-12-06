'use server';

import { and, eq, isNull } from 'drizzle-orm';
import { visiMisiSchema } from '@shared/schemas/kriteria-6/visi-misi.schema';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { visiMisiTable } from '../../../db/tables/visi-misi.table';
import { saveEntry } from '../../../lkps/workflow/save-entry';
import type { SaveEntryResult } from '../../../lkps/workflow/save-entry';
import { DomainError } from '../../../shared/domain-error';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { runAction } from '../../../shared/run-action';
import { assertPeriodOpen } from '../../period/lib/assert-period-open';

/**
 * Tabel 6 Kesesuaian Visi, Misi (PRD §8.34, FR-08) — type S, so the period holds at most one row
 * and this one action both creates and updates it, the same shape as
 * `saveIdentitasPengusulAction`.
 *
 * Gated on `entries.manage_all`: `visi_misi` is prodi-owned, and `assertEntryAccess` inside
 * `saveEntry` refuses anyone without that capability on a prodi-owned entity anyway. Checking it
 * here means a DTPR is turned away before any row is read.
 */
export async function saveVisiMisiAction(input: unknown): Promise<ActionResult<SaveEntryResult>> {
  return runAction(async () => {
    const actor = await requireActorCapability('entries.manage_all');
    const prodiId = await getCurrentProdiId();
    const data = visiMisiSchema.parse(input);

    const period = await assertPeriodOpen(db, prodiId);

    // A form opened before the row existed carries no id and would insert a second one, which
    // `visi_misi_period_key` refuses in Postgres. Answering CONFLICT asks for the reload that a
    // stale `rowVersion` would have asked for.
    if (!data.id) {
      const [existing] = await db
        .select({ id: visiMisiTable.id })
        .from(visiMisiTable)
        .where(and(eq(visiMisiTable.periodId, period.id), isNull(visiMisiTable.deletedAt)))
        .limit(1);
      if (existing) throw new DomainError('CONFLICT', 'Data telah diubah oleh pengguna lain. Muat ulang untuk melihat versi terbaru.');
    }

    const { id, rowVersion, intent, warningNotes, buktiFileIds, ...values } = data;

    return saveEntry({
      user: actor,
      entityType: 'visi_misi',
      intent,
      id,
      rowVersion,
      values: { ...values, periodId: period.id },
      evidence: { bukti: buktiFileIds },
      warningNotes,
    });
  });
}
