import { desc, eq } from 'drizzle-orm';
import type { PeriodSnapshotPayload } from '@shared/types/period-snapshot.type';
import type { db } from '../../../db/client';
import { periodSnapshotTable } from '../../../db/tables/period-snapshot.table';

type Tx = Parameters<Parameters<typeof db.transaction>[0]>[0];

export type LoadedPeriodSnapshot = {
  id: string;
  periodId: string;
  seq: number;
  compiled: PeriodSnapshotPayload;
  exportFileId: string | null;
  createdBy: string | null;
  createdAt: Date;
};

function isPeriodSnapshotPayload(value: unknown): value is PeriodSnapshotPayload {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    candidate.version === 1 &&
    Array.isArray(candidate.tables) &&
    typeof candidate.identitas === 'object' &&
    candidate.identitas !== null &&
    typeof candidate.identitasStatus === 'object' &&
    candidate.identitasStatus !== null &&
    typeof candidate.coverInfo === 'object' &&
    candidate.coverInfo !== null &&
    typeof candidate.summary === 'object' &&
    candidate.summary !== null
  );
}

/**
 * Loads the latest immutable `period_snapshot` (`seq DESC LIMIT 1`) for a locked period.
 * Returns `null` when no snapshot exists (or its JSONB payload does not match the v1 contract),
 * letting locked-read callers fall back safely to live compilation.
 */
export async function loadLatestSnapshot(
  tx: typeof db | Tx,
  periodId: string,
): Promise<LoadedPeriodSnapshot | null> {
  const [row] = await tx
    .select({
      id: periodSnapshotTable.id,
      periodId: periodSnapshotTable.periodId,
      seq: periodSnapshotTable.seq,
      compiled: periodSnapshotTable.compiled,
      exportFileId: periodSnapshotTable.exportFileId,
      createdBy: periodSnapshotTable.createdBy,
      createdAt: periodSnapshotTable.createdAt,
    })
    .from(periodSnapshotTable)
    .where(eq(periodSnapshotTable.periodId, periodId))
    .orderBy(desc(periodSnapshotTable.seq))
    .limit(1);

  if (!row || !isPeriodSnapshotPayload(row.compiled)) return null;

  return {
    id: row.id,
    periodId: row.periodId,
    seq: row.seq,
    compiled: row.compiled,
    exportFileId: row.exportFileId,
    createdBy: row.createdBy,
    createdAt: row.createdAt,
  };
}
