'use server';

import { and, eq, isNull } from 'drizzle-orm';
import type { ActionResult } from '@shared/types/action-result.type';
import { requireActorCapability } from '../../../auth/require-actor-capability';
import { db } from '../../../db/client';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { submitEntryAction } from '../../verification/actions/submit-entry.action';
import type { SubmitEntryResult } from '../../verification/actions/submit-entry.action';

/**
 * "Ajukan Pemetaan" (PRD §8.16, DESIGN §7.7), called identically from all three of 2.B.1/2.B.2/
 * 2.B.3's `KurikulumPemetaanBar`. An entity-fixed wrapper around the generic `submitEntryAction`
 * (TRD §13.4) — the period gate, V-23, `transitionEntryStatus`'s `submit` transition and D-12's
 * Kaprodi collapse are already exactly right there, so validation and error shaping stay entirely
 * `submitEntryAction`'s.
 *
 * What this file adds is the row version: it reads the stored one rather than trusting the one the
 * page was rendered with. `kurikulum_pemetaan` has no form of its own — every cell toggle is its
 * own write and each one bumps `row_version` through `touchKurikulumPemetaan`, while the matrix
 * flips the cell optimistically and never awaits its own action. The version a client holds is
 * therefore stale from the moment a cell changes until the refresh lands, and a submit inside that
 * window used to be answered with "Data telah diubah oleh pengguna lain" — about the user's own
 * change (Phase 18 defect R-01 / BL-24, measured: the client sent version 1 while the row was
 * already at 2).
 *
 * Dropping the client's version is safe **for this entity only**, and the reason is worth keeping
 * straight: optimistic concurrency (PRD §7.2 rule 5) exists to stop one client's field values from
 * overwriting another's, and this submit carries no field values at all — only `warningNotes` and
 * a status transition over the mapping as it stands, which is exactly what "Ajukan Pemetaan"
 * means. The protections that matter here are untouched: the rules still run against the stored
 * row (so V-23 still demands its note), `assertPeriodOpen` still refuses a locked period, and
 * `transitionEntryStatus` still decides what `submit` may do from the status the row actually has.
 * Every other entity keeps the client-supplied version, because every other entity submits values.
 *
 * The read is not inside `submitEntryAction`'s transaction, so a cell write that lands in the
 * microseconds between them still produces a CONFLICT. That is the honest remainder of the race:
 * it needs a concurrent writer, not merely a fast one.
 */
export async function submitKurikulumPemetaanAction(input: unknown): Promise<ActionResult<SubmitEntryResult>> {
  const base = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const id = typeof base.id === 'string' ? base.id : null;

  let storedRowVersion: number | undefined;

  if (id) {
    try {
      await requireActorCapability('entries.manage_all');
      const prodiId = await getCurrentProdiId();

      const [row] = await db
        .select({ rowVersion: kurikulumPemetaanTable.rowVersion })
        .from(kurikulumPemetaanTable)
        .where(and(eq(kurikulumPemetaanTable.id, id), eq(kurikulumPemetaanTable.prodiId, prodiId), isNull(kurikulumPemetaanTable.deletedAt)))
        .limit(1);

      storedRowVersion = row?.rowVersion;
    } catch {
      // This guard only decides whether the request may read the stored version; it is not the
      // authoritative refusal. That one is `submitEntryAction`'s own, raised inside `runAction`,
      // which is what turns it into the coded `ActionResult` the bar renders — so an
      // unauthenticated or unauthorised caller falls through here with the version it sent rather
      // than escaping as a thrown error the client cannot display.
    }
  }

  return submitEntryAction({ ...base, entityType: 'kurikulum_pemetaan', rowVersion: storedRowVersion ?? base.rowVersion });
}
