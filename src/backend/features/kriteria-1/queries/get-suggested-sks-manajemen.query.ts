import { db } from '../../../db/client';
import { requireCapability } from '../../../auth/require-capability';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';
import { resolveJabatanStrukturalDefaultSks } from '../lib/resolve-jabatan-struktural-default-sks';

/**
 * The EWMP form's pre-fill for "SKS Manajemen PT Sendiri" (PRD §8.8): the default for the
 * chosen Dosen's Jabatan Struktural at TS, still editable afterward.
 *
 * `null` when there is no active period — there is then no TS year to resolve against, and the
 * work screen is already showing its no-period state rather than this form.
 */
export async function getSuggestedSksManajemenQuery(dosenId: string): Promise<number | null> {
  await requireCapability('entries.manage_all');

  const period = await getActivePeriodQuery();
  if (!period) return null;

  const { defaultSks } = await resolveJabatanStrukturalDefaultSks(db, dosenId, period.ts.id);
  return defaultSks;
}
