import { and, asc, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { ListFilters, ListResult } from '@shared/types/list-filters.type';
import type { SpmiUnitLevel } from '@shared/constants/spmi-unit-level-values';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { spmiUnitTable } from '../../../db/tables/spmi-unit.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';
import { getActivePeriodQuery } from '../../period/queries/get-active-period.query';

export type UnitSpmiRow = {
  id: string;
  level: SpmiUnitLevel | null;
  levelCustom: string | null;
  nama: string | null;
  jumlahAuditor: number | null;
  certified: number | null;
  nonCertified: number | null;
  frekuensiPerTahun: number | null;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

const EMPTY: Record<EntryStatus, number> = { draft: 0, submitted: 0, verified: 0, returned: 0 };

/**
 * Every live row of Tabel 1.B Unit SPMI dan SDM in the active period, for `Table1BUnitSpmiScreen`
 * (DESIGN §7.3, §8). `evidenceCount` sums the three slots into one number for the list's "Bukti"
 * column — the sheet is what shows which of the three is which.
 *
 * Gated on `entries.manage_all`: `spmi_unit` is prodi-owned (`ownerMode: 'prodi'`), so
 * `buildOwnershipFilter` would answer "match nothing" for anyone who only holds
 * `entries.manage_own` — DTPR and Dosen have no personal row here to see.
 */
export async function listUnitSpmiQuery(filters: ListFilters): Promise<ListResult<UnitSpmiRow>> {
  await requireCapability('entries.manage_all');
  const period = await getActivePeriodQuery();
  if (!period) return { rows: [], total: 0, countsByStatus: EMPTY };

  const prodiId = await getCurrentProdiId();

  const conditions = [eq(spmiUnitTable.prodiId, prodiId), eq(spmiUnitTable.periodId, period.id), isNull(spmiUnitTable.deletedAt)];
  if (filters.status) conditions.push(eq(spmiUnitTable.status, filters.status));
  if (filters.q) {
    const term = `%${filters.q.toLowerCase()}%`;
    conditions.push(or(sql`lower(${spmiUnitTable.nama}) like ${term}`, sql`lower(${spmiUnitTable.levelCustom}) like ${term}`)!);
  }

  const all = await db
    .select()
    .from(spmiUnitTable)
    .where(and(...conditions))
    .orderBy(asc(spmiUnitTable.createdAt));

  const countsByStatus = { ...EMPTY };
  for (const row of all) countsByStatus[row.status] += 1;

  const total = all.length;
  const page = all.slice((filters.page - 1) * filters.pageSize, (filters.page - 1) * filters.pageSize + filters.pageSize);

  const ids = page.map((row) => row.id);
  const evidenceCounts = new Map<string, number>();
  if (ids.length > 0) {
    const counts = await db
      .select({ entityId: evidenceLinkTable.entityId, count: sql<number>`count(*)` })
      .from(evidenceLinkTable)
      .where(and(eq(evidenceLinkTable.entityType, 'spmi_unit'), inArray(evidenceLinkTable.entityId, ids)))
      .groupBy(evidenceLinkTable.entityId);
    for (const row of counts) evidenceCounts.set(row.entityId, Number(row.count));
  }

  return {
    rows: page.map((row) => ({
      id: row.id,
      level: row.level as SpmiUnitLevel | null,
      levelCustom: row.levelCustom,
      nama: row.nama,
      jumlahAuditor: row.jumlahAuditor,
      certified: row.certified,
      nonCertified: row.nonCertified,
      frekuensiPerTahun: row.frekuensiPerTahun,
      evidenceCount: evidenceCounts.get(row.id) ?? 0,
      status: row.status,
      rowVersion: row.rowVersion,
      returnNote: row.returnNote,
    })),
    total,
    countsByStatus,
  };
}
