import { and, eq } from 'drizzle-orm';
import { dosenYearTable } from '../../../db/tables/dosen-year.table';
import { refOptionTable } from '../../../db/tables/ref-option.table';
import type { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * The default "SKS Manajemen PT Sendiri" for one Dosen at one academic year (PRD §8.8): the
 * `defaultSks` seeded onto their Jabatan Struktural's `ref_option.meta` (phase 01), or 0 when
 * they hold no Jabatan Struktural that year. The single lookup both
 * `getSuggestedSksManajemenQuery` (the form's pre-fill) and V-07 (the warning when the typed
 * value departs from it) read, so the default lives in one place.
 */
export async function resolveJabatanStrukturalDefaultSks(tx: typeof db | Tx, dosenId: string, academicYearId: string): Promise<{ defaultSks: number; jabatanLabel: string | null }> {
  const [row] = await tx
    .select({ label: refOptionTable.label, meta: refOptionTable.meta })
    .from(dosenYearTable)
    .innerJoin(refOptionTable, eq(refOptionTable.id, dosenYearTable.jabatanStrukturalId))
    .where(and(eq(dosenYearTable.dosenId, dosenId), eq(dosenYearTable.academicYearId, academicYearId)));

  if (!row) return { defaultSks: 0, jabatanLabel: null };

  const meta = row.meta as { defaultSks?: number } | null;
  return { defaultSks: meta?.defaultSks ?? 0, jabatanLabel: row.label };
}
