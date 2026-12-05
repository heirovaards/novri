import { and, count, eq, isNull } from 'drizzle-orm';
import type { db } from '../../../db/client';
import { diseminasiTable } from '../../../db/tables/diseminasi.table';
import { hkiTable } from '../../../db/tables/hki.table';
import { publikasiTable } from '../../../db/tables/publikasi.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * PRD §7.2 rule 4, `tridharma`'s own fill-in of `EntityConfig.blocksDeleteWhenLinked`: how many
 * live rows in `publikasi`, `hki` and `diseminasi` carry this research/PkM's id as their
 * `tridharmaId`. `diseminasi` has no screen until Phase 13, but its table and column already
 * exist (Phase 06), so counting it here now is correct and free, and saves that phase from having
 * to touch this helper at all.
 */
export async function assertNoLinkedOutputs(tx: typeof db | Tx, tridharmaId: string): Promise<number> {
  const [publikasiCount, hkiCount, diseminasiCount] = await Promise.all([
    tx
      .select({ value: count() })
      .from(publikasiTable)
      .where(and(eq(publikasiTable.tridharmaId, tridharmaId), isNull(publikasiTable.deletedAt))),
    tx
      .select({ value: count() })
      .from(hkiTable)
      .where(and(eq(hkiTable.tridharmaId, tridharmaId), isNull(hkiTable.deletedAt))),
    tx
      .select({ value: count() })
      .from(diseminasiTable)
      .where(and(eq(diseminasiTable.tridharmaId, tridharmaId), isNull(diseminasiTable.deletedAt))),
  ]);

  return Number(publikasiCount[0]?.value ?? 0) + Number(hkiCount[0]?.value ?? 0) + Number(diseminasiCount[0]?.value ?? 0);
}
