import { entityRegistry } from '../../src/backend/lkps/workflow/entity-registry';
import { periodAttachmentTable } from '../../src/backend/db/tables/period-attachment.table';
import { periodTableFlagTable } from '../../src/backend/db/tables/period-table-flag.table';
import { lkpsPeriodTable } from '../../src/backend/db/tables/lkps-period.table';
import { getTestDb } from './get-test-db';

/**
 * Empties every period-scoped table and then `lkps_period`, in FK-safe order.
 *
 * Any test that deletes a period must first clear everything pointing at it, and the set of those
 * tables is not something a test file can be expected to track: it is the 25 workflow entities
 * plus their children, and it grows with every phase. So the list is derived from
 * `entityRegistry` rather than written out, which means a phase that adds an entity needs no
 * change here and no change in the twenty-odd files that call this.
 *
 * Master data (Dosen, Mahasiswa, Mitra, Mata Kuliah) and users are deliberately left alone —
 * they are each test's own fixtures, and the order they need depends on what that test built.
 */
export async function clearEntryTables(): Promise<void> {
  const db = getTestDb();

  for (const config of entityRegistry) {
    for (const child of config.childTables ?? []) {
      await db.delete(child.table);
    }
  }

  for (const config of entityRegistry) {
    await db.delete(config.table);
  }

  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(lkpsPeriodTable);
}
