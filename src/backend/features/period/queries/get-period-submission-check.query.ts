import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import {
  computePeriodSubmissionCheck,
  type PeriodSubmissionCheck,
  type SubmissionCheckCriterionGroup,
  type SubmissionCheckIncompleteTable,
} from '../lib/compute-period-submission-check';
import { getActivePeriodQuery } from './get-active-period.query';

export type { PeriodSubmissionCheck, SubmissionCheckCriterionGroup, SubmissionCheckIncompleteTable };

/**
 * Pre-submission readiness check for `SubmitPeriodDialog` (FR-15 AC1). Gated on `period.submit`
 * (Kaprodi only). Returns `null` when the prodi has no active period yet.
 */
export async function getPeriodSubmissionCheckQuery(): Promise<PeriodSubmissionCheck | null> {
  await requireCapability('period.submit');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  return computePeriodSubmissionCheck(db, { prodiId, period });
}
