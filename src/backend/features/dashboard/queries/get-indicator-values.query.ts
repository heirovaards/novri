import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { computeIndicatorValues } from '../lib/compute-indicator-values';
import type { IndicatorValue } from '../lib/compute-indicator-values';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

/** "Nilai Indikator" (PRD §11, FR-14.1) — `requires dashboard.full`. `null` with no active period. */
export async function getIndicatorValuesQuery(): Promise<IndicatorValue[] | null> {
  await requireCapability('dashboard.full');
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  return computeIndicatorValues(db, prodiId, period);
}
