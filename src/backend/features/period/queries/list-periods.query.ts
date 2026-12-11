import { desc, eq, inArray, sql } from 'drizzle-orm';
import type { PeriodStatus } from '@shared/types/period.type';
import { requireCapability } from '../../../auth/require-capability';
import { user } from '../../../db/auth-schema';
import { db } from '../../../db/client';
import { academicYearTable } from '../../../db/tables/academic-year.table';
import { lkpsPeriodTable } from '../../../db/tables/lkps-period.table';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PeriodSnapshotItem = {
  id: string;
  seq: number;
  createdAt: Date;
  createdBy: string | null;
  createdByName: string | null;
  completeTables: number;
  totalTables: number;
  downloadHref: string;
};

export type PeriodListRow = {
  id: string;
  status: PeriodStatus;
  tsYearId: string;
  tsLabel: string;
  createdAt: Date;
  lockedAt: Date | null;
  lockedBy: string | null;
  lockedByName: string | null;
  reopenedAt: Date | null;
  reopenedBy: string | null;
  reopenedByName: string | null;
  reopenReason: string | null;
  snapshots: PeriodSnapshotItem[];
};

export async function listPeriodsQuery(): Promise<PeriodListRow[]> {
  await requireCapability('period.view');
  const prodiId = await getCurrentProdiId();

  const rows = await db
    .select({
      id: lkpsPeriodTable.id,
      status: lkpsPeriodTable.status,
      tsYearId: lkpsPeriodTable.tsYearId,
      tsLabel: academicYearTable.label,
      createdAt: lkpsPeriodTable.createdAt,
      lockedAt: lkpsPeriodTable.lockedAt,
      lockedBy: lkpsPeriodTable.lockedBy,
      reopenedAt: lkpsPeriodTable.reopenedAt,
      reopenedBy: lkpsPeriodTable.reopenedBy,
      reopenReason: lkpsPeriodTable.reopenReason,
    })
    .from(lkpsPeriodTable)
    .innerJoin(academicYearTable, eq(academicYearTable.id, lkpsPeriodTable.tsYearId))
    .where(eq(lkpsPeriodTable.prodiId, prodiId))
    .orderBy(desc(lkpsPeriodTable.createdAt));

  if (rows.length === 0) return [];

  const periodIds = rows.map((row) => row.id);

  // Extract only the summary counts from `compiled` JSONB instead of loading all 31 tables per snapshot.
  const snapshotRows = await db
    .select({
      id: periodSnapshotTable.id,
      periodId: periodSnapshotTable.periodId,
      seq: periodSnapshotTable.seq,
      createdAt: periodSnapshotTable.createdAt,
      createdBy: periodSnapshotTable.createdBy,
      completeTables: sql<number>`coalesce((${periodSnapshotTable.compiled}->'summary'->>'completeTables')::int, 0)`,
      totalTables: sql<number>`coalesce((${periodSnapshotTable.compiled}->'summary'->>'totalTables')::int, 31)`,
    })
    .from(periodSnapshotTable)
    .where(inArray(periodSnapshotTable.periodId, periodIds))
    .orderBy(desc(periodSnapshotTable.seq));

  const userIds = new Set<string>();
  for (const row of rows) {
    if (row.lockedBy) userIds.add(row.lockedBy);
    if (row.reopenedBy) userIds.add(row.reopenedBy);
  }
  for (const snap of snapshotRows) {
    if (snap.createdBy) userIds.add(snap.createdBy);
  }

  const userNames = new Map<string, string>();
  if (userIds.size > 0) {
    const users = await db
      .select({ id: user.id, name: user.name })
      .from(user)
      .where(inArray(user.id, [...userIds]));
    for (const u of users) userNames.set(u.id, u.name);
  }

  const snapshotsByPeriod = new Map<string, PeriodSnapshotItem[]>();
  for (const snap of snapshotRows) {
    const list = snapshotsByPeriod.get(snap.periodId) ?? [];
    list.push({
      id: snap.id,
      seq: snap.seq,
      createdAt: snap.createdAt,
      createdBy: snap.createdBy,
      createdByName: snap.createdBy ? (userNames.get(snap.createdBy) ?? null) : null,
      completeTables: snap.completeTables,
      totalTables: snap.totalTables,
      downloadHref: `/api/periode/${snap.periodId}/snapshot/${snap.seq}`,
    });
    snapshotsByPeriod.set(snap.periodId, list);
  }

  return rows.map((row) => ({
    ...row,
    lockedByName: row.lockedBy ? (userNames.get(row.lockedBy) ?? null) : null,
    reopenedByName: row.reopenedBy ? (userNames.get(row.reopenedBy) ?? null) : null,
    snapshots: snapshotsByPeriod.get(row.id) ?? [],
  }));
}
