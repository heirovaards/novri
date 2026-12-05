import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import type { AnyColumn } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { evidenceLinkTable } from '../../../db/tables/evidence-link.table';
import { prasaranaTable } from '../../../db/tables/prasarana.table';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PrasaranaUsage = 'penelitian' | 'pkm' | 'pendidikan';

export type PrasaranaRow = {
  id: string;
  nama: string;
  dayaTampung: number | null;
  luasM2: number | null;
  kepemilikan: 'M' | 'W' | null;
  lisensi: 'L' | 'P' | 'T' | null;
  usePenelitian: boolean;
  usePkm: boolean;
  usePendidikan: boolean;
  evidenceCount: number;
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

const USAGE_COLUMN: Record<PrasaranaUsage, AnyColumn> = {
  penelitian: prasaranaTable.usePenelitian,
  pkm: prasaranaTable.usePkm,
  pendidikan: prasaranaTable.usePendidikan,
};

/**
 * Every live Prasarana row ticked for `usage`, for the work screen's list — the same shared
 * `prasarana` table backs Tabel 3.A.1 (`usage: 'penelitian'`), 4.A.1 (`'pkm'`) and 5.2
 * (`'pendidikan'`); only the filter differs between the three pages. Order per PRD §8.21: Nama
 * A–Z.
 */
export async function listPrasaranaByUsageQuery(usage: PrasaranaUsage): Promise<PrasaranaRow[]> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const records = await db
    .select()
    .from(prasaranaTable)
    .where(and(eq(prasaranaTable.prodiId, prodiId), eq(USAGE_COLUMN[usage], true), isNull(prasaranaTable.deletedAt)))
    .orderBy(asc(prasaranaTable.nama));

  const ids = records.map((record) => record.id);
  const evidence =
    ids.length === 0
      ? []
      : await db
          .select({ entityId: evidenceLinkTable.entityId })
          .from(evidenceLinkTable)
          .where(and(eq(evidenceLinkTable.entityType, 'prasarana'), inArray(evidenceLinkTable.entityId, ids)));

  const evidenceCountById = new Map<string, number>();
  for (const link of evidence) evidenceCountById.set(link.entityId, (evidenceCountById.get(link.entityId) ?? 0) + 1);

  return records.map((record) => ({
    id: record.id,
    nama: record.nama ?? '—',
    dayaTampung: record.dayaTampung,
    luasM2: record.luasM2 === null ? null : Number(record.luasM2),
    kepemilikan: record.kepemilikan,
    lisensi: record.lisensi,
    usePenelitian: record.usePenelitian,
    usePkm: record.usePkm,
    usePendidikan: record.usePendidikan,
    evidenceCount: evidenceCountById.get(record.id) ?? 0,
    status: record.status,
    rowVersion: record.rowVersion,
    returnNote: record.returnNote,
  }));
}
