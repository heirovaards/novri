import { getTableConfig, type PgTable } from 'drizzle-orm/pg-core';
import { entityRegistry } from '../../src/backend/lkps/workflow/entity-registry';
import { periodAttachmentTable } from '../../src/backend/db/tables/period-attachment.table';
import { periodSnapshotTable } from '../../src/backend/db/tables/period-snapshot.table';
import { periodTableFlagTable } from '../../src/backend/db/tables/period-table-flag.table';
import { lkpsPeriodTable } from '../../src/backend/db/tables/lkps-period.table';
import { getTestDb } from './get-test-db';

/**
 * Entity tables in an order safe to delete in: a table a column of another entity table points
 * to (e.g. `publikasi.tridharmaId` → `tridharma.id`, Phase 12) is deleted first. `entityRegistry`
 * itself is written in no particular dependency order — it reads as instrument order — so this
 * cannot just delete in array order the way it could before any entity referenced another.
 */
function orderForDeletion(tables: PgTable[]): PgTable[] {
  const dependents = new Map<PgTable, Set<PgTable>>(tables.map((table) => [table, new Set()]));

  for (const table of tables) {
    for (const fk of getTableConfig(table).foreignKeys) {
      const referenced = tables.find((candidate) => candidate === fk.reference().foreignTable);
      if (referenced && referenced !== table) dependents.get(referenced)!.add(table);
    }
  }

  const ordered: PgTable[] = [];
  const seen = new Set<PgTable>();
  function visit(table: PgTable): void {
    if (seen.has(table)) return;
    seen.add(table);
    for (const dependent of dependents.get(table) ?? []) visit(dependent);
    ordered.push(table);
  }
  for (const table of tables) visit(table);
  return ordered;
}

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

  for (const table of orderForDeletion(entityRegistry.map((config) => config.table))) {
    await db.delete(table);
  }

  await db.delete(periodTableFlagTable);
  await db.delete(periodAttachmentTable);
  await db.delete(periodSnapshotTable);
  await db.delete(lkpsPeriodTable);
}
