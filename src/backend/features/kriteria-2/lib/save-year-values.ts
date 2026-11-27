import { and, eq, getTableColumns } from 'drizzle-orm';
import type { PgColumn, PgTable } from 'drizzle-orm/pg-core';
import type { db } from '../../../db/client';
import { DomainError } from '../../../shared/domain-error';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

/**
 * Generic upsert-by-year for a child table shaped like `dana_tahun`, `mhs_asal_tahun`,
 * `fleksibilitas_tahun` and `rekognisi_tahun`: one id, one FK to the parent, `academicYearId` and
 * exactly one value column. The value column is found by elimination rather than named as a
 * parameter, so one function covers every such table without a per-table branch — `fkColumn` is
 * the only thing that differs between callers, since the FK's property name is the one piece no
 * generic rule could guess.
 *
 * A year set to `null` is cleared rather than written as 0, so a blank year still prints "—" in
 * the compiled table instead of a reported zero — same contract as Phase 08's `saveDanaTahun`,
 * which this generalises; that file stays untouched (TRD §7.5 still owns it) rather than being
 * rewritten to call this one.
 */
export async function saveYearValues(tx: typeof db | Tx, childTable: PgTable, fkColumn: string, parentId: string, values: Record<string, number | null>): Promise<void> {
  const columns = getTableColumns(childTable) as Record<string, PgColumn>;
  const fk = columns[fkColumn];
  const yearColumn = columns.academicYearId;
  if (!fk || !yearColumn) throw new DomainError('UNEXPECTED', 'Tabel tahun tidak memakai bentuk yang didukung.');

  const valueKey = Object.keys(columns).find((key) => key !== 'id' && key !== fkColumn && key !== 'academicYearId');
  const valueColumn = valueKey ? columns[valueKey] : undefined;
  if (!valueColumn || !valueKey) throw new DomainError('UNEXPECTED', 'Tabel tahun tidak memakai bentuk yang didukung.');

  for (const [academicYearId, value] of Object.entries(values)) {
    if (value === null) {
      await tx.delete(childTable).where(and(eq(fk, parentId), eq(yearColumn, academicYearId)));
      continue;
    }

    await tx
      .insert(childTable)
      .values({ [fkColumn]: parentId, academicYearId, [valueKey]: value })
      .onConflictDoUpdate({ target: [fk, yearColumn], set: { [valueKey]: value } });
  }
}
