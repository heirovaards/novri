import { and, eq, isNull } from 'drizzle-orm';
import { redirect } from 'next/navigation';
import { appRoutes } from '@shared/constants/app-routes';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { canPerform } from '@shared/permissions/can-perform';
import { requireSessionUser } from '../../../auth/require-session-user';
import { db } from '../../../db/client';
import { kurikulumPemetaanTable } from '../../../db/tables/kurikulum-pemetaan.table';
import { runEntryRules } from '../../../lkps/validation/run-entry-rules';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { computeKurikulumCoverage } from '../lib/compute-kurikulum-coverage';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type KurikulumPemetaanBarData = {
  /** `null` before the first cell toggle ever happens — no `kurikulum_pemetaan` row exists yet. */
  id: string | null;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
  mk: { mapped: number; total: number };
  pl: { total: number };
  cpl: { mapped: number; total: number };
  cpmk: { mapped: number; total: number };
  /** V-23's current message, or `null` when every category is fully mapped. */
  warningNote: string | null;
};

/**
 * TRD §7.6: the one query every one of 2.B.1/2.B.2/2.B.3's `KurikulumPemetaanBar` reads, so the
 * bar renders identically on all three screens. Reachable by either `entries.manage_all` or
 * `curriculum.edit_own` — the union of every screen that mounts the bar — rather than a single
 * capability, since no one capability covers both 2.B.2 (Prodi-only) and 2.B.1/2.B.3 (+ Dosen).
 */
export async function getKurikulumPemetaanQuery(): Promise<KurikulumPemetaanBarData | null> {
  const user = await requireSessionUser();
  if (!canPerform(user, 'entries.manage_all') && !canPerform(user, 'curriculum.edit_own')) redirect(appRoutes.forbidden);

  const prodiId = await getCurrentProdiId();
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const [coverage, existing] = await Promise.all([
    computeKurikulumCoverage(db, prodiId),
    db
      .select()
      .from(kurikulumPemetaanTable)
      .where(and(eq(kurikulumPemetaanTable.periodId, period.id), isNull(kurikulumPemetaanTable.deletedAt)))
      .limit(1)
      .then(([row]) => row ?? null),
  ]);

  const counts = {
    mk: { mapped: coverage.mk.mapped, total: coverage.mk.total },
    pl: { total: coverage.pl.total },
    cpl: { mapped: coverage.cpl.mapped, total: coverage.cpl.total },
    cpmk: { mapped: coverage.cpmk.mapped, total: coverage.cpmk.total },
  };

  if (!existing) {
    return { id: null, status: 'draft', rowVersion: 0, returnNote: null, warningNote: null, ...counts };
  }

  const violations = await runEntryRules({ tx: db as unknown as Tx, prodiId, period, entityType: 'kurikulum_pemetaan', row: existing });
  const warning = violations.find((violation) => violation.ruleId === 'V-23');

  return {
    id: existing.id,
    status: existing.status,
    rowVersion: existing.rowVersion,
    returnNote: existing.returnNote,
    warningNote: warning?.message ?? null,
    ...counts,
  };
}
