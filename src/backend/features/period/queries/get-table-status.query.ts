import { db } from '../../../db/client';
import { computeTableStatus } from '../../../lkps/workflow/compute-table-status';
import type { TableStatusResult } from '../../../lkps/workflow/compute-table-status';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from './get-active-period.query';

/**
 * One table's status for its work screen's header badge and Nihil toggle.
 *
 * `null` when the prodi has no period at all: there is no TS to compute a status against, and
 * the screen shows its no-period state rather than "Belum mulai". A locked period still answers,
 * read-only like every other screen.
 */
export async function getTableStatusQuery(tableCode: string): Promise<TableStatusResult | null> {
  const period = await getActivePeriodQuery();
  if (!period) return null;

  const prodiId = await getCurrentProdiId();
  return computeTableStatus(db, { tableCode, prodiId, period });
}
