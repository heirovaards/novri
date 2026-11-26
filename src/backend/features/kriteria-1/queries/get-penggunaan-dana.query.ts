import { and, eq, isNull } from 'drizzle-orm';
import type { EntryStatus } from '@shared/types/entry-status.type';
import type { FileRef } from '@shared/types/file-ref.type';
import { requireCapability } from '../../../auth/require-capability';
import { db } from '../../../db/client';
import { danaTable } from '../../../db/tables/dana.table';
import { danaTahunTable } from '../../../db/tables/dana-tahun.table';
import { listEntryEvidenceQuery } from '../../evidence/queries/list-entry-evidence.query';
import { getCurrentProdiId } from '../../../shared/get-current-prodi-id';

export type PenggunaanDanaDetail = {
  id: string;
  kategoriId: string | null;
  labelCustom: string | null;
  /** Keyed by `academic_year_id`, matching `yearValuesSchema`; only years with a stored amount appear. */
  years: Record<string, number | null>;
  buktiFiles: FileRef[];
  status: EntryStatus;
  rowVersion: number;
  returnNote: string | null;
};

/**
 * One row of Tabel 1.A.3 Penggunaan Dana UPPS/PS for its form, or `null` when the id is unknown,
 * belongs to another prodi, is the other `kind`, or has been deleted.
 */
export async function getPenggunaanDanaQuery(id: string): Promise<PenggunaanDanaDetail | null> {
  await requireCapability('entries.manage_all');
  const prodiId = await getCurrentProdiId();

  const [row] = await db
    .select()
    .from(danaTable)
    .where(and(eq(danaTable.id, id), eq(danaTable.prodiId, prodiId), eq(danaTable.kind, 'penggunaan'), isNull(danaTable.deletedAt)))
    .limit(1);
  if (!row) return null;

  const [years, evidenceFiles] = await Promise.all([
    db.select({ academicYearId: danaTahunTable.academicYearId, amountRp: danaTahunTable.amountRp }).from(danaTahunTable).where(eq(danaTahunTable.danaId, id)),
    listEntryEvidenceQuery('dana', id),
  ]);

  const yearMap: Record<string, number | null> = {};
  for (const year of years) yearMap[year.academicYearId] = year.amountRp;

  return {
    id: row.id,
    kategoriId: row.kategoriId,
    labelCustom: row.labelCustom,
    years: yearMap,
    buktiFiles: evidenceFiles.filter((file) => file.slot === 'bukti').map(({ id, name, size, mime }) => ({ id, name, size, mime })),
    status: row.status,
    rowVersion: row.rowVersion,
    returnNote: row.returnNote,
  };
}
