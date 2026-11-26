import { and, eq } from 'drizzle-orm';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import type { db } from '../../../db/client';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Makes one `dana` row's year amounts match `values` exactly — called as `saveEntry`'s
 * `children` callback for both 1.A.2 and 1.A.3. A year set to `null` is cleared rather than
 * written as 0, so a blank year still prints "—" in the compiled table (PRD §8.6) instead of a
 * reported zero.
 */
export async function saveDanaTahun(tx: typeof db | Tx, danaId: string, values: Record<string, number | null>): Promise<void> {
  for (const [academicYearId, amountRp] of Object.entries(values)) {
    if (amountRp === null) {
      await tx.delete(danaTahunTable).where(and(eq(danaTahunTable.danaId, danaId), eq(danaTahunTable.academicYearId, academicYearId)));
      continue;
    }

    await tx
      .insert(danaTahunTable)
      .values({ danaId, academicYearId, amountRp })
      .onConflictDoUpdate({ target: [danaTahunTable.danaId, danaTahunTable.academicYearId], set: { amountRp } });
  }
}
